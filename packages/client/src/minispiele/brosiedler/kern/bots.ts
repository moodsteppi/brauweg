/**
 * Brosiedler-Kern: die Bot-Siedler.
 *
 * Ausgangspunkt ist der Bauplan-Bot der Wirtschafts-Probe: erst der Markt,
 * dann was knapp wird, dann die Dienste, und nur wenn nichts knapp ist und
 * die Kasse ein Polster hat, ein neues Wohnhaus. Ist etwas knapp, aber zu
 * teuer, wartet er lieber (die Spannungsphase der Probe). Neu gegenüber der
 * Probe sind nur die Dinge, die die Probe weggelassen hat: wohin auf der
 * Karte, Straßen, Inseln und Routen.
 *
 * Der Bot spielt ausschließlich über `befehl` — dieselbe Tür wie der
 * Spieler, keine Sonderrechte (Plan, Abschnitt 5). Er liest dafür den vollen
 * Stand; das ist hier kein Schummeln, weil die Karte offen ist und es nichts
 * Verdecktes gibt.
 *
 * Wohin er baut: Um sein Kontor legt er ein Straßengitter mit Maschen von
 * 5 Feldern (4 × 4 Bauland je Block). Ein Block ist entweder Wohnblock —
 * vier Häuser in den Ecken, damit jedes später zum 2 × 2-Stadtpalais wachsen
 * kann — oder Gewerbeblock. Straße legt er nur, wo ein Gebäude sie braucht,
 * auf dem kürzesten Weg durchs Gitter.
 */

import type { Baustoff, Fruchtbarkeit, GebaeudeId, Ware } from './katalog';
import {
  BAUSTOFFE,
  BOTWERTE,
  DIENSTBIT,
  GEBAEUDE,
  HERSTELLER,
  HUEGEL,
  STRAND,
  STUFEN,
  SCHIFFE,
  STUFENWERTE,
  WERTE,
  WIESE,
  istLager,
  kaufpreis,
} from './katalog';
import type { Dienst } from './katalog';
import { imEinfluss, lagerMaxVon, mitte, sicher } from './abgeleitet';
import { baeumeUm, kannBezahlen, pruefeBauen, pruefeStrasse } from './bauen';
import { befehl } from './befehle';
import { rand } from './raster';
import { hafenAuf } from './schiffe';
import type { Gebaeude, Halt, Handelsauftrag, Route, Spielstand } from './typen';
import { waldfaktor } from './wald';
import { wegfaktor } from './wirtschaft';

const MASCHE = 5;

/**
 * Reihenfolge der Engpass-Suche (Probe): Baustoffe zuerst, weil alles andere
 * an ihnen hängt; innerhalb einer Kette das Endprodukt vor dem Rohstoff —
 * erst die neue Bäckerei erzeugt den Mehlbedarf, der die Mühle rechtfertigt.
 */
const PRUEFREIHENFOLGE: Ware[] = [
  'bretter',
  'holz',
  'fisch',
  'most',
  'obst',
  'brot',
  'mehl',
  'weizen',
  'kleidung',
  'wolle',
  'ziegel',
  'lehm',
  'werkzeug',
  'eisen',
  'erz',
  'bier',
  'hopfen',
  'wein',
  'trauben',
  'glas',
  'sand',
  'kerzen',
  'wachs',
  'schmuck',
  'gold',
];

export interface Lage {
  stand: Spielstand;
  sp: number;
  betriebe: Gebaeude[];
  haeuser: Gebaeude[];
  hoechste: number;
  heimat: number;
}

export function lage(stand: Spielstand, sp: number): Lage {
  const betriebe: Gebaeude[] = [];
  const haeuser: Gebaeude[] = [];
  for (const g of stand.gebaeude) {
    if (g.besitzer !== sp) continue;
    if (g.haus) haeuser.push(g);
    else if (GEBAEUDE[g.art].betrieb) betriebe.push(g);
  }
  return { stand, sp, betriebe, haeuser, hoechste: stand.spieler[sp].hoechsteStufe, heimat: stand.spieler[sp].heimat };
}

/**
 * Weglänge eines Betriebs zum Lager, oder -1, wenn er nicht arbeitet: still,
 * ohne Anschluss oder auf einer Insel, die ihm nicht mehr gehört. Derselbe
 * Filter wie in `produziere` — vorher zählte ein abgehängtes Sägewerk als
 * voll lieferfähig und erzeugte weiter rechnerischen Holzbedarf.
 */
function arbeitsweg(l: Lage, b: Gebaeude): number {
  if (b.stillgelegt || l.stand.inseln[b.insel].besitzer !== b.besitzer) return -1;
  return l.stand.abgeleitet.anschluss.get(b.id) ?? -1;
}

/** Einheiten je Minute, die alle eigenen Betriebe einer Ware schaffen können. */
export function leistung(l: Lage, ware: Ware): number {
  let summe = 0;
  for (const b of l.betriebe) {
    const def = GEBAEUDE[b.art].betrieb!;
    // Was wirklich ankommt: Ein Holzfäller im lichten Wald und ein Betrieb am
    // langen Weg liefern weniger. Mit der Nennleistung hielt der Bot drei
    // Keltereien für genug, während sich daheim 76 Trauben stapelten.
    if (def.ware !== ware) continue;
    const weg = arbeitsweg(l, b);
    if (weg < 0) continue;
    summe += (60 / def.takte) * wegfaktor(weg) * (GEBAEUDE[b.art].lage.wald ? waldfaktor(b.wald) : 1);
  }
  return summe;
}

/** Waren, die nur auf Kolonien wachsen und deshalb übers Wasser müssen: Sie fahren mit Vorrang. */
const VORRANG: Ware[] = ['hopfen', 'trauben'];
/** So viel jedes Baustoffs soll auf einer Kolonie liegen; darunter bringt das Schiff Nachschub. */
const BAUSTOFF_VORRAT = 12;
/** So viel einer neuen Stufenware soll daheim liegen, bevor die Stufe frei aufsteigt. */
const PUFFER = 8;

function bewohner(l: Lage): number {
  let summe = 0;
  for (const h of l.haeuser) summe += STUFENWERTE[h.haus!.stufe].bewohner;
  return summe;
}

function haeuserAuf(l: Lage, stufe: number): number {
  return l.haeuser.filter((h) => STUFEN.indexOf(h.haus!.stufe) === stufe).length;
}

function aufstiegOffen(l: Lage, nach: number): boolean {
  const s = l.stand.spieler[l.sp];
  return !s.aufstiegSperre[nach] || haeuserAuf(l, nach) < WERTE.aufstieg.vorhut;
}

/** Häuser der Stufe davor, die voll versorgt sind und sofort nach `nach` aufstiegen, wäre die Stufe frei. */
function wartendAuf(l: Lage, nach: number): number {
  let zahl = 0;
  for (const h of l.haeuser) if (STUFEN.indexOf(h.haus!.stufe) === nach - 1 && h.haus!.zaehler >= WERTE.aufstieg.dauer) zahl += 1;
  return zahl;
}

/** Fruchtbarkeiten, die die Kette einer Ware irgendwo braucht. */
function kettenFruechte(ware: Ware, tiefe = 0): Fruchtbarkeit[] {
  const def = GEBAEUDE[HERSTELLER[ware]];
  const r = def.lage.fruchtbarkeit ? [def.lage.fruchtbarkeit] : [];
  if (tiefe < 6) for (const roh of def.betrieb!.rohstoffe) r.push(...kettenFruechte(roh, tiefe + 1));
  return r;
}

/** Kann der Bot jede Ware der Stufe selbst herstellen (alle nötigen Fruchtbarkeiten auf eigenen Inseln)? */
function stufeErreichbar(l: Lage, nach: number): boolean {
  const eigene = l.stand.inseln.filter((i) => i.besitzer === l.sp);
  for (const ware of Object.keys(STUFENWERTE[STUFEN[nach]].verbrauch) as Ware[]) {
    for (const f of kettenFruechte(ware)) if (!eigene.some((i) => i.fruchtbarkeiten.includes(f))) return false;
  }
  return true;
}

/** Ab so vielen wartenden Häusern vor einer erreichbaren Stufe baut der Bot keine neuen Hütten. */
const SCHUB = 8;
/** Unter so vielen Talern bremst der Bot das Wachstum nicht: Dann fehlt Geld, nicht Platz. */
const BREMSE_AB_TALER = 2000;

/**
 * Erst aufsteigen, dann wachsen. Ohne diese Bremse baute der Bot die Heimat
 * bis auf den letzten Block mit Bürgerhäusern und deren Ketten zu (147
 * Häuser, über 600 Betriebe), und für Brauereien und Keltereien war kein
 * Platz mehr — die Kaufleute kamen nie über fünf Häuser hinaus. Gilt nur,
 * wenn die Stufe erreichbar ist (ohne Weininsel wächst der Bot wie bisher)
 * und die Kasse die Ketten tragen kann: Mit 200 Talern hielt die Bremse
 * einen Bot eine halbe Stunde bei 126 Bewohnern fest, weil das Geld für
 * Brauerei und Kelterei nur aus neuen Häusern kommen konnte.
 */
function wachstumWartet(l: Lage): boolean {
  if (l.stand.spieler[l.sp].taler < BREMSE_AB_TALER) return false;
  const sperre = l.stand.spieler[l.sp].aufstiegSperre;
  for (let nach = 2; nach < STUFEN.length; nach++) {
    if (sperre[nach] && wartendAuf(l, nach) >= SCHUB && stufeErreichbar(l, nach)) return true;
  }
  return false;
}

/**
 * Bedarf je Minute, so wie ihn ein Spieler einschätzt (Probe): Verbrauch der
 * Häuser, Rohstoffhunger der nachgelagerten Betriebe bei voller Leistung und
 * die Baustoffe fürs Weiterbauen. Häuser auf halbem Weg zum Aufstieg zählen
 * schon zur nächsten Stufe, aber nur die nächsten paar (`vorgriff`).
 */
export function bedarf(l: Lage, ware: Ware): { haeuser: number; betriebe: number } {
  const w = BOTWERTE[l.stand.spieler[l.sp].bot!.staerke];
  let haeuser = 0;
  let vorgriff = w.vorgriff;
  const halb = WERTE.aufstieg.dauer / 2;
  const wartend = [0, 0, 0, 0];
  for (const h of l.haeuser) {
    let idx = STUFEN.indexOf(h.haus!.stufe);
    if (idx < 3 && h.haus!.zaehler >= WERTE.aufstieg.dauer && aufstiegOffen(l, idx + 1)) wartend[idx + 1] += 1;
    if (idx < 3 && h.haus!.zaehler >= halb && vorgriff > 0) {
      idx += 1;
      vorgriff -= 1;
    }
    const st = STUFENWERTE[STUFEN[idx]];
    haeuser += st.bewohner * (st.verbrauch[ware] ?? 0);
  }
  if ((BAUSTOFFE as readonly string[]).includes(ware)) {
    const b = ware as Baustoff;
    const bew = bewohner(l);
    if (b === 'holz' || b === 'bretter') haeuser += w.baustoffGrund + bew * w.baustoffJeBewohner;
    else if ((b === 'ziegel' || b === 'werkzeug') && l.hoechste >= 1) haeuser += 0.4 + bew * 0.004;
    else if (b === 'glas' && l.hoechste >= 2) haeuser += 0.3 + bew * 0.003;
    // Jedes Haus, das nur noch auf Baustoffe wartet, soll binnen zwei Minuten
    // aufsteigen können (Probe). Bei gesperrter Stufe zählen nur die freien
    // Plätze der Vorhut — sonst baute der Bot Ziegeleien für zwanzig Häuser,
    // von denen zwei aufsteigen dürfen.
    // Was schon im Lager liegt, zählt ab: Ohne Erz warteten die Häuser eines
    // Bots am 29.11.2026 dauerhaft auf Werkzeug, ihr Ziegel- und Brettbedarf
    // zählte Minute um Minute neu, und er baute 60 Ziegeleien und 66
    // Sägewerke neben 490 Ziegeln im Lager.
    const sperre = l.stand.spieler[l.sp].aufstiegSperre;
    let noetig = 0;
    for (let s = 1; s < 4; s++) {
      const zahl = sperre[s] ? Math.min(wartend[s], Math.max(0, WERTE.aufstieg.vorhut - haeuserAuf(l, s))) : wartend[s];
      noetig += zahl * (STUFENWERTE[STUFEN[s]].aufstieg[b] ?? 0);
    }
    haeuser += Math.max(0, noetig - l.stand.inseln[l.heimat].lager[b]) / 2;
  }
  // Rohstoffhunger nur der Verarbeiter, die wirklich arbeiten, und so schnell,
  // wie ihr Weg es zulässt.
  let betriebe = 0;
  for (const b of l.betriebe) {
    const def = GEBAEUDE[b.art].betrieb!;
    if (!def.rohstoffe.includes(ware)) continue;
    const weg = arbeitsweg(l, b);
    if (weg >= 0) betriebe += (60 / def.takte) * wegfaktor(weg);
  }
  return { haeuser, betriebe };
}

/** Die Marge gilt nur für den Verbrauch, nicht für den Rohstoffhunger der Betriebe (Probe). */
function istKnapp(l: Lage, ware: Ware): boolean {
  const w = BOTWERTE[l.stand.spieler[l.sp].bot!.staerke];
  const b = bedarf(l, ware);
  const soll = b.haeuser * w.marge + b.betriebe;
  return soll > 0 && leistung(l, ware) < soll - 1e-9;
}

/** Wo in der Kette fehlt es wirklich? Erst der Rohstoff, dann der Verarbeiter (Probe). */
function kettenanfang(l: Lage, ware: Ware, tiefe = 0): Ware {
  if (tiefe > 6) return ware;
  for (const r of GEBAEUDE[HERSTELLER[ware]].betrieb!.rohstoffe) {
    if (istKnapp(l, r)) return kettenanfang(l, r, tiefe + 1);
  }
  return ware;
}

function kettenpreis(ware: Ware, tiefe = 0): number {
  const def = GEBAEUDE[HERSTELLER[ware]];
  let summe = def.kosten.taler;
  if (tiefe < 6) for (const r of def.betrieb!.rohstoffe) if (r !== 'holz') summe += kettenpreis(r, tiefe + 1);
  return summe;
}

/** Hängt eine Bauern-Ware (oder ein Grundbaustoff) an dieser Ware? */
function bauernBrauchen(ware: Ware): boolean {
  if (ware === 'holz' || ware === 'bretter') return true;
  const kette = (w: Ware, tiefe: number): boolean => {
    if (w === ware) return true;
    if (tiefe > 6) return false;
    return GEBAEUDE[HERSTELLER[w]].betrieb!.rohstoffe.some((r) => kette(r, tiefe + 1));
  };
  return Object.keys(STUFENWERTE.bauern.verbrauch).some((w) => kette(w as Ware, 0));
}

/**
 * Darf die Stufe `nach` frei aufsteigen? Wenn ihre Dienste stehen und jede
 * ihrer Waren mindestens für die schon vorhandenen Häuser plus eines reicht
 * (Probe). Bis dahin steigt nur die Vorhut auf.
 */
function kettenBereit(l: Lage, nach: number): boolean {
  const st = STUFENWERTE[STUFEN[nach]];
  for (const d of st.dienste) {
    if (!l.stand.gebaeude.some((g) => g.besitzer === l.sp && GEBAEUDE[g.art].dienst?.dienst === d)) return false;
  }
  const zahl = haeuserAuf(l, nach) + 1;
  const vorher = STUFENWERTE[STUFEN[nach - 1]].verbrauch;
  const lager = l.stand.inseln[l.heimat].lager;
  for (const [ware, rate] of Object.entries(st.verbrauch) as [Ware, number][]) {
    if (leistung(l, ware) < zahl * st.bewohner * rate) return false;
    // Neue Waren der Stufe kommen oft über See: erst ein Puffer daheim, dann
    // der Aufstieg — sonst kippt das erste verspätete Schiff die ganze Stufe.
    if (nach >= 2 && !(ware in vorher) && lager[ware] < PUFFER) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Bauplatz
// ---------------------------------------------------------------------------

export interface Platz {
  x: number;
  y: number;
  pfad: [number, number][];
}

type Wertung = (x: number, y: number, n: number, neueStrassen: number) => number | null;

let abstandPuffer: Int32Array | null = null;
let vorherPuffer: Int32Array | null = null;

function ersterKontor(stand: Spielstand, sp: number, insel: number): Gebaeude | undefined {
  return stand.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === sp && g.insel === insel);
}

/** Gesucht wird nur im Rechteck um die eigenen Einflussgebäude — die ganze Insel abzusuchen kostete bei 80 × 80 Feldern zu viel. */
function suchRechteck(stand: Spielstand, sp: number, inselId: number): [number, number, number, number] {
  const insel = stand.inseln[inselId];
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const g of stand.gebaeude) {
    const r = GEBAEUDE[g.art].einfluss;
    if (!r || g.besitzer !== sp || g.insel !== inselId) continue;
    const [cx, cy] = mitte(g);
    x0 = Math.min(x0, Math.floor(cx - r));
    y0 = Math.min(y0, Math.floor(cy - r));
    x1 = Math.max(x1, Math.ceil(cx + r));
    y1 = Math.max(y1, Math.ceil(cy + r));
  }
  return [Math.max(insel.x0, x0), Math.max(insel.y0, y0), Math.min(insel.x1, x1), Math.min(insel.y1, y1)];
}

export function findeBauplatz(
  stand: Spielstand,
  sp: number,
  art: GebaeudeId,
  inselId: number,
  wertung: Wertung,
  /** Nur Plätze in diesem Rechteck (x0, y0, x1, y1) prüfen — spart Zeit, wenn der Ort feststeht. */
  bereich?: [number, number, number, number],
): Platz | null {
  sicher(stand);
  const k = stand.karte;
  const kontor = ersterKontor(stand, sp, inselId);
  if (!kontor) return null;
  const ox = kontor.x - 1;
  const oy = kontor.y - 1;
  const mod = (v: number) => ((v % MASCHE) + MASCHE) % MASCHE;
  const gitter = (i: number) => {
    const x = i % k.breite;
    const y = (i - x) / k.breite;
    return mod(x - ox) === 0 || mod(y - oy) === 0;
  };
  const befahrbar = (i: number) => {
    if (k.insel[i] !== inselId) return false;
    if (k.strasse[i]) return true;
    const b = k.boden[i];
    return gitter(i) && (b === STRAND || b === WIESE || b === HUEGEL) && k.belegt[i] === 0 && imEinfluss(stand, sp, i);
  };
  const [rx0, ry0, rx1, ry1] = suchRechteck(stand, sp, inselId);
  if (rx1 < rx0 || ry1 < ry0) return null;

  // 0-1-Breitensuche vom Lager aus: vorhandene Straße kostet 0, neue 1.
  const n = k.breite * k.hoehe;
  if (!abstandPuffer || abstandPuffer.length !== n) {
    abstandPuffer = new Int32Array(n);
    vorherPuffer = new Int32Array(n);
  }
  const abstand = abstandPuffer;
  const vorher = vorherPuffer!;
  for (let y = ry0 - 1; y <= ry1 + 1; y++) {
    if (y < 0 || y >= k.hoehe) continue;
    abstand.fill(-1, y * k.breite + Math.max(0, rx0 - 1), y * k.breite + Math.min(k.breite, rx1 + 2));
  }
  const imRechteck = (i: number) => {
    const x = i % k.breite;
    const y = (i - x) / k.breite;
    return x >= rx0 - 1 && x <= rx1 + 1 && y >= ry0 - 1 && y <= ry1 + 1;
  };
  // Eimer je Abstand statt Deque: Straße kostet 0 (gleicher Eimer), ein neues
  // Feld 1 (nächster Eimer). Veraltete Einträge fallen beim Herausnehmen weg.
  const eimer: number[][] = [[], []];
  for (const g of stand.gebaeude) {
    if (g.besitzer !== sp || g.insel !== inselId || !istLager(g.art)) continue;
    for (const r of rand(k, g.x, g.y, GEBAEUDE[g.art].groesse)) {
      if (!imRechteck(r) || abstand[r] >= 0 || !befahrbar(r)) continue;
      abstand[r] = k.strasse[r] ? 0 : 1;
      vorher[r] = -1;
      eimer[abstand[r]].push(r);
    }
  }
  for (let d = 0; d < eimer.length; d++) {
    const liste = eimer[d];
    for (let kopf = 0; kopf < liste.length; kopf++) {
      const i = liste[kopf];
      if (abstand[i] !== d) continue;
      const x = i % k.breite;
      for (const j of [x > 0 ? i - 1 : -1, x < k.breite - 1 ? i + 1 : -1, i - k.breite, i + k.breite]) {
        if (j < 0 || j >= n || !imRechteck(j) || !befahrbar(j)) continue;
        const neu = d + (k.strasse[j] ? 0 : 1);
        if (abstand[j] >= 0 && abstand[j] <= neu) continue;
        abstand[j] = neu;
        vorher[j] = i;
        while (eimer.length <= neu) eimer.push([]);
        eimer[neu].push(j);
      }
    }
  }

  const def = GEBAEUDE[art];
  const groesse = def.groesse;
  const haus = !!def.haus;
  let best: { wert: number; x: number; y: number; anschluss: number } | null = null;
  const [bx0, by0, bx1, by1] = bereich ?? [rx0, ry0, rx1, ry1];
  for (let y = Math.max(ry0, by0); y <= Math.min(ry1, by1) - groesse + 1; y++) {
    for (let x = Math.max(rx0, bx0); x <= Math.min(rx1, bx1) - groesse + 1; x++) {
      const i0 = y * k.breite + x;
      if (k.insel[i0] !== inselId || !imEinfluss(stand, sp, i0)) continue;
      // Kein Gitterfeld unter der Grundfläche, sonst zerschnitte das Gebäude das Netz.
      if (mod(x - ox) === 0 || mod(y - oy) === 0) continue;
      if (mod(x - ox) + groesse - 1 > MASCHE - 1 || mod(y - oy) + groesse - 1 > MASCHE - 1) continue;
      if (haus) {
        const mx = mod(x - ox);
        const my = mod(y - oy);
        if ((mx !== 1 && mx !== 4) || (my !== 1 && my !== 4)) continue;
      }
      if (!blockPasst(stand, x - mod(x - ox) + 1, y - mod(y - oy) + 1, haus)) continue;
      if (!pruefeBauen(stand, sp, art, x, y, false).ok) continue;
      let anschluss = -1;
      let kosten = Infinity;
      for (const r of rand(k, x, y, groesse)) {
        const nb = k.belegt[r];
        if (nb) {
          const ng = stand.abgeleitet.nachId.get(nb);
          if (ng && ng.besitzer === sp && istLager(ng.art)) {
            kosten = 0;
            anschluss = -2;
            break;
          }
        }
        if (imRechteck(r) && abstand[r] >= 0 && abstand[r] < kosten) {
          kosten = abstand[r];
          anschluss = r;
        }
      }
      if (anschluss === -1) continue;
      const wert = wertung(x, y, groesse, kosten);
      if (wert === null) continue;
      if (!best || wert < best.wert - 1e-9) best = { wert, x, y, anschluss };
    }
  }
  if (!best) return null;
  const pfad: [number, number][] = [];
  for (let i = best.anschluss; i >= 0; i = vorher[i]) {
    if (!k.strasse[i]) pfad.push([i % k.breite, Math.floor(i / k.breite)]);
  }
  return { x: best.x, y: best.y, pfad };
}

/** Wohnblöcke nur mit Häusern, Gewerbeblöcke nur ohne. */
function blockPasst(stand: Spielstand, bx: number, by: number, haus: boolean): boolean {
  const k = stand.karte;
  for (let y = by; y < by + MASCHE - 1; y++) {
    for (let x = bx; x < bx + MASCHE - 1; x++) {
      if (x < 0 || y < 0 || x >= k.breite || y >= k.hoehe) continue;
      const id = k.belegt[y * k.breite + x];
      if (!id) continue;
      const g = stand.abgeleitet.nachId.get(id);
      if (g && !!g.haus !== haus) return false;
    }
  }
  return true;
}

function abstandZu(x: number, y: number, n: number, zx: number, zy: number): number {
  return Math.hypot(x + n / 2 - zx, y + n / 2 - zy);
}

/**
 * Pflastert den Weg und baut. `true`, wenn das Gebäude steht. Geprüft wird
 * der ganze Plan vorher: Straße und Bau zusammen aus der Kasse, und beim
 * Holzfäller der Wald nach der Rodung für die Straße. Vorher zahlte der Bot
 * erst die Straße und scheiterte dann am Rest — oder die Straße fällte genau
 * die Bäume, die den Bauplatz gültig gemacht hatten.
 */
export function setze(stand: Spielstand, sp: number, art: GebaeudeId, platz: Platz): boolean {
  const def = GEBAEUDE[art];
  let strassenPreis = 0;
  if (platz.pfad.length) {
    const p = pruefeStrasse(stand, sp, platz.pfad);
    if (p.grund) return false;
    strassenPreis = p.preis;
  }
  const bau = pruefeBauen(stand, sp, art, platz.x, platz.y, false);
  if (!bau.ok) return false;
  if (kannBezahlen(stand, sp, bau.zahlInsel, { ...def.kosten, taler: def.kosten.taler + strassenPreis })) return false;
  if (def.lage.wald) {
    const n = def.groesse;
    const cx = platz.x + n / 2;
    const cy = platz.y + n / 2;
    const r = WERTE.waldReichweite;
    const k = stand.karte;
    let gerodet = 0;
    for (const [fx, fy] of platz.pfad) {
      if (k.baum[fy * k.breite + fx] && (fx + 0.5 - cx) ** 2 + (fy + 0.5 - cy) ** 2 <= r * r) gerodet += 1;
    }
    if (baeumeUm(stand, cx, cy, r, platz.x, platz.y, n) - gerodet < WERTE.waldBaeume) return false;
  }
  if (platz.pfad.length && !befehl(stand, sp, { art: 'strasse', felder: platz.pfad }).ok) return false;
  return befehl(stand, sp, { art: 'bauen', gebaeude: art, x: platz.x, y: platz.y, drehung: 0 }).ok;
}

function kannZahlen(stand: Spielstand, sp: number, insel: number, art: GebaeudeId, reserve: number): boolean {
  const k = GEBAEUDE[art].kosten;
  if (stand.spieler[sp].taler - k.taler < reserve) return false;
  const lager = stand.inseln[insel].lager;
  for (const b of BAUSTOFFE) if ((k[b] ?? 0) > lager[b]) return false;
  return true;
}

/** Fehlen nur seltene Baustoffe (Ziegel, Werkzeug, Glas), kauft der Bot sie beim Händler, wenn die Kasse es trägt. */
function kaufeFehlendes(stand: Spielstand, sp: number, insel: number, art: GebaeudeId, reserve: number): void {
  const k = GEBAEUDE[art].kosten;
  const lager = stand.inseln[insel].lager;
  for (const b of ['ziegel', 'werkzeug', 'glas'] as const) {
    const fehlt = Math.ceil((k[b] ?? 0) - lager[b]);
    if (fehlt <= 0) continue;
    if (stand.spieler[sp].taler - fehlt * kaufpreis(b) - k.taler < reserve + 300) return;
    befehl(stand, sp, { art: 'handel', insel, ware: b, menge: fehlt });
  }
}

function standardWertung(stand: Spielstand, sp: number, insel: number, art: GebaeudeId): Wertung {
  const kontor = ersterKontor(stand, sp, insel)!;
  const [kx, ky] = mitte(kontor);
  const k = stand.karte;
  const maerkte = dienstZentren(stand, sp, insel, 'marktplatz');
  const wohnweite = GEBAEUDE.marktplatz.dienst!.reichweite;
  return (x, y, n, neu) => {
    let wert = neu * 3 + abstandZu(x, y, n, kx, ky) * 0.5;
    // Rund um den Markt ist Wohngebiet: Betriebe dort nähmen den Häusern die
    // Plätze, und der Bot müsste Markt um Markt nachbauen.
    let markt = Infinity;
    for (const [mx, my] of maerkte) markt = Math.min(markt, abstandZu(x, y, n, mx, my));
    if (markt < wohnweite) wert += (wohnweite - markt) * 1.2;
    let baeume = 0;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) baeume += k.baum[(y + dy) * k.breite + x + dx];
    // Wald schonen, den Holzfäller noch brauchen; der Holzfäller selbst sucht ihn.
    if (art === 'holzfaeller') wert -= baeumeUm(stand, x + n / 2, y + n / 2, WERTE.waldReichweite, x, y, n) * 0.6;
    else wert += baeume * 0.8;
    return wert;
  };
}

function baueBetrieb(stand: Spielstand, sp: number, art: GebaeudeId, insel: number): 'gebaut' | 'kein_platz' | 'fehlschlag' {
  const platz = findeBauplatz(stand, sp, art, insel, standardWertung(stand, sp, insel, art));
  if (!platz) return 'kein_platz';
  return setze(stand, sp, art, platz) ? 'gebaut' : 'fehlschlag';
}

function dienstZentren(stand: Spielstand, sp: number, insel: number, dienst: Dienst): [number, number][] {
  const r: [number, number][] = [];
  for (const g of stand.gebaeude) {
    if (g.besitzer === sp && g.insel === insel && GEBAEUDE[g.art].dienst?.dienst === dienst) r.push(mitte(g));
  }
  return r;
}

function baueHaus(stand: Spielstand, sp: number, insel: number): 'gebaut' | 'kein_platz' | 'fehlschlag' {
  const maerkte = dienstZentren(stand, sp, insel, 'marktplatz');
  const weite = GEBAEUDE.marktplatz.dienst!.reichweite;
  const andere = (['kapelle', 'wirtshaus', 'badehaus'] as Dienst[]).map((d) => ({
    zentren: dienstZentren(stand, sp, insel, d),
    weite: GEBAEUDE[d].dienst!.reichweite,
  }));
  const platz = findeBauplatz(stand, sp, 'huette', insel, (x, y, _n, neu) => {
    const cx = x + 0.5;
    const cy = y + 0.5;
    let naechster = Infinity;
    for (const [mx, my] of maerkte) naechster = Math.min(naechster, Math.hypot(cx - mx, cy - my));
    if (naechster > weite) return null;
    let fehlend = 0;
    for (const d of andere) if (d.zentren.length && !d.zentren.some(([dx, dy]) => Math.hypot(cx - dx, cy - dy) <= d.weite)) fehlend += 1;
    return neu * 3 + naechster + fehlend * 6;
  });
  if (!platz) return 'kein_platz';
  return setze(stand, sp, 'huette', platz) ? 'gebaut' : 'fehlschlag';
}

/**
 * Ein Dienst dort, wo er die meisten Häuser erreicht, die ihn noch nicht
 * haben. Ein Platz, der keines davon erreicht, zählt nicht — sonst baute der
 * Bot Kapelle um Kapelle in eine Ecke, von der aus niemand versorgt wird.
 */
function baueDienst(
  stand: Spielstand,
  sp: number,
  insel: number,
  art: GebaeudeId,
  ohne: Gebaeude[],
  notfalls = false,
): 'gebaut' | 'kein_platz' | 'fehlschlag' {
  const weite = GEBAEUDE[art].dienst!.reichweite;
  const punkte = ohne.map((h) => mitte(h));
  const platz = findeBauplatz(stand, sp, art, insel, (x, y, n, neu) => {
    const cx = x + n / 2;
    const cy = y + n / 2;
    let erreicht = 0;
    let abst = 0;
    for (const [hx, hy] of punkte) {
      const d = Math.hypot(hx - cx, hy - cy);
      abst += d;
      if (d <= weite) erreicht += 1;
    }
    if (punkte.length && erreicht === 0 && !notfalls) return null;
    return neu * 2 - erreicht * 8 + abst / Math.max(1, punkte.length);
  });
  if (!platz) return 'kein_platz';
  return setze(stand, sp, art, platz) ? 'gebaut' : 'fehlschlag';
}

/** Neuer Marktplatz am Rand der bisherigen Märkte, damit neue Häuser Platz finden. */
function baueMarktErweiterung(stand: Spielstand, sp: number, insel: number): 'gebaut' | 'kein_platz' | 'fehlschlag' {
  const maerkte = dienstZentren(stand, sp, insel, 'marktplatz');
  const kontor = ersterKontor(stand, sp, insel)!;
  const [kx, ky] = mitte(kontor);
  const platz = findeBauplatz(stand, sp, 'marktplatz', insel, (x, y, n, neu) => {
    const cx = x + n / 2;
    const cy = y + n / 2;
    for (const [mx, my] of maerkte) if (Math.hypot(cx - mx, cy - my) < 11) return null;
    return neu * 2 + Math.hypot(cx - kx, cy - ky);
  });
  if (!platz) return 'kein_platz';
  return setze(stand, sp, 'marktplatz', platz) ? 'gebaut' : 'fehlschlag';
}

/**
 * Ein Lagerhaus dort, wo es am meisten neues Land ins Einflussgebiet holt.
 * „Möglichst weit vom Kontor“ wäre einfacher, schob das Gebiet aber oft an
 * der Küste entlang, wo der neue Kreis halb im Wasser liegt.
 */
function baueAusdehnung(stand: Spielstand, sp: number, insel: number): boolean {
  if (!kannZahlen(stand, sp, insel, 'lagerhaus', 100)) return false;
  const k = stand.karte;
  const r = GEBAEUDE.lagerhaus.einfluss!;
  const platz = findeBauplatz(stand, sp, 'lagerhaus', insel, (x, y, n, neu) => {
    const cx = x + n / 2;
    const cy = y + n / 2;
    let gewinn = 0;
    for (let fy = Math.floor(cy - r); fy <= Math.ceil(cy + r); fy += 2) {
      for (let fx = Math.floor(cx - r); fx <= Math.ceil(cx + r); fx += 2) {
        if (fx < 0 || fy < 0 || fx >= k.breite || fy >= k.hoehe) continue;
        if ((fx + 0.5 - cx) ** 2 + (fy + 0.5 - cy) ** 2 > r * r) continue;
        const i = fy * k.breite + fx;
        if (k.insel[i] === insel && !imEinfluss(stand, sp, i)) gewinn += 1;
      }
    }
    if (gewinn < 8) return null;
    return neu * 2 - gewinn;
  });
  return !!platz && setze(stand, sp, 'lagerhaus', platz);
}

/**
 * Was eine Kolonie je Minute übrig hat (positiv) oder zugeliefert braucht
 * (negativ): Erzeugung ihrer Betriebe abzüglich dessen, was ihre eigenen
 * Verarbeiter verbrauchen. Seit Keltereien und Brauereien auch auf Kolonien
 * stehen, wären die Trauben dort sonst heimgefahren worden, statt neben dem
 * Weinberg gekeltert.
 */
function kolonieBilanz(l: Lage, insel: number): Map<Ware, number> {
  const r = new Map<Ware, number>();
  for (const b of l.betriebe) {
    if (b.insel !== insel || b.stillgelegt) continue;
    const def = GEBAEUDE[b.art].betrieb!;
    const rate = 60 / def.takte;
    r.set(def.ware, (r.get(def.ware) ?? 0) + rate);
    for (const roh of def.rohstoffe) r.set(roh, (r.get(roh) ?? 0) - rate);
  }
  return r;
}

/** Einheiten je Minute, die auf den Kolonien übrig bleiben und heimgefahren werden müssen. */
function kolonieLeistung(l: Lage): Map<Ware, number> {
  const r = new Map<Ware, number>();
  for (const insel of inselnVon(l.stand, l.sp)) {
    if (insel === l.heimat) continue;
    for (const [w, rate] of kolonieBilanz(l, insel)) if (rate > 1e-9) r.set(w, (r.get(w) ?? 0) + rate);
  }
  return r;
}

/** Mehr Handelsschiffe baut ein Bot nicht, auch wenn sich etwas staut (jedes kostet 12 Taler Unterhalt). */
const FLOTTE_MAX = 20;

/** Höchstens so viel Laderaum geht an die Zulieferung, der Rest bleibt für die Rückfracht. */
const ZULIEFERUNG_MAX = 20;
/** Ab so viel im Kolonielager liefert die Route eine Ware nicht mehr zu. */
const ZULIEFERUNG_VORRAT = 20;

/**
 * Zulieferung: Was die Verarbeiter einer Kolonie brauchen und dort nicht
 * entsteht (Weizen für die Brauerei auf der Hopfeninsel), lädt das Schiff
 * daheim und löscht es dort. Je Ware höchstens 10 und zusammen höchstens
 * `ZULIEFERUNG_MAX` — mit 30 blieben Hopfen und Wein auf den Kolonien liegen,
 * während daheim die Brauereien standen.
 */
function zulieferung(stand: Spielstand, bilanzen: Map<number, Map<Ware, number>>, baustoffe: Ware[]): Map<Ware, number> {
  const zuliefern = new Map<Ware, number>();
  let summe = 0;
  for (const [insel, bil] of bilanzen) {
    for (const [w, rate] of [...bil].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      if (rate >= -1e-9 || baustoffe.includes(w)) continue;
      // Liegt dort genug, bleibt der Platz frei: Sonst fuhr das Schiff Weizen
      // auf eine Insel mit 160 Weizen im Lager, und der Schmuck blieb liegen.
      if (stand.inseln[insel].lager[w] >= ZULIEFERUNG_VORRAT) continue;
      const alt = zuliefern.get(w) ?? 0;
      const neu = Math.min(10, alt + Math.max(4, Math.ceil(-rate * 3)), alt + ZULIEFERUNG_MAX - summe);
      if (neu <= alt) continue;
      zuliefern.set(w, neu);
      summe += neu - alt;
    }
  }
  return zuliefern;
}

/** Baustoffe, die die Route zu den Kolonien bringt, und wie viele davon an Bord gehen. */
function routenBaustoffe(l: Lage): Ware[] {
  // Ziegel und Werkzeug braucht eine Kolonie erst für Goldminen (Kaufleute).
  return l.hoechste >= 2 ? ['holz', 'bretter', 'ziegel', 'werkzeug'] : ['holz', 'bretter'];
}
const baustoffMenge = (w: Ware) => (w === 'holz' || w === 'bretter' ? 6 : 3);

/**
 * Kolonien, auf die ein Betrieb ohne Fruchtbarkeit darf, wenn die Heimat voll
 * ist. Bis zum 29.11.2026 standen solche Betriebe nur daheim; nach drei
 * Stunden war die Heimat zugebaut, und Keltereien und Brauereien fanden
 * keinen Platz mehr, während auf der Weininsel 600 Felder frei lagen. Ein
 * Verarbeiter geht nur dorthin, wo einer seiner Rohstoffe schon entsteht (die
 * Kelterei zum Weinberg), ein Rohstoffbetrieb nur dorthin, wo ein Verarbeiter
 * seine Ware braucht (das Weizenfeld zur Brauerei auf der Hopfeninsel). Frei
 * auf jede Kolonie durften sie in der ersten Fassung: Dann standen dort 90
 * Holzfäller, deren Holz den Laderaum füllte, und Hopfen und Wein blieben
 * liegen. Ausgenommen sind die Rohstoffe der späten Stufen (Imkerei,
 * Sandgrube): Ohne sie fehlte dem Adel das Wachs, weil daheim kein Block mehr frei war.
 */
function koloniePlaetze(l: Lage, art: GebaeudeId): number[] {
  const def = GEBAEUDE[art].betrieb;
  if (!def) return [];
  const kolonien = inselnVon(l.stand, l.sp).filter((i) => i !== l.heimat && hafenAuf(l.stand, i, l.sp) >= 0);
  const erzeugt = (insel: number, w: Ware) => l.betriebe.some((b) => b.insel === insel && GEBAEUDE[b.art].betrieb!.ware === w);
  const braucht = (insel: number) => l.betriebe.some((b) => b.insel === insel && GEBAEUDE[b.art].betrieb!.rohstoffe.includes(def.ware));
  const spaet = STUFEN.indexOf(GEBAEUDE[art].stufe) >= 2;
  return kolonien
    .filter((i) => (def.rohstoffe.length ? def.rohstoffe.some((r) => erzeugt(i, r)) : braucht(i) || spaet))
    .sort((a, b) => l.stand.inseln[b].felder - l.stand.inseln[a].felder || a - b);
}

/**
 * So viele Handelsschiffe, wie die Kolonien Ware liefern: Rate mal Umlaufzeit
 * durch Laderaum, plus eines Reserve. Mit einem festen Schiff je Kolonie
 * stapelte sich der Hopfen auf der Kolonie, während daheim das Bier fehlte.
 */
function flotteAusbauen(stand: Spielstand, sp: number, l: Lage): boolean {
  const kolonien = inselnVon(stand, sp).filter((i) => i !== l.heimat);
  if (!kolonien.length) return false;
  const heimat = stand.inseln[l.heimat];
  let weitester = 0;
  for (const k of kolonien) {
    const i = stand.inseln[k];
    weitester = Math.max(weitester, Math.hypot(i.mitteX - heimat.mitteX, i.mitteY - heimat.mitteY));
  }
  // Grobe Umlaufzeit: Luftlinie mal 1,4 für Umwege, hin und zurück, je Kolonie ein Halt.
  const umlauf = ((weitester * 1.4 * 2) / 1.2 + WERTE.liegezeit * (kolonien.length + 1)) / 60;
  let rate = 0;
  for (const v of kolonieLeistung(l).values()) rate += v;
  const vorrang = [...kolonieLeistung(l).keys()].some((w) => VORRANG.includes(w)) ? 1 : 0;
  // Für die Rückfracht bleibt nur, was Baustoffe und Zulieferung übrig lassen.
  // Mit den vollen 80 gerechnet fuhren zu wenige Schiffe, und der Hopfen lag.
  const baustoffe = routenBaustoffe(l);
  const bilanzen = new Map(kolonien.map((k) => [k, kolonieBilanz(l, k)] as const));
  let rueckfracht = SCHIFFE.handelsschiff.laderaum - baustoffe.reduce((s, w) => s + baustoffMenge(w), 0);
  for (const m of zulieferung(stand, bilanzen, baustoffe).values()) rueckfracht -= m;
  let soll = Math.ceil((rate * umlauf) / Math.max(20, rueckfracht)) + 1 + vorrang;
  const schiffe = stand.schiffe.filter((s) => s.besitzer === sp && s.art === 'handelsschiff').length;
  // Rückkopplung: Staut sich auf einer Kolonie eine Ausfuhrware im Lager,
  // reicht die Flotte nicht, was auch immer die Schätzung der Umlaufzeit sagt.
  const stau = [...bilanzen].some(([k, bil]) => {
    const max = lagerMaxVon(stand, k);
    return [...bil].some(([w, r]) => r > 1e-9 && stand.inseln[k].lager[w] >= max * 0.6);
  });
  if (stau) soll = Math.max(soll, schiffe + 1);
  soll = Math.min(soll, FLOTTE_MAX);
  const werft = stand.gebaeude.find((g) => g.art === 'werft' && g.besitzer === sp);
  if (werft?.bau) return false;
  if (schiffe >= soll || stand.spieler[sp].taler < 1500) return false;
  if (!werft) return kannZahlen(stand, sp, l.heimat, 'werft', 1000) && baueBetrieb(stand, sp, 'werft', l.heimat) === 'gebaut';
  return befehl(stand, sp, { art: 'schiffBauen', werft: werft.id, schiff: 'handelsschiff' }).ok;
}

// ---------------------------------------------------------------------------
// Inseln und Routen
// ---------------------------------------------------------------------------

function inselnVon(stand: Spielstand, sp: number): number[] {
  return stand.inseln.filter((i) => i.besitzer === sp).map((i) => i.id);
}

/** Fruchtbarkeiten, die der Mensch für seine Ketten braucht (Lehm hat jede Startinsel). */
const KETTENFRUECHTE: Fruchtbarkeit[] = ['obst', 'hopfen', 'wein', 'gold', 'erz'];

/** Fairer Anteil an Inseln je Siedler (samt Heimat), aufgerundet. */
export function fairerAnteil(stand: Spielstand): number {
  return Math.ceil(stand.inseln.length / Math.max(1, stand.spieler.length));
}

/**
 * Darf ein Bot diese Insel nehmen, ohne dem Menschen eine Kette zu
 * verbauen? Für jede Fruchtbarkeit, die der Mensch noch auf keiner eigenen
 * Insel hat, muss danach mindestens eine freie Insel mit ihr übrig sein.
 * Beim Anspielen am 29.11.2026 hatten die Bots nach 1,7 Stunden fast alle
 * Inseln, und Hopfen gab es nur noch bei ihnen.
 *
 * Der Platz des Menschen ist Platz 0, auch wenn dort ein Bot spielt (der
 * Beispielstand, `demostand.test.ts`). Vorher galt dort niemand als Mensch,
 * die beiden anderen Bots nahmen beide Wein- und beide Erzinseln, und der
 * Platz blieb ab drei Stunden ohne Wein und Werkzeug bei den Bürgern stehen
 * (Messung vom 29.11.2026, Kopf von katalog.ts). Wer selbst auf dem Platz
 * sitzt (`sp`), darf die freigehaltene Insel natürlich nehmen.
 */
export function laesstMenschenPlatz(stand: Spielstand, inselId: number, sp = -1): boolean {
  const mensch = stand.spieler.find((s) => !s.bot) ?? stand.spieler[0];
  if (!mensch || mensch.id === sp) return true;
  const insel = stand.inseln[inselId];
  for (const f of KETTENFRUECHTE) {
    if (!insel.fruchtbarkeiten.includes(f)) continue;
    if (stand.inseln.some((i) => i.besitzer === mensch.id && i.fruchtbarkeiten.includes(f))) continue;
    const frei = stand.inseln.filter((i) => i.id !== inselId && i.besitzer < 0 && i.fruchtbarkeiten.includes(f)).length;
    if (frei < 1) return false;
  }
  return true;
}

/** Nimmt die nächste freie Insel ein — mit der Fruchtbarkeit, falls eine verlangt ist. */
function kolonieGruenden(stand: Spielstand, sp: number, fruchtbarkeit: Fruchtbarkeit | null): boolean {
  const s = stand.spieler[sp];
  const w = BOTWERTE[s.bot!.staerke];
  const eigene = inselnVon(stand, sp);
  if (eigene.length - 1 >= w.kolonien) return false;
  // Nicht mehr als den fairen Anteil: Drei schwere Bots mit je vier Kolonien
  // ließen auf einer Karte mit 14 Inseln dem Menschen nichts übrig.
  if (eigene.length >= fairerAnteil(stand)) return false;
  if (s.taler - GEBAEUDE.kontor.kosten.taler < w.reserveHaus) return false;
  const heimat = stand.inseln[s.heimat];
  const kandidaten = stand.inseln
    .filter((i) => i.besitzer < 0 && (!fruchtbarkeit || i.fruchtbarkeiten.includes(fruchtbarkeit)) && laesstMenschenPlatz(stand, i.id, sp))
    .sort(
      (a, b) =>
        Math.hypot(a.mitteX - heimat.mitteX, a.mitteY - heimat.mitteY) - Math.hypot(b.mitteX - heimat.mitteX, b.mitteY - heimat.mitteY) ||
        a.id - b.id,
    );
  for (const insel of kandidaten) {
    // Bester Kontorplatz: am Ufer, so nah an der Inselmitte wie möglich.
    let best: { d: number; x: number; y: number } | null = null;
    for (let y = insel.y0; y <= insel.y1 - 2; y++) {
      for (let x = insel.x0; x <= insel.x1 - 2; x++) {
        const d = Math.hypot(x + 1.5 - insel.mitteX, y + 1.5 - insel.mitteY);
        if (best && d >= best.d) continue;
        if (!pruefeBauen(stand, sp, 'kontor', x, y, false).ok) continue;
        best = { d, x, y };
      }
    }
    if (!best) continue;
    return befehl(stand, sp, { art: 'bauen', gebaeude: 'kontor', x: best.x, y: best.y, drehung: 0 }).ok;
  }
  return false;
}

/** Eine Route für alle Handelsschiffe: Heimat ↔ alle Kolonien, Baustoffe hin, Rohstoffe zurück. */
export function pflegeRouten(stand: Spielstand, sp: number, l: Lage): void {
  const heimat = l.heimat;
  if (heimat < 0) return;
  const kolonien = inselnVon(stand, sp).filter((i) => i !== heimat && hafenAuf(stand, i, sp) >= 0);
  if (!kolonien.length) return;
  const baustoffe = routenBaustoffe(l);
  // Jede Kolonie löscht nur, was ihr fehlt. Mit allen Baustoffen am ersten
  // Halt bekam die Erzinsel dahinter nie Holz, ihre Mine nie einen Bau — und
  // der Erzmangel hielt die ganze Engpass-Suche an, samt Weinberg.
  const fehlt = (insel: number, w: Ware) => stand.inseln[insel].lager[w] < BAUSTOFF_VORRAT;
  const zurueck = new Set<Ware>();
  const halte: Halt[] = [{ insel: heimat, laden: baustoffe.map((w) => ({ ware: w, menge: baustoffMenge(w) })), entladen: [] }];
  // Der Laderaum gilt für den ganzen Umlauf: Was die erste Kolonie lädt,
  // bleibt bis zur Heimat an Bord. Je Kolonie neu gerechnet, belegte ein
  // früher Halt den Großteil, und die Hopfeninsel dahinter bekam trotz
  // Vorrang kaum Platz. Also einmal über alle Kolonien teilen, nach Anteil an
  // der Leistung — Hopfen und Trauben doppelt gewichtet, weil an ihnen die
  // Bier- und Weinkette und damit die ganze Stufe 3 hängt.
  const bilanzen = new Map(kolonien.map((k) => [k, kolonieBilanz(l, k)] as const));
  const zuliefern = zulieferung(stand, bilanzen, baustoffe);
  for (const [w, menge] of [...zuliefern].sort((x, y) => (x[0] < y[0] ? -1 : 1))) halte[0].laden.push({ ware: w, menge });
  const frei =
    SCHIFFE.handelsschiff.laderaum - baustoffe.reduce((summe, w) => summe + baustoffMenge(w), 0) - [...zuliefern.values()].reduce((a, b) => a + b, 0);
  const jeKolonie = kolonien.map((k) => {
    const raten = new Map<Ware, number>();
    // Was sich schon staut, zählt mit: Nach Rate allein bekam Gold zwei Plätze
    // je Schiff, auf der Goldinsel lagen 70 Gold, und dem Adel fehlte Schmuck.
    for (const [w, rate] of bilanzen.get(k)!) if (rate > 1e-9 && !zuliefern.has(w)) raten.set(w, rate + stand.inseln[k].lager[w] / 10);
    return { insel: k, raten };
  });
  const gewicht = (rate: number, w: Ware) => rate * (VORRANG.includes(w) ? 2 : 1);
  let gesamt = 0;
  for (const { raten } of jeKolonie) for (const [w, rate] of raten) gesamt += gewicht(rate, w);
  const anteile: { kolonie: number; ware: Ware; menge: number }[] = [];
  jeKolonie.forEach(({ raten }, kolonie) => {
    for (const [w, rate] of [...raten].sort((x, y) => (x[0] < y[0] ? -1 : 1))) {
      anteile.push({ kolonie, ware: w, menge: Math.max(1, Math.floor((frei * gewicht(rate, w)) / Math.max(1e-9, gesamt))) });
    }
  });
  // Die Mindestmenge von 1 kann die Summe über den Laderaum heben: dann beim größten Anteil kürzen.
  let summe = anteile.reduce((s, a) => s + a.menge, 0);
  while (summe > frei) {
    const groesster = anteile.reduce((m, a) => (a.menge > m.menge ? a : m), anteile[0]);
    if (groesster.menge <= 1) break;
    groesster.menge -= 1;
    summe -= 1;
  }
  // „Laden bis Menge“ zählt, was schon an Bord ist. Liefern zwei Kolonien
  // dieselbe Ware, steht am zweiten Halt deshalb die Summe beider Anteile.
  const bisher = new Map<Ware, number>();
  jeKolonie.forEach(({ insel }, kolonie) => {
    const eigene = anteile.filter((a) => a.kolonie === kolonie);
    for (const a of eigene) zurueck.add(a.ware);
    const reihe = eigene.sort((x, y) => (VORRANG.includes(y.ware) ? 1 : 0) - (VORRANG.includes(x.ware) ? 1 : 0) || (x.ware < y.ware ? -1 : 1));
    halte.push({
      insel,
      laden: reihe.map((a) => {
        const menge = (bisher.get(a.ware) ?? 0) + a.menge;
        bisher.set(a.ware, menge);
        return { ware: a.ware, menge };
      }),
      entladen: [
        ...baustoffe.filter((w) => fehlt(insel, w)),
        ...[...zuliefern.keys()].filter((w) => (bilanzen.get(insel)!.get(w) ?? 0) < -1e-9).sort(),
      ],
    });
  });
  halte[0].entladen = [...zurueck].filter((w) => !zuliefern.has(w)).sort();
  const route: Route = { halte };
  const text = JSON.stringify(route);
  for (const s of stand.schiffe) {
    if (s.besitzer !== sp || s.art !== 'handelsschiff') continue;
    if (JSON.stringify(s.route) !== text) befehl(stand, sp, { art: 'route', schiff: s.id, route });
  }
}

/**
 * Stehende Aufträge an den fahrenden Händler: Überschuss über 80 % des
 * Lagers verkaufen, und ab den Bürgern einen Puffer an Hopfen, Trauben und
 * Werkzeug halten. Der Sofort-Handel am Kontor ist teuer; der Bot nimmt ihn
 * nur, wenn ein Bau oder Aufstieg sonst hängen bliebe.
 */
function pflegeAuftraege(stand: Spielstand, sp: number, l: Lage): void {
  const max = lagerMaxVon(stand, l.heimat);
  const auftraege: Handelsauftrag[] = [];
  // Zukaufen nur mit Polster in der Kasse und nur, was eine eigene Kette
  // wirklich verarbeitet — sonst kaufte der Bot früh Hopfen ohne Brauerei.
  if (stand.spieler[sp].taler > 2000) {
    const hat = (art: string) => l.betriebe.some((b) => b.art === art);
    if (hat('brauerei')) auftraege.push({ ware: 'hopfen', richtung: 'kaufen', grenze: 15 });
    if (hat('kelterei')) auftraege.push({ ware: 'trauben', richtung: 'kaufen', grenze: 15 });
    if (l.hoechste >= 1) auftraege.push({ ware: 'werkzeug', richtung: 'kaufen', grenze: 6 });
  }
  if (max > 0) {
    const grenze = Math.max(20, Math.floor(max * 0.8));
    for (const w of PRUEFREIHENFOLGE) {
      if ((BAUSTOFFE as readonly string[]).includes(w) || VORRANG.includes(w)) continue;
      auftraege.push({ ware: w, richtung: 'verkaufen', grenze });
    }
  }
  if (JSON.stringify(auftraege) !== JSON.stringify(stand.spieler[sp].handelsauftraege)) {
    befehl(stand, sp, { art: 'handelsauftraege', auftraege });
  }
}

/** Ein Förster neben jeden Holzfäller, dessen Wald licht wird. */
function pflegeWald(stand: Spielstand, sp: number, l: Lage, reserve: number): boolean {
  const r = GEBAEUDE.foerster.foerster!.reichweite;
  for (const hf of l.betriebe) {
    if (hf.art !== 'holzfaeller' || hf.wald >= WERTE.wald.voll) continue;
    const [hx, hy] = mitte(hf);
    const hatFoerster = stand.gebaeude.some((g) => {
      if (g.art !== 'foerster' || g.besitzer !== sp) return false;
      const [fx, fy] = mitte(g);
      return Math.hypot(fx - hx, fy - hy) <= r;
    });
    if (hatFoerster || !kannZahlen(stand, sp, hf.insel, 'foerster', reserve)) continue;
    const platz = findeBauplatz(
      stand,
      sp,
      'foerster',
      hf.insel,
      (x, y, _n, neu) => {
        const d = Math.hypot(x + 0.5 - hx, y + 0.5 - hy);
        return d > r - 1 ? null : neu * 2 + d;
      },
      [Math.floor(hx - r), Math.floor(hy - r), Math.ceil(hx + r), Math.ceil(hy + r)],
    );
    // Ein Versuch je Handlung: Findet sich kein Platz, ist der Holzfäller
    // eingebaut, und die Suche hielte sonst jede Handlung auf.
    return !!platz && setze(stand, sp, 'foerster', platz);
  }
  return false;
}

/**
 * Warten Häuser nur noch auf seltene Baustoffe (Ziegel, Werkzeug, Glas),
 * kauft der Bot sie beim Händler, solange die Kasse ein Polster hat. Ein
 * Mensch mit 10 000 Talern ließe seine Vorhut auch nicht am Werkzeug hängen.
 */
function kaufeFuerAufstieg(stand: Spielstand, sp: number, l: Lage): void {
  if (stand.spieler[sp].taler < 1500) return;
  for (const h of l.haeuser) {
    const idx = STUFEN.indexOf(h.haus!.stufe);
    if (idx >= 3 || h.haus!.zaehler < WERTE.aufstieg.dauer || !aufstiegOffen(l, idx + 1)) continue;
    const lager = stand.inseln[h.insel].lager;
    const kosten = STUFENWERTE[STUFEN[idx + 1]].aufstieg;
    for (const b of ['ziegel', 'werkzeug', 'glas'] as const) {
      const fehlt = Math.ceil((kosten[b] ?? 0) - lager[b]);
      if (fehlt > 0) befehl(stand, sp, { art: 'handel', insel: h.insel, ware: b, menge: fehlt });
    }
    return;
  }
}

// ---------------------------------------------------------------------------
// Kampf (nur „schwer“)
// ---------------------------------------------------------------------------

function kampfHandlung(stand: Spielstand, sp: number, l: Lage): boolean {
  if (!stand.einstellungen.kampf || l.hoechste < 2) return false;
  const heimat = l.heimat;
  const werft = stand.gebaeude.find((g) => g.art === 'werft' && g.besitzer === sp);
  const krieger = stand.schiffe.filter((s) => s.besitzer === sp && s.art === 'kriegsschiff');
  if (!werft) {
    if (stand.spieler[sp].taler < 2500 || !kannZahlen(stand, sp, heimat, 'werft', 1500)) return false;
    return baueBetrieb(stand, sp, 'werft', heimat) === 'gebaut';
  }
  if (krieger.length < 1 && !werft.bau && stand.spieler[sp].taler > 3000) {
    const lager = stand.inseln[werft.insel].lager;
    if (lager.werkzeug < 4) befehl(stand, sp, { art: 'handel', insel: werft.insel, ware: 'werkzeug', menge: Math.ceil(4 - lager.werkzeug) });
    if (befehl(stand, sp, { art: 'schiffBauen', werft: werft.id, schiff: 'kriegsschiff' }).ok) return true;
  }
  // Gedämpft (Robin, 29.11.2026): eine Pause nach jeder eigenen Eroberung,
  // ein Mindestabstand zwischen zwei Bot-Eroberungen überhaupt, und eine
  // frisch eroberte Insel bleibt eine Stunde unangetastet — sonst eroberten
  // sich drei schwere Bots ihre Kolonien vierzehnmal in zwei Stunden hin und her.
  const bot = stand.spieler[sp].bot!;
  if (stand.takt < bot.naechsterAngriff) return false;
  // Wer seinen fairen Anteil hat, erobert nicht weiter (wie beim Gründen).
  if (inselnVon(stand, sp).length >= fairerAnteil(stand)) return false;
  // Der Abstand wird beim Erobern selbst durchgesetzt (`verbucheEroberungen`);
  // hier spart er nur Angriffe, die ohnehin warten müssten.
  if (stand.takt - (stand.letzteBotEroberung ?? -Infinity) < WERTE.kampf.botAbstand) return false;
  for (const s of krieger) {
    if (s.angriff >= 0) continue;
    // Startinseln lässt der Bot in Ruhe: Wer seine Heimat verliert, hat kein Spiel mehr.
    let ziel: Gebaeude | null = null;
    let bestD = Infinity;
    for (const g of stand.gebaeude) {
      if (g.art !== 'kontor' || g.besitzer < 0 || g.besitzer === sp || stand.inseln[g.insel].startinsel) continue;
      const insel = stand.inseln[g.insel];
      if (insel.erobertAm >= 0 && stand.takt - insel.erobertAm < WERTE.kampf.inselSperre) continue;
      // Den Menschen greift ein Bot erst an, wenn der selbst Kriegsschiffe bauen kann (Stufe 3).
      const gegner = stand.spieler[g.besitzer];
      if (!gegner.bot && gegner.hoechsteStufe < 2) continue;
      const [cx, cy] = mitte(g);
      const d = Math.hypot(cx - s.x, cy - s.y);
      if (d < bestD) {
        bestD = d;
        ziel = g;
      }
    }
    if (ziel) befehl(stand, sp, { art: 'angriff', schiff: s.id, ziel: ziel.id });
  }
  return false;
}

// ---------------------------------------------------------------------------
// Die Handlung
// ---------------------------------------------------------------------------

/** Eine Handlung des Bots: höchstens ein Bau (samt Straße), dazu Pflege von Sperren, Routen und Handel. */
export function botHandelt(stand: Spielstand, sp: number): void {
  const s = stand.spieler[sp];
  if (!s.bot) return;
  const w = BOTWERTE[s.bot.staerke];
  const heimat = s.heimat;
  if (heimat < 0 || stand.inseln[heimat].besitzer !== sp) return;
  sicher(stand);
  const l = lage(stand, sp);

  pflegeAuftraege(stand, sp, l);
  kaufeFuerAufstieg(stand, sp, l);
  pflegeRouten(stand, sp, l);

  if (!stand.gebaeude.some((g) => g.besitzer === sp && g.art === 'marktplatz')) {
    if (kannZahlen(stand, sp, heimat, 'marktplatz', w.reserveBetrieb)) {
      const kontor = ersterKontor(stand, sp, heimat)!;
      baueDienst(stand, sp, heimat, 'marktplatz', [kontor]);
    }
    return;
  }

  // Sperren nach Kettenlage (Probe: Bürger erst, wenn ihr Brot reicht).
  for (let nach = 1; nach < STUFEN.length; nach++) {
    const gesperrt = !kettenBereit(l, nach);
    if (s.aufstiegSperre[nach] !== gesperrt) befehl(stand, sp, { art: 'aufstiegSperre', stufe: STUFEN[nach], gesperrt });
  }

  // Dienste vor jeder Ware, sobald ein Haus sie braucht und nicht erreicht:
  // Ohne Kapelle fehlt jedem Bürgerhaus ein Sechstel, egal wie viel Brot im Lager liegt.
  for (const d of ['kapelle', 'wirtshaus', 'badehaus'] as Dienst[]) {
    const ohne = (h: Gebaeude) => h.insel === heimat && ((stand.abgeleitet.dienste.get(h.id) ?? 0) & DIENSTBIT[d]) === 0;
    let unversorgt = l.haeuser.filter((h) => ohne(h) && STUFENWERTE[h.haus!.stufe].dienste.includes(d));
    // Vorsorge: Wirtshaus und Badehaus schon für die Stufe davor, solange die
    // Stadt noch Platz hat. Erst gebaut, wenn das erste Adelshaus danach
    // fragte, fand das Badehaus am 29.11.2026 keinen Block mehr — eines für 14
    // Stadtpalais, und der ganze Adel saß bei Zufriedenheit 0. Nur mit Geld in
    // der Kasse und ohne zu warten: Die Vorsorge darf den Bot nicht anhalten.
    let vorsorge = false;
    if (!unversorgt.length && d !== 'kapelle' && s.taler >= BREMSE_AB_TALER) {
      unversorgt = l.haeuser.filter((h) => {
        const idx = STUFEN.indexOf(h.haus!.stufe);
        return ohne(h) && idx < 3 && STUFENWERTE[STUFEN[idx + 1]].dienste.includes(d);
      });
      vorsorge = true;
    }
    if (!unversorgt.length) continue;
    const art = d as GebaeudeId;
    if (STUFEN.indexOf(GEBAEUDE[art].stufe) > l.hoechste) continue;
    if (!kannZahlen(stand, sp, heimat, art, w.reserveBetrieb)) {
      if (vorsorge) continue;
      kaufeFehlendes(stand, sp, heimat, art, w.reserveBetrieb);
      return;
    }
    if (baueDienst(stand, sp, heimat, art, unversorgt) === 'gebaut') return;
    if (vorsorge) continue;
    // Ist die Stadt um diese Häuser schon dicht, steht der erste Dienst
    // seiner Art notfalls etwas abseits: Ohne ihn bliebe die ganze Stufe
    // gesperrt, mit ihm finden wenigstens die nächsten Häuser Anschluss.
    if (!dienstZentren(stand, sp, heimat, d).length && baueDienst(stand, sp, heimat, art, unversorgt, true) === 'gebaut') return;
  }

  if (pflegeWald(stand, sp, l, w.reserveBetrieb)) return;
  if (flotteAusbauen(stand, sp, l)) return;
  if (s.bot.staerke === 'schwer' && w.angriff && kampfHandlung(stand, sp, l)) return;

  for (const ware of PRUEFREIHENFOLGE) {
    const herstellerArt = HERSTELLER[ware];
    if (STUFEN.indexOf(GEBAEUDE[herstellerArt].stufe) > l.hoechste) continue;
    if (!istKnapp(l, ware)) continue;
    const ziel = kettenanfang(l, ware);
    const art = HERSTELLER[ziel];
    if (STUFEN.indexOf(GEBAEUDE[art].stufe) > l.hoechste) continue;
    // Wo? Eine Fruchtbarkeit bestimmt die Inseln; sonst zuerst daheim, dann auf den Kolonien.
    const f = GEBAEUDE[art].lage.fruchtbarkeit ?? null;
    const eigene = inselnVon(stand, sp);
    // Ohne Fruchtbarkeit zuerst daheim, dann auf Kolonien (`koloniePlaetze`).
    const kandidaten = f
      ? eigene.filter((i) => stand.inseln[i].fruchtbarkeiten.includes(f)).sort((x, y) => (x === heimat ? -1 : y === heimat ? 1 : x - y))
      : [heimat, ...koloniePlaetze(l, art)];
    // Eine neue Kette fängt der Bot erst an, wenn er sie ganz bezahlen kann
    // (Probe: eine halbe Brotkette kostet Unterhalt und liefert nichts).
    const neueKette = leistung(l, ware) === 0;
    const reserve = w.reserveBetrieb + (neueKette ? kettenpreis(ware) - GEBAEUDE[art].kosten.taler : 0);
    let bezahlbar = false;
    let kolonieWartet = false;
    let heimatVoll = false;
    for (const insel of kandidaten) {
      // Auf eine Kolonie ohne Fruchtbarkeitsgrund nur, wenn daheim kein Platz ist —
      // nicht schon, weil daheim gerade Bretter fehlen.
      if (!f && insel !== heimat && !heimatVoll) break;
      if (!kannZahlen(stand, sp, insel, art, reserve)) {
        kaufeFehlendes(stand, sp, insel, art, reserve);
        // Reicht die Kasse und fehlen nur Baustoffe auf einer Kolonie, bringt
        // die Route sie. Darauf zu warten, darf nicht die ganze Suche anhalten:
        // Sonst stand wegen einer Erzinsel ohne Holz auch der Weinberg still.
        if (insel !== heimat && stand.spieler[sp].taler - GEBAEUDE[art].kosten.taler >= reserve) kolonieWartet = true;
        continue;
      }
      bezahlbar = true;
      const r = baueBetrieb(stand, sp, art, insel);
      if (r === 'gebaut') return;
      if (r === 'kein_platz' && baueAusdehnung(stand, sp, insel)) return;
      if (r === 'kein_platz' && insel === heimat) heimatVoll = true;
    }
    if (bezahlbar && !f) {
      continue;
    }
    if (!bezahlbar && kolonieWartet) continue;
    if (bezahlbar || kandidaten.length === 0) {
      // Nirgends Platz oder die Ware wächst auf keiner eigenen Insel: eine neue
      // einnehmen. Geht auch das nicht, die nächste Ware — ein unbaubarer
      // Betrieb darf den Bot nicht für immer anhalten.
      if (kolonieGruenden(stand, sp, f)) return;
      continue;
    }
    // Knapp, aber nicht bezahlbar: warten statt anderswo auszugeben — außer
    // die Bauern brauchen die Ware gar nicht; dann darf weiter eine Hütte
    // entstehen (Probe: sonst die Armutsfalle bei 20 Bewohnern).
    if (bauernBrauchen(ware)) return;
    break;
  }

  if (wachstumWartet(l)) return;
  if (kannZahlen(stand, sp, heimat, 'huette', w.reserveHaus)) {
    const r = baueHaus(stand, sp, heimat);
    if (r === 'kein_platz' && kannZahlen(stand, sp, heimat, 'marktplatz', w.reserveHaus)) {
      if (baueMarktErweiterung(stand, sp, heimat) !== 'gebaut') baueAusdehnung(stand, sp, heimat);
    }
  }
}

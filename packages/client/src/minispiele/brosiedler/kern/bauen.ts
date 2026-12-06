/**
 * Brosiedler-Kern: Bauen, Abreißen, Straßen, Stilllegen.
 *
 * `pruefeBauen` ist dieselbe Prüfung, die der Befehl macht, nur ohne
 * Wirkung. Die Oberfläche fragt sie für den Geist in der Bildmitte ab
 * (grün/rot und warum), statt die Lageregeln nachzubauen (CLAUDE.md: Der
 * Client bildet keine Regel nach).
 */

import {
  BAUSTOFFE,
  BERG,
  GEBAEUDE,
  HUEGEL,
  STRAND,
  STUFEN,
  WASSER,
  WERTE,
  WIESE,
  istGebaeudeId,
  istLager,
} from './katalog';
import type { GebaeudeId, Grund, Kosten } from './katalog';
import {
  belege,
  einflussAendern,
  feldGeaendert,
  freiImLager,
  gebaeudeMit,
  imEinfluss,
  markiere,
  melde,
  mitte,
  sicher,
} from './abgeleitet';
import { STRASSE_MAX, imFeld, rand } from './raster';
import type { Gebaeude, Spielstand } from './typen';

export type Bauprüfung =
  | { ok: true; insel: number; zahlInsel: number; hafen: number }
  | { ok: false; grund: Grund };

const ganz = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Die Insel, aus deren Lager ein Kontor auf einer neuen Insel bezahlt wird: die Heimat, sonst die erste eigene. */
export function heimatlager(stand: Spielstand, spieler: number): number {
  const s = stand.spieler[spieler];
  if (s.heimat >= 0 && stand.inseln[s.heimat].besitzer === spieler) return s.heimat;
  const eigene = stand.inseln.find((i) => i.besitzer === spieler);
  return eigene ? eigene.id : -1;
}

export function kannBezahlen(stand: Spielstand, spieler: number, insel: number, kosten: Kosten): Grund | null {
  if (stand.spieler[spieler].taler < kosten.taler) return 'taler';
  const lager = stand.inseln[insel]?.lager;
  if (!lager) return 'baustoffe';
  for (const b of BAUSTOFFE) if ((kosten[b] ?? 0) > lager[b] + 1e-9) return 'baustoffe';
  return null;
}

export function bezahle(stand: Spielstand, spieler: number, insel: number, kosten: Kosten): void {
  stand.spieler[spieler].taler -= kosten.taler;
  const lager = stand.inseln[insel].lager;
  for (const b of BAUSTOFFE) lager[b] = Math.max(0, lager[b] - (kosten[b] ?? 0));
}

export function pruefeBauen(
  stand: Spielstand,
  spieler: number,
  art: GebaeudeId,
  x: number,
  y: number,
  mitKosten = true,
): Bauprüfung {
  // Die Bauvorschau ist öffentlich: dieselbe Laufzeitprüfung wie im Befehl.
  if (!istGebaeudeId(art)) return { ok: false, grund: 'unbekanntes_gebaeude' };
  const def = GEBAEUDE[art];
  if (!def.baubar) return { ok: false, grund: 'nur_durch_aufstieg' };
  const s = stand.spieler[spieler];
  if (!s) return { ok: false, grund: 'unbekannter_spieler' };
  if (STUFEN.indexOf(def.stufe) > s.hoechsteStufe) return { ok: false, grund: 'stufe_fehlt' };
  if (def.kampf && !stand.einstellungen.kampf) return { ok: false, grund: 'kampf_aus' };
  if (!ganz(x) || !ganz(y)) return { ok: false, grund: 'ungueltig' };
  const k = stand.karte;
  const n = def.groesse;
  if (!imFeld(k, x, y) || !imFeld(k, x + n - 1, y + n - 1)) return { ok: false, grund: 'ausserhalb' };

  const inselId = k.insel[y * k.breite + x];
  if (inselId < 0) return { ok: false, grund: 'kein_land' };
  let strand = false;
  for (let dy = 0; dy < n; dy++) {
    for (let dx = 0; dx < n; dx++) {
      const i = (y + dy) * k.breite + x + dx;
      if (k.insel[i] !== inselId) return { ok: false, grund: 'kein_land' };
      const b = k.boden[i];
      // Minen stehen auch am Hang; alles andere nur auf Strand und Wiese (Plan, Abschnitt 4).
      if (!(b === STRAND || b === WIESE || (def.lage.berg && b === HUEGEL))) return { ok: false, grund: 'boden' };
      if (k.belegt[i] !== 0 || k.strasse[i]) return { ok: false, grund: 'belegt' };
      if (b === STRAND) strand = true;
    }
  }

  const insel = stand.inseln[inselId];
  let zahlInsel = inselId;
  if (insel.besitzer < 0) {
    if (art !== 'kontor') return { ok: false, grund: 'insel_frei' };
    if (!stand.schiffe.some((sch) => sch.besitzer === spieler && sch.art === 'handelsschiff')) {
      return { ok: false, grund: 'kein_schiff' };
    }
    zahlInsel = heimatlager(stand, spieler);
    if (zahlInsel < 0) return { ok: false, grund: 'kein_kontor' };
  } else if (insel.besitzer !== spieler) {
    return { ok: false, grund: 'fremde_insel' };
  } else {
    let draussen = false;
    for (let dy = 0; dy < n && !draussen; dy++) {
      for (let dx = 0; dx < n; dx++) {
        if (!imEinfluss(stand, spieler, (y + dy) * k.breite + x + dx)) {
          draussen = true;
          break;
        }
      }
    }
    // Marktplatz und Lagerhaus dürfen hinaus, solange ihr Kreis ans Gebiet anschließt (`ausdehnen`).
    if (draussen && !(def.ausdehnen && anschluss(stand, spieler, inselId, x + n / 2, y + n / 2, def.einfluss ?? 0))) {
      return { ok: false, grund: 'einfluss' };
    }
  }

  // Die Fruchtbarkeit zuerst: „Erz wächst hier nicht“ hilft mehr als „kein Berg“.
  if (def.lage.fruchtbarkeit && !insel.fruchtbarkeiten.includes(def.lage.fruchtbarkeit)) {
    return { ok: false, grund: 'fruchtbarkeit' };
  }
  const umrandung = rand(k, x, y, n);
  let hafen = -1;
  if (def.lage.ufer) {
    hafen = umrandung.find((i) => k.boden[i] === WASSER) ?? -1;
    if (hafen < 0) return { ok: false, grund: 'kein_ufer' };
  }
  if (def.lage.berg && !umrandung.some((i) => k.boden[i] === BERG)) return { ok: false, grund: 'kein_berg' };
  if (def.lage.strand && !strand) return { ok: false, grund: 'kein_strand' };
  if (def.lage.wald && baeumeUm(stand, x + n / 2, y + n / 2, WERTE.waldReichweite, x, y, n) < WERTE.waldBaeume) {
    return { ok: false, grund: 'kein_wald' };
  }
  if (mitKosten) {
    const grund = kannBezahlen(stand, spieler, zahlInsel, def.kosten);
    if (grund) return { ok: false, grund };
  }
  return { ok: true, insel: inselId, zahlInsel, hafen };
}

/** Bäume im Kreis um (cx, cy), ohne die Grundfläche selbst — die räumt der Bau ja. */
export function baeumeUm(stand: Spielstand, cx: number, cy: number, r: number, gx: number, gy: number, n: number): number {
  const k = stand.karte;
  let zahl = 0;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (!imFeld(k, x, y)) continue;
      if (x >= gx && x < gx + n && y >= gy && y < gy + n) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r * r) continue;
      if (k.baum[y * k.breite + x]) zahl += 1;
    }
  }
  return zahl;
}

export function neuesGebaeude(
  stand: Spielstand,
  spieler: number,
  art: GebaeudeId,
  x: number,
  y: number,
  drehung: number,
  insel: number,
  hafen: number,
): Gebaeude {
  const def = GEBAEUDE[art];
  const g: Gebaeude = {
    id: stand.naechsteId++,
    art,
    x,
    y,
    drehung: ((drehung % 4) + 4) % 4,
    besitzer: spieler,
    insel,
    stillgelegt: false,
    laeuft: false,
    fortschritt: 0,
    hafen,
    haus: def.haus
      ? { stufe: def.haus, zufriedenheit: WERTE.zufriedenheit.start, versorgung: WERTE.zufriedenheit.start, zaehler: 0, mangel: 0, wartetAufPlatz: false }
      : null,
    beschuss: 0,
    bau: null,
    seit: stand.takt,
    wald: 0,
  };
  const k = stand.karte;
  for (let dy = 0; dy < def.groesse; dy++) {
    for (let dx = 0; dx < def.groesse; dx++) {
      const i = (y + dy) * k.breite + x + dx;
      if (k.baum[i]) {
        k.baum[i] = 0;
        feldGeaendert(stand, i);
      }
    }
  }
  if (def.lage.wald) g.wald = baeumeUm(stand, x + def.groesse / 2, y + def.groesse / 2, WERTE.waldReichweite, x, y, def.groesse);
  stand.gebaeude.push(g);
  stand.abgeleitet.nachId.set(g.id, g);
  belege(stand, g, g.id);
  einflussAendern(stand, g, 1);
  markiere(stand, insel);
  stand.gebaeudeVersion += 1;
  return g;
}

export function bauen(
  stand: Spielstand,
  spieler: number,
  art: GebaeudeId,
  x: number,
  y: number,
  drehung = 0,
): { ok: true; id: number } | { ok: false; grund: Grund } {
  const p = pruefeBauen(stand, spieler, art, x, y);
  if (!p.ok) return p;
  bezahle(stand, spieler, p.zahlInsel, GEBAEUDE[art].kosten);
  const insel = stand.inseln[p.insel];
  const neueInsel = insel.besitzer < 0;
  if (neueInsel) insel.besitzer = spieler;
  const g = neuesGebaeude(stand, spieler, art, x, y, ganz(drehung) ? drehung : 0, p.insel, p.hafen);
  if (neueInsel) {
    const s = stand.spieler[spieler];
    if (s.heimat < 0) s.heimat = p.insel;
    melde(stand, spieler, 'insel_gegruendet', { insel: p.insel });
  }
  return { ok: true, id: g.id };
}

export function entferneGebaeude(stand: Spielstand, g: Gebaeude): void {
  einflussAendern(stand, g, -1);
  belege(stand, g, 0);
  stand.gebaeude.splice(stand.gebaeude.indexOf(g), 1);
  stand.abgeleitet.nachId.delete(g.id);
  stand.abgeleitet.anschluss.delete(g.id);
  stand.abgeleitet.dienste.delete(g.id);
  markiere(stand, g.insel);
  stand.gebaeudeVersion += 1;
}

export function abreissen(stand: Spielstand, spieler: number, id: number): { ok: true } | { ok: false; grund: Grund } {
  if (!ganz(id)) return { ok: false, grund: 'ungueltig' };
  const g = gebaeudeMit(stand, id);
  if (!g) return { ok: false, grund: 'nicht_gefunden' };
  if (g.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
  if (g.art === 'kontor' && !stand.gebaeude.some((o) => o !== g && o.art === 'kontor' && o.insel === g.insel)) {
    // Ein Insel ohne Kontor hätte ein Lager ohne Gebäude und einen Besitzer
    // ohne Anspruch; das Aufgeben einer Insel ist kein Befehl (Kampf nimmt sie).
    return { ok: false, grund: 'kontor_letztes' };
  }
  // Erstattet wird nach dem Bauplan der Hütte, wenn ein Haus aufgestiegen ist:
  // Aufstiegskosten zurückzugeben, lüde zum Abreißen-und-neu-Bauen ein.
  const def = GEBAEUDE[g.art];
  const kosten = def.baubar ? def.kosten : GEBAEUDE.huette.kosten;
  const lager = stand.inseln[g.insel].lager;
  entferneGebaeude(stand, g);
  for (const b of BAUSTOFFE) {
    const zurueck = Math.floor((kosten[b] ?? 0) * WERTE.abrissErstattung);
    if (zurueck > 0) lager[b] += Math.min(zurueck, freiImLager(stand, g.insel, b));
  }
  return { ok: true };
}

function strassenfeldOk(stand: Spielstand, spieler: number, x: number, y: number): number {
  const k = stand.karte;
  if (!ganz(x) || !ganz(y) || !imFeld(k, x, y)) return -1;
  const i = y * k.breite + x;
  const inselId = k.insel[i];
  if (inselId < 0 || stand.inseln[inselId].besitzer !== spieler) return -1;
  const b = k.boden[i];
  if (b !== STRAND && b !== WIESE && b !== HUEGEL) return -1;
  if (k.belegt[i] !== 0 || k.strasse[i]) return -1;
  if (!imEinfluss(stand, spieler, i)) return -1;
  return i;
}

/** Was eine Straße über diese Felder täte — ohne Wirkung. */
export interface Strassenprüfung {
  /** Felder (Index), auf die Straße käme, in der Reihenfolge der Liste. */
  neu: number[];
  /** Felder, auf die keine Straße darf (belegt, Wasser, Berg, außer Einfluss). Schon liegende Straße zählt nicht dazu. */
  gesperrt: number[];
  preis: number;
  /** null = der Befehl ginge durch. */
  grund: Grund | null;
}

/**
 * Dieselbe Prüfung wie `strasse`, nur ohne Wirkung. Die Oberfläche zeigt
 * damit beim Ziehen grün oder rot und den Preis, bevor sie den Befehl
 * schickt — statt die Lageregeln einer Straße nachzubauen (CLAUDE.md).
 */
export function pruefeStrasse(stand: Spielstand, spieler: number, felder: [number, number][]): Strassenprüfung {
  const aus: Strassenprüfung = { neu: [], gesperrt: [], preis: 0, grund: null };
  if (!stand.spieler[spieler] || !Array.isArray(felder) || felder.length === 0 || felder.length > STRASSE_MAX) return { ...aus, grund: 'ungueltig' };
  sicher(stand);
  const k = stand.karte;
  const gesehen = new Set<number>();
  for (const f of felder) {
    if (!Array.isArray(f)) return { ...aus, grund: 'ungueltig' };
    const i = strassenfeldOk(stand, spieler, f[0], f[1]);
    if (i >= 0) {
      if (!gesehen.has(i)) aus.neu.push(i);
      gesehen.add(i);
    } else if (ganz(f[0]) && ganz(f[1]) && imFeld(k, f[0], f[1])) {
      const j = f[1] * k.breite + f[0];
      if (!k.strasse[j] && !gesehen.has(j)) aus.gesperrt.push(j);
      gesehen.add(j);
    }
  }
  aus.preis = aus.neu.length * WERTE.strasseKosten;
  if (aus.neu.length === 0) aus.grund = 'keine_strasse';
  else if (stand.spieler[spieler].taler < aus.preis) aus.grund = 'taler';
  return aus;
}

/** Legt Straße auf jedes erlaubte Feld der Liste. Schon gepflasterte Felder kosten nichts und stören nicht. */
export function strasse(
  stand: Spielstand,
  spieler: number,
  felder: [number, number][],
): { ok: true; id: number } | { ok: false; grund: Grund } {
  if (!Array.isArray(felder) || felder.length === 0 || felder.length > STRASSE_MAX) return { ok: false, grund: 'ungueltig' };
  const p = pruefeStrasse(stand, spieler, felder);
  if (p.grund) return { ok: false, grund: p.grund };
  const neu = p.neu;
  const preis = p.preis;
  stand.spieler[spieler].taler -= preis;
  const k = stand.karte;
  for (const i of neu) {
    k.strasse[i] = 1;
    k.baum[i] = 0;
    feldGeaendert(stand, i);
    markiere(stand, k.insel[i]);
  }
  return { ok: true, id: neu.length };
}

export function strasseEntfernen(
  stand: Spielstand,
  spieler: number,
  felder: [number, number][],
): { ok: true; id: number } | { ok: false; grund: Grund } {
  if (!Array.isArray(felder) || felder.length === 0 || felder.length > STRASSE_MAX) return { ok: false, grund: 'ungueltig' };
  const k = stand.karte;
  let zahl = 0;
  for (const f of felder) {
    if (!Array.isArray(f) || !ganz(f[0]) || !ganz(f[1]) || !imFeld(k, f[0], f[1])) continue;
    const i = f[1] * k.breite + f[0];
    const inselId = k.insel[i];
    if (!k.strasse[i] || inselId < 0 || stand.inseln[inselId].besitzer !== spieler) continue;
    k.strasse[i] = 0;
    feldGeaendert(stand, i);
    markiere(stand, inselId);
    zahl += 1;
  }
  return zahl > 0 ? { ok: true, id: zahl } : { ok: false, grund: 'keine_strasse' };
}

export function stilllegen(
  stand: Spielstand,
  spieler: number,
  id: number,
  still: boolean,
): { ok: true } | { ok: false; grund: Grund } {
  if (!ganz(id)) return { ok: false, grund: 'ungueltig' };
  const g = gebaeudeMit(stand, id);
  if (!g) return { ok: false, grund: 'nicht_gefunden' };
  if (g.besitzer !== spieler) return { ok: false, grund: 'nicht_eigen' };
  const def = GEBAEUDE[g.art];
  if (def.haus || istLager(g.art)) return { ok: false, grund: 'kein_betrieb' };
  g.stillgelegt = !!still;
  if (g.stillgelegt) {
    g.laeuft = false;
    g.fortschritt = 0;
  }
  markiere(stand, g.insel);
  return { ok: true };
}

export { mitte };

/**
 * Schließt ein Einflusskreis um (cx, cy) mit Radius r an das eigene Gebiet auf
 * dieser Insel an? Mindestens ein Feld darin muss schon im Einfluss liegen —
 * sonst entstünde eine Enklave, zu der keine Straße führt.
 */
function anschluss(stand: Spielstand, spieler: number, insel: number, cx: number, cy: number, r: number): boolean {
  if (r <= 0) return false;
  const k = stand.karte;
  const r2 = r * r;
  const xa = Math.max(0, Math.floor(cx - r));
  const xb = Math.min(k.breite - 1, Math.ceil(cx + r));
  const ya = Math.max(0, Math.floor(cy - r));
  const yb = Math.min(k.hoehe - 1, Math.ceil(cy + r));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy > r2) continue;
      const i = y * k.breite + x;
      if (k.insel[i] === insel && imEinfluss(stand, spieler, i)) return true;
    }
  }
  return false;
}

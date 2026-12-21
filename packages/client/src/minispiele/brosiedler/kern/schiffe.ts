/**
 * Brosiedler-Kern: Schiffe, Handelsrouten, fahrender Händler, Kampf, Piraten.
 *
 * Schiffe fahren Feld für Feld über das Wasser (A* in `raster.ts`). Position
 * und Kurs stehen im Zustand, damit die Bühne sie zeichnen kann, ohne selbst
 * zu rechnen. Wasserwege zwischen zwei Häfen werden zwischengespeichert:
 * Wasser ändert sich nie, und eine Route fährt immer dieselben Strecken.
 *
 * Kampf ist bewusst leicht (Plan, Abschnitt 5): keine Truppen, keine
 * Belagerung. Ein Kriegsschiff, das ein fremdes Kontor lange genug beschießt,
 * übernimmt die ganze Insel samt Gebäuden und Lager. Zurückgeschossen wird
 * automatisch: Wachtürme und Kriegsschiffe zielen auf Piraten und auf
 * Schiffe, die gerade etwas von ihrem Besitzer angreifen. Ein bloß
 * vorbeifahrendes fremdes Kriegsschiff bleibt unbehelligt — sonst stünden
 * alle Siedler ab Stufe 3 im Dauerkrieg, ohne dass jemand angegriffen hätte.
 */

import type { Schiffsart, Ware } from './katalog';
import { SCHIFFE, WAREN, WASSER, WERTE, kaufpreis, sofortKaufpreis, sofortVerkaufpreis, verkaufpreis } from './katalog';
import type { Grund } from './katalog';
import {
  einflussAendern,
  freiImLager,
  gebaeudeMit,
  markiere,
  melde,
  mitte,
} from './abgeleitet';
import { wasserweg, zufall } from './raster';
import type { Gebaeude, Route, Schiff, Spielstand } from './typen';

const SCHIFFSNAMEN = ['Möwe', 'Seestern', 'Brise', 'Hoffnung', 'Kogge', 'Delfin', 'Albatros', 'Bernstein', 'Nordlicht', 'Flunder', 'Wellenreiter', 'Lotse'];

const ganz = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function neuesSchiff(stand: Spielstand, besitzer: number, art: Schiffsart, feld: number): Schiff {
  const k = stand.karte;
  const id = stand.naechsteId++;
  const s: Schiff = {
    id,
    art,
    besitzer,
    name: SCHIFFSNAMEN[id % SCHIFFSNAMEN.length],
    x: (feld % k.breite) + 0.5,
    y: Math.floor(feld / k.breite) + 0.5,
    kurs: 0,
    zustand: 'liegt',
    weg: [],
    wegIndex: 0,
    warten: 0,
    ladung: {},
    route: null,
    halt: 0,
    lebenspunkte: SCHIFFE[art].lebenspunkte,
    angriff: -1,
    ziel: -1,
    merker: 0,
    beute: -1,
  };
  stand.schiffe.push(s);
  return s;
}

export function schiffMit(stand: Spielstand, id: number): Schiff | undefined {
  return stand.schiffe.find((s) => s.id === id);
}

export function feldVon(stand: Spielstand, s: Schiff): number {
  const k = stand.karte;
  const x = Math.min(k.breite - 1, Math.max(0, Math.floor(s.x)));
  const y = Math.min(k.hoehe - 1, Math.max(0, Math.floor(s.y)));
  return y * k.breite + x;
}

export function ladungSumme(s: Schiff): number {
  let summe = 0;
  for (const w of Object.keys(s.ladung) as Ware[]) summe += s.ladung[w] ?? 0;
  return summe;
}

/** Wasserweg mit Zwischenspeicher. */
export function weg(stand: Spielstand, start: number, ziel: number): number[] | null {
  const n = stand.karte.breite * stand.karte.hoehe;
  const schluessel = start * n + ziel;
  const cache = stand.abgeleitet.wege;
  if (cache.has(schluessel)) return cache.get(schluessel)!;
  const w = wasserweg(stand.karte, start, ziel);
  // Nicht unbegrenzt wachsen lassen: Piraten jagen bewegliche Ziele.
  if (cache.size > 4000) cache.clear();
  cache.set(schluessel, w);
  return w;
}

/** Setzt einen neuen Weg; `false`, wenn das Ziel nicht erreichbar ist. */
export function setzeKurs(stand: Spielstand, s: Schiff, ziel: number, merken = true): boolean {
  const start = feldVon(stand, s);
  const w = merken ? weg(stand, start, ziel) : wasserweg(stand.karte, start, ziel);
  if (!w) return false;
  s.weg = w;
  s.wegIndex = 0;
  s.zustand = w.length ? 'faehrt' : 'liegt';
  return true;
}

/** Ein Takt Fahrt. Gibt `true` zurück, wenn das Schiff am Ende seines Weges steht. */
export function bewege(stand: Spielstand, s: Schiff): boolean {
  const k = stand.karte;
  let rest = SCHIFFE[s.art].tempo;
  while (rest > 1e-9 && s.wegIndex < s.weg.length) {
    const ziel = s.weg[s.wegIndex];
    const zx = (ziel % k.breite) + 0.5;
    const zy = Math.floor(ziel / k.breite) + 0.5;
    const dx = zx - s.x;
    const dy = zy - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 1e-9) s.kurs = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    if (d <= rest) {
      s.x = zx;
      s.y = zy;
      rest -= d;
      s.wegIndex += 1;
    } else {
      s.x += (dx / d) * rest;
      s.y += (dy / d) * rest;
      rest = 0;
    }
  }
  if (s.wegIndex >= s.weg.length) {
    s.weg = [];
    s.wegIndex = 0;
    s.zustand = 'liegt';
    return true;
  }
  return false;
}

/** Hafen des ersten eigenen Kontors auf einer Insel, sonst -1. */
export function hafenAuf(stand: Spielstand, insel: number, besitzer: number): number {
  for (const g of stand.gebaeude) if (g.art === 'kontor' && g.insel === insel && g.besitzer === besitzer && g.hafen >= 0) return g.hafen;
  return -1;
}

// ---------------------------------------------------------------------------
// Handelsrouten
// ---------------------------------------------------------------------------

export function pruefeRoute(stand: Spielstand, spieler: number, route: Route): Grund | null {
  if (!route || !Array.isArray(route.halte) || route.halte.length < 2 || route.halte.length > 8) return 'route_ungueltig';
  for (const h of route.halte) {
    if (!h || !ganz(h.insel) || !stand.inseln[h.insel]) return 'route_ungueltig';
    if (stand.inseln[h.insel].besitzer !== spieler || hafenAuf(stand, h.insel, spieler) < 0) return 'kein_kontor';
    if (!Array.isArray(h.laden) || !Array.isArray(h.entladen)) return 'route_ungueltig';
    for (const l of h.laden) {
      if (!l || !(WAREN as readonly string[]).includes(l.ware) || !ganz(l.menge) || l.menge < 0 || l.menge > SCHIFFE.handelsschiff.laderaum) {
        return 'route_ungueltig';
      }
    }
    for (const w of h.entladen) if (!(WAREN as readonly string[]).includes(w)) return 'route_ungueltig';
  }
  return null;
}

/** Löschen und Laden an einem Halt. Erst löschen, damit Platz für die neue Ladung ist. */
export function bedieneHalt(stand: Spielstand, s: Schiff, haltIndex: number): void {
  const h = s.route!.halte[haltIndex];
  const insel = stand.inseln[h.insel];
  for (const w of h.entladen) {
    const menge = s.ladung[w] ?? 0;
    if (menge <= 0) continue;
    const ab = Math.min(menge, freiImLager(stand, h.insel, w));
    insel.lager[w] += ab;
    if (menge - ab > 1e-9) s.ladung[w] = menge - ab;
    else delete s.ladung[w];
  }
  for (const l of h.laden) {
    const frei = SCHIFFE[s.art].laderaum - ladungSumme(s);
    const hat = s.ladung[l.ware] ?? 0;
    const auf = Math.floor(Math.min(l.menge - hat, insel.lager[l.ware], frei));
    if (auf <= 0) continue;
    insel.lager[l.ware] -= auf;
    s.ladung[l.ware] = hat + auf;
  }
}

function routeTakt(stand: Spielstand, s: Schiff): void {
  const route = s.route!;
  if (s.zustand === 'laedt') {
    s.warten -= 1;
    if (s.warten <= 0) s.zustand = 'liegt';
    return;
  }
  if (s.zustand === 'liegt') {
    // Nächsten erreichbaren Halt suchen; verlorene Inseln werden übersprungen.
    for (let versuch = 0; versuch < route.halte.length; versuch++) {
      const h = route.halte[s.halt % route.halte.length];
      const hafen = stand.inseln[h.insel].besitzer === s.besitzer ? hafenAuf(stand, h.insel, s.besitzer) : -1;
      if (hafen >= 0 && setzeKurs(stand, s, hafen)) {
        s.ziel = hafen;
        break;
      }
      s.halt = (s.halt + 1) % route.halte.length;
    }
    if (s.zustand === 'liegt' && s.ziel >= 0 && feldVon(stand, s) === s.ziel) {
      ankommen(stand, s);
    }
    return;
  }
  if (bewege(stand, s)) ankommen(stand, s);
}

function ankommen(stand: Spielstand, s: Schiff): void {
  const route = s.route!;
  const idx = s.halt % route.halte.length;
  const h = route.halte[idx];
  if (stand.inseln[h.insel].besitzer === s.besitzer) bedieneHalt(stand, s, idx);
  // Online gefahren: Ein offline angefangener Umlauf zählt nicht mehr dazu.
  delete s.nachUmlauf;
  s.halt = (idx + 1) % route.halte.length;
  s.zustand = 'laedt';
  s.warten = WERTE.liegezeit;
  s.ziel = -1;
}

// ---------------------------------------------------------------------------
// Werft
// ---------------------------------------------------------------------------

function werftTakt(stand: Spielstand, eileFuer?: number): void {
  for (const g of stand.gebaeude) {
    if (!g.bau || g.stillgelegt) continue;
    // Siedler-Eile: Bauzeit halbiert, nur für den Spieler mit der Karte.
    g.bau.rest -= g.besitzer === eileFuer ? 2 : 1;
    if (g.bau.rest > 0) continue;
    const art = g.bau.art;
    g.bau = null;
    const s = neuesSchiff(stand, g.besitzer, art, g.hafen);
    melde(stand, g.besitzer, 'schiff_fertig', { schiff: s.id, art });
  }
}

// ---------------------------------------------------------------------------
// Fahrender Händler
// ---------------------------------------------------------------------------

/**
 * Der Händler fährt reihum die Kontore der Siedler an, deren Besitzer
 * Handelsaufträge haben (gibt es keine, alle). Legt er an, arbeitet er die
 * Aufträge mit dem Lager dieser Insel ab, zu seinen günstigen Preisen.
 * Gemerkt wird das Ziel als Kontor-Id in `merker`, nicht als Listenplatz:
 * Kommt ein Kontor dazu, verrutschte sonst die ganze Reihenfolge.
 */
function haendlerTakt(stand: Spielstand, s: Schiff): void {
  if (s.zustand === 'laedt') {
    s.warten -= 1;
    if (s.warten <= 0) s.zustand = 'liegt';
    return;
  }
  if (s.zustand === 'liegt') {
    const alle = stand.gebaeude.filter((g) => g.art === 'kontor' && g.hafen >= 0 && g.besitzer >= 0);
    const mitAuftrag = alle.filter((g) => (stand.spieler[g.besitzer]?.handelsauftraege.length ?? 0) > 0);
    const kontore = (mitAuftrag.length ? mitAuftrag : alle).sort((x, y) => x.id - y.id);
    if (!kontore.length) return;
    const naechstes = kontore.find((g) => g.id > s.merker) ?? kontore[0];
    s.merker = naechstes.id;
    if (!setzeKurs(stand, s, naechstes.hafen)) return;
    if (s.zustand === 'liegt') anlegen(stand, s);
    return;
  }
  if (bewege(stand, s)) anlegen(stand, s);
}

function anlegen(stand: Spielstand, s: Schiff): void {
  s.zustand = 'laedt';
  s.warten = WERTE.haendler.liegezeit;
  const kontor = gebaeudeMit(stand, s.merker);
  if (kontor && kontor.besitzer >= 0 && stand.inseln[kontor.insel].besitzer === kontor.besitzer) {
    haendlerBesuch(stand, kontor.besitzer, kontor.insel);
  }
}

/** Arbeitet die stehenden Aufträge eines Siedlers am Lager einer Insel ab. */
export function haendlerBesuch(stand: Spielstand, spieler: number, inselId: number): void {
  const s = stand.spieler[spieler];
  if (!s || !s.handelsauftraege.length) return;
  const lager = stand.inseln[inselId].lager;
  const h = stand.haendler;
  let gekauft = 0;
  let verkauft = 0;
  let taler = 0;
  for (const a of s.handelsauftraege) {
    if (a.richtung === 'kaufen') {
      let zahl = Math.floor(Math.min(a.grenze - lager[a.ware], h.vorrat[a.ware], freiImLager(stand, inselId, a.ware)));
      zahl = Math.min(zahl, Math.floor(s.taler / kaufpreis(a.ware)));
      if (zahl <= 0) continue;
      s.taler -= zahl * kaufpreis(a.ware);
      taler -= zahl * kaufpreis(a.ware);
      h.vorrat[a.ware] -= zahl;
      lager[a.ware] += zahl;
      gekauft += zahl;
    } else {
      const zahl = Math.floor(Math.min(lager[a.ware] - a.grenze, h.nachfrage[a.ware]));
      if (zahl <= 0) continue;
      s.taler += zahl * verkaufpreis(a.ware);
      taler += zahl * verkaufpreis(a.ware);
      h.nachfrage[a.ware] -= zahl;
      lager[a.ware] -= zahl;
      verkauft += zahl;
    }
  }
  melde(stand, spieler, 'haendler_besuch', { insel: inselId, gekauft, verkauft, taler: Math.round(taler) });
}

export function haendlerNachfuellen(stand: Spielstand): void {
  if (stand.takt % WERTE.haendler.nachfuellen !== 0) return;
  const max = WERTE.haendler.menge;
  for (const w of WAREN) {
    stand.haendler.vorrat[w] = Math.min(max, stand.haendler.vorrat[w] + 1);
    stand.haendler.nachfrage[w] = Math.min(max, stand.haendler.nachfrage[w] + 1);
  }
}

/**
 * Sofort-Handel am eigenen Kontor, ohne auf das Händlerschiff zu warten.
 * Bewusst teurer als die Aufträge beim Anlegen: Wer plant, spart.
 */
export function handel(
  stand: Spielstand,
  spieler: number,
  inselId: number,
  ware: Ware,
  menge: number,
): { ok: true; id: number } | { ok: false; grund: Grund } {
  if (!ganz(inselId) || !ganz(menge) || menge === 0 || Math.abs(menge) > 100) return { ok: false, grund: 'ungueltig' };
  if (!(WAREN as readonly string[]).includes(ware)) return { ok: false, grund: 'ungueltig' };
  const insel = stand.inseln[inselId];
  if (!insel || insel.besitzer !== spieler || hafenAuf(stand, inselId, spieler) < 0) return { ok: false, grund: 'kein_kontor' };
  const s = stand.spieler[spieler];
  const h = stand.haendler;
  if (menge > 0) {
    let zahl = Math.min(menge, Math.floor(h.vorrat[ware]));
    if (zahl <= 0) return { ok: false, grund: 'haendler_leer' };
    zahl = Math.min(zahl, Math.floor(freiImLager(stand, inselId, ware)));
    if (zahl <= 0) return { ok: false, grund: 'lager_voll' };
    zahl = Math.min(zahl, Math.floor(s.taler / sofortKaufpreis(ware)));
    if (zahl <= 0) return { ok: false, grund: 'taler' };
    s.taler -= zahl * sofortKaufpreis(ware);
    h.vorrat[ware] -= zahl;
    insel.lager[ware] += zahl;
    return { ok: true, id: zahl };
  }
  let zahl = Math.min(-menge, Math.floor(insel.lager[ware]));
  if (zahl <= 0) return { ok: false, grund: 'lager_leer' };
  zahl = Math.min(zahl, Math.floor(h.nachfrage[ware]));
  if (zahl <= 0) return { ok: false, grund: 'haendler_satt' };
  s.taler += zahl * sofortVerkaufpreis(ware);
  h.nachfrage[ware] -= zahl;
  insel.lager[ware] -= zahl;
  return { ok: true, id: zahl };
}

// ---------------------------------------------------------------------------
// Kampf
// ---------------------------------------------------------------------------

/** Die Insel wechselt den Besitzer, samt allen Gebäuden und dem Lager. */
export function erobere(stand: Spielstand, inselId: number, neu: number): void {
  const insel = stand.inseln[inselId];
  const alt = insel.besitzer;
  for (const g of stand.gebaeude) {
    if (g.insel !== inselId) continue;
    einflussAendern(stand, g, -1);
    g.besitzer = neu;
    einflussAendern(stand, g, 1);
    g.beschuss = 0;
    g.bau = null;
  }
  insel.besitzer = neu;
  insel.erobertAm = stand.takt;
  for (const s of stand.schiffe) {
    const ziel = s.angriff >= 0 ? gebaeudeMit(stand, s.angriff) : undefined;
    if (ziel && ziel.insel === inselId) s.angriff = -1;
  }
  if (alt >= 0) {
    const verlierer = stand.spieler[alt];
    if (verlierer.heimat === inselId) {
      const andere = stand.inseln.find((i) => i.besitzer === alt);
      verlierer.heimat = andere ? andere.id : -1;
    }
    melde(stand, alt, 'insel_verloren', { insel: inselId, an: neu });
  }
  const sieger = stand.spieler[neu];
  sieger.eroberungen += 1;
  if (sieger.bot) sieger.bot.naechsterAngriff = stand.takt + WERTE.kampf.botPause;
  if (sieger.heimat < 0) sieger.heimat = inselId;
  melde(stand, neu, 'insel_erobert', { insel: inselId, von: alt });
  markiere(stand, inselId);
  stand.gebaeudeVersion += 1;
}

function abstand(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Ist `ziel` für Schützen von `besitzer` ein Gegner? Piraten immer, sonst nur, wer gerade angreift. */
function feindlich(stand: Spielstand, besitzer: number, ziel: Schiff, schuetzeAngriff: number): boolean {
  if (ziel.besitzer === besitzer || ziel.art === 'haendlerschiff') return false;
  if (ziel.art === 'piratenschiff') return true;
  if (ziel.art !== 'kriegsschiff') return false;
  if (ziel.angriff >= 0) {
    const g = gebaeudeMit(stand, ziel.angriff);
    if (g && g.besitzer === besitzer) return true;
  }
  if (schuetzeAngriff >= 0) {
    const g = gebaeudeMit(stand, schuetzeAngriff);
    if (g && g.besitzer === ziel.besitzer) return true;
  }
  return false;
}

function naechsterFeind(stand: Spielstand, besitzer: number, x: number, y: number, weite: number, angriff: number): Schiff | null {
  let best: Schiff | null = null;
  let bestD = Infinity;
  for (const z of stand.schiffe) {
    if (z.lebenspunkte <= 0 || !feindlich(stand, besitzer, z, angriff)) continue;
    const d = abstand(x, y, z.x, z.y);
    if (d <= weite && d < bestD) {
      best = z;
      bestD = d;
    }
  }
  return best;
}

/** Je Kontor-Id: Treffer dieses Taktes je angreifendem Spieler. */
type Treffer = Map<number, Map<number, number>>;

function angriffTakt(stand: Spielstand, s: Schiff, treffer: Treffer): void {
  const ziel = gebaeudeMit(stand, s.angriff);
  if (!ziel || ziel.art !== 'kontor' || ziel.besitzer === s.besitzer || ziel.besitzer < 0) {
    s.angriff = -1;
    return;
  }
  const [cx, cy] = mitte(ziel);
  if (abstand(s.x, s.y, cx, cy) <= WERTE.kampf.angriffsweite) {
    s.weg = [];
    s.zustand = 'liegt';
    if (ziel.beschuss === 0) melde(stand, ziel.besitzer, 'kontor_beschossen', { insel: ziel.insel, schiff: s.id });
    // Nur zählen, noch nicht erobern: Eine Eroberung mitten in der
    // Schiffsschleife löschte die Ziele später verarbeiteter Schiffe und
    // drehte die Wachtürme um, bevor sie feuern — und bei zwei Angreifern
    // entschied der Platz in der Schiffsliste. Verbucht wird nach dem Takt.
    ziel.beschuss = Math.min(WERTE.kampf.kontorWiderstand, ziel.beschuss + 1);
    const jeAngreifer = treffer.get(ziel.id) ?? new Map<number, number>();
    jeAngreifer.set(s.besitzer, (jeAngreifer.get(s.besitzer) ?? 0) + 1);
    treffer.set(ziel.id, jeAngreifer);
    return;
  }
  if (s.zustand !== 'faehrt' || s.ziel !== ziel.hafen) {
    s.ziel = ziel.hafen;
    if (!setzeKurs(stand, s, ziel.hafen)) {
      s.angriff = -1;
      return;
    }
  }
  bewege(stand, s);
}

function feuer(stand: Spielstand): void {
  // Erst alle Schüsse sammeln, dann anwenden: Sonst hinge der Ausgang daran,
  // wer in der Liste zuerst steht.
  const schaden = new Map<number, { menge: number; von: number }>();
  const triff = (z: Schiff, menge: number, von: number) => {
    const alt = schaden.get(z.id);
    schaden.set(z.id, { menge: (alt?.menge ?? 0) + menge, von: alt?.von ?? von });
  };
  for (const s of stand.schiffe) {
    const def = SCHIFFE[s.art];
    if (s.besitzer < 0 || def.schaden <= 0) continue;
    const z = naechsterFeind(stand, s.besitzer, s.x, s.y, def.reichweite, s.angriff);
    if (z) triff(z, def.schaden, s.besitzer);
  }
  for (const g of stand.gebaeude) {
    if (g.art !== 'wachturm' || g.stillgelegt || g.besitzer < 0) continue;
    const [cx, cy] = mitte(g);
    const z = naechsterFeind(stand, g.besitzer, cx, cy, WERTE.kampf.wachturmReichweite, -1);
    if (z) triff(z, WERTE.kampf.wachturmSchaden, g.besitzer);
  }
  if (!schaden.size) return;
  for (const s of stand.schiffe) {
    const t = schaden.get(s.id);
    if (t) s.lebenspunkte -= t.menge;
  }
  const versenkt = stand.schiffe.filter((s) => s.lebenspunkte <= 0);
  for (const s of versenkt) {
    const von = schaden.get(s.id)!.von;
    if (s.art === 'piratenschiff' && stand.spieler[von]) stand.spieler[von].piratenVersenkt += 1;
    if (s.besitzer >= 0) melde(stand, s.besitzer, 'schiff_versenkt', { schiff: s.id, art: s.art });
    else melde(stand, von, 'schiff_versenkt', { schiff: s.id, art: s.art });
  }
  if (versenkt.length) stand.schiffe = stand.schiffe.filter((s) => s.lebenspunkte > 0);
}

// ---------------------------------------------------------------------------
// Piraten
// ---------------------------------------------------------------------------

function randfeld(stand: Spielstand): number {
  const k = stand.karte;
  const seite = Math.floor(zufall(stand) * 4);
  const pos = Math.floor(zufall(stand) * (seite < 2 ? k.breite : k.hoehe));
  const x = seite === 0 ? pos : seite === 1 ? pos : seite === 2 ? 0 : k.breite - 1;
  const y = seite === 0 ? 0 : seite === 1 ? k.hoehe - 1 : pos;
  return y * k.breite + x;
}

function naechsterRand(stand: Spielstand, s: Schiff): number {
  const k = stand.karte;
  const x = Math.floor(s.x);
  const y = Math.floor(s.y);
  const abst = [x, k.breite - 1 - x, y, k.hoehe - 1 - y];
  const m = abst.indexOf(Math.min(...abst));
  if (m === 0) return y * k.breite;
  if (m === 1) return y * k.breite + k.breite - 1;
  if (m === 2) return x;
  return (k.hoehe - 1) * k.breite + x;
}

function piratenTakt(stand: Spielstand): void {
  const p = WERTE.kampf;
  if (stand.takt >= stand.naechsterPirat) {
    stand.naechsterPirat = stand.takt + p.piratenAbstandMin + Math.floor(zufall(stand) * (p.piratenAbstandMax - p.piratenAbstandMin));
    if (stand.schiffe.filter((s) => s.art === 'piratenschiff').length < p.piratenMax) {
      const feld = randfeld(stand);
      if (stand.karte.boden[feld] === WASSER) {
        const s = neuesSchiff(stand, -1, 'piratenschiff', feld);
        s.merker = stand.takt + p.piratenDauer;
        melde(stand, -1, 'piraten_gesichtet', { schiff: s.id });
      }
    }
  }
  const weg: Schiff[] = [];
  for (const s of stand.schiffe) {
    if (s.art !== 'piratenschiff') continue;
    const abzug = stand.takt >= s.merker || ladungSumme(s) > 0;
    if (abzug) {
      const rand = naechsterRand(stand, s);
      if (s.ziel !== rand) {
        s.ziel = rand;
        s.beute = -1;
        setzeKurs(stand, s, rand, false);
      }
      if (bewege(stand, s)) weg.push(s);
      continue;
    }
    // Beute suchen, alle 15 Sekunden neu: Das Ziel fährt ja weiter.
    let opfer = s.beute >= 0 ? schiffMit(stand, s.beute) : undefined;
    if (!opfer || (stand.takt - s.id) % 15 === 0) {
      opfer = undefined;
      let bestD = 60;
      for (const z of stand.schiffe) {
        if (z.art !== 'handelsschiff' || ladungSumme(z) <= 0) continue;
        const d = abstand(s.x, s.y, z.x, z.y);
        if (d < bestD) {
          bestD = d;
          opfer = z;
        }
      }
      s.beute = opfer ? opfer.id : -1;
      if (opfer) setzeKurs(stand, s, feldVon(stand, opfer), false);
      else if (s.zustand === 'liegt') {
        // Kein Opfer in Sicht: ein Stück kreuzen.
        const k = stand.karte;
        const zx = Math.min(k.breite - 1, Math.max(0, Math.floor(s.x + (zufall(stand) * 2 - 1) * 30)));
        const zy = Math.min(k.hoehe - 1, Math.max(0, Math.floor(s.y + (zufall(stand) * 2 - 1) * 30)));
        const zf = zy * k.breite + zx;
        if (k.boden[zf] === WASSER) setzeKurs(stand, s, zf, false);
      }
    }
    bewege(stand, s);
    if (opfer && abstand(s.x, s.y, opfer.x, opfer.y) <= 1.5 && ladungSumme(opfer) > 0) {
      for (const w of Object.keys(opfer.ladung) as Ware[]) s.ladung[w] = (s.ladung[w] ?? 0) + (opfer.ladung[w] ?? 0);
      opfer.ladung = {};
      melde(stand, opfer.besitzer, 'piraten_ueberfall', { schiff: opfer.id });
    }
  }
  if (weg.length) stand.schiffe = stand.schiffe.filter((s) => !weg.includes(s));
}

// ---------------------------------------------------------------------------
// Ein Takt für alle Schiffe
// ---------------------------------------------------------------------------

export function schiffsUnterhalt(stand: Spielstand): number[] {
  const r = stand.spieler.map(() => 0);
  for (const s of stand.schiffe) if (s.besitzer >= 0 && r[s.besitzer] !== undefined) r[s.besitzer] += SCHIFFE[s.art].unterhalt;
  return r;
}

/**
 * Fällige Eroberungen nach dem Takt, mit dem Besitz vom Taktbeginn
 * gerechnet. Sieger ist, wer das Kontor in diesem Takt am häufigsten traf,
 * bei Gleichstand die kleinere Spieler-Id — fest, nicht nach Listenplatz.
 * Bots halten zwischen zwei Eroberungen `botAbstand` ein, auch wenn zwei
 * Angriffe zugleich liefen: Das Kontor bleibt dann sturmreif liegen.
 */
function verbucheEroberungen(stand: Spielstand, treffer: Treffer): void {
  const widerstand = WERTE.kampf.kontorWiderstand;
  for (const [kontorId, jeAngreifer] of [...treffer].sort((x, y) => x[0] - y[0])) {
    const ziel = gebaeudeMit(stand, kontorId);
    if (!ziel || ziel.besitzer < 0 || ziel.beschuss < widerstand) continue;
    let sieger = -1;
    let meiste = 0;
    for (const [sp, zahl] of [...jeAngreifer].sort((x, y) => x[0] - y[0])) {
      if (zahl > meiste) {
        meiste = zahl;
        sieger = sp;
      }
    }
    if (sieger < 0 || sieger === ziel.besitzer || !stand.spieler[sieger]) continue;
    const bot = !!stand.spieler[sieger].bot;
    if (bot && stand.takt - (stand.letzteBotEroberung ?? -Infinity) < WERTE.kampf.botAbstand) continue;
    erobere(stand, ziel.insel, sieger);
    if (bot) stand.letzteBotEroberung = stand.takt;
  }
}

export function schiffeTakt(stand: Spielstand, eileFuer?: number): void {
  werftTakt(stand, eileFuer);
  const getroffen: Treffer = new Map();
  for (const s of stand.schiffe) {
    if (s.art === 'piratenschiff') continue;
    if (s.art === 'haendlerschiff') {
      haendlerTakt(stand, s);
      continue;
    }
    if (s.angriff >= 0) {
      angriffTakt(stand, s, getroffen);
      continue;
    }
    if (s.route) {
      routeTakt(stand, s);
      continue;
    }
    if (s.zustand === 'faehrt' && bewege(stand, s)) s.ziel = -1;
  }
  if (stand.einstellungen.kampf) {
    piratenTakt(stand);
    feuer(stand);
    for (const g of stand.gebaeude) {
      if (g.art === 'kontor' && g.beschuss > 0 && !getroffen.has(g.id)) g.beschuss = Math.max(0, g.beschuss - WERTE.kampf.erholung);
    }
  }
  verbucheEroberungen(stand, getroffen);
}

export function pruefeAngriff(stand: Spielstand, spieler: number, s: Schiff, zielId: number): Grund | null {
  if (!stand.einstellungen.kampf) return 'kampf_aus';
  if (s.art !== 'kriegsschiff') return 'kein_kriegsschiff';
  const g: Gebaeude | undefined = gebaeudeMit(stand, zielId);
  if (!g || g.art !== 'kontor' || g.besitzer === spieler || g.besitzer < 0 || g.hafen < 0) return 'kein_ziel';
  return null;
}

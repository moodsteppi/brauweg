/**
 * BroLegends online: der Funk zwischen zwei Geräten (Tom, 08.12.2026).
 *
 * **Der Gastgeber rechnet die Welt** (kleinster menschlicher Sitz) und funkt
 * sie fünfzehnmal je Sekunde über das Gateway (`kartfunk`, am Modul vorbei):
 * Pinguine, Bauten, Monster, Vasallen, Geschosse, Felder — dazu die
 * Ereignisse seit dem letzten Funk, damit es beim Gast genauso blitzt und
 * klingt.
 *
 * **Der Gast bewegt nur seinen eigenen Pinguin.** Liefe auch der über den
 * Gastgeber, hinge jeder Schritt eine Funkrunde nach — ein Stick, der
 * 150 ms zu spät reagiert, fühlt sich kaputt an. Also gilt für Ort und
 * Blick des Gast-Pinguins dessen eigenes Gerät (`held.fern` beim
 * Gastgeber); alles andere — Leben, Schaden, Abklingzeiten, Stufen —
 * entscheidet der Gastgeber. Würfe und Pfad-Punkte schickt der Gast als
 * Befehl; der Gastgeber prüft sie wie die eigenen.
 *
 * Zwischen zwei Funksprüchen gleiten fremde Einheiten zum zuletzt gefunkten
 * Ort (`spiegelSchritt`), statt zu springen.
 */

import { autoNr, autoPer } from './kern/autoangriff';
import { rechneSicht } from './kern/blick';
import type { Element } from './kern/elemente';
import { FAEHIGKEITEN, PLAETZE, faehigkeit, faehigkeitNr } from './kern/faehigkeiten';
import { TASCHE } from './kern/laden';
import { AKTIV_REIHE, E, type Ereignis, type Feld, type FeldArt, type Geschoss, type GeschossArt, type Held, type Mauer, type Posten, type Vasall, type VasallTyp, type Welt, type Zielangabe, RUTSCH_DAUER, RUTSCH_TEMPO, VASALL, einheit, heldReichweite, heldTempo, kaufe, kaufePosten, leereZustaende, lerne, loese, nutze, sprungOrt, stellePosten, strudelZug, rutschLenken, tempoVon, verkaufe, waehle, waehleAuto, weite, wirke, wurfBereit } from './kern/welt';

/** So oft funkt ein Gerät (je Sekunde). */
const FUNK_HZ = 15;
/** Obergrenze der Zahlen in einem Funk (server/src/realtime/gateway.ts, BROLEGENDS_WERTE). */
export const WERTE_MAX = 800;
const KOPF = 9;
/** Je Pinguin: 9 Grundwerte, Kit, 4 Ränge, 4 Abklingzeiten, 22 Zustände und Uhren, 6 Taschenplätze, 7 weitere, 3 für die Wirkzeit (siehe `packeHeld`). */
const HELD_WERTE = 71;
const POSTEN_WERTE = 6;
const POSTEN_MAX = 8;
const MAUER_WERTE = 9;
const MAUERN_MAX = 6;
const VASALL_WERTE = 5;
const GESCHOSS_WERTE = 7;
const FELD_WERTE = 9;
const VASALLEN_MAX = 48;
const GESCHOSSE_MAX = 16;
const FELDER_MAX = 8;
/** Ereignisse je Funk (das Gateway nimmt höchstens acht Reihen zu je acht Zahlen). */
const EREIGNISSE_JE_FUNK = 8;

/** Hinten angehängt: die Begleiter (kern/begleiter.ts) — sie reisen in der Liste der Vasallen mit. */
const TYPEN: readonly VasallTyp[] = ['nah', 'fern', 'belagerer', 'krabbe', 'moewe', 'schneemann', 'irrlicht', 'fledermaus'];
// Neue Arten immer hinten anhängen: Die Stelle in der Liste ist die Zahl im Funk.
const GESCHOSSARTEN: readonly GeschossArt[] = ['ball', 'pfeil', 'kugel', 'zapfen', 'fisch', 'lawine', 'schnee', 'harpune', 'haken', 'feuer', 'frost', 'splitter', 'glut', 'funke', 'kiesel', 'schatten', 'kette', 'schneewurf'];
const FELDARTEN: readonly FeldArt[] = ['feuer', 'brocken', 'anker', 'wirbel', 'strudel', 'sturm'];

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/**
 * Das Kit (vier Fähigkeiten aus dem Draft) als eine Zahl: je Platz die Nummer der Fähigkeit plus eins (0 = leer),
 * zur Basis 64 — Platz Q ganz rechts.
 */
export function packeKit(kit: readonly string[]): number {
  let n = 0;
  for (let p = PLAETZE - 1; p >= 0; p -= 1) n = n * 64 + (kit[p] ? faehigkeitNr(kit[p]!) + 1 : 0);
  return n;
}

export function entpackeKit(n: number): string[] {
  const kit: string[] = [];
  for (let p = 0; p < PLAETZE; p += 1) {
    const nr = Math.floor(n) % 64;
    kit.push(nr > 0 ? (FAEHIGKEITEN[nr - 1]?.id ?? '') : '');
    n = Math.floor(n / 64);
  }
  return kit;
}

// ---------------------------------------------------------------------------
// Packen (Gastgeber)
// ---------------------------------------------------------------------------

function packeHeld(h: Held, aus: number[]): void {
  aus.push(
    r2(h.x),
    r2(h.z),
    r2(h.rich),
    Math.round(h.hp),
    h.maxHp,
    (h.tot ? 1 : 0) | (h.bewegt ? 2 : 0),
    h.stufe,
    r1(h.xp),
    h.punkte,
    packeKit(h.kit),
    ...Array.from({ length: PLAETZE }, (_, p) => h.rang[p] ?? 0),
    ...Array.from({ length: PLAETZE }, (_, p) => r1(h.abkling[p] ?? 0)),
    h.kills,
    h.tode,
    r1(h.wiederUhr),
    Math.round(h.schild),
    r1(h.kaiserUhr),
    r1(h.yetiUhr),
    h.drache,
    r2(h.betaeubt),
    r2(h.langsam),
    r2(h.schlag),
    h.ziel,
    r2(h.rutschUhr),
    r2(h.ankerX),
    r2(h.ankerZ),
    r1(h.ankerUhr),
    r1(h.geladen),
    r1(h.gefroren),
    r1(h.brennt),
    Math.floor(h.muenzen),
    ...Array.from({ length: TASCHE }, (_, p) => h.tasche[p] ?? -1),
    r1(h.stumm),
    r1(h.schwach),
    r1(h.wurzel),
    r1(h.wund),
    r1(h.bann),
    h.posten,
    r1(h.eile),
    // Unterkühlt: nur die Stärke, solange es wirkt — der Gast rechnet damit sein Tempo.
    h.kaltUhr > 0 ? Math.round(h.kalt) : 0,
    // Engel: liegend als negative Restzeit, sonst die Abklingzeit.
    h.engelUhr > 0 ? -Math.max(0.1, r1(h.engelUhr)) : r1(h.engelAbkling),
    r1(h.frostUhr),
    // Seit der neunten Runde (Protokoll 5): Unsichtbarkeit, Steinform, Seelenstrahl, Abklingzeiten der Meisterstücke.
    r1(h.unsichtbar),
    r1(h.steinform),
    h.saugUhr > 0 ? h.saugZiel : -1,
    r1(h.saugUhr),
    ...Array.from({ length: TASCHE }, (_, p) => r1(h.aktivAbkling[p] ?? 0)),
    // Protokoll 6: die Zähler für die Übersicht auf Tab.
    h.vasallen,
    h.lager,
    h.drachen,
    Math.floor(h.verdient),
    // Protokoll 8, Wirkzeit: Platz und Restzeit in einer Zahl ((Platz + 1) × 10 + Sekunden, 0 = holt nicht aus),
    // dazu Ort oder Richtung. Bei einem anvisierten Ziel steht statt des Orts dessen Kennung — den Ort kennt der Gast.
    h.wirkPlatz >= 0 ? (h.wirkPlatz + 1) * 10 + Math.min(9.99, Math.max(0.01, r2(h.wirkUhr))) : 0,
    h.wirkPlatz < 0 ? 0 : h.wirkZiel >= 0 ? h.wirkZiel : r2(h.wirkX),
    h.wirkPlatz < 0 || h.wirkZiel >= 0 ? 0 : r2(h.wirkZ),
    // Der Auto-Angriff (19.12.2026): die Nummer seines Elements, −1 = noch keiner gewählt.
    autoNr(h.auto),
  );
}

/** Die ganze Welt als Zahlenreihe. */
export function packeWelt(w: Welt): number[] {
  const vasallen = w.vasallen.slice(0, VASALLEN_MAX);
  const geschosse = w.geschosse.slice(0, GESCHOSSE_MAX);
  const felder = w.felder.slice(0, FELDER_MAX);
  const mauern = w.mauern.slice(0, MAUERN_MAX);
  const posten = w.posten.slice(0, POSTEN_MAX);
  // Die letzte Zahl im Kopf: wie lange die Startwahl noch läuft (0 = das Spiel läuft).
  const d: number[] = [r2(w.zeit), r1(w.naechsteWelle), w.ausgang ? w.ausgang.sieger * 2 + (w.ausgang.grund === 'kills' ? 1 : 0) : -1, vasallen.length, geschosse.length, felder.length, mauern.length, posten.length, r1(Math.max(0, w.startUhr))];
  for (const h of w.helden) packeHeld(h, d);
  for (const t of w.tuerme) d.push(t.tot ? -1 : Math.round(t.hp), t.ziel);
  for (const n of w.nexus) d.push(n.tot ? -1 : Math.round(n.hp));
  for (const m of w.monster) d.push(r1(m.x), r1(m.z), r2(m.rich), m.tot ? -1 : Math.round(m.hp), r1(m.wiederUhr), r2(m.betaeubt));
  // Leben als Anteil: Die Wellen werden zäher, und der Gast soll nicht mitrechnen müssen, wie zäh gerade.
  for (const v of vasallen) d.push(v.id, r1(v.x), r1(v.z), Math.round((v.hp / v.maxHp) * 1000) / 1000, TYPEN.indexOf(v.typ) * 4 + v.team * 2 + v.lane);
  for (const g of geschosse) d.push(g.id, GESCHOSSARTEN.indexOf(g.art) * 4 + g.team, r1(g.x), r1(g.z), r2(g.dx), r2(g.dz), g.tempo);
  for (const f of felder) d.push(f.id, FELDARTEN.indexOf(f.art), f.team, r1(f.x), r1(f.z), r1(f.r), r2(f.rich), r2(f.uhr), r1(f.dauer));
  for (const m of mauern) d.push(m.id, m.team, r1(m.x), r1(m.z), r2(m.rich), r1(m.halb), Math.round((m.hp / m.maxHp) * 1000) / 1000, r2(m.uhr), r1(m.dauer));
  for (const p of posten) d.push(p.id, p.team, r1(p.x), r1(p.z), Math.round(p.hp), p.von);
  return d;
}

// ---------------------------------------------------------------------------
// Entpacken (Gast)
// ---------------------------------------------------------------------------

/** Wohin eine fremde Einheit gleitet: der zuletzt gefunkte Ort. */
interface Soll {
  x: number;
  z: number;
}

export interface Spiegel {
  soll: Map<number, Soll>;
  /** Ist schon ein Funk angekommen? Vorher steht die Welt noch auf dem Startbild. */
  da: boolean;
  /**
   * Der Gast holt selbst schon aus, bevor der Gastgeber davon weiß (`Gast.wirke`): So lange (Sekunden) gilt für den
   * eigenen Pinguin noch die eigene Wirkzeit, auch wenn ein Funk von unterwegs „holt nicht aus" sagt.
   */
  eigenWurf: number;
}

export const neuerSpiegel = (): Spiegel => ({ soll: new Map(), da: false, eigenWurf: 0 });

/** So lange vertraut der Gast seiner eigenen Wirkzeit, bis der Gastgeber sie bestätigt hat (zwei, drei Funkrunden). */
const EIGENWURF_FRIST = 0.35;

function entpackeHeld(h: Held, d: readonly number[], i: number, eigener: boolean, s: Spiegel): void {
  const tot = (d[i + 5]! & 1) === 1;
  const warTot = h.tot;
  // Den eigenen Pinguin bewegt dieses Gerät. Nur tot (er liegt, wo der Gastgeber ihn fallen sah) und beim
  // Aufstehen am Brunnen gilt dessen Ort.
  if (!eigener) {
    s.soll.set(h.id, { x: d[i]!, z: d[i + 1]! });
    h.rich = d[i + 2]!;
    h.bewegt = (d[i + 5]! & 2) === 2;
    h.rutschUhr = d[i + 29]!;
  } else {
    if (tot || warTot || !s.da) {
      h.x = d[i]!;
      h.z = d[i + 1]!;
      h.rich = d[i + 2]!;
    }
    // Der Gastgeber hat den Rutscher beendet (Aufprall): aufstehen. Die ersten Zehntel zählen nicht — so lange
    // weiß er vom gerade begonnenen Rutscher noch nichts.
    if (d[i + 29]! <= 0 && h.rutschUhr > 0 && h.rutschUhr < RUTSCH_DAUER - 0.5) h.rutschUhr = 0;
  }
  h.hp = d[i + 3]!;
  h.maxHp = d[i + 4]!;
  h.tot = tot;
  h.stufe = d[i + 6]!;
  h.xp = d[i + 7]!;
  h.punkte = d[i + 8]!;
  // Das Kit wählt jeder im Draft; der Funk des Gastgebers hat das letzte Wort.
  if (packeKit(h.kit) !== d[i + 9]) h.kit = entpackeKit(d[i + 9]!);
  h.rang = [d[i + 10]!, d[i + 11]!, d[i + 12]!, d[i + 13]!];
  h.abkling = [d[i + 14]!, d[i + 15]!, d[i + 16]!, d[i + 17]!];
  h.kills = d[i + 18]!;
  h.tode = d[i + 19]!;
  h.wiederUhr = d[i + 20]!;
  h.schild = d[i + 21]!;
  h.kaiserUhr = d[i + 22]!;
  h.yetiUhr = d[i + 23]!;
  h.drache = d[i + 24]!;
  h.betaeubt = d[i + 25]!;
  h.langsam = d[i + 26]!;
  h.schlag = Math.max(h.schlag, d[i + 27]!);
  h.ziel = d[i + 28]!;
  h.ankerX = d[i + 30]!;
  h.ankerZ = d[i + 31]!;
  h.ankerUhr = d[i + 32]!;
  h.geladen = d[i + 33]!;
  h.gefroren = d[i + 34]!;
  h.brennt = d[i + 35]!;
  h.muenzen = d[i + 36]!;
  h.tasche = [d[i + 37]!, d[i + 38]!, d[i + 39]!, d[i + 40]!, d[i + 41]!, d[i + 42]!];
  h.stumm = d[i + 43]!;
  h.schwach = d[i + 44]!;
  h.wurzel = d[i + 45]!;
  h.wund = d[i + 46]!;
  h.bann = d[i + 47]!;
  h.posten = d[i + 48]!;
  h.eile = d[i + 49]!;
  h.kalt = d[i + 50]!;
  h.kaltUhr = h.kalt > 0 ? 0.3 : 0;
  h.engelUhr = d[i + 51]! < 0 ? -d[i + 51]! : 0;
  h.engelAbkling = d[i + 51]! > 0 ? d[i + 51]! : 0;
  h.frostUhr = d[i + 52]!;
  h.unsichtbar = d[i + 53]!;
  h.steinform = d[i + 54]!;
  h.saugZiel = d[i + 55]!;
  h.saugUhr = d[i + 56]!;
  h.aktivAbkling = Array.from({ length: TASCHE }, (_, p) => d[i + 57 + p]!);
  h.vasallen = d[i + 63]!;
  h.lager = d[i + 64]!;
  h.drachen = d[i + 65]!;
  h.verdient = d[i + 66]!;
  h.auto = autoPer(d[i + 70]!);
  // Wirkzeit: Der Gastgeber entscheidet. Nur beim eigenen Pinguin gilt kurz die eigene Vorhersage (`eigenWurf`).
  const wirk = d[i + 67]!;
  if (wirk > 0) {
    h.wirkPlatz = Math.floor(wirk / 10) - 1;
    h.wirkUhr = wirk % 10;
    const f = faehigkeit(h, h.wirkPlatz);
    if (f?.zielart === 'einheit') {
      h.wirkZiel = d[i + 68]!;
    } else {
      h.wirkZiel = -1;
      h.wirkX = d[i + 68]!;
      h.wirkZ = d[i + 69]!;
    }
    if (eigener) s.eigenWurf = 0;
  } else if (!eigener || s.eigenWurf <= 0) {
    h.wirkPlatz = -1;
    h.wirkUhr = 0;
    h.wirkZiel = -1;
  }
}

/** Einen Funk des Gastgebers in die gespiegelte Welt schreiben. Unpassende Länge wird verworfen. */
export function entpackeWelt(w: Welt, s: Spiegel, d: readonly number[], ich: number): boolean {
  if (d.length < KOPF) return false;
  const nV = d[3]!;
  const nG = d[4]!;
  const nF = d[5]!;
  const nM = d[6]!;
  const nP = d[7]!;
  const fest = KOPF + w.helden.length * HELD_WERTE + w.tuerme.length * 2 + 2 + w.monster.length * 6;
  if (d.length !== fest + nV * VASALL_WERTE + nG * GESCHOSS_WERTE + nF * FELD_WERTE + nM * MAUER_WERTE + nP * POSTEN_WERTE) return false;
  w.zeit = d[0]!;
  w.naechsteWelle = d[1]!;
  w.ausgang = d[2]! < 0 ? null : { sieger: Math.floor(d[2]! / 2), grund: d[2]! % 2 === 1 ? 'kills' : 'nexus' };
  w.startUhr = d[8]!;
  let i = KOPF;
  for (const h of w.helden) {
    entpackeHeld(h, d, i, h.sitz === ich, s);
    i += HELD_WERTE;
  }
  for (const t of w.tuerme) {
    t.tot = d[i]! < 0;
    t.hp = Math.max(0, d[i]!);
    // Ein neues Ziel heißt: Der Turm hat gerade geschossen — die Bühne lässt dazu den Kristall aufblitzen.
    if (d[i + 1]! >= 0 && d[i + 1] !== t.ziel) t.schlag = 0.25;
    t.ziel = d[i + 1]!;
    i += 2;
  }
  for (const n of w.nexus) {
    n.tot = d[i]! < 0;
    n.hp = Math.max(0, d[i]!);
    i += 1;
  }
  for (const m of w.monster) {
    s.soll.set(m.id, { x: d[i]!, z: d[i + 1]! });
    m.rich = d[i + 2]!;
    const tot = d[i + 3]! < 0;
    // Frisch erschienen: nicht vom alten Ort hergleiten.
    if (m.tot && !tot) {
      m.x = d[i]!;
      m.z = d[i + 1]!;
    }
    m.tot = tot;
    m.hp = Math.max(0, d[i + 3]!);
    m.wiederUhr = d[i + 4]!;
    m.betaeubt = d[i + 5]!;
    i += 6;
  }
  const alt = new Map(w.vasallen.map((v) => [v.id, v]));
  const vasallen: Vasall[] = [];
  for (let k = 0; k < nV; k += 1, i += VASALL_WERTE) {
    const id = d[i]!;
    const kode = d[i + 4]!;
    const typ = TYPEN[Math.floor(kode / 4)] ?? 'nah';
    let v: Vasall | undefined = alt.get(id);
    if (!v) {
      v = { id, team: ((kode >> 1) & 1) as 0 | 1, x: d[i + 1]!, z: d[i + 2]!, r: VASALL[typ].radius, rich: 0, hp: 1000, maxHp: 1000, tot: false, angriffUhr: 0, ziel: -1, ...leereZustaende(), typ, lane: kode & 1, weg: 0, denkUhr: 0 };
    }
    const dx = d[i + 1]! - v.x;
    const dz = d[i + 2]! - v.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.15) v.rich = Math.atan2(dx, dz);
    s.soll.set(id, { x: d[i + 1]!, z: d[i + 2]! });
    v.hp = d[i + 3]! * 1000;
    vasallen.push(v);
  }
  w.vasallen = vasallen;
  const geschosse: Geschoss[] = [];
  const altG = new Map(w.geschosse.map((g) => [g.id, g]));
  for (let k = 0; k < nG; k += 1, i += GESCHOSS_WERTE) {
    const id = d[i]!;
    const g = altG.get(id) ?? { id, art: GESCHOSSARTEN[Math.floor(d[i + 1]! / 4)] ?? 'ball', team: (d[i + 1]! % 4) as 0 | 1 | 2, quelle: -1, x: d[i + 2]!, z: d[i + 3]!, dx: 0, dz: 1, tempo: 18, ziel: -1, rest: 1, schaden: 0, wert: 0, zauber: false, getroffen: [] };
    // Geschosse fliegen schnell: zwischen zwei Funksprüchen selbst weiterrechnen, mit dem Funk sanft nachführen.
    g.x += (d[i + 2]! - g.x) * 0.5;
    g.z += (d[i + 3]! - g.z) * 0.5;
    g.dx = d[i + 4]!;
    g.dz = d[i + 5]!;
    g.tempo = d[i + 6]!;
    geschosse.push(g);
  }
  w.geschosse = geschosse;
  const felder: Feld[] = [];
  for (let k = 0; k < nF; k += 1, i += FELD_WERTE) {
    felder.push({ id: d[i]!, art: FELDARTEN[d[i + 1]!] ?? 'feuer', team: d[i + 2]! as 0 | 1, quelle: -1, x: d[i + 3]!, z: d[i + 4]!, r: d[i + 5]!, rich: d[i + 6]!, uhr: d[i + 7]!, dauer: d[i + 8]!, schaden: 0, wert: 0 });
  }
  w.felder = felder;
  const altM = new Map(w.mauern.map((m) => [m.id, m]));
  const mauern: Mauer[] = [];
  for (let k = 0; k < nM; k += 1, i += MAUER_WERTE) {
    const id = d[i]!;
    const m: Mauer = altM.get(id) ?? { id, team: d[i + 1]! as 0 | 1, x: d[i + 2]!, z: d[i + 3]!, r: 1.2, rich: d[i + 4]!, hp: 1000, maxHp: 1000, tot: false, angriffUhr: 0, ziel: -1, ...leereZustaende(), halb: d[i + 5]!, uhr: d[i + 7]!, dauer: d[i + 8]! };
    m.x = d[i + 2]!;
    m.z = d[i + 3]!;
    m.rich = d[i + 4]!;
    m.hp = d[i + 6]! * 1000;
    m.uhr = d[i + 7]!;
    mauern.push(m);
  }
  w.mauern = mauern;
  const altP = new Map(w.posten.map((p) => [p.id, p]));
  const posten: Posten[] = [];
  for (let k = 0; k < nP; k += 1, i += POSTEN_WERTE) {
    const id = d[i]!;
    const alt = altP.get(id);
    const p: Posten = alt && alt.von === d[i + 5] ? alt : { id, team: d[i + 1]! as 0 | 1, x: d[i + 2]!, z: d[i + 3]!, r: 0.6, rich: 0, hp: d[i + 4]!, maxHp: Math.max(1, d[i + 4]!), tot: false, angriffUhr: 0, ziel: -1, ...leereZustaende(), von: d[i + 5]! };
    p.x = d[i + 2]!;
    p.z = d[i + 3]!;
    p.hp = d[i + 4]!;
    posten.push(p);
  }
  w.posten = posten;
  s.da = true;
  return true;
}

/**
 * Ein Bild beim Gast: den eigenen Pinguin bewegen, alles Fremde zum gefunkten Ort gleiten lassen, Uhren für die
 * Anzeige weiterzählen (der nächste Funk stellt sie ohnehin richtig).
 */
export function spiegelSchritt(w: Welt, s: Spiegel, ich: number, dt: number): void {
  if (w.ausgang) return;
  // Wer wen sieht, rechnet jedes Gerät selbst aus den gefunkten Orten (kern/blick.ts).
  w.sichtUhr -= dt;
  if (w.sichtUhr <= 0) {
    w.sichtUhr = 0.1;
    rechneSicht(w);
  }
  const gleit = Math.min(1, dt * 14);
  const gleite = (e: { id: number; x: number; z: number }): void => {
    const ziel = s.soll.get(e.id);
    if (!ziel) return;
    // Weit daneben (frisch erschienen, versetzt): springen statt quer über die Karte zu gleiten.
    if (Math.abs(ziel.x - e.x) + Math.abs(ziel.z - e.z) > 8) {
      e.x = ziel.x;
      e.z = ziel.z;
      return;
    }
    e.x += (ziel.x - e.x) * gleit;
    e.z += (ziel.z - e.z) * gleit;
  };
  s.eigenWurf = Math.max(0, s.eigenWurf - dt);
  for (const h of w.helden) {
    h.schlag = Math.max(0, h.schlag - dt);
    h.treffer = Math.max(0, h.treffer - dt);
    for (let i = 0; i < PLAETZE; i += 1) h.abkling[i] = Math.max(0, h.abkling[i]! - dt);
    // Die Wirkzeit zählt für Ansage und Balken weiter; wann sie um ist, sagt der Gastgeber. Beim anvisierten Ziel
    // wandert der Ort mit — den kennt dieses Gerät selbst.
    if (h.wirkPlatz >= 0) {
      h.wirkUhr = Math.max(0.01, h.wirkUhr - dt);
      const opfer = h.wirkZiel >= 0 ? einheit(w, h.wirkZiel) : null;
      if (opfer) {
        h.wirkX = opfer.x;
        h.wirkZ = opfer.z;
      }
    }
    if (h.sitz !== ich) gleite(h);
  }
  for (const v of w.vasallen) {
    v.schlag = Math.max(0, v.schlag - dt);
    v.treffer = Math.max(0, v.treffer - dt);
    gleite(v);
  }
  for (const m of w.monster) {
    m.schlag = Math.max(0, m.schlag - dt);
    m.treffer = Math.max(0, m.treffer - dt);
    gleite(m);
  }
  for (const t of w.tuerme) {
    t.schlag = Math.max(0, t.schlag - dt);
    t.treffer = Math.max(0, t.treffer - dt);
  }
  for (const n of w.nexus) n.treffer = Math.max(0, n.treffer - dt);
  for (const g of w.geschosse) {
    g.x += g.dx * g.tempo * dt;
    g.z += g.dz * g.tempo * dt;
  }
  for (const f of w.felder) f.uhr = Math.max(0.01, f.uhr - dt);
  for (const m of w.mauern) {
    m.uhr = Math.max(0.01, m.uhr - dt);
    m.treffer = Math.max(0, m.treffer - dt);
  }

  // Der eigene Pinguin: dieselben Regeln wie im Kern (heldSchritt), nur ohne Schaden und Angriff.
  const h = w.helden[ich]!;
  h.bewegt = false;
  // Startwahl: Die Welt steht, auch der eigene Pinguin.
  if (h.tot || w.startUhr > 0) return;
  // Treibsand und Wirbelsturm des Gegners ziehen zur Mitte — auch Betäubte. Beim Gastgeber tut das der Kern (felderSchritt).
  for (const f of w.felder) if ((f.art === 'strudel' || f.art === 'sturm') && f.team !== h.team) strudelZug(w, f, h, dt, true);
  // Betäubt oder vom Engel aufgefangen: Er steht (liegt) still.
  if (h.betaeubt > 0 || h.engelUhr > 0) return;
  // Wirkzeit: Er holt aus und steht dabei — außer bei Fähigkeiten im Lauf (wie im Kern, `heldSchritt`).
  if (h.wirkPlatz >= 0 && h.rutschUhr <= 0 && !faehigkeit(h, h.wirkPlatz)?.imLauf) {
    if (h.wirkZiel >= 0) h.rich = Math.atan2(h.wirkX - h.x, h.wirkZ - h.z);
    return;
  }
  if (h.rutschUhr > 0) {
    h.rutschUhr = Math.max(0, h.rutschUhr - dt);
    rutschLenken(h, dt);
    if (h.wurzel <= 0) {
      h.x += h.rutschX * dt;
      h.z += h.rutschZ * dt;
      loese(w, h, true);
    }
    h.rich = Math.atan2(h.rutschX, h.rutschZ);
    h.bewegt = true;
    return;
  }
  const e = h.eingabe;
  const n = Math.hypot(e.bx, e.bz);
  const tempo = tempoVon(h, heldTempo(h));
  const ziel = h.ziel >= 0 ? [...w.helden, ...w.vasallen, ...w.monster, ...w.tuerme, ...w.nexus, ...w.mauern].find((x) => x.id === h.ziel) : undefined;
  const zuWeit = !!ziel && weite(h.x, h.z, ziel) > heldReichweite(h);
  if (h.wurzel > 0) {
    // Festgefroren: nur drehen.
    if (ziel) h.rich = Math.atan2(ziel.x - h.x, ziel.z - h.z);
  } else if (n > 0.15 && !(e.angriff && ziel && !zuWeit)) {
    const t = tempo * dt * Math.min(1, n);
    h.x += (e.bx / n) * t;
    h.z += (e.bz / n) * t;
    h.rich = Math.atan2(e.bx, e.bz);
    loese(w, h, true);
    h.bewegt = true;
  } else if (ziel) {
    // Steht und greift an: zum Ziel drehen, wie es der Gastgeber auch sieht — und nachsetzen, wenn es zu weit steht.
    h.rich = Math.atan2(ziel.x - h.x, ziel.z - h.z);
    if (zuWeit) {
      h.x += Math.sin(h.rich) * tempo * dt;
      h.z += Math.cos(h.rich) * tempo * dt;
      loese(w, h, true);
      h.bewegt = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Der Funk
// ---------------------------------------------------------------------------

export interface Anschluss {
  funke(zeit: number, d: readonly number[], e: readonly (readonly number[])[]): void;
}

/** Befehle des Gasts im Ereignisfeld. */
const BEFEHL = { wirke: 1, lerne: 2, kaufe: 3, kaufePosten: 4, stellePosten: 5, verkaufe: 6, waehle: 7, nutze: 8, waehleAuto: 9 } as const;

/** Was der Gastgeber je Gast verwahrt. */
interface Gastzustand {
  /** Zuletzt gefunkter Ort des Gasts — der Pinguin gleitet dorthin, statt fünfzehnmal je Sekunde zu springen. */
  soll: { x: number; z: number; bewegt: boolean } | null;
  /** Nach einem Sprung (Eisloch, Bambussprung) kurz keine Orte vom Gast annehmen: Unterwegs sind noch Funksprüche vom alten Ort. */
  ortSperre: number;
}

/** Gastgeber: rechnet die Welt, funkt sie, nimmt Ort und Befehle der Gäste an (einer im 1 gegen 1, bis zu drei im 2 gegen 2). */
export class Gastgeber {
  private uhr = 0;
  private gesendet = 0;
  private nachEnde = 0;
  private readonly gaeste = new Map<number, Gastzustand>();

  constructor(
    gaeste: number | readonly number[],
    private readonly anschluss: Anschluss,
  ) {
    for (const sitz of typeof gaeste === 'number' ? [gaeste] : gaeste) this.gaeste.set(sitz, { soll: null, ortSperre: 0 });
  }

  /** Funk von einem Gast: Ort, Blick, Eingabe und Befehle. */
  empfange(w: Welt, sitz: number, d: readonly number[], e: readonly (readonly number[])[] | undefined): void {
    const g = this.gaeste.get(sitz);
    const h = w.helden[sitz];
    if (!g || !h || d.length < 8) return;
    if (!h.tot && g.ortSperre <= 0) {
      g.soll = { x: d[0]!, z: d[1]!, bewegt: d[7] === 1 };
      h.rich = d[2]!;
    }
    h.eingabe.bx = d[3]!;
    h.eingabe.bz = d[4]!;
    h.eingabe.angriff = d[5] === 1;
    h.eingabe.zielId = d[6]!;
    for (const b of e ?? []) {
      if (b[0] === BEFEHL.wirke) {
        // Der Wurf geht vom Ort aus, den der Gast beim Werfen hatte — nicht von dem, zu dem er hier noch gleitet.
        if (g.soll && !h.tot) {
          h.x = g.soll.x;
          h.z = g.soll.z;
        }
        const vonX = h.x;
        const vonZ = h.z;
        // Hat der Wurf den Pinguin versetzt (Rücksprung ins Eisloch, Flammen- oder Blitzsprung), gilt ab jetzt dieser Ort.
        if (wirke(w, h, b[1]!, { x: b[2]!, z: b[3]!, id: b[4]! }) && Math.abs(h.x - vonX) + Math.abs(h.z - vonZ) > 0.5) {
          g.soll = { x: h.x, z: h.z, bewegt: false };
          g.ortSperre = 0.3;
        }
      } else if (b[0] === BEFEHL.lerne) lerne(w, h, b[1]!);
      else if (b[0] === BEFEHL.waehle) waehle(w, h, b[1]!, FAEHIGKEITEN[b[2]!]?.id ?? '');
      else if (b[0] === BEFEHL.waehleAuto) {
        // Startwahl: Der Kern prüft, ob die Wahl noch läuft. Wer nichts schickt, bekommt nach der Frist einen zugelost.
        const element = autoPer(b[1]!);
        if (element) waehleAuto(w, h, element);
      }
      else if (b[0] === BEFEHL.nutze) {
        // Wie beim Wurf: vom Ort aus, den der Gast hatte. Versetzt der Sternensprung ihn, gilt ab jetzt dieser Ort.
        if (g.soll && !h.tot && h.engelUhr <= 0) {
          h.x = g.soll.x;
          h.z = g.soll.z;
        }
        const vonX = h.x;
        const vonZ = h.z;
        if (nutze(w, h, b[1]!) && Math.abs(h.x - vonX) + Math.abs(h.z - vonZ) > 0.5) {
          g.soll = { x: h.x, z: h.z, bewegt: false };
          g.ortSperre = 0.3;
        }
      } else if (b[0] === BEFEHL.kaufe) kaufe(w, h, b[1]!);
      else if (b[0] === BEFEHL.verkaufe) verkaufe(w, h, b[1]!);
      else if (b[0] === BEFEHL.kaufePosten) kaufePosten(w, h);
      else if (b[0] === BEFEHL.stellePosten) {
        if (g.soll && !h.tot) {
          h.x = g.soll.x;
          h.z = g.soll.z;
        }
        stellePosten(w, h, b[1]!, b[2]!);
      }
    }
  }

  /** Ein Gast ist gegangen: Seinen Pinguin spielt ab jetzt ein Bot auf diesem Gerät. */
  entferne(sitz: number): void {
    this.gaeste.delete(sitz);
  }

  /** Einmal je Bild, vor dem Schritt der Welt: die Gast-Pinguine nachführen. */
  vorSchritt(w: Welt, dt: number): void {
    for (const [sitz, g] of this.gaeste) {
      g.ortSperre = Math.max(0, g.ortSperre - dt);
      const h = w.helden[sitz]!;
      if (h.tot) {
        g.soll = null;
        continue;
      }
      if (!g.soll) continue;
      const t = Math.min(1, dt * 16);
      h.x += (g.soll.x - h.x) * t;
      h.z += (g.soll.z - h.z) * t;
    }
  }

  /** Einmal je Bild, nach dem Schritt: funken, wenn es Zeit ist. */
  nachSchritt(w: Welt, dt: number): void {
    for (const [sitz, g] of this.gaeste) {
      const h = w.helden[sitz]!;
      if (g.soll && !h.tot) h.bewegt = g.soll.bewegt || h.rutschUhr > 0;
    }
    this.uhr += dt;
    if (this.uhr < 1 / FUNK_HZ) return;
    this.uhr = 0;
    // Nach dem Ende noch ein paar Funksprüche, damit der Gast es sicher sieht — dann Ruhe.
    if (w.ausgang && (this.nachEnde += 1) > 10) return;
    // Ereignisse seit dem letzten Funk. Staut es sich (große Schlacht), fallen zuerst die Treffer weg: Die sind nur Funken.
    let neu = w.ereignisse.filter((x) => x.nr > this.gesendet);
    if (neu.length > EREIGNISSE_JE_FUNK) neu = neu.filter((x) => x.art !== E.treffer && x.art !== E.schuss && x.art !== E.auto);
    const jetzt = neu.slice(0, EREIGNISSE_JE_FUNK);
    this.gesendet = jetzt.length > 0 ? jetzt[jetzt.length - 1]!.nr : w.ereignisNr;
    if (neu.length <= EREIGNISSE_JE_FUNK) this.gesendet = w.ereignisNr;
    this.anschluss.funke(
      w.zeit,
      packeWelt(w),
      jetzt.map((x) => [x.art, r1(x.x), r1(x.z), x.a, x.b]),
    );
  }
}

/** Gast: bewegt den eigenen Pinguin, funkt Ort und Befehle, spiegelt die Welt des Gastgebers. */
export class Gast {
  readonly spiegel = neuerSpiegel();
  private uhr = 0;
  private befehle: number[][] = [];
  /** Zeit seit dem letzten Funk des Gastgebers (Sekunden) — für die Anzeige „Verbindung …“. */
  stille = 0;

  constructor(
    private readonly ich: number,
    private readonly anschluss: Anschluss,
  ) {}

  empfange(w: Welt, d: readonly number[], e: readonly (readonly number[])[] | undefined): void {
    if (!entpackeWelt(w, this.spiegel, d, this.ich)) return;
    this.stille = 0;
    const h = w.helden[this.ich]!;
    for (const x of e ?? []) {
      const neu: Ereignis = { nr: (w.ereignisNr += 1), art: x[0]!, x: x[1]!, z: x[2]!, a: x[3] ?? 0, b: x[4] ?? 0 };
      // Mitgerissen (Lawine): Den Stoß führt dieses Gerät aus, denn nur es bewegt den eigenen Pinguin.
      if (neu.art === E.stoss && neu.a === this.ich) {
        h.x += neu.x;
        h.z += neu.z;
        loese(w, h, true);
        continue;
      }
      // Zurück ins Eisloch, Flammen- oder Blitzsprung, Felshaken: Der Ort des Gastgebers gilt (meist ist dieses Gerät schon dort).
      if ((neu.art === E.versetzt || neu.art === E.sprung || neu.art === E.zug || (neu.art === E.nutze && neu.b === AKTIV_REIHE.indexOf('sprung'))) && neu.a === this.ich) {
        h.x = neu.x;
        h.z = neu.z;
      }
      if (neu.art === E.treffer) {
        const ziel = [...w.helden, ...w.vasallen, ...w.monster, ...w.tuerme, ...w.nexus, ...w.mauern].find((y) => y.id === neu.a);
        if (ziel) ziel.treffer = 0.18;
      }
      w.ereignisse.push(neu);
    }
    if (w.ereignisse.length > 96) w.ereignisse.splice(0, w.ereignisse.length - 96);
  }

  wirke(w: Welt, platz: number, ziel: Zielangabe): void {
    const h = w.helden[this.ich]!;
    const f = faehigkeit(h, platz);
    if (!f) return;
    // Rutscher, zweiter Tipp: aufstehen — hier sofort, beim Gastgeber per Befehl.
    if (f.id === 'rutscher' && h.rutschUhr > 0) {
      if (h.rutschUhr > RUTSCH_DAUER - 0.3) return;
      h.rutschUhr = 0;
      this.befehle.push([BEFEHL.wirke, platz, r2(ziel.x), r2(ziel.z), ziel.id]);
      return;
    }
    if (!wurfBereit(h, platz)) return;
    // Den Rücksprung ins Eisloch führt dieses Gerät sofort aus (es bewegt den Pinguin); der Gastgeber zieht nach.
    if (f.id === 'eisloch' && h.ankerUhr > 0) {
      h.x = h.ankerX;
      h.z = h.ankerZ;
      loese(w, h, true);
      h.ankerUhr = 0;
    }
    // Den Rutscher führt dieses Gerät ebenfalls selbst aus: losrutschen und (zweiter Tipp) aufstehen.
    if (f.id === 'rutscher') {
      const dx = ziel.x - h.x;
      const dz = ziel.z - h.z;
      const d = Math.hypot(dx, dz) || 1;
      h.rutschUhr = RUTSCH_DAUER;
      h.rutschX = (dx / d) * RUTSCH_TEMPO;
      h.rutschZ = (dz / d) * RUTSCH_TEMPO;
    }
    // Auch Flammen- und Blitzsprung: Das Gerät landet sofort, der Gastgeber rechnet die Landung von diesem Ort aus.
    if (f.id === 'flammensprung' || f.id === 'blitzsprung') {
      if (f.id === 'flammensprung' && h.wurzel > 0) return;
      const ort = sprungOrt(w, h, f.reichweite, ziel);
      h.x = ort.x;
      h.z = ort.z;
    }
    // Wirkzeit: Dieses Gerät holt sofort aus — der Pinguin bleibt stehen, Ansage und Balken erscheinen ohne die
    // Funkrunde Verzug. Der Gastgeber prüft den Wurf und hat das letzte Wort (`entpackeHeld`).
    if (f.wirkzeit > 0) {
      const opfer = f.zielart === 'einheit' ? einheit(w, ziel.id) : null;
      // Ein Wurf auf eine Einheit ohne gültiges Ziel beginnt gar nicht erst (der Gastgeber lehnte ihn ohnehin ab).
      if (f.zielart === 'einheit' && (!opfer || opfer.tot || opfer.team === h.team)) return;
      const dx = ziel.x - h.x;
      const dz = ziel.z - h.z;
      const d = Math.hypot(dx, dz);
      const nx = d > 1e-3 ? dx / d : Math.sin(h.rich);
      const nz = d > 1e-3 ? dz / d : Math.cos(h.rich);
      const weit = Math.min(d, f.reichweite);
      h.wirkPlatz = platz;
      h.wirkUhr = f.wirkzeit;
      h.wirkZiel = opfer?.id ?? -1;
      h.wirkX = f.zielart === 'richtung' ? nx : opfer ? opfer.x : h.x + nx * weit;
      h.wirkZ = f.zielart === 'richtung' ? nz : opfer ? opfer.z : h.z + nz * weit;
      if (f.zielart !== 'sofort') h.rich = Math.atan2(opfer ? opfer.x - h.x : nx, opfer ? opfer.z - h.z : nz);
      this.spiegel.eigenWurf = EIGENWURF_FRIST;
    }
    // Sofort sperren, damit ein Doppeltipp nicht zweimal wirft; der Gastgeber schickt die echte Abklingzeit nach.
    h.abkling[platz] = Math.max(h.abkling[platz]!, 0.4);
    this.befehle.push([BEFEHL.wirke, platz, r2(ziel.x), r2(ziel.z), ziel.id]);
  }

  lerne(platz: number): void {
    this.befehle.push([BEFEHL.lerne, platz]);
  }

  /** Draft: Diese Fähigkeit auf den leeren Platz. Der Gastgeber prüft, ob sie im Angebot war. */
  waehle(platz: number, id: string): void {
    this.befehle.push([BEFEHL.waehle, platz, faehigkeitNr(id)]);
  }

  /** Startwahl: dieser Auto-Angriff. Der Gastgeber setzt ihn; bis sein Funk ihn bestätigt, steht er hier noch nicht. */
  waehleAuto(element: Element): void {
    this.befehle.push([BEFEHL.waehleAuto, autoNr(element)]);
  }

  kaufe(gegenstand: number): void {
    this.befehle.push([BEFEHL.kaufe, gegenstand]);
  }

  /** Ein Meisterstück auf Platz 1 bis 4 (als 0 bis 3) auslösen. Der Gastgeber prüft und schickt Abklingzeit und Wirkung. */
  nutze(nr: number): void {
    this.befehle.push([BEFEHL.nutze, nr]);
  }

  verkaufe(platz: number): void {
    this.befehle.push([BEFEHL.verkaufe, platz]);
  }

  kaufePosten(): void {
    this.befehle.push([BEFEHL.kaufePosten]);
  }

  stellePosten(x: number, z: number): void {
    this.befehle.push([BEFEHL.stellePosten, r2(x), r2(z)]);
  }

  takt(w: Welt, dt: number): void {
    this.stille += dt;
    spiegelSchritt(w, this.spiegel, this.ich, dt);
    this.uhr += dt;
    if (this.uhr < 1 / FUNK_HZ) return;
    this.uhr = 0;
    const h = w.helden[this.ich]!;
    const e = h.eingabe;
    this.anschluss.funke(w.zeit, [r2(h.x), r2(h.z), r2(h.rich), r2(e.bx), r2(e.bz), e.angriff ? 1 : 0, e.zielId, h.bewegt ? 1 : 0], this.befehle.splice(0, EREIGNISSE_JE_FUNK));
  }
}

/**
 * Was beide Bots brauchen: Wege durch das Haus, über Möbel und durch Spalt, Loch und Boden, dazu Zufall in Spannen.
 *
 * Rechnet nur mit den Karten aus arena.ts. Das Netz hängt allein an ihnen und wird darum einmal je Programm gerechnet, beim ersten
 *   Gebrauch: eine Tafel, kein Zustand einer Runde. Welche Durchgänge offen sind, kommt je Suche dazu.
 */
import { BODEN, DURCHGAENGE, INNEN, MOEBEL, RAEUME, flaecheUnter, istFrei, istVerdeckt, liegtUeber, raumBei } from '../arena.js';
import { menschSchritt, neueLauffigur } from '../bewegung.js';
import type { Punkt, Punkt3, Raum } from '../typen.js';
import { DT, DURCHGANG, MENSCH } from '../werte.js';
import { WEGE, type Spanne } from './werte.js';

export const inSpanne = ([von, bis]: Spanne, zufall: number): number => von + (bis - von) * zufall;
/** Rechnet beim ersten Mal und merkt sich das Ergebnis. Nur für das, was allein aus dem festen Haus folgt, nie für eine Runde. */
function einmal<T>(rechne: () => T): () => T {
  let wert: T | null = null;
  return () => (wert ??= rechne());
}
export const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);
const RICHTUNGEN: readonly Punkt[] = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];

// ---------------------------------------------------------------- Das feste Netz

export interface NetzKante {
  nach: number;
  art: 'gehen' | 'springen' | 'fallen' | 'gang';
  /** Sekunden. */
  kosten: number;
  /** In diese Richtung drückt er am Übergang; ohne Angabe zum Ziel hin. */
  richtung?: Punkt;
  /** Nummer des Durchgangs. */
  gang?: number;
}
export interface Knoten extends Punkt3 { nr: number; raum: Raum; verdeckt: boolean; kanten: NetzKante[] }
export interface Netz { knoten: Knoten[]; zellen: number[][] }

const R = WEGE.raster, BREIT = Math.round((INNEN.x1 - INNEN.x0) / R), TIEF = Math.round((INNEN.z1 - INNEN.z0) / R);
const mitte = (i: number): number => (i + 0.5) * R;
const zelle = (v: number, n: number): number => Math.max(0, Math.min(n - 1, Math.floor(v / R)));

/** Der Knoten, auf dem jemand hier steht, oder der nächste daneben auf derselben Höhe und im selben Raum; -1, wenn keiner in der Nähe ist. */
export function knotenBei({ knoten, zellen }: Netz, p: Punkt3, umkreis = 3): number {
  const cx = zelle(p.x, BREIT), cz = zelle(p.z, TIEF), raum = raumBei(p.x, p.z);
  let beste = -1, wert = Infinity;
  for (let r = 0; r <= umkreis && (beste < 0 || r < 2); r++) {
    for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
      if (Math.max(Math.abs(i - cx), Math.abs(j - cz)) !== r || i < 0 || j < 0 || i >= BREIT || j >= TIEF) continue;
      for (const nr of zellen[i * TIEF + j]!) {
        const k = knoten[nr]!, hoch = Math.abs(k.y - p.y);
        if (hoch > 0.6) continue;
        // Durch die Wand ist der nächste Knoten oft näher, aber dort steht er nicht.
        const w = weit(k, p) + hoch * 2 + (k.raum === raum ? 0 : 1);
        if (w < wert) { wert = w; beste = nr; }
      }
    }
  }
  return beste;
}

/** Springt von hier geradeaus und meldet, wo er oben ankommt. Mit denselben Regeln wie die echte Figur, darum stimmt es. */
function springeProbe(netz: Netz, von: Knoten, richtung: Punkt): { nach: number; dauer: number } | null {
  let f = neueLauffigur(von);
  for (let i = 1; i <= 28; i++) {
    f = menschSchritt(f, { ...richtung, springen: i < 4 }, DT).figur;
    if (!f.amBoden || i < 3) continue;
    if (f.y < von.y - MENSCH.stufe) return null;
    const nach = knotenBei(netz, f, 1);
    return nach < 0 || nach === von.nr ? null : { nach, dauer: i * DT };
  }
  return null;
}

function baueNetz(): Netz {
  const knoten: Knoten[] = [], zellen: number[][] = [], netz = { knoten, zellen };
  for (let i = 0; i < BREIT; i++) for (let j = 0; j < TIEF; j++) {
    const x = mitte(i), z = mitte(j), hier: number[] = [];
    const hoehen = new Set([BODEN, ...MOEBEL].filter((f) => liegtUeber(f, x, z)).map((f) => f.y));
    for (const y of [...hoehen].sort((a, b) => a - b)) {
      if (!istFrei(x, y, z)) continue;
      hier.push(knoten.length);
      knoten.push({ nr: knoten.length, x, y, z, raum: raumBei(x, z)!, verdeckt: istVerdeckt(x, y, z), kanten: [] });
    }
    zellen.push(hier);
  }
  const an = (i: number, j: number, y: number): Knoten | undefined =>
    (i < 0 || j < 0 || i >= BREIT || j >= TIEF ? undefined : zellen[i * TIEF + j]!.map((n) => knoten[n]!).find((k) => Math.abs(k.y - y) <= MENSCH.stufe));
  for (const k of knoten) {
    const i = zelle(k.x, BREIT), j = zelle(k.z, TIEF);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const n = an(i + dx, j + dz, k.y);
      // Schräg nur, wenn beide Seiten frei sind, sonst bliebe er an der Ecke hängen; und nie über eine dünne Stelle im Weg hinweg.
      if (n && (!dx || !dz || (an(i + dx, j, k.y) && an(i, j + dz, k.y))) && istFrei((k.x + n.x) / 2, k.y, (k.z + n.z) / 2)) k.kanten.push({ nach: n.nr, art: 'gehen', kosten: (Math.hypot(dx, dz) * R) / MENSCH.tempo });
    }
    for (const r of RICHTUNGEN) {
      if (an(i + r.x, j + r.z, k.y)) continue;
      const lohnt = Array.from({ length: WEGE.sprungweite }, (_, n) => n + 1).some((n) => {
        const a = i + r.x * n, b = j + r.z * n;
        return a >= 0 && b >= 0 && a < BREIT && b < TIEF && zellen[a * TIEF + b]!.some((m) => knoten[m]!.y > k.y - MENSCH.stufe && knoten[m]!.y <= k.y + 1.6);
      });
      const oben = lohnt && springeProbe(netz, k, r);
      if (oben) k.kanten.push({ nach: oben.nach, art: 'springen', kosten: oben.dauer + WEGE.springen, richtung: r });
      for (const n of [1, 2]) {
        const x = k.x + r.x * n * R, z = k.z + r.z * n * R;
        if (!istFrei(x, k.y, z)) break;
        const boden = flaecheUnter(x, z, k.y)!, tief = k.y - boden.y, unten = tief > MENSCH.stufe ? an(i + r.x * n, j + r.z * n, boden.y) : undefined;
        if (!unten || !istFrei(x, k.y - 0.3, z)) continue;
        k.kanten.push({ nach: unten.nr, art: 'fallen', kosten: (n * R) / MENSCH.tempo + Math.sqrt((2 * tief) / MENSCH.schwerkraft) + WEGE.fallen, richtung: r });
        break;
      }
    }
  }
  for (const d of DURCHGAENGE) {
    if (d.hinaus) continue;
    const a = knotenBei(netz, d.a, 1), b = knotenBei(netz, d.b, 1), kosten = DURCHGANG.dauer[d.art] + WEGE.gang;
    knoten[a]!.kanten.push({ nach: b, art: 'gang', kosten, gang: d.nr });
    knoten[b]!.kanten.push({ nach: a, art: 'gang', kosten, gang: d.nr });
  }
  return netz;
}
export const netz = einmal(baueNetz);

/** Die Mitte eines Raums, für den Blick des Aliens. */
export const raummitte = (raum: Raum): Punkt => ({ x: RAEUME[raum].x, z: RAEUME[raum].z });

// ---------------------------------------------------------------- Suchen

export interface Suche {
  start: number;
  /** Diese Durchgänge hält er für versperrt. */
  zu: ReadonlySet<number>;
  /** Übergänge, die eben nicht klappten, als `von>nach`. */
  gesperrt: ReadonlySet<string>;
  /** Hier hängt die Hand: In diesem Raum wird offenes Gelände teuer, in ihrer Nähe sehr. */
  hand: Punkt | null;
}
export interface Karte { dauer: Float64Array; ueber: (NetzKante | null)[]; von: Int32Array }
export const kennung = (von: number, nach: number): string => `${von}>${nach}`;

/** Wie lange es von hier zu jedem Knoten dauert (Dijkstra). Eine Suche beantwortet damit alle Fragen einer Entscheidung. */
export function sucheWege(n: Netz, s: Suche): Karte {
  const { knoten } = n, dauer = new Float64Array(knoten.length).fill(Infinity), von = new Int32Array(knoten.length).fill(-1);
  const ueber: (NetzKante | null)[] = new Array<NetzKante | null>(knoten.length).fill(null), fertig = new Uint8Array(knoten.length);
  const haufen: number[] = [], werte: number[] = [];
  const rein = (nr: number, w: number): void => {
    let i = haufen.length;
    while (i > 0) { const e = (i - 1) >> 1; if (werte[e]! <= w) break; haufen[i] = haufen[e]!; werte[i] = werte[e]!; i = e; }
    haufen[i] = nr; werte[i] = w;
  };
  const raus = (): number => {
    const oben = haufen[0]!, nr = haufen.pop()!, w = werte.pop()!, l = haufen.length;
    if (l > 0) {
      let i = 0;
      for (;;) { let k = 2 * i + 1; if (k >= l) break; if (k + 1 < l && werte[k + 1]! < werte[k]!) k++; if (werte[k]! >= w) break; haufen[i] = haufen[k]!; werte[i] = werte[k]!; i = k; }
      haufen[i] = nr; werte[i] = w;
    }
    return oben;
  };
  if (s.start < 0) return { dauer, ueber, von };
  const handRaum = s.hand && raumBei(s.hand.x, s.hand.z);
  dauer[s.start] = 0;
  rein(s.start, 0);
  while (haufen.length) {
    const nr = raus();
    if (fertig[nr]) continue;
    fertig[nr] = 1;
    const hier = dauer[nr]!;
    for (const k of knoten[nr]!.kanten) {
      if (fertig[k.nach] || (k.gang !== undefined && s.zu.has(k.gang))) continue;
      if (k.art !== 'gehen' && s.gesperrt.size > 0 && s.gesperrt.has(kennung(nr, k.nach))) continue;
      const z = knoten[k.nach]!;
      let w = k.kosten;
      if (s.hand && z.raum === handRaum && !z.verdeckt) w *= weit(z, s.hand) < WEGE.handnah ? WEGE.unterHand : WEGE.gesehen;
      if (hier + w >= dauer[k.nach]!) continue;
      dauer[k.nach] = hier + w; von[k.nach] = nr; ueber[k.nach] = k;
      rein(k.nach, hier + w);
    }
  }
  return { dauer, ueber, von };
}

export interface Wegstueck { von: number; kante: NetzKante }
/** Der Weg dorthin, Stück für Stück; leer, wenn es keinen gibt oder er schon da ist. */
export function wegNach({ ueber, von }: Karte, ziel: number): Wegstueck[] {
  const weg: Wegstueck[] = [];
  for (let n = ziel; n >= 0 && ueber[n]; n = von[n]!) weg.push({ von: von[n]!, kante: ueber[n]! });
  return weg.reverse();
}

/** Kommt man von hier geradeaus dorthin, ohne von der Fläche zu treten oder anzustoßen? */
export function geradeFrei({ knoten, zellen }: Netz, a: Punkt3, b: Punkt3): boolean {
  const n = Math.ceil(weit(a, b) / (R / 2));
  for (let i = 1; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n;
    if (!zellen[zelle(x, BREIT) * TIEF + zelle(z, TIEF)]!.some((m) => Math.abs(knoten[m]!.y - b.y) < 0.1) || !istFrei(x, b.y, z)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- Das Alien muss weg

/** Was die Bots von Abschnitt 8a lesen: die Stufe, und nur beim Alien selbst das Minispiel. */
export interface Pflichtblick {
  stufe: 'ruf' | 'geht' | 'weg' | 'kommt';
  eigen?: { seit: number; nr: number; sperre: number; fertig: boolean; aufgabe: Spielblick | null };
}
export type Spielblick =
  | { art: 'kessel'; becher: { von: number; bis: number; tempo: number } | null; voll: number; anzahl: number; haeltSeit: number | null }
  | { art: 'fliege'; x: number; y: number; runde: number; anzahl: number; umkreis: number }
  | { art: 'suppe'; runden: number; anzahl: number; hast: number }
  | { art: 'kabel'; kabel: { farbe: string; form: string }[]; stecker: { farbe: string; form: string }[]; verbunden: (number | null)[] }
  | { art: 'socken'; socken: { farbe: string; muster: string; weg: boolean }[] };
/**
 * Bewusst mit eigenem, engem Typ: Der Bot hängt nur an den Feldern, die er liest. Steht das Feld (noch) nicht in der Sicht,
 * ist das Alien eben immer da.
 */
export const pflichtVon = (alien: object): Pflichtblick | null => (alien as { pflicht?: Pflichtblick | null }).pflicht ?? null;

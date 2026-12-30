/**
 * Der kurze Film, wenn man selbst sabotiert: Die Kamera fährt an den Griff heran, folgt dem, was man angestoßen hat, und sieht zu, wie es kaputtgeht. Danach ist wieder die Spielkamera
 * dran. Bei den Dominosteinen zeigt er nur den Schubs und gleitet gleich zurück: Dort will man weg sein, bevor es kracht. Nur wer drückt, sieht ihn; für alle anderen läuft dasselbe im Haus ab, aber ihr Blick gehört ihnen.
 *
 * Dazu der allerletzte: Wer zum dritten Mal gefangen wird, sieht einmal zu, wie er ins Einmachglas fällt und der Deckel zugeht (GLASFILM). Danach schaut er frei zu.
 *
 * Nur Rechnen: kein three.js. Wo sie wann steht, sind Stützpunkte; dazwischen fährt sie weich und nie über einen hinaus, damit sie in keinem Möbel landet (sabotagefilm.test.ts).
 */
import { MASCHINEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { hochkant, kurz, type Kameralage } from './kamera';
import { GLAESER, GLASPLATZ, GLASZEITEN } from './modelle/glaslage';
import { AUTO, autoLage, DOMINO, FERNSEHER, LASER, LASERZEITEN, zeiten } from './modelle/sabotage/ablauf';

export const FILM = {
  /** Sekunden, in denen sie aus der Spielkamera heranfährt. */
  hin: 0.5,
  /** So viel weiter offen ist sie auf einem hochkant gehaltenen Handy: Sonst wäre vom Geschehen nur ein Streifen zu sehen. */
  hochkant: 1.55,
} as const;

type Stelle = readonly [number, number, number];
/** Wann, wo sie steht, wohin sie schaut und wie weit sie offen ist (Grad). */
interface Stuetze { t: number; ort: Stelle; ziel: Stelle | ((t: number) => Stelle); offen: number }
const ZA = zeiten(AUTO), ZD = zeiten(DOMINO), ZL = zeiten(LASER), ZF = zeiten(FERNSEHER), DX = MASCHINEN.domino.x, { fernseher: TV } = MASCHINEN;
const dasAuto = (vor: number) => (t: number): Stelle => { const l = autoLage(t); return [l.x, l.y + 0.45, l.z - vor]; };

/** Der Film zum Glas von Mensch `id` hat die Nummer `GLASFILM + id`. */
export const GLASFILM = 10;
export const GLASENDE = 4.6;
/** Über die Bücher hinweg, die davor auf dem Tisch liegen. */
const glasfilm = ({ x, y, z }: Punkt3): Film => ({
  stuetzen: [
    { t: 0, ort: [x + 1.5, y + 1.75, z + 3.3], ziel: [x, y + 2.3, z], offen: 58 },
    { t: GLASZEITEN.faellt + 0.1, ort: [x + 1.4, y + 1.8, z + 3.1], ziel: [x, y + 1.2, z], offen: 54 },
    { t: GLASZEITEN.zu + 0.1, ort: [x + 0.9, y + 1.9, z + 2.8], ziel: [x, y + 1.25, z], offen: 48 },
    { t: 3, ort: [x + 0.35, y + 1.75, z + 2.5], ziel: [x, y + 0.95, z], offen: 46 },
    { t: GLASENDE, ort: [x + 0.1, y + 1.75, z + 2.7], ziel: [x, y + 1.05, z], offen: 50 },
  ],
  ruhig: [[0, 2]],
  schnitt: true,
});

interface Film {
  stuetzen: readonly Stuetze[];
  ruhig: readonly (readonly [ab: number, stuetze: number])[];
  /** So viele Sekunden vor dem Ende macht sie sich auf den Weg zurück in die Spielkamera. Ohne das endet er mit einem Schnitt. */
  heim?: number;
  /** Fängt mit einem Schnitt an: Sein Ort liegt ganz woanders im Haus, dorthin zu fahren ginge durch die Wände. */
  schnitt?: boolean;
}
/** Je Sabotage und je Glas. `ruhig`: Wer weniger Bewegung eingestellt hat, sieht nur diese stehenden Bilder, jedes ab seiner Zeit, mit einer Blende dazwischen. */
const FILME: Readonly<Record<number, Film>> = {
  ...Object.fromEntries(GLAESER.map((id) => [GLASFILM + id, glasfilm(GLASPLATZ[id])])),
  [AUTO]: {
    stuetzen: [
      { t: 0, ort: [30.1, 1.5, 12.5], ziel: [31.8, 0.7, 11.1], offen: 50 },
      { t: ZA.los - 0.12, ort: [30.2, 1.15, 12.0], ziel: [31.85, 0.65, 11.0], offen: 44 },
      { t: ZA.los + 0.4, ort: [30.45, 1.15, 11.1], ziel: dasAuto(0.3), offen: 54 },
      { t: ZA.los + 0.95, ort: [30.5, 0.95, 8.6], ziel: dasAuto(0.4), offen: 56 },
      { t: ZA.trifft - 0.45, ort: [30.2, 0.95, 6.2], ziel: dasAuto(0.5), offen: 58 },
      { t: ZA.trifft, ort: [30.0, 1.4, 4.3], ziel: [31.4, 1.9, 0.5], offen: 58 },
      { t: ZA.trifft + 0.5, ort: [30.1, 1.5, 3.8], ziel: [31.45, 1.6, 0.6], offen: 54 },
      { t: ZA.ende, ort: [30.0, 1.75, 4.1], ziel: [31.5, 1.1, 0.8], offen: 52 },
    ],
    ruhig: [[0, 1], [ZA.los + 0.7, 5]],
  },
  [DOMINO]: {
    stuetzen: [
      { t: 0, ort: [21.3, 1.3, 30.3], ziel: [DX, 0.8, 29.85], offen: 50 },
      { t: 0.75, ort: [21.1, 1.5, 30.15], ziel: [DX, 0.95, 29.7], offen: 46 },
      { t: ZD.ende, ort: [21.9, 2.3, 29.8], ziel: [DX, 1.7, 28.4], offen: 56 },
    ],
    ruhig: [[0, 1]],
    heim: 0.55,
  },
  [LASER]: {
    stuetzen: [
      { t: 0, ort: [43.1, 1.25, 38.6], ziel: [41.6, 0.9, 36.5], offen: 48 },
      { t: ZL.los - 0.05, ort: [42.7, 0.95, 38.1], ziel: [41.6, 0.9, 36.5], offen: 42 },
      { t: ZL.los + 0.32, ort: [43.6, 2.4, 39.6], ziel: [43.2, 2.4, 36], offen: 56 },
      { t: ZL.los + 0.6, ort: [44.3, 3.0, 39.2], ziel: [46.4, 2.4, 36], offen: 56 },
      { t: LASERZEITEN.schuss, ort: [45.4, 3.4, 38.3], ziel: [54, 2.4, 36], offen: 58 },
      { t: LASERZEITEN.da + 0.1, ort: [55.4, 3.3, 37.9], ziel: [63.4, 2.5, 36], offen: 52 },
      { t: ZL.trifft - 0.05, ort: [59.3, 3.2, 37.6], ziel: [63.4, 2.45, 36], offen: 46 },
      { t: ZL.trifft + 0.35, ort: [58.2, 3.3, 37.7], ziel: [62.9, 2.1, 35.6], offen: 54 },
      { t: ZL.ende, ort: [57.8, 3.5, 37.8], ziel: [62.5, 1.5, 35.4], offen: 52 },
    ],
    ruhig: [[0, 1], [ZL.los, 3], [LASERZEITEN.schuss, 6]],
  },
  // Über seine Schulter auf den Knopf, dann zurück, bis das ganze Bild zu sehen ist.
  [FERNSEHER]: {
    stuetzen: [
      { t: 0, ort: [13.7, 4.3, 40.9], ziel: [TV.knopf.x, 3.4, 43], offen: 46 },
      { t: ZF.los - 0.15, ort: [13.9, 4.1, 41.2], ziel: [TV.knopf.x, 3.5, 43], offen: 42 },
      { t: ZF.trifft, ort: [13.2, 4.7, 38.6], ziel: [12.9, 4.6, 43.3], offen: 54 },
      { t: ZF.trifft + 0.7, ort: [12.4, 5.0, 36.4], ziel: [TV.x, 5.0, 43.3], offen: 56 },
      { t: ZF.ende, ort: [12.1, 5.2, 35.9], ziel: [TV.x, 5.0, 43.3], offen: 54 },
    ],
    ruhig: [[0, 1], [ZF.trifft - 0.05, 3]],
  },
};

/** Kubisch durch die Stützpunkte; die Steigung ist so begrenzt, dass sie zwischen zweien nie über deren Werte hinausschießt (Fritsch und Carlson). */
function weich(zeit: readonly number[], wert: readonly number[], t: number): number {
  const n = zeit.length - 1;
  if (t <= zeit[0]!) return wert[0]!;
  if (t >= zeit[n]!) return wert[n]!;
  const i = zeit.findIndex((z) => z > t) - 1, steil = (j: number): number => (wert[j + 1]! - wert[j]!) / (zeit[j + 1]! - zeit[j]!);
  const m = (j: number): number => { if (j === 0 || j === n) return 0; const a = steil(j - 1), b = steil(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const h = zeit[i + 1]! - zeit[i]!, u = (t - zeit[i]!) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * wert[i]! + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * wert[i + 1]! + (u3 - u2) * h * m(i + 1);
}
const punkt = ([x, y, z]: Stelle): Punkt3 => ({ x, y, z }), GRAD = Math.PI / 180;

function lageAus(ort: Punkt3, ziel: Punkt3, offen: number, seiten: number): Kameralage {
  const x = ziel.x - ort.x, y = ziel.y - ort.y, z = ziel.z - ort.z, k = 1 + (FILM.hochkant - 1) * hochkant(seiten);
  return { ort, gier: Math.atan2(x, z), neigung: -Math.atan2(y, Math.hypot(x, z)), oeffnung: (2 * Math.atan(Math.tan((offen * GRAD) / 2) * k)) / GRAD };
}
/** Wo die Filmkamera `t` Sekunden nach dem Druck steht. `ziel`: worauf sie schaut. */
export function filmlage(nr: number, t: number, seiten: number, ruhig = false): Kameralage & { ziel: Punkt3 } {
  const { stuetzen, ruhig: bilder } = FILME[nr]!, bei = (z: Stuetze['ziel']): Stelle => (typeof z === 'function' ? z(t) : z);
  if (ruhig) {
    const s = stuetzen[bilder.filter(([ab]) => ab <= t).at(-1)?.[1] ?? 0]!, ziel = punkt(typeof s.ziel === 'function' ? s.ziel(s.t) : s.ziel), ort = punkt(s.ort);
    return { ...lageAus(ort, ziel, s.offen, seiten), ziel };
  }
  const zeit = stuetzen.map((s) => s.t), durch = (w: (s: Stuetze) => number): number => weich(zeit, stuetzen.map(w), t);
  const ort = { x: durch((s) => s.ort[0]), y: durch((s) => s.ort[1]), z: durch((s) => s.ort[2]) }, ziel = { x: durch((s) => bei(s.ziel)[0]), y: durch((s) => bei(s.ziel)[1]), z: durch((s) => bei(s.ziel)[2]) };
  return { ...lageAus(ort, ziel, durch((s) => s.offen), seiten), ziel };
}
/** Bei welchem stehenden Bild man ist: Wechselt es, wird überblendet. */
const bildnummer = (nr: number, t: number): number => FILME[nr]!.ruhig.filter(([ab]) => ab <= t).length;

/** Ist er vorbei? */
const ende = (nr: number): number => (nr >= GLASFILM ? GLASENDE : zeiten(nr).ende);

export interface Filmauftrag { nr: number; t: number }
export interface Filmbild { lage: Kameralage; ziel: Punkt3 }

const zwischen = (a: Kameralage, b: Kameralage, k: number): Kameralage => {
  const m = (x: number, y: number): number => x + (y - x) * k;
  return { ort: { x: m(a.ort.x, b.ort.x), y: m(a.ort.y, b.ort.y), z: m(a.ort.z, b.ort.z) }, gier: a.gier + kurz(b.gier - a.gier) * k, neigung: m(a.neigung, b.neigung), oeffnung: m(a.oeffnung, b.oeffnung) };
};

/** Merkt sich, ob er läuft. Einmal je Bild gefragt. */
export class Sabotagefilm {
  private laeuft: { nr: number; von: Kameralage; war: number } | null = null;
  /** Diesen hat man weggedrückt: Er fängt nicht wieder an. */
  private aus: number | null = null;

  constructor(/** Am Gerät ist weniger Bewegung eingestellt. */ private readonly ruhig = false) {}

  get an(): boolean { return this.laeuft !== null; }
  abbrechen(): void { this.aus = this.laeuft?.nr ?? this.aus; }
  /** Zeigt er das? Nicht, wenn es vorbei oder weggedrückt ist. */
  soll(a: Filmauftrag | null): a is Filmauftrag { return a !== null && a.nr !== this.aus && a.t < ende(a.nr); }
  /** Springt die Ansicht im nächsten Bild? Dann braucht es vorher eines von der alten. */
  blendet(a: Filmauftrag | null): boolean {
    if (!this.soll(a)) return this.laeuft !== null;
    return (this.laeuft?.nr !== a.nr && FILME[a.nr]!.schnitt === true) || (this.ruhig && (this.laeuft === null || bildnummer(a.nr, a.t) !== this.laeuft.war));
  }
  /** `spielkamera`: wo sie ohne den Film stünde; `zuletzt`: wo sie im letzten Bild stand. `null`: Es läuft keiner. */
  bild(a: Filmauftrag | null, spielkamera: Kameralage, zuletzt: Kameralage | null, seiten: number): Filmbild | null {
    if (a?.nr !== this.aus) this.aus = null;
    if (!this.soll(a)) { this.laeuft = null; return null; }
    if (this.laeuft?.nr !== a.nr) this.laeuft = { nr: a.nr, von: zuletzt ?? spielkamera, war: 0 };
    this.laeuft!.war = bildnummer(a.nr, a.t);
    const l = filmlage(a.nr, a.t, seiten, this.ruhig), u = this.ruhig || FILME[a.nr]!.schnitt ? 1 : Math.min(1, a.t / FILM.hin), k = u * u * (3 - 2 * u);
    const { heim } = FILME[a.nr]!, rest = heim && !this.ruhig ? Math.min(1, (ende(a.nr) - a.t) / heim) : 1;
    if (rest < 1) return { ziel: l.ziel, lage: zwischen(spielkamera, l, rest * rest * (3 - 2 * rest)) };
    return { ziel: l.ziel, lage: k >= 1 ? l : zwischen(this.laeuft!.von, l, k) };
  }
}

/**
 * Wie die beiden Sabotagen ablaufen, an denen man ein Rad dreht, wie ablauf.ts nur zum Rechnen: Am Wasserhahn dreht man dreimal, dann schießt das Wasser heraus. Am Ventil vom Heizkessel dreht
 * man genauso weit zu viel: Der Zeiger wandert ins Rote, es gluckert, das Überdruckventil fliegt auf, und dann klopft es in allen Rohren im Haus, bis das Alien den Druck wieder ausgleicht.
 */
import { HEIZREGLER, WASSERHAHN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { HAHN, HEIZUNG, KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { klemme } from '../../../modelle/stil-haus';
import type { Marke } from './ablauf';

const stufe = (a: number, b: number, t: number): number => { const u = klemme((t - a) / (b - a)); return u * u * (3 - 2 * u); };
const HZ = STREICH.ablauf[WASSERHAHN]!, RZ = STREICH.ablauf[HEIZREGLER]!;

/** Dreimal greift er um und dreht je eine gute Vierteldrehung. */
export const HAHNDREH = { ab: [0.16, 0.5, 0.84], dreht: 0.26, weit: 1.7 } as const;
/** So weit ist das Rad gedreht (Bogenmaß). Bricht das Wasser durch, reißt es das Rad noch ein Stück mit, und solange es läuft, rüttelt es daran. */
export function hahnwinkel(t: number, laeuft: boolean, uhr: number): number {
  const gedreht = HAHNDREH.ab.reduce((w, ab) => w + HAHNDREH.weit * stufe(ab, ab + HAHNDREH.dreht, t), 0), reisst = t > HZ.trifft ? 4 * (1 - Math.exp(-(t - HZ.trifft) * 3)) : 0;
  return (laeuft && t < HZ.los ? 9 : gedreht + reisst) + (laeuft ? 0.08 * Math.sin(uhr * 37) : 0);
}

// ---------------------------------------------------------------- Der Heizkessel

/** Hier sitzt, was sich am Kessel rührt. `uhr`: der Druckmesser über dem Rad. `ventil`: das Überdruckventil oben auf dem Kessel. `flansche`: Dort pfeift es aus den Dichtungen, zum Raum hin. */
export const KESSELTEILE = {
  uhr: { x: KESSEL.rad.x - 0.04, y: 1.68, z: KESSEL.rad.z, r: 0.27 },
  ventil: { x: (KESSEL.x0 + KESSEL.x1) / 2, y: KESSEL.hoch, z: 49 },
  flansche: [{ x: KESSEL.x0 + 0.2, y: 1.5, z: KESSEL.z0 + 0.5 }, { x: KESSEL.x0 + 0.2, y: 1.5, z: KESSEL.z1 - 0.4 }],
  /** Die beiden Steigrohre links und rechts neben der großen Tür. Sie schlagen gegen ihre Schellen. */
  rohre: [{ x: HEIZRAUM.x0 + 0.32, z: HEIZRAUM.z0 + 0.22 }, { x: 33.12, z: HEIZRAUM.z0 + 0.22 }],
} as const;
/** Ab hier (s seit dem Druck) schaut der Film durch die große Tür ins Wohnzimmer: Dann muss sie offen stehen. */
export const TUERBLICK = RZ.trifft + 0.5;

/** Da fliegt das Ventil auf, und die Panne beginnt. */
export const PLATZT = RZ.trifft;
/** So lange klopft es im Voraus gerechnet; länger lässt kein Alien die Panne liegen. */
const KLOPFT_BIS = 240;
/** Die Abstände (s) dazwischen, immer wieder von vorn: unregelmäßig, mal zweimal kurz hintereinander, dann wieder lange nichts. Ein gleichmäßiger Takt nervte und klänge nach Musik. */
const ABSTAND = [1.9, 0.42, 2.7, 1.5, 3.1, 0.38, 0.5, 2.3, 3.4, 1.2, 2.9] as const;
/** Wann es klopft (s seit dem Druck): dreimal, während man zusieht, dann weiter, solange die Panne offen ist. */
export const KLOPFT: readonly number[] = (() => {
  const l = [0.5, 0.95, 1.5].map((s) => RZ.trifft + s);
  for (let i = 0; l.at(-1)! < KLOPFT_BIS; i++) l.push(l.at(-1)! + ABSTAND[i % ABSTAND.length]!);
  return l;
})();
/** Woran es klopft. Die ersten beiden sieht man im Film, der Badheizkörper steht daneben im Bad, und der Rest sind Rohre in den Wänden anderer Zimmer: Man soll hören, dass es überall ist. */
const ROHRORTE: readonly (Punkt3 & { hoehe: number })[] = [
  ...KESSELTEILE.rohre.map(({ x, z }, i) => ({ x, y: 1.9, z, hoehe: 1 + 0.16 * i })),
  { x: HEIZUNG.x0 + 0.2, y: 1.4, z: HEIZUNG.z0 + 0.3, hoehe: 0.9 }, { x: HEIZUNG.x0 + 0.2, y: 2.7, z: HEIZUNG.z0 + 2.8, hoehe: 0.96 },
  { x: 42, y: 1.6, z: 45.4, hoehe: 1.28 }, { x: 8, y: 1.6, z: 45.4, hoehe: 0.84 }, { x: 67.4, y: 1.8, z: 14, hoehe: 1.1 }, { x: 0.6, y: 1.8, z: 12, hoehe: 1.2 },
];
/** Der Reihe nach, aber nie zweimal nebeneinander. */
const REIHE = [0, 1, 0, 4, 2, 3, 6, 1, 5, 2, 7, 0, 3] as const;
export const klopfort = (nr: number): number => REIHE[nr % REIHE.length]!;
/** Welcher Schlag zuletzt kam, und wie lange er her ist (s); `null`: noch keiner. */
export function letzterSchlag(t: number): { nr: number; seit: number } | null {
  let a = 0, b = KLOPFT.length;
  while (a < b) { const m = (a + b) >> 1; if (KLOPFT[m]! <= t) a = m + 1; else b = m; }
  return a === 0 ? null : { nr: a - 1, seit: t - KLOPFT[a - 1]! };
}
/** Wie sehr es an diesem Rohr (Nummer in ROHRORTE) gerade rüttelt, 0 bis 1. */
const ruettelt = (t: number, ort: number): number => { const s = letzterSchlag(t); return s && klopfort(s.nr) === ort ? Math.exp(-s.seit * 6) : 0; };
export const steigrohrbeben = (t: number, i: 0 | 1): number => ruettelt(t, i);
/** So weit (m, zur Seite) ruckt der Heizkörper im Bad. Für badmoebel.ts: Dort steht er fest. */
export function heizkoerperbeben(t: number, uhr: number): number { const k = Math.max(ruettelt(t, 2), ruettelt(t, 3)); return k < 0.01 ? 0 : 0.05 * k * Math.sin(uhr * 68); }

/** Dreimal greift er um, wie am Wasserhahn, denn beide Räder sind gleich groß. */
export const ventilwinkel = (t: number): number => HAHNDREH.ab.reduce((w, ab) => w + HAHNDREH.weit * stufe(ab, ab + HAHNDREH.dreht, t), 0);
const RUHT = 0.24;
/**
 * Was der Druckmesser zeigt, 0 bis 1; ab `ROT` ist es zu viel. Mit jedem Griff steigt er ein Stück, nach dem letzten von allein weiter, und solange die Panne offen ist, zittert er am Anschlag.
 * `aus`: Sekunden, seit der Druck wieder stimmt.
 */
export const ROT = 0.7;
export function kesseldruck(t: number, kaputt: boolean, aus: number): number {
  if (kaputt && t < RZ.trifft) return 0.94;
  if (!kaputt && t <= 0) return RUHT + 0.7 * Math.exp(-aus * 1.6);
  return RUHT + 0.16 * (ventilwinkel(t) / (HAHNDREH.ab.length * HAHNDREH.weit)) + 0.57 * stufe(RZ.los - 0.1, RZ.trifft, t);
}
/** Wie sehr der Kessel selbst bebt, 0 bis 1: Es baut sich auf, mit dem Ventil kommt der große Stoß, und danach rumort er weiter. */
function unruhe(t: number, kaputt: boolean): number {
  if (t < RZ.trifft) return kaputt ? 0.3 : 0.55 * stufe(RZ.los - 0.2, RZ.trifft, t);
  const s = letzterSchlag(t);
  return Math.max(0.3, Math.exp(-(t - RZ.trifft) * 1.7), s ? 0.55 * Math.exp(-s.seit * 5) : 0);
}
/** Um so viel (m und Bogenmaß) ist der ganze Kessel gerade aus seiner Lage. Was darauf sitzt, rechnet badmaschinen.ts damit, und der feste Kessel soll es genauso: Sonst lösten sich Rad und Uhr von ihm. */
export function kesselbeben(t: number, uhr: number, kaputt: boolean): { x: number; y: number; z: number; rollt: number } {
  if (t <= 0 && !kaputt) return { x: 0, y: 0, z: 0, rollt: 0 };
  const u = unruhe(t, kaputt);
  return { x: 0.022 * u * Math.sin(uhr * 61), y: 0.026 * u * Math.abs(Math.sin(uhr * 47)), z: 0.016 * u * Math.sin(uhr * 73), rollt: 0.014 * u * Math.sin(uhr * 53) };
}
/** Der Deckel vom Überdruckventil: wie hoch er über seinem Sitz ist (m) und wie schief. Erst klappert er, dann reißt es ihn hoch, und er tanzt auf dem Dampf. */
export function ventildeckel(t: number, uhr: number, kaputt: boolean): { hoch: number; kippt: number } {
  if (t < RZ.trifft && !kaputt) { const k = stufe(RZ.los + 0.2, RZ.trifft, t); return { hoch: 0.07 * k * Math.abs(Math.sin(uhr * 31)), kippt: 0.14 * k * Math.sin(uhr * 27) }; }
  const d = dampfstrahl(t, kaputt), flug = t >= RZ.trifft ? 0.42 * Math.exp(-(t - RZ.trifft) * 2.2) : 0;
  return { hoch: flug + 0.2 * d + 0.05 * Math.abs(Math.sin(uhr * 23)), kippt: 0.5 + 0.2 * d * Math.sin(uhr * 19) };
}
/** Wie stark es oben herausschießt, 0 bis 1: zwei Sekunden ein Strahl, danach nur noch ein Wölkchen bei jedem Schlag. */
export function dampfstrahl(t: number, kaputt: boolean): number {
  if (!kaputt && t < RZ.trifft) return 0;
  const s = letzterSchlag(t), puff = s ? 0.5 * Math.exp(-s.seit * 1.9) : 0;
  return klemme(Math.max(t < RZ.trifft ? 0.3 : 1 - stufe(RZ.trifft + 1.6, RZ.trifft + 2.8, t), puff));
}

const TROPFEN = ['#6fb1d0', '#a9d6ea', '#ffffff'] as const, ROST = ['#c98f55', '#f6e3c8', '#8a6136'] as const, DAMPF = ['#ffffff', '#edf3f4', '#dfe9ec'] as const;
const rad = { x: HAHN.griff.x, y: HAHN.griff.y, z: HAHN.griff.z }, strahl = { x: HAHN.strahl.x, y: 3.6, z: HAHN.strahl.z }, kesselrad: Punkt3 = KESSEL.rad, { ventil, uhr: messer } = KESSELTEILE;
const jeZeit = (marken: readonly Marke[]): readonly Marke[] => [...marken].sort((a, b) => a.um - b.um);
export const BADMARKEN: Readonly<Record<number, readonly Marke[]>> = {
  [WASSERHAHN]: jeZeit([
    ...HAHNDREH.ab.map((um, i): Marke => ({ um, ort: rad, klang: 'hahn_quietscht', staerke: 0.65 + 0.15 * i, hoehe: 0.94 + 0.08 * i })),
    { um: HZ.trifft, ort: strahl, klang: 'wasser_schiesst', beben: 0.3, teile: { zahl: 16, farben: TROPFEN, wucht: 0.6, gross: 0.2 } },
    ...[0.18, 0.4, 0.7, 1.1].map((ab): Marke => ({ um: HZ.trifft + ab, ort: strahl, teile: { zahl: 7, farben: TROPFEN, wucht: 0.42 - ab * 0.15, gross: 0.16 } })),
  ]),
  [HEIZREGLER]: jeZeit([
    ...HAHNDREH.ab.map((um, i): Marke => ({ um, ort: kesselrad, klang: 'hahn_quietscht', staerke: 0.55 + 0.15 * i, hoehe: 0.74 + 0.06 * i })),
    { um: RZ.los + 0.05, ort: messer, klang: 'heizung_gluckert' },
    { um: RZ.trifft, ort: ventil, klang: 'rohr_platzt', staerke: 0.8, hoehe: 1.18, beben: 0.55, staub: 0.4, teile: { zahl: 14, farben: DAMPF, wucht: 0.9, gross: 0.2 } },
    // Die ersten drei sieht man und spürt sie. Danach sind sie leiser und rieseln nur: Es soll da sein, nicht stören.
    ...KLOPFT.map((um, i): Marke => {
      const { hoehe, ...ort } = ROHRORTE[klopfort(i)]!, film = i < 3;
      return { um, ort, klang: 'heizung_klopft', staerke: film ? 0.9 - 0.12 * i : 0.34 + 0.1 * (i % 3), hoehe, staub: film ? 0.34 : 0.14, ...(film ? { beben: 0.26 - 0.06 * i, teile: { zahl: 5, farben: ROST, wucht: 0.3, gross: 0.12 } } : {}) };
    }),
  ]),
};

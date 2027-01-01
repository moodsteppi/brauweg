/**
 * Was sich in der Badewanne bewegt und was herausläuft: der Wasserstand, die treibenden Boote, der Schaum und die Pfütze davor. Alles folgt aus zwei Zahlen,
 * der Zeit und `ueber` (wie weit sie übergelaufen ist, 0 bis 1). Darum steht nichts davon in der Welt, und Server wie Gerät rechnen dasselbe.
 *
 * Wie ein Mensch schwimmt, steht in schwimmen.ts, wer den Hahn aufdreht, in streich.ts, und wie das Wasser steigt und fällt, in bad.ts.
 */
import { aufTeppich, BECKEN, imBecken, PEGEL } from './badmoebel.js';
import { WANNE } from './badezimmer.js';
import type { Badlage, Flaeche, Punkt, Punkt3, Wannenstand } from './typen.js';
import { UEBERLAUF } from './werte.js';

// ---------------------------------------------------------------- Wasser

const klemme01 = (v: number): number => Math.min(1, Math.max(0, v));
/** Erst steigt es bis über den Rand, dann läuft es auf den Boden. */
export const pegelBei = (ueber: number): number => PEGEL.ruhe + (PEGEL.voll - PEGEL.ruhe) * klemme01(ueber / UEBERLAUF.rand);
/** Hier sind die Füße eines Schwimmers. */
export const schwimmhoehe = (pegel: number): number => pegel - PEGEL.tief;

// ---------------------------------------------------------------- Boote

export type BootArt = 'segelboot' | 'seifenschale' | 'floss' | 'schwamm' | 'ente';
/** Um `x`, `z` herum treibt es, höchstens `wx` und `wz` weit und einmal in `dauer` Sekunden hin und her. So kommt keines dem anderen in den Weg. */
export interface Boot extends Punkt { nr: number; art: BootArt; b: number; t: number; rund?: boolean; wx: number; wz: number; dauer: number; ab: number }
export const BOOTE: readonly Boot[] = ([
  { art: 'segelboot', x: 11.7, z: 60.6, b: 1.8, t: 1, wx: 0.6, wz: 0.18, dauer: 23, ab: 0 },
  { art: 'seifenschale', x: 12.3, z: 59.15, b: 1.5, t: 0.9, wx: 0.5, wz: 0.12, dauer: 29, ab: 2 },
  { art: 'floss', x: 12, z: 62.25, b: 1.5, t: 1, wx: 0.7, wz: 0.2, dauer: 31, ab: 4 },
  { art: 'schwamm', x: 18.2, z: 59.6, b: 1.6, t: 1.1, wx: 0.6, wz: 0.12, dauer: 26, ab: 1 },
  { art: 'ente', x: 18.9, z: 61.75, b: 1.5, t: 1.5, rund: true, wx: 0.8, wz: 0.35, dauer: 34, ab: 3 },
] as const).map((b, nr) => ({ nr, ...b }));
/** So hoch liegt ein leeres Boot im Wasser, so viel tiefer eines, auf dem jemand steht, und so weit reicht es hinunter. */
export const BOOTHOCH = { leer: 0.26, sinkt: 0.12, dicke: 0.5 } as const;
/** Ein treibendes Boot: `treibt` ist sein Tempo, und wer darauf steht, fährt mit. */
export interface Bootflaeche extends Flaeche { treibt: Punkt; voll: boolean }

const TAU = 2 * Math.PI;
/** Wo es zu dieser Zeit ist und wohin es treibt. Hin und her und quer dazu im anderen Takt, sonst sähe man eine Schiene. */
export function bootOrt(b: Boot, zeit: number): Punkt & { vx: number; vz: number } {
  const w = TAU / b.dauer, q = w * 1.6, i = w * zeit + b.ab, j = q * zeit + b.ab * 2;
  return { x: b.x + b.wx * Math.sin(i), z: b.z + b.wz * Math.sin(j), vx: b.wx * w * Math.cos(i), vz: b.wz * q * Math.cos(j) };
}
/** Steht dort jemand darauf? */
const stehtAuf = (b: Boot, p: Punkt, y: number, l: Punkt3): boolean => Math.abs(l.y - y) < 0.3 && (b.rund ? Math.hypot(l.x - p.x, l.z - p.z) <= b.b / 2 : Math.abs(l.x - p.x) <= b.b / 2 && Math.abs(l.z - p.z) <= b.t / 2);
/** `leute`: Wer darauf steht, drückt es ein Stück ins Wasser. */
export const bootflaechen = (pegel: number, zeit: number, leute: Iterable<Punkt3>): Bootflaeche[] => {
  const da = [...leute].filter((l) => nahWanne(l));
  return BOOTE.map((b) => {
    const { x, z, vx, vz } = bootOrt(b, zeit), y = pegel + BOOTHOCH.leer, voll = da.some((l) => stehtAuf(b, { x, z }, y, l));
    return { id: `boot-${b.nr}`, x, z, b: b.b, t: b.t, y: voll ? y - BOOTHOCH.sinkt : y, dicke: BOOTHOCH.dicke, ...(b.rund ? { rund: true } : {}), treibt: { x: vx, z: vz }, voll };
  });
};

/** So nah an der Wanne fragt die Bewegung nach Booten und Wasser; woanders kostet das alles nichts. */
export const nahWanne = ({ x, y, z }: Punkt3): boolean => y > 1 && x > WANNE.x0 - 1 && x < WANNE.x1 + 1 && z > WANNE.z0 - 1;
export const badlage = ({ ueber }: Pick<Wannenstand, 'ueber'>, zeit: number, leute: Iterable<Punkt3>): Badlage => { const pegel = pegelBei(ueber); return { pegel, boote: bootflaechen(pegel, zeit, leute) }; };
/** Voll, still und ohne Boote: So rechnet, wer nur das feste Haus kennt, etwa das Wegenetz der Bots. */
export const RUHIGES_BAD: Badlage = { pegel: PEGEL.ruhe, boote: [] };

// ---------------------------------------------------------------- Schaum

/** Schaumberge, jeder ein liegendes Ei. `h`: So hoch steht er über dem Wasser. Sie bleiben, wo sie sind, sonst schwämme einem das Versteck davon. */
export const SCHAUM = [
  { x: 10.05, z: 62.35, rx: 1, rz: 0.72, h: 0.95 }, { x: 14.9, z: 59.1, rx: 1.35, rz: 0.6, h: 0.8 }, { x: 16.2, z: 62.5, rx: 1.7, rz: 0.6, h: 1.05 }, { x: 20.2, z: 59.05, rx: 0.8, rz: 0.55, h: 0.75 },
] as const;
/** Steckt der Kopf eines Schwimmers im Schaum? Wer daneben steht oder darüber hinwegspringt, den verdeckt er nicht. */
export const imSchaum = ({ x, y, z }: Punkt3): boolean =>
  y > BECKEN.grund && y < WANNE.rand - 0.4 && imBecken(x, z) && SCHAUM.some((s) => ((x - s.x) / s.rx) ** 2 + ((z - s.z) / s.rz) ** 2 <= 1);

// ---------------------------------------------------------------- Die Pfütze

/** Von der Wanne aus breitet sie sich aus, einer nach dem anderen. `ab`: Bei diesem Stand kommt das Wasser dort an. */
export const LACHE = [
  { x: 14.6, z: 57.1, rx: 6.9, rz: 1.15, ab: 0.2 }, { x: 9.6, z: 55.2, rx: 2, rz: 2.4, ab: 0.34 }, { x: 20.9, z: 55.1, rx: 2.5, rz: 2.6, ab: 0.4 }, { x: 24.2, z: 53.6, rx: 2.4, rz: 1.7, ab: 0.6 }, { x: 9.4, z: 51.6, rx: 1.7, rz: 2, ab: 0.65 },
] as const;
/** Wie weit ein Teil der Pfütze schon ist, von 0 bis 1. Erst schnell, dann langsam, wie Wasser eben läuft. */
export const lacheWeit = (nr: number, ueber: number): number => { const { ab } = LACHE[nr]!, t = klemme01((ueber - ab) / (1 - ab)); return t <= 0 ? 0 : Math.sqrt(1 - (1 - t) ** 2); };
/** Steht man hier im Nassen? Der Teppich saugt alles auf. */
export const inPfuetze = ({ x, y, z }: Punkt3, ueber: number): boolean =>
  ueber > UEBERLAUF.rand && Math.abs(y) < 0.05 && z < WANNE.z0 && !aufTeppich({ x, y, z }) && LACHE.some((l, i) => { const w = lacheWeit(i, ueber); return w > 0 && ((x - l.x) / l.rx) ** 2 + ((z - l.z) / l.rz) ** 2 <= w * w; });

/**
 * Zeichen an das Team: eine Geste über der laufenden Haltung. Die Sprechblase dazu steht in blase.ts.
 * Beine und Rumpf bleiben beim Zustand, damit man auch im Laufen winken kann.
 */
import { hand, lege, type Feld, type Pose } from './pose';
import { mische, spur, welle } from './rechnen';

interface Geste {
  /** Welche Arme sie braucht. */
  arme: 'R' | 'LR' | '';
  haltung: (p: Pose, t: number) => void;
}

export const ZEICHEN = {
  /** Heranwinken: Unterarm schaufelt zur Brust. */
  komm: { arme: 'R', haltung(p, t) {
    const w = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 1.5);
    hand(p, 'R', { x: 0.2, y: mische(0.2, 0.42, w), z: mische(0.82, 0.28, w), ell: 0.35 });
    lege(p, { mundBreit: 1.1, mundBogen: 0.8, braue: 0.4 });
    p.kopfNick += w * 0.1;
  } },
  /** Flache Hand nach vorn. */
  warte: { arme: 'R', haltung(p, t) {
    hand(p, 'R', { x: 0.1, y: 0.22, z: 0.84 + spur(t, [0, -0.3], [0.18, 0.08], [0.32, 0]) + welle(t * 1.2) * 0.02, ell: 0.2, daumen: 0.4, auf: 1 });
    lege(p, { mundBreit: 0.6, mundBogen: -0.2, braue: 0.4, auge: 1.15 });
    p.beuge -= 0.08;
  } },
  /** Finger vor die Lippen, geduckt. */
  leise: { arme: 'R', haltung(p, t) {
    hand(p, 'R', { kopf: 1, kx: 0.1, ky: -0.86 + welle(t * 1.6) * 0.03, kz: 1.18, finger: 1, ell: 0.45 });
    lege(p, { mundBreit: 0.3, mundBogen: 0, mundAuf: 0.12, braue: 0.35, zorn: -0.2 });
    p.kopfNick += 0.1;
    p.kopfGier += welle(t * 0.7) * 0.2;
  } },
  /** Beide Arme hoch und wedeln. */
  hilf: { arme: 'LR', haltung(p, t) {
    const a = welle(t * 2.3);
    hand(p, 'L', { x: 0.36 + a * 0.22, y: 0.9, z: 0.15, ell: 1 });
    hand(p, 'R', { x: 0.36 - a * 0.22, y: 0.9, z: 0.15, ell: 1 });
    lege(p, { auge: 1.3, braue: 0.9, zorn: -1, mundBreit: 0.7, mundBogen: -0.4, mundAuf: 0.75 });
    p.kopfNick -= 0.12;
  } },
  /** Ausgestreckter Finger nach vorn: dorthin, wohin die Figur schaut. */
  dort: { arme: 'R', haltung(p, t) {
    const stoss = spur(t % 0.9, [0, 0], [0.12, 0.1], [0.34, 0]);
    hand(p, 'R', { x: 0.05, y: 0.12, z: 0.86 + stoss, finger: 1, ell: 0.15 });
    lege(p, { mundBreit: 0.7, mundBogen: 0.3, braue: 0.4 });
    p.beuge += 0.06 + stoss * 0.6;
    p.brustGier += 0.3;
    p.kopfGier -= 0.12;
  } },
  /** Nicken und Daumen hoch. */
  ja: { arme: 'R', haltung(p, t) {
    hand(p, 'R', { x: 0.12, y: -0.12, z: 0.72, daumen: 1, ell: 0.2 });
    lege(p, { auge: 0.1, lid: 1, mundBreit: 1.15, mundBogen: 0.95, braue: 0.4 });
    p.kopfNick += 0.08 + welle(t * 1.9) * 0.24;
  } },
  /** Kopfschütteln, Zeigefinger wedelt. */
  nein: { arme: 'R', haltung(p, t) {
    const a = welle(t * 1.9);
    hand(p, 'R', { x: 0.24 + a * 0.12, y: 0.24, z: 0.6, finger: 1, ell: 0.2 });
    lege(p, { zorn: 0.6, mundBreit: 0.7, mundBogen: -0.55, auge: 0.85 });
    p.kopfGier += a * 0.5;
  } },
  /** Hampelmann: große Bewegung, die von oben auffällt. */
  ablenken: { arme: 'LR', haltung(p, t) {
    const a = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 1.7);
    hand(p, 'L', { x: mische(0.8, 0.3, a), y: mische(-0.35, 0.92, a), z: 0.05, ell: 1 });
    hand(p, 'R', { x: mische(0.8, 0.3, a), y: mische(-0.35, 0.92, a), z: 0.05, ell: 1 });
    lege(p, { auge: 1.2, braue: 0.8, mundBreit: 1.1, mundBogen: 0.9, mundAuf: 0.6 });
    p.kopfRoll += welle(t * 0.85) * 0.2;
    p.neige += welle(t * 0.85) * 0.12;
  } },
  /** Die folgenden drei kennt nur der Regelkern. */
  graben: { arme: 'R', haltung(p, t) {
    const a = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 1.6);
    hand(p, 'R', { x: 0.05, y: mische(-0.15, -0.72, a), z: 0.62, ell: 0.5 });
    p.beuge += 0.12 + a * 0.1;
    lege(p, { blickY: -0.6, braue: 0.2 });
  } },
  anpacken: { arme: 'LR', haltung(p, t) {
    const a = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 1.3);
    hand(p, 'L', { x: 0, y: -0.2, z: mische(0.88, 0.45, a), ell: 0.4 });
    hand(p, 'R', { x: 0, y: -0.2, z: mische(0.88, 0.45, a), ell: 0.4 });
    p.beuge -= a * 0.16;
    lege(p, { zorn: 0.4 });
  } },
  danke: { arme: 'LR', haltung(p, t) {
    hand(p, 'L', { x: -0.34, y: -0.34, z: 0.5, ell: 0.4 });
    hand(p, 'R', { x: -0.34, y: -0.28, z: 0.56, ell: 0.4 });
    lege(p, { auge: 0, lid: 1, mundBreit: 1, mundBogen: 0.9 });
    const v = spur(t % 2, [0, 0], [0.4, 1], [0.9, 1], [1.4, 0]);
    p.beuge += v * 0.34;
    p.kopfNick += v * 0.2;
  } },
} as const satisfies Record<string, Geste>;
export type Zeichenname = keyof typeof ZEICHEN;

/** Die Namen aus dem Regelkern (`Zeichen` in schuhkarton-kern), wie bei KERNZUSTAENDE. */
export const KERNZEICHEN = { hierher: 'komm', achtung: 'warte', ziehen: 'anpacken' } as const satisfies Record<string, Zeichenname>;
export type MenschZeichenname = Zeichenname | keyof typeof KERNZEICHEN;
export const alsZeichen = (name: MenschZeichenname): Zeichenname =>
  name in ZEICHEN ? (name as Zeichenname) : KERNZEICHEN[name as keyof typeof KERNZEICHEN];

const GESICHT: readonly Feld[] = ['auge', 'lid', 'blickX', 'blickY', 'braue', 'zorn', 'mundBreit', 'mundBogen', 'mundAuf'];
const HALTUNG: readonly Feld[] = ['kopfNick', 'kopfGier', 'kopfRoll', 'beuge', 'neige', 'brustGier'];
const ARM = { L: armfelder('L'), R: armfelder('R') } as const;
function armfelder(s: 'L' | 'R'): Feld[] {
  return ['x', 'y', 'z', 'ell', 'kopf', 'kx', 'ky', 'kz', 'raum', 'finger', 'daumen', 'auf'].map((k) => `hand${s}${k}` as Feld);
}

/** Legt die Geste mit `kraft` (0 bis 1) über `p`; `arme` sagt, wie weit die Arme frei sind. `ablage` ist Arbeitsspeicher. */
export function gestikuliere(p: Pose, name: Zeichenname, t: number, kraft: number, arme: number, ablage: Pose): void {
  const g: Geste = ZEICHEN[name];
  Object.assign(ablage, p);
  for (const s of ['L', 'R'] as const) if (g.arme.includes(s)) hand(ablage, s, { kopf: 0, raum: 0, finger: 0, daumen: 0, auf: 0 });
  g.haltung(ablage, t);
  for (const f of GESICHT) p[f] = mische(p[f], ablage[f], kraft);
  for (const f of HALTUNG) p[f] = mische(p[f], ablage[f], kraft);
  if (arme <= 0) return;
  for (const s of ['L', 'R'] as const) if (g.arme.includes(s)) for (const f of ARM[s]) p[f] = mische(p[f], ablage[f], kraft * arme);
}

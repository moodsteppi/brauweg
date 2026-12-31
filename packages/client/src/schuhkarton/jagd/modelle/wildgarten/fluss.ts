/**
 * Der Fluss im Wildgarten, nur gerechnet: wo Wasser ist, wohin es zieht und wie tief es dort ist. Kein three.js, denn auch die Höhe der Figuren hängt daran (ebene.ts).
 *
 * Für die Regeln ist der Fluss eine flache Fläche auf Höhe 0. Im Bild hat er ein Bett: Wer hineinwatet, steht darin bis über die Knie. Wo Ufer ist, sagt allein der
 * Abstand zu den Linien aus dem Kern; so liegt das Wasser im Bild genau dort, wo man darin langsam wird.
 */
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DAMM, FLUSS, FLUSSBREITE, FLUSSSTEINE, WILDGARTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

/** So hoch steht das Wasser, wenn alles ruhig ist; so tief liegt der Grund in der Mitte. Über den Spiegel ragt die Wiese (`WIESE`), an deren Kante das Ufer abfällt. */
export const SPIEGEL = -0.17, GRUND = -0.62, WIESE = -0.02;
/** So hoch ragen die Trittsteine, wie die im Bach vor dem Haus. */
export const TRITTHOCH = 0.42;
/** So weit reicht der Fluss über die Grenze hinaus: unter die Hecke, wo er im Dunkeln verschwindet. */
const HINAUS = 2.6;
const HALB = FLUSSBREITE / 2;
export const klemme = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const weich = (a: number, b: number, v: number): number => { const t = klemme((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export type Arm = keyof typeof FLUSS;
interface Stelle { x: number; z: number; /** Wohin das Wasser zieht. */ rx: number; rz: number; /** Weg bis hierher, vom Anfang des Zulaufs an. */ weg: number }
/** Am Rand noch ein Stück geradeaus weiter. */
function verlaengert(arm: Arm): Punkt[] {
  const p: readonly Punkt[] = FLUSS[arm], n = p.length, weiter = (a: Punkt, b: Punkt): Punkt => { const l = Math.hypot(b.x - a.x, b.z - a.z); return { x: b.x + ((b.x - a.x) / l) * HINAUS, z: b.z + ((b.z - a.z) / l) * HINAUS }; };
  return arm === 'zulauf' ? [weiter(p[1]!, p[0]!), ...p] : [...p, weiter(p[n - 2]!, p[n - 1]!)];
}
const LAEUFE = (['zulauf', 'links', 'rechts'] as const).map((arm) => {
  const p = verlaengert(arm);
  let weg = 0;
  return { arm, teile: p.slice(1).map((b, i) => { const a = p[i]!, l = Math.hypot(b.x - a.x, b.z - a.z), ab = weg; weg += l; return { a, b, l, ab }; }) };
});
export const ZULAUFLANG = LAEUFE[0]!.teile.reduce((s, t) => s + t.l, 0);
/** So lang ist der rechte Arm bis zum Damm: Davor staut es sich. */
export const BIS_ZUM_DAMM = (() => { let nah = Infinity, weg = 0; for (const t of LAEUFE[2]!.teile) for (let i = 0; i <= 40; i++) { const u = i / 40, w = Math.abs(t.a.z + (t.b.z - t.a.z) * u - DAMM.z); if (w < nah) { nah = w; weg = t.ab + t.l * u; } } return ZULAUFLANG + weg; })();

export interface Flussort { arm: Arm; /** Abstand zur Mitte. */ mitte: number; /** Dasselbe mit Vorzeichen, links vom Lauf positiv. */ quer: number; stelle: Stelle }
/** Die nächste Stelle in der Mitte des Flusses. */
export function flussort(x: number, z: number): Flussort {
  let best: Flussort | null = null;
  for (const { arm, teile } of LAEUFE) for (const { a, b, l, ab } of teile) {
    const rx = (b.x - a.x) / l, rz = (b.z - a.z) / l, u = klemme((x - a.x) * rx + (z - a.z) * rz, 0, l), dx = x - a.x - rx * u, dz = z - a.z - rz * u, mitte = Math.hypot(dx, dz);
    if (!best || mitte < best.mitte - 1e-6) best = { arm, mitte, quer: rz * dx - rx * dz, stelle: { x: a.x + rx * u, z: a.z + rz * u, rx, rz, weg: (arm === 'zulauf' ? 0 : ZULAUFLANG) + ab + u } };
  }
  return best!;
}
/** Wie weit es bis zum Wasser ist; im Wasser negativ, höchstens die halbe Breite. */
export const uferabstand = (x: number, z: number): number => flussort(x, z).mitte - HALB;
/** Weit weg vom Fluss braucht niemand zu rechnen. */
const nahe = (x: number, z: number): boolean => x > WILDGARTEN.x0 - HINAUS && x < 18 && z > 48 && z < WILDGARTEN.z1 + HINAUS;
/** So tief unter der Wiese liegt der Grund, hier in Metern Abstand vom Ufer gerechnet: erst flach, dann hinab. */
export const senke = (ufer: number): number => (GRUND - WIESE) * -weich(0.12, -0.85, ufer);
/** So viel tiefer als in den Regeln steht man hier. */
export const flusstiefe = ({ x, z }: Punkt): number => (nahe(x, z) ? senke(uferabstand(x, z)) : 0);

/** Alles, woran das Wasser schäumt: die Steine, und wo sich der Fluss an der Insel teilt. */
export const HINDERT: readonly (Punkt & { r: number })[] = [...FLUSSSTEINE.map((s) => ({ ...s, r: 0.62 })), { x: -3.75, z: 67.25, r: 0.35 }];

/** Die Trampelpfade: So findet man hin, ohne auf die Karte zu schauen. Vom Fenster zu den Steinen und auf die Insel, zum Steg und Damm, zum Mäher und zum Kästchen; drüben am linken Rand entlang. */
export const PFADE: readonly (readonly Punkt[])[] = ([
  [[13.4, 65.2], [12.4, 67.2], [10.2, 69]], [[7.7, 73], [6.7, 74.6]],
  [[13.2, 66], [16.6, 66.2], [19.3, 67], [19.6, 70], [19.2, 72.6], [18.8, 76.4], [18.4, 80.4], [18.2, 83.4]], [[19.3, 71.8], [23, 71.8], [27.8, 72.8]], [[26.2, 72.2], [29, 69.8], [31.2, 68]],
  [[-13, 58.2], [-12.6, 60.4], [-10.3, 61.4], [-9.7, 69.4], [-10.4, 74], [-10, 77.2], [-11.4, 80.6], [-12.4, 82.8]], [[-4.8, 57.4], [-1.8, 58], [1.4, 60.6], [2.2, 63.4], [1.4, 65]], [[-5.3, 77.2], [-2.6, 77], [-0.4, 74.6], [0, 70]],
] as const).map((l) => l.map(([x, z]) => ({ x, z })));
export function pfadabstand(x: number, z: number): number {
  let nah = Infinity;
  for (const l of PFADE) for (let i = 1; i < l.length; i++) {
    const a = l[i - 1]!, b = l[i]!, dx = b.x - a.x, dz = b.z - a.z, u = klemme(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
    nah = Math.min(nah, Math.hypot(x - a.x - dx * u, z - a.z - dz * u));
  }
  return nah;
}

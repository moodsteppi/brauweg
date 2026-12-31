import type { KnackZug, Latte, LattenAufgabe, Stelle } from '../typen.js';
import { KNACK, KNACKFELD } from '../werte.js';
import type { Knackspiel } from './index.js';

const { latten: Z } = KNACK;
const { b: B, h: H } = KNACKFELD;
const grad = (w: number): number => (w * Math.PI) / 180;
/** Entweder liegen zwei Bretter deutlich übereinander oder gar nicht: Sonst wäre nicht zu erkennen, wer oben ist. Das prüft der Test. */
const STAPEL: readonly (readonly Latte[])[] = [
  // Zwei quer, zwei hoch
  [{ x: B / 2, y: 38, winkel: grad(-3), lang: 300 }, { x: B / 2, y: 102, winkel: grad(3), lang: 300 }, { x: 112, y: H / 2, winkel: grad(84), lang: 132 }, { x: 246, y: H / 2, winkel: grad(97), lang: 132 }],
  // Drei hoch, eines quer
  [{ x: 84, y: H / 2, winkel: grad(80), lang: 132 }, { x: 180, y: H / 2, winkel: grad(93), lang: 132 }, { x: 276, y: H / 2, winkel: grad(101), lang: 132 }, { x: B / 2, y: H / 2, winkel: grad(-4), lang: 320 }],
  // Ein Stern
  [{ x: B / 2, y: H / 2, winkel: grad(0), lang: 310 }, { x: B / 2, y: H / 2, winkel: grad(24), lang: 250 }, { x: B / 2, y: H / 2, winkel: grad(-24), lang: 250 }, { x: B / 2, y: H / 2, winkel: grad(90), lang: 134 }],
  // Ein Zickzack: jedes liegt auf seinem Nachbarn
  [{ x: 76, y: H / 2, winkel: grad(38), lang: 170 }, { x: 146, y: H / 2, winkel: grad(-38), lang: 170 }, { x: 216, y: H / 2, winkel: grad(38), lang: 170 }, { x: 286, y: H / 2, winkel: grad(-38), lang: 170 }],
];

const ecken = ({ x, y, winkel, lang }: Latte): Stelle[] => {
  const c = Math.cos(winkel), s = Math.sin(winkel), l = lang / 2, b = Z.breite / 2;
  return [[-l, -b], [l, -b], [l, b], [-l, b]].map(([u, v]) => [x + u! * c - v! * s, y + u! * s + v! * c]);
};
/** Wie weit sich zwei Bretter überdecken, entlang der Achse, auf der es am wenigsten ist; 0 oder kleiner heißt gar nicht. */
export function ueberdeckt(a: Latte, b: Latte): number {
  const ea = ecken(a), eb = ecken(b);
  let wenig = Infinity;
  for (const w of [a.winkel, a.winkel + Math.PI / 2, b.winkel, b.winkel + Math.PI / 2]) {
    const auf = (e: Stelle[]): number[] => e.map(([x, y]) => x * Math.cos(w) + y * Math.sin(w)), pa = auf(ea), pb = auf(eb);
    wenig = Math.min(wenig, Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)));
  }
  return wenig;
}
/** Liegt noch etwas darauf? */
export const bedeckt = (a: LattenAufgabe, nr: number): boolean => a.bretter.some((l, i) => i > nr && !a.weg[i] && ueberdeckt(l, a.bretter[nr]!) > 0);
/** Das oberste Brett an dieser Stelle der Karte, mit etwas Rand für den Finger. */
export function latteBei(a: LattenAufgabe, [x, y]: Stelle): number | null {
  for (const rand of [0, Z.rand]) for (let i = a.bretter.length - 1; i >= 0; i--) {
    const l = a.bretter[i]!, dx = x - l.x, dy = y - l.y, c = Math.cos(l.winkel), s = Math.sin(l.winkel);
    if (!a.weg[i] && Math.abs(dx * c + dy * s) <= l.lang / 2 + rand && Math.abs(dy * c - dx * s) <= Z.breite / 2 + rand) return i;
  }
  return null;
}

const ALLE_FOLGEN: readonly number[][] = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((b) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].map((d) => [a, b, c, d])))).filter((f) => new Set(f).size === 4);
/** Alles, was gelegt werden darf: am Anfang höchstens zwei Bretter frei, sonst ist es nur Antippen. */
export const STAPELUNGEN: readonly (readonly Latte[])[] = STAPEL.flatMap((s) => ALLE_FOLGEN.map((f) => f.map((i) => s[i]!)))
  .filter((bretter) => { const a: LattenAufgabe = { art: 'latten', bretter: [...bretter], weg: bretter.map(() => false) }; return bretter.filter((_, i) => !bedeckt(a, i)).length <= 2; });

export const latten: Knackspiel<LattenAufgabe, Extract<KnackZug, { spiel: 'latten' }>> = {
  neu(zufall) {
    const bretter = STAPELUNGEN[Math.floor(zufall() * STAPELUNGEN.length)]!, spiegel = zufall() < 0.5;
    return { art: 'latten', bretter: bretter.map((l) => (spiegel ? { ...l, x: B - l.x, winkel: Math.PI - l.winkel } : { ...l })), weg: bretter.map(() => false) };
  },
  zug(a, { nr }) {
    if (a.weg[nr] !== false) return 'nichts';
    if (bedeckt(a, nr)) return 'falsch';
    a.weg[nr] = true;
    return 'gut';
  },
  anteil: (a) => a.weg.filter(Boolean).length / a.weg.length,
};

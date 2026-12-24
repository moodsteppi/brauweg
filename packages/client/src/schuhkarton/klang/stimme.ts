/**
 * Die Stimme des Aliens: wortlose, tiefe, freundliche Laute, je Stimmung einer.
 *
 * Nachgebaut wie eine echte Stimme: ein tiefer Sägezahn (die Stimmlippen) läuft durch zwei Bandpässe
 * (der Mundraum), dazu ein Sinus als Brustton. Vokale sind Paare von Mundfrequenzen; weil das Alien
 * riesig ist, liegen sie tiefer als beim Menschen. Ein ganzer Laut braucht höchstens vier Quellen,
 * auch wenn er aus mehreren Silben besteht: Die Silben stecken in den Bahnen.
 */
import { beben, streue, type Bahn, type Rezept, type Zufall } from './schicht';

/** Welche davon das Alien wann hat, steht in jagd/klang/zuordnung.ts. */
export const STIMMUNGEN = [
  'froh', 'neugierig', 'beleidigt', 'erschrocken',
] as const;
export type Stimmung = (typeof STIMMUNGEN)[number];

/** Mundstellungen [F1, F2] in Hz, für einen großen Kopf um ein Achtel abgesenkt. */
const MUND = { m: [230, 780], u: [280, 640], o: [390, 760], a: [620, 1020], e: [400, 1450] } as const;
type Laut = keyof typeof MUND;

/** Eine Silbe: Beginn, Länge, Tonhöhe von/bis in Hz, Mund von/bis, Stärke. */
type Silbe = readonly [ab: number, dauer: number, von: number, bis: number, mundVon: Laut, mundBis: Laut, laut: number];

const SILBEN: Record<Stimmung, readonly Silbe[]> = {
  froh: [[0, 0.24, 104, 118, 'u', 'o', 0.8], [0.27, 0.24, 116, 132, 'u', 'o', 0.9], [0.56, 0.6, 132, 156, 'o', 'a', 1]],
  neugierig: [[0, 0.34, 90, 84, 'm', 'm', 0.8], [0.42, 0.5, 92, 146, 'm', 'e', 1]],
  beleidigt: [[0, 0.16, 118, 96, 'm', 'a', 1], [0.2, 0.42, 92, 68, 'a', 'u', 0.9]],
  erschrocken: [[0, 0.16, 100, 176, 'u', 'o', 1], [0.16, 0.42, 182, 128, 'a', 'o', 1]],
};

/** Hauchlaute, die nach Atem klingen: [Beginn, Länge, Stärke]. */
const HAUCH: Partial<Record<Stimmung, readonly [number, number, number]>> = {
  beleidigt: [0.45, 0.4, 0.5],
};

export function stimmeRezept(stimmung: Stimmung, r: Zufall): Rezept {
  // Kein Laut gleicht dem vorigen, aber der Kopf bleibt derselbe: nur die Tonhöhe streut, nicht der Mund.
  const lage = streue(r, 1, 0.05);

  const silben = SILBEN[stimmung];
  const letzte = silben[silben.length - 1]!;
  const dauer = letzte[0] + letzte[1];
  const hoehe: [number, number][] = [];
  const f1: [number, number][] = [];
  const f2: [number, number][] = [];
  const huelle: [number, number][] = [[0, 0]];
  silben.forEach(([ab, d, von, bis, mv, mb, laut], i) => {
    hoehe.push([ab, von * lage], [ab + d * 0.9, bis * lage]);
    f1.push([ab, MUND[mv][0]], [ab + d * 0.8, MUND[mb][0]]);
    f2.push([ab, MUND[mv][1]], [ab + d * 0.8, MUND[mb][1]]);
    const an = Math.min(0.09, d * 0.3);
    huelle.push([ab + an, laut], [ab + d * 0.65, laut * 0.8]);
    // Zwischen zwei Silben schließt der Mund kurz, am Ende verklingt er ganz.
    huelle.push(i === silben.length - 1 ? [dauer, 0] : [ab + d, 0.12]);
  });
  const ton: Bahn = beben(hoehe, 4.8, 0.012);
  const rezept = [
    { quelle: 'sawtooth' as const, ab: 0, dauer, laut: 1, hoehe: ton, huelle, filter: { art: 'bandpass' as const, q: 3.2, bahn: f1 } },
    { quelle: 'sawtooth' as const, ab: 0, dauer, laut: 1, hoehe: ton, huelle, filter: { art: 'bandpass' as const, q: 4, bahn: f2 } },
    { quelle: 'sine' as const, ab: 0, dauer, laut: 0.2, hoehe: ton, huelle },
  ];
  const h = HAUCH[stimmung];
  if (!h) return rezept;
  return [...rezept, { quelle: 'rauschen', ab: h[0], dauer: h[1], laut: h[2], huelle: [[0, 0], [h[1] * 0.3, 1], [h[1], 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 700], [h[1], 420]] } }];
}

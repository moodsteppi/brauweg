/**
 * Die Stimme des Aliens: wortlose, tiefe, freundliche Laute, je Stimmung einer.
 *
 * Nachgebaut wie eine echte Stimme: ein tiefer Sägezahn (die Stimmlippen) läuft durch zwei Bandpässe
 * (der Mundraum), dazu ein Sinus als Brustton. Vokale sind Paare von Mundfrequenzen; weil das Alien
 * riesig ist, liegen sie tiefer als beim Menschen. Ein ganzer Laut braucht höchstens vier Quellen,
 * auch wenn er aus mehreren Silben besteht: Die Silben stecken in den Bahnen.
 */
import { beben, streue, type Bahn, type Rezept, type Zufall } from './schicht';

/** Die Stimmungen aus Regelkern und Kopfmodell. Beide nennen Schlaf und Suchen verschieden, beides gilt. */
export const STIMMUNGEN = [
  'ruhig', 'froh', 'verliebt', 'neugierig', 'misstrauisch', 'beleidigt', 'traurig', 'muede', 'schlaeft', 'erschrocken', 'stolz',
] as const;
export type Stimmung = (typeof STIMMUNGEN)[number];

const ANDERS_GENANNT: Record<string, Stimmung> = { suchend: 'misstrauisch', schlafend: 'schlaeft', 'müde': 'muede' };

export function stimmungAus(name: string): Stimmung | null {
  if ((STIMMUNGEN as readonly string[]).includes(name)) return name as Stimmung;
  return ANDERS_GENANNT[name] ?? null;
}

/** Mundstellungen [F1, F2] in Hz, für einen großen Kopf um ein Achtel abgesenkt. */
const MUND = { m: [230, 780], u: [280, 640], o: [390, 760], a: [620, 1020], e: [400, 1450] } as const;
type Laut = keyof typeof MUND;

/** Eine Silbe: Beginn, Länge, Tonhöhe von/bis in Hz, Mund von/bis, Stärke. */
type Silbe = readonly [ab: number, dauer: number, von: number, bis: number, mundVon: Laut, mundBis: Laut, laut: number];

const SILBEN: Record<Exclude<Stimmung, 'schlaeft'>, readonly Silbe[]> = {
  ruhig: [[0, 1, 92, 82, 'm', 'o', 1]],
  froh: [[0, 0.24, 104, 118, 'u', 'o', 0.8], [0.27, 0.24, 116, 132, 'u', 'o', 0.9], [0.56, 0.6, 132, 156, 'o', 'a', 1]],
  verliebt: [[0, 0.75, 98, 148, 'o', 'a', 0.9], [0.75, 0.8, 148, 96, 'a', 'u', 1]],
  neugierig: [[0, 0.34, 90, 84, 'm', 'm', 0.8], [0.42, 0.5, 92, 146, 'm', 'e', 1]],
  misstrauisch: [[0, 0.65, 76, 70, 'm', 'e', 0.9], [0.7, 0.55, 72, 84, 'e', 'm', 1]],
  beleidigt: [[0, 0.16, 118, 96, 'm', 'a', 1], [0.2, 0.42, 92, 68, 'a', 'u', 0.9]],
  traurig: [[0, 0.65, 112, 84, 'u', 'o', 1], [0.75, 0.75, 92, 66, 'o', 'u', 0.8]],
  muede: [[0, 0.8, 84, 128, 'm', 'a', 0.9], [0.8, 1, 128, 62, 'a', 'u', 1]],
  erschrocken: [[0, 0.16, 100, 176, 'u', 'o', 1], [0.16, 0.42, 182, 128, 'a', 'o', 1]],
  stolz: [[0, 0.22, 92, 96, 'm', 'm', 0.8], [0.28, 0.22, 104, 108, 'm', 'm', 0.85], [0.56, 0.75, 123, 117, 'm', 'o', 1]],
};

/** Hauchlaute, die nach Atem klingen: [Beginn, Länge, Stärke]. */
const HAUCH: Partial<Record<Stimmung, readonly [number, number, number]>> = {
  beleidigt: [0.45, 0.4, 0.5], muede: [0.9, 0.9, 0.3], traurig: [1.35, 0.5, 0.35], verliebt: [1.2, 0.6, 0.25],
};

export function stimmeRezept(stimmung: Stimmung, r: Zufall): Rezept {
  // Kein Laut gleicht dem vorigen, aber der Kopf bleibt derselbe: nur die Tonhöhe streut, nicht der Mund.
  const lage = streue(r, 1, 0.05);
  if (stimmung === 'schlaeft') return schnarchen(lage);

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
    { quelle: 'sawtooth' as const, ab: 0, dauer, laut: 0.6, hoehe: ton, huelle, filter: { art: 'bandpass' as const, q: 4, bahn: f2 } },
    { quelle: 'sine' as const, ab: 0, dauer, laut: 0.35, hoehe: ton, huelle },
  ];
  const h = HAUCH[stimmung];
  if (!h) return rezept;
  return [...rezept, { quelle: 'rauschen', ab: h[0], dauer: h[1], laut: h[2], huelle: [[0, 0], [h[1] * 0.3, 1], [h[1], 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 700], [h[1], 420]] } }];
}

/** Ein Atemzug im Schlaf: leises Schnarchen ein, Seufzen aus. */
function schnarchen(lage: number): Rezept {
  const flattern: [number, number][] = [[0, 0]];
  for (let i = 0; i < 16; i += 1) flattern.push([0.05 + i * 0.065, Math.sin(((i + 1) / 17) * Math.PI)], [0.085 + i * 0.065, 0.15]);
  flattern.push([1.15, 0]);
  return [
    { quelle: 'sawtooth', ab: 0, dauer: 1.15, laut: 0.8, hoehe: [[0, 58 * lage], [1.15, 70 * lage]], huelle: flattern, filter: { art: 'bandpass', q: 2, bahn: [[0, 260], [1.15, 420]] } },
    { quelle: 'rauschen', ab: 0, dauer: 1.15, laut: 0.35, huelle: flattern, filter: { art: 'bandpass', q: 1, bahn: [[0, 420], [1.15, 640]] } },
    { quelle: 'rauschen', ab: 1.35, dauer: 1.2, laut: 0.4, huelle: [[0, 0], [0.3, 1], [1.2, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 620], [1.2, 300]] } },
    { quelle: 'triangle', ab: 1.35, dauer: 1, laut: 0.35, hoehe: [[0, 96 * lage], [1, 66 * lage]], huelle: bogenWeich },
  ];
}
const bogenWeich: Bahn = [[0, 0], [0.25, 1], [1, 0]];

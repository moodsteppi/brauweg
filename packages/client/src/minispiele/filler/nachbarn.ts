/** Die vier Seiten eines Feldes, in der Reihenfolge oben, rechts, unten, links. */
export const SEITEN = ['oben', 'rechts', 'unten', 'links'] as const;
export type Seite = (typeof SEITEN)[number];

export function nachbarAn(
  platz: number,
  seite: Seite,
  spalten: number,
  zeilen: number,
): number | null {
  const x = platz % spalten;
  const y = Math.floor(platz / spalten);
  if (seite === 'oben') return y > 0 ? platz - spalten : null;
  if (seite === 'unten') return y < zeilen - 1 ? platz + spalten : null;
  if (seite === 'links') return x > 0 ? platz - 1 : null;
  return x < spalten - 1 ? platz + 1 : null;
}

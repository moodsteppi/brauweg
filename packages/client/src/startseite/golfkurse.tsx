/**
 * Die drei Golfkurse der Probe mit Beispiel-Sternen (Golf in der Gruppe und
 * die Golf-Reise). Später kommen Sterne und Bestwerte aus dem Konto.
 */

export interface Kurs {
  readonly id: string;
  readonly name: string;
  readonly sterne: number;
  readonly bestwert: number | null;
  /** Sternziele in Schlägen für ★, ★★, ★★★. */
  readonly ziele: readonly [number, number, number];
  /** Sterne, die man allein zum Freischalten braucht (0 = frei). */
  readonly ab: number;
}

export const KURSE: readonly Kurs[] = [
  {
    id: 'burghof',
    name: 'Burghof',
    sterne: 2,
    bestwert: 15,
    ziele: [20, 16, 13],
    ab: 0,
  },
  {
    id: 'piratenbucht',
    name: 'Piratenbucht',
    sterne: 1,
    bestwert: 22,
    ziele: [24, 19, 16],
    ab: 0,
  },
  {
    id: 'eisberg',
    name: 'Eisberg',
    sterne: 0,
    bestwert: null,
    ziele: [27, 22, 18],
    ab: 5,
  },
];

export function inselVon(id: string): string {
  return `/start/gruppe/insel-${id}.webp`;
}

export function Sterne({ n }: { n: number }): React.JSX.Element {
  return (
    <span className="gg-sterne" aria-label={`${n} von 3 Sternen`}>
      {[0, 1, 2].map((i) => (
        <i key={i} data-an={i < n || undefined}>
          ★
        </i>
      ))}
    </span>
  );
}

/**
 * Fragen an alle Aliens auf einmal. Ab sechs Plätzen jagen zwei, und wer als Mensch wissen will, ob die Luft rein ist, darf nicht nur das erste
 * ansehen (`sicht.alien` ist für Menschen immer das erste, für ein Alien es selbst).
 */
import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { AlienSicht, PflichtSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

type Aliens = Pick<Sicht, 'alien' | 'weitere'>;

/** Wer ihn in der Hand hat. */
export const traegerVon = (s: Aliens, mensch: number | null): AlienSicht | undefined => (mensch === null ? undefined : aliensIn(s).find((a) => a.traegt?.id === mensch));

/** Wie weit das Reparieren für einen selbst ist. Für ein Alien zählt nur es selbst; für einen Menschen ist erst dann Ruhe, wenn alle weg sind. */
export function pflichtFuer(s: Aliens & { ich: Pick<Sicht['ich'], 'rolle'> }): PflichtSicht | null {
  if (s.ich.rolle === 'alien') return s.alien.pflicht;
  const alle = aliensIn(s).map((a) => a.pflicht);
  return alle.includes(null) ? null : alle.find((p) => p!.stufe === 'kommt') ?? alle.find((p) => p!.stufe === 'geht') ?? alle[0]!;
}

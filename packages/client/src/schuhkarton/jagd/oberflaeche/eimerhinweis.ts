/** Was zum großen Farbeimer in der Garage zu sagen ist: im Rohr, wohin es geht, oben, was man damit anstellen kann, und wenn es schiefging, warum man bunt ist. */
import { FARBWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { eimerPause } from '@brauweg/schuhkarton-kern/jagd/eimer';
import { aufEimerbrett, EIMERKNALL } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import type { MenschSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Hinweis } from './hinweis';

/** So nah (m) muss die Hand unter dem Eimer sein, damit es sich lohnt, ihn jetzt zu kippen. */
const TRIFFT = 2;
const satz = (text: string, ton: Hinweis['ton'] = 'ruhig'): Hinweis => ({ text: `eimer.${text}`, ton });
export function eimersatz(sicht: Sicht, ich: MenschSicht, handNah: (weit: number, ort: { x: number; z: number }) => boolean): Hinweis | null {
  if (ich.gang === FARBWEG.nr) return satz('rohr');
  if (ich.gang !== null || !aufEimerbrett(ich)) return null;
  if (sicht.eimer.lage !== 'steht') return eimerPause(sicht.eimer, sicht.zeit) === null ? null : satz('neuer');
  return handNah(TRIFFT, EIMERKNALL) ? satz('jetzt', 'gross') : satz('kippen');
}
/** Für das Alien, solange ihm die Farbe vor den Augen klebt. */
export const eimersatzAlien = ({ alien }: Sicht): Hinweis | null => (alien.eigen?.bekleckst ? satz('getroffen', 'warnung') : null);

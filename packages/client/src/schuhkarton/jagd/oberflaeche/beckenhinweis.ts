/** Was im großen Aquarium dasteht: beim ersten Mal, dass man nicht ertrinkt und wie man hinaufkommt, dann der Fisch zum Festhalten, die Qualle und der Filter. */
import { BECKEN, WASSERHAUT } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { bisFilter, imWasser, vorFisch } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import type { MenschSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Hinweis } from './hinweis';

/** Seit wann man gerade taucht, zum wievielten Mal, seit wann man am Fisch hängt, zum wievielten Mal, und so oft stand man schon vor einer Wasserhaut. */
export interface Beckenseit { taucht: number | null; tauchgaenge: number; reitet: number | null; ritte: number; vorHaut: number | null }
export const BECKENKURZ = { blase: 4, hoch: 10, reiten: 6, haut: 5, hand: 5 } as const;
/** Danach weiß man es; und so nah (m) vor der Wasserhaut oder dem Filter kommt der Satz dazu. */
const ERKLAERT = 2, VOR_DER_HAUT = 1.8, VORM_FILTER = 5;

const meine = ({ ich, menschen }: Sicht): MenschSicht | undefined => (ich.mensch === null ? undefined : menschen.find((m) => m.id === ich.mensch));
const vorHaut = ({ x, y, z }: MenschSicht): boolean => z < BECKEN.z0 && z > BECKEN.z0 - VOR_DER_HAUT && Object.values(WASSERHAUT).some((h) => x > h.x0 - 1 && x < h.x1 + 1 && Math.abs(y - h.y0) < 1);
export function beckenseit(alt: Beckenseit | null, sicht: Sicht): Beckenseit {
  const f = meine(sicht), drin = Boolean(f?.taucht), fisch = (f?.taucht?.fisch ?? null) !== null, { zeit } = sicht;
  return {
    taucht: drin ? alt?.taucht ?? zeit : null, tauchgaenge: (alt?.tauchgaenge ?? 0) + (drin && (alt?.taucht ?? null) === null ? 1 : 0),
    reitet: fisch ? alt?.reitet ?? zeit : null, ritte: (alt?.ritte ?? 0) + (fisch && (alt?.reitet ?? null) === null ? 1 : 0),
    vorHaut: alt?.vorHaut ?? (f && !drin && f.gang === null && vorHaut(f) ? zeit : null),
  };
}
const satz = (text: string, ton: Hinweis['ton'] = 'ruhig'): Hinweis => ({ text: `becken.${text}`, ton });
/** Der Satz, der gerade gilt, oder nichts. `offen`: Ist der Filter schon auf? */
export function beckensatz(sicht: Sicht, ich: MenschSicht, s: Beckenseit, offen: boolean): Hinweis | null {
  const { zeit } = sicht, frisch = (um: number | null, dauer: number): boolean => um !== null && zeit - um < dauer;
  if (!ich.taucht) return frisch(s.vorHaut, BECKENKURZ.haut) && vorHaut(ich) ? satz('haut') : null;
  if (ich.taucht.zuckt) return satz('qualle', 'warnung');
  if (ich.taucht.fisch !== null) return s.ritte <= ERKLAERT && frisch(s.reitet, BECKENKURZ.reiten) ? satz('reiten') : null;
  if (offen && bisFilter(ich) < VORM_FILTER) return satz('luecke', 'gross');
  if (s.tauchgaenge === 1 && frisch(s.taucht, BECKENKURZ.blase)) return satz('blase', 'wichtig');
  const figur = sicht.ich.figur;
  if (s.ritte < ERKLAERT && figur && vorFisch(figur, sicht.fische, zeit) !== null) return satz('fisch', 'wichtig');
  return s.tauchgaenge <= ERKLAERT && frisch(s.taucht, BECKENKURZ.hoch) ? satz('hoch') : null;
}
/** Fürs Alien, solange seine Hand im Wasser ist und gerade erst hineinkam. */
export const handImWasser = ({ alien: { hand } }: Sicht): boolean => imWasser({ x: hand.x, y: 1, z: hand.z });
export const beckensatzAlien = (sicht: Sicht, seit: number | null): Hinweis | null => (handImWasser(sicht) && seit !== null && sicht.zeit - seit < BECKENKURZ.hand ? satz('hand') : null);

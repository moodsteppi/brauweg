/** Was in Tropfstadt dasteht: beim ersten Mal, wo man ist, dann die Ungeduld der Käfer und der eine Handel. Die Regeln dazu stehen in stadtleben.ts im Kern. */
import { imStadt } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { stadtAus, TUSCHELN } from '@brauweg/schuhkarton-kern/jagd/stadtleben';
import type { MenschSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Seit wann man zum ersten Mal dort ist, seit wann getuschelt und geläutet wird, seit wann man den Fund hat und seit wann er getauscht ist. */
export interface Stadtseit { da: number | null; tuschelt: number | null; laeutet: number | null; hat: number | null; getauscht: number | null }
export const STADTKURZ = { da: 6, tuschelt: 5, laeutet: 4, hat: 6, getauscht: 6 } as const;

export function stadtseit(alt: Stadtseit | null, sicht: Sicht): Stadtseit {
  const { zeit, ich } = sicht, f = ich.mensch === null ? undefined : sicht.menschen.find((m) => m.id === ich.mensch), lage = stadtAus(sicht), drin = f !== undefined && imStadt(f.y), unruhe = drin ? lage?.unruhe[f.id] ?? 0 : 0;
  const seit = (gilt: boolean, vorher: number | null | undefined): number | null => (gilt ? vorher ?? zeit : null), hat = f !== undefined && lage?.fund?.mensch === f.id;
  return { da: alt?.da ?? (drin ? zeit : null), tuschelt: seit(unruhe >= TUSCHELN, alt?.tuschelt), laeutet: seit(unruhe >= 1, alt?.laeutet), hat: seit(hat, alt?.hat), getauscht: seit(hat && lage!.fund!.fertig, alt?.getauscht) };
}
/** Der Satz, der gerade gilt, oder nichts. */
export function stadtsatz(sicht: Sicht, ich: MenschSicht, s: Stadtseit): { text: string; ton: 'ruhig' | 'wichtig' | 'warnung' } | null {
  if (!imStadt(ich.y)) return null;
  const frisch = (um: number | null, dauer: number): boolean => um !== null && sicht.zeit - um < dauer, fund = stadtAus(sicht)?.fund;
  if (frisch(s.laeutet, STADTKURZ.laeutet)) return { text: 'stadtGlocke', ton: 'warnung' };
  if (frisch(s.getauscht, STADTKURZ.getauscht)) return { text: 'stadtTausch', ton: 'wichtig' };
  if (frisch(s.tuschelt, STADTKURZ.tuschelt)) return { text: 'stadtTuschelt', ton: 'warnung' };
  if (fund && frisch(s.hat, STADTKURZ.hat)) return { text: `stadtFund.${fund.art}`, ton: 'wichtig' };
  return frisch(s.da, STADTKURZ.da) ? { text: 'stadt', ton: 'ruhig' } : null;
}

/** Texte, deren Schlüssel sich erst aus den Daten ergeben. Dass es jeden davon gibt, prüft rahmen.test.tsx. */
import type { Ergebnis, GeschenkArt, MenschId } from '@brauweg/schuhkarton-kern/typen';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import type { Kopf } from '../spiel/kopf';
import type { Vorfall } from './verlauf';

export const dingName = (d: GeschenkArt): string => t(`schuhkarton.ding.${d}`);

export function vorfallName(v: Vorfall, name: (m: MenschId) => string): string {
  if (v.art === 'geschenk') return tf('schuhkarton.vorfall.geschenk', { ding: dingName(v.ding) });
  if ('mensch' in v) return tf(`schuhkarton.vorfall.${v.art}`, { name: name(v.mensch) });
  return t(`schuhkarton.vorfall.${v.art}`);
}

/** Warum die Runde so ausging, in einem Satz. Ohne Wertung steht hier auch nichts Erfundenes. */
export function warum(e: Ergebnis | null, k: Pick<Kopf, 'herzen' | 'brauchtHerzen' | 'entkommen'>): string {
  switch (e?.grund) {
    case 'entkommen': return tn('schuhkarton.ende.entkommen', k.entkommen);
    case 'zuWenigHerzen': return tf('schuhkarton.ende.zuWenigHerzen', { n: k.herzen, von: k.brauchtHerzen });
    case 'alleVersorgt': return tf('schuhkarton.ende.alleVersorgt', { n: k.herzen });
    case 'abgebrochen': return t('schuhkarton.ende.abgebrochen');
    case undefined: return t('schuhkarton.ende.ohneWertung');
  }
}

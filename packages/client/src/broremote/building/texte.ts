import type { BauForm, BauModus, BauZauber } from '@brauweg/building-kern';
import { t } from '../../i18n';

/*
 * Der Spielkern nennt Items, Spielarten und Bauteile nur auf Deutsch. Hier stehen sie in der Sprache des Geräts;
 * dass der deutsche Wortlaut derselbe ist, hält `../sprache.test.tsx` fest.
 */
export function itemText(art: BauZauber, teil: 'name' | 'kurz' | 'text'): string {
  return t(`broremote.item.${art}.${teil}`);
}

export function modusText(modus: BauModus, teil: 'name' | 'regel'): string {
  return t(`broremote.modus.${modus}.${teil}`);
}

export function formName(form: BauForm): string {
  return t(`broremote.form.${form}`);
}

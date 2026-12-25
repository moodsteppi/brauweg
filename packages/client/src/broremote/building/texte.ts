import type { BauForm, BauModus, BauZauber } from '@brauweg/building-kern';
import { hatText, t } from '../../i18n';
import { zahl } from '../../i18n/format';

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

/** Die Abzeichen kommen mit ihrem deutschen Namen aus dem Spielkern, den auch der Server so ausgibt. */
export function abzeichenText(name: string): string {
  const key = `broremote.bau.abzeichen.${name.toLowerCase().replace('ö', 'oe')}`;
  return hatText(key) ? t(key) : name;
}

/** Turmhöhe und Haltezeit immer mit einer Nachkommastelle, damit die Anzeige beim Bauen nicht springt. */
export function hoeheText(n: number): string {
  return zahl(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

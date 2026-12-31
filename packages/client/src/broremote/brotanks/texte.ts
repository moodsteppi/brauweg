import type { PanzerDesign, TanksItem } from '@brauweg/broremote-kern';
import { t } from '../../i18n';
import { WAFFEN } from './regeln';
import { WELTEN } from './welten';

/*
 * Der Spielkern nennt Waffen und Schlachtfelder nur auf Deutsch. Hier stehen sie in der Sprache des Geräts;
 * dass der deutsche Wortlaut derselbe ist, hält `sprache.test.tsx` fest.
 */
export function waffenText(waffe: number, teil: 'name' | 'kurz'): string {
  return t(`brotanks.waffe.${WAFFEN[waffe] ? waffe : 0}.${teil}`);
}

/** `karte` ist die Stelle in `KARTEN` und `WELTEN`. */
export function weltText(karte: number, teil: 'name' | 'text'): string {
  return t(`brotanks.welt.${(WELTEN[karte] ?? WELTEN[0]).id}.${teil}`);
}

export function taktikText(item: TanksItem, teil: 'name' | 'text'): string {
  return t(`brotanks.item.${item}.${teil}`);
}

export function panzerText(design: PanzerDesign, teil: 'name' | 'bedingung'): string {
  return t(`brotanks.panzer.${design}.${teil}`);
}

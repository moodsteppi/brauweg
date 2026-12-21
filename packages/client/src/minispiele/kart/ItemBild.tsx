/**
 * Die Item-Bilder für Fach und Knopf.
 *
 * Seit dem 07.12.2026 gemalte 3D-Bilder (`public/kart/items/<motiv>.webp`,
 * 256 × 256 mit Alphakanal) statt der SVG-Zeichnungen: Robin fand, die sähen
 * aus „wie WhatsApp-Emotes". Die Vorlagen liegen in der Werkstatt
 * (`entwuerfe/kartrennen/roh/item-*.png`), freigestellt mit einer
 * Flutfüllung vom Rand; dieselben Bilder sind die Vorlage für die 3D-Modelle
 * auf der Strecke — Fach und Strecke zeigen also dasselbe Ding.
 */

import type { Item } from './items';

/** Welches Bild zu welchem Item gehört; die Dreierpacks zeigen dasselbe Bild, die Zahl steht daneben. */
type Motiv = 'fisch' | 'schneeball' | 'oel' | 'eisring' | 'qualle' | 'wolke' | 'sturm' | 'rutscher' | 'moewe' | 'gestoeber' | 'feder';

const MOTIV: Record<Item, Motiv> = {
  fisch: 'fisch',
  fisch3: 'fisch',
  schneeball: 'schneeball',
  schneeball3: 'schneeball',
  oel: 'oel',
  eisring: 'eisring',
  qualle: 'qualle',
  wolke: 'wolke',
  sturm: 'sturm',
  rutscher: 'rutscher',
  moewe: 'moewe',
  gestoeber: 'gestoeber',
  feder: 'feder',
};

const bildVon = (m: Motiv): string => `/kart/items/${m}.webp`;

// Vorladen: Das Roulette wechselt 14-mal je Sekunde das Bild — ungeladen bliebe das Fach dabei leer.
if (typeof window !== 'undefined') {
  for (const m of new Set(Object.values(MOTIV))) {
    const vorab = new Image();
    vorab.src = bildVon(m);
  }
}

export function ItemBild({ item, gross }: { item: Item; gross: number }): React.JSX.Element {
  return (
    <img
      src={bildVon(MOTIV[item])}
      width={gross}
      height={gross}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ display: 'block', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.35))', pointerEvents: 'none' }}
    />
  );
}

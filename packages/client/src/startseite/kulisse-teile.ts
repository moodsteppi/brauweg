import type { Kulisse } from './kulisse';
import golf from './kulisse-golf.json';
import schuhkarton from './kulisse-schuhkarton.json';

/** Maße in Hundertsteln der Bühnenbreite: `x` ab der Mitte, `y` ab der Unterkante der Bühne (darüber negativ). Gerechnet von werkzeug/kulisse/teile.py. */
export interface Mass { x: number; y: number; b: number; h: number; bilder?: number }

/**
 * Was sich in der Kulisse bewegt, von hinten nach vorn. Im Bühnenbild fehlen
 * diese Teile; jedes liegt als eigenes kleines Bild genau in seiner Lücke.
 * `vorn` und `lochrand` stehen still: Baum, Laterne und Rasen noch einmal,
 * damit Flügel und Ball dahinter verschwinden.
 */
const REIHE = {
  golf: ['fluegel', 'pinguin-l', 'pinguin-r', 'vorn', 'fahne', 'schlaeger', 'ballschatten', 'ball', 'lochrand'],
  schuhkarton: ['fuehler-l', 'fuehler-r', 'kopf', 'augen', 'finger-00', 'finger-01', 'finger-02'],
} as const satisfies Record<Kulisse, readonly string[]>;

const MASSE: Readonly<Record<Kulisse, Readonly<Record<string, Partial<Mass>>>>> = { golf, schuhkarton };

export const LOCH = golf.loch;
/** Höhe des hinteren Kartonrands: Darunter ist vom Alien nichts zu sehen. */
export const KARTONRAND = schuhkarton.rand.y;

export interface Teil { name: string; bild: string; mass: Mass }

export function kulissenTeile(kulisse: Kulisse): readonly Teil[] {
  return REIHE[kulisse].map((name) => ({ name, bild: `/start/gruppe/kulisse/${kulisse}/${name}.webp`, mass: MASSE[kulisse][name] as Mass }));
}

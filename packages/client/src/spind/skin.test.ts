import { expect, it } from 'vitest';

import { FIGUREN } from '../startseite/lobby';
import { eigeneFigur, figurVonSkin, kachelBild, skinKennung } from './skin';

/*
 * Die Zuordnung Skin-Kennung ↔ Figur. Am Server heißen die Skins
 * `skin-<figur>` (kosmetik.ts); was der Client nicht kennt, wird der
 * Start-Pinguin statt eines leeren Bildes.
 */

it('jede Figur hat eine Kennung, die zu ihr zurückführt', () => {
  for (const figur of FIGUREN) expect(figurVonSkin(skinKennung(figur))).toBe(figur);
});

it('ohne getragenen Skin ist der eigene Pinguin der Start-Pinguin', () => {
  expect(eigeneFigur({ avatar: {} })).toBe('basis');
  expect(eigeneFigur({ avatar: { hut: 'hut-krone' } })).toBe('basis');
  expect(eigeneFigur({ avatar: { skin: 'skin-jonas' } })).toBe('jonas');
});

it('unbekannte Kennungen zeigen den Start-Pinguin', () => {
  expect(figurVonSkin('skin-gibtesnicht')).toBe('basis');
  expect(figurVonSkin('hut-krone')).toBe('basis');
  expect(figurVonSkin(null)).toBe('basis');
});

it('jede Seltenheit hat ihre gemalte Kachel, Unbekanntes die gewöhnliche', () => {
  expect(kachelBild('legendaer')).toBe('/start/spind/kachel-legendaer.webp');
  expect(kachelBild('mythisch')).toBe('/start/spind/kachel-gewoehnlich.webp');
});

import { expect, it } from 'vitest';

import { FIGUREN } from '../startseite/lobby';
import { eigeneFigur, figurVonSkin, kachelBild, skinBekannt, skinKennung } from './skin';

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
  expect(eigeneFigur({ avatar: { skin: 'skin-astronaut' } })).toBe('astronaut');
  // Alte Skins (bis 07.12.2026) gibt es nicht mehr: Wer einen trägt, ist der Standard-Bro.
  expect(eigeneFigur({ avatar: { skin: 'skin-jonas' } })).toBe('basis');
});

it('unbekannte Kennungen zeigen den Start-Pinguin', () => {
  expect(figurVonSkin('skin-gibtesnicht')).toBe('basis');
  expect(figurVonSkin('hut-krone')).toBe('basis');
  expect(figurVonSkin(null)).toBe('basis');
});

it('bekannt sind genau die Skins, zu denen es eine Figur gibt', () => {
  for (const figur of FIGUREN) expect(skinBekannt(skinKennung(figur))).toBe(true);
  for (const alt of ['lea', 'mia', 'robin', 'eisvogel', 'tom', 'jonas']) expect(skinBekannt(`skin-${alt}`)).toBe(false);
  expect(skinBekannt('hut-krone')).toBe(false);
});

it('jede Seltenheit hat ihre gemalte Kachel, Unbekanntes die gewöhnliche', () => {
  expect(kachelBild('legendaer')).toBe('/start/spind/kachel-legendaer.webp');
  expect(kachelBild('mythisch')).toBe('/start/spind/kachel-gewoehnlich.webp');
});

it('jede Figur hat gemessene Augen für die Anprobe', async () => {
  const { AUGEN } = await import('./skin');
  for (const figur of FIGUREN) {
    const a = AUGEN[figur];
    expect(a.x).toBeGreaterThan(150);
    expect(a.x).toBeLessThan(250);
    expect(a.abstand).toBeGreaterThan(30);
  }
});

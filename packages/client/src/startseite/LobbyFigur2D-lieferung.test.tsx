import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { LobbyFigur } from './LobbyFigur';
import { PINGUIN_2D, TEILE_2D } from './lobby';

/*
 * Robins 2D-Lieferung (01.12.2026): Jede eingetragene Pose liegt wirklich unter
 * public/ — kein Bild auf eine Datei, die es nicht gibt (CLAUDE.md) —, und
 * Freunde-Skins stehen auf der Bühne in 2D.
 */
afterEach(cleanup);

it('jede eingetragene Pose und jedes Teil hat seine Datei', () => {
  for (const [figur, posen] of Object.entries(PINGUIN_2D)) {
    for (const pose of posen ?? []) {
      expect(existsSync(join('public/start/gruppe/2d', figur, `${pose}.webp`)), `${figur}/${pose}`).toBe(true);
    }
  }
  for (const teil of TEILE_2D) expect(existsSync(join('public/start/gruppe/2d/teile', `${teil}.webp`)), teil).toBe(true);
});

it('ein Skin tanzt in seiner eigenen 2D-Pose, nicht im Stand', () => {
  // Bis zum 06.12.2026 hatten Skins nur Stand, Winken und Jubeln; Tanzen fiel
  // auf `stand` zurück und der Pinguin stand nur da (Robin: „Emotes kaputt“).
  const { container } = render(<LobbyFigur figur="tom" emote="tanzen" hoehe="100px" />);
  expect((container.firstChild as HTMLElement).style.backgroundImage).toBe('url("/start/gruppe/2d/tom/tanzen.webp")');
});

it('alle Skins haben alle acht Posen', () => {
  for (const posen of Object.values(PINGUIN_2D)) expect(posen).toHaveLength(8);
});

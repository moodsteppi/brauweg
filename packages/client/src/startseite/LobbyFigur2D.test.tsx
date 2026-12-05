import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Die gemalte 2D-Figur (Bestellung docs/ASSETS-LOBBY-PINGUIN-2D.md): Teile
 * liegen als Ebenen über dem Körper, fehlende Posen werden zu „stand“, beim
 * Verbeugen fallen die Teile weg, und ein Emote meldet sich nach seiner Dauer.
 */

vi.mock('./lobby', async (original) => {
  const echt = await original<typeof import('./lobby')>();
  const PINGUIN_2D = { basis: ['stand', 'winken', 'verbeugen'] as const };
  return {
    ...echt,
    PINGUIN_2D,
    TEILE_2D: ['kappe', 'brille'],
    pose2D: (figur: string, emote: string) => {
      const posen = (PINGUIN_2D as Record<string, readonly string[]>)[figur];
      if (!posen) return null;
      return posen.includes(emote) ? emote : 'stand';
    },
  };
});

const { LobbyFigur } = await import('./LobbyFigur');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const hintergrund = (el: ChildNode | null) => (el as HTMLElement).style.backgroundImage;

it('Teile über dem Körper, fehlende Pose wird zu stand', () => {
  const { container } = render(<LobbyFigur figur="basis" teile={['hut-bg-kappe', 'brille-bg-rund', 'oberteil-bg-muenze']} emote="jubeln" hoehe="100px" />);
  expect(hintergrund(container.firstChild)).toBe(
    'url("/start/gruppe/2d/teile/kappe.webp"), url("/start/gruppe/2d/teile/brille.webp"), url("/start/gruppe/2d/teile/muenze.webp"), url("/start/gruppe/2d/basis/stand.webp")',
  );
});

it('beim Verbeugen ohne Teile, Figur ohne 2D bleibt 3D', () => {
  const { container } = render(<LobbyFigur figur="basis" teile={['hut-bg-kappe']} emote="verbeugen" hoehe="100px" />);
  expect(hintergrund(container.firstChild)).toBe('url("/start/gruppe/2d/basis/verbeugen.webp")');
  cleanup();
  const { container: c3d } = render(<LobbyFigur figur="tom" emote="stand" hoehe="100px" />);
  expect(hintergrund(c3d.firstChild)).not.toContain('/2d/');
});

it('ein Emote meldet sich nach seiner Dauer', () => {
  vi.useFakeTimers();
  const fertig = vi.fn();
  render(<LobbyFigur figur="basis" emote="winken" hoehe="100px" onFertig={fertig} />);
  vi.advanceTimersByTime(1300);
  expect(fertig).toHaveBeenCalled();
});

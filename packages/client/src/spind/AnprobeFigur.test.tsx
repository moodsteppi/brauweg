import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AnprobeFigur } from './AnprobeFigur';

/*
 * Anprobe (Robin, 29.11.2026): Hut und Brille liegen im Stand auf der Figur,
 * bei einem Emote nicht — dort bewegt sich der Kopf, die Ebene stünde daneben.
 */

afterEach(cleanup);

it('legt im Stand Hut und Brille über die Figur', () => {
  const { container } = render(<AnprobeFigur figur="lea" hoehe="100px" hut="hut-strohhut" brille="brille-sonnenbrille" />);
  const ebenen = container.querySelector('.sp-anprobe-ebenen');
  expect(ebenen).toBeTruthy();
  expect(ebenen!.querySelectorAll(':scope > g')).toHaveLength(2);
});

it('zeigt bei einem Emote und ohne Stücke keine Ebene', () => {
  const tanzt = render(<AnprobeFigur figur="basis" emote="tanzen" hoehe="100px" hut="hut-strohhut" />);
  expect(tanzt.container.querySelector('.sp-anprobe-ebenen')).toBeNull();
  cleanup();
  const ohne = render(<AnprobeFigur figur="basis" hoehe="100px" />);
  expect(ohne.container.querySelector('.sp-anprobe-ebenen')).toBeNull();
});

import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { AnprobeFigur, PinguinKopf } from './AnprobeFigur';

/*
 * Sets (Robin, 05.12.2026): Die Anprobe ist immer der gemalte Grundpinguin,
 * die Teile liegen als ganze Ebenen darüber — je Platz eine, Hut zuoberst.
 * Beim Verbeugen steht der Kopf woanders, dort liegt keine Ebene.
 */

afterEach(cleanup);

/** Die Hintergrundbilder eines Elements, oberstes zuerst. */
function bilder(element: Element | null): string[] {
  const wert = (element as HTMLElement | null)?.style.backgroundImage ?? '';
  return [...wert.matchAll(/url\("?([^")]+)"?\)/g)].map((t) => t[1]!);
}

it('legt die Teile über den Grundpinguin, Hut zuoberst', () => {
  const { container } = render(<AnprobeFigur hoehe="100px" teile={['oberteil-robin-pullunder', 'hut-tom-fliegerhaube', 'hals-mia-schal']} />);
  const urls = bilder(container.querySelector('[style*="background-image"]'));
  expect(urls.slice(0, 3)).toEqual([
    '/start/gruppe/2d/teile/hut-tom-fliegerhaube.webp',
    '/start/gruppe/2d/teile/hals-mia-schal.webp',
    '/start/gruppe/2d/teile/oberteil-robin-pullunder.webp',
  ]);
  expect(urls[3]).toContain('/start/gruppe/2d/basis/');
});

it('zeigt beim Verbeugen und ohne Teile keine Ebene', () => {
  const verbeugt = render(<AnprobeFigur emote="verbeugen" hoehe="100px" teile={['hut-mia-bluete']} />);
  expect(bilder(verbeugt.container.querySelector('[style*="background-image"]')).some((u) => u.includes('/teile/'))).toBe(false);
  cleanup();
  const ohne = render(<AnprobeFigur hoehe="100px" teile={[]} />);
  expect(bilder(ohne.container.querySelector('[style*="background-image"]')).some((u) => u.includes('/teile/'))).toBe(false);
});

it('der Kopf zeigt dieselben Ebenen wie die Figur', () => {
  const { container } = render(<PinguinKopf teile={['hut-bg-kappe', 'brille-bg-rund']} />);
  const urls = bilder(container.firstElementChild);
  expect(urls).toEqual(['/start/gruppe/2d/teile/kappe.webp', '/start/gruppe/2d/teile/brille.webp', '/start/gruppe/2d/basis/stand.webp']);
});

// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { teileDurchZoom } from '../pc-gross.postcss';

describe('PC-Zoom: Bildschirmeinheiten', () => {
  it('teilt jede Bildschirmeinheit durch den Zoom', () => {
    expect(teileDurchZoom('100dvh')).toBe('calc(100dvh / var(--pc-zoom, 1))');
    expect(teileDurchZoom('min(93dvh, 55rem)')).toBe('min(calc(93dvh / var(--pc-zoom, 1)), 55rem)');
    expect(teileDurchZoom('calc(100vw - 2rem)')).toBe('calc(calc(100vw / var(--pc-zoom, 1)) - 2rem)');
    expect(teileDurchZoom('-.5vmin')).toBe('calc(-.5vmin / var(--pc-zoom, 1))');
  });

  it('laesst alles andere stehen', () => {
    expect(teileDurchZoom('12px 3rem 50%')).toBe('12px 3rem 50%');
    expect(teileDurchZoom('url(/bild-10vh.webp)')).toBe('url(/bild-10vh.webp)');
    expect(teileDurchZoom('var(--x10vh)')).toBe('var(--x10vh)');
  });
});

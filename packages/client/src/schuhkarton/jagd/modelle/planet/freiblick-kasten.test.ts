/** Nach dem Film der Inkursion stand die Kastenwand vor der eigenen Figur: Der Stoff für die kaputte Erde kannte den freien Blick nicht. */
import { Group, Texture, type Material } from 'three';
import { describe, expect, it } from 'vitest';

import { Freiblick } from '../../freiblick';
import { Planetenfenster } from './fenster';

const mitFreiblick = (m: Material): boolean => m.customProgramCacheKey().includes('|frei');

describe.each([['hoch', true], ['niedrig', false]] as const)('Der Kasten des kleinen Planeten bei Güte %s', (_, fein) => {
  const fenster = new Planetenfenster(false, () => new Texture(), fein), welt = new Group();
  welt.add(...fenster.teile);
  new Freiblick().anwenden(welt);
  const stoff = (): Material => fenster.netz.material;

  it('löst sich für die Menschen auch auf, solange die Erde kaputt ist', () => {
    fenster.stelleInkursion(0, 0, true);
    expect(mitFreiblick(stoff())).toBe(true);
    fenster.stelleInkursion(1, 0, true);
    expect(mitFreiblick(stoff())).toBe(true);
  });
  it('bleibt im Film und für das Alien ganz', () => {
    fenster.stelleInkursion(0.5, 0);
    expect(mitFreiblick(stoff())).toBe(false);
  });
});

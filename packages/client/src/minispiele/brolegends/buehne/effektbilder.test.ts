// @vitest-environment node
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { BOGEN, type Bogenname, feld, funke } from './effektbilder';

const ordner = join(dirname(fileURLToPath(import.meta.url)), '..', 'bilder', 'effekte');

describe('Effektbilder', () => {
  it('jeder Bogen liegt als WebP da und ist voll belegt', () => {
    for (const name of Object.keys(BOGEN) as Bogenname[]) {
      expect(existsSync(join(ordner, `${name}.webp`)), name).toBe(true);
      expect(BOGEN[name].felder.length).toBe(BOGEN[name].teile ** 2);
      expect(new Set(BOGEN[name].felder).size).toBe(BOGEN[name].felder.length);
    }
    for (const name of ['wappen-blau', 'wappen-rot', 'stahl', 'rinde']) expect(existsSync(join(ordner, `${name}.webp`)), name).toBe(true);
  });

  it('feld() zählt zeilenweise von links oben und gibt v von unten', () => {
    expect(feld('funken', 'glimmen')).toEqual({ u: 0, v: 0.75, kante: 0.25 });
    expect(feld('funken', 'heilung')).toEqual({ u: 0.75, v: 0, kante: 0.25 });
    const mitte = feld('siegel', 'erde')!;
    expect(mitte.u).toBeCloseTo(1 / 3);
    expect(mitte.v).toBeCloseTo(1 / 3);
    expect(feld('wesen', 'gibt-es-nicht')).toBeNull();
  });
  it('für jedes Element liegt ein Runensiegel bereit, dazu Beschwörung und Stern; `funke` findet die gemalten Teilchen', () => {
    for (const name of ['eis', 'feuer', 'blitz', 'tier', 'erde', 'dunkel', 'beschwoerung', 'stern']) expect(feld('siegel', name), name).not.toBeNull();
    expect(funke('glimmen')).toBe(0);
    expect(funke('flamme')).toBe(6);
    expect(funke('heilung')).toBe(BOGEN.funken.teile * BOGEN.funken.teile - 1);
  });
});

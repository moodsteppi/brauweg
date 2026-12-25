/** Der Joystick steht auch außerhalb der Rennansicht (BroRemote): Was sein Stil an Variablen braucht, muss er selbst mitbringen. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'kart.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const regeln = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), (m) => ({ waehler: m[1]!.split(',').map((w) => w.trim()), inhalt: m[2]! }));

it('Ring, Spur und Knauf haben ihre Farben ohne die Rennansicht drumherum', () => {
  const stil = (w: string): string => regeln.filter((r) => r.waehler.includes(w)).map((r) => r.inhalt).join('\n');
  const teile = ['.knaufRing', '.knaufSpur', '.knauf'].map(stil);
  expect(teile.every(Boolean)).toBe(true);
  const gesetzt = Array.from(teile[0]!.matchAll(/(--[\w-]+)\s*:/g), (m) => m[1]);
  const gebraucht = Array.from(teile.join('\n').matchAll(/var\((--[\w-]+)/g), (m) => m[1]);
  expect(gebraucht).toContain('--k-gold');
  expect(gebraucht.filter((v) => !gesetzt.includes(v))).toEqual([]);
});

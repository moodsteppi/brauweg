// @vitest-environment node
/** Joystick und Endblatt stehen auch außerhalb der Rennansicht (BroRemote): Was ihr Stil an Variablen braucht, muss dort gesetzt sein. */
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

it('am Fernseher ist jede Variable gesetzt, die Endblatt, Rangliste und Streckenkarte brauchen', () => {
  const lies = (pfad: string): string => readFileSync(resolve(__dirname, pfad), 'utf8');
  const arena = lies('../../broremote/kart/KartArena.tsx');
  // Die Klasse muss an der äußersten Fläche hängen, sonst erben die Teile darin nichts.
  expect(arena).toMatch(/<section className=\{stil\.werte\}/);
  const gesetzt = regeln.filter((r) => r.waehler.includes('.werte')).flatMap((r) => Array.from(r.inhalt.matchAll(/(--k-[\w-]+)\s*:/g), (m) => m[1]));
  const klassen = ['ergebnis', 'gesicht', ...Array.from((arena + lies('MiniKarte.tsx')).matchAll(/stil\.(\w+)/g), (m) => m[1]!)];
  expect(klassen).toContain('blatt');
  const inhalt = regeln.filter((r) => r.waehler.some((w) => klassen.some((k) => new RegExp(`\\.${k}(?![\\w-])`).test(w)))).map((r) => r.inhalt).join('\n') + lies('../../broremote/kart/arena.module.css');
  const gebraucht = Array.from(inhalt.matchAll(/var\((--k-[\w-]+)/g), (m) => m[1]);
  expect(gebraucht).toEqual(expect.arrayContaining(['--k-gold', '--k-anz']));
  expect(gebraucht.filter((v) => !gesetzt.includes(v))).toEqual([]);
});

it('die Werte stehen nur an einer Stelle', () => {
  expect(css.match(/--k-gold\s*:/g)).toHaveLength(1);
  expect(css.match(/--k-anz\s*:/g)).toHaveLength(1);
});

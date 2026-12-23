import assert from 'node:assert/strict';
import { stecktFest, imWegFuer, stehtImHaus, stellGrenzen } from '../src/alien-hand.js';
import { grundflaeche, ueberlappen } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import type { Moebel, MoebelArt, Sicht } from '../src/typen.js';
import { DT } from '../src/werte.js';
import { takte } from './hilfe.js';

export const ALIEN_SITZ = 0;
export const sek = (s: number): number => Math.round(s / DT);
export const finde = (r: Runde, art: MoebelArt): Moebel => r.welt.moebel.find((m) => m.art === art)!;

/** Hand und Blick an einen Ort bringen, offen, und dort ankommen lassen. */
export function zielen(r: Runde, x: number, z: number): void {
  r.handeln(ALIEN_SITZ, { art: 'blick', x, z });
  r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 1.9, z, greift: false });
  takte(r, 50);
}
export const druecken = (r: Runde, x: number, z: number): void => {
  r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 0.9, z, greift: true });
};
export const loslassenBei = (r: Runde, x: number, z: number): void => {
  r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 1.9, z, greift: false });
};
/** Alle Figuren dieser Runde aus dem Weg, damit nur die gemeinte zählt. */
export const stelle = (r: Runde, id: number, x: number, z: number): void => { Object.assign(r.welt.menschen[id]!, { x, z }); };
export const ereignisse = (s: Sicht, art: string): Sicht['ereignisse'] => s.ereignisse.filter((e) => e.art === art);

/** Kein Möbel in einem anderen, in einer Wand oder draußen; keine Figur in einem Möbel. */
export function nichtsIneinander(r: Runde, wo: string): void {
  const g = stellGrenzen(r.welt);
  for (const m of r.welt.moebel) {
    if (!stehtImHaus(r.welt, m) || m.auf !== null) continue;
    const f = grundflaeche(m);
    assert.ok(!imWegFuer(r.welt, m).some((k) => ueberlappen(f, k)), `${wo}: ${m.art} ${m.id} steckt in etwas`);
    assert.ok(f.x - f.b / 2 >= g.x0 - 1e-6 && f.x + f.b / 2 <= g.x1 + 1e-6 && f.z - f.t / 2 >= g.z0 - 1e-6 && f.z + f.t / 2 <= g.z1 + 1e-6, `${wo}: ${m.art} ${m.id} steht draußen`);
  }
  const h = r.welt.alien.haelt;
  // Wer in der Hand hängt, steht nirgends.
  for (const f of r.welt.menschen) if (f.ort === 'haus' && f.versteckIn === null && !(h?.art === 'mensch' && h.id === f.id)) assert.ok(!stecktFest(r.welt, f), `${wo}: Figur ${f.id} steckt fest`);
}

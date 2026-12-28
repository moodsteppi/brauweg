/** Wie das Wegenetz der Bots entsteht. Eine eigene Datei: Es gibt nur eines je Programm, und hier muss es am Anfang noch fehlen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST_GANZ } from '../src/jagd/arena.js';
import { netz, netzWeiter, springeProbe } from '../src/jagd/bots/gemeinsam.js';

test('das Wegenetz entsteht in vielen kurzen Stücken, und wer nicht wartet, bekommt es trotzdem ganz', () => {
  for (let i = 0; i < 20; i++) assert.equal(netzWeiter(), false);
  const { knoten, zellen } = netz();
  assert.equal(netzWeiter(), true);
  assert.equal(netz().knoten, knoten);
  assert.equal(zellen.flat().length, knoten.length);
});
test('das Wegenetz fragt nur nach dem, was in der Nähe steht, und übersieht dabei nichts: Mit allem auf dem Grundstück landet jeder Sprung ebenso', () => {
  const n = netz(), spruenge = n.knoten.flatMap((k) => k.kanten.filter((x) => x.art === 'springen').map((x) => ({ k, x })));
  assert.ok(spruenge.length > 500);
  for (const { k, x } of spruenge.filter((_, i) => i % 7 === 0)) assert.equal(springeProbe(n, k, x.richtung!, FEST_GANZ)?.nach, x.nach, `${k.x} ${k.y} ${k.z}`);
});

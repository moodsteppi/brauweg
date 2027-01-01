/** Wie das Wegenetz der Bots entsteht. Eine eigene Datei: Es gibt nur eines je Programm, und hier muss es am Anfang noch fehlen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST } from '../src/jagd/arena.js';
import { netz, netzWeiter, springeProbe } from '../src/jagd/bots/gemeinsam.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT } from '../src/jagd/werte.js';
import { runde } from './jagd-hilfe.js';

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
  for (const { k, x } of spruenge.filter((_, i) => i % 7 === 0)) assert.equal(springeProbe(n, k, x.richtung!, FEST)?.nach, x.nach, `${k.x} ${k.y} ${k.z}`);
});

test('wer außen an der Scheibe vom Terrarium steht, plant seinen Weg nicht von dahinter und läuft nicht ewig dagegen', () => {
  // Gefunden als Bot, der sechs Minuten lang an der Nordscheibe hüpfte: Der nächste Knoten des Wegenetzes lag drinnen, die freie Seite erst eine Reihe weiter.
  const r = runde(1, 5, true), f = r.welt.menschen[0]!, start = { x: 12.75, y: 0, z: 12.95 };
  r.setzeBot(0, false);
  versetze(f, start);
  let weit = 0;
  for (let i = 0; i < 20 / DT && weit < 3; i++) {
    if (r.welt.alien.pflicht === null) r.welt.alien.hand = { x: -30, y: ALIEN.schweben, z: 60 };
    r.schritt();
    weit = Math.max(weit, Math.hypot(f.x - start.x, f.z - start.z));
  }
  assert.ok(weit >= 3, `kam nur ${weit} m weit, jetzt ${f.x} ${f.y} ${f.z}`);
});

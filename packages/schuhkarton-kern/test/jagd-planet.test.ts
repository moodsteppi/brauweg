/** Der Tisch mit dem kleinen Planeten: Menschen kommen über die Bücher hinauf und stehen dort auf dem Rand ums Glas. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FEST, flaecheUnter, HOCHPLATTEN, MOEBEL } from '../src/jagd/arena.js';
import { PLANETARIUM, PLANETENSTUFE } from '../src/jagd/terrarienraum.js';
import { KANTE, MENSCH } from '../src/jagd/werte.js';

const P = PLANETARIUM, S = PLANETENSTUFE;

test('vom Boden auf die Bücher und von dort auf den Tisch, jeder Schritt in Reichweite der Hände', () => {
  assert.ok(S.hoehe <= KANTE.hoehe && P.boden - S.hoehe <= KANTE.hoehe, 'jede Kante für sich ist zu schaffen');
  assert.ok(P.boden > KANTE.hoehe, 'ohne die Bücher ginge es nicht');
  // Die Stufe schließt an die Tischkante an: Dazwischen fällt niemand durch.
  assert.ok(Math.abs(S.z + S.t / 2 - (P.z - P.tisch)) < 1e-9);
});

test('um das Glas bleibt ein Rand, auf dem eine Figur steht', () => {
  assert.ok(P.tisch - P.glas >= 2 * MENSCH.radius, 'breit genug');
  const rand = (P.tisch + P.glas) / 2;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.equal(flaecheUnter(P.x + dx! * rand, P.z + dz! * rand, P.boden + 0.1, FEST)?.y, P.boden, `${dx} ${dz}`);
});

test('am Glas findet niemand Halt, und der Kasten bleibt niedriger als die Decke des Raums', () => {
  const glas = MOEBEL.find((m) => m.art === 'planetenglas')!;
  assert.ok(glas.spitz && !glas.griffig);
  assert.equal(glas.y, P.hoehe);
  assert.equal(HOCHPLATTEN.filter((p) => p.art === 'planettisch').length, 1);
});

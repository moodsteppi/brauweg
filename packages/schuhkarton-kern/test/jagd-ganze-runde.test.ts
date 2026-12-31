/** Ganze Runden, in denen Bots spielen, wie man es soll. Was nach jedem Takt gelten muss, steht in jagd-rundenprobe.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE } from '../src/jagd/arena.js';
import type { Ereignis } from '../src/jagd/typen.js';
import { BESETZUNGEN } from './jagd-hilfe.js';
import { AB, berichte, runden, spiele, type Befund } from './jagd-rundenprobe.js';

const JE = runden(3);
const summe = (alle: readonly Befund[], art: Ereignis['art']): number => alle.reduce((n, b) => n + (b.zahl.get(art) ?? 0), 0);

const mitBots: Befund[] = [];
for (const [nr, besetzung] of BESETZUNGEN.entries()) {
  test(`${JE} Runden mit Bots, ${besetzung[0]} gegen ${besetzung[1] === 1 ? 'das Alien' : 'zwei Aliens'}: Jede endet, und niemand steckt fest`, (t) => {
    // Je Besetzung andere Startwerte: Welche Ausgänge vernagelt sind, hängt nur am Startwert.
    const alle = Array.from({ length: JE }, (_, i) => spiele(besetzung, AB + nr * JE + i, true));
    mitBots.push(...alle);
    t.diagnostic(`Menschen gewinnen ${alle.filter((b) => b.sieger === 'menschen').length} von ${JE}`);
    berichte(alle, (text) => t.diagnostic(text));
    assert.ok(alle.every((b) => b.weg > 0), 'Am Anfang ist das Alien immer weg.');
  });
}

test('über alle Besetzungen: Beide Seiten gewinnen, geflohen wird durch verschiedene Ausgänge, und alles, was das Spiel kann, kommt vor', (t) => {
  if (mitBots.length < 15) return;
  const fluchten = mitBots.flatMap((b) => b.fluchten), je = Object.fromEntries(DURCHGAENGE.filter((d) => d.hinaus).map((d) => [d.art, fluchten.filter((a) => a === d.art).length]));
  t.diagnostic(`Fluchten ${JSON.stringify(je)}`);
  assert.ok(mitBots.some((b) => b.sieger === 'alien') && mitBots.some((b) => b.sieger === 'menschen'), 'immer gewinnt dieselbe Seite');
  // Ob jeder Ausgang erreichbar ist, zeigt jagd-bots.test.ts; hier geht es darum, dass nicht alle denselben nehmen.
  assert.ok(Object.values(je).filter((n) => n > 0).length >= 2, `Alle fliehen durch denselben Ausgang: ${JSON.stringify(je)}`);
  // Aus der Hand entwischt kaum je jemand, dafür ist der Schuhkarton zu nah; das prüft jagd-fangen.test.ts.
  for (const art of ['schluessel', 'riegel', 'knackZug', 'dingHoch', 'dingHin', 'dingWeg', 'gegriffen', 'imKarton', 'fehlgriff', 'bekleckst', 'horchen', 'echo', 'scheppern', 'panne', 'behoben', 'schlag', 'geworfen', 'spielFertig'] as const) assert.ok(summe(mitBots, art) > 0, `${art} kam in ${mitBots.length} Runden nie vor`);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATIONEN, STREICHE, istFrei, raumBei } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { schalterLoesung, umgelegt } from '../src/jagd/spiele/schalter.js';
import { neueAufgabe, spielFertig, spielZug } from '../src/jagd/spiele/index.js';
import { streicheAus, vorStreich } from '../src/jagd/tun.js';
import type { Mensch, SpielArt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, PANNE, SPIEL, STOERT, STREICH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { HAUS, gemeldet, handUeber, rundeMitAlien, takte } from './jagd-hilfe.js';

function lage(nr = 0): { r: Runde; f: Mensch; tu: () => boolean; hin: (nr: number) => void } {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, hin = (n: number): void => { versetze(f, { x: STREICHE[n]!.x, y: 0, z: STREICHE[n]!.z }); };
  handUeber(r, { x: 45, z: 40 });
  hin(nr);
  // Erst die eine Panne von allein, dann die Ruhe danach: Ab hier kommt ihm nur noch ein Streich dazwischen.
  while (r.welt.alien.pannen.length === 0) r.schritt();
  r.welt.alien.pannen = [];
  while (!bereit(r)[nr]) r.schritt();
  return { r, f, hin, tu: () => r.handeln(1, { art: 'tun' }) };
}
const kaputt = (r: Runde): SpielArt[] => r.welt.alien.pannen.map((p) => p.spiel);
const bereit = (r: Runde, sitz = 1): boolean[] => streicheAus(r.sichtFuer(sitz)).map((s) => s.bereit);

test('Horcht das Alien in dem Augenblick, in dem etwas kaputtgeht, findet es ihn, auch wenn er sich danach nicht mehr rührt', () => {
  const { r, f, tu } = lage(), ab = r.letztesEreignis;
  assert.equal(tu(), true);
  // Pfiffe jetzt der Kessel, könnte es nicht horchen; hier geht es nur um den, der es war.
  r.welt.alien.pannen = [];
  r.welt.alien.horchPause = 0;
  assert.equal(r.handeln(0, { art: 'horchen' }), true);
  takte(r, 5 * TAKT);
  assert.deepEqual(r.sichtFuer(0, ab).ereignisse.flatMap((e) => (e.art === 'echo' ? [e.mensch] : [])), [f.id]);
});

test('drei Stellen in drei Zimmern, jede erreichbar und mit einer eigenen Störung', () => {
  assert.equal(new Set(STREICHE.map((s) => raumBei(s.x, s.z))).size, 3);
  assert.equal(new Set(STREICHE.map((s) => STOERT[s.spiel])).size, 3);
  for (const [i, s] of STREICHE.entries()) {
    assert.equal(s.nr, i);
    assert.ok(istFrei(s.x, 0, s.z, HAUS), `${s.spiel} steckt in etwas`);
    assert.ok(raumBei(s.x, s.z) === raumBei(STATIONEN[s.spiel].x, STATIONEN[s.spiel].z), 'repariert wird im selben Zimmer');
  }
});

test('wo keiner mehr geht, wissen die Menschen es; das Alien nicht', () => {
  const { r, tu, hin } = lage(), vorbei = (sitz = 1): boolean[] => streicheAus(r.sichtFuer(sitz)).map((s) => s.vorbei);
  assert.deepEqual(vorbei(), [false, false, false]);
  assert.equal(tu(), true);
  // Solange es kaputt ist, geht nirgends einer, aber nur dieser hier ist für die Runde vorbei.
  assert.deepEqual([bereit(r), vorbei()], [[false, false, false], [true, false, false]]);
  assert.deepEqual(vorbei(0), [false, false, false]);
  for (let nr = 1; nr < STREICH.jeRunde; nr++) {
    r.welt.alien.pannen = [];
    while (!bereit(r)[nr]) r.schritt();
    hin(nr);
    assert.equal(tu(), true);
  }
  assert.deepEqual(vorbei(), [true, true, true], `mehr als ${STREICH.jeRunde} gibt es nicht`);
});

test('ein Druck auf den großen Knopf, und es ist kaputt; das sieht jeder, und wer es war, ist kurz zu hören', () => {
  for (const { nr, spiel } of STREICHE) {
    const { r, f, tu } = lage(nr), ab = r.letztesEreignis;
    assert.equal(bereit(r)[nr], true);
    assert.equal(tu(), true);
    assert.deepEqual(kaputt(r), [spiel]);
    assert.ok(f.lautBis >= r.welt.zeit + STREICH.laut - 1e-9);
    r.schritt();
    assert.deepEqual(r.sichtFuer(1, ab).ereignisse.map((e) => e.art).filter((a) => a === 'streich' || a === 'panne'), ['streich', 'panne']);
    assert.deepEqual(r.sichtFuer(0, ab).ereignisse.map((e) => e.art).filter((a) => a === 'streich' || a === 'panne'), ['panne'], 'wer es war und wo er stand, erfährt das Alien nicht');
    assert.equal(tu(), false, 'nicht zweimal');
  }
});

test('außer Reichweite, vom Tisch aus und als Alien geht es nicht', () => {
  const { r, f, tu } = lage(0), { x, z } = STREICHE[0]!;
  versetze(f, { x, y: 0, z: z + STREICH.reichweite + 0.05 });
  assert.equal(tu(), false);
  versetze(f, { x, y: 1.5, z });
  assert.equal(vorStreich(f), null);
  assert.equal(r.handeln(0, { art: 'tun' }), false);
  assert.deepEqual(kaputt(r), []);
});

test('jede Stelle geht einmal je Runde, und dazwischen hat das Alien lange Ruhe', () => {
  const { r, hin, tu } = lage(0), { alien } = r.welt;
  assert.ok(tu());
  hin(2);
  assert.equal(tu(), false, 'es ist noch etwas kaputt');
  r.schritt();
  alien.pannen = [];
  takte(r, Math.round((PANNE.ruhe - 1) / DT));
  assert.deepEqual([tu(), bereit(r)], [false, [false, false, false]], 'heil, aber noch Ruhe');
  for (let i = 0; i < 2 / DT; i++) { alien.pannen = []; r.schritt(); }
  assert.deepEqual(bereit(r), [false, true, true]);
  assert.ok(tu());
  for (let i = 0; i < (PANNE.ruhe + 1) / DT; i++) { alien.pannen = []; r.schritt(); }
  assert.deepEqual(bereit(r), [false, true, false], 'die dritte Stelle war noch nicht dran');
});

test('ist etwas kaputt, repariert das Alien gerade oder ist die Runde fast um, geht keiner', () => {
  const { r } = lage(0), { alien, uhr } = r.welt, nein = [false, false, false];
  assert.deepEqual(bereit(r), [true, true, true]);
  alien.pannen = [{ spiel: 'kessel', seit: 0 }];
  assert.deepEqual(bereit(r), nein);
  alien.pannen = [];
  assert.deepEqual(bereit(r), [true, true, true]);
  uhr.rest = PANNE.keineVorEnde - 1;
  assert.deepEqual(bereit(r), nein);
});

test('das Alien erfährt nicht, welche Stelle gerade bereit ist', () => {
  const { r } = lage(0);
  assert.equal(r.sichtFuer(0).zusatz.streich, undefined);
  assert.ok(r.sichtFuer(1).zusatz.streich);
});

test('Schalter: jeder legt seine Nachbarn mit um, am Anfang ist nie alles an, und zwei oder drei Züge genügen immer', () => {
  assert.deepEqual(umgelegt([true, true, true, true], 0), [false, false, true, true]);
  assert.deepEqual(umgelegt([true, true, true, true], 2), [true, false, false, false]);
  const lagen = new Set<string>();
  for (let s = 1; s <= 200; s++) {
    const a = neueAufgabe('schalter', zufallAus(s), 0);
    assert.ok(a.art === 'schalter' && a.an.length === SPIEL.schalter.anzahl && !spielFertig(a));
    lagen.add(a.an.join());
    let n = 0;
    for (let [nr] = schalterLoesung(a.an); nr !== undefined; [nr] = schalterLoesung(a.an)) { assert.notEqual(spielZug(a, { spiel: 'schalter', nr }, 0), 'falsch'); n++; }
    assert.ok(spielFertig(a) && (n === 2 || n === 3), `${n} Züge`);
    assert.equal(spielZug(a, { spiel: 'schalter', nr: 0 }, 0), 'nichts', 'fertig ist fertig');
  }
  assert.equal(lagen.size, 10, 'sechs mit zwei Zügen, vier mit dreien');
});

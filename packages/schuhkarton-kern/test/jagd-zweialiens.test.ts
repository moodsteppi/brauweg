/** Zwei Aliens in einer Runde: Jedes hat seine Hand, seine Pausen und seine Reparatur; Haus und Pannen teilen sie sich. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATIONEN } from '../src/jagd/arena.js';
import { Runde } from '../src/jagd/runde.js';
import type { Alien, Punkt, Sicht } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, SITZE, TAKT, aliensFuer } from '../src/jagd/werte.js';
import type { Auszeichnung } from '../src/jagd/wertung.js';
import { gemeldet, raeumeAus, runde, sitze, takte } from './jagd-hilfe.js';

/** Zwei Aliens, beide schon zu Hause, vier Menschen im Schuhkarton; Sitze 0 und 1 sind die Aliens. */
function zuZweit(): Runde {
  const r = runde(4, 7, false, 2);
  while (r.welt.aliens.some((a) => a.pflicht)) r.schritt();
  raeumeAus(r);
  return r;
}
const stelle = (r: Runde, a: Alien, { x, z }: Punkt): void => { a.hand = { x, y: ALIEN.schweben, z }; a.handZiel = { x, z }; };
const greife = (r: Runde, a: Alien, { x, z }: Punkt): boolean => r.handeln(a.sitz, { art: 'greifen', x, z });
/** Zwei freie Stellen in verschiedenen Zimmern; von DORT aus sind es ein paar Meter geradeaus. */
const HIER = { x: 34, z: 32 }, DORT = { x: 45.5, z: 4 };

test('ab sechs Plätzen zwei Aliens, darunter eines', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(aliensFuer), [1, 1, 1, 1, 2, 2, 2]);
  assert.equal(SITZE.hoechstens, 8);
});

test('beim Anpfiff repariert jedes etwas anderes', () => {
  for (let s = 1; s <= 12; s++) {
    const [a, b] = runde(4, s, false, 2).welt.aliens;
    assert.notEqual(a!.pflicht!.spiel, b!.pflicht!.spiel, `Startwert ${s}`);
  }
});

test('jedes führt nur seine eigene Hand, und beide tragen zugleich', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien], [m, n] = r.welt.menschen;
  stelle(r, a, HIER); stelle(r, b, DORT);
  versetze(m!, { ...HIER, y: 0 }); versetze(n!, { ...DORT, y: 0 });
  assert.ok(greife(r, a, HIER));
  takte(r, TAKT);
  assert.deepEqual([a.traegt?.id, b.traegt], [m!.id, null], 'nur das, das griff');
  assert.ok(greife(r, b, DORT));
  takte(r, TAKT);
  assert.deepEqual([a.traegt?.id, b.traegt?.id], [m!.id, n!.id]);
  assert.deepEqual(gemeldet(r, 'gegriffen').map((e) => [e.mensch, e.alien]), [[m!.id, 0], [n!.id, 1]], 'das Ereignis sagt, welches es war');
});

test('wen das eine hat, den bekommt das andere nicht', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien], m = r.welt.menschen[0]!;
  stelle(r, a, HIER); stelle(r, b, { x: HIER.x + 1, z: HIER.z });
  versetze(m, { ...HIER, y: 0 });
  greife(r, a, HIER); greife(r, b, HIER);
  takte(r, 2 * TAKT);
  assert.equal(r.welt.aliens.filter((x) => x.traegt?.id === m.id).length, 1);
});

test('eine Panne stört beide, eines repariert sie, und danach ist sie für beide heil', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien], spiel = 'suppe' as const;
  r.welt.pannen = [{ spiel, seit: r.welt.zeit }];
  for (const x of [a, b]) assert.deepEqual(r.sichtFuer(x.sitz).alien.pannen.map((p) => p.spiel), [spiel]);
  stelle(r, a, STATIONEN[spiel]); stelle(r, b, STATIONEN[spiel]);
  assert.ok(r.handeln(b.sitz, { art: 'reparieren', spiel }));
  assert.ok(!r.handeln(a.sitz, { art: 'reparieren', spiel }), 'vor derselben hockt nur eines');
  assert.deepEqual([a.pflicht, b.pflicht?.spiel], [null, spiel]);
  // Wer nicht repariert, fängt weiter.
  stelle(r, a, HIER);
  versetze(r.welt.menschen[0]!, { ...HIER, y: 0 });
  assert.ok(greife(r, a, HIER));
  takte(r, TAKT);
  assert.equal(a.traegt?.id, 0);
  assert.ok(!greife(r, b, HIER), 'das andere ist beschäftigt');
});

test('die Sicht: ein Mensch sieht beide und erfährt von keinem die Pausen, ein Alien nur seine eigenen', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien];
  const wer = (s: Sicht): number[] => [s.alien.nr, ...s.weitere.map((x) => x.nr)];
  assert.deepEqual([a.sitz, b.sitz, 2, 5].map((s) => wer(r.sichtFuer(s))), [[0, 1], [1, 0], [0, 1], [0, 1]]);
  assert.ok(r.sichtFuer(b.sitz).alien.eigen && !r.sichtFuer(b.sitz).weitere[0]!.eigen);
  const mensch = r.sichtFuer(2);
  assert.ok(!mensch.alien.eigen && !mensch.weitere[0]!.eigen);
  assert.deepEqual(runde(4).sichtFuer(1).weitere, [], 'mit nur einem steht dort nichts');
});

test('was das eine sieht, sieht nur es; was es beim Horchen findet, erfahren beide', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien], m = r.welt.menschen[0]!, ab = r.letztesEreignis;
  versetze(m, { ...DORT, y: 0 });
  stelle(r, a, DORT); stelle(r, b, HIER);
  takte(r, 1);
  assert.ok(r.sichtFuer(a.sitz).menschen.some((x) => x.id === m.id), 'im Licht des einen');
  assert.ok(!r.sichtFuer(b.sitz).menschen.some((x) => x.id === m.id), 'nicht im Licht des anderen');
  stelle(r, a, { x: 24, z: 40 });
  a.horchPause = 0;
  assert.ok(r.handeln(a.sitz, { art: 'horchen' }));
  for (let i = 0; i < 6 * TAKT; i++) { if (i % 20 === 19) versetze(m, { ...DORT, y: 0 }); r.handeln(2, { art: 'laufen', x: 0, z: 1, springen: false }); r.schritt(); }
  const echos = (sitz: number): unknown[] => r.sichtFuer(sitz, ab).ereignisse.flatMap((e) => (e.art === 'echo' ? [[e.mensch, e.alien]] : []));
  assert.deepEqual([echos(a.sitz), echos(b.sitz)], [[[m.id, 0]], [[m.id, 0]]], 'er lief, und beide wissen, wessen Welle es war');
  assert.equal(b.horcht, null);
  // Die Pause danach hat nur, wer geklopft hat.
  assert.ok(a.horchPause > 0 && b.horchPause === 0);
});

test('fängt jedes etwas, gehen am Ende beide mit einer Auszeichnung heim', () => {
  const r = zuZweit(), [a, b] = r.welt.aliens as [Alien, Alien];
  const fange = (alien: Alien, id: number): void => {
    const m = r.welt.menschen[id]!;
    stelle(r, alien, HIER);
    versetze(m, { ...HIER, y: 0 });
    greife(r, alien, HIER);
    for (let i = 0; i < 20 * TAKT && gemeldet(r, 'imKarton').every((e) => e.mensch !== id); i++) { r.handeln(alien.sitz, { art: 'hand', x: 25, z: 34.5 }); r.schritt(); }
    assert.equal(gemeldet(r, 'imKarton').find((e) => e.mensch === id)?.alien, alien.nr);
    takte(r, 5 * TAKT);
  };
  fange(a, 0); fange(a, 1); fange(b, 2);
  while (!r.vorbei) r.schritt();
  const ihre = (r.sichtFuer(2).zusatz.wertung!.auszeichnungen as unknown as Auszeichnung[]).filter((x) => x.sitz < 2).map((x) => [x.sitz, x.art]);
  assert.deepEqual(ihre, [[0, 'meisteFaenge'], [1, 'schnellsterFang']]);
});

test('gleicher Startwert: dieselbe Runde, auch zu acht', () => {
  const lauf = (startwert: number): string => { const r = new Runde({ startwert, sitze: sitze(6, true) }); takte(r, 12 * TAKT); return JSON.stringify(r.welt); };
  assert.equal(lauf(3), lauf(3));
  assert.notEqual(lauf(3), lauf(4));
});

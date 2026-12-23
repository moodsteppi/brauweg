import assert from 'node:assert/strict';
import test from 'node:test';
import { HAUS } from '../src/haus.js';
import { stelleMoebel, moebelVon } from '../src/welt.js';
import type { MoebelArt } from '../src/typen.js';
import { KIPPEN, MOEBEL, TAKT, TURM, TURM_WEG } from '../src/werte.js';
import { runde, takte } from './hilfe.js';
import { baueTurm, figur, gib, setze, springe, zahl } from './wege-hilfe.js';

/** Als hätte das Alien gekippt und die Vorwarnung wäre gerade um. */
const kippeSofort = (r: ReturnType<typeof runde>): void => {
  assert.ok(r.handeln(0, { art: 'kippen', richtung: 1 }));
  takte(r, Math.ceil(KIPPEN.ankuendigung * TAKT) - 1);
  assert.equal(r.welt.alien.kippt, null, 'noch läuft die Vorwarnung');
};

const KLETTERN = Math.ceil(TURM.kletterZeit * TAKT);

test('Drei Stufen und ein Seil ergeben einen fertigen Turm, das Seil ist verbraucht', () => {
  const r = runde();
  const [a, b, c] = baueTurm(r);
  const { turm } = r.welt.wege;
  assert.deepEqual(turm.stufen, [a!.id, b!.id, c!.id]);
  assert.equal(turm.wand, 'links');
  assert.ok(turm.seil && turm.fertig);
  assert.equal(c!.y, MOEBEL.kommode.h + MOEBEL.hocker.h);
  assert.equal(c!.auf, b!.id);
  assert.deepEqual(figur(r).material, []);
  assert.equal(figur(r).traegt, null);
  assert.equal(zahl(r, 'turmStufe'), 2);
  assert.equal(zahl(r, 'turmFertig'), 1);
  takte(r, 40);
  assert.ok(r.welt.wege.turm.fertig, 'steht ohne Stoß von allein');
});

test('Nicht an der Wand, mit falschem Möbel oder zu weit weg wird nichts gestapelt; ein vierter passt nicht', () => {
  const r = runde();
  const f = setze(figur(r), 2.1, 2.9);
  // Taugt es nicht als Stufe, legt derselbe Knopf das Getragene ab oder rollt den Ball (moebel.ts). Die Antwort ist also
  // `true`; worauf es ankommt: Es entsteht keine Stufe, und nichts steht auf etwas anderem.
  const nichtGestapelt = (art: MoebelArt, warum: string): void => {
    const m = gib(r, f, art);
    r.handeln(f.sitz, { art: 'benutzen' });
    assert.equal(m.auf, null, warum);
    takte(r, 1);
    assert.deepEqual(r.welt.wege.turm.stufen, [], warum);
    r.welt.moebel = r.welt.moebel.filter((n) => n !== m);
    f.traegt = null;
  };
  nichtGestapelt('hocker', 'der Tisch steht frei im Zimmer');
  stelleMoebel(r.welt, 'kommode', 0.3, 3.8, { viertel: 1 });
  setze(f, 2.1, 2.9);
  nichtGestapelt('hocker', 'zu weit');
  setze(f, 1, 3.8);
  nichtGestapelt('ball', 'ein Ball ist keine Stufe');

  const voll = runde();
  const drei = baueTurm(voll).map((m) => m.id);
  const vierter = gib(voll, figur(voll), 'hocker');
  voll.handeln(1, { art: 'benutzen' });
  takte(voll, 1);
  assert.deepEqual(voll.welt.wege.turm.stufen, drei);
  assert.equal(vierter.auf, null, 'der vierte steht nicht obenauf');
});

test('Ohne Seil kein Klettern, ohne drei Stufen kein Seil', () => {
  const r = runde();
  const f = setze(figur(r), 1, 3.8);
  stelleMoebel(r.welt, 'kommode', 0.3, 3.8, { viertel: 1 });
  gib(r, f, 'hocker');
  r.handeln(f.sitz, { art: 'benutzen' });
  f.material.push('seil');
  // Mit leeren Händen nimmt der Knopf den obersten Hocker wieder herunter (moebel.ts). Das Seil bleibt in der Tasche.
  r.handeln(f.sitz, { art: 'benutzen' });
  assert.equal(r.welt.wege.turm.seil, false);
  assert.deepEqual(f.material, ['seil']);
  f.material = [];
  // Zwei Hocker auf die Kommode, damit drei Stufen dastehen, aber kein Seil.
  if (f.traegt === null) gib(r, f, 'hocker');
  r.handeln(f.sitz, { art: 'benutzen' });
  gib(r, f, 'hocker');
  r.handeln(f.sitz, { art: 'benutzen' });
  assert.equal(r.welt.wege.turm.stufen.length, 3);
  assert.equal(r.welt.wege.turm.fertig, false);
  r.handeln(f.sitz, { art: 'halten', an: true });
  takte(r, 2);
  assert.notEqual(f.zustand, 'klettert');
});

test('Klettern dauert, ist am Tag möglich, für das Alien zu sehen und endet neben dem Haus', () => {
  const r = runde();
  baueTurm(r);
  const f = figur(r);
  r.welt.alien.blick = { x: 1, z: 3.8 };
  r.welt.alien.blickZiel = { x: 1, z: 3.8 };
  assert.ok(r.handeln(1, { art: 'halten', an: true }));
  takte(r, KLETTERN / 2);
  assert.equal(r.welt.uhr.phase, 'tag');
  assert.equal(f.zustand, 'klettert');
  assert.ok(f.y > 1 && f.y < 2);
  const gesehen = r.sichtFuer(0).menschen.find((m) => m.id === f.id)!;
  assert.equal(gesehen.zustand, 'klettert');
  assert.ok(gesehen.y > 1);
  takte(r, KLETTERN / 2 - 2);
  assert.equal(f.ort, 'haus', 'nicht zu früh');
  takte(r, 3);
  assert.equal(f.ort, 'tisch');
  assert.ok(f.x < 0);
  assert.equal(f.y, 0);
  assert.deepEqual(f.weg, { art: 'turm', tunnel: null });
  assert.equal(zahl(r, 'draussen'), 1);
  assert.equal(zahl(r, 'draussen', 0), 0, 'das Alien erfährt es nicht');
});

test('Loslassen heißt herunterrutschen, und das Seil trägt nur eine Figur', () => {
  const r = runde();
  baueTurm(r);
  const [f, g] = [figur(r), setze(figur(r, 1), 1, 4.4)];
  r.handeln(1, { art: 'halten', an: true });
  takte(r, 20);
  r.handeln(2, { art: 'halten', an: true });
  takte(r, 1);
  assert.notEqual(g.zustand, 'klettert');
  r.handeln(1, { art: 'halten', an: false });
  takte(r, 15);
  assert.equal(f.y, 0);
  assert.equal(f.ort, 'haus');
  assert.notEqual(f.zustand, 'klettert');
  r.handeln(2, { art: 'halten', an: true });
  takte(r, 1);
  assert.equal(g.zustand, 'klettert');
});

for (const [name, stoss] of [
  ['Kippen', (r) => { kippeSofort(r); }],
  ['Wegnehmen durch das Alien', (r) => { moebelVon(r.welt, r.welt.wege.turm.stufen[1]!)!.inDerHand = true; }],
  ['Ziehen am untersten Möbel', (r) => { moebelVon(r.welt, r.welt.wege.turm.stufen[0]!)!.gezogenVon.push(1); }],
] as [string, (r: ReturnType<typeof runde>) => void][]) {
  test(`${name} wirft den Turm um, wer oben ist, fällt weich und ist kurz benommen`, () => {
    const gestuerzt = (): { r: ReturnType<typeof runde>; stufen: ReturnType<typeof baueTurm>; f: ReturnType<typeof figur> } => {
      const r = runde();
      const stufen = baueTurm(r);
      r.handeln(1, { art: 'halten', an: true });
      takte(r, 30);
      stoss(r);
      takte(r, 1);
      return { r, stufen, f: figur(r) };
    };
    const { r, stufen, f } = gestuerzt();
    // Dieselbe Runde noch einmal, nur dass hier niemand laufen will: Kippen schiebt auch Benommene mit, Möbel in der
    // Hand schieben sie beiseite. „Kommt nicht vom Fleck“ heißt also: genauso weit wie ohne Eingabe.
    const still = gestuerzt();
    assert.deepEqual(r.welt.wege.turm, { stufen: [], ort: null, wand: 'rechts', seil: false, fertig: false });
    assert.equal(zahl(r, 'turmFaellt'), 1);
    assert.ok(stufen.every((m) => m.auf === null && (m.inDerHand || m.y === 0)));
    assert.equal(f.y, 0);
    assert.equal(f.ort, 'haus');
    r.handeln(1, { art: 'laufen', x: 1, z: 0 });
    const benommen = Math.floor(TURM_WEG.benommen * TAKT) - 2;
    takte(r, benommen); takte(still.r, benommen);
    assert.deepEqual([f.x, f.z, f.zustand], [still.f.x, still.f.z, 'versteckt'], 'benommen kommt sie nicht vom Fleck');
    const wo = f.x;
    // Das Alien muss dafür hinschauen: Stillstehende im Unscharfen zeigt alien-blick.ts nicht.
    r.welt.alien.blick = { x: f.x, z: f.z };
    r.welt.alien.blickZiel = { x: f.x, z: f.z };
    takte(r, 1);
    assert.ok(r.sichtFuer(0).menschen.some((m) => m.id === f.id), 'und ist trotzdem zu sehen');
    r.welt.alien.kippt = null;
    takte(r, 10);
    assert.ok(f.x > wo, 'danach geht es weiter');
  });
}

test('Umgefallene Möbel liegen frei im Zimmer, keins steckt im anderen', () => {
  const r = runde();
  const stufen = baueTurm(r);
  kippeSofort(r);
  takte(r, 1);
  for (const m of stufen) {
    assert.ok(m.x > 0 && m.x < HAUS.zimmerBreite && m.z > 0 && m.z < 5);
    for (const o of stufen) if (o !== m) assert.ok(Math.hypot(m.x - o.x, m.z - o.z) >= 0.45);
  }
});

test('Das oberste Möbel darf man wieder herunternehmen, das Seil kommt erst mit dem letzten zurück', () => {
  const r = runde();
  const [, b, c] = baueTurm(r);
  const f = figur(r);
  const nimm = (m: typeof b): void => { m!.getragenVon = f.id; f.traegt = m!.id; takte(r, 1); };
  nimm(c);
  assert.equal(r.welt.wege.turm.stufen.length, 2);
  assert.equal(r.welt.wege.turm.fertig, false);
  assert.ok(r.welt.wege.turm.seil);
  assert.ok(r.handeln(1, { art: 'benutzen' }), 'und gleich wieder darauf');
  assert.ok(r.welt.wege.turm.fertig);
  nimm(c);
  c!.getragenVon = null; f.traegt = null; Object.assign(c!, { x: 3, z: 1, y: 0 });
  nimm(b);
  assert.deepEqual(r.welt.wege.turm.stufen, []);
  assert.deepEqual(f.material, ['seil']);
  assert.equal(zahl(r, 'turmFaellt'), 0);
});

test('Wächst das Haus, verliert ein Turm an der rechten Wand den Halt, einer links nicht', () => {
  const links = runde();
  baueTurm(links);
  springe(links, 'tag', 2);
  const zimmer = links.welt.zimmer;
  assert.ok(links.welt.wege.turm.fertig);

  const rechts = runde();
  const f = setze(figur(rechts), 5, 3.8);
  stelleMoebel(rechts.welt, 'kommode', 5.7, 3.8, { viertel: 1 });
  gib(rechts, f, 'hocker');
  assert.ok(rechts.handeln(1, { art: 'benutzen' }));
  assert.equal(rechts.welt.wege.turm.wand, 'rechts');
  springe(rechts, 'tag', 2);
  assert.equal(rechts.welt.wege.turm.stufen.length, zimmer > 1 ? 0 : 2);
});

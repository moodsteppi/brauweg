import assert from 'node:assert/strict';
import test from 'node:test';
import type { Aktion, Phase } from '../src/typen.js';
import { HANDELN, Runde, TAKTFOLGE } from '../src/runde.js';
import { aufDenTisch, entkommen, stelleMoebel } from '../src/welt.js';
import { DT, MENSCH, TAKT, ZEITEN } from '../src/werte.js';
import { runde, sitze, takte } from './hilfe.js';

const GANZ = (4 * ZEITEN.tag + 3 * ZEITEN.nacht) * TAKT;

for (const menschen of [1, 2, 3] as const) {
  // Ohne Bots: Die spielen und beenden die Runde oft früher. Ganze Runden mit Bots prüft bots.test.ts.
  test(`Runde, in der niemand etwas drückt, läuft bis zum Ende (${menschen} Menschen)`, () => {
    const r = runde(menschen, 11);
    const phasen: string[] = [];
    let n = 0;
    while (!r.vorbei && n < 20_000) {
      r.schritt();
      n++;
      if (r.welt.uhr.frisch) phasen.push(`${r.welt.uhr.phase}${r.welt.uhr.tag}/${r.welt.zimmer}`);
    }
    assert.deepEqual(phasen, ['tag1/1', 'nacht1/1', 'tag2/2', 'nacht2/2', 'tag3/3', 'nacht3/3', 'tag4/3', 'ende4/3']);
    assert.ok(Math.abs(n - GANZ) <= 2, `${n} Takte statt ${GANZ}`);
    const stand = JSON.stringify(r.welt);
    r.schritt();
    assert.equal(JSON.stringify(r.welt), stand, 'nach dem Ende steht die Welt still');
    assert.equal(r.sichtFuer(0).ereignisse.filter((e) => e.art === 'ende').length, 1);
  });
}

test('frisch gilt genau einen Takt', () => {
  const r = runde();
  r.schritt();
  assert.equal(r.welt.uhr.frisch, true);
  r.schritt();
  assert.equal(r.welt.uhr.frisch, false);
});

test('Tischflucht: nur wenn beim letzten Gong jemand draußen ist, und höchstens 60 Sekunden', () => {
  const bisZumGong = (): Runde => { const r = runde(2); takte(r, GANZ - 5); aufDenTisch(r.welt, r.welt.menschen[0]!); return r; };
  const phase = (r: Runde): Phase => r.welt.uhr.phase;
  const lang = bisZumGong();
  takte(lang, 10);
  assert.equal(phase(lang), 'tischflucht');
  takte(lang, ZEITEN.tischflucht * TAKT - 10);
  assert.equal(lang.vorbei, false);
  takte(lang, 10);
  assert.equal(lang.vorbei, true);

  const kurz = bisZumGong();
  takte(kurz, 20);
  kurz.welt.menschen[0]!.ort = 'frei';
  takte(kurz, 2);
  assert.equal(phase(kurz), 'ende');
});

test('Steht das Ergebnis fest, ist die Runde im nächsten Takt zu Ende und nennt es', () => {
  const r = runde();
  takte(r, 50);
  r.welt.ergebnis = { sieger: 'menschen', grund: 'entkommen' };
  r.schritt();
  assert.equal(r.vorbei, true);
  const ende = r.sichtFuer(1).ereignisse.find((e) => e.art === 'ende');
  assert.deepEqual(ende?.art === 'ende' && ende.ergebnis, { sieger: 'menschen', grund: 'entkommen' });
});

test('Gleicher Startwert und gleiche Aktionen geben denselben Verlauf', () => {
  const spiele = (startwert: number): string => {
    const r = new Runde({ startwert, sitze: sitze(3, false) });
    const spur: string[] = [];
    for (let i = 0; i < 1200; i++) {
      if (i % 7 === 0) for (const s of [1, 2, 3]) r.handeln(s, { art: 'laufen', x: Math.sin(i * s), z: Math.cos(i + s) });
      if (i % 11 === 0) r.handeln(0, { art: 'blick', x: (i * 3) % 18, z: i % 5 });
      if (i % 13 === 0) r.handeln(0, { art: 'hand', x: i % 18, y: 3, z: i % 5, greift: i % 2 === 0 });
      r.schritt();
      if (i % 100 === 0) spur.push(JSON.stringify(r.welt), JSON.stringify(r.sichtFuer(0)));
    }
    return spur.join('\n');
  };
  assert.equal(spiele(42), spiele(42));
});

test('Jeder Sitz darf nur, was zu seiner Rolle gehört', () => {
  const r = runde();
  r.schritt();
  const vorher = JSON.stringify(r.welt);
  assert.equal(r.handeln(0, { art: 'laufen', x: 1, z: 0 }), false);
  assert.equal(r.handeln(1, { art: 'hand', x: 1, y: 1, z: 1, greift: true }), false);
  assert.equal(r.handeln(9, { art: 'laufen', x: 1, z: 0 }), false);
  assert.equal(JSON.stringify(r.welt), vorher);
});

test('Laufen bewegt nur die eigene Figur, mit genau einem Schritt je Folge', () => {
  const r = runde();
  r.schritt();
  const [a, b] = r.welt.menschen;
  const start = { z: a!.z, bx: b!.x };
  for (let i = 1; i <= 10; i++) { r.handeln(1, { art: 'laufen', x: 0, z: 1, folge: i }); r.schritt(); }
  assert.ok(Math.abs(a!.z - start.z - 10 * MENSCH.tempo * DT) < 1e-6);
  assert.equal(b!.x, start.bx);
  assert.equal(r.sichtFuer(1).ich.ack, 10);
  assert.equal(r.sichtFuer(2).ich.ack, 0);
});

test('Das schlafende Alien bewegt weder Hand noch Blick und greift nicht', () => {
  const r = runde();
  takte(r, ZEITEN.tag * TAKT + 5);
  assert.equal(r.welt.uhr.phase, 'nacht');
  const hand = { ...r.welt.alien.hand };
  r.handeln(0, { art: 'hand', x: 0, y: 0, z: 0, greift: true });
  takte(r, 10);
  assert.deepEqual(r.welt.alien.hand, hand);
  assert.equal(r.welt.alien.greift, false);
});

test('Botwechsel und Trennung lassen die Tasten los', () => {
  const r = runde();
  r.handeln(1, { art: 'laufen', x: 1, z: 0 });
  r.handeln(1, { art: 'halten', an: true });
  takte(r, 3);
  assert.equal(r.welt.menschen[0]!.haelt, true);
  r.setzeBot(1, true);
  r.schritt();
  const x = r.welt.menschen[0]!.x;
  takte(r, 5);
  assert.equal(r.welt.menschen[0]!.x, x);
  assert.equal(r.welt.menschen[0]!.haelt, false);
  assert.equal(r.sichtFuer(0).sitze[1]!.bot, true);
});

test('Besetzung: genau ein Alien und ein bis drei Menschen', () => {
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(2).slice(1) }));
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(2).slice(0, 1) }));
});

test('Alle Regelteile sind angemeldet, und wer handelt, wird gefragt', () => {
  assert.equal(new Set(TAKTFOLGE).size, TAKTFOLGE.length);
  assert.equal(TAKTFOLGE.length, 19, '16 Regelteile, zwei Bots, die Bewegung');
  assert.ok(HANDELN.every((n) => TAKTFOLGE.includes(n)));
  const aktion: Aktion = { art: 'zappeln' };
  assert.equal(runde().handeln(1, aktion), false, 'leere Regelteile wirken nicht');
});

test('Hilfen: Tisch, Kante und Geschenk', () => {
  const r = runde();
  const f = r.welt.menschen[0]!;
  const ball = stelleMoebel(r.welt, 'ball', 3, 2);
  f.traegt = ball.id; ball.getragenVon = 0;
  aufDenTisch(r.welt, f);
  assert.equal(f.ort, 'tisch');
  assert.equal(ball.getragenVon, null, 'Getragenes bleibt im Haus');
  let gemeldet = '';
  entkommen({ welt: r.welt, zahlen: r.zahlen, sitze: r.sitze, zufall: () => 0, melde: (e) => { gemeldet = e.art; }, geraeusch() {} }, f);
  assert.equal(gemeldet, 'entkommen');
  assert.equal(r.sichtFuer(0).entkommen, 1);
});

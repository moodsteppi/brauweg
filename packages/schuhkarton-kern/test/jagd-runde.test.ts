import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { istVerdeckt, raumBei } from '../src/jagd/arena.js';
import * as neu from '../src/jagd/protokoll.js';
import { HANDELN, Runde, TAKTFOLGE } from '../src/jagd/runde.js';
import type { Aktion, Sicht } from '../src/jagd/typen.js';
import { betaeuben, entkommen, versetze } from '../src/jagd/welt.js';
import { DT, RUNDE, TAKT, zahlenFuer } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, sitze, takte } from './jagd-hilfe.js';

test('die Uhr: 240 Sekunden, die letzten 45 sind Endspurt, dann gewinnt das Alien', () => {
  const ende = RUNDE.dauer * TAKT, spurt = (RUNDE.dauer - RUNDE.endspurt) * TAKT;
  assert.deepEqual([ende, spurt], [4800, 3900]);
  const r = runde();
  assert.deepEqual(r.sichtFuer(0).uhr, { phase: 'spiel', rest: 240, dauer: 240 });
  takte(r, spurt - 1);
  assert.equal(r.welt.uhr.phase, 'spiel');
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'endspurt');
  assert.ok(r.welt.uhr.frisch);
  assert.equal(r.welt.uhr.rest, 45);
  takte(r, ende - spurt - 1);
  assert.ok(!r.vorbei);
  assert.equal(r.welt.uhr.rest, 0.05);
  takte(r, 1);
  assert.ok(r.vorbei);
  assert.deepEqual(r.sichtFuer(1).ergebnis, { sieger: 'alien', grund: 'zeitUm' });
  assert.deepEqual(r.sichtFuer(1, 0).ereignisse.map((e) => [e.art, e.um]).filter(([a]) => a === 'endspurt' || a === 'ende'), [['endspurt', 195], ['ende', 240]]);
  takte(r, 50);
  assert.equal(r.welt.takt, ende, 'danach steht die Welt');
  assert.equal(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }), false);
});

test('Besetzung: ein Alien, ein bis drei Menschen; je mehr es sind, desto länger klemmen die Ausgänge', () => {
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(2).slice(1) }));
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(1).slice(0, 1) }));
  assert.throws(() => new Runde({ startwert: 1, sitze: [...sitze(3), ...sitze(1).slice(1)] }));
  const klemmt = [1, 2, 3].map((n) => zahlenFuer(n as 1).klemmt);
  assert.ok(klemmt[0] === 1 && klemmt[1]! > 1 && klemmt[2]! > klemmt[1]!);
  assert.deepEqual(runde(3).sitze.map((s) => s.mensch), [null, 0, 1, 2]);
});

test('jede Kennung in HANDELN gibt es, und kein Regelteil fehlt darin', () => {
  // Diese drei nehmen keine Aktion entgegen: Die Hand führt runde.ts, die anderen beiden hören und zählen nur.
  const teile = TAKTFOLGE.filter((n) => n !== 'bewegung' && !n.startsWith('bot-') && !['alien-hand', 'geraeusch', 'wertung'].includes(n));
  assert.deepEqual([...HANDELN].sort(), [...teile].sort());
  assert.equal(new Set(TAKTFOLGE).size, TAKTFOLGE.length);
  assert.ok(TAKTFOLGE.indexOf('pflicht') < TAKTFOLGE.indexOf('bewegung') && TAKTFOLGE.at(-1) === 'wertung');
});

/** Alle Sitze drücken wild drauflos; ergibt eine Spur der ganzen Runde. */
function wild(r: Runde, startwert: number, n: number, jedes: (r: Runde, i: number) => void = () => {}): string[] {
  const zufall = zufallAus(startwert), spur: string[] = [];
  const zahl = (): number => zufall() * 2 - 1;
  for (let i = 0; i < n; i++) {
    for (const s of r.sitze) {
      if (zufall() < 0.6) continue;
      const w = Math.floor(zufall() * 5);
      const a: Aktion = s.rolle === 'alien'
        ? w === 0 ? { art: 'klopfen' } : { art: 'hand', x: zufall() * 30, z: zufall() * 18, greift: w === 2 }
        : w === 0 ? { art: 'tun' } : w === 1 ? { art: 'zappeln' } : { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.5 };
      r.handeln(s.nr, a);
    }
    r.schritt();
    jedes(r, i);
    if (i % 50 === 0) spur.push(JSON.stringify(r.sitze.map((s) => r.sichtFuer(s.nr))));
  }
  return spur;
}

test('gleicher Startwert und gleiche Aktionen: dieselbe Runde', () => {
  assert.deepEqual(wild(runde(3, 11), 3, 1500), wild(runde(3, 11), 3, 1500));
});

test('Bots halten eine ganze Runde durch, auch mit gewechseltem Sitz', () => {
  const r = runde(3, 4, true);
  takte(r, 200);
  r.setzeBot(1, false);
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false, folge: 1 }));
  r.setzeBot(1, true);
  takte(r, 300);
  assert.equal(r.welt.takt, 500);
});

test('nur wer darf: fremde Rolle, unbekannter Sitz, benommen, entkommen', () => {
  const r = runde();
  const f = r.welt.menschen[0]!;
  assert.equal(r.handeln(0, { art: 'laufen', x: 1, z: 0, springen: false }), false);
  assert.equal(r.handeln(1, { art: 'klopfen' }), false);
  assert.equal(r.handeln(9, { art: 'zappeln' }), false);
  assert.equal(r.handeln(1, { art: 'tun' }), false, 'mitten im Raum gibt es nichts zu tun');
  betaeuben(f, 0.5);
  const x = f.x;
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 9);
  assert.equal(f.x, x);
  takte(r, 5);
  assert.ok(f.x > x, 'gehalten läuft es danach weiter');
  r.ruhen(1);
  const steht = f.x;
  takte(r, 5);
  assert.equal(f.x, steht);
});

test('Handgriffe der Welt: versetzen, entkommen', () => {
  const r = runde(), f = r.welt.menschen[0]!;
  const k = (r as unknown as { nach: { k: Parameters<typeof entkommen>[0] }[] }).nach[0]!.k;
  versetze(f, { x: 14.5, y: 0, z: 6 });
  assert.deepEqual([f.x, f.z, f.id, f.zustand], [14.5, 6, 0, 'steht']);
  entkommen(k, f);
  entkommen(k, f);
  assert.equal(r.sichtFuer(1).ereignisse.filter((e) => e.art === 'entkommen').length, 1);
  assert.deepEqual(r.sichtFuer(0).stand[0], { id: 0, lage: 'frei', faenge: 0 });
  assert.equal(r.sichtFuer(1).ich.figur, null);
  assert.ok(r.sichtFuer(2).menschen.every((m) => m.id !== 0));
  assert.equal(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }), false);
});

// ---------------------------------------------------------------- Sicht

test('nichts Verborgenes rutscht durch: 1.500 wilde Takte, jede Sicht und jedes Ereignis des Aliens geprüft', () => {
  const r = runde(3, 21);
  let nr = 0, verborgen = 0, gesehen = 0;
  wild(r, 9, 1500, () => {
    const s: Sicht = r.sichtFuer(0, nr), raum = raumBei(r.welt.alien.hand.x, r.welt.alien.hand.z);
    nr = r.letztesEreignis;
    for (const m of s.menschen) {
      if (m.imGlas !== null || m.zustand === 'zappelt') continue;
      gesehen++;
      assert.equal(raumBei(m.x, m.z), raum, `Mensch ${m.id} in einem anderen Raum`);
      const f = r.welt.menschen[m.id]!;
      assert.ok(r.welt.zeit < f.aufgescheuchtBis || !istVerdeckt(m.x, m.y, m.z), `Mensch ${m.id} im Versteck`);
    }
    verborgen += 3 - s.menschen.length;
    for (const m of s.menschen) assert.equal(m.geheim, undefined);
  });
  assert.ok(verborgen > 100 && gesehen > 100, `der Test prüft nichts: ${verborgen} ${gesehen}`);
});

test('die Sicht anzusehen verändert nichts, und sie teilt nichts mit der Welt', () => {
  const r = runde(3);
  takte(r, 20);
  const vorher = JSON.stringify(r.welt);
  const s = r.sichtFuer(1);
  s.ich.figur!.x = 99;
  s.menschen[0]!.geheim!.verdeckt = false;
  s.durchgaenge[0]!.zustand = 'zu';
  s.glaeser[0]!.insassen.push(1);
  assert.equal(JSON.stringify(r.welt), vorher);
});

// ---------------------------------------------------------------- Protokoll

test('Protokoll: Fassung 1 war das Spiel mit Tag und Nacht, 2 das Bauen im Schuhkarton; ein Gerät von damals wird abgewiesen', () => {
  assert.equal(neu.PROTOKOLL, 3);
  assert.equal(neu.PFAD, '/ws/schuhkarton');
});

test('leseAktion lässt nur Sauberes durch', () => {
  assert.deepEqual(neu.leseAktion({ art: 'laufen', x: 3, z: 4, springen: true, folge: 2, boese: 1 }), { art: 'laufen', x: 0.6, z: 0.8, springen: true, folge: 2 });
  assert.deepEqual(neu.leseAktion({ art: 'hand', x: 1e9, z: 0, greift: true })?.art, 'hand');
  assert.ok(Object.is((neu.leseAktion({ art: 'laufen', x: -0, z: 1, springen: false }) as { x: number }).x, 0));
  for (const a of [{ art: 'tun' }, { art: 'zappeln' }, { art: 'klopfen' }]) assert.deepEqual(neu.leseAktion(a), a);
  for (const a of [
    null, 1, 'laufen', [], {}, { art: 'fliegen' }, { art: 'laufen', x: NaN, z: 0, springen: false }, { art: 'laufen', x: 0, z: 0 },
    { art: 'laufen', x: 0, z: 0, springen: false, folge: 0 }, { art: 'laufen', x: 0, z: 0, springen: false, folge: 1.5 }, // Das gab es in Fassung 2.
    { art: 'bauen', bauwerk: 'leiter' }, { art: 'kaufen', teil: 'brett' }, { art: 'schuetteln' }, { art: 'hand', x: 1, z: Infinity, greift: true },
  ]) assert.equal(neu.leseAktion(a), null, JSON.stringify(a));
});

test('Sichtsender: erst alles, dann nur Geändertes; das Gerät hat danach dieselbe Sicht', () => {
  const r = runde(), sender = new neu.Sichtsender();
  let da: Sicht | null = null, nr = 0, groesste = 0;
  for (let i = 0; i < 100; i++) {
    r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: i % 20 === 0 });
    r.schritt();
    const s = r.sichtFuer(1, nr);
    nr = r.letztesEreignis;
    const n = JSON.parse(sender.nachricht(s));
    if (i > 0) groesste = Math.max(groesste, JSON.stringify(n).length);
    da = neu.sichtErgaenzen(da, n);
    assert.deepEqual(da, JSON.parse(JSON.stringify(s)));
  }
  assert.ok(groesste < 2500, `${groesste} Zeichen je Takt`);
});

test('jagd/ holt von außen nur den Zufall und hält keinen Zustand auf der Modulebene', () => {
  const wurzel = new URL('../../src/jagd/', import.meta.url);
  const dateien = readdirSync(wurzel, { recursive: true }).map(String).filter((d) => d.endsWith('.ts'));
  assert.ok(dateien.length >= 20, `${dateien.length}`);
  for (const d of dateien) {
    const text = readFileSync(new URL(d.replaceAll('\\', '/'), wurzel), 'utf8');
    const tief = d.split(/[\\/]/).length;
    for (const [, von] of text.matchAll(/from '(\.[^']+)'/g)) {
      const hinaus = von!.split('../').length - 1;
      if (hinaus >= tief) assert.ok(von!.endsWith('/zufall.js'), `${d}: ${von}`);
    }
    assert.ok(!/Math\.random|Date\.now|performance\.now/.test(text), `${d} fragt Uhr oder Würfel`);
    assert.ok(!/^let |^var |^export let /m.test(text), `${d} hält Zustand auf der Modulebene`);
  }
  assert.equal(DT * TAKT, 1);
});

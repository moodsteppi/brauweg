import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { kart } from '../src/adapter.js';
import { type KartPartie, DEFAULT_REGELN, RUNDE_MIN } from '../src/partie.js';

function neu(sitze: number, botSitze: number[] = []): KartPartie {
  return kart.createParty({ config: DEFAULT_REGELN, seats: sitze, rounds: 1, seed: 42, botSeats: botSitze });
}

const runde = (n = 3, je = 60) => ({ zeit: n * je, runden: Array.from({ length: n }, () => je) });

describe('Kart: Start', () => {
  it('geht erst los, wenn alle Menschen bereit sind — Bots zählen nicht', () => {
    let p = neu(4, [2, 3]);
    assert.equal(p.gestartet, false);
    p = kart.act(p, 0, { art: 'bereit' });
    assert.equal(p.gestartet, false);
    p = kart.act(p, 1, { art: 'bereit' });
    assert.equal(p.gestartet, true);
  });

  it('wartet nicht auf einen, der geht, und nach der Schaupause auf niemanden', () => {
    let p = kart.act(neu(3), 0, { art: 'bereit' });
    p = kart.act(p, 1, { art: 'bereit' });
    assert.equal(p.gestartet, false);
    assert.equal(kart.markLeft(p, 2).gestartet, true);
    assert.ok((kart.interludeMs?.(p) ?? 0) > 0);
    assert.equal(kart.advanceInterlude!(p).gestartet, true);
  });

  it('nimmt kein Ziel vor dem Start an', () => {
    assert.throws(() => kart.act(neu(1), 0, { art: 'ziel', ...runde() }));
  });
});

describe('Kart: Ziel', () => {
  const gestartet = (sitze: number, bots: number[] = []) => {
    let p = neu(sitze, bots);
    for (let s = 0; s < sitze; s += 1) if (!bots.includes(s)) p = kart.act(p, s, { art: 'bereit' });
    return p;
  };

  it('prüft die Rundenzeiten', () => {
    const p = gestartet(1);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 3 * (RUNDE_MIN - 1), runden: [RUNDE_MIN - 1, RUNDE_MIN - 1, RUNDE_MIN - 1] }), /Rundenzeit/);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 120, runden: [60, 60] }), /Rundenzahl/);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', zeit: 100, runden: [60, 60, 60] }), /passen nicht/);
    assert.ok(kart.act(p, 0, { art: 'ziel', ...runde() }).ausgang);
  });

  it('nimmt fremde Ziele nur für Bots an, und die erste Meldung zählt', () => {
    let p = gestartet(3, [2]);
    assert.throws(() => kart.act(p, 0, { art: 'ziel', fuer: 1, ...runde() }), /Nur Bots/);
    p = kart.act(p, 0, { art: 'ziel', fuer: 2, ...runde(3, 50) });
    p = kart.act(p, 1, { art: 'ziel', fuer: 2, ...runde(3, 70) });
    assert.equal(p.ziele[2]!.zeit, 150);
  });

  it('steht fest, wenn alle Menschen da sind; nicht angekommene Bots nach der gemeldeten Lage', () => {
    let p = gestartet(4, [2, 3]);
    p = kart.act(p, 1, { art: 'ziel', ...runde(3, 55) });
    assert.equal(p.ausgang, null);
    p = kart.act(p, 0, { art: 'ziel', ...runde(3, 65), rest: [3, 2] });
    assert.deepEqual(p.ausgang?.folge, [1, 0, 3, 2]);
    const st = kart.standings(p);
    assert.deepEqual(st.map((s) => [s.seat, s.place]), [[1, 1], [0, 2], [3, 3], [2, 4]]);
    assert.ok(st[0]!.points > st[1]!.points);
  });

  it('wer aussteigt, landet hinten und hält den Endstand nicht auf', () => {
    let p = gestartet(2);
    p = kart.act(p, 1, { art: 'aufgabe' });
    p = kart.act(p, 0, { art: 'ziel', ...runde() });
    assert.deepEqual(p.ausgang?.folge, [0, 1]);
    assert.equal(kart.standings(p).find((s) => s.seat === 1)?.left, true);
  });

  it('die Startfrist beendet ein schon gestartetes Rennen nicht', () => {
    // Alle waren vor Ablauf der 25 s bereit: Der Ablauf der Frist darf nur sie beenden, nicht das Rennen.
    let p = gestartet(2);
    assert.equal(kart.interludeMs?.(p), 25_000);
    p = kart.advanceInterlude!(p);
    assert.equal(p.ausgang, null);
    assert.equal(p.gestartet, true);
    assert.equal(kart.interludeMs?.(p), 9.5 * 60_000);
  });

  it('schließt nach der Stillstandspause mit dem ab, was vorliegt', () => {
    let p = gestartet(2);
    p = kart.act(p, 0, { art: 'ziel', ...runde() });
    p = kart.advanceInterlude!(p);
    p = kart.advanceInterlude!(p);
    assert.deepEqual(p.ausgang?.folge, [0, 1]);
    assert.equal(kart.interludeMs?.(p), null);
  });

  it('übersteht Speichern und Laden', () => {
    const p = kart.act(gestartet(2), 0, { art: 'ziel', ...runde() });
    assert.deepEqual(kart.deserialize(JSON.parse(JSON.stringify(kart.serialize(p)))), p);
  });
});

describe('Kart: Regelsatz', () => {
  it('kennt die Burghof-Strecke und 1–5 Runden', () => {
    assert.deepEqual(kart.validateConfig(DEFAULT_REGELN, 4, 1), []);
    assert.ok(kart.validateConfig({ strecke: 'mond' }, 4, 1).length > 0);
    assert.ok(kart.validateConfig({ runden: 9 }, 4, 1).length > 0);
    assert.ok(kart.validateConfig(DEFAULT_REGELN, 9, 1).length > 0);
  });
});

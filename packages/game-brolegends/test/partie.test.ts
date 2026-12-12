import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brolegends } from '../src/adapter.js';
import { type BroLegendsPartie, CHAMPION_ZAHL, DEFAULT_REGELN, KILL_ZIEL } from '../src/partie.js';

function neu(botSitze: number[] = []): BroLegendsPartie {
  return brolegends.createParty({ config: DEFAULT_REGELN, seats: 2, rounds: 1, seed: 42, botSeats: botSitze });
}

function gestartet(bots: number[] = []): BroLegendsPartie {
  let p = neu(bots);
  for (let s = 0; s < 2; s += 1) if (!bots.includes(s)) p = brolegends.act(p, s, { art: 'bereit' });
  return p;
}

describe('BroLegends: Start', () => {
  it('geht erst los, wenn beide Menschen bereit sind — ein Bot zählt nicht', () => {
    let p = neu();
    p = brolegends.act(p, 0, { art: 'bereit' });
    assert.equal(p.gestartet, false);
    p = brolegends.act(p, 1, { art: 'bereit' });
    assert.equal(p.gestartet, true);
    assert.equal(brolegends.act(neu([1]), 0, { art: 'bereit' }).gestartet, true);
  });

  it('mit „bereit" meldet jeder seinen Champion; alle sehen ihn, und Unbekanntes wird abgelehnt', () => {
    let p = neu();
    assert.deepEqual(brolegends.viewFor(p, 0).champions, [-1, -1]);
    p = brolegends.act(p, 0, { art: 'bereit', champion: 2 });
    assert.deepEqual(brolegends.viewFor(p, 1).champions, [2, -1]);
    // Ohne Angabe ist es der Pinguin (so melden sich ältere Clients).
    p = brolegends.act(p, 1, { art: 'bereit' });
    assert.deepEqual(brolegends.viewFor(p, 0).champions, [2, 0]);
    assert.throws(() => brolegends.act(neu(), 0, { art: 'bereit', champion: CHAMPION_ZAHL }), /Champion/);
    assert.throws(() => brolegends.act(neu(), 0, { art: 'bereit', champion: 1.5 }), /Champion/);
  });

  it('die Vorauswahl zählt, wenn die Startfrist abläuft, bevor jemand „bereit" drückt', () => {
    let p = neu();
    p = brolegends.act(p, 0, { art: 'wahl', champion: 3 });
    p = brolegends.act(p, 0, { art: 'wahl', champion: 2 });
    assert.deepEqual(brolegends.viewFor(p, 1).champions, [2, -1]);
    // Vorwählen ist nicht „bereit": Es geht noch nicht los.
    assert.deepEqual(p.bereit, []);
    assert.equal(p.gestartet, false);
    assert.throws(() => brolegends.act(p, 1, { art: 'wahl', champion: CHAMPION_ZAHL }), /Champion/);
    // Sitz 1 drückt „bereit": Sein Champion steht fest, eine spätere Vorauswahl ändert ihn nicht mehr.
    p = brolegends.act(p, 1, { art: 'bereit', champion: 1 });
    p = brolegends.act(p, 1, { art: 'wahl', champion: 0 });
    // Die Frist läuft ab: Sitz 0 spielt, was er vorgewählt hatte.
    p = brolegends.advanceInterlude!(p);
    assert.equal(p.gestartet, true);
    assert.deepEqual(brolegends.viewFor(p, 0).champions, [2, 1]);
    // Nach dem Start ändert eine Vorauswahl nichts mehr.
    assert.deepEqual(brolegends.viewFor(brolegends.act(p, 0, { art: 'wahl', champion: 0 }), 0).champions, [2, 1]);
  });

  it('startet nach der Schaupause ohne den Säumigen, und die Startfrist beendet kein laufendes Duell', () => {
    const p = brolegends.act(neu(), 0, { art: 'bereit' });
    assert.ok((brolegends.interludeMs?.(p) ?? 0) > 0);
    assert.equal(brolegends.advanceInterlude!(p).gestartet, true);
    const q = brolegends.advanceInterlude!(gestartet());
    assert.equal(q.ausgang, null);
    assert.equal(q.startFrist, false);
  });
});

describe('BroLegends: Ausgang', () => {
  it('nimmt kein Ende vor dem Start an', () => {
    assert.throws(() => brolegends.act(neu(), 0, { art: 'ende', sieger: 0, kills: [KILL_ZIEL, 0], grund: 'kills' }));
  });

  it('prüft die Form der Meldung', () => {
    const p = gestartet();
    assert.throws(() => brolegends.act(p, 0, { art: 'ende', sieger: 2, kills: [0, 0], grund: 'nexus' }), /Sieger/);
    assert.throws(() => brolegends.act(p, 0, { art: 'ende', sieger: 0, kills: [3, 0], grund: 'kills' }), /genug Kills/);
    assert.throws(() => brolegends.act(p, 0, { art: 'ende', sieger: 0, kills: [99, 0], grund: 'nexus' }), /unglaubhaft/);
  });

  it('die erste Meldung zählt', () => {
    let p = gestartet();
    p = brolegends.act(p, 0, { art: 'ende', sieger: 1, kills: [2, 4], grund: 'nexus' });
    p = brolegends.act(p, 1, { art: 'ende', sieger: 0, kills: [KILL_ZIEL, 0], grund: 'kills' });
    assert.deepEqual(p.ausgang, { sieger: 1, kills: [2, 4], grund: 'nexus' });
    assert.equal(brolegends.isFinished(p), true);
    assert.deepEqual(brolegends.standings(p).map((x) => x.place), [2, 1]);
  });

  it('wer geht, verliert — auch gegen den Bot', () => {
    assert.equal(brolegends.markLeft(gestartet(), 0).ausgang?.sieger, 1);
    assert.equal(brolegends.markLeft(gestartet([1]), 0).ausgang?.sieger, 1);
  });

  it('die Stillstandsfrist endet ohne Sieger', () => {
    const p = brolegends.advanceInterlude!(brolegends.advanceInterlude!(gestartet()));
    assert.equal(p.ausgang?.sieger, null);
    assert.deepEqual(brolegends.standings(p).map((x) => x.place), [1, 1]);
  });
});

describe('BroLegends: 2 gegen 2', () => {
  const vier = (bots: number[] = []): BroLegendsPartie => {
    let p = brolegends.createParty({ config: DEFAULT_REGELN, seats: 4, rounds: 1, seed: 7, botSeats: bots });
    for (let s = 0; s < 4; s += 1) if (!bots.includes(s)) p = brolegends.act(p, s, { art: 'bereit' });
    return p;
  };

  it('nimmt zwei und vier Sitze an, drei nicht', () => {
    assert.deepEqual(brolegends.validateConfig(DEFAULT_REGELN, 4, 1), []);
    assert.equal(brolegends.validateConfig(DEFAULT_REGELN, 3, 1).length, 1);
    assert.equal(vier().gestartet, true);
  });

  it('der Sieger ist ein Team: Sitze 0 und 2 gegen 1 und 3, Kills zählen zusammen', () => {
    const p = vier();
    assert.throws(() => brolegends.act(p, 0, { art: 'ende', sieger: 0, kills: [3, 0, 3, 0], grund: 'kills' }), /genug Kills/);
    assert.throws(() => brolegends.act(p, 0, { art: 'ende', sieger: 2, kills: [0, 0, 0, 0], grund: 'nexus' }), /Sieger/);
    const q = brolegends.act(p, 0, { art: 'ende', sieger: 1, kills: [1, 3, 2, KILL_ZIEL - 3], grund: 'kills' });
    assert.deepEqual(brolegends.standings(q).map((x) => x.place), [2, 1, 2, 1]);
  });

  it('geht ein Mitspieler, läuft es weiter; geht der Letzte eines Teams oder der Gastgeber, gewinnt das andere Team', () => {
    // Sitz 2 geht: Sitz 0 spielt im selben Team weiter.
    const p = brolegends.markLeft(vier(), 2);
    assert.equal(p.ausgang, null);
    assert.equal(brolegends.markLeft(p, 0).ausgang?.sieger, 1);
    // Sitz 1 ist mit einem Bot im Team: Geht er, ist das Team ohne Mensch.
    assert.equal(brolegends.markLeft(vier([3]), 1).ausgang?.sieger, 0);
    // Der Gastgeber (kleinster menschlicher Sitz) geht: Die Welt steht, das andere Team gewinnt.
    assert.equal(brolegends.markLeft(vier(), 0).ausgang?.sieger, 1);
  });
});

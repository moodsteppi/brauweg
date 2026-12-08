import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { brolegends } from '../src/adapter.js';
import { type BroLegendsPartie, DEFAULT_REGELN, KILL_ZIEL } from '../src/partie.js';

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

/**
 * Wen ein Bot spielt, der kommt vor den Menschen dran (`amZug` in partie.ts).
 *
 * Die Plattform plant Botzuege nur fuer den Sitz, den `currentActor` nennt.
 * Bis zum 02.01.2027 war das der kleinste offene Sitz: Ein Bot auf Sitz 1
 * wartete auf den Menschen davor und ging leer aus, wenn vorher die
 * Rundenfrist ablief. Gespielt wird hier deshalb ueber den Adapter und mit
 * denselben Aufrufen wie in runtime/party.ts.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { eiland } from '../src/adapter.js';
import { type EilandPartie, erstellePartie } from '../src/partie.js';
import { DEFAULT_REGELN, RUNDENFRIST_HOECHST_MS } from '../src/regeln.js';

const SAAT = 'deadbeefcafebabe0123456789abcdef';

function tisch(botSeats?: readonly number[]): EilandPartie {
  return eiland.createParty({
    config: DEFAULT_REGELN,
    seats: 2,
    rounds: 1,
    seed: 42,
    seedHex: SAAT,
    ...(botSeats ? { botSeats } : {}),
  });
}

const botZieht = (p: EilandPartie, sitz: number): EilandPartie =>
  eiland.act(p, sitz, eiland.botAction(eiland.viewFor(p, sitz)));

describe('Bots und amZug', () => {
  it('laesst den Bot auf Sitz 1 abgeben, auch wenn der Mensch auf Sitz 0 die Frist verstreichen laesst', () => {
    let p = tisch([1]);
    for (let runde = 1; runde <= 2; runde++) {
      assert.equal(eiland.currentActor(p), 1);
      p = botZieht(p, 1);
      // Danach ist der Mensch der genannte Sitz: Daran haengt, dass die
      // Plattform ihn nach der Frist als abwesend zaehlt.
      assert.equal(eiland.currentActor(p), 0);
      p = eiland.advancePhase!(p);
      assert.equal(p.runde, runde + 1);
      assert.ok(
        p.letzte?.felder.some((f) => (f.gebote[1] ?? 0) > 0),
        `Runde ${runde}: Der Zettel des Bots ist leer`,
      );
    }
  });

  it('wartet auf den Bot, wenn der Mensch zuerst abgibt', () => {
    const p = eiland.act(tisch([1]), 0, { typ: 'plan', felder: [] });
    assert.equal(p.runde, 1);
    assert.equal(eiland.currentActor(p), 1);
    assert.equal(botZieht(p, 1).runde, 2);
  });

  it('nennt auch den Platz eines Gegangenen zuerst, denn ihn spielt ein Bot', () => {
    const p = eiland.markLeft(tisch(), 1);
    assert.equal(eiland.currentActor(p), 1);
    assert.equal(eiland.currentActor(botZieht(p, 1)), 0);
  });

  it('bleibt ohne botSeats bei der Sitzreihenfolge und beim alten Zustand', () => {
    const vorher = erstellePartie(DEFAULT_REGELN, [0, 1], SAAT);
    for (const p of [tisch(), tisch([])]) {
      assert.equal('botSitze' in p, false);
      assert.deepEqual(p, vorher);
      assert.equal(eiland.currentActor(p), 0);
      assert.equal(eiland.currentActor(eiland.act(p, 0, { typ: 'plan', felder: [] })), 1);
    }
  });

  it('behaelt die Bot-Sitze im Snapshot und laedt einen ohne sie', () => {
    const p = tisch([1]);
    const roh = JSON.parse(JSON.stringify(eiland.serialize(p))) as Record<string, unknown>;
    assert.deepEqual(eiland.deserialize(roh), p);
    delete roh['botSitze'];
    const alt = eiland.deserialize(roh);
    assert.equal(eiland.currentActor(alt), 0);
    const weiter = botZieht(eiland.act(alt, 0, { typ: 'plan', felder: [] }), 1);
    assert.equal(weiter.runde, 2);
  });

  it('verraet die Bot-Sitze nicht in der Sicht', () => {
    const p = tisch([1]);
    assert.equal('botSitze' in eiland.viewFor(p, 0), false);
    assert.equal('botSitze' in eiland.spectatorView!(p), false);
  });

  it('haelt die Zugzeit ueber jeder erlaubten Rundenfrist', () => {
    assert.ok(DEFAULT_REGELN.rundenMs <= RUNDENFRIST_HOECHST_MS);
    assert.ok(eiland.meta.zugzeitMs! > RUNDENFRIST_HOECHST_MS);
  });
});

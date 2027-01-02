/**
 * Die Auffuell-Bots kommen vor den Menschen dran (`amZug` in partie.ts).
 *
 * Die Plattform plant Botzuege nur fuer den Sitz, den `currentActor` nennt.
 * Bis zum 02.01.2027 war das der kleinste offene Sitz, auch wenn dort ein
 * Mensch sass, der nie "Bereit" tippte: Die Bots dahinter kauften dann bis zum
 * Ende der Ladenfrist nichts. Gespielt wird hier deshalb ueber den Adapter und
 * mit denselben Aufrufen wie in runtime/party.ts.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { tafelrunde } from '../src/adapter.js';
import { type TafelrundePartie, brettBelegung, erstellePartie } from '../src/partie.js';
import { DEFAULT_REGELN } from '../src/regeln.js';

const SAAT = 'deadbeefcafebabe0123456789abcdef';

function tisch(botSeats?: readonly number[]): TafelrundePartie {
  return tafelrunde.createParty({
    config: DEFAULT_REGELN,
    seats: 4,
    rounds: 1,
    seed: 42,
    seedHex: SAAT,
    ...(botSeats ? { botSeats } : {}),
  });
}

/**
 * Laesst die Bots ziehen, solange die Plattform sie dran naehme: bis ein
 * Mensch genannt wird oder die Vorbereitung endet. Liefert auch, in welcher
 * Reihenfolge die Sitze genannt wurden (ohne Wiederholungen).
 */
function botsZiehen(start: TafelrundePartie, bots: readonly number[]) {
  let p = start;
  const genannt: number[] = [];
  for (let i = 0; i < 500; i++) {
    const sitz = tafelrunde.currentActor(p);
    if (sitz === null) return { p, genannt };
    if (genannt.at(-1) !== sitz) genannt.push(sitz);
    if (!bots.includes(sitz)) return { p, genannt };
    p = tafelrunde.act(p, sitz, tafelrunde.botAction(tafelrunde.viewFor(p, sitz)));
  }
  return assert.fail('Die Bots werden nicht fertig');
}

const bereit = (p: TafelrundePartie, sitz: number) => tafelrunde.act(p, sitz, { typ: 'bereit' });

describe('Auffuell-Bots und amZug', () => {
  it('laesst die Bots kaufen, auch wenn der Mensch auf Sitz 0 nie Bereit tippt', () => {
    const bots = [1, 2, 3];
    let p = tisch(bots);
    for (let runde = 1; runde <= 2; runde++) {
      p = botsZiehen(p, bots).p;
      // Der Mensch ist wieder der genannte Sitz: Daran haengt, dass die
      // Plattform ihn nach der Frist als abwesend zaehlt.
      assert.equal(tafelrunde.currentActor(p), 0);
      p = tafelrunde.advancePhase!(p);
      assert.equal(p.phase, 'kampf');
      for (const bot of bots) {
        assert.ok(brettBelegung(p.heere[bot]!) > 0, `Runde ${runde}: Bot ${bot} hat ein leeres Brett`);
      }
      p = tafelrunde.advanceInterlude!(p);
    }
  });

  it('nennt erst alle Bots, dann den Menschen dazwischen', () => {
    const { p, genannt } = botsZiehen(tisch([0, 1, 3]), [0, 1, 3]);
    assert.deepEqual(genannt, [0, 1, 3, 2]);
    assert.equal(tafelrunde.currentActor(bereit(p, 2)), null);
  });

  it('ueberspringt einen Menschen, der den Tisch verlassen hat', () => {
    const start = tafelrunde.markLeft(tisch([2, 3]), 0);
    const { p, genannt } = botsZiehen(start, [2, 3]);
    assert.deepEqual(genannt, [2, 3, 1]);
    // Auf den Verlassenen wartet niemand: Mit dem letzten Menschen geht es los.
    assert.equal(bereit(p, 1).phase, 'kampf');
  });

  it('bleibt ohne botSeats bei der Sitzreihenfolge und beim alten Zustand', () => {
    const vorher = erstellePartie(DEFAULT_REGELN, [0, 1, 2, 3], SAAT);
    for (const p of [tisch(), tisch([])]) {
      assert.equal('botSitze' in p, false);
      assert.deepEqual(p, vorher);
    }
    let p = tisch();
    for (const sitz of [0, 1, 2, 3]) {
      assert.equal(tafelrunde.currentActor(p), sitz);
      p = bereit(p, sitz);
    }
    assert.equal(tafelrunde.currentActor(p), null);
  });

  it('behaelt die Bot-Sitze im Snapshot', () => {
    const p = tisch([1, 2, 3]);
    const geladen = tafelrunde.deserialize(JSON.parse(JSON.stringify(tafelrunde.serialize(p))));
    assert.deepEqual(geladen, p);
    assert.equal(tafelrunde.currentActor(geladen), 1);
  });

  it('laedt einen Snapshot ohne das Feld und spielt ihn weiter', () => {
    const roh = JSON.parse(JSON.stringify(tafelrunde.serialize(tisch([1, 2, 3])))) as Record<string, unknown>;
    delete roh.botSitze;
    let p = tafelrunde.deserialize(roh);
    assert.equal(tafelrunde.currentActor(p), 0);
    p = botsZiehen(bereit(p, 0), [1, 2, 3]).p;
    assert.equal(p.phase, 'kampf');
    assert.equal(tafelrunde.advanceInterlude!(p).runde, 2);
  });

  it('verraet die Bot-Sitze nicht in der Sicht', () => {
    const p = tisch([1, 2, 3]);
    assert.equal('botSitze' in tafelrunde.viewFor(p, 0), false);
    assert.equal('botSitze' in tafelrunde.spectatorView!(p), false);
  });
});

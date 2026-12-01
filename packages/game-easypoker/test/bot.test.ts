/**
 * Der rechnende Bot (ab Stufe Standard): Gewinnchance gegen bekannte Werte,
 * und alle Stufen spielen ganze Partien regelkonform durch.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easypoker } from '../src/adapter.js';
import { botZug, gewinnchance } from '../src/bot.js';
import { erstelleBlatt, karteAusSchluessel } from '../src/karten.js';
import { DEFAULT_REGELN } from '../src/regeln.js';
import type { EasyPokerSicht } from '../src/sicht.js';

const blatt = erstelleBlatt();
const k = (s: string) => {
  const roh = karteAusSchluessel(s);
  return blatt.find((c) => c.farbe === roh.farbe && c.wert === roh.wert)!;
};

function sicht(meine: string[], brett: string[], gegner: number): EasyPokerSicht {
  return {
    dran: 0,
    meineKarten: meine.map(k),
    brett: brett.map(k),
    fremdeKarten: {},
    imSpiel: Array.from({ length: gegner + 1 }, (_x, i) => i),
  } as unknown as EasyPokerSicht;
}

test('Gewinnchance: Asse heads-up vor dem Flop um 85 %, Royal Flush sicher', () => {
  const asse = gewinnchance(sicht(['SA', 'HA'], [], 1), 4000);
  assert.ok(asse > 0.8 && asse < 0.9, `Asse: ${asse}`);
  const royal = gewinnchance(sicht(['SA', 'SK'], ['SQ', 'SJ', 'ST'], 3), 500);
  assert.equal(royal, 1);
  const schwach = gewinnchance(sicht(['C2', 'D7'], [], 5), 2000);
  assert.ok(schwach < 0.15, `Zwei-Sieben gegen fuenf: ${schwach}`);
});

test('Alle Stufen spielen ganze Partien regelkonform', () => {
  for (const stufe of ['anfaenger', 'standard', 'experte', 'genie'] as const) {
    let partie = easypoker.createParty({ config: DEFAULT_REGELN, seats: 3, rounds: 6, seed: 4242 });
    for (let i = 0; i < 5000 && !easypoker.isFinished(partie); i++) {
      const sitz = easypoker.currentActor(partie);
      if (sitz === null) {
        partie = easypoker.advanceInterlude!(partie);
        continue;
      }
      const aktion = botZug(easypoker.viewFor(partie, sitz) as EasyPokerSicht, stufe);
      partie = easypoker.act(partie, sitz, aktion);
    }
    assert.ok(easypoker.isFinished(partie), `${stufe}: Partie endet nicht`);
  }
});

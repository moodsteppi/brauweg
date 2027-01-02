import { test } from 'node:test';
import assert from 'node:assert/strict';

import { skat } from '../src/adapter.js';
import type { PartyState } from '../src/party.js';
import type { PlayerView } from '../src/round.js';
import { makeRuleSet } from '../src/ruleset.js';

/** Felder, die nur dem eigenen Sitz gehoeren. Zuschauer bekommen sie leer. */
const EIGENE = ['hand', 'legal', 'gedrueckt', 'reizHilfe', 'meinePatrouillen', 'aktionen'] as const;

/** Alle Staende einer Gabe bis zur Phase `bis`: Sitz 0 gewinnt das Reizen und nimmt den Skat auf. */
function staende(seed: number, bis: 'ansage' | 'vorbei'): PartyState[] {
  const config = makeRuleSet({ rounds: 3, patrouillen: true });
  let party = skat.createParty({ config, seats: 3, rounds: 3, seed });
  const alle = [party];
  while (party.current!.phase !== bis) {
    assert.ok(alle.length < 200, 'die Gabe kommt zum Ende');
    const dran = skat.currentActor(party)!;
    const runde = party.current!;
    if (runde.phase === 'reizen') party = skat.act(party, dran, dran === 0 ? { type: 'reizWeiter' } : { type: 'reizWeg' });
    else if (runde.phase === 'skat') party = skat.act(party, dran, { type: 'skatNehmen' });
    else party = skat.act(party, dran, skat.botAction(skat.viewFor(party, dran)));
    alle.push(party);
  }
  return alle;
}

test('Zuschauer sehen in keiner Phase, was nur einem Sitz gehoert', () => {
  const phasen = new Set<string>();
  const gefuellt = new Set<string>();
  const pruefe = (stand: readonly PartyState[]): void => {
    for (const party of stand) {
      const eigen: PlayerView = skat.viewFor(party, 0).round!;
      const fremd: PlayerView = skat.spectatorView(party).round!;
      phasen.add(eigen.phase);
      for (const feld of EIGENE) {
        if (eigen[feld].length > 0) gefuellt.add(feld);
        assert.deepEqual(fremd[feld], [], `${feld} in der Phase ${eigen.phase}`);
      }
      assert.equal(fremd.ouvertHand, null);
      assert.equal(fremd.isMyTurn, false);
      // Was alle sehen, bleibt stehen.
      assert.deepEqual(fremd.trick, eigen.trick);
      assert.deepEqual(fremd.handCounts, eigen.handCounts);
    }
  };
  for (const seed of [1, 2, 3]) pruefe(staende(seed, 'vorbei'));
  // Eine Patrouille hat nicht jede Hand: weiter geben, bis Sitz 0 eine ansagen kann.
  for (let seed = 4; seed <= 300 && !gefuellt.has('meinePatrouillen'); seed++) pruefe(staende(seed, 'ansage'));

  for (const phase of ['reizen', 'skat', 'druecken', 'ansage', 'stich', 'vorbei']) {
    assert.ok(phasen.has(phase), `die Phase ${phase} kam vor`);
  }
  // Gegenprobe: Der Sitz selbst hatte in jedem dieser Felder etwas stehen.
  assert.deepEqual([...gefuellt].sort(), [...EIGENE].sort());
});

test('Auch eine offene Hand bei Ouvert sehen nur die beiden Gegner', () => {
  let party = skat.createParty({ config: makeRuleSet({ rounds: 3 }), seats: 3, rounds: 3, seed: 1 });
  // Sitz 1 ist Vorhand: Die anderen passen, er nimmt an und spielt aus der Hand.
  while (party.current!.phase === 'reizen') {
    const dran = skat.currentActor(party)!;
    party = skat.act(party, dran, dran === 1 ? { type: 'reizWeiter' } : { type: 'reizWeg' });
  }
  party = skat.act(party, 1, { type: 'handSpielen' });
  party = skat.act(party, 1, { type: 'ansage', spiel: 'null', ouvert: true });
  assert.equal(skat.viewFor(party, 0).round!.ouvertHand?.length, 10);
  assert.equal(skat.spectatorView(party).round!.ouvertHand, null);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { skat } from '../src/adapter.js';
import type { PartyState } from '../src/party.js';
import { makeRuleSet } from '../src/ruleset.js';

/** Spielt mit Bots bis zur Abrechnung der laufenden Gabe. */
function zuEnde(party: PartyState): PartyState {
  for (let i = 0; skat.interludeMs!(party) === null; i++) {
    assert.ok(i < 300, 'die Gabe kommt zum Ende');
    const dran = skat.currentActor(party)!;
    party = skat.act(party, dran, skat.botAction(skat.viewFor(party, dran)));
  }
  return party;
}

/** Erste Gabe abgerechnet: Sitz 0 hat seinen Grand gegen ein Kontra verloren, die zweite ist Bock. */
function nachVerlorenemKontra(): PartyState {
  const config = makeRuleSet({ rounds: 3, bock: true });
  for (let seed = 1; seed <= 100; seed++) {
    let party = skat.createParty({ config, seats: 3, rounds: 3, seed });
    while (party.current!.phase === 'reizen') {
      const dran = skat.currentActor(party)!;
      party = skat.act(party, dran, dran === 0 ? { type: 'reizWeiter' } : { type: 'reizWeg' });
    }
    party = skat.act(party, 0, { type: 'skatNehmen' });
    const weg = party.current!.hands[0]!.slice(0, 2).map((c) => c.id);
    party = skat.act(party, 0, { type: 'druecken', cards: weg });
    party = skat.act(party, 0, { type: 'ansage', spiel: 'grand' });
    party = zuEnde(skat.act(party, 1, { type: 'kontra' }));
    if (!party.history[0]!.result.gewonnen) return party;
  }
  throw new Error('Kein Seed mit verlorenem Kontra-Spiel');
}

test('In der Zwischenpause nennt die Sicht die beendete Gabe mit Bock und Punkten', () => {
  const nach1 = nachVerlorenemKontra();
  const sicht1 = skat.viewFor(nach1, 0);
  // Der Zaehler steht schon auf der naechsten Gabe, und die ist Bock.
  assert.equal(sicht1.roundIndex, 1);
  assert.equal(sicht1.bock, 2);
  assert.deepEqual(sicht1.beendet, { nummer: 1, bock: 1, punkte: nach1.history[0]!.punkte });
  assert.deepEqual(skat.spectatorView(nach1).beendet, sicht1.beendet);

  const gabe2 = skat.advanceInterlude!(nach1);
  assert.equal(skat.viewFor(gabe2, 0).beendet, null, 'waehrend der Gabe liegt keine Abrechnung');
  assert.equal(skat.viewFor(gabe2, 0).bock, 2);

  const sicht2 = skat.viewFor(zuEnde(gabe2), 0);
  assert.equal(sicht2.beendet!.nummer, 2);
  assert.equal(sicht2.beendet!.bock, 2);
  assert.ok([0, 1, 2].some((s) => sicht2.beendet!.punkte[s] !== 0), 'es ging um Punkte');
  for (const s of [0, 1, 2]) {
    assert.equal(sicht2.beendet!.punkte[s], sicht2.round!.result!.punkte[s]! * 2, 'der Bock verdoppelt');
    assert.equal(sicht2.scores[s], sicht1.scores[s]! + sicht2.beendet!.punkte[s]!, 'genau das floss ins Konto');
  }
});

test('Nach der letzten Gabe bleibt ihre Nummer stehen', () => {
  let party = skat.createParty({ config: makeRuleSet({ rounds: 3 }), seats: 3, rounds: 3, seed: 11 });
  for (const nummer of [1, 2, 3]) {
    party = zuEnde(party);
    assert.equal(skat.viewFor(party, 0).beendet!.nummer, nummer);
    party = skat.advanceInterlude!(party);
  }
  assert.equal(party.finished, true);
  assert.equal(skat.viewFor(party, 0).beendet, null);
});

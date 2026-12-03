import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createDeck, isTrump, legalCards, sumAugen, winningIndex } from '../src/index.js';
import { LEKTIONEN, UEBUNGS_LEKTION, lektionVon } from '../src/lernen.js';

/*
 * Der Skat-Lernpfad (Robin, 03.12.2026). Die Antworten rechnet die Engine
 * aus — hier steht, dass dabei immer eine echte Aufgabe herauskommt, und dass
 * die Karten echte Karten des Blatts sind (die Kennung zeigt der Client an).
 */

const BLATT = createDeck();
const echt = (c: { id: number; suit: string; rank: string }): boolean => {
  const k = BLATT[c.id];
  return k !== undefined && k.suit === c.suit && k.rank === c.rank;
};

describe('Skat-Lernpfad', () => {
  it('hat eindeutige Kennungen, die der Server annimmt', () => {
    const ids = LEKTIONEN.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z][a-z-]{1,39}$/);
    assert.equal(lektionVon('trumpf')?.titel, 'Buben & Trumpf');
    assert.equal(lektionVon('gibtsnicht'), null);
  });

  it('endet mit genau einer Uebungsrunde', () => {
    assert.equal(LEKTIONEN.filter((l) => l.uebung).length, 1);
    assert.equal(LEKTIONEN.at(-1)!.id, UEBUNGS_LEKTION);
  });

  it('zeigt nur echte Karten, jede hoechstens einmal je Schritt', () => {
    for (const lektion of LEKTIONEN) {
      for (const schritt of lektion.schritte) {
        const alle = [
          ...('karten' in schritt ? (schritt.karten ?? []) : []),
          ...('hand' in schritt ? schritt.hand : []),
          ...('stich' in schritt ? (schritt.stich ?? []).map((g) => g.karte) : []),
        ];
        const wo = `${lektion.id} / ${schritt.titel}`;
        for (const c of alle) assert.ok(echt(c), `${wo}: ${JSON.stringify(c)}`);
        assert.equal(new Set(alle.map((c) => c.id)).size, alle.length, `${wo}: doppelte Karte`);
      }
    }
  });

  it('stellt jede Frage mit verschiedenen Antworten und einer gueltigen richtigen', () => {
    for (const lektion of LEKTIONEN) {
      assert.ok(lektion.schritte.length > 0, lektion.id);
      for (const schritt of lektion.schritte) {
        const wo = `${lektion.id} / ${schritt.titel}`;
        if (schritt.art === 'waehlen') {
          assert.ok(schritt.richtig.length > 0, wo);
          for (const id of schritt.richtig) assert.ok(schritt.hand.some((c) => c.id === id), wo);
          // Wer nur eine antippen darf, braucht genau eine richtige.
          if (!schritt.alle) assert.ok(schritt.richtig.length >= 1, wo);
          assert.ok(schritt.richtig.length < schritt.hand.length, `${wo}: alles waere richtig`);
          continue;
        }
        if (schritt.art !== 'frage') continue;
        assert.ok(schritt.antworten.length >= 2, wo);
        assert.equal(new Set(schritt.antworten).size, schritt.antworten.length, `${wo}: doppelte Antwort`);
        assert.ok(schritt.richtig >= 0 && schritt.richtig < schritt.antworten.length, wo);
        assert.ok(!schritt.antworten.some((a) => /NaN|undefined|null|-\d/.test(a)), `${wo}: ${schritt.antworten.join(' | ')}`);
      }
    }
  });

  it('rechnet die Antworten mit der Engine', () => {
    const fragen = LEKTIONEN.flatMap((l) => l.schritte).flatMap((s) => (s.art === 'frage' ? [s] : []));
    const antwort = (titel: string): string => {
      const f = fragen.find((s) => s.titel === titel)!;
      return f.antworten[f.richtig]!;
    };
    assert.equal(antwort('Gewinnen'), String(sumAugen(BLATT) / 2 + 1));
    assert.equal(antwort('Wie viele Trümpfe?'), String(BLATT.filter((c) => isTrump(c, { kind: 'suit', trump: 'H' })).length));
    assert.equal(antwort('Grand'), String(BLATT.filter((c) => isTrump(c, { kind: 'grand' })).length));
    assert.equal(antwort('Mit einem'), '20'); // Herz 10 × (mit 1 + Spiel)
    assert.equal(antwort('Ohne drei'), '44'); // Pik 11 × (ohne 3 + Spiel)
    assert.equal(antwort('Das erste Gebot'), '18');
    assert.equal(antwort('Nicht überreizen'), 'Nein, passen');
  });

  it('laesst im Bedienen-Schritt den Buben nicht als Pik gelten', () => {
    const schritt = lektionVon('bedienen')!.schritte.find((s) => s.art === 'waehlen' && s.alle)!;
    assert.ok(schritt.art === 'waehlen');
    const bube = schritt.hand.find((c) => c.rank === 'J')!;
    assert.ok(!schritt.richtig.includes(bube.id));
    assert.deepEqual(
      [...schritt.richtig].sort(),
      legalCards(schritt.hand, schritt.stich.map((g) => g.karte), { kind: 'suit', trump: 'C' }).map((c) => c.id).sort(),
    );
    assert.equal(winningIndex([...schritt.stich.map((g) => g.karte), bube], { kind: 'suit', trump: 'C' }), 1);
  });

  it('verteilt die richtige Antwort ueber die Stellen', () => {
    const stellen = new Set(
      LEKTIONEN.flatMap((l) => l.schritte).flatMap((s) => (s.art === 'frage' ? [s.richtig] : [])),
    );
    assert.ok(stellen.size >= 3, [...stellen].join(','));
  });
});

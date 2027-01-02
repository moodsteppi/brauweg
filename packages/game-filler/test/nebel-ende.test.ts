import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { botZug } from '../src/bot.js';
import { type FillerPartie, erstellePartie, fuehreAus } from '../src/partie.js';
import { DEFAULT_REGELN } from '../src/regeln.js';
import { sichtFuer, zuschauerSicht } from '../src/sicht.js';

/*
 * Im Nebel sieht jeder nur sein Gebiet und dessen Rand — bis die Partie zu
 * Ende ist. Dann liegt das ganze Brett offen, fuer beide und fuer Zuschauer.
 */

const NEBEL = { ...DEFAULT_REGELN, variante: 'nebel' } as const;

function neu(saat: number): FillerPartie {
  return erstellePartie(NEBEL, [0, 1], saat);
}

function allesOffen(partie: FillerPartie): void {
  for (const sicht of [sichtFuer(partie, 0), sichtFuer(partie, 1), zuschauerSicht(partie)]) {
    assert.deepEqual([...sicht.feld], [...partie.feld]);
    assert.deepEqual([...sicht.besitzer], [...partie.besitzer]);
  }
}

describe('Nebel am Ende der Partie', () => {
  it('faellt, wenn jemand aufgibt', () => {
    const laeuft = neu(1);
    // Gegenprobe: Vorher verbirgt jede Sicht etwas.
    for (const sicht of [sichtFuer(laeuft, 0), sichtFuer(laeuft, 1), zuschauerSicht(laeuft)]) {
      assert.ok(sicht.feld.includes(null));
    }
    const ende = fuehreAus(laeuft, 0, { typ: 'aufgeben' });
    assert.equal(ende.fertig, true);
    allesOffen(ende);
  });

  it('faellt nach einer ausgespielten Partie, und keinen Zug frueher', () => {
    for (const saat of [1, 2, 3]) {
      let partie = neu(saat);
      let zuege = 0;
      while (!partie.fertig && zuege++ < 600) {
        assert.ok(sichtFuer(partie, 0).besitzer.includes(null), `Saat ${saat}, Zug ${partie.zug}`);
        partie = fuehreAus(partie, partie.dran, botZug(sichtFuer(partie, partie.dran)));
      }
      assert.equal(partie.fertig, true);
      allesOffen(partie);
    }
  });
});

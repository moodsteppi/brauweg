import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_REGELN, istEinheitId, pruefeRegeln } from '../src/index.js';
import { LEKTIONEN, UEBUNGS_LEKTION, UEBUNGS_REGELN, lektionVon } from '../src/lernen.js';

/*
 * Der Lernpfad der Tafelrunde (Robin, 03.12.2026). Die Antworten rechnet die
 * Engine aus — hier steht, dass dabei immer eine echte Frage herauskommt.
 */

describe('Tafelrunde-Lernpfad', () => {
  it('hat eindeutige Kennungen, die der Server annimmt', () => {
    const ids = LEKTIONEN.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z][a-z-]{1,39}$/);
    assert.equal(lektionVon('ziel')?.titel, 'Worum es geht');
    assert.equal(lektionVon('gibtsnicht'), null);
  });

  it('endet mit genau einer Uebungspartie', () => {
    assert.equal(LEKTIONEN.filter((l) => l.uebung).length, 1);
    assert.equal(LEKTIONEN.at(-1)!.id, UEBUNGS_LEKTION);
  });

  it('stellt jede Frage mit verschiedenen Antworten und einer gueltigen richtigen', () => {
    for (const lektion of LEKTIONEN) {
      assert.ok(lektion.schritte.length > 0, lektion.id);
      for (const schritt of lektion.schritte) {
        for (const id of schritt.einheiten ?? []) assert.ok(istEinheitId(id), `${lektion.id}: ${id}`);
        if (schritt.art !== 'frage') continue;
        const wo = `${lektion.id} / ${schritt.titel}`;
        assert.ok(schritt.antworten.length >= 3, wo);
        assert.equal(new Set(schritt.antworten).size, schritt.antworten.length, `${wo}: doppelte Antwort`);
        assert.ok(schritt.richtig >= 0 && schritt.richtig < schritt.antworten.length, wo);
        assert.ok(!schritt.antworten.some((a) => /NaN|undefined|-\d/.test(a)), `${wo}: ${schritt.antworten.join(' | ')}`);
      }
    }
  });

  it('setzt die Zahlen der Regeln ein, statt sie abzuschreiben', () => {
    const leben = lektionVon('ziel')!.schritte.find((s) => s.art === 'frage')!;
    assert.equal(leben.art === 'frage' && leben.antworten[leben.richtig], String(DEFAULT_REGELN.startLeben));
  });

  it('verteilt die richtige Antwort ueber die Stellen', () => {
    const stellen = new Set(
      LEKTIONEN.flatMap((l) => l.schritte).flatMap((s) => (s.art === 'frage' ? [s.richtig] : [])),
    );
    assert.ok(stellen.size >= 3, [...stellen].join(','));
  });

  it('hat einen Uebungsregelsatz, den das Modul annimmt', () => {
    assert.deepEqual(pruefeRegeln(UEBUNGS_REGELN), []);
  });
});

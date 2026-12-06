/**
 * Welche Stufe ein Tisch bekommt, für den niemand eine gewählt hat
 * (tables/service.ts, `vorgabeBotStufe`): Gruppe, Mehrkampf, Quick-Play und
 * Hausrunden bauen Tische ohne Stufenwahl.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { vorgabeBotStufe } from '../src/tables/service.js';

test('rechnende Kartenspiele starten ohne Wahl auf Genie, die übrigen auf der Plattform-Vorgabe', () => {
  for (const spiel of ['doppelkopf', 'skat', 'wizard', 'cambio', 'bauernskat'] as const) {
    assert.equal(vorgabeBotStufe(spiel), 'genie', spiel);
  }
  // Mememory und Tafelrunde haben eigene Stufenregeln; dort bliebe Genie
  // ohne Absprache eine stille Regeländerung.
  for (const spiel of ['mememory', 'tafelrunde', 'golf', 'brochess'] as const) {
    assert.equal(vorgabeBotStufe(spiel), 'standard', spiel);
  }
});

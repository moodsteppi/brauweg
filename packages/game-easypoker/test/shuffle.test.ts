import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easypoker } from '../src/adapter.js';
import { kartenSchluessel } from '../src/karten.js';
import {
  MISCHEN_MS,
  type EasyPokerPartie,
  amZug,
  beendePause,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  pauseDauerMs,
  sitzeVon,
} from '../src/partie.js';
import { DEFAULT_REGELN } from '../src/regeln.js';
import { sichtFuer } from '../src/sicht.js';

const SHUFFLE = { ...DEFAULT_REGELN, modus: 'shuffle' as const };

function handkarten(p: EasyPokerPartie): string[] {
  return sitzeVon(p).flatMap((s) => (p.hand[s] ?? []).map(kartenSchluessel)).sort();
}

test('Shuffle: erst ansehen — vor dem Mischen wird nicht gesetzt, niemand ist am Zug', () => {
  const p = erstellePartie(SHUFFLE, [0, 1, 2], 4, 6);
  assert.equal(p.strasse, 'mischen');
  assert.equal(amZug(p), null, 'die Plattform haelt eine Schaupause, keinen Zug');
  for (const s of sitzeVon(p)) assert.deepEqual(erlaubteZuege(p, s), [{ typ: 'weiter' }]);
  assert.throws(() => fuehreAus(p, 0, { typ: 'setzen', betrag: 20 }));
  assert.throws(() => fuehreAus(p, 0, { typ: 'passen' }));
  assert.equal(sichtFuer(p, 0).meineKarten.length, 2, 'die eigenen Karten sind zu sehen');
});

test('Shuffle: nach dem Mischen dieselben 2×N Karten — keine weg, keine doppelt', () => {
  for (const saat of [1, 2, 3, 4, 5, 'f00df00df00df00df00df00df00df00d']) {
    const vorher = erstellePartie(SHUFFLE, [0, 1, 2, 3, 4], saat, 5);
    let p = vorher;
    for (const s of sitzeVon(p)) p = fuehreAus(p, s, { typ: 'weiter' });
    assert.equal(p.strasse, 'preflop');
    assert.equal(p.gemischt, true);
    assert.deepEqual(handkarten(p), handkarten(vorher));
    assert.equal(new Set(handkarten(p)).size, 10);
    for (const s of sitzeVon(p)) assert.equal(p.hand[s]!.length, 2);
  }
});

test('Shuffle: Frist von 10 Sekunden — danach wird auch ohne „Weiter" gemischt', () => {
  let p = erstellePartie(SHUFFLE, [0, 1, 2], 8, 6);
  assert.equal(MISCHEN_MS, 10_000);
  assert.equal(pauseDauerMs(p), 10_000);
  assert.equal(easypoker.interludeMs!(p), 10_000);
  p = fuehreAus(p, 1, { typ: 'weiter' });
  assert.equal(p.strasse, 'mischen', 'einer allein reicht nicht');
  assert.deepEqual(erlaubteZuege(p, 1), [], 'zweimal Weiter gibt es nicht');
  // Die Plattform ruft nach Ablauf der Frist advanceInterlude.
  p = easypoker.advanceInterlude!(p);
  assert.equal(p.strasse, 'preflop');
  assert.equal(pauseDauerMs(p), null);
  assert.notEqual(amZug(p), null, 'jetzt wird gesetzt');
});

test('Shuffle-Poker mit Bots zu sechst bis zum Ende: Jetons bleiben erhalten', () => {
  for (const saat of [1, 2, 3]) {
    let p = erstellePartie(SHUFFLE, [0, 1, 2, 3, 4, 5], saat, 12);
    let schritte = 0;
    while (!p.fertig && schritte++ < 8000) {
      if (p.strasse === 'mischen') {
        // Wie die Plattform in der Schaupause: Bots tippen Weiter.
        const s = sitzeVon(p).find((x) => erlaubteZuege(p, x).length > 0)!;
        p = fuehreAus(p, s, easypoker.botAction!(sichtFuer(p, s), 'genie'));
        continue;
      }
      if (p.ergebnis) {
        p = beendePause(p);
        continue;
      }
      const sitz = amZug(p)!;
      p = fuehreAus(p, sitz, easypoker.botAction!(sichtFuer(p, sitz), 'genie'));
      const summe = sitzeVon(p).reduce((s, x) => s + (p.jetons[x] ?? 0) + (p.einsatz[x] ?? 0), 0) + p.topf;
      assert.equal(summe, 1200);
    }
    assert.ok(p.fertig);
  }
});

/**
 * Die Quizpfade (Bauernskat, Poker und seit dem 06.12.2026 Zauberer, Cambio,
 * Mau-Mau, Schwimmen, Golf, Kegeln) sind von Hand geschrieben. Ein Tippfehler
 * im Index der richtigen Antwort machte eine Frage unlösbar, ohne dass es
 * irgendwo auffiele — deshalb hier jede Frage einmal durchgezählt.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bauernskat, easypoker } from '../src/quizpfade.js';
import { cambio, golf, kegeln, maumau, schwimmen, wizard } from '../src/quizpfade-spiele.js';

const PFADE = { bauernskat, easypoker, wizard, cambio, maumau, schwimmen, golf, kegeln };

test('jede Frage der Quizpfade ist lösbar', () => {
  for (const [spiel, pfad] of Object.entries(PFADE)) {
    const ids = pfad.lektionen.map((l) => l.id);
    assert.equal(new Set(ids).size, ids.length, `${spiel}: doppelte Lektion`);
    assert.equal(pfad.uebungsLektion, null, `${spiel}: Quizpfade haben keinen Übungstisch`);
    for (const lektion of pfad.lektionen) {
      assert.ok(lektion.schritte.length >= 3, `${spiel}/${lektion.id}: zu kurz`);
      assert.equal(lektion.schritte[0]!.art, 'erklaerung', `${spiel}/${lektion.id}: beginnt nicht mit einer Erklärung`);
      for (const schritt of lektion.schritte) {
        if (schritt.art === 'frage') {
          assert.ok(schritt.richtig >= 0 && schritt.richtig < schritt.antworten.length, `${spiel}/${lektion.id}/${schritt.titel}: Index daneben`);
          assert.equal(new Set(schritt.antworten).size, schritt.antworten.length, `${spiel}/${lektion.id}/${schritt.titel}: doppelte Antwort`);
        }
        if (schritt.art === 'waehlen') {
          const hand = new Set(schritt.hand.map((k) => k.id));
          for (const id of schritt.richtig) assert.ok(hand.has(id), `${spiel}/${lektion.id}/${schritt.titel}: richtige Karte nicht in der Hand`);
        }
      }
    }
  }
});

test('die neuen Pfade verteilen die richtige Antwort, statt sie immer vorn zu haben', () => {
  for (const [spiel, pfad] of Object.entries({ wizard, cambio, maumau, schwimmen, golf, kegeln })) {
    const stellen = new Set(pfad.lektionen.flatMap((l) => l.schritte.flatMap((s) => (s.art === 'frage' ? [s.richtig] : []))));
    assert.ok(stellen.size >= 3, `${spiel}: die Lösung steht fast immer an derselben Stelle`);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easypoker } from '../src/adapter.js';
import { type Karte, karteAusSchluessel } from '../src/karten.js';
import {
  type EasyPokerPartie,
  amZug,
  beendePause,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  sitzeVon,
} from '../src/partie.js';
import { DEFAULT_REGELN } from '../src/regeln.js';
import { sichtFuer } from '../src/sicht.js';

const GHOST = { ...DEFAULT_REGELN, modus: 'ghost' as const };
const k = (...s: string[]): Karte[] => s.map(karteAusSchluessel);

/** Alle Jetons — der Geisterpot liegt ausserhalb des Topfs und zaehlt mit. */
function summe(p: EasyPokerPartie): number {
  return (
    sitzeVon(p).reduce((s, x) => s + (p.jetons[x] ?? 0) + (p.einsatz[x] ?? 0), 0) + p.topf + (p.uebertrag ?? 0)
  );
}

/**
 * Zwei Sitze, gesetzte Karten, Brett komplett, River-Setzrunde offen: Beide
 * schieben, dann wird gezeigt. Je Sitz 10 im Topf.
 */
function amRiver(haende: [string[], string[]], geist: string[], brett: string[], uebertrag = 0, handMax = 4): EasyPokerPartie {
  let p = erstellePartie(GHOST, [0, 1], 1, handMax);
  // Vor dem Flop mitgehen, danach bis zum River schieben.
  while (p.strasse !== 'river') {
    const sitz = amZug(p)!;
    const zuege = erlaubteZuege(p, sitz);
    p = fuehreAus(p, sitz, zuege.find((z) => z.typ === 'mitgehen') ?? zuege.find((z) => z.typ === 'schieben')!);
  }
  return {
    ...p,
    hand: { 0: k(...haende[0]), 1: k(...haende[1]) },
    geist: k(...geist),
    brett: k(...brett),
    topf: 20,
    beitrag: { 0: 10, 1: 10 },
    jetons: { 0: 190, 1: 190 },
    einsatz: { 0: 0, 1: 0 },
    uebertrag,
  };
}

function zeige(p: EasyPokerPartie): EasyPokerPartie {
  while (!p.ergebnis) p = fuehreAus(p, amZug(p)!, { typ: 'schieben' });
  return p;
}

const BRETT = ['C2', 'D7', 'H9', 'SJ', 'C4'];

test('Ghost: der Geist bekommt zwei Karten, die niemand sieht, und setzt nicht', () => {
  const p = erstellePartie(GHOST, [0, 1, 2], 5, 4);
  assert.equal(p.geist?.length, 2);
  const sicht = sichtFuer(p, 0);
  assert.equal(sicht.geistVerdeckt, 2);
  assert.ok(!JSON.stringify(sicht).includes(JSON.stringify(p.geist![0])), 'Geistkarten stehen in keiner Sicht');
  assert.deepEqual(sitzeVon(p), [0, 1, 2], 'der Geist ist kein Sitz');
});

test('Gewinner schlaegt den Geist: er bekommt den Topf', () => {
  // Sitz 0 Paar Asse, Sitz 1 Paar Koenige, Geist nur hohe Karte.
  const p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S3', 'H5'], BRETT));
  assert.equal(p.ergebnis?.geist?.ausgang, 'spieler');
  assert.deepEqual(p.ergebnis?.geist?.gegen, [0]);
  assert.equal(p.jetons[0], 190 + 20);
  assert.equal(p.uebertrag, 0);
});

test('Geist gewinnt: der ganze Topf bleibt fuer die naechste Hand liegen', () => {
  // Geist hat Drilling Neunen.
  let p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S9', 'D9'], BRETT));
  assert.equal(p.ergebnis?.geist?.ausgang, 'geist');
  assert.equal(p.jetons[0], 190, 'der Gewinner verliert nur den Topf, sonst nichts');
  assert.equal(p.uebertrag, 20);
  const vorher = summe(p);
  p = beendePause(p);
  assert.equal(summe(p), vorher, 'der Pot geht nicht verloren');
  assert.equal(sichtFuer(p, 0).uebertrag, 20);
});

test('Gleichstand mit dem Geist: halbe-halbe, die andere Haelfte bleibt liegen', () => {
  // Sitz 0 und Geist spielen beide nur das Brett plus gleich hohe Karten: Ass-Dame gegen Ass-Dame.
  const p = zeige(amRiver([['SA', 'HQ'], ['S5', 'H6']], ['DA', 'CQ'], BRETT));
  assert.equal(p.ergebnis?.geist?.ausgang, 'gleich');
  assert.equal(p.jetons[0], 190 + 10);
  assert.equal(p.uebertrag, 10);
});

test('Geisterpot mehrmals hintereinander: er waechst und kommt in den Haupttopf', () => {
  let p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S9', 'D9'], BRETT, 30));
  assert.equal(p.uebertrag, 50, '30 aus den Haenden davor plus 20 aus dieser');
  assert.equal(p.ergebnis?.geist?.uebertragVorher, 30);
  p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S3', 'H5'], BRETT, 50));
  assert.equal(p.jetons[0], 190 + 70, 'wer den Geist dann schlaegt, nimmt alles mit');
  assert.equal(p.uebertrag, 0);
});

test('Auch nach einer Aufgabe muss der Gewinner gegen den Geist ran', () => {
  let p = erstellePartie(GHOST, [0, 1], 3, 4);
  const sitz = amZug(p)!;
  p = fuehreAus(p, sitz, { typ: 'passen' });
  assert.ok(p.ergebnis?.geist, 'Duell auch ohne Showdown');
  assert.equal(p.brett.length, 5, 'fuer das Duell wird das Brett aufgedeckt');
  assert.equal(summe(p), 400);
});

test('Partie-Ende mit liegendem Pot: Noch eine Runde? Ja heisst eine Hand mehr', () => {
  let p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S9', 'D9'], BRETT, 0, 1));
  p = { ...p, handNr: p.handMax };
  p = beendePause(p);
  assert.equal(p.strasse, 'nachfrage');
  assert.equal(p.fertig, false);
  // Beide duerfen gleichzeitig antworten.
  assert.equal(erlaubteZuege(p, 0).length, 2);
  assert.equal(erlaubteZuege(p, 1).length, 2);
  p = fuehreAus(p, 1, { typ: 'nochEine', ja: true });
  p = fuehreAus(p, 0, { typ: 'nochEine', ja: true });
  assert.equal(p.strasse, 'preflop');
  assert.equal(p.handMax, 2);
  assert.equal(p.uebertrag, 20, 'der Pot spielt in der Extrarunde mit');
});

test('Partie-Ende mit liegendem Pot: Ein Nein, und der Pot ist weg', () => {
  let p = zeige(amRiver([['SA', 'HA'], ['SK', 'HK']], ['S9', 'D9'], BRETT, 0, 1));
  p = beendePause({ ...p, handNr: p.handMax });
  p = fuehreAus(p, 0, { typ: 'nochEine', ja: false });
  assert.equal(p.fertig, true);
  assert.equal(p.verfallen, 20);
  assert.equal(p.uebertrag, 0);
});

test('Ghost Hold\'em mit Bots zu sechst bis zum Ende: kein Jeton entsteht', () => {
  for (const saat of [1, 2, 3, 'ab12ab12ab12ab12ab12ab12ab12ab12']) {
    let p = erstellePartie(GHOST, [0, 1, 2, 3, 4, 5], saat, 12);
    let schritte = 0;
    let hoechst = summe(p);
    while (!p.fertig && schritte++ < 20000) {
      if (p.ergebnis) {
        p = beendePause(p);
        continue;
      }
      const sitz = amZug(p)!;
      p = fuehreAus(p, sitz, easypoker.botAction!(sichtFuer(p, sitz), 'genie'));
      const jetzt = summe(p);
      assert.ok(jetzt <= hoechst, 'Jetons entstehen nie');
      hoechst = jetzt;
    }
    assert.ok(p.fertig, `Partie ${saat} endet`);
  }
});

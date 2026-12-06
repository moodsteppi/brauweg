import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easypoker } from '../src/adapter.js';
import { blackjackWert, vergleicheBlackjack } from '../src/blackjack.js';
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

const BJ = { ...DEFAULT_REGELN, modus: 'blackjack' as const };
const k = (...s: string[]): Karte[] => s.map(karteAusSchluessel);

function summe(p: EasyPokerPartie): number {
  return sitzeVon(p).reduce((s, x) => s + (p.jetons[x] ?? 0) + (p.einsatz[x] ?? 0), 0) + p.topf;
}

/** Alle gehen vor dem Flop mit — danach beginnt die Ziehphase. */
function bisZumZiehen(p: EasyPokerPartie): EasyPokerPartie {
  while (p.strasse === 'preflop') {
    const sitz = amZug(p)!;
    const zuege = erlaubteZuege(p, sitz);
    p = fuehreAus(p, sitz, zuege.find((z) => z.typ === 'mitgehen') ?? zuege.find((z) => z.typ === 'schieben')!);
  }
  return p;
}

/**
 * Eine Partie mit gesetzten Karten: Hand, Brett, Reststapel nach Wunsch,
 * mitten in der Ziehphase. Je Sitz 10 im Topf, niemand all-in.
 */
function gestellt(haende: Record<number, string[]>, brett: string[], rest: string[]): EasyPokerPartie {
  const p = bisZumZiehen(erstellePartie(BJ, Object.keys(haende).map(Number), 1, 4));
  const sitze = Object.keys(haende).map(Number);
  return {
    ...p,
    hand: Object.fromEntries(sitze.map((s) => [s, k(...haende[s]!)])),
    brett: k(...brett),
    reststapel: k(...rest),
    topf: 10 * sitze.length,
    beitrag: Object.fromEntries(sitze.map((s) => [s, 10])),
    jetons: Object.fromEntries(sitze.map((s) => [s, 190])),
    einsatz: Object.fromEntries(sitze.map((s) => [s, 0])),
  };
}

/** Alle stehen, dann bis zum Zeigen schieben. */
function bisZumZeigen(p: EasyPokerPartie): EasyPokerPartie {
  for (const sitz of sitzeVon(p)) if (erlaubteZuege(p, sitz).some((z) => z.typ === 'stehen')) p = fuehreAus(p, sitz, { typ: 'stehen' });
  while (!p.ergebnis) p = fuehreAus(p, amZug(p)!, { typ: 'schieben' });
  return p;
}

test('Blackjack-Wert: Ass 1 oder 11, Bilder 10, natuerlicher Blackjack schlaegt erzogene 21', () => {
  assert.deepEqual(blackjackWert(k('SA', 'HK')), { wert: 21, bust: false, natuerlich: true });
  assert.equal(blackjackWert(k('SA', 'HA')).wert, 12);
  const erzogen = blackjackWert(k('S9', 'H5'), k('C7'));
  assert.deepEqual(erzogen, { wert: 21, bust: false, natuerlich: false });
  assert.ok(vergleicheBlackjack(blackjackWert(k('SA', 'HQ')), erzogen) > 0);
  assert.ok(blackjackWert(k('SK', 'HQ'), k('C5')).bust);
});

test('Ziehphase nach dem Flop, vor dessen Setzrunde; alle ziehen gleichzeitig, verdeckt', () => {
  let p = bisZumZiehen(erstellePartie(BJ, [0, 1, 2], 9, 4));
  assert.equal(p.strasse, 'ziehen');
  assert.equal(p.brett.length, 3);
  assert.equal(summe(p), 600);
  // Nicht nur, wer `dran` ist: Jeder darf ziehen.
  const nichtDran = sitzeVon(p).find((s) => s !== amZug(p))!;
  assert.deepEqual(erlaubteZuege(p, nichtDran).map((z) => z.typ).sort(), ['stehen', 'ziehen']);
  p = { ...p, hand: { ...p.hand, [nichtDran]: k('S2', 'H3') } };
  p = fuehreAus(p, nichtDran, { typ: 'ziehen' });
  assert.equal(p.gezogen?.[nichtDran]?.length, 1);
  const andere = sitzeVon(p).find((s) => s !== nichtDran)!;
  const fremd = sichtFuer(p, andere);
  assert.equal(fremd.gezogenAnzahl[nichtDran], 1, 'die Anzahl sieht jeder');
  assert.deepEqual(fremd.meineGezogen, [], 'die Karte nicht');
  assert.equal(sichtFuer(p, nichtDran).meineGezogen.length, 1);
  for (const s of sitzeVon(p)) if (erlaubteZuege(p, s).length) p = fuehreAus(p, s, { typ: 'stehen' });
  assert.equal(p.strasse, 'flop', 'danach die Setzrunde des Flops');
  assert.equal(summe(p), 600);
});

test('Ueberkauft heisst raus, der Einsatz bleibt im Topf', () => {
  let p = gestellt({ 0: ['SK', 'HQ'], 1: ['S2', 'H3'], 2: ['C4', 'D5'] }, ['C9', 'D9', 'HJ'], ['C8', 'D2', 'S5', 'S6']);
  p = fuehreAus(p, 0, { typ: 'ziehen' });
  assert.ok(!p.imSpiel.includes(0));
  assert.deepEqual(p.ueberkauft, [0]);
  assert.equal(p.topf, 30);
  assert.deepEqual(erlaubteZuege(p, 0), []);
});

test('Wer als Letzter uebrig bleibt, bekommt den ganzen Topf', () => {
  let p = gestellt({ 0: ['SK', 'HQ'], 1: ['DK', 'CQ'] }, ['C9', 'D9', 'HJ'], ['C8', 'D2', 'S5', 'S6']);
  p = fuehreAus(p, 0, { typ: 'ziehen' });
  assert.ok(p.ergebnis);
  assert.equal(p.ergebnis.durchAufgabe, true);
  assert.equal(p.jetons[1], 190 + 20);
});

test('Halbe-halbe: beste Pokerhand und bester Blackjack teilen den Topf', () => {
  // Sitz 0: Paar Neunen mit dem Brett (Poker besser), Blackjack 12. Sitz 1: 20, nur hohe Karte.
  const p = bisZumZeigen(gestellt({ 0: ['S9', 'H3'], 1: ['DK', 'CQ'] }, ['C9', 'D2', 'H7'], ['C4', 'D5', 'S6', 'S8']));
  const e = p.ergebnis!;
  assert.deepEqual(e.blackjack?.pokerSieger, [0]);
  assert.deepEqual(e.blackjack?.blackjackSieger, [1]);
  assert.equal(p.jetons[0], 190 + 10);
  assert.equal(p.jetons[1], 190 + 10);
});

test('Gleicher Sieger auf beiden Seiten nimmt alles', () => {
  const p = bisZumZeigen(gestellt({ 0: ['SA', 'HK'], 1: ['D2', 'C9'] }, ['CA', 'D8', 'H7'], ['C4', 'D5', 'S6', 'S9']));
  assert.equal(p.jetons[0], 190 + 20);
});

test('Blackjack-Gleichstand: die bessere Pokerhand gewinnt diese Haelfte', () => {
  // Beide 20. Sitz 1 hat mit dem Brett ein Paar Koenige, Sitz 0 nur hohe Karte — Sitz 1 nimmt alles.
  const p = bisZumZeigen(gestellt({ 0: ['SQ', 'HJ'], 1: ['DK', 'CT'] }, ['CK', 'D2', 'H7'], ['C4', 'D5', 'S6', 'S9']));
  assert.deepEqual(p.ergebnis?.blackjack?.blackjackSieger, [1]);
  assert.equal(p.jetons[1], 190 + 20);
});

test('Natuerlicher Blackjack schlaegt erzogene 21', () => {
  // Sitz 1 zieht auf 21 (9+5+7), Sitz 0 hat Ass-Dame. Pokerhaelfte: Sitz 1 mit Paar Neunen.
  let p = gestellt({ 0: ['SA', 'HQ'], 1: ['D9', 'C5'] }, ['C9', 'D2', 'H8'], ['S7', 'D3', 'S4', 'S6']);
  p = fuehreAus(p, 1, { typ: 'ziehen' });
  assert.equal(p.ergebnis, null);
  p = bisZumZeigen(p);
  assert.deepEqual(p.ergebnis?.blackjack?.blackjackSieger, [0]);
  assert.deepEqual(p.ergebnis?.blackjack?.pokerSieger, [1]);
});

test('Gezogene Karten zaehlen nicht fuer die Pokerhand', () => {
  // Sitz 0 zieht ein drittes Ass — mit dem zaehlte es als Drilling. Ohne: Paar Asse gegen Paar Koenige.
  let p = gestellt({ 0: ['SA', 'H2'], 1: ['DK', 'C3'] }, ['CA', 'CK', 'H7'], ['HA', 'D5', 'S6', 'S9']);
  p = fuehreAus(p, 0, { typ: 'ziehen' });
  p = bisZumZeigen(p);
  const b = p.ergebnis!.bewertung[0]!;
  assert.ok(!b.karten.some((x) => x.wert === 'A' && x.farbe === 'H'), 'das gezogene Ass steht nicht in der Pokerhand');
  assert.equal(b.kategorie, 2, 'ein Paar, kein Drilling');
});

test('Blackjack-Poker mit Bots zu sechst bis zum Ende: Jetons bleiben erhalten', () => {
  for (const saat of [1, 2, 3, 'c0ffee00c0ffee00c0ffee00c0ffee00']) {
    let p = erstellePartie(BJ, [0, 1, 2, 3, 4, 5], saat, 12);
    let schritte = 0;
    while (!p.fertig && schritte++ < 8000) {
      if (p.ergebnis) {
        p = beendePause(p);
        continue;
      }
      const sitz = amZug(p)!;
      p = fuehreAus(p, sitz, easypoker.botAction!(sichtFuer(p, sitz), 'genie'));
      assert.equal(summe(p), 1200);
    }
    assert.ok(p.fertig, `Partie ${saat} endet`);
  }
});

test('Auswertung bleibt lange genug stehen: Zeigen, Blackjack und Geist laenger als eine Aufgabe', async () => {
  const { AUSWERTUNG_MS, pauseDauerMs } = await import('../src/partie.js');
  const p = bisZumZeigen(gestellt({ 0: ['S9', 'H3'], 1: ['DK', 'CQ'] }, ['C9', 'D2', 'H7'], ['C4', 'D5', 'S6', 'S8']));
  assert.equal(pauseDauerMs(p), AUSWERTUNG_MS.blackjack);
  assert.ok(AUSWERTUNG_MS.zeigen >= 5000, 'Tom: mindestens 5–6 Sekunden');
  assert.ok(AUSWERTUNG_MS.blackjack > AUSWERTUNG_MS.zeigen);
  assert.ok(AUSWERTUNG_MS.geist > AUSWERTUNG_MS.zeigen);
});

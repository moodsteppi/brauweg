import { test } from 'node:test';
import assert from 'node:assert/strict';

import { easypoker } from '../src/adapter.js';
import { tauschWahl } from '../src/bot.js';
import { karteAusSchluessel } from '../src/karten.js';
import {
  type EasyPokerPartie,
  amZug,
  beendePause,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  sitzeVon,
} from '../src/partie.js';
import { DEFAULT_REGELN, TAUSCH_MAX, pruefeRegeln } from '../src/regeln.js';
import { sichtFuer } from '../src/sicht.js';
import { SPIELARTEN } from '../src/spielarten.js';

const FUENF = { ...DEFAULT_REGELN, modus: 'fuenf' as const };

function summe(p: EasyPokerPartie): number {
  return sitzeVon(p).reduce((s, x) => s + (p.jetons[x] ?? 0) + (p.einsatz[x] ?? 0), 0) + p.topf;
}

/** Bis zum Tausch: alle gehen mit bzw. schieben. */
function bisZumTausch(p: EasyPokerPartie): EasyPokerPartie {
  while (p.strasse === 'preflop') {
    const sitz = amZug(p)!;
    const zuege = erlaubteZuege(p, sitz);
    p = fuehreAus(p, sitz, zuege.find((z) => z.typ === 'mitgehen') ?? zuege.find((z) => z.typ === 'schieben')!);
  }
  return p;
}

test('Five Card Draw: fuenf Handkarten, kein Brett, Blinds wie beim Hold\'em', () => {
  const p = erstellePartie(FUENF, [0, 1, 2], 11, 6);
  for (const sitz of sitzeVon(p)) assert.equal(p.hand[sitz]!.length, 5);
  assert.equal(p.brett.length, 0);
  assert.equal(p.strasse, 'preflop');
  assert.equal(summe(p), 600);
  const sicht = sichtFuer(p, 0);
  assert.equal(sicht.modus, 'fuenf');
  assert.equal(sicht.tauschMax, TAUSCH_MAX);
  assert.ok(sicht.meineStaerke, 'fuenf eigene Karten sind sofort eine Hand');
});

test('Tausch: nach der ersten Setzrunde, jeder einmal, links vom Knopf zuerst', () => {
  let p = bisZumTausch(erstellePartie(FUENF, [0, 1, 2], 7, 6));
  assert.equal(p.strasse, 'tausch');
  const erster = amZug(p)!;
  const zuege = erlaubteZuege(p, erster);
  assert.equal(zuege.length, 26, '0 bis 3 aus 5: 1 + 5 + 10 + 10');
  assert.ok(zuege.every((z) => z.typ === 'tauschen'));

  const alt = p.hand[erster]!;
  const weg = [alt[1]!.id, alt[3]!.id];
  p = fuehreAus(p, erster, { typ: 'tauschen', karten: weg });
  const neu = p.hand[erster]!;
  assert.equal(neu.length, 5);
  assert.equal(neu[0], alt[0], 'nicht getauschte Karten bleiben an ihrem Platz');
  assert.ok(!neu.some((k) => weg.includes(k.id)));
  assert.equal(p.getauscht?.[erster], 2);
  assert.equal(sichtFuer(p, (erster + 1) % 3).getauscht[erster], 2, 'die Zahl sieht jeder');
  assert.notEqual(amZug(p), erster);

  while (p.strasse === 'tausch') p = fuehreAus(p, amZug(p)!, { typ: 'tauschen', karten: [] });
  assert.equal(p.strasse, 'nachTausch');
  assert.equal(summe(p), 600);
});

test('Tausch: fremde Karten, doppelte und mehr als drei werden abgelehnt', () => {
  const p = bisZumTausch(erstellePartie(FUENF, [0, 1], 3, 4));
  const sitz = amZug(p)!;
  const eigene = p.hand[sitz]!.map((k) => k.id);
  const fremde = p.hand[1 - sitz]![0]!.id;
  assert.throws(() => fuehreAus(p, sitz, { typ: 'tauschen', karten: [fremde] }));
  assert.throws(() => fuehreAus(p, sitz, { typ: 'tauschen', karten: [eigene[0]!, eigene[0]!] }));
  assert.throws(() => fuehreAus(p, sitz, { typ: 'tauschen', karten: eigene.slice(0, 4) }));
  assert.throws(() => fuehreAus(p, sitz, { typ: 'schieben' }), 'im Tausch wird nicht gesetzt');
});

test('Hold\'em bleibt Hold\'em: ohne Modus zwei Karten und kein Tausch', () => {
  const p = erstellePartie(DEFAULT_REGELN, [0, 1], 5, 4);
  assert.equal(p.hand[0]!.length, 2);
  assert.equal(sichtFuer(p, 0).modus, 'holdem');
  assert.ok(!erlaubteZuege(p, amZug(p)!).some((z) => z.typ === 'tauschen'));
});

test('Five Card Draw mit Bots zu sechst bis zum Ende: Jetons bleiben erhalten', () => {
  for (const saat of [1, 2, 3, 'a1b2c3d4e5f60718293a4b5c6d7e8f90']) {
    let p = erstellePartie(FUENF, [0, 1, 2, 3, 4, 5], saat, 12);
    let schritte = 0;
    while (!p.fertig && schritte++ < 5000) {
      if (p.ergebnis) {
        p = beendePause(p);
        continue;
      }
      const sitz = amZug(p)!;
      const zug = easypoker.botAction!(sichtFuer(p, sitz), 'genie');
      p = fuehreAus(p, sitz, zug);
      assert.equal(summe(p), 1200);
    }
    assert.ok(p.fertig, `Partie ${saat} endet`);
  }
});

test('Bot tauscht nach Faustregel', () => {
  const h = (...s: string[]) => s.map(karteAusSchluessel);
  const ids = (karten: ReturnType<typeof h>, ...stellen: number[]) => stellen.map((i) => karten[i]!.id).sort();
  const paar = h('SA', 'HA', 'C7', 'D4', 'S2');
  assert.deepEqual(tauschWahl(paar, 3).sort(), ids(paar, 2, 3, 4));
  const zweiPaare = h('SK', 'HK', 'C7', 'D7', 'S2');
  assert.deepEqual(tauschWahl(zweiPaare, 3), [zweiPaare[4]!.id]);
  const farbe = h('SA', 'ST', 'S7', 'S4', 'H2');
  assert.deepEqual(tauschWahl(farbe, 3), [farbe[4]!.id]);
  const strasse = h('S9', 'HT', 'CJ', 'DQ', 'S3');
  assert.deepEqual(tauschWahl(strasse, 3), [strasse[4]!.id]);
  assert.deepEqual(tauschWahl(h('S9', 'HT', 'CJ', 'DQ', 'SK'), 3), []);
  const nichts = h('SA', 'HQ', 'C8', 'D5', 'S3');
  assert.deepEqual(tauschWahl(nichts, 3).sort(), ids(nichts, 2, 3, 4));
});

test('Spielarten: Hold\'em-Kennungen bleiben, Five Card Draw mit Vorsilbe, alle gueltig', () => {
  assert.deepEqual(SPIELARTEN.map((a) => a.id), ['locker', 'abend', 'hoch', 'fuenf-locker', 'fuenf-abend', 'fuenf-hoch', 'blackjack-locker', 'blackjack-abend', 'blackjack-hoch', 'ghost-locker', 'ghost-abend', 'ghost-hoch', 'shuffle-locker', 'shuffle-abend', 'shuffle-hoch']);
  for (const art of SPIELARTEN) assert.deepEqual(pruefeRegeln(art.config), []);
  assert.equal((SPIELARTEN[3]!.config as { modus: string }).modus, 'fuenf');
  assert.ok(pruefeRegeln({ ...DEFAULT_REGELN, modus: 'omaha' }).length > 0);
});

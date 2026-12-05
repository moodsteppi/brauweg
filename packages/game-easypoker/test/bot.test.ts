/**
 * Der Bot (neu seit dem 05.12.2026, Tom: "Aktuell checken die gefuehlt nur").
 *
 * Geprueft wird an echten Partiezustaenden: Eine Partie wird erstellt, Karten
 * und Einsaetze werden gesetzt, und der Bot bekommt die echte gefilterte
 * Sicht. Jeder Bot-Zug geht danach durch `fuehreAus` — was dort nicht
 * erlaubt ist, wirft. Der Zufall des Bots ist gesaet, damit nichts wackelt.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { BotLevel } from '@brauweg/game-api';

import { easypoker } from '../src/adapter.js';
import { type Zufall, botZug, chancen, gewinnchance } from '../src/bot.js';
import { erstelleBlatt, karteAusSchluessel } from '../src/karten.js';
import {
  type EasyPokerAktion,
  type EasyPokerPartie,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  setzSpanne,
} from '../src/partie.js';
import { DEFAULT_REGELN, type PokerModus } from '../src/regeln.js';
import type { EasyPokerSicht } from '../src/sicht.js';
import { sichtFuer } from '../src/sicht.js';

const blatt = erstelleBlatt();
const k = (s: string) => {
  const roh = karteAusSchluessel(s);
  return blatt.find((c) => c.farbe === roh.farbe && c.wert === roh.wert)!;
};

/** Kleiner gesaeter Zufall (mulberry32). */
function saat(n: number): Zufall {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STUFEN: readonly BotLevel[] = ['anfaenger', 'standard', 'experte', 'genie'];

interface Stellung {
  readonly modus?: PokerModus;
  readonly sitze: number;
  /** Eigene Karten von Sitz 0 (der Bot); die anderen bekommen Zufallskarten. */
  readonly meine: readonly string[];
  readonly brett?: readonly string[];
  /** Topf aus abgeschlossenen Strassen. */
  readonly topf: number;
  /** Einsatz des Gegners auf Sitz 1 in dieser Strasse (0 = niemand hat gesetzt). */
  readonly gegnerSetzt?: number;
  readonly jetons?: number;
}

/** Eine Partie mit Sitz 0 am Zug, Karten und Einsaetze nach Wunsch. */
function stellung(s: Stellung): EasyPokerPartie {
  const regeln = { ...DEFAULT_REGELN, ...(s.modus ? { modus: s.modus } : {}) };
  const sitze = Array.from({ length: s.sitze }, (_x, i) => i);
  const p = erstellePartie(regeln, sitze, 77, s.sitze * 2);
  const meine = s.meine.map(k);
  const brett = (s.brett ?? []).map(k);
  const belegt = new Set([...meine, ...brett].map((x) => x.id));
  const frei = blatt.filter((x) => !belegt.has(x.id));
  const hand: Record<number, typeof meine> = { 0: meine };
  for (let i = 1; i < s.sitze; i++) hand[i] = [frei.shift()!, frei.shift()!];
  const strasse = brett.length === 0 ? 'preflop' : brett.length === 3 ? 'flop' : brett.length === 4 ? 'turn' : 'river';
  const setzt = s.gegnerSetzt ?? 0;
  const jetons = s.jetons ?? 200;
  return {
    ...p,
    hand,
    brett,
    reststapel: frei,
    strasse,
    topf: s.topf,
    einsatz: Object.fromEntries(sitze.map((x) => [x, x === 1 ? setzt : 0])),
    jetons: Object.fromEntries(sitze.map((x) => [x, x === 1 ? jetons - setzt : jetons])),
    beitrag: Object.fromEntries(sitze.map((x) => [x, Math.floor(s.topf / s.sitze)])),
    imSpiel: sitze,
    dran: 0,
    gehandelt: setzt > 0 ? [1] : [],
    letzteErhoehung: Math.max(regeln.grosserBlind, setzt),
    geber: s.sitze - 1,
    ergebnis: null,
    geist: s.modus === 'ghost' ? [frei.pop()!, frei.pop()!] : [],
  };
}

/** Zaehlt die Zugarten ueber viele Saaten — und fuehrt jeden Zug zur Probe aus. */
function zugMix(p: EasyPokerPartie, stufe: BotLevel, laeufe = 200): Record<string, number> {
  const mix: Record<string, number> = {};
  const sicht = sichtFuer(p, 0);
  for (let i = 0; i < laeufe; i++) {
    const zug = botZug(sicht, stufe, saat(1000 + i));
    fuehreAus(p, 0, zug); // wirft bei einem verbotenen Zug
    mix[zug.typ] = (mix[zug.typ] ?? 0) + 1;
  }
  return mix;
}

// ---------------------------------------------------------------------------
// Gewinnchance
// ---------------------------------------------------------------------------

function rohSicht(meine: string[], brett: string[], gegner: number): EasyPokerSicht {
  return {
    dran: 0,
    meineKarten: meine.map(k),
    brett: brett.map(k),
    fremdeKarten: {},
    imSpiel: Array.from({ length: gegner + 1 }, (_x, i) => i),
  } as unknown as EasyPokerSicht;
}

test('Gewinnchance: Asse heads-up vor dem Flop um 85 %, Royal Flush sicher', () => {
  const asse = gewinnchance(rohSicht(['SA', 'HA'], [], 1), 4000, saat(1));
  assert.ok(asse > 0.8 && asse < 0.9, `Asse: ${asse}`);
  const royal = gewinnchance(rohSicht(['SA', 'SK'], ['SQ', 'SJ', 'ST'], 3), 500, saat(2));
  assert.equal(royal, 1);
  const schwach = gewinnchance(rohSicht(['C2', 'D7'], [], 5), 2000, saat(3));
  assert.ok(schwach < 0.15, `Zwei-Sieben gegen fuenf: ${schwach}`);
});

test('Geisterbro: ein knapper Sieg zaehlt weniger, ein Monster kaum', () => {
  const mittel = { sitze: 2, meine: ['H8', 'D8'], brett: ['SK', 'C9', 'D4'], topf: 40 };
  const holdem = chancen(sichtFuer(stellung(mittel), 0), 3000, saat(4)).gesamt;
  const geist = chancen(sichtFuer(stellung({ ...mittel, modus: 'ghost' }), 0), 3000, saat(4)).gesamt;
  assert.ok(geist < holdem - 0.05, `Achterpaar: Hold'em ${holdem}, Geist ${geist}`);

  const monster = { sitze: 2, meine: ['SA', 'SK'], brett: ['SQ', 'SJ', 'ST'], topf: 40 };
  const geistMonster = chancen(sichtFuer(stellung({ ...monster, modus: 'ghost' }), 0), 500, saat(5)).gesamt;
  assert.equal(geistMonster, 1);
});

// ---------------------------------------------------------------------------
// Passen, Setzen, Erhoehen
// ---------------------------------------------------------------------------

test('Schwache Hand passt gegen einen grossen Einsatz', () => {
  // River, nichts getroffen, der Gegner setzt den ganzen Topf.
  const river = stellung({ sitze: 2, meine: ['C7', 'D2'], brett: ['SA', 'SK', 'HQ', 'D9', 'C4'], topf: 60, gegnerSetzt: 60 });
  // Vor dem Flop zu viert: Sieben-Zwei gegen eine Erhoehung auf fuenf Blinds.
  const vorFlop = stellung({ sitze: 4, meine: ['C7', 'D2'], topf: 6, gegnerSetzt: 20 });
  for (const stufe of STUFEN) {
    const a = zugMix(river, stufe);
    assert.ok((a.passen ?? 0) >= (stufe === 'anfaenger' ? 150 : 185), `${stufe} River: ${JSON.stringify(a)}`);
    const b = zugMix(vorFlop, stufe);
    assert.ok((b.passen ?? 0) >= 185, `${stufe} vor dem Flop: ${JSON.stringify(b)}`);
  }
});

test('Starke Hand setzt und erhoeht', () => {
  const asse = stellung({ sitze: 4, meine: ['SA', 'HA'], topf: 6 });
  // Nuss-Flush am River, niemand hat gesetzt.
  const flush = stellung({ sitze: 3, meine: ['HA', 'H7'], brett: ['HK', 'H9', 'C4', 'H2', 'D5'], topf: 60 });
  // Drilling auf dem Flop gegen einen halben Topf.
  const drilling = stellung({ sitze: 2, meine: ['C9', 'D9'], brett: ['S9', 'HK', 'D4'], topf: 40, gegnerSetzt: 20 });
  for (const stufe of STUFEN) {
    const a = zugMix(asse, stufe);
    assert.ok((a.setzen ?? 0) >= 140, `${stufe} Asse: ${JSON.stringify(a)}`);
    assert.equal(a.passen ?? 0, 0, `${stufe} Asse passt`);
    const b = zugMix(flush, stufe);
    assert.ok((b.setzen ?? 0) >= 140, `${stufe} Flush: ${JSON.stringify(b)}`);
    const c = zugMix(drilling, stufe);
    assert.equal(c.passen ?? 0, 0, `${stufe} Drilling passt`);
    assert.ok((c.setzen ?? 0) >= 60, `${stufe} Drilling erhoeht zu selten: ${JSON.stringify(c)}`);
  }
});

test('Setzgroessen schwanken zwischen einem Drittel Topf und all-in', () => {
  // Topf 60, tiefe Stapel: Nuss-Flush am River und ein Spitzenpaar auf dem Flop.
  const flush = stellung({ sitze: 3, meine: ['HA', 'H7'], brett: ['HK', 'H9', 'C4', 'H2', 'D5'], topf: 60, jetons: 400 });
  const paar = stellung({ sitze: 2, meine: ['SK', 'DQ'], brett: ['HK', 'C8', 'D3'], topf: 60, jetons: 400 });
  const betraege = new Set<number>();
  for (let i = 0; i < 300; i++) {
    for (const p of [flush, paar]) {
      const zug = botZug(sichtFuer(p, 0), 'genie', saat(i));
      if (zug.typ === 'setzen') betraege.add(zug.betrag);
    }
  }
  const klein = Math.min(...betraege);
  const gross = Math.max(...betraege);
  assert.ok(betraege.size >= 8, `nur ${[...betraege].join(', ')}`);
  assert.ok(klein <= 30, `kleinster Einsatz ${klein}`);
  assert.ok(gross >= 60, `groesster Einsatz ${gross}`);
});

// ---------------------------------------------------------------------------
// Blackjack-Poker: ziehen oder stehen
// ---------------------------------------------------------------------------

function ziehStellung(meine: string[], brett: string[]): EasyPokerPartie {
  const p = stellung({ modus: 'blackjack', sitze: 2, meine, brett, topf: 40 });
  return { ...p, strasse: 'ziehen', gezogen: {}, fertigGezogen: [], ueberkauft: [], letzteErhoehung: 4 };
}

test('Blackjack-Poker: starke Pokerhand riskiert kein Ueberkaufen, ohne Risiko wird gezogen', () => {
  // Full House, Blackjack-Wert 15: Stehen — ein Bust kostete die ganze Hand.
  const stark = ziehStellung(['H9', 'H6'], ['S9', 'D9', 'C6']);
  // Wert 11: Keine Karte kann ueberkaufen, also zieht jeder, auch mit dem Full House.
  const sicher = ziehStellung(['H9', 'D2'], ['S9', 'C9', 'D2']);
  // Wert 12 ohne Pokerhand gegen dieselbe 12 mit Drilling: Wer weniger zu verlieren hat, zieht oefter.
  const zwoelfSchwach = ziehStellung(['C7', 'D5'], ['SK', 'HQ', 'S2']);
  const zwoelfStark = ziehStellung(['C7', 'D5'], ['S7', 'H7', 'S2']);
  for (const stufe of ['standard', 'experte', 'genie'] as const) {
    assert.equal(zugMix(stark, stufe, 40).stehen ?? 0, 40, `${stufe} Full House steht nicht`);
    assert.equal(zugMix(sicher, stufe, 40).ziehen ?? 0, 40, `${stufe} zieht bei 11 nicht`);
    const schwach = zugMix(zwoelfSchwach, stufe, 60).ziehen ?? 0;
    const starkGezogen = zugMix(zwoelfStark, stufe, 60).ziehen ?? 0;
    assert.equal(starkGezogen, 0, `${stufe}: Drilling zieht bei 12`);
    assert.ok(schwach >= starkGezogen, `${stufe}: ${schwach} gegen ${starkGezogen}`);
  }
});

// ---------------------------------------------------------------------------
// Shuffle-Poker: nur die Karten nach dem Tausch zaehlen
// ---------------------------------------------------------------------------

test('Shuffle-Poker: der Bot spielt die Karten, die er nach dem Mischen haelt', () => {
  let p = erstellePartie({ ...DEFAULT_REGELN, modus: 'shuffle' }, [0, 1, 2], 9, 3);
  assert.equal(p.strasse, 'mischen');
  for (const sitz of [0, 1, 2]) {
    const zug = botZug(sichtFuer(p, sitz), 'genie', saat(sitz));
    assert.deepEqual(zug, { typ: 'weiter' });
    p = fuehreAus(p, sitz, zug);
  }
  assert.equal(p.strasse, 'preflop');
  const sitz = p.dran!;
  // Nach dem Mischen bekommt er Asse: erhoehen. Sieben-Zwei gegen eine Erhoehung: passen.
  const mitAssen = { ...p, hand: { ...p.hand, [sitz]: [k('SA'), k('HA')] }, reststapel: p.reststapel.filter((x) => x.wert !== 'A') };
  const s = sichtFuer(mitAssen, sitz);
  assert.deepEqual(s.meineKarten.map((x) => x.id).sort(), [k('SA').id, k('HA').id].sort());
  let erhoeht = 0;
  for (let i = 0; i < 50; i++) {
    const zug = botZug(s, 'genie', saat(i));
    fuehreAus(mitAssen, sitz, zug);
    if (zug.typ === 'setzen') erhoeht++;
  }
  assert.ok(erhoeht >= 40, `Asse nach dem Mischen: ${erhoeht}/50 erhoeht`);
});

// ---------------------------------------------------------------------------
// Ganze Partien: Regeltreue, Zugmischung, Staerke
// ---------------------------------------------------------------------------

const SETZZUEGE = new Set(['passen', 'schieben', 'mitgehen', 'setzen']);

/**
 * Spielt eine Partie bis zum Ende. Jeder Zug muss in `legalActions` stehen
 * (Setzen: innerhalb der Spanne) — sonst schlaegt der Test fehl, bevor
 * `act` ueberhaupt wirft.
 */
function spiele(
  modus: PokerModus,
  sitze: number,
  partieSaat: number,
  stufeVon: (sitz: number) => BotLevel,
  mix?: Record<string, number>,
): EasyPokerPartie {
  const zufall = saat(partieSaat * 31 + 7);
  let partie = easypoker.createParty({
    config: { ...DEFAULT_REGELN, modus },
    seats: sitze,
    rounds: easypoker.meta.suggestedRounds(sitze)[0]!,
    seed: partieSaat,
  });
  for (let i = 0; i < 20000 && !easypoker.isFinished(partie); i++) {
    const sitz = easypoker.currentActor(partie);
    if (sitz === null) {
      partie = easypoker.advanceInterlude!(partie);
      continue;
    }
    const sicht = easypoker.viewFor(partie, sitz) as EasyPokerSicht;
    const zug: EasyPokerAktion = botZug(sicht, stufeVon(sitz), zufall);
    const erlaubt = erlaubteZuege(partie, sitz);
    if (zug.typ === 'setzen') {
      const spanne = setzSpanne(partie, sitz);
      assert.ok(spanne && zug.betrag >= spanne.min && zug.betrag <= spanne.max, `Setzen ${zug.betrag} ausserhalb ${JSON.stringify(spanne)}`);
    } else if (zug.typ !== 'tauschen') {
      assert.ok(
        erlaubt.some((e) => e.typ === zug.typ && (!('betrag' in e) || !('betrag' in zug) || e.betrag === zug.betrag)),
        `${modus}: ${JSON.stringify(zug)} nicht in ${JSON.stringify(erlaubt)}`,
      );
    }
    if (mix && SETZZUEGE.has(zug.typ)) mix[zug.typ] = (mix[zug.typ] ?? 0) + 1;
    partie = easypoker.act(partie, sitz, zug);
  }
  assert.ok(easypoker.isFinished(partie), `${modus}: Partie endet nicht`);
  return partie;
}

test('Alle Stufen spielen ganze Partien aller Modi regelkonform', () => {
  for (const modus of ['holdem', 'fuenf', 'blackjack', 'ghost', 'shuffle'] as const) {
    for (const [i, stufe] of STUFEN.entries()) {
      spiele(modus, 2 + i, 40 + i, () => stufe);
      // Gemischter Tisch zu sechst.
      spiele(modus, 6, 90 + i, (s) => STUFEN[s % 4]!);
    }
  }
});

test('Zugmischung ueber viele Haende: hoechstens die Haelfte Schieben, Erhoehen und Passen kommen vor', () => {
  for (const modus of ['holdem', 'fuenf', 'blackjack', 'ghost', 'shuffle'] as const) {
    const mix: Record<string, number> = {};
    for (let s = 0; s < 12; s++) spiele(modus, 4, 200 + s, () => 'standard', mix);
    const n = Object.values(mix).reduce((a, b) => a + b, 0);
    const anteil = (typ: string) => (mix[typ] ?? 0) / n;
    assert.ok(n > 300, `${modus}: nur ${n} Setzzuege`);
    assert.ok(anteil('schieben') <= 0.5, `${modus}: ${JSON.stringify(mix)}`);
    assert.ok(anteil('setzen') >= 0.1, `${modus}: zu wenig Erhoehen ${JSON.stringify(mix)}`);
    assert.ok(anteil('passen') >= 0.05, `${modus}: nie Passen ${JSON.stringify(mix)}`);
  }
});

test('Die hoehere Stufe gewinnt ueber viele Partien gegen die niedrigere', () => {
  // Jede Saat zweimal, mit vertauschten Plaetzen — sonst misst man Kartenglueck.
  let diff = 0;
  for (let r = 0; r < 30; r++) {
    for (const versatz of [0, 1]) {
      const genie = (s: number) => s % 2 === versatz;
      const ende = spiele('holdem', 4, 500 + r, (s) => (genie(s) ? 'genie' : 'anfaenger'));
      for (let s = 0; s < 4; s++) diff += (genie(s) ? 1 : -1) * (ende.jetons[s] ?? 0);
    }
  }
  assert.ok(diff > 0, `Genie gegen Anfaenger: ${diff}`);
});

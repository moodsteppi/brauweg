/**
 * Prueft den Suchkern aus `@brauweg/game-api` (Loeser, Verteiler, Schleife).
 *
 * Er liegt in game-api, das selbst keine Tests faehrt; geprueft wird er hier,
 * wo er zuerst gebraucht wird. Der Loeser wird gegen eine stumpfe
 * Durchrechnung aller Zugfolgen gehalten — klein genug, dass sie in
 * Millisekunden fertig ist, und ohne eine Zeile aus dem Loeser.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  type StichKarte,
  StichLoeser,
  TRUMPF,
  pimcSuche,
  verteileKarten,
  zufallAusKeim,
} from '@brauweg/game-api';

/** Zwoelf Karten: drei Fehlfarben zu je drei, drei Truempfe. */
const KARTEN: StichKarte[] = [
  { farbe: 0, staerke: 3, wert: 11, typ: 0 },
  { farbe: 0, staerke: 2, wert: 10, typ: 1 },
  { farbe: 0, staerke: 1, wert: 0, typ: 2 },
  { farbe: 1, staerke: 3, wert: 11, typ: 3 },
  { farbe: 1, staerke: 2, wert: 4, typ: 4 },
  { farbe: 1, staerke: 1, wert: 0, typ: 5 },
  { farbe: 2, staerke: 3, wert: 11, typ: 6 },
  { farbe: 2, staerke: 2, wert: 3, typ: 7 },
  { farbe: 2, staerke: 1, wert: 2, typ: 8 },
  { farbe: TRUMPF, staerke: 3, wert: 10, typ: 9 },
  { farbe: TRUMPF, staerke: 2, wert: 3, typ: 10 },
  { farbe: TRUMPF, staerke: 1, wert: 0, typ: 11 },
];

/** Stumpfe Durchrechnung: Augen fuer Partei 0 ab hier, bestes Spiel beider Seiten. */
function stumpf(
  haende: number[][],
  team: number[],
  anspieler: number,
  stich: number[],
): number {
  const n = haende.length;
  if (haende.every((h) => h.length === 0) && stich.length === 0) return 0;
  const amZug = (anspieler + stich.length) % n;
  const hand = haende[amZug]!;
  let erlaubt = hand;
  if (stich.length > 0) {
    const f = KARTEN[stich[0]!]!.farbe;
    const bedienen = hand.filter((c) => KARTEN[c]!.farbe === f);
    if (bedienen.length > 0) erlaubt = bedienen;
  }
  const maxi = team[amZug] === 0;
  let best = maxi ? -Infinity : Infinity;
  for (const c of erlaubt) {
    const neu = haende.map((h, i) => (i === amZug ? h.filter((x) => x !== c) : h));
    const s = [...stich, c];
    let w: number;
    if (s.length === n) {
      let bi = 0;
      for (let i = 1; i < n; i++) {
        const a = KARTEN[s[i]!]!;
        const b = KARTEN[s[bi]!]!;
        if ((a.farbe === b.farbe && a.staerke > b.staerke) || (a.farbe === TRUMPF && b.farbe !== TRUMPF)) bi = i;
      }
      const gewinner = (anspieler + bi) % n;
      const augen = s.reduce((x, k) => x + KARTEN[k]!.wert, 0);
      w = (team[gewinner] === 0 ? augen : 0) + stumpf(neu, team, gewinner, []);
    } else {
      w = stumpf(neu, team, anspieler, s);
    }
    best = maxi ? Math.max(best, w) : Math.min(best, w);
  }
  return best;
}

test('Loeser: exakt wie die stumpfe Durchrechnung (200 Zufallstische)', () => {
  const rng = zufallAusKeim(4711);
  const loeser = new StichLoeser({ spieler: 4, karten: KARTEN });
  for (let fall = 0; fall < 200; fall++) {
    const ids = KARTEN.map((_k, i) => i);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    const proSpieler = 1 + Math.floor(rng() * 3); // 1–3 Karten je Hand
    const haende = [0, 1, 2, 3].map((p) => ids.slice(p * proSpieler, (p + 1) * proSpieler));
    const team = rng() < 0.5 ? [0, 1, 0, 1] : [0, 1, 1, 1];
    const anspieler = Math.floor(rng() * 4);
    // In jedem zweiten Fall liegen schon Karten im laufenden Stich — genau dort
    // zaehlte der Loeser bis zum 30.11.2026 falsch.
    const vorgelegt = fall % 2 === 0 ? 0 : 1 + Math.floor(rng() * 2);
    const stich: number[] = [];
    for (let v = 0; v < vorgelegt; v++) {
      const p = (anspieler + v) % 4;
      const hand = haende[p]!;
      let erlaubt = hand;
      if (stich.length > 0) {
        const f = KARTEN[stich[0]!]!.farbe;
        const b = hand.filter((c) => KARTEN[c]!.farbe === f);
        if (b.length > 0) erlaubt = b;
      }
      const c = erlaubt[Math.floor(rng() * erlaubt.length)]!;
      stich.push(c);
      haende[p] = hand.filter((x) => x !== c);
    }
    loeser.setzeWelt(haende, team, anspieler, stich);
    const amZug = (anspieler + stich.length) % 4;
    const kandidaten = loeser.erlaubt();
    const werte = loeser.bewerte(kandidaten, 99);
    kandidaten.forEach((c, i) => {
      const neu = haende.map((h, p) => (p === amZug ? h.filter((x) => x !== c) : h));
      const erwartet = stumpf(neu, team, anspieler, [...stich, c]);
      assert.equal(werte[i], erwartet, `Fall ${fall}, Karte ${c}`);
    });
  }
});

test('Loeser: laufender Stich mit schon gelegten Karten zaehlt mit', () => {
  const loeser = new StichLoeser({ spieler: 4, karten: KARTEN });
  // Spieler 0 hat das Kreuz-Ass (11) gelegt, Spieler 1 die Kreuz-Zehn (10).
  // Spieler 2 (Partner von 0) hat nur noch den hohen Trumpf, Spieler 3 die Pik-Neun.
  loeser.setzeWelt([[], [], [9], [5]], [0, 1, 0, 1], 0, [0, 1]);
  const [wert] = loeser.bewerte([9], 99);
  assert.equal(wert, 31, 'Ass + Zehn + Trumpf-Zehn + Neun gehen an Partei 0');
});

test('Verteiler: Kapazitaeten und erlaubte Plaetze werden eingehalten', () => {
  const rng = zufallAusKeim(99);
  for (let fall = 0; fall < 100; fall++) {
    const erlaubt = Array.from({ length: 12 }, (_x, k) => (k < 4 ? 0b001 : k < 8 ? 0b110 : 0b111));
    const z = verteileKarten({ karten: 12, kapazitaet: [4, 4, 4], erlaubt }, rng);
    assert.ok(z, 'muss eine Verteilung finden');
    const zahl = [0, 0, 0];
    z!.forEach((p, k) => {
      zahl[p]!++;
      assert.ok(erlaubt[k]! & (1 << p), `Karte ${k} an verbotenem Platz ${p}`);
    });
    assert.deepEqual(zahl, [4, 4, 4]);
  }
  // Widerspruechlich: zwei Karten nur fuer Platz 0, der eine faßt.
  const nichts = verteileKarten({ karten: 2, kapazitaet: [1, 1], erlaubt: [1, 1] }, rng);
  assert.equal(nichts, null);
});

test('Schleife: waehlt den besseren Zug, hoert bei klarem Abstand frueh auf', () => {
  const erg = pimcSuche(
    3,
    (rng) => [rng(), 5 + rng(), rng() * 2],
    zufallAusKeim(1),
    { zeitMs: Number.POSITIVE_INFINITY, maxWelten: 200, minWelten: 10 },
  );
  assert.equal(erg.besterIndex, 1);
  assert.equal(erg.grund, 'klar');
  assert.ok(erg.welten < 200);

  // Gleichstand: der Vorzug bleibt.
  const gleich = pimcSuche(2, () => [1, 1], zufallAusKeim(2), { zeitMs: Infinity, maxWelten: 20, minWelten: 5 }, 1);
  assert.equal(gleich.besterIndex, 1);
});

test('Schaetzer Ausspielen: Werte im Rahmen, exakte Rechnung unberuehrt', () => {
  const rng = zufallAusKeim(31);
  const exakt = new StichLoeser({ spieler: 4, karten: KARTEN });
  const aus = new StichLoeser({ spieler: 4, karten: KARTEN });
  aus.schaetzer = 'ausspielen';
  const gesamt = KARTEN.reduce((s, k) => s + k.wert, 0);
  for (let fall = 0; fall < 100; fall++) {
    const ids = KARTEN.map((_k, i) => i);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    const haende = [0, 1, 2, 3].map((p) => ids.slice(p * 3, p * 3 + 3));
    const team = [0, 1, 0, 1];
    exakt.setzeWelt(haende, team, 0, []);
    aus.setzeWelt(haende, team, 0, []);
    assert.equal(aus.lageWert(99), exakt.lageWert(99), 'bei voller Tiefe greift keine Schaetzung');
    aus.setzeWelt(haende, team, 0, []);
    const geschaetzt = aus.lageWert(0);
    assert.ok(geschaetzt >= 0 && geschaetzt <= gesamt, `Fall ${fall}: ${geschaetzt}`);
  }
});

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { setzeSuchBudget, TEST_BUDGET, type BotLevel } from '@brauweg/game-api';

import {
  type Aktion,
  type Partie,
  bauernskat,
  karteZu,
  neueRunde,
  STANDARD_REGELN,
  STANDARD_RUNDEN,
  stichGewinner,
  erlaubt,
} from '../src/index.js';

setzeSuchBudget(TEST_BUDGET);

function partie(seed = 7, botSeats: number[] = []): Partie {
  return bauernskat.createParty({ config: STANDARD_REGELN, seats: 2, rounds: STANDARD_RUNDEN, seed, botSeats });
}

/** Spielt mit Bots bis zum Ende und liefert die fertige Partie. */
function durchspielen(p: Partie, stufe: BotLevel = 'standard', grenze = 2000): Partie {
  for (let i = 0; i < grenze && !bauernskat.isFinished(p); i++) {
    const sitz = bauernskat.currentActor(p);
    if (sitz === null) {
      p = bauernskat.advanceInterlude!(p);
      continue;
    }
    const zug = bauernskat.botAction(bauernskat.viewFor(p, sitz), stufe);
    assert.ok(
      bauernskat.legalActions(p, sitz).some((a) => JSON.stringify(a) === JSON.stringify(zug)),
      `Bot-Zug ${JSON.stringify(zug)} ist nicht unter den erlaubten`,
    );
    p = bauernskat.act(p, sitz, zug);
  }
  return p;
}

test('Geben: jede Person bekommt acht Stapel aus verdeckter und offener Karte, alle 32 Karten genau einmal', () => {
  const r = neueRunde(1, () => 0.5);
  const ids = r.stapel.flatMap((reihe) => reihe.flatMap((s) => [s.oben, s.unten]));
  assert.equal(ids.length, 32);
  assert.equal(new Set(ids).size, 32);
  assert.equal(r.vorhand, 0);
  assert.equal(r.phase, 'ansage');
});

test('Ansage: Nur Vorhand sagt an und sieht dabei nur ihre ersten vier offenen Karten', () => {
  const p = partie();
  const vorhand = p.runde!.vorhand;
  const v = bauernskat.viewFor(p, vorhand);
  assert.deepEqual(v.ansagen, ['C', 'S', 'H', 'D', 'grand']);
  assert.equal(v.stapel[vorhand]!.filter((s) => s.oben).length, 4);
  assert.equal(v.stapel[1 - vorhand]!.filter((s) => s.oben).length, 0);
  assert.deepEqual(bauernskat.legalActions(p, 1 - vorhand), []);
  assert.throws(() => bauernskat.act(p, 1 - vorhand, { type: 'ansage', spiel: 'C' }));
  const nach = bauernskat.act(p, vorhand, { type: 'ansage', spiel: 'H' });
  const v2 = bauernskat.viewFor(nach, 1 - vorhand);
  assert.equal(v2.spielart, 'H');
  assert.equal(v2.stapel[0]!.filter((s) => s.oben).length, 8);
  assert.equal(v2.stapel[1]!.filter((s) => s.oben).length, 8);
});

test('Verdeckte Karten sieht niemand, auch nicht ihr Besitzer und kein Zuschauer', () => {
  let p = partie(11);
  p = bauernskat.act(p, p.runde!.vorhand, { type: 'ansage', spiel: 'grand' });
  for (const sicht of [bauernskat.viewFor(p, 0), bauernskat.viewFor(p, 1), bauernskat.spectatorView(p)]) {
    for (const reihe of sicht.stapel) for (const s of reihe) {
      assert.equal(s.unten, null);
      assert.equal(s.verdeckt, true);
    }
  }
  assert.deepEqual(bauernskat.spectatorView(p).legal, []);
});

test('Die Karte darunter wird erst nach dem vollständigen Stich umgedreht', () => {
  let p = partie(3);
  const vh = p.runde!.vorhand;
  p = bauernskat.act(p, vh, { type: 'ansage', spiel: 'C' });
  const erste = bauernskat.viewFor(p, vh).legal[0]!;
  p = bauernskat.act(p, vh, { type: 'karte', karte: erste });
  const platz = p.runde!.stapel[vh]!.findIndex((s) => s.oben === null);
  assert.equal(bauernskat.viewFor(p, vh).stapel[vh]![platz]!.verdeckt, true, 'noch verdeckt mitten im Stich');
  const antwort = bauernskat.viewFor(p, 1 - vh).legal[0]!;
  p = bauernskat.act(p, 1 - vh, { type: 'karte', karte: antwort });
  const s = bauernskat.viewFor(p, vh).stapel[vh]![platz]!;
  assert.equal(s.verdeckt, false);
  assert.ok(s.unten, 'nach dem Stich offen');
});

test('Bedienen: Wer die angespielte Farbe offen hat, muss sie legen; Buben zählen als Trumpf', () => {
  const k = (s: string) => {
    const id = ['C', 'S', 'H', 'D'].indexOf(s[0]!) * 8 + ['7', '8', '9', 'T', 'J', 'Q', 'K', 'A'].indexOf(s[1]!);
    return karteZu(id);
  };
  // Quiz „Du bist dran“: Karo Trumpf, Herz-Ass angespielt → Herz-Neun.
  assert.deepEqual(erlaubt([k('HJ'), k('H9'), k('DA')], [k('HA')], 'D').map((x) => x.id), [k('H9').id]);
  // Quiz „Grand: Trumpf bedienen“: Karo-Bube angespielt → Herz-Bube.
  assert.deepEqual(erlaubt([k('DA'), k('HJ'), k('HA')], [k('DJ')], 'grand').map((x) => x.id), [k('HJ').id]);
  // Quiz „Bube gegen Bube“: Kreuz-Bube schlägt Pik-Buben.
  assert.equal(stichGewinner([k('SJ'), k('CJ')], 'H'), 1);
  // Fremde Fehlfarbe sticht nicht.
  assert.equal(stichGewinner([k('SA'), k('CA')], 'D'), 0);
});

test('Wertung: 61 Augen gewinnen den Spielwert, Schneider und Schwarz erhöhen, 60:60 verliert der Ansager', () => {
  // Echte Runde mit Bots, Summe der Augen muss 120 sein.
  let p = partie(21, [0, 1]);
  const vh = p.runde!.vorhand;
  p = bauernskat.act(p, vh, { type: 'ansage', spiel: 'S' });
  while (!p.pause) {
    const s = bauernskat.currentActor(p)!;
    p = bauernskat.act(p, s, bauernskat.botAction(bauernskat.viewFor(p, s), 'anfaenger'));
  }
  const e = p.verlauf[0]!;
  assert.equal(e.augen[0]! + e.augen[1]!, 120);
  assert.equal(e.stiche[0]! + e.stiche[1]!, 16);
  const sieger = e.augen[0]! > 60 ? 0 : e.augen[1]! > 60 ? 1 : 1 - vh;
  assert.equal(e.gewinner, sieger);
  const verlierer = 1 - sieger;
  const stufe = 1 + (e.augen[verlierer]! <= 30 ? 1 : 0) + (e.stiche[verlierer] === 0 ? 1 : 0);
  assert.equal(e.wert, 11 * stufe);
  assert.equal(p.punkte[sieger], e.wert);
  assert.equal(p.punkte[verlierer], 0);
});

test('Eine ganze Partie mit Bots auf jeder Stufe: sechs Runden, Geben wechselt, nur erlaubte Züge', () => {
  for (const stufe of ['anfaenger', 'standard', 'genie'] as const) {
    const p = durchspielen(partie(stufe.length, [0, 1]), stufe);
    assert.equal(p.fertig, true, stufe);
    assert.equal(p.verlauf.length, STANDARD_RUNDEN);
    assert.deepEqual(p.verlauf.map((e) => e.ansager), [0, 1, 0, 1, 0, 1]);
    assert.equal(p.punkte[0]! + p.punkte[1]!, p.verlauf.reduce((s, e) => s + e.wert, 0));
    const st = bauernskat.standings(p);
    assert.equal(st.length, 2);
    assert.ok(st.some((x) => x.place === 1));
  }
});

test('Gleicher Seed ergibt dieselbe Partie, der Snapshot übersteht JSON', () => {
  const a = durchspielen(partie(99, [0, 1]), 'standard');
  const b = durchspielen(partie(99, [0, 1]), 'standard');
  assert.deepEqual(a.verlauf, b.verlauf);
  const p = partie(5);
  const zurueck = bauernskat.deserialize(JSON.parse(JSON.stringify(bauernskat.serialize(p))));
  assert.deepEqual(zurueck, p);
});

test('Abrechnung: Menschen tippen Weiter, Bots nicht; wer geht, hält niemanden auf', () => {
  let p = partie(13, [1]);
  while (!p.pause) {
    const s = bauernskat.currentActor(p)!;
    p = bauernskat.act(p, s, bauernskat.botAction(bauernskat.viewFor(p, s), 'anfaenger'));
  }
  assert.equal(bauernskat.currentActor(p), null);
  assert.equal(bauernskat.interludeMs!(p), 12_000);
  assert.deepEqual(bauernskat.legalActions(p, 1), []);
  assert.deepEqual(bauernskat.legalActions(p, 0), [{ type: 'weiter' } as Aktion]);
  const weiter = bauernskat.act(p, 0, { type: 'weiter' });
  assert.equal(weiter.pause, false);
  assert.equal(weiter.rundeNr, 1);
  assert.ok(bauernskat.viewFor(p, 0).ergebnis);
});

test('Regelsatz: nur zu zweit und mit gerader Rundenzahl', () => {
  assert.deepEqual(bauernskat.validateConfig(STANDARD_REGELN, 2, 6), []);
  assert.equal(bauernskat.validateConfig(STANDARD_REGELN, 3, 6).length, 1);
  assert.equal(bauernskat.validateConfig(STANDARD_REGELN, 2, 5).length, 1);
  assert.ok(bauernskat.validateConfig(null, 2, 6).length > 0);
  assert.ok(bauernskat.validateConfig({}, 2, 6).length > 0);
});

test('Der Genie-Bot schlägt den Anfänger über viele Runden deutlich', () => {
  let genie = 0;
  let anfaenger = 0;
  for (let seed = 1; seed <= 6; seed++) {
    let p = bauernskat.createParty({ config: STANDARD_REGELN, seats: 2, rounds: 2, seed, botSeats: [0, 1] });
    for (let i = 0; i < 400 && !p.fertig; i++) {
      const s = bauernskat.currentActor(p);
      if (s === null) { p = bauernskat.advanceInterlude!(p); continue; }
      const stufe: BotLevel = s === seed % 2 ? 'genie' : 'anfaenger';
      p = bauernskat.act(p, s, bauernskat.botAction(bauernskat.viewFor(p, s), stufe));
    }
    for (const e of p.verlauf) {
      const g = seed % 2;
      genie += e.augen[g]!;
      anfaenger += e.augen[1 - g]!;
    }
  }
  assert.ok(genie > anfaenger, `Genie ${genie} gegen Anfänger ${anfaenger} Augen`);
});

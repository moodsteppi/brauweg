import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { BotLevel } from '@brauweg/game-api';

import { cardValue, sumValues } from '../src/cards.js';
import { makeRuleSet } from '../src/ruleset.js';
import { makeRng } from '../src/deal.js';
import { buildOrder } from '../src/order.js';
import { botAction, chooseCard } from '../src/bot.js';
import {
  type PartyState,
  act,
  createParty,
  inRundenpause,
  pauseSeats,
  startRound,
} from '../src/party.js';
import {
  type PlayerView,
  apply as applyRound,
  createRound,
  currentActor,
  viewFor,
} from '../src/round.js';
import { amZug } from './vorbehaltshilfe.js';

const FOUR = [0, 1, 2, 3];

/** Spielt eine ganze Partie ausschliesslich mit Bots einer Stufe. */
function botParty(party: PartyState, level?: BotLevel): PartyState {
  let guard = 0;
  while (!party.finished && guard++ < 500) {
    party = startRound(party);

    let steps = 0;
    while (party.current && steps++ < 500) {
      const seat = amZug(party.current);
      if (seat === null) break;
      const action = botAction(viewFor(party.current, seat), level);
      assert.notEqual(
        action,
        null,
        `Bot hat keine Aktion in Phase ${party.current.phase}`,
      );
      party = act(party, action!);
    }

    // Rundenpause: Alle tippen "Weiter", wie am echten Tisch.
    let warten = 0;
    while (inRundenpause(party) && warten++ < 10) {
      const offen = pauseSeats(party).filter((s) => !party.weiter.includes(s));
      party = act(party, { type: 'weiter', seat: offen[0]! });
    }
  }
  return party;
}

test('Bot: 1000 Partien laufen ohne Regelverstoss durch', () => {
  const rng = makeRng(13579);
  let soloParties = 0;

  for (let i = 0; i < 1000; i++) {
    /*
     * Die Ausloeser haengen an ihrer Grundregel — der Validator weist einen
     * Schweine-Ausloeser ohne Schweinchen ab. Deshalb werden die Wuerfel hier
     * vorher geworfen und dann verknuepft, statt sie im Objekt zu streuen.
     */
    const pflichtansage = rng() < 0.5;
    const schweinchen = rng() < 0.5;
    const rs = makeRuleSet({
      deck: rng() < 0.5 ? 'with9' : 'without9',
      rounds: 4,
      pflichtsolo: rng() < 0.7,
      pflichtansage,
      pflichtansageFolge: pflichtansage && rng() < 0.5,
      pflichtansageArmut: pflichtansage && rng() < 0.5,
      pflichtansageSchweine: pflichtansage && schweinchen && rng() < 0.5,
      feigling: rng() < 0.4,
      bock: true,
      bockTriggers: ['zeroResult', 'reAndKontra', 'solo'],
      schweinchen,
      superSchweine: rng() < 0.3,
      secondDulleBeatsFirst: rng() < 0.5,
      defusedDullen: rng() < 0.3,
    });

    const party = botParty(createParty(rs, FOUR, 20000 + i));

    assert.equal(party.finished, true, `Partie ${i} nicht beendet`);
    assert.equal(party.history.length, rs.rounds);
    assert.equal(Object.values(party.scores).reduce((a, b) => a + b, 0), 0);

    for (const summary of party.history) {
      assert.equal(
        summary.result.rePoints + summary.result.kontraPoints,
        240,
        `Partie ${i}, Runde ${summary.roundIndex}: Augensumme falsch`,
      );
      // Der Bot sagt nie freiwillig an. Angesagt wird nur, was Pflicht war.
      if (!rs.pflichtansage) {
        assert.equal(summary.announcements.re, false);
        assert.equal(summary.announcements.kontra, false);
        assert.equal(summary.announcements.reAbsage, 0);
        assert.equal(summary.announcements.kontraAbsage, 0);
      } else {
        /*
         * Mit Pflichtansage entstehen Absagen, ohne dass der Bot etwas gewollt
         * haette — jeder Ausloeser hebt die Stufe um eins. Mehr als VIER
         * koennen eine Partei nicht treffen: Schweine und Armut vor dem ersten
         * Stich, dazu der Bezugsstich und der Folgestich. Das ergibt Re plus
         * drei Absagen, also hoechstens Keine 30.
         *
         * Diese Obergrenze ist der eigentliche Riegel: Ein hoeherer Wert heisst,
         * dass eine Pflicht nachfeuert, statt genau einmal zu greifen. Genau
         * dieser Fehler steckte in der Hochzeit-Pruefung.
         */
        const grenze = 3;
        assert.ok(
          summary.announcements.reAbsage <= grenze,
          `Partie ${i}, Runde ${summary.roundIndex}: reAbsage ${summary.announcements.reAbsage} — hoechstens ${grenze} Stufen sind erzwingbar`,
        );
        assert.ok(
          summary.announcements.kontraAbsage <= grenze,
          `Partie ${i}, Runde ${summary.roundIndex}: kontraAbsage ${summary.announcements.kontraAbsage} — hoechstens ${grenze} Stufen sind erzwingbar`,
        );
      }
    }

    if (rs.pflichtsolo) {
      soloParties++;
      assert.deepEqual(
        [...party.soloPlayed].sort(),
        FOUR,
        `Partie ${i}: Pflichtsolo-Zyklus unvollstaendig`,
      );
    }
  }

  assert.ok(soloParties > 500, 'Zu wenige Partien mit Pflichtsolo getestet');
});

/*
 * Die Kartenzaehler-Faustregel heisst seit dem 29.11.2026 „Experte" (siehe
 * Kopf von bot.ts), der Such-Bot ist der neue Genie. Der Lauf ueber 500
 * Partien prueft weiter den Kartenzaehler; der Such-Bot bekommt unten einen
 * eigenen, kleineren — er rechnet je Zug Stichproben durch und waere mit 500
 * Partien minutenlang beschaeftigt.
 */
for (const [stufe, partien] of [['experte', 500], ['genie', 4]] as const)
test(`${stufe}: ${partien} Partien laufen ohne Regelverstoss durch`, () => {
  // Der Kartenzaehler zaehlt Karten, sagt Re/Kontra und Soli an und liest die
  // Stichhistorie — deutlich mehr bewegliche Teile als bei den anderen Stufen.
  // Der Such-Bot baut daraus zusaetzlich ganze Kartenverteilungen.
  // act() validiert jeden Zug, ein illegaler Zug bricht den Lauf hier ab.
  const rng = makeRng(24680);
  for (let i = 0; i < partien; i++) {
    const pflichtansage = rng() < 0.5;
    const schweinchen = rng() < 0.5;
    const rs = makeRuleSet({
      deck: rng() < 0.5 ? 'with9' : 'without9',
      rounds: 4,
      pflichtsolo: rng() < 0.7,
      pflichtansage,
      pflichtansageSchweine: pflichtansage && schweinchen && rng() < 0.5,
      pflichtansageImSolo: pflichtansage && rng() < 0.5,
      announcements: true,
      absagen: true,
      hochzeit: true,
      armut: true,
      schweinchen,
      superSchweine: rng() < 0.3,
      secondDulleBeatsFirst: rng() < 0.5,
      defusedDullen: rng() < 0.3,
    });

    const party = botParty(createParty(rs, FOUR, 50000 + i), stufe);

    assert.equal(party.finished, true, `${stufe}-Partie ${i} nicht beendet`);
    assert.equal(Object.values(party.scores).reduce((a, b) => a + b, 0), 0);
    for (const summary of party.history) {
      assert.equal(
        summary.result.rePoints + summary.result.kontraPoints,
        240,
        `${stufe}-Partie ${i}, Runde ${summary.roundIndex}: Augensumme falsch`,
      );
    }
  }
});

test('Bot nimmt eine Armut nie an', () => {
  const rs = makeRuleSet({ rounds: 4, armut: true, pflichtsolo: false });
  let party = startRound(createParty(rs, FOUR, 777));

  // Vorbehaltsabfrage: erster Sitz mit Armut sagt sie an, Rest gesund.
  let announced = false;
  while (party.current && party.current.phase === 'vorbehalt') {
    const st = party.current;
    const seat = amZug(st)!;
    const view = viewFor(st, seat);
    const takeArmut = !announced && view.allowedVorbehalte.includes('armut');
    if (takeArmut) announced = true;
    party = act(party, {
      type: 'vorbehalt',
      seat,
      kind: takeArmut ? 'armut' : null,
    });
  }

  if (!announced) return; // in dieser Verteilung keine Armut moeglich

  // Alle Kandidaten sind Bots: keiner nimmt an, es muss neu gegeben werden.
  let steps = 0;
  while (party.current && steps++ < 10) {
    const seat = amZug(party.current)!;
    const action = botAction(viewFor(party.current, seat))!;
    assert.notEqual(action.type, 'armutAccept', 'Bot darf keine Armut annehmen');
    party = act(party, action);
  }
  assert.equal(party.roundIndex, 0, 'Neugabe darf die Runde nicht weiterzaehlen');
  assert.equal(party.attempt, 1);
});

test('Bot sagt bei Vorfuehrung ein Solo an', () => {
  const rs = makeRuleSet({ rounds: 4, pflichtsolo: true });
  const party = startRound(createParty(rs, FOUR, 909));
  const forced = party.current!.forcedSoloSeat;
  assert.notEqual(forced, null);

  const action = botAction(viewFor(party.current!, forced!))!;
  assert.equal(action.type, 'vorbehalt');
  assert.equal((action as { kind: unknown }).kind, 'solo');
});

test('Bot lehnt die moralische Pflichtansage ab und bestaetigt die zwingende', () => {
  const base = {
    seat: 1,
    isMyTurn: false,
  } as unknown as PlayerView;

  const moral = {
    ...base,
    pendingPflichtansage: { seat: 1, trickPoints: 29, canDecline: true },
  } as PlayerView;
  assert.deepEqual(botAction(moral), {
    type: 'confirmPflichtansage',
    seat: 1,
    accept: false,
  });

  const mandatory = {
    ...base,
    pendingPflichtansage: { seat: 1, trickPoints: 32, canDecline: false },
  } as PlayerView;
  assert.deepEqual(botAction(mandatory), {
    type: 'confirmPflichtansage',
    seat: 1,
    accept: true,
  });
});

const mk = (key: string, id: number) => ({
  suit: key[0] as 'C' | 'S' | 'H' | 'D',
  rank: key.slice(1) as 'A' | 'T' | 'K' | 'Q' | 'J' | '9',
  id,
});
const VOLLE_HAENDE = { 0: 9, 1: 9, 2: 9, 3: 9 };

test('Kartenwahl: verheizt das Karo-Ass nicht, wenn noch zwei drueberkommen', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Gegner fuehrt mit Karo-Koenig, der Bot sitzt an zweiter Stelle. Er
  // koennte mit Dulle oder Karo-Ass stechen. Beides waere falsch: Das Ass
  // schlagen achtzehn von sechsundzwanzig Truempfen, und fuer vier Augen
  // gibt niemand die Dulle her. Also ziehen lassen.
  const view = {
    seat: 2,
    order,
    myParty: 're',
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('DK', 1), seat: 1 }],
    legal: [mk('HT', 2), mk('DA', 3), mk('D9', 4)],
    hand: [mk('HT', 2), mk('DA', 3), mk('D9', 4)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 4, 'soll die Karo-Neun abwerfen');
});

test('Kartenwahl: als Letzter nimmt er den Stich auch mit dem Ass', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Derselbe Stich, nur sitzt der Bot als Letzter. Jetzt kann niemand mehr
  // drueber, und die knappste ausreichende Karte ist genau richtig.
  const view = {
    seat: 3,
    order,
    myParty: 're',
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [
      { card: mk('DT', 1), seat: 0 },
      { card: mk('D9', 5), seat: 1 },
      { card: mk('DK', 6), seat: 2 },
    ],
    legal: [mk('HT', 2), mk('DA', 3)],
    hand: [mk('HT', 2), mk('DA', 3)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3, 'soll mit dem Karo-Ass nehmen');
});

test('Kartenwahl: muss er stechen, nimmt er die billigste Gewinnkarte', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Karo-Zehn angespielt, Bot an zweiter Stelle, und beide seiner Trumpf-
  // karten gewinnen. Dann die Kreuz-Dame: Sie haelt den Stich und kostet
  // drei Augen statt elf.
  const view = {
    seat: 2,
    order,
    myParty: 're',
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('DT', 1), seat: 1 }],
    legal: [mk('DA', 2), mk('CQ', 3)],
    hand: [mk('DA', 2), mk('CQ', 3), mk('S9', 4)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3, 'soll die Kreuz-Dame nehmen');
});

test('Anspiel: Fehl-Ass statt der billigsten Karte', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Frueher legte der Bot hier die Karo-Neun ab - also einen Trumpf,
  // verschenkt. Ein Ass, das man aufhebt, wird spaeter gestochen.
  const hand = [mk('D9', 1), mk('SA', 2), mk('S9', 3), mk('H9', 4)];
  const view = {
    seat: 0,
    order,
    myParty: 're',
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [],
    legal: hand,
    hand,
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 2, 'soll das Pik-Ass anspielen');
});

test('Kartenwahl: schmiert, wenn ein bekannter Partner den Stich haelt', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'solo', solo: 'suitC' }, rs);
  const mk = (key: string, id: number) => ({
    suit: key[0] as 'C' | 'S' | 'H' | 'D',
    rank: key.slice(1) as 'A' | 'T' | 'K' | 'Q' | 'J' | '9',
    id,
  });

  const view = {
    seat: 2,
    order,
    myParty: 'kontra',
    knownParties: { 0: 're', 1: 'kontra', 2: 'kontra', 3: 'kontra' },
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('SA', 1), seat: 1 }],
    legal: [mk('ST', 2), mk('S9', 3), mk('SK', 4)],
    hand: [mk('ST', 2), mk('S9', 3), mk('SK', 4)],
  } as unknown as PlayerView;

  // Partner fuehrt mit dem Ass: die wertvollste Karte drauflegen.
  const chosen = chooseCard(view);
  assert.equal(chosen.id, 2);
  assert.equal(cardValue(chosen), 10);
});

test('Kartenwahl: wirft die billigste Karte ab, wenn nichts zu holen ist', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);
  const mk = (key: string, id: number) => ({
    suit: key[0] as 'C' | 'S' | 'H' | 'D',
    rank: key.slice(1) as 'A' | 'T' | 'K' | 'Q' | 'J' | '9',
    id,
  });

  const view = {
    seat: 2,
    order,
    myParty: 're',
    knownParties: {},
    currentTrick: [{ card: mk('HT', 1), seat: 1 }],
    legal: [mk('DA', 2), mk('D9', 3), mk('DK', 4)],
    hand: [mk('DA', 2), mk('D9', 3), mk('DK', 4)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3); // Karo-Neun, null Augen
});

test('Bot verschenkt weniger Augen als reiner Zufall', () => {
  // Kein Anspruch auf Spielstaerke. Die Heuristik soll aber messbar besser
  // sein als zufaelliges Kartenlegen, sonst waere sie ihren Code nicht wert.
  // Sitze 0 und 2 spielen mit Heuristik, 1 und 3 rein zufaellig.
  const rng = makeRng(2468);
  const rs = makeRuleSet({ rounds: 4, pflichtsolo: false, pflichtansage: false });

  let botPoints = 0;
  let randomPoints = 0;

  for (let i = 0; i < 400; i++) {
    let state = createRound(rs, FOUR, i % 4, 60000 + i);

    let steps = 0;
    while (state.phase !== 'finished' && state.phase !== 'redeal' && steps++ < 200) {
      const seat = amZug(state);
      if (seat === null) break;
      const view = viewFor(state, seat);

      if (state.phase === 'playing' && (seat === 1 || seat === 3)) {
        const card = view.legal[Math.floor(rng() * view.legal.length)];
        state = applyRound(state, { type: 'playCard', seat, cardId: card.id });
        continue;
      }
      const action = botAction(view);
      // "weiter" gehoert zur Partie-Maschine; auf Rundenebene ist Schluss.
      if (!action || action.type === 'weiter') break;
      state = applyRound(state, action);
    }

    if (state.phase !== 'finished') continue;

    for (const trick of state.tricks) {
      const pts = sumValues(trick.played.map((p) => p.card));
      if (trick.winnerSeat === 0 || trick.winnerSeat === 2) botPoints += pts;
      else randomPoints += pts;
    }
  }

  assert.ok(
    botPoints > randomPoints * 1.05,
    `Heuristik kaum besser als Zufall: ${botPoints} gegen ${randomPoints}`,
  );
});

test('Partei: erkennt den Partner an der gespielten Kreuz-Dame', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Sitz 1 hat irgendwann eine Kreuz-Dame gelegt. Die Runde fuehrt ihn
  // seitdem als Re - dauerhaft, auch viele Stiche spaeter. Der Bot ist
  // selbst Re, also ist Sitz 1 sein Partner und sein Ass wird geschmiert.
  const view = {
    seat: 2,
    order,
    gameType: { kind: 'normal' },
    myParty: 're',
    knownParties: { 1: 're' },
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('SA', 1), seat: 1 }],
    legal: [mk('ST', 2), mk('S9', 3)],
    hand: [mk('ST', 2), mk('S9', 3)],
  } as unknown as PlayerView;

  const gewaehlt = chooseCard(view);
  assert.equal(gewaehlt.id, 2, 'soll die Pik-Zehn schmieren');
  assert.equal(cardValue(gewaehlt), 10);
});

test('Partei: schmiert nicht auf den Gegner, der die Kreuz-Dame zeigte', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Gleiche Lage, aber der Bot ist Kontra. Sitz 1 ist damit Gegner, und
  // sein Ass bekommt die billigste Karte statt der Zehn.
  const view = {
    seat: 2,
    order,
    gameType: { kind: 'normal' },
    myParty: 'kontra',
    knownParties: { 1: 're' },
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('SA', 1), seat: 1 }],
    legal: [mk('ST', 2), mk('S9', 3)],
    hand: [mk('ST', 2), mk('S9', 3)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3, 'soll die Pik-Neun abwerfen');
});

test('Partei: eine einzelne Kreuz-Dame verraet nichts ueber die uebrigen Sitze', () => {
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  // Sitz 1 zeigte eine Kreuz-Dame, ist also Re. Ueber Sitz 3 folgt daraus
  // nichts: Sitz 1 koennte beide Damen halten und still allein spielen.
  // Also wird auf Sitz 3 nicht geschmiert.
  const view = {
    seat: 2,
    order,
    gameType: { kind: 'normal' },
    myParty: 'kontra',
    knownParties: { 1: 're' },
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('SA', 1), seat: 3 }],
    legal: [mk('ST', 2), mk('S9', 3)],
    hand: [mk('ST', 2), mk('S9', 3)],
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3, 'soll nicht schmieren');
});

test('Vorbehalt: sagt an, was die Hand vorgibt — Solo nur mit starkem Blatt', () => {
  // `vorbehaltOffen` statt `isMyTurn`: Die Abfrage laeuft gleichzeitig, dabei
  // ist niemand einzeln am Zug.
  const base = {
    seat: 1,
    isMyTurn: false,
    vorbehaltOffen: true,
    phase: 'vorbehalt',
    forcedSolo: false,
  };

  const faelle: { erlaubt: string[]; erwartet: string | null }[] = [
    { erlaubt: ['solo', 'schmeiss'], erwartet: 'schmeiss' },
    { erlaubt: ['solo', 'armut'], erwartet: 'armut' },
    { erlaubt: ['solo', 'hochzeit'], erwartet: 'hochzeit' },
    // Nur ein Solo im Angebot, aber kein starkes Blatt (Sicht ohne Hand):
    // der Bot bleibt gesund, statt blind ein Solo anzusagen.
    { erlaubt: ['solo'], erwartet: null },
    { erlaubt: [], erwartet: null },
    // Schmeissen geht vor: eine Hand, die man wegwerfen darf, spielt man nicht.
    { erlaubt: ['schmeiss', 'armut', 'hochzeit'], erwartet: 'schmeiss' },
  ];

  for (const f of faelle) {
    const view = { ...base, allowedVorbehalte: f.erlaubt } as unknown as PlayerView;
    const action = botAction(view)!;
    assert.equal(action.type, 'vorbehalt');
    assert.equal(
      (action as { kind: unknown }).kind,
      f.erwartet,
      `bei [${f.erlaubt.join(', ')}]`,
    );
  }

  // Starkes Solo-Blatt: zehn Karten, alle in der oberen Trumpfordnung der
  // angebotenen Variante. Jetzt sagt der Bot das Solo an — genau dafuer, dass
  // er bei Pflichtsolo nicht jede Runde vorgefuehrt wird.
  const trumps = ['HT', 'CQ', 'SQ', 'HQ', 'DQ', 'CJ', 'SJ', 'HJ', 'DJ', 'DA'];
  const hand = trumps.map((k, i) => ({ id: i, suit: k[0], rank: k.slice(1) }));
  const stark = {
    ...base,
    allowedVorbehalte: ['solo'],
    soloOptions: ['suitD'],
    soloVorschau: { suitD: { trumps } },
    hand,
  } as unknown as PlayerView;
  const soloAction = botAction(stark)! as { type: string; kind: string; solo: string };
  assert.equal(soloAction.type, 'vorbehalt');
  assert.equal(soloAction.kind, 'solo');
  assert.equal(soloAction.solo, 'suitD');

  // Anfaenger bleibt auch mit starkem Blatt gesund — er sagt nie an.
  const anf = botAction(stark, 'anfaenger')! as { kind: unknown };
  assert.equal(anf.kind, null);
});

// --- Zwei Fehler, die am Tisch aufgefallen sind ---

test('Schmieren: muss der Partner ueberstochen werden, dann knapp statt teuer', () => {
  // Der Partner haelt den Stich sicher (Karo-Dame), der Bot hat aber nur noch
  // Karten, die DARUEBER liegen — er kann gar nicht schmieren, ohne den
  // eigenen Partner zu ueberholen. Der Stich bleibt so oder so in der Partei;
  // es geht nur darum, moeglichst wenig dafuer auszugeben. Frueher griff hier
  // die Regel „wertvollste Karte" weiter und warf die Dulle (zehn Augen,
  // hoechster Trumpf) auf einen Stich, den die Herz-Dame genauso holt.
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  const view = {
    seat: 2,
    gameType: { kind: 'normal' },
    order,
    myParty: 're',
    // Der Partner ist bekannt: er hat schon eine Kreuz-Dame gelegt.
    knownParties: { 1: 're' },
    handCounts: VOLLE_HAENDE,
    currentTrick: [{ card: mk('DQ', 1), seat: 1 }],
    legal: [mk('HT', 2), mk('CQ', 3), mk('HQ', 4)],
    hand: [mk('HT', 2), mk('CQ', 3), mk('HQ', 4)],
    alleStiche: [],
    secondDulleBeatsFirst: false,
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 4, 'die Herz-Dame reicht, die Dulle bleibt liegen');
  assert.equal(chooseCard(view, 'experte').id, 4, 'der Experte (Kartenzaehler) genauso');
});

test('Schmieren bleibt Schmieren, solange eine Karte den Partner nicht ueberholt', () => {
  // Gegenprobe zum Test darueber: Sobald es eine Karte gibt, die UNTER dem
  // Partner bleibt, wird wieder die wertvollste davon geschmiert. Sonst haette
  // die Korrektur das Schmieren ganz abgeschafft.
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  const view = {
    seat: 2,
    gameType: { kind: 'normal' },
    order,
    myParty: 're',
    knownParties: { 1: 're' },
    handCounts: VOLLE_HAENDE,
    // Der Partner haelt mit der Kreuz-Dame — die ueberholt hier niemand.
    currentTrick: [{ card: mk('CQ', 1), seat: 1 }],
    legal: [mk('DA', 2), mk('D9', 3), mk('DJ', 4)],
    hand: [mk('DA', 2), mk('D9', 3), mk('DJ', 4)],
    secondDulleBeatsFirst: false,
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 2, 'elf Augen auf den sicheren Partnerstich');
});

test('Solo: der Solist laesst keinen dicken Stich vorbei, es holt ihn niemand fuer ihn', () => {
  // Der Fall aus dem Herz-Solo: Ein Gegner haelt den Stich mit dem Karo-Buben,
  // dreizehn Augen liegen drin. Der Genie liess ziehen, weil seine Grenze bei
  // fuenfzehn Augen stand — eine Grenze, die einen Partner voraussetzt. Der
  // Solist hat keinen: Was er vorbeilaesst, zaehlt gegen ihn.
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'solo', solo: 'suitH' }, rs);

  const view = {
    seat: 2,
    gameType: { kind: 'solo', solo: 'suitH' },
    order,
    myParty: 're',
    knownParties: { 0: 'kontra', 1: 'kontra', 3: 'kontra' },
    handCounts: { 0: 8, 1: 8, 2: 8, 3: 8 },
    // Ass-Karo (Fehl, elf Augen) angespielt, ein Gegner sticht mit Karo-Bube.
    currentTrick: [
      { card: mk('DA', 1), seat: 0 },
      { card: mk('DJ', 2), seat: 1 },
    ],
    legal: [mk('DQ', 3), mk('DJ', 4), mk('H9', 5)],
    hand: [mk('DQ', 3), mk('DJ', 4), mk('H9', 5)],
    alleStiche: [],
    secondDulleBeatsFirst: false,
  } as unknown as PlayerView;

  // Die Karo-Dame schlaegt den Buben; der zweite Karo-Bube liegt gleichauf und
  // kann den Stich gar nicht gewinnen.
  assert.equal(chooseCard(view, 'experte').id, 3, 'Experte (Kartenzaehler) sticht mit der Karo-Dame');

  // Gegenprobe: Ist Karo schon einmal gelaufen, darf er wieder vorsichtig
  // sein — die Fetten sind dann meist durch, und hinter ihm sticht leicht
  // jemand drueber. Im Normalspiel, wo der Partner den Stich noch holen kann.
  const gelaufen = {
    ...view,
    gameType: { kind: 'normal' },
    knownParties: {},
    alleStiche: [
      {
        played: [
          { card: mk('DK', 90), seat: 0 },
          { card: mk('D9', 91), seat: 1 },
          { card: mk('DA', 92), seat: 2 },
          { card: mk('D9', 93), seat: 3 },
        ],
        winnerSeat: 2,
      },
    ],
  } as unknown as PlayerView;
  assert.notEqual(
    chooseCard(gelaufen, 'experte').id,
    3,
    'in der zweiten Runde der Farbe bleibt er vorsichtig',
  );
});

test('Fehl laeuft zum ersten Mal: der Bot sticht, statt Augen nachzuwerfen', () => {
  // Der Fall aus der Hochzeit, Runde 4: Herz-Koenig angespielt, ein Gegner
  // legt das Herz-Ass drauf, der Bot ist blank in Herz. Er hatte den Fuchs
  // (elf Augen) und das Kreuz-Ass (auch elf). Weil ihm der Fuchs zum Stechen
  // zu teuer war, warf er das Kreuz-Ass ab — elf Augen sicher an den Gegner,
  // um elf Augen vielleicht zu retten. Und der Fuchs wird spaeter doch
  // gefangen.
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  const view = {
    seat: 2,
    gameType: { kind: 'hochzeit' },
    order,
    // Ungeklaerte Hochzeit: Der Bot kennt seine Partei noch gar nicht.
    myParty: null,
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [
      { card: mk('HK', 1), seat: 0 },
      { card: mk('HA', 2), seat: 1 },
    ],
    legal: [mk('DA', 3), mk('CA', 4), mk('SK', 5)],
    hand: [mk('DA', 3), mk('CA', 4), mk('SK', 5)],
    alleStiche: [],
    secondDulleBeatsFirst: false,
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 3, 'mit dem Fuchs stechen statt das Ass abwerfen');
  assert.equal(chooseCard(view, 'experte').id, 3, 'der Experte (Kartenzaehler) genauso');
});

test('Abwerfen bleibt richtig, wenn es wirklich billiger ist', () => {
  // Gegenprobe: Dieselbe Lage, aber der Bot hat eine wertlose Karte uebrig
  // UND die Farbe ist schon gelaufen. Dann wirft er sie ab und behaelt den
  // Fuchs — die Vorsicht von vorher gilt weiter, sie hat nur eine
  // Gegenrechnung bekommen.
  const rs = makeRuleSet();
  const order = buildOrder({ kind: 'normal' }, rs);

  const view = {
    seat: 2,
    gameType: { kind: 'normal' },
    order,
    myParty: 'kontra',
    knownParties: {},
    handCounts: VOLLE_HAENDE,
    currentTrick: [
      { card: mk('HK', 1), seat: 0 },
      { card: mk('HA', 2), seat: 1 },
    ],
    legal: [mk('DA', 3), mk('S9', 4), mk('SK', 5)],
    hand: [mk('DA', 3), mk('S9', 4), mk('SK', 5)],
    // Herz lief schon einmal — angespielt mit der Neun, nicht mit der Dulle:
    // die ist Trumpf und zaehlt als Trumpfanspiel, nicht als Herz.
    alleStiche: [
      {
        played: [
          { card: mk('H9', 80), seat: 0 },
          { card: mk('HA', 81), seat: 1 },
          { card: mk('HK', 82), seat: 2 },
          { card: mk('H9', 83), seat: 3 },
        ],
        winnerSeat: 1,
      },
    ],
    secondDulleBeatsFirst: false,
  } as unknown as PlayerView;

  assert.equal(chooseCard(view).id, 4, 'die Pik-Neun kostet nichts, der Fuchs bleibt');
});

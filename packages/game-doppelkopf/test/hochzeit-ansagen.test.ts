/**
 * Ansagen in der Hochzeit.
 *
 * Bis zur Klaerung steht nur die Partei der Braut fest. Frueher buchte eine
 * Ansage davor fuer jeden anderen Kontra, auch fuer den Sitz, der gleich darauf
 * ihr Partner wurde: Seine Ansage blieb bei den Gegnern stehen. Ausserdem war
 * die Frist nach einer spaeten Klaerung schon abgelaufen, bevor jemand wusste,
 * fuer welche Partei er ansagt.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isClubQueen, sumValues } from '../src/cards.js';
import { doppelkopf } from '../src/adapter.js';
import { servingSuit, strength } from '../src/order.js';
import { createParty, startRound } from '../src/party.js';
import { type RuleSet, makeRuleSet } from '../src/ruleset.js';
import {
  type RoundState,
  RuleViolation,
  apply,
  createRound,
  currentActor,
  viewFor,
  vorbehaltOffen,
} from '../src/round.js';

const SEATS = [0, 1, 2, 3];

const BASIS: Partial<RuleSet> = {
  hochzeit: true,
  hochzeitClarifyTricks: 3,
  armut: false,
  pflichtsolo: false,
  schweinchen: true,
};
const PFLICHT: Partial<RuleSet> = {
  ...BASIS,
  pflichtansage: true,
  pflichtansageSchweine: true,
};

interface Hochzeit {
  readonly state: RoundState;
  readonly braut: number;
}

/** Bringt einen Keim bis zum ersten Stich einer angesagten Hochzeit. */
function angesagt(rs: RuleSet, seed: number): Hochzeit | null {
  let state = createRound(rs, SEATS, 0, seed);
  const braut = SEATS.find((s) => state.hands[s]!.filter(isClubQueen).length === 2);
  if (braut === undefined) return null;
  while (state.phase === 'vorbehalt') {
    const seat = vorbehaltOffen(state)[0]!;
    state = apply(state, {
      type: 'vorbehalt',
      seat,
      kind: seat === braut ? 'hochzeit' : null,
    });
  }
  return state.phase === 'playing' ? { state, braut } : null;
}

/**
 * Spielt einen Stich. Entweder will die Braut ihn machen (sie legt ihre beste
 * Karte, alle anderen ihre schlechteste) oder sie will ihn loswerden. Ob es
 * klappt, entscheiden die Blaetter: Der Keim wird danach ausgesucht.
 */
function stich(state: RoundState, braut: number, brautWill: boolean): RoundState {
  const vorher = state.tricks.length;
  while (state.phase === 'playing' && state.tricks.length === vorher) {
    const seat = currentActor(state)!;
    const sicht = viewFor(state, seat);
    const erste = sicht.currentTrick[0]?.card ?? null;
    const wert = (c: (typeof sicht.legal)[number]) =>
      strength(c, sicht.order, servingSuit(erste ?? c, sicht.order));
    const sortiert = [...sicht.legal].sort((a, b) => wert(a) - wert(b));
    const hoch = (seat === braut) === brautWill;
    const karte = hoch ? sortiert[sortiert.length - 1]! : sortiert[0]!;
    state = apply(state, { type: 'playCard', seat, cardId: karte.id });
  }
  return state;
}

/** Spielt bis zum Klaerungsstich `nr`; null, wenn er nicht genau dort liegt. */
function bisKlaerung(h: Hochzeit, nr: number): RoundState | null {
  let state = h.state;
  for (let i = 1; i < nr; i++) {
    state = stich(state, h.braut, true);
    if (state.hochzeitResolved) return null;
  }
  state = stich(state, h.braut, false);
  return state.hochzeitResolved && state.reSeats.length === 2 ? state : null;
}

/** Sucht den ersten Keim, aus dem `bau` etwas macht. */
function suche<T>(
  patch: Partial<RuleSet>,
  bau: (h: Hochzeit) => T | null,
  hand: (state: RoundState) => boolean = () => true,
): T {
  const rs = makeRuleSet(patch);
  for (let seed = 0; seed < 60000; seed++) {
    if (!hand(createRound(rs, SEATS, 0, seed))) continue;
    const h = angesagt(rs, seed);
    const gebaut = h === null ? null : bau(h);
    if (gebaut !== null) return gebaut;
  }
  throw new Error('Kein passender Keim gefunden');
}

const halterVon = (state: RoundState) => SEATS.find((s) => state.schweinchen[s]);
const hatBraut = (state: RoundState) =>
  SEATS.some((s) => state.hands[s]!.filter(isClubQueen).length === 2);
const fremdeSchweine = (state: RoundState) => {
  const halter = halterVon(state);
  return (
    halter !== undefined &&
    hatBraut(state) &&
    state.hands[halter]!.filter(isClubQueen).length < 2
  );
};
const parteiVon = (state: RoundState, seat: number) =>
  state.reSeats.includes(seat) ? 're' : 'kontra';
const augenDesLetzten = (state: RoundState) =>
  sumValues(state.tricks[state.tricks.length - 1]!.played.map((p) => p.card));

test('Hochzeit: vor der Klaerung sagt nur die Braut an', () => {
  const { state, braut } = suche(BASIS, (h) => h);

  assert.equal(viewFor(state, braut).myParty, 're');
  for (const seat of SEATS.filter((s) => s !== braut)) {
    assert.equal(viewFor(state, seat).myParty, null, `Sitz ${seat} kennt seine Partei nicht`);
    assert.deepEqual(viewFor(state, seat).announceOptions, [], `Sitz ${seat}`);
    assert.throws(() => apply(state, { type: 'announce', seat, level: 0 }), RuleViolation);
  }
  assert.deepEqual(viewFor(state, braut).announceOptions, [0]);
  const nachRe = apply(state, { type: 'announce', seat: braut, level: 0 });
  assert.equal(nachRe.announcements.re, true);
  assert.equal(nachRe.announcements.kontra, false);
});

test('Hochzeit: das Spielmodul bietet die Ansage erst nach der Klaerung an', () => {
  const rs = makeRuleSet(BASIS);
  const party = startRound(createParty(rs, SEATS, 1));
  const ansagen = (current: RoundState, seat: number) =>
    doppelkopf
      .legalActions({ ...party, current }, seat)
      .filter((a) => a.type === 'announce');

  const { vorher, nachher, braut } = suche(BASIS, (h) => {
    const geklaert = bisKlaerung(h, 2);
    return geklaert && { vorher: h.state, nachher: geklaert, braut: h.braut };
  });
  for (const seat of SEATS) {
    assert.equal(ansagen(vorher, seat).length, seat === braut ? 1 : 0, `Sitz ${seat} vorher`);
    assert.deepEqual(
      ansagen(nachher, seat),
      [{ type: 'announce', seat, level: 0 }],
      `Sitz ${seat} nach der Klaerung`,
    );
  }
});

for (const nr of [1, 2, 3]) {
  test(`Hochzeit, Klaerung in Stich ${nr}: danach darf jeder noch ansagen`, () => {
    const state = suche(BASIS, (h) => bisKlaerung(h, nr));
    for (const seat of SEATS) {
      assert.equal(state.cardsPlayed[seat], nr);
      assert.equal(viewFor(state, seat).myParty, parteiVon(state, seat));
      assert.deepEqual(viewFor(state, seat).announceOptions, [0], `Sitz ${seat}`);
      const danach = apply(state, { type: 'announce', seat, level: 0 });
      assert.equal(danach.announcements.re, parteiVon(state, seat) === 're');
      assert.equal(danach.announcements.kontra, parteiVon(state, seat) === 'kontra');
    }

    // Mit der naechsten eigenen Karte ist die Frist fuer Re und Kontra um.
    const seat = state.turn;
    const cardId = viewFor(state, seat).legal[0]!.id;
    const gelegt = apply(state, { type: 'playCard', seat, cardId });
    assert.deepEqual(viewFor(gelegt, seat).announceOptions, []);
    assert.throws(() => apply(gelegt, { type: 'announce', seat, level: 0 }), RuleViolation);
  });

  for (const ziel of ['re', 'kontra'] as const) {
    test(`Hochzeit, Klaerung in Stich ${nr}: fremde Schweine zaehlen fuer ${ziel}`, () => {
      const { start, state, halter } = suche(
        PFLICHT,
        (h) => {
          const geklaert = bisKlaerung(h, nr);
          const sitz = halterVon(h.state)!;
          if (geklaert === null || parteiVon(geklaert, sitz) !== ziel) return null;
          return { start: h.state, state: geklaert, halter: sitz };
        },
        fremdeSchweine,
      );

      assert.equal(start.pendingPflichtansage, null, 'vor der Klaerung ist nichts offen');
      assert.equal(state.pendingPflichtansage?.seat, halter);
      assert.equal(state.pendingPflichtansage?.reason, 'schweine');

      const danach = apply(state, {
        type: 'confirmPflichtansage',
        seat: halter,
        accept: true,
      });
      assert.deepEqual(danach.ansagen, [{ seat: halter, level: 0 }]);
      assert.equal(danach.announcements.re, ziel === 're');
      assert.equal(danach.announcements.kontra, ziel === 'kontra');
    });
  }
}

test('Hochzeit ohne Partner: auch danach darf jeder noch ansagen', () => {
  const state = suche(BASIS, (h) => {
    let lauf = h.state;
    for (let i = 0; i < 3; i++) lauf = stich(lauf, h.braut, true);
    return lauf.hochzeitResolved && lauf.reSeats.length === 1 ? lauf : null;
  });
  for (const seat of SEATS) {
    assert.equal(state.cardsPlayed[seat], 3);
    assert.deepEqual(viewFor(state, seat).announceOptions, [0], `Sitz ${seat}`);
  }
});

test('Hochzeit: Schweine und fetter Klaerungsstich verpflichten nacheinander', () => {
  const { state, halter } = suche(
    PFLICHT,
    (h) => {
      const geklaert = bisKlaerung(h, 1);
      if (geklaert === null || augenDesLetzten(geklaert) < 30) return null;
      return { state: geklaert, halter: halterVon(h.state)! };
    },
    fremdeSchweine,
  );
  const gewinner = state.tricks[0]!.winnerSeat;

  assert.equal(state.pendingPflichtansage?.seat, halter);
  assert.equal(state.pendingPflichtansage?.reason, 'schweine');

  const zweite = apply(state, { type: 'confirmPflichtansage', seat: halter, accept: true });
  assert.equal(zweite.pendingPflichtansage?.seat, gewinner);
  assert.equal(zweite.pendingPflichtansage?.reason, 'hochzeit');

  const fertig = apply(zweite, {
    type: 'confirmPflichtansage',
    seat: gewinner,
    accept: true,
  });
  assert.equal(fertig.pendingPflichtansage, null);
  assert.deepEqual(fertig.pflichtansageWarteschlange, []);
  assert.equal(fertig.pflichtansageKette, true, 'der Klaerungsstich verlaengert die Kette');
  // Gleiche Partei: die zweite Pflicht hebt sie um eine Stufe. Sonst sagt jede
  // Partei fuer sich an.
  const gleich = parteiVon(state, halter) === parteiVon(state, gewinner);
  assert.deepEqual(fertig.ansagen, [
    { seat: halter, level: 0 },
    { seat: gewinner, level: gleich ? 1 : 0 },
  ]);
});

test('Hochzeit: haelt die Braut die Schweine, ist sie vor dem ersten Stich dran', () => {
  const { start, geklaert, braut } = suche(
    PFLICHT,
    (h) => {
      const danach = apply(h.state, {
        type: 'confirmPflichtansage',
        seat: h.braut,
        accept: true,
      });
      const ende = bisKlaerung({ state: danach, braut: h.braut }, 1);
      if (ende === null || augenDesLetzten(ende) >= 29) return null;
      return { start: h.state, geklaert: ende, braut: h.braut };
    },
    (state) => {
      const halter = halterVon(state);
      return (
        halter !== undefined && state.hands[halter]!.filter(isClubQueen).length === 2
      );
    },
  );
  assert.equal(start.pendingPflichtansage?.seat, braut);
  assert.equal(start.pendingPflichtansage?.reason, 'schweine');
  assert.equal(geklaert.announcements.re, true);
  assert.equal(geklaert.pendingPflichtansage, null, 'nach der Klaerung nicht noch einmal');
});

test('Hochzeit: eine Runde von vor dieser Regel verpflichtet niemanden doppelt', () => {
  // Dort hat der fremde Halter sein Kontra schon vor dem ersten Stich gesagt.
  const { state, halter } = suche(
    PFLICHT,
    (h) => {
      const sitz = halterVon(h.state)!;
      const alt: RoundState = {
        ...h.state,
        announcements: { ...h.state.announcements, kontra: true },
        ansagen: [{ seat: sitz, level: 0 }],
      };
      const geklaert = bisKlaerung({ state: alt, braut: h.braut }, 1);
      if (geklaert === null || augenDesLetzten(geklaert) >= 29) return null;
      return { state: geklaert, halter: sitz };
    },
    fremdeSchweine,
  );
  assert.equal(state.pendingPflichtansage, null);
  assert.deepEqual(state.ansagen, [{ seat: halter, level: 0 }]);
});

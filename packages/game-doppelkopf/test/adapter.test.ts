/**
 * Der Adapter ist die einzige Stelle, an der Plattform und Engine einander
 * kennen. Diese Tests sichern die Zusagen, auf die sich Server und Client
 * verlassen: legalActions ist vollstaendig, und die Zuschauersicht enthaelt
 * unter keinen Umstaenden eine Hand.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { doppelkopf } from '../src/adapter.js';
import { makeRuleSet } from '../src/ruleset.js';
import { type PartyState, act } from '../src/party.js';
import { allowedVorbehalte, vorbehaltOffen } from '../src/round.js';

const CONFIG = makeRuleSet({ pflichtansage: true, announcements: true, absagen: true });

/**
 * Acht Runden, nicht vier. Eine Partie ueber genau so viele Runden, wie es
 * offene Pflichtsoli gibt, wird ab der ersten Runde vorgefuehrt; "gesund" gibt
 * es dann richtigerweise nicht. Fuer die allgemeinen Tests braucht es also
 * eine laengere Partie. Der Vorfuehrfall wird direkt darunter geprueft.
 */
function newParty(patch = {}): PartyState {
  return doppelkopf.createParty({
    config: makeRuleSet({ ...CONFIG, ...patch }),
    seats: 4,
    rounds: 8,
    seed: 12345,
  });
}

test('legalActions bietet in der Vorbehaltsabfrage immer auch "gesund" an', () => {
  const party = newParty();
  const seat = vorbehaltOffen(party.current!)[0]!;

  const actions = doppelkopf.legalActions(party, seat);
  const gesund = actions.filter((a) => a.type === 'vorbehalt' && a.kind === null);
  assert.equal(gesund.length, 1, '"gesund" fehlt, der Sitz koennte nicht passen');
});

/**
 * Vorfuehr-Regel: Sind nur noch so viele Runden offen wie Pflichtsoli, wird
 * vorgefuehrt. Bei vier Spielern und vier Runden trifft das schon die erste
 * Runde, bei fuenf Spielern und fuenf Runden ebenso. Dem Vorgefuehrten bleibt
 * ausschliesslich das Solo, "gesund" ist dann keine Option.
 */
for (const [seats, rounds] of [
  [4, 4],
  [5, 5],
] as const) {
  test(`${seats} Spieler und ${rounds} Runden: es wird ab der ersten Runde vorgefuehrt`, () => {
    const party = doppelkopf.createParty({
      config: makeRuleSet({ ...CONFIG, pflichtsolo: true }),
      seats,
      rounds,
      seed: 12345,
    });

    const seat = doppelkopf.currentActor(party) as number;
    const actions = doppelkopf.legalActions(party, seat);

    assert.ok(actions.length > 0, 'der Vorgefuehrte muss handeln koennen');
    assert.ok(
      actions.every((a) => a.type === 'vorbehalt' && a.kind === 'solo'),
      'dem Vorgefuehrten bleibt ausschliesslich das Solo',
    );
    assert.equal(
      actions.filter((a) => a.type === 'vorbehalt' && a.kind === null).length,
      0,
      '"gesund" darf dem Vorgefuehrten nicht angeboten werden',
    );
  });
}

test('bei einer Vorfuehrung wird nur der Vorgefuehrte gefragt', () => {
  // Vier Runden, vier offene Pflichtsoli: Es wird ab Runde 1 vorgefuehrt.
  // Damit steht die Spielart fest - die uebrigen Sitze haben keine Wahl mehr.
  // Sie trotzdem der Reihe nach "gesund" klicken zu lassen ist eine Frage
  // ohne Antwortmoeglichkeit.
  const party = doppelkopf.createParty({
    config: makeRuleSet({ ...CONFIG, pflichtsolo: true }),
    seats: 4,
    rounds: 4,
    seed: 12345,
  });

  const vorgefuehrt = doppelkopf.currentActor(party) as number;
  for (let seat = 0; seat < 4; seat++) {
    if (seat === vorgefuehrt) continue;
    assert.deepEqual(
      doppelkopf.legalActions(party, seat),
      [],
      `Sitz ${seat} darf nicht gefragt werden`,
    );
  }

  // Nach der Soloansage geht es direkt ins Spiel, ohne weitere Abfrage.
  const solo = doppelkopf
    .legalActions(party, vorgefuehrt)
    .find((a) => a.type === 'vorbehalt' && a.kind === 'solo');
  assert.ok(solo);

  const danach = doppelkopf.act(party, vorgefuehrt, solo);
  assert.equal(danach.current?.phase, 'playing', 'keine weitere Vorbehaltsrunde');
  assert.equal(danach.current?.gameType.kind, 'solo');
});

test('ohne Vorfuehrung wird gleichzeitig gefragt: jeder Sitz darf erklaeren', () => {
  // Gegenprobe zur Vorfuehrung: Ohne sie ist NIEMAND einzeln am Zug, und
  // trotzdem hat jeder Sitz seine Vorbehaltsaktionen.
  const party = newParty();
  assert.equal(doppelkopf.currentActor(party), null, 'niemand ist einzeln dran');

  for (let seat = 0; seat < 4; seat++) {
    const gesund = doppelkopf
      .legalActions(party, seat)
      .find((a) => a.type === 'vorbehalt' && a.kind === null);
    assert.ok(gesund, `Sitz ${seat} muss erklaeren duerfen`);
  }

  // Wer erklaert hat, wird nicht noch einmal gefragt; die anderen schon.
  const gesund0 = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === null)!;
  const danach = doppelkopf.act(party, 0, gesund0);
  assert.equal(danach.current?.phase, 'vorbehalt');
  assert.deepEqual(doppelkopf.legalActions(danach, 0), [], 'Sitz 0 hat gesagt');
  assert.ok(doppelkopf.legalActions(danach, 1).length > 0, 'Sitz 1 schuldet noch');
});

test('eine ABWEICHENDE zweite Erklaerung weist die Engine ab', () => {
  // Sonst koennte man seine Erklaerung zuruecknehmen, nachdem man an den
  // Zurufen der anderen gehoert hat, wie sie stehen.
  const party = newParty();
  const gesund = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === null)!;
  const solo = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === 'solo')!;
  const danach = doppelkopf.act(party, 0, gesund);
  assert.throws(() => doppelkopf.act(danach, 0, solo));
});

test('dieselbe Erklaerung ein zweites Mal aendert nichts, statt abgewiesen zu werden', () => {
  // Der Tisch ist da, wo der Erklaerende hinwollte. Die Sicht, aus der der
  // zweite Tipp kam, war nur noch nicht auf dem Stand der eigenen Antwort.
  const party = newParty();
  const gesund = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === null)!;
  const danach = doppelkopf.act(party, 0, gesund);

  const nochmal = doppelkopf.act(danach, 0, gesund);
  assert.equal(
    nochmal,
    danach,
    'unveraendert BIS AUF DIE IDENTITAET - daran erkennt die Plattform die Wirkungslosigkeit',
  );
});

test('eine Erklaerung nach Ablauf der Frist aendert nichts, wenn sie dieselbe ist', () => {
  /**
   * Das Rennen, das den Durchstich unter Last rot gefaerbt hat: Die Antwort
   * ist unterwegs, waehrend die Frist ablaeuft. `advanceInterlude` traegt fuer
   * jeden Offenen "gesund" nach - wer genau das getippt hat, bekommt danach
   * kein 'actionRejected' mehr, sondern ein Nichts.
   */
  const party = newParty();
  const gesund = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === null)!;
  const solo = doppelkopf
    .legalActions(party, 0)
    .find((a) => a.type === 'vorbehalt' && a.kind === 'solo')!;

  const abgelaufen = doppelkopf.advanceInterlude!(party);
  assert.notEqual(abgelaufen.current?.phase, 'vorbehalt', 'die Abfrage ist vorbei');

  assert.equal(doppelkopf.act(abgelaufen, 0, gesund), abgelaufen);
  // Ein Solo dagegen wollte etwas anderes, als jetzt auf dem Tisch liegt -
  // das darf nicht stumm untergehen.
  assert.throws(() => doppelkopf.act(abgelaufen, 0, solo));
});

test('nach Ablauf der Frist gilt jeder ungefragte Sitz als gesund', () => {
  const party = newParty();
  assert.equal(doppelkopf.interludeMs?.(party), 30_000, 'die Frist laeuft');

  const danach = doppelkopf.advanceInterlude!(party);
  assert.equal(danach.current?.phase, 'playing', 'die Abfrage ist aufgeloest');
  assert.equal(
    danach.current?.vorbehalte.filter((v) => v.kind === null).length,
    4,
    'alle vier gelten als gesund',
  );
});

/** Bringt die Partie in die Spielphase, indem alle gesund melden. */
function toPlaying(start: PartyState): PartyState {
  let party = start;
  for (let i = 0; i < 6 && party.current?.phase === 'vorbehalt'; i++) {
    const offen = vorbehaltOffen(party.current);
    if (offen.length === 0) break;
    for (const seat of offen) {
      if (party.current?.phase !== 'vorbehalt') break;
      party = act(party, { type: 'vorbehalt', seat, kind: null });
    }
  }
  return party;
}

test('Ansagen haengen nicht am Zugrecht', () => {
  const party = toPlaying(newParty());
  assert.equal(party.current?.phase, 'playing');

  const onTurn = doppelkopf.currentActor(party) as number;
  const waiting = (onTurn + 1) % 4;

  const actions = doppelkopf.legalActions(party, waiting);
  const announces = actions.filter((a) => a.type === 'announce');

  assert.ok(
    announces.length > 0,
    'Ein Sitz, der nicht am Zug ist, muss trotzdem ansagen duerfen',
  );
  // Aber spielen darf er nicht.
  assert.equal(actions.filter((a) => a.type === 'playCard').length, 0);
});

test('wer am 5er-Tisch aussetzt, hat keine Partei und kann nie ansagen', () => {
  let party = toPlaying(
    doppelkopf.createParty({ config: CONFIG, seats: 5, rounds: 10, seed: 12345 }),
  );
  const alle = [0, 1, 2, 3, 4];
  const aus = alle.find((s) => !party.current!.seats.includes(s))!;

  // Die ganze Runde lang: Er legt nie eine Karte, seine Frist liefe also nie ab.
  let schritte = 0;
  while (party.current?.phase === 'playing') {
    assert.ok(++schritte < 200, 'die Runde endet nicht');
    assert.equal(doppelkopf.viewFor(party, aus).round?.myParty, null);
    assert.deepEqual(doppelkopf.viewFor(party, aus).round?.announceOptions, []);
    assert.deepEqual(doppelkopf.legalActions(party, aus), []);
    assert.throws(() =>
      doppelkopf.act(party, aus, { type: 'announce', seat: aus, level: 0 }),
    );

    const naechste = alle
      .flatMap((s) => doppelkopf.legalActions(party, s))
      .find((a) => a.type === 'playCard' || a.type === 'confirmPflichtansage')!;
    party = doppelkopf.act(party, naechste.seat, naechste);
  }
  assert.ok(schritte >= 40, 'Aufbau: die Runde wurde wirklich gespielt');
});

test('offene Pflichtsoli am 5er-Tisch: wer aussetzt, steht mit in der Liste', () => {
  const tisch = (pflichtsolo: boolean) =>
    doppelkopf.createParty({
      config: makeRuleSet({ ...CONFIG, pflichtsolo }),
      seats: 5,
      rounds: 10,
      seed: 12345,
    });
  const party = { ...tisch(true), soloPlayed: [1] };
  assert.equal(party.current!.seats.length, 4, 'Aufbau: einer setzt aus');

  for (const seat of [0, 1, 2, 3, 4]) {
    const offen = doppelkopf.viewFor(party, seat).round?.pflichtsoloOffen;
    assert.deepEqual(offen, [0, 2, 3, 4], `Sicht von Sitz ${seat}`);
  }
  assert.deepEqual(doppelkopf.viewFor(tisch(false), 0).round?.pflichtsoloOffen, []);
});

test('ohne aktivierte Ansagen gibt es keine Ansage-Aktionen', () => {
  const party = toPlaying(newParty({ announcements: false, absagen: false }));
  for (let seat = 0; seat < 4; seat++) {
    const actions = doppelkopf.legalActions(party, seat);
    assert.equal(actions.filter((a) => a.type === 'announce').length, 0);
  }
});

test('eine Absage gibt es erst nach Re oder Kontra, und dann nur die naechste', () => {
  const party = toPlaying(newParty());
  const seat = doppelkopf.currentActor(party) as number;

  const stufen = (p: typeof party, s: number): number[] =>
    doppelkopf
      .legalActions(p, s)
      .filter((a) => a.type === 'announce')
      .map((a) => (a as { level: number }).level);

  // Vorher: nur Re beziehungsweise Kontra. "Keine 90" stand hier frueher
  // daneben, obwohl es ohne die Ansage gar nicht geht.
  assert.deepEqual(stufen(party, seat), [0], 'ohne Ansage darf nur Stufe 0 offen sein');

  const nachRe = doppelkopf.act(party, seat, { type: 'announce', seat, level: 0 });

  // Danach genau eine Stufe weiter, nicht die ganze Leiter.
  assert.deepEqual(stufen(nachRe, seat), [1], 'nach der Ansage genau die naechste Stufe');
});

test('eine Absage ohne vorherige Ansage weist die Engine ab', () => {
  const party = toPlaying(newParty());
  const seat = doppelkopf.currentActor(party) as number;

  // Die Regel steht in der Engine, nicht im Knopf: Wer die Aktion an der
  // Oberflaeche vorbei schickt, kommt genauso wenig durch.
  assert.throws(() => doppelkopf.act(party, seat, { type: 'announce', seat, level: 1 }));
});

test('jede angebotene Aktion wird von act auch angenommen', () => {
  const party = toPlaying(newParty());
  for (let seat = 0; seat < 4; seat++) {
    for (const action of doppelkopf.legalActions(party, seat)) {
      assert.doesNotThrow(
        () => doppelkopf.act(party, seat, action),
        `abgelehnt: ${JSON.stringify(action)}`,
      );
    }
  }
});

test('ein unvollstaendiger Regelsatz wird abgelehnt', () => {
  // Genau das kam ueber die Schnittstelle herein, als der Client seine
  // Vorbelegung noch nicht geladen hatte. Der Validator fand darin keinen
  // Widerspruch und winkte es durch; der Tisch flog erst beim Spielstart
  // auseinander.
  const problems = doppelkopf.validateConfig({ tableSize: 4, rounds: 4 }, 4, 4);
  assert.ok(problems.length > 0, 'fehlende Felder muessen auffallen');
  assert.ok(problems.every((p) => p.severity === 'error'));
  assert.ok(problems.some((p) => p.path === 'deck'));
});

test('ein Regelsatz mit falschem Feldtyp wird abgelehnt', () => {
  const kaputt = { ...makeRuleSet(), solos: 'alle' };
  const problems = doppelkopf.validateConfig(kaputt, 4, 8);
  assert.ok(problems.some((p) => p.path === 'solos' && p.severity === 'error'));
});

test('gar kein Regelsatz wird abgelehnt', () => {
  for (const nichts of [null, undefined, 'Standard', 42]) {
    const problems = doppelkopf.validateConfig(nichts, 4, 8);
    assert.ok(problems.length > 0, `${String(nichts)} muss abgelehnt werden`);
  }
});

test('der vollstaendige Standardregelsatz geht durch', () => {
  assert.deepEqual(doppelkopf.validateConfig(makeRuleSet(), 4, 8), []);
});

test('spectatorView enthaelt keine Hand und keine eigene Partei', () => {
  const party = toPlaying(newParty());
  const view = doppelkopf.spectatorView(party);

  assert.equal(view.spectator, true);
  assert.deepEqual(view.round?.hand, []);
  assert.deepEqual(view.round?.legal, []);
  assert.equal(view.round?.myParty, null);
  assert.deepEqual(view.round?.announceOptions, []);
  assert.equal(view.round?.isMyTurn, false);

  // Der schaerfste Test: nirgends im serialisierten Objekt darf eine Karte
  // stehen, die nicht auf dem Tisch liegt.
  const onTable = new Set(
    (view.round?.currentTrick ?? []).map((p) => (p as { card: { id: number } }).card.id),
  );
  const json = JSON.stringify(view.round);
  const hands = party.current?.hands ?? {};
  for (const seat of Object.keys(hands)) {
    for (const card of hands[Number(seat)] ?? []) {
      if (onTable.has(card.id)) continue;
      assert.ok(
        !json.includes(`"id":${card.id}`),
        `Karte ${card.id} von Sitz ${seat} ist in der Zuschauersicht sichtbar`,
      );
    }
  }
});

test('die Zuschauersicht zeigt Vorbehalte nur so weit wie den Mitspielern', () => {
  let party: PartyState | null = null;
  for (let seed = 1; seed <= 50_000 && party === null; seed++) {
    const p = doppelkopf.createParty({ config: makeRuleSet(CONFIG), seats: 4, rounds: 8, seed });
    if (allowedVorbehalte(p.current!, 0).includes('hochzeit')) party = p;
  }
  assert.ok(party, 'keine Gabe mit einer Hochzeit an Sitz 0 gefunden');
  const runde = () => doppelkopf.spectatorView(party!).round!;

  assert.equal(runde().vorbehaltOffen, false, 'der Zuschauer schuldet keine Antwort');
  party = act(party, { type: 'vorbehalt', seat: 0, kind: 'hochzeit' });
  assert.deepEqual(runde().vorbehalte, [{ seat: 0, kind: 'geheim' }]);

  // Ein Solo geht vor: Die Hochzeit bleibt fuer alle anderen ungenannt.
  party = act(party, { type: 'vorbehalt', seat: 1, kind: 'solo', solo: 'queens' });
  party = act(party, { type: 'vorbehalt', seat: 2, kind: null });
  party = act(party, { type: 'vorbehalt', seat: 3, kind: null });
  assert.equal(party.current?.gameType.kind, 'solo');
  assert.equal(runde().vorbehalte.find((v) => v.seat === 0)?.kind, 'verdeckt');
  assert.deepEqual(runde().vorbehalte, doppelkopf.viewFor(party, 3).round!.vorbehalte);
});

test('der Bot laeuft nicht auf der Zuschauersicht', () => {
  const party = toPlaying(newParty());
  assert.throws(() => doppelkopf.botAction(doppelkopf.spectatorView(party)));
});

test('act weist Aktionen fuer einen fremden Sitz ab', () => {
  const party = toPlaying(newParty());
  const seat = doppelkopf.currentActor(party) as number;
  const action = doppelkopf
    .legalActions(party, seat)
    .find((a) => a.type === 'playCard');
  assert.ok(action);
  assert.throws(() => doppelkopf.act(party, (seat + 1) % 4, action));
});

test('serialize und deserialize erhalten den Zustand', () => {
  const party = toPlaying(newParty());
  const raw = JSON.parse(JSON.stringify(doppelkopf.serialize(party)));
  const back = doppelkopf.deserialize(raw);

  assert.equal(doppelkopf.currentActor(back), doppelkopf.currentActor(party));
  assert.deepEqual(
    doppelkopf.viewFor(back, 0).round?.hand,
    doppelkopf.viewFor(party, 0).round?.hand,
  );
});

test('xpBasis zaehlt die gelegten Karten je Sitz', () => {
  const party = newParty();

  // Vor der ersten abgerechneten Runde gibt es nichts - eine angefangene
  // Runde zaehlt nicht, sonst waere Abbrechen eine Rechenaufgabe.
  const leer = doppelkopf.xpBasis!(party);
  assert.deepEqual(Object.values(leer), [0, 0, 0, 0]);

  // Mit Neunen sind es 48 Karten, also zwoelf je Sitz und Runde. Die
  // Zusammenfassungen werden hier nicht gebraucht, nur ihre Anzahl.
  const mitRunde = { ...party, history: [{}, {}] } as unknown as PartyState;
  const zwei = doppelkopf.xpBasis!(mitRunde);
  assert.deepEqual(Object.values(zwei), [24, 24, 24, 24], 'zwei Runden zu je zwoelf');
});

test('nach einem Schmeiss nennt die Sicht denselben roundIndex, aber einen neuen attempt', () => {
  // Der Schmeiss gibt DIESELBE Runde neu. Wer die Vorbehaltsabfrage nur ueber
  // roundIndex benennt (so machte es der Testclient des Servers), haelt die
  // zweite Abfrage fuer die schon beantwortete und antwortet nicht mehr - die
  // Phase haengt bis zum Fristablauf. Deshalb steht `attempt` in der Sicht.
  let party = doppelkopf.createParty({
    config: makeRuleSet({ ...CONFIG, schmeiss5Luschen: true, schmeiss7Volle: true }),
    seats: 4,
    rounds: 8,
    // Seed 1 ist gesucht, nicht geraten: Er ist der erste, dessen Verteilung
    // ueberhaupt einen Schmeiss anbietet (Sitz 3).
    seed: 1,
  });

  const vorher = doppelkopf.viewFor(party, 0);
  assert.equal(vorher.attempt, 0);

  // Die Abfrage laeuft gleichzeitig; die Neugabe kommt erst, wenn jeder Sitz
  // geantwortet hat. Also alle durchgehen: schmeissen, wer darf, sonst gesund.
  let geschmissen = false;
  for (let i = 0; i < 4 && party.current !== null; i++) {
    const seat = vorbehaltOffen(party.current)[0];
    if (seat === undefined) break;
    const schmeiss = doppelkopf
      .legalActions(party, seat)
      .find((a) => a.type === 'vorbehalt' && a.kind === 'schmeiss');
    geschmissen ||= schmeiss !== undefined;
    party = doppelkopf.act(party, seat, schmeiss ?? { type: 'vorbehalt', seat, kind: null });
  }
  assert.ok(geschmissen, 'diese Verteilung bietet keinen Schmeiss an');

  const nachher = doppelkopf.viewFor(party, 0);
  assert.equal(nachher.roundIndex, vorher.roundIndex, 'Neugabe zaehlt die Runde nicht weiter');
  assert.equal(nachher.attempt, 1, 'der neue Anlauf muss unterscheidbar sein');
});

test('Frist laeuft ab, waehrend ein Schmeiss offen steht', () => {
  // Regelsatz mit Schmeiss ist aktiviert, aber die Vorbehaltsfrist laeuft ab,
  // bevor alle Abfragen beantwortet sind. Ein Sitz erklaert einen Schmeiss,
  // mindestens ein anderer bleibt offen. advanceInterlude muss finalizeRedeal
  // und startRound aufrufen, sonst haengt der Tisch: phase 'redeal',
  // currentActor null, interludeMs null, aber kein Timer und keine Aktion.
  let party = doppelkopf.createParty({
    config: makeRuleSet({ ...CONFIG, schmeiss5Luschen: true, schmeiss7Volle: true }),
    seats: 4,
    rounds: 8,
    seed: 1,
  });

  // Sitze durchgehen: schmeissen, wer darf, sonst gesund. Aber nicht alle
  // verarbeiten — mindestens einen Sitz offen lassen.
  let schmeisstErklaert = false;
  for (let i = 0; i < 3 && party.current?.phase === 'vorbehalt'; i++) {
    const seat = vorbehaltOffen(party.current)[0];
    if (seat === undefined) break;
    const schmeiss = doppelkopf
      .legalActions(party, seat)
      .find((a) => a.type === 'vorbehalt' && a.kind === 'schmeiss');
    schmeisstErklaert ||= schmeiss !== undefined;
    party = doppelkopf.act(party, seat, schmeiss ?? { type: 'vorbehalt', seat, kind: null });
  }
  assert.ok(schmeisstErklaert, 'dieser Seed muss einen Schmeiss anbieten');
  assert.equal(party.current?.phase, 'vorbehalt', 'Vorbehaltsabfrage noch offen');

  // Frist abgelaufen: advanceInterlude wird aufgerufen, mit Schmeiss erklaert
  // und mindestens ein Sitz noch offen.
  const danach = doppelkopf.advanceInterlude!(party);

  // Nach der Frist muss die Phase nicht 'redeal' bleiben — sie muss entweder
  // 'vorbehalt' wieder starten (die Neugabe) oder 'playing' sein.
  // Das Wichtigste: phase !== 'redeal'. Dort haengt es mit currentActor null,
  // interludeMs null, aber ohne Timer und ohne Aktion.
  assert.ok(
    danach.current !== null,
    'Nach advanceInterlude muss eine Runde laufen',
  );
  assert.notEqual(
    danach.current?.phase,
    'redeal',
    'Phase darf nicht "redeal" bleiben (stellt den Tisch auf den Kopf)',
  );
});

/*
 * Robin, 10.12.2026: „man wird ganz kurz gefragt“, ob man gesund ist — ab der
 * zweiten Runde. Rundenpause und Vorbehaltsabfrage folgen ohne Zug
 * aufeinander, und die Plattform liess die Frist der Pause einfach weiterlaufen.
 * Das Merkmal muss deshalb zwischen beiden wechseln.
 */
test('interludeKey: Rundenpause und folgende Vorbehaltsabfrage tragen verschiedene Merkmale', () => {
  let party = newParty();
  assert.match(String(doppelkopf.interludeKey!(party)), /^vorbehalt:/);
  const ersteAbfrage = doppelkopf.interludeKey!(party);
  // Eine Runde mit Bots durchspielen, bis die Rundenpause erreicht ist.
  for (let schritt = 0; schritt < 400 && party.current?.phase !== 'finished'; schritt++) {
    const sitz = [0, 1, 2, 3].find((s) => doppelkopf.legalActions(party, s).length > 0);
    assert.notEqual(sitz, undefined, 'niemand kann handeln');
    const moeglich = doppelkopf.legalActions(party, sitz!);
    // Gesund sagen, sonst eine Karte legen: keine Ansagen, kein Solo.
    const zug = moeglich.find((a) => a.type === 'vorbehalt' && a.kind === null) ?? moeglich.find((a) => a.type === 'playCard') ?? moeglich[0]!;
    party = doppelkopf.act(party, sitz!, zug);
  }
  assert.equal(party.current?.phase, 'finished', 'Rundenpause nicht erreicht');
  const pause = doppelkopf.interludeKey!(party);
  assert.match(String(pause), /^pause:/);
  // Alle tippen „Weiter“: Ohne Zug dazwischen beginnt die nächste Abfrage.
  for (const sitz of [0, 1, 2, 3]) {
    if (doppelkopf.legalActions(party, sitz).length > 0) party = doppelkopf.act(party, sitz, { type: 'weiter', seat: sitz } as never);
  }
  assert.equal(doppelkopf.currentActor(party), null, 'die Abfrage läuft ohne Sitz am Zug');
  assert.notEqual(doppelkopf.interludeMs!(party), null);
  const zweiteAbfrage = doppelkopf.interludeKey!(party);
  assert.match(String(zweiteAbfrage), /^vorbehalt:/);
  assert.notEqual(zweiteAbfrage, pause);
  assert.notEqual(zweiteAbfrage, ersteAbfrage);
});

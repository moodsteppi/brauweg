/**
 * Doppelkopf als Spielmodul der Plattform.
 *
 * Diese Datei ist die EINZIGE Stelle, an der Plattform und Doppelkopf-Engine
 * einander kennen. Die Engine bleibt unveraendert; sie weiss nichts von
 * Tischen, Konten oder Troph\u00e4en.
 *
 * Zwei Dinge werden hier ergaenzt, weil die Engine sie bewusst nicht kennt:
 *
 *   1. Die Engine liefert die Sicht auf RUNDEN-Ebene. Die Plattform braucht
 *      sie zusammen mit dem Partiestand (Punkte, Rundenzahl, Bock-Faktor).
 *      Das wird in DokoView zusammengefuehrt.
 *
 *   2. Eine Zuschauersicht gibt es in der Engine nicht. Sie entsteht hier,
 *      indem Hand und alles daraus Abgeleitete weggelassen werden.
 */

import {
  type ConfigProblem,
  type CreatePartyOptions,
  type GameMeta,
  type GameModule,
  type PartyStanding,
  pruefeSnapshotVersion,
  shapeProblems,
} from '@brauweg/game-api';

import {
  type AbsageLevel,
  type BockWindow,
  type PartyAction,
  type PartyState,
  type RuleSet,
  type PlayerView,
  BockState,
  DEFAULT_RULESET,
  endeRundenpause,
  finalizeRedeal,
  inRundenpause,
  isTrump,
  mayAnnounce,
  act as partyAct,
  createParty as engineCreateParty,
  botAction as engineBotAction,
  currentActor as roundCurrentActor,
  vorbehaltOffen,
  vorbehalteAblaufen,
  finishParty,
  markLeft as engineMarkLeft,
  pauseSeats,
  rotationSize,
  startRound,
  upcomingMultiplier,
  validateRuleSet,
  viewFor as roundViewFor,
} from './index.js';
import { SPIELARTEN } from './spielarten.js';

// ---------------------------------------------------------------------------
// Sicht
// ---------------------------------------------------------------------------

/**
 * Format des Partie-Snapshots. Steigt, sobald sich der gespeicherte Aufbau
 * aendert. Der Server kennt den Inhalt nicht und darf ihn nicht auswerten,
 * aber er muss einen unlesbaren Snapshot als Fehler erkennen koennen statt
 * ihn falsch zu deuten.
 */
const SNAPSHOT_VERSION = 1;

type SerializedParty = Omit<PartyState, 'bock' | 'weiter'> & {
  readonly v: number;
  readonly bock: readonly BockWindow[];
  /** Fehlt in Snapshots von vor der Rundenpause; dann gilt ein leerer Stand. */
  readonly weiter?: readonly number[];
};

export interface DokoView {
  /** Rundensicht der Engine. Bei Zuschauern ohne Hand. */
  readonly round: PlayerView | null;
  readonly roundIndex: number;
  /**
   * Anlauf innerhalb derselben Runde: Ein Schmeissen laesst dieselbe Runde neu
   * geben, `roundIndex` bleibt dabei stehen und nur diese Zahl waechst. Wer
   * eine Phase eindeutig benennen will (etwa um eine Vorbehaltsantwort nur
   * einmal zu schicken), braucht beide Zahlen — sonst haelt er die zweite
   * Vorbehaltsabfrage derselben Runde fuer die schon beantwortete und
   * schweigt, bis die Frist ablaeuft.
   */
  readonly attempt: number;
  readonly totalRounds: number;
  readonly scores: Readonly<Record<number, number>>;
  /** Bock-Faktor der kommenden Runde, damit der Client ihn anzeigen kann. */
  readonly nextMultiplier: number;
  readonly botSeats: readonly number[];
  readonly leftSeats: readonly number[];
  readonly finished: boolean;
  /** true = neutrale Zuschauersicht ohne jede Hand. */
  readonly spectator: boolean;
}

const meta: GameMeta = {
  id: 'doppelkopf',
  nameKey: 'game.doppelkopf',
  availability: 'playable',
  // Kein Dreiertisch mehr zur Auswahl: Er war ohnehin vier mit Dauerbot, und
  // genau das verwirrte. Wer zu dritt spielen will, macht einen Vierertisch
  // auf und laesst den freien Platz mit einem Bot fuellen. Die Engine kann 3
  // weiterhin (validator, Tests) - es steht nur nicht mehr in der Lobby.
  seatCounts: [4, 5],
  // Die Mitspielersuche (Quick-Play) baut Vierertische, nicht Fuenfertische
  // (28.11.2026, docs/STARTSEITE-UMBAU-PLAN.md): Zu viert ist das
  // Grundspiel, zu fuenft setzt der Geber aus — das waehlt man bewusst in
  // der Lobby, nicht per Zufall in der Suche.
  suchSitze: 4,
  rotationSize(seats) {
    // 3er-Tisch hat einen Dauerbot, die Rotation umfasst trotzdem 4 Geber.
    return rotationSize(seats as 3 | 4 | 5);
  },
  suggestedRounds(seats) {
    const r = rotationSize(seats as 3 | 4 | 5);
    return [r * 1, r * 2, r * 3, r * 5];
  },
  // Anfaenger, Normal, Standard (Robins Regeln), Hart — siehe spielarten.ts.
  spielarten: SPIELARTEN,
};

// ---------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------

/** Entfernt alles, was einem Zuschauer einen Vorteil verschaffen wuerde. */
function stripHand(view: PlayerView): PlayerView {
  return {
    ...view,
    hand: [],
    legal: [],
    myParty: null,
    isMyTurn: false,
    allowedVorbehalte: [],
    forcedSolo: false,
    soloOptions: [],
    armut: { role: null, awaiting: null, handoverSize: 0 },
  };
}

function wrap(party: PartyState, round: PlayerView | null, spectator: boolean): DokoView {
  return {
    round,
    roundIndex: party.roundIndex,
    attempt: party.attempt,
    totalRounds: party.rs.rounds,
    scores: party.scores,
    nextMultiplier: upcomingMultiplier(party),
    botSeats: party.botSeats,
    leftSeats: party.leftSeats,
    finished: party.finished,
    spectator,
  };
}

// ---------------------------------------------------------------------------
// Modul
// ---------------------------------------------------------------------------

/**
 * Laeuft gerade die gleichzeitige Vorbehaltsabfrage und schuldet noch jemand
 * eine Antwort? Bei der Vorfuehrung nicht: Dort ist genau ein Sitz am Zug,
 * sein Solo ist Pflicht, und dafuer gilt der normale Zugtimer samt
 * Bot-Uebernahme — eine Frist mit „dann eben gesund" gaebe es dort nicht.
 */
function offeneVorbehalte(party: PartyState): boolean {
  const st = party.current;
  if (!st || st.phase !== 'vorbehalt') return false;
  if (st.forcedSoloSeat !== null) return false;
  return vorbehaltOffen(st).length > 0;
}

export const doppelkopf: GameModule<PartyState, PartyAction, DokoView, RuleSet> = {
  meta,
  protocolVersion: 1,

  defaultConfig: () => DEFAULT_RULESET,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    // Erst die Form, dann der Inhalt. Der Regelsatz kommt als JSON von aussen;
    // fehlt die Haelfte der Felder, findet der Validator darin keinen
    // Widerspruch und winkt ihn durch. Der Tisch flaege dann erst beim
    // Spielstart auseinander, weit weg von der Ursache.
    const malformed = shapeProblems(config, DEFAULT_RULESET);
    if (malformed.length > 0) return malformed;

    const ruleSet = config as RuleSet;
    const problems: ConfigProblem[] = validateRuleSet(ruleSet).map((issue) => ({
      // Der Validator liefert Codes, keine Feldpfade. Die Zuordnung Code ->
      // Formularfeld liegt im Client, damit Meldungen am Feld erscheinen.
      path: issue.code,
      messageKey: `ruleset.${issue.code}`,
      severity: issue.severity,
    }));

    const rot = rotationSize(seats as 3 | 4 | 5);
    if (rounds % rot !== 0) {
      problems.push({
        path: 'rounds',
        messageKey: 'error.roundsNotMultipleOfRotation',
        severity: 'error',
      });
    }
    return problems;
  },

  createParty({ config, seats, rounds, seed, seedHex }: CreatePartyOptions<RuleSet>) {
    const rot = rotationSize(seats as 3 | 4 | 5);
    const rotationSeats = Array.from({ length: rot }, (_, i) => i);
    // 3er-Tisch: der vierte Rotationssitz ist ein Dauerbot.
    const botSeats = seats === 3 ? [3] : [];
    const rs: RuleSet = { ...config, tableSize: seats as 3 | 4 | 5, rounds };
    return startRound(
      engineCreateParty(rs, rotationSeats, seed, botSeats, seedHex ?? null),
    );
  },

  act(party, seat, action) {
    // Der Server prueft hier, dass niemand fuer einen fremden Sitz handelt.
    // Die Engine validiert danach die Regelkonformitaet ein zweites Mal.
    if (action.seat !== seat) {
      throw new Error('Aktion gehoert zu einem anderen Sitz');
    }
    const next = partyAct(party, action);
    return next.current === null && !next.finished ? startRound(next) : next;
  },

  currentActor(party) {
    return party.current ? roundCurrentActor(party.current) : null;
  },

  legalActions(party, seat) {
    const st = party.current;
    if (!st) return [];

    // Rundenpause: Es gibt genau eine Aktion, das eigene "Weiter" - und auch
    // das nur fuer anwesende Menschen, die noch nicht getippt haben.
    if (inRundenpause(party)) {
      return pauseSeats(party).includes(seat) && !party.weiter.includes(seat)
        ? [{ type: 'weiter', seat }]
        : [];
    }

    const v = roundViewFor(st, seat);
    const actions: PartyAction[] = [];

    // Die Pflichtansage blockiert alles andere: Solange sie offen ist, ist sie
    // die einzige Aktion des betroffenen Sitzes. Ab 30 Augen gibt es nur
    // Bestaetigen, bei 29 ist Ablehnen erlaubt.
    if (v.pendingPflichtansage) {
      if (v.pendingPflichtansage.seat !== seat) return [];
      actions.push({ type: 'confirmPflichtansage', seat, accept: true });
      if (v.pendingPflichtansage.canDecline) {
        actions.push({ type: 'confirmPflichtansage', seat, accept: false });
      }
      return actions;
    }

    // Ansagen laufen parallel zum Stichverlauf und haengen NICHT am Zugrecht.
    // Die Frist bemisst sich an den eigenen bereits gespielten Karten, nicht
    // daran, wer gerade dran ist. Deshalb steht dieser Block vor isMyTurn.
    if (v.phase === 'playing' && v.myParty && st.rs.announcements) {
      const own = st.cardsPlayed[seat] ?? 0;
      const made = v.myParty === 're' ? v.announcements.re : v.announcements.kontra;
      const absage =
        v.myParty === 're' ? v.announcements.reAbsage : v.announcements.kontraAbsage;

      if (!made && mayAnnounce(0, own)) {
        actions.push({ type: 'announce', seat, level: 0 });
      }
      // Jede Absage setzt die vorherige Stufe voraus, also gibt es immer
      // hoechstens eine naechste Stufe - und ueberhaupt erst, wenn Re
      // beziehungsweise Kontra gesagt ist. Vorher stand "Keine 90" neben
      // "Re / Kontra", obwohl es ohne die Ansage gar nicht geht.
      const next = (absage + 1) as AbsageLevel;
      if (made && st.rs.absagen && next <= 4 && mayAnnounce(next, own)) {
        actions.push({ type: 'announce', seat, level: next });
      }
    }

    // Die Vorbehaltsabfrage laeuft gleichzeitig und haengt deshalb NICHT am
    // Zugrecht: Jeder, der seine Antwort noch schuldet, darf sie geben.
    if (v.phase === 'vorbehalt' && v.vorbehaltOffen) {
      for (const kind of v.allowedVorbehalte) {
        if (kind === 'solo') {
          for (const solo of v.soloOptions) {
            actions.push({ type: 'vorbehalt', seat, kind: 'solo', solo });
          }
        } else {
          actions.push({ type: 'vorbehalt', seat, kind });
        }
      }
      // "Gesund" ist keine Option aus allowedVorbehalte, sondern deren
      // Abwesenheit. Wer vorgefuehrt wird, hat sie nicht.
      if (!v.forcedSolo) {
        actions.push({ type: 'vorbehalt', seat, kind: null });
      }
      // Solange die Abfrage laeuft, ist sie die einzige Aktion dieses Sitzes.
      return actions;
    }

    if (!v.isMyTurn) return actions;

    if (v.armut.awaiting === 'decide') {
      actions.push({ type: 'armutAccept', seat });
      actions.push({ type: 'armutDecline', seat });
    }

    if (v.armut.awaiting === 'handover') {
      // Wer Truempfe hat, gibt zwingend ALLE ab. Das ist genau eine Aktion,
      // also gehoert sie hierher und nicht in eine Kartenauswahl im Client.
      const trumps = v.hand.filter((card) => isTrump(card, v.order));
      if (trumps.length > 0) {
        actions.push({
          type: 'armutHandover',
          seat,
          cards: trumps.map((card) => card.id),
        });
      }
      // Ohne Trumpf sind es drei frei gewaehlte Karten. Die bleiben, wie die
      // Rueckgabe des Partners, eine Auswahl im Client: Sie liessen sich nur
      // als alle Teilmengen aufzaehlen, und drei aus zwoelf sind 220 Aktionen.
      // Rolle, Erwartung und Anzahl stehen in view.round.armut; geprueft wird
      // die Aktion ohnehin serverseitig in act.
    }

    for (const card of v.legal) {
      actions.push({ type: 'playCard', seat, cardId: card.id });
    }
    return actions;
  },

  isFinished: (party) => party.finished,

  /**
   * Rundenpause als Schaupause der Plattform: lang genug fuer Abrechnung
   * und Zwischenstand, kurz genug, dass der Tisch nie an einem AFK-Spieler
   * haengt. Wer frueher weiterspielen will, tippt "Weiter".
   */
  interludeMs: (party) => {
    if (inRundenpause(party)) return 15_000;
    // Gleichzeitige Vorbehaltsabfrage: Alle erklaeren zusammen, und nach
    // Ablauf der Frist gilt „gesund". Die Frist laeuft ueber die Schaupause
    // der Plattform, weil dort schon alles steht, was es dafuer braucht:
    // eine Frist ab Phasenbeginn, Bots die ihre Antwort selbst geben, und ein
    // Weiterlaufen von selbst. Das Modul bleibt uhrlos.
    return offeneVorbehalte(party) ? 30_000 : null;
  },

  /*
   * Rundenpause und Vorbehaltsabfrage folgen ohne Zug aufeinander: Tippen alle
   * „Weiter“, beginnt sofort die nächste Abfrage. Mit eigenem Merkmal bekommt
   * sie ihre vollen 30 Sekunden statt des Rests der Pause (Robin, 10.12.2026:
   * „man wird ganz kurz gefragt“). `attempt` zählt Neugaben nach Schmeißen.
   */
  interludeKey: (party) =>
    inRundenpause(party) ? `pause:${party.roundIndex}` : offeneVorbehalte(party) ? `vorbehalt:${party.roundIndex}:${party.attempt}` : null,

  advanceInterlude(party) {
    if (offeneVorbehalte(party)) {
      const round = vorbehalteAblaufen(party.current!);
      const updated = { ...party, current: round };
      // Schmeiss führt zu phase 'redeal'; wie in act() müssen wir finalizeRedeal
      // und startRound nachziehen, sonst hängt der Tisch (currentActor null,
      // interludeMs null, aber kein Timer und keine Aktion).
      if (round.phase === 'redeal') {
        const finalized = finalizeRedeal(updated);
        return finalized.finished ? finalized : startRound(finalized);
      }
      return updated;
    }
    if (!inRundenpause(party)) return party;
    const next = endeRundenpause(party);
    return next.finished ? next : startRound(next);
  },

  standings(party): PartyStanding[] {
    const done = party.finished ? party : finishParty(party);
    const sorted = [...done.seats].sort((a, b) => (done.scores[b] ?? 0) - (done.scores[a] ?? 0));

    return done.seats.map((seat) => {
      const points = done.scores[seat] ?? 0;
      // Gleichstand teilt sich denselben Platz.
      const place = sorted.findIndex((s) => (done.scores[s] ?? 0) === points) + 1;
      return { seat, points, place, left: done.leftSeats.includes(seat) };
    });
  },

  markLeft: (party, seat) => engineMarkLeft(party, seat),

  viewFor(party, seat) {
    const round = party.current ? roundViewFor(party.current, seat) : null;
    return wrap(party, round, false);
  },

  spectatorView(party) {
    // Sitz 0 dient nur als Ausgangspunkt; die Hand wird anschliessend entfernt.
    const round = party.current ? stripHand(roundViewFor(party.current, 0)) : null;
    return wrap(party, round, true);
  },

  botAction(view, level) {
    if (!view.round) throw new Error('Keine laufende Runde');
    // Der Bot der Engine arbeitet ausschliesslich auf PlayerView und kann
    // deshalb bauartbedingt nicht schummeln. Die Zuschauersicht waere fuer ihn
    // unbrauchbar, also wird sie hier ausgeschlossen.
    if (view.spectator) throw new Error('Bot darf nicht auf Zuschauersicht laufen');
    const action = engineBotAction(view.round, level);
    if (!action) throw new Error('Bot fand keine gueltige Aktion');
    return action;
  },

  /** Beim Doppelkopf ist ein Abschnitt genau eine abgerechnete Runde. */
  completedSegments: (party) => party.history,

  /**
   * Gelegte Karten je Sitz: Blattgroesse durch vier, mal abgerechnete
   * Runden. Beim Doppelkopf legt jeder gleich viele Karten, deshalb ist
   * die Zahl fuer alle Sitze dieselbe.
   *
   * Gezaehlt werden nur abgerechnete Runden. Eine abgebrochene Partie gibt
   * also Punkte fuer alles, was fertig gespielt wurde, und nichts fuer die
   * angefangene Runde — sonst waere Abbrechen kurz vor Schluss eine
   * Rechenaufgabe statt einer Entscheidung.
   */
  xpBasis: (party) => {
    const jeRunde = party.rs.deck === 'with9' ? 12 : 10;
    const karten = party.history.length * jeRunde;
    return Object.fromEntries(party.seats.map((seat) => [seat, karten]));
  },

  /**
   * PartyState ist bis auf ein Feld reines JSON. `bock` ist eine BockState mit
   * Methoden; ginge sie durch JSON, kaeme ein Objekt ohne multiplier() zurueck
   * und der naechste Rundenstart wuerde scheitern. Genau dieser Weg wird nach
   * jedem Railway-Neustart gegangen, deshalb wird das Feld ausdruecklich
   * uebersetzt statt durchgereicht.
   */
  serialize(party) {
    const { bock, ...rest } = party;
    return { v: SNAPSHOT_VERSION, ...rest, bock: bock.snapshot() };
  },

  deserialize(raw) {
    const snap = raw as SerializedParty;
    pruefeSnapshotVersion(snap.v, SNAPSHOT_VERSION);
    const { v: _v, bock, ...rest } = snap;
    return {
      ...rest,
      weiter: rest.weiter ?? [],
      bock: BockState.restore(rest.rs, bock),
    } as PartyState;
  },
};

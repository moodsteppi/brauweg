/**
 * Bauernskat als Spielmodul der Plattform.
 *
 * Skat zu zweit ohne Reizen, mit offener Auslage (Regeln in partie.ts).
 * Seit dem 04.12.2026 für Türchen 23 des Adventskalenders.
 *
 * `legalActions` ist hier vollständig: Ansage, Karte und „Weiter“ lassen sich
 * aufzählen, der Client baut seine Knöpfe ganz daraus.
 */

import {
  type ConfigProblem,
  type CreatePartyOptions,
  type GameMeta,
  type GameModule,
  type PartyStanding,
  shapeProblems,
  snapshotCodec,
} from '@brauweg/game-api';

import { botZug } from './bot.js';
import {
  type Aktion,
  type Partie,
  type Regeln,
  SITZE,
  STANDARD_REGELN,
  amZug,
  beendePause,
  erstellePartie,
  handeln,
  partieAktionen,
  verlasse,
} from './partie.js';
import { type BauernskatSicht, sichtFuer } from './sicht.js';

const SNAPSHOT_VERSION = 1;

/** Eine Partie hat sechs Runden (Robin, 04.12.2026), das Geben wechselt. */
export const STANDARD_RUNDEN = 6;

const meta: GameMeta = {
  id: 'bauernskat',
  nameKey: 'game.bauernskat',
  availability: 'playable',
  seatCounts: [SITZE],
  rotationSize: () => SITZE,
  // Die ERSTE Zahl nimmt die Schnellpartie (rundenFuer in
  // server/src/suche/vermittlung.ts) — mit 2 vorne waere eine Partie nach
  // zwei Spielen vorbei gewesen.
  suggestedRounds: () => [STANDARD_RUNDEN, 2, 4, 8],
};

export const bauernskat: GameModule<Partie, Aktion, BauernskatSicht, Regeln> = {
  meta,
  protocolVersion: 1,

  defaultConfig: () => STANDARD_REGELN,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    const form = shapeProblems(config, STANDARD_REGELN);
    if (form.length > 0) return form;
    const probleme: ConfigProblem[] = [];
    if (seats !== SITZE) probleme.push({ path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' });
    if (!Number.isInteger(rounds) || rounds < 1 || rounds % SITZE !== 0) {
      // Gerade Rundenzahl: Jede Person gibt gleich oft, und Vorhand (die
      // ansagen darf) ist gleich oft dran.
      probleme.push({ path: 'rounds', messageKey: 'error.roundsNotMultipleOfRotation', severity: 'error' });
    }
    return probleme;
  },

  createParty({ config, seats, rounds, seed, seedHex, botSeats }: CreatePartyOptions<Regeln>) {
    if (seats !== SITZE) throw new Error('Bauernskat wird zu zweit gespielt');
    return erstellePartie(config, rounds, seed, seedHex ?? null, botSeats ?? []);
  },

  act: (party, seat, action) => handeln(party, seat, action),

  currentActor: (party) => amZug(party),

  legalActions: (party, seat) => partieAktionen(party, seat),

  isFinished: (party) => party.fertig,

  // Die Abrechnung steht zwölf Sekunden, wie beim Skat. „Weiter“ beendet
  // sie früher, sobald alle anwesenden Menschen getippt haben.
  interludeMs: (party) => (party.pause ? 12_000 : null),

  advanceInterlude: (party) => beendePause(party),

  standings(party): PartyStanding[] {
    return [0, 1].map((seat) => {
      const points = party.punkte[seat] ?? 0;
      const place = 1 + [0, 1].filter((s) => (party.punkte[s] ?? 0) > points).length;
      return { seat, points, place, left: party.verlassen.includes(seat) };
    });
  },

  markLeft: (party, seat) => verlasse(party, seat),

  viewFor: (party, seat) => sichtFuer(party, seat),

  spectatorView: (party) => sichtFuer(party, null),

  botAction: (view, level) => botZug(view, level),

  completedSegments: (party) => party.verlauf,

  /** Sechzehn gelegte Karten je Sitz und abgerechneter Runde. */
  xpBasis: (party) => {
    const karten = party.verlauf.length * 16;
    return { 0: karten, 1: karten };
  },

  ...snapshotCodec<Partie>(SNAPSHOT_VERSION),
};

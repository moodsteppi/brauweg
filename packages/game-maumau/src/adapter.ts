/**
 * Mau-Mau als Spielmodul der Plattform.
 *
 * Seit dem 05.12.2026 (Tom: „Mau vorbereiten“, Türchen im Adventskalender).
 * Regeln in partie.ts. `legalActions` ist vollständig: Karten (ein Bube je
 * Wunschfarbe), Ziehen, Passen und „Weiter“ lassen sich aufzählen, der
 * Client baut seine Knöpfe daraus.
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
  MAX_SITZE,
  MIN_SITZE,
  STANDARD_REGELN,
  amZug,
  beendePause,
  erstellePartie,
  handeln,
  partieAktionen,
  plaetze,
  verlasse,
} from './partie.js';
import { type MauMauSicht, sichtFuer } from './sicht.js';

const SNAPSHOT_VERSION = 1;
const SITZE = [2, 3, 4, 5] as const;

/** Eine Runde dauert zwei, drei Minuten; jede Person gibt einmal. */
export const rundenFuer = (sitze: number): number => Math.max(3, sitze);

const meta: GameMeta = {
  id: 'maumau',
  nameKey: 'game.maumau',
  availability: 'playable',
  seatCounts: [...SITZE],
  // Kein fester Umlauf: Das Geben wandert im Modul selbst weiter, und jede
  // Rundenzahl ist erlaubt (der Server verlangte sonst ein Vielfaches der
  // Sitze, und drei Runden zu zweit gingen nicht).
  rotationSize: () => 1,
  // Die ERSTE Zahl nimmt die Schnellpartie (server/src/suche/vermittlung.ts).
  suggestedRounds: (sitze: number) => [rundenFuer(sitze), 1, 2 * sitze],
};

export const maumau: GameModule<Partie, Aktion, MauMauSicht, Regeln> = {
  meta,
  protocolVersion: 1,

  defaultConfig: () => STANDARD_REGELN,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    const form = shapeProblems(config, STANDARD_REGELN);
    if (form.length > 0) return form;
    const probleme: ConfigProblem[] = [];
    if (seats < MIN_SITZE || seats > MAX_SITZE) probleme.push({ path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' });
    if (!Number.isInteger(rounds) || rounds < 1 || rounds > 20) {
      probleme.push({ path: 'rounds', messageKey: 'error.roundsNotMultipleOfRotation', severity: 'error' });
    }
    return probleme;
  },

  createParty({ config, seats, rounds, seed, seedHex, botSeats }: CreatePartyOptions<Regeln>) {
    if (seats < MIN_SITZE || seats > MAX_SITZE) throw new Error('Mau-Mau wird zu zweit bis zu fünft gespielt');
    return erstellePartie(config, seats, rounds, seed, seedHex ?? null, botSeats ?? []);
  },

  act: (party, seat, action) => handeln(party, seat, action),

  currentActor: (party) => amZug(party),

  legalActions: (party, seat) => partieAktionen(party, seat),

  isFinished: (party) => party.fertig,

  // Die Abrechnung steht acht Sekunden; „Weiter“ beendet sie früher.
  interludeMs: (party) => (party.pause ? 8_000 : null),

  advanceInterlude: (party) => beendePause(party),

  standings(party): PartyStanding[] {
    const platz = plaetze(party);
    return party.punkte.map((points, seat) => ({ seat, points, place: platz[seat]!, left: party.verlassen.includes(seat) }));
  },

  markLeft: (party, seat) => verlasse(party, seat),

  viewFor: (party, seat) => sichtFuer(party, seat),

  spectatorView: (party) => sichtFuer(party, null),

  botAction: (view, level) => botZug(view, level ?? 'standard'),

  completedSegments: (party) => party.verlauf,

  /** Fünf Karten je Sitz und abgerechneter Runde. */
  xpBasis: (party) => {
    const karten = party.verlauf.length * 5;
    return Object.fromEntries(Array.from({ length: party.sitze }, (_, s) => [s, karten]));
  },

  ...snapshotCodec<Partie>(SNAPSHOT_VERSION),
};

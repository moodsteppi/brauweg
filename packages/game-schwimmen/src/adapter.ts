/**
 * Schwimmen als Spielmodul der Plattform (seit dem 05.12.2026, Tom:
 * „schwimmen geht aktuell nicht Multiplayer“). Regeln in partie.ts.
 *
 * Eine Partie läuft, bis nur noch eine Person im Boot ist; die Rundenzahl der
 * Plattform spielt deshalb keine Rolle (`suggestedRounds` nur 1).
 * `legalActions` ist vollständig: neun Tausche, alle, schieben, klopfen, die
 * Geberwahl und „Weiter“.
 */

import {
  type ConfigProblem,
  type CreatePartyOptions,
  type GameMeta,
  type GameModule,
  type PartyStanding,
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
import { type SchwimmenSicht, sichtFuer } from './sicht.js';

const SNAPSHOT_VERSION = 1;

const meta: GameMeta = {
  id: 'schwimmen',
  nameKey: 'game.schwimmen',
  availability: 'playable',
  seatCounts: [2, 3, 4, 5, 6, 7, 8, 9],
  rotationSize: () => 1,
  suggestedRounds: () => [1],
  // Online-Suche zu viert, wie Mau-Mau.
  suchSitze: 4,
};

export const schwimmen: GameModule<Partie, Aktion, SchwimmenSicht, Regeln> = {
  meta,
  protocolVersion: 1,

  defaultConfig: () => STANDARD_REGELN,

  validateConfig(config: unknown, seats: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = [];
    if (typeof config !== 'object' || config === null) return [{ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' }];
    const c = config as Partial<Regeln>;
    if (c.asse !== undefined && !['feuer', 'verlust', 'drilling'].includes(c.asse)) {
      probleme.push({ path: 'asse', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
    if (c.geberwahl !== undefined && typeof c.geberwahl !== 'boolean') {
      probleme.push({ path: 'geberwahl', messageKey: 'ruleset.fieldWrongType', severity: 'error' });
    }
    if (seats < MIN_SITZE || seats > MAX_SITZE) probleme.push({ path: 'seats', messageKey: 'error.seatCountUnsupported', severity: 'error' });
    return probleme;
  },

  createParty({ config, seats, seed, seedHex, botSeats }: CreatePartyOptions<Regeln>) {
    return erstellePartie(config, seats, seed, seedHex ?? null, botSeats ?? []);
  },

  act: (party, seat, action) => handeln(party, seat, action),
  currentActor: (party) => amZug(party),
  legalActions: (party, seat) => partieAktionen(party, seat),
  isFinished: (party) => party.fertig,

  // Aufdecken und Leben zählen: sieben Sekunden, „Weiter“ beendet früher.
  interludeMs: (party) => (party.phase === 'wertung' || party.phase === 'ende' ? 7_000 : null),
  // Nach einer 31 beim Geben folgt auf eine Abrechnung sofort die nächste. Ohne
  // eigenes Merkmal bekäme sie nur die Restzeit der alten.
  interludeKey: (party) => party.runde,
  advanceInterlude: (party) => beendePause(party),

  standings(party): PartyStanding[] {
    const platz = plaetze(party);
    return party.leben.map((leben, seat) => ({ seat, points: Math.max(0, leben), place: platz[seat]!, left: party.verlassen.includes(seat) }));
  },

  // Auch wer gewonnen hat, darf gehen, während die Schlussabrechnung noch steht.
  platzFest: (party, seat) => party.phase === 'ende' || party.leben[seat]! < 0,

  markLeft: (party, seat) => verlasse(party, seat),
  viewFor: (party, seat) => sichtFuer(party, seat),
  spectatorView: (party) => sichtFuer(party, null),
  botAction: (view, level) => botZug(view, level ?? 'standard'),

  /** Drei Karten je Sitz und Runde. */
  xpBasis: (party) => Object.fromEntries(Array.from({ length: party.sitze }, (_, s) => [s, party.runde * 3])),

  ...snapshotCodec<Partie>(SNAPSHOT_VERSION),
};

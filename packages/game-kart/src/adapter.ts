/**
 * Pinguin-Kartrennen als Spielmodul der Plattform.
 *
 * Wie Golf und Feldherr eine Echtzeitgattung, und wie dort die große
 * Abweichung vom Kartenspiel: `currentActor` ist immer null (alle fahren
 * gleichzeitig), `legalActions` leer (Lenken entsteht auf dem Gerät).
 * Damit die Plattform trotzdem von selbst weitermacht, wenn ein Tisch
 * stillsteht, gibt es die Schaupause: vor dem Start `BEREIT_MS` (dann geht es
 * ohne die Säumigen los), danach `stillstandMs` (dann zählt, was gemeldet
 * ist). Der Rest steht in partie.ts und docs/KART-PLAN.md.
 */

import type { ConfigProblem, CreatePartyOptions, GameMeta, GameModule, PartyStanding } from '@brauweg/game-api';
import { snapshotCodec } from '@brauweg/game-api';

import {
  BEREIT_MS,
  DEFAULT_REGELN,
  type KartAktion,
  type KartPartie,
  type KartRegeln,
  stillstandMs,
  STRECKEN,
  streckeAusSaat,
  ZUFALL,
  type Zielmeldung,
  ausstieg,
  erzeugePartie,
  platzierungen,
  schliesseAb,
  verarbeite,
} from './partie.js';

const codec = snapshotCodec<KartPartie>(1);

/** Was jedes Gerät sieht — alles, es gibt nichts Verdecktes. */
export interface KartView {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly botStufe: string;
  readonly strecke: string;
  readonly runden: number;
  readonly bereit: readonly number[];
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, Zielmeldung>>;
  readonly ausstiege: readonly number[];
  readonly ausgang: { readonly folge: readonly number[] } | null;
}

const SITZE = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const meta: GameMeta = {
  id: 'kart',
  nameKey: 'game.kart',
  availability: 'playable',
  seatCounts: SITZE,
  // Quick-Play baut Vierertische; Bots füllen auf. Acht bleiben für den verabredeten Tisch.
  suchSitze: 4,
  rotationSize: () => 1,
  suggestedRounds: () => [1],
  // xpBasis ist hier „ein Rennen", keine Kartenzahl.
  xpBasisZaehltKarten: false,
  // Die Strecken als Spielarten (wie die Kurse bei Golf): Zufall zuerst, er ist die Vorgabe des Einstiegs.
  spielarten: [ZUFALL, ...STRECKEN].map((id) => ({ id, config: { strecke: id, runden: DEFAULT_REGELN.runden, variante: id } })),
};

function istRegelsatz(x: unknown): x is KartRegeln {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

export const kart: GameModule<KartPartie, KartAktion, KartView, KartRegeln> = {
  meta,
  /**
   * 1: erste Fassung (06.12.2026). ERHÖHEN, sobald sich Physik, Strecke oder
   * das Funkformat so ändern, dass zwei Geräte verschiedener Stände nicht
   * mehr dasselbe Rennen fahren — die Versionsgrenze des Gateways hält sie
   * dann auseinander.
   */
  protocolVersion: 1,

  defaultConfig: () => DEFAULT_REGELN,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = [];
    if (!istRegelsatz(config)) {
      probleme.push({ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' });
      return probleme;
    }
    const c = config as unknown as Record<string, unknown>;
    if (c.strecke !== undefined && c.strecke !== ZUFALL && !(STRECKEN as readonly unknown[]).includes(c.strecke)) probleme.push({ path: 'strecke', messageKey: 'ruleset.invalid', severity: 'error' });
    if (c.runden !== undefined && (typeof c.runden !== 'number' || !Number.isInteger(c.runden) || c.runden < 1 || c.runden > 5)) {
      probleme.push({ path: 'runden', messageKey: 'ruleset.invalid', severity: 'error' });
    }
    if (!(SITZE as readonly number[]).includes(seats)) probleme.push({ path: 'seats', messageKey: 'ruleset.tableSizeUnsupported', severity: 'error' });
    if (rounds !== 1) probleme.push({ path: 'rounds', messageKey: 'ruleset.roundsOutOfRange', severity: 'error' });
    return probleme;
  },

  createParty(o: CreatePartyOptions<KartRegeln>): KartPartie {
    const c = istRegelsatz(o.config) ? o.config : DEFAULT_REGELN;
    return erzeugePartie({
      // „Zufall" wird hier zur echten Strecke: Partie und Sicht kennen nur Strecken, die die Geräte bauen können.
      regeln: { strecke: (c.strecke as string) === ZUFALL ? streckeAusSaat(o.seed) : (c.strecke ?? DEFAULT_REGELN.strecke), runden: c.runden ?? DEFAULT_REGELN.runden },
      saat: o.seed,
      sitze: o.seats,
      ...(o.botSeats ? { botSitze: o.botSeats } : {}),
      ...(o.botLevel ? { botStufe: o.botLevel } : {}),
    });
  },

  act: (p, sitz, a) => verarbeite(p, sitz, a),

  /** Immer null: Alle fahren gleichzeitig. */
  currentActor: () => null,

  /** Leer: Lenken, Driften und Items entstehen auf dem Gerät. */
  legalActions: () => [],

  isFinished: (p) => p.ausgang !== null,

  interludeMs: (p) => (p.ausgang !== null ? null : p.startFrist ? BEREIT_MS : stillstandMs(p.regeln.runden)),

  advanceInterlude: (p) => schliesseAb(p),

  standings(p): PartyStanding[] {
    return platzierungen(p).map((x) => ({ seat: x.sitz, points: x.punkte, place: x.platz, left: p.ausstiege.includes(x.sitz) }));
  },

  markLeft: (p, sitz) => ausstieg(p, sitz),

  viewFor: (p): KartView => ({
    saat: p.saat,
    sitze: p.sitze,
    botSitze: p.botSitze,
    botStufe: p.botStufe,
    strecke: p.regeln.strecke,
    runden: p.regeln.runden,
    bereit: p.bereit,
    gestartet: p.gestartet,
    ziele: p.ziele,
    ausstiege: p.ausstiege,
    ausgang: p.ausgang,
  }),

  spectatorView: (p): KartView => kart.viewFor(p, 0),

  viewCursor: (p) => p.stand,

  /**
   * Wird nie aufgerufen (`currentActor` ist immer null), muss aber
   * existieren. Die Bots fahren auf einem Gerät, nicht im Server; `nichts`
   * ist die einzige Antwort, die nichts verstellt.
   */
  botAction: (): KartAktion => ({ art: 'nichts' }),

  serialize: codec.serialize,
  deserialize: codec.deserialize,

  /** 30 Punkte je gefahrenem Rennen, für alle gleich, die es zu Ende gefahren sind. */
  xpBasis(p): Readonly<Record<number, number>> {
    if (!p.ausgang) return {};
    const r: Record<number, number> = {};
    for (let s = 0; s < p.sitze; s += 1) r[s] = p.ausstiege.includes(s) ? 0 : 30;
    return r;
  },
};

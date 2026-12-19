/**
 * BroLegends als Spielmodul der Plattform.
 *
 * Eine Echtzeitgattung wie Kartrennen, Golf und Feldherr: `currentActor` ist
 * immer null (beide kämpfen gleichzeitig), `legalActions` leer (Laufen und
 * Werfen entstehen auf dem Gerät). Damit die Plattform trotzdem von selbst
 * weitermacht, wenn ein Tisch stillsteht, gibt es die Schaupause: vor dem
 * Start `BEREIT_MS`, danach `STILLSTAND_MS`. Der Rest steht in partie.ts und
 * docs/BROLEGENDS.md.
 */

import type { ConfigProblem, CreatePartyOptions, GameMeta, GameModule, PartyStanding } from '@brauweg/game-api';
import { snapshotCodec } from '@brauweg/game-api';

import {
  type Ausgang,
  BEREIT_MS,
  type BroLegendsAktion,
  type BroLegendsPartie,
  type BroLegendsRegeln,
  DEFAULT_REGELN,
  STILLSTAND_MS,
  ausstieg,
  erzeugePartie,
  schliesseAb,
  verarbeite,
} from './partie.js';

const codec = snapshotCodec<BroLegendsPartie>(1);

/** Was jedes Gerät sieht — alles, es gibt nichts Verdecktes. */
export interface BroLegendsView {
  readonly saat: number;
  readonly sitze: number;
  readonly botSitze: readonly number[];
  readonly killZiel: number;
  readonly bereit: readonly number[];
  readonly gestartet: boolean;
  readonly ausstiege: readonly number[];
  readonly ausgang: Ausgang | null;
}

/** 2 = Duell, 4 = 2 gegen 2 (Team = Sitz % 2: Sitze 0 und 2 gegen 1 und 3). */
const SITZE = [2, 4] as const;

const meta: GameMeta = {
  id: 'brolegends',
  nameKey: 'game.brolegends',
  availability: 'playable',
  seatCounts: SITZE,
  rotationSize: () => 1,
  suggestedRounds: () => [1],
  // xpBasis ist hier „ein Duell", keine Kartenzahl.
  xpBasisZaehltKarten: false,
};

function istRegelsatz(x: unknown): x is BroLegendsRegeln {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

export const brolegends: GameModule<BroLegendsPartie, BroLegendsAktion, BroLegendsView, BroLegendsRegeln> = {
  meta,
  /**
   * 1: erste Fassung (08.12.2026). ERHÖHEN, sobald sich Spielkern oder
   * Funkformat so ändern, dass zwei Geräte verschiedener Stände nicht mehr
   * dasselbe Duell sehen.
   * 2: Laden, Zustände, 15 Fähigkeiten, 2 gegen 2 — der Funk trägt mehr Zahlen je Pinguin (08.12.2026).
   * 3: Champions mit vier festen Fähigkeiten und baubare Gegenstände — anderer Funk, andere Regeln (12.12.2026).
   * 4: Keine Champions mehr, Fähigkeiten-Draft mit Elementen, neuer Laden — anderer Funk (14.12.2026).
   * 5: Auslösbare Meisterstücke auf 1 bis 4, Ring der Macht, Element Dunkel — der Funk trägt mehr je Pinguin (14.12.2026).
   * 6: Zähler für die Übersicht auf Tab (Vasallen, Lager, Drachen, verdiente Münzen) je Pinguin im Funk (14.12.2026).
   * 7: Neue Karte mit schrägen Lanes und Eistürmen (14.12.2026).
   * 8: Wirkzeit — Fähigkeiten holen erst aus; der Funk trägt je Pinguin den laufenden Wurf (18.12.2026).
   * 9: Bis zu sechs eines Elements, Stufen 5 und 6 je Element — andere Regeln (19.12.2026).
   * 10: Auto-Angriff je Element, Start auf Stufe 0 mit Startwahl — der Funk trägt den Auto-Angriff, neue Geschosse und Befehle (19.12.2026).
   * 11: Begleiter: beschworene Wesen als Vasallen-Typen (Krabbe, Möwe, Schneemann, Irrlicht, Fledermaus), fünf neue Fähigkeiten, Krabbennest, Geschoss Schneewurf (19.12.2026).
   * 12: Außendschungel (19.12.2026): Das Feld ist 84 m breit statt 50, neun Lager statt fünf und über hundert neue Felsen — die gepackte Welt hat andere Längen, alte Clients dürfen nicht mitspielen.
   */
  protocolVersion: 12,

  defaultConfig: () => DEFAULT_REGELN,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = [];
    if (!istRegelsatz(config)) {
      probleme.push({ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' });
      return probleme;
    }
    const c = config as unknown as Record<string, unknown>;
    if (c.kills !== undefined && (typeof c.kills !== 'number' || !Number.isInteger(c.kills) || c.kills < 1 || c.kills > 20)) {
      probleme.push({ path: 'kills', messageKey: 'ruleset.invalid', severity: 'error' });
    }
    if (!(SITZE as readonly number[]).includes(seats)) probleme.push({ path: 'seats', messageKey: 'ruleset.tableSizeUnsupported', severity: 'error' });
    if (rounds !== 1) probleme.push({ path: 'rounds', messageKey: 'ruleset.roundsOutOfRange', severity: 'error' });
    return probleme;
  },

  createParty(o: CreatePartyOptions<BroLegendsRegeln>): BroLegendsPartie {
    const c = istRegelsatz(o.config) ? o.config : DEFAULT_REGELN;
    return erzeugePartie({
      regeln: { kills: c.kills ?? DEFAULT_REGELN.kills },
      saat: o.seed,
      sitze: o.seats,
      ...(o.botSeats ? { botSitze: o.botSeats } : {}),
    });
  },

  act: (p, sitz, a) => verarbeite(p, sitz, a),

  /** Immer null: Beide kämpfen gleichzeitig. */
  currentActor: () => null,

  /** Leer: Laufen, Angreifen und Fähigkeiten entstehen auf dem Gerät. */
  legalActions: () => [],

  isFinished: (p) => p.ausgang !== null,

  interludeMs: (p) => (p.ausgang !== null ? null : p.startFrist ? BEREIT_MS : STILLSTAND_MS),

  advanceInterlude: (p) => schliesseAb(p),

  standings(p): PartyStanding[] {
    const sieger = p.ausgang?.sieger ?? null;
    return Array.from({ length: p.sitze }, (_, sitz) => ({
      seat: sitz,
      points: p.ausgang?.kills[sitz] ?? 0,
      // Ohne Sieger (Frist) teilen sich alle Platz 1. Der Sieger ist ein Team: alle Sitze mit derselben Parität.
      place: sieger === null || sieger % 2 === sitz % 2 ? 1 : 2,
      left: p.ausstiege.includes(sitz),
    }));
  },

  markLeft: (p, sitz) => ausstieg(p, sitz),

  viewFor: (p): BroLegendsView => ({
    saat: p.saat,
    sitze: p.sitze,
    botSitze: p.botSitze,
    killZiel: p.regeln.kills,
    bereit: p.bereit,
    gestartet: p.gestartet,
    ausstiege: p.ausstiege,
    ausgang: p.ausgang,
  }),

  spectatorView: (p): BroLegendsView => brolegends.viewFor(p, 0),

  viewCursor: (p) => p.stand,

  /**
   * Wird nie aufgerufen (`currentActor` ist immer null), muss aber
   * existieren. Der Bot kämpft auf dem Gerät des Gastgebers, nicht im Server.
   */
  botAction: (): BroLegendsAktion => ({ art: 'nichts' }),

  serialize: codec.serialize,
  deserialize: codec.deserialize,

  /** 30 Punkte je Duell für beide, die bis zum Ende dabei waren. */
  xpBasis(p): Readonly<Record<number, number>> {
    if (!p.ausgang) return {};
    const r: Record<number, number> = {};
    for (let s = 0; s < p.sitze; s += 1) r[s] = p.ausstiege.includes(s) ? 0 : 30;
    return r;
  },
};

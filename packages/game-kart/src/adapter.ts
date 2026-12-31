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
  abschnitt,
  BEREIT_MS,
  imNachlauf,
  NACHLAUF_MS,
  CUPS,
  ZUFALLSCUP,
  ZUFALLSCUP_RENNEN,
  cupStrecken,
  cupArt,
  istCup,
  rennSaat,
  ZWISCHEN_MS,
  DEFAULT_REGELN,
  type KartAktion,
  type KartPartie,
  type KartRegeln,
  stillstandMs,
  STRECKEN,
  streckeAusSaat,
  ZUFALL,
  type Teilwahl,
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
  /** Teilewahl je Sitz aus dem Kart-Baukasten; wer fehlt, fährt Standardteile. */
  readonly teile: Readonly<Record<number, Teilwahl>>;
  readonly gestartet: boolean;
  readonly ziele: Readonly<Record<number, Zielmeldung>>;
  readonly ausstiege: readonly number[];
  readonly ausgang: { readonly folge: readonly number[] } | null;
  /** Nur im Cup: Name, Strecken, laufendes Rennen (ab 0), Punkte je Sitz, Einlauf jedes gewerteten Rennens. */
  readonly cup: { readonly name: string; readonly strecken: readonly string[]; readonly nr: number; readonly punkte: readonly number[]; readonly rennen: readonly (readonly number[])[]; readonly zuletzt: readonly number[] } | null;
  /** Im Cup zwischen zwei Rennen: Zwischenwertung. */
  readonly zwischen: boolean;
  /** Wer in der Zwischenwertung schon „weiter“ getippt hat. */
  readonly weiter: readonly number[];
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
  // Die Cups dahinter, als `cup-<name>`; ihr `strecke` ist die erste Strecke des Cups. `strecken` liest nur die
  // Lobby für die Bildreihe unter der Cup-Kachel — gefahren wird, was CUPS sagt.
  spielarten: [
    ...[ZUFALL, ...STRECKEN].map((id) => ({ id, config: { strecke: id, runden: DEFAULT_REGELN.runden, variante: id } })),
    // Der Zufallscup zuerst, wie „Zufall“ vor den Strecken (Robin, 12.12.2026). Er zieht erst am Tisch; die Lobby zeigt vier Würfel statt Strecken.
    { id: cupArt(ZUFALLSCUP), config: { strecke: ZUFALL, cup: ZUFALLSCUP, strecken: Array.from({ length: ZUFALLSCUP_RENNEN }, () => ZUFALL), runden: DEFAULT_REGELN.runden, variante: cupArt(ZUFALLSCUP) } },
    ...(Object.keys(CUPS) as (keyof typeof CUPS)[]).map((c) => ({ id: cupArt(c), config: { strecke: CUPS[c][0], cup: c, strecken: [...CUPS[c]], runden: DEFAULT_REGELN.runden, variante: cupArt(c) } })),
  ],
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
    if (c.cup !== undefined && !istCup(c.cup)) probleme.push({ path: 'cup', messageKey: 'ruleset.invalid', severity: 'error' });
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
      regeln: istCup(c.cup)
        ? { strecke: cupStrecken(c.cup, o.seed)[0]!, runden: c.runden ?? DEFAULT_REGELN.runden, cup: c.cup }
        : { strecke: (c.strecke as string) === ZUFALL ? streckeAusSaat(o.seed) : (c.strecke ?? DEFAULT_REGELN.strecke), runden: c.runden ?? DEFAULT_REGELN.runden },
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

  interludeMs: (p) => (p.ausgang !== null ? null : p.zwischen ? ZWISCHEN_MS : p.startFrist ? BEREIT_MS : imNachlauf(p) ? NACHLAUF_MS : stillstandMs(p.regeln.runden)),

  /** Jeder Abschnitt (Wahl, Rennen, Nachlauf, Zwischenwertung) mit eigener voller Frist — siehe `abschnitt`. */
  interludeKey: (p) => (p.ausgang !== null ? null : abschnitt(p)),

  advanceInterlude: (p) => schliesseAb(p),

  standings(p): PartyStanding[] {
    return platzierungen(p).map((x) => ({ seat: x.sitz, points: x.punkte, place: x.platz, left: p.ausstiege.includes(x.sitz) }));
  },

  markLeft: (p, sitz) => ausstieg(p, sitz),

  viewFor: (p): KartView => ({
    // Im Cup je Rennen eine eigene Saat; die Geräte bauen ihr Rennen daraus.
    saat: rennSaat(p),
    sitze: p.sitze,
    botSitze: p.botSitze,
    botStufe: p.botStufe,
    strecke: p.regeln.strecke,
    runden: p.regeln.runden,
    bereit: p.bereit,
    teile: p.teile ?? {},
    gestartet: p.gestartet,
    ziele: p.ziele,
    ausstiege: p.ausstiege,
    ausgang: p.ausgang,
    cup: p.cup ?? null,
    zwischen: !!p.zwischen,
    weiter: p.weiter ?? [],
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

  /** 30 Punkte je gefahrenem Rennen (im Cup je gewertetem), für alle gleich, die bis zum Ende dabei waren. */
  xpBasis(p): Readonly<Record<number, number>> {
    if (!p.ausgang) return {};
    const r: Record<number, number> = {};
    const rennen = p.cup ? p.cup.rennen.length : 1;
    for (let s = 0; s < p.sitze; s += 1) r[s] = p.ausstiege.includes(s) ? 0 : 30 * rennen;
    return r;
  },
};

/**
 * Golf als Spielmodul der Plattform.
 *
 * Einzige Stelle, an der Plattform und Spiel einander kennen — wie bei jedem
 * anderen Modul. Golf teilt mit Feldherr die grosse Abweichung vom
 * Kartenspiel-Normalfall:
 *
 *   1. `currentActor` liefert immer null. Alle acht Sitze spielen gleichzeitig
 *      und live auf derselben Bahn; niemand "ist am Zug" im Sinn der
 *      Plattform. Ueber die Leitung gehen ausschliesslich Schlaege, mit
 *      denen der Server nichts weiter anfaengt als sie in Reihenfolge zu
 *      halten (SPEZIFIKATION-GOLF.md Abschnitt 2).
 *   2. `legalActions` ist leer — die Schaltflaechen (Ziehen, Loslassen)
 *      entstehen aus der Physik auf dem Geraet, nicht aus einer Liste vom
 *      Server, der die Baelle gar nicht kennt.
 *
 * Anders als Feldherr braucht Golf aber eine Schaupause: Ohne Zugfolge kennt
 * die Plattform sonst keinen Grund, jemals von selbst weiterzumachen, wenn
 * ein Tisch stillsteht. `interludeMs` liefert deshalb `STILLSTAND_MS`, solange
 * die Partie laeuft, und `advanceInterlude` schliesst sie mit den vorhandenen
 * Meldungen ab (siehe `schliesseAb` in partie.ts). `phaseMs`/`advancePhase`
 * gibt es dagegen nicht: Golf kennt keine Phase, die laeuft, WAEHREND jemand
 * am Zug ist — es ist ja nie jemand am Zug.
 */

import type {
  BotLevel,
  ConfigProblem,
  CreatePartyOptions,
  GameMeta,
  GameModule,
  PartyStanding,
} from '@brauweg/game-api';
import { snapshotCodec } from '@brauweg/game-api';

import { KATALOG_BIS_K40, waehleBahnen } from './bahnen.js';
import { lobbyDaten, pruefeBahnwahl } from './bahnwahl.js';
import { bahnsatzVon } from './kurse.js';
import { bestleistungenJeSitz } from './bestleistung.js';
import { type GolfModus, modusVon, pruefeModus } from './modus.js';
import {
  type GolfAusgang,
  type GolfAusstieg,
  type GolfMeldung,
  type GolfPartie,
  ausstieg,
  erzeugePartie,
  platzierungen,
  schliesseAb,
  verarbeite,
} from './partie.js';
import {
  DEFAULT_REGELN,
  LOECHER_MAX,
  LOECHER_MIN,
  STILLSTAND_MS,
  TAKT_MS,
  VORLAUF_TAKTE,
  type GolfAktion,
  type GolfRegeln,
  type Zug,
} from './regeln.js';
import { SPIELARTEN } from './spielarten.js';

/*
 * Bleibt 1, obwohl `GolfPartie` am 22.09.2026 das Feld `bahnen` bekam: Ein
 * Schnappschuss von davor laedt weiter und bekommt die Folge in `deserialize`
 * nachgezogen — aus derselben Saat mit derselben Rechnung, die seine Geraete
 * damals selbst angestellt haben. Eine hoehere Nummer hiesse dagegen, dass
 * jeder beim Deploy laufende Tisch beim Laden wirft.
 */
const SNAPSHOT_VERSION = 1;
const codec = snapshotCodec<GolfPartie>(SNAPSHOT_VERSION);

export interface GolfView {
  readonly saat: number;
  readonly sitze: number;
  readonly loecher: number;
  /**
   * Die Bahnen der Partie als Kennungen, eine je Loch in Spielfolge (seit
   * dem 22.09.2026). Der Client loest sie gegen seine Geometrien auf; kennt
   * er eine nicht, ist er zu alt und meldet das.
   */
  readonly bahnen: readonly string[];
  readonly botSitze: readonly number[];
  /**
   * Schlaege beider... aller Sitze, aeltester zuerst. Wie bei Feldherr nicht
   * unbedingt alle: `abIndex` sagt, an welcher Stelle der Partie dieser
   * Ausschnitt beginnt (siehe `viewCursor`).
   */
  readonly zuege: readonly (Zug & { readonly sitz: number })[];
  readonly abIndex: number;
  readonly ausstiege: readonly GolfAusstieg[];
  readonly meldungen: Readonly<Record<number, GolfMeldung>>;
  readonly ausgang: GolfAusgang | null;
  readonly taktMs: number;
  readonly vorlauf: number;
  readonly botStufe: BotLevel;
  /**
   * Klassisch oder Fun (seit dem 22.09.2026, siehe modus.ts). Die Geräte
   * ziehen daraus, zusammen mit `saat`, den Modifikator jedes Lochs selbst.
   */
  readonly modus: GolfModus;
  /**
   * `'neu'`, wenn der Tisch einen der neuen Kurse spielt (Golf neu, seit dem
   * 28.11.2026) — der Client oeffnet daran die 3D-Buehne statt der
   * Draufsicht. Ein Feld mehr in der Sicht, aber kein Sprung der
   * `protocolVersion`: Ein Client von davor liest daran vorbei, und an
   * einem neuen Tisch kennt er die Bahnen ohnehin nicht (er zeigt dann den
   * Hinweis „bitte neu laden", statt zu rechnen).
   */
  readonly bahnsatz: 'alt' | 'neu';
}

const meta: GameMeta = {
  // Die Kurse — siehe spielarten.ts.
  spielarten: SPIELARTEN,
  id: 'golf',
  nameKey: 'game.golf',
  availability: 'playable',
  seatCounts: [1, 2, 3, 4, 5, 6, 7, 8],
  // Die Mitspielersuche (Quick-Play) baut Vierertische, nicht Achtertische
  // (28.11.2026, docs/STARTSEITE-UMBAU-PLAN.md): Jedes Loch wartet auf alle,
  // sieben Bots um einen Suchenden machen die Runde nur laenger. Acht bleiben
  // fuer den verabredeten Tisch.
  suchSitze: 4,
  /** Golf kennt keine Geberrotation — jedes Loch spielen alle gleichzeitig. */
  rotationSize: () => 1,
  suggestedRounds: () =>
    Array.from({ length: LOECHER_MAX - LOECHER_MIN + 1 }, (_, i) => LOECHER_MIN + i),
  /**
   * xpBasis ist hier "Loecher gespielt", keine Kartenzahl — die Kartenaufgabe
   * des Tages soll nicht mit jeder Golfrunde mitwachsen.
   */
  xpBasisZaehltKarten: false,
  /**
   * Die Bahnauswahl stellt Sitz 0 in der Lobby ein, nachdem die anderen schon
   * beigetreten sind (seit dem 22.09.2026). Golf kennt keine Chips und keinen
   * Einsatz — jeder gueltige Regelsatz ist fuer alle Sitzenden zumutbar.
   */
  regelnInDerLobby: true,
};

function istRegelsatz(x: unknown): x is GolfRegeln {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

export const golf: GameModule<GolfPartie, GolfAktion, GolfView, GolfRegeln> = {
  meta,
  /** Erste Fassung — noch keine Protokollgeschichte. */
  /**
   * 2 seit dem 06.09.2026 abends: Physikänderung (Geistphase bis zum ersten
   * Schlag statt Immunfrist, ein gemeinsamer Abschlag). Die Sicht ist gleich
   * geblieben — aber zwei Geräte mit verschiedener Physik rechnen aus
   * derselben Zugliste verschiedene Partien, und genau das hält die
   * Versionsgrenze des Gateways auseinander.
   *
   * 3 seit dem 21.09.2026: Bot-Änderung (Kraft über Sand und Eis, Portalpaare
   * im Wegfeld, Schlag ins Portal mit Tempo). Die Bots rechnen auf jedem
   * Gerät selbst — ein alter Bot und ein neuer spielen aus derselben Saat
   * verschiedene Schläge, und die Partie läuft auseinander.
   *
   * 4 seit dem 22.09.2026: Die Sicht trägt die Bahnfolge als Kennungen
   * (`bahnen`). Ein Client von davor zöge sie weiter selbst aus seinem
   * Katalog — heute noch dieselbe Folge, aber mit der ersten neuen Bahn
   * nicht mehr, und genau diese Stille soll die Grenze verhindern.
   *
   * 5 seit dem 22.09.2026 nachts: Bot-Änderung (Probeschläge über
   * Beschleuniger, Drehkreuz, Strudel, Sprungfeld; Bumper als Hindernis,
   * Drehkreuz im Wegfeld teurer) — derselbe Grund wie bei 3.
   *
   * 6 seit dem 23.09.2026: Fun-Modus (Roulette je Loch, modus.ts). Die Sicht
   * trägt `modus`, Physik und Bots lesen die Werte des Lochs. Ein Client von
   * davor spielte einen Fun-Tisch klassisch — eine andere Partie aus
   * derselben Zugliste.
   *
   * 7 seit dem 23.09.2026: Physikänderung am Strudel (hält keinen Ball mehr
   * fest, siehe `bewege` in physik.ts) — derselbe Grund wie bei 3.
   *
   * 8 seit dem 23.09.2026: Power-ups im Fun-Modus. Die Sicht bleibt gleich,
   * aber Physik und Bots rechnen ein Fun-Loch mit Feldern — ein Client von
   * davor spielte es ohne.
   *
   * 9 seit dem 23.09.2026: Störschläge im Fun-Modus. Ein Zug kann jetzt
   * `art: 'ausloesen'` tragen (regeln.ts) — ein Client von davor rechnete
   * ihn als Schlag, und die Felder eines Fun-Lochs kommen aus sieben Arten.
   *
   * 10 seit dem 23.09.2026: Bot-Änderung (Störschläge: Umweg zu Störfeldern,
   * Bombe und Klebefeld gezielter, Warten auf einen rollenden Führenden,
   * bot-stoer.ts im Client) — derselbe Grund wie bei 3.
   *
   * BLEIBT 10 mit Golf neu (28.11.2026: Hoehe in der Physik, Faehigkeiten zum
   * Einsammeln, drei neue Kurse). Die Versionsgrenze trennt Geraete, die aus
   * derselben Zugliste verschiedene Partien rechnen — und das gibt es hier
   * nicht: Eine Bahn ohne Hoehenteile und ohne Kisten rechnet der neue Client
   * Zeile fuer Zeile wie der alte (`klassisch-gold.test.ts` und alle anderen
   * Golf-Tests laufen unveraendert), und die neuen Bahnen kennt ein alter
   * Client gar nicht — er loest die Kennungen nicht auf und zeigt „bitte neu
   * laden", statt zu rechnen. Der Zug `ausloesen` bleibt, was er war; an
   * einer Bahn mit Kisten bedeutet er „Faehigkeit einsetzen", und die gibt
   * es nur an neuen Tischen. Eine hoehere Nummer wuerfe dagegen jeden beim
   * Deploy laufenden Tisch des ALTEN Golfs hinaus, das unveraendert in den
   * naechsten Release geht.
   *
   * ERHOEHEN, sobald der Schalter `?golf=neu` kippt oder sich danach an der
   * Physik der neuen Bahnen etwas aendert: Dann gibt es zwei Staende, die
   * dieselbe neue Bahn verschieden rechnen.
   */
  protocolVersion: 10,

  defaultConfig: () => DEFAULT_REGELN,

  validateConfig(config: unknown, seats: number, rounds: number): ConfigProblem[] {
    const probleme: ConfigProblem[] = [];
    if (!istRegelsatz(config)) {
      probleme.push({ path: 'config', messageKey: 'golf.regelnUnbekannt', severity: 'error' });
    }
    if (!Number.isInteger(seats) || seats < 1 || seats > 8) {
      probleme.push({ path: 'seats', messageKey: 'golf.sitzzahl', severity: 'error' });
    }
    if (!Number.isInteger(rounds) || rounds < LOECHER_MIN || rounds > LOECHER_MAX) {
      probleme.push({ path: 'rounds', messageKey: 'golf.loecher', severity: 'error' });
    }
    // Die Bahnauswahl (Kurs, Filter, Einzelauswahl) — siehe bahnwahl.ts.
    probleme.push(...pruefeBahnwahl(config));
    // Klassisch oder Fun — siehe modus.ts.
    probleme.push(...pruefeModus(config));
    return probleme;
  },

  /** Kurse und Themen fuer die Lobby, bevor es eine Sicht gibt (siehe bahnwahl.ts). */
  lobbyDaten,

  createParty(options: CreatePartyOptions<GolfRegeln>): GolfPartie {
    return erzeugePartie({
      regeln: istRegelsatz(options.config) ? options.config : DEFAULT_REGELN,
      saat: options.seed,
      sitze: options.seats,
      loecher: options.rounds,
      botSitze: options.botSeats,
      botStufe: options.botLevel,
    });
  },

  act: (partie, sitz, aktion) => verarbeite(partie, sitz, aktion),

  /** Immer null: Alle Sitze handeln gleichzeitig und jederzeit auf dem Geraet. */
  currentActor: () => null,

  /** Leer: Zielen und Schiessen entstehen aus der Physik auf dem Geraet. */
  legalActions: () => [],

  isFinished: (partie) => partie.ausgang !== null,

  /**
   * Sicherheitsnetz statt Zugtimer (siehe Modulkopf). Endet erst, wenn
   * `advanceInterlude` (oder eine vollstaendige Meldungsrunde ueber `act`)
   * einen Ausgang setzt.
   */
  interludeMs: (partie) => (partie.ausgang === null ? STILLSTAND_MS : null),

  /**
   * Jeder Schlag, jede Meldung und jeder Ausstieg stellt die Frist neu. Ohne
   * dieses Merkmal misst die Plattform ab PARTIEBEGINN, weil Golf eine einzige
   * lange Schaupause ist: Eine Partie ueber mehrere Bahnen wurde nach sechs
   * Minuten mitten im Spiel geschlossen (27.12.2026).
   */
  interludeKey: (partie) =>
    `${partie.zuege.length}:${Object.keys(partie.meldungen).length}:${partie.ausstiege.length}`,

  advanceInterlude: (partie) => schliesseAb(partie),

  /**
   * Ohne eine einzige Ergebnismeldung steht nur fest, dass alle weg sind
   * (Zurueck-Pfeil, Ausstieg, Stillstand). `platzierungen` setzt dann jeden auf
   * Platz 1, und das Weggehen zaehlte als Sieg.
   */
  nichtGespielt: (partie) => Object.keys(partie.meldungen).length === 0,

  standings(partie): PartyStanding[] {
    const abgeschlossen = partie.ausgang !== null && !partie.ausgang.strittig;
    const ausgestiegen = new Set(partie.ausstiege.map((a) => a.sitz));
    // Die Bestleistung je Bahn (bestleistung.ts) — nur wo es eine gibt, damit
    // der Endstand ohne sie genauso aussieht wie vor dem 22.09.2026.
    const bestleistungen = bestleistungenJeSitz(partie);
    return platzierungen(partie.ausgang, partie.sitze).map((p) => ({
      seat: p.sitz,
      points: abgeschlossen ? Math.max(0, partie.loecher * 12 - p.schlaege) : 0,
      place: p.platz,
      left: ausgestiegen.has(p.sitz),
      ...(bestleistungen[p.sitz]?.length ? { bestleistungen: bestleistungen[p.sitz] } : {}),
    }));
  },

  markLeft: (partie, sitz) => ausstieg(partie, sitz),

  /**
   * Alles liegt offen — wie bei Feldherr sieht ohnehin jeder dieselbe Bahn
   * und dieselben Baelle, nur auf dem eigenen Geraet gerechnet statt vom
   * Server verschickt.
   */
  viewFor: (partie, _sitz, seit = 0): GolfView => {
    const ab = Math.max(0, Math.min(seit, partie.zuege.length));
    return {
      saat: partie.saat,
      sitze: partie.sitze,
      loecher: partie.loecher,
      bahnen: partie.bahnen,
      botSitze: partie.botSitze,
      zuege: ab === 0 ? partie.zuege : partie.zuege.slice(ab),
      abIndex: ab,
      ausstiege: partie.ausstiege,
      meldungen: partie.meldungen,
      ausgang: partie.ausgang,
      taktMs: TAKT_MS,
      vorlauf: VORLAUF_TAKTE,
      botStufe: partie.botStufe,
      modus: modusVon(partie.regeln),
      bahnsatz: bahnsatzVon(partie.regeln),
    };
  },

  spectatorView: (partie, seit = 0): GolfView => golf.viewFor(partie, 0, seit),

  /** Die Zugliste ist append-only — ihre Laenge ist die Marke. */
  viewCursor: (partie): number => partie.zuege.length,

  /**
   * Wird nie aufgerufen, weil `currentActor` immer null ist — muss aber
   * existieren. `{art:'ergebnis', ...}` waere gefaehrlich (ein erratenes
   * Ergebnis koennte die Partie fuer echte Meldungen sperren); `{art:'aufgabe'}`
   * waere falsch (Golf-Bots leben im Client, sie geben nie auf). Die einzige
   * ungefaehrliche Antwort ist `nichts` — `act` ignoriert sie folgenlos.
   */
  botAction: (): GolfAktion => ({ art: 'nichts' }),

  serialize: codec.serialize,

  /** Füllt `bahnen` bei Schnappschüssen von vor dem 22.09.2026 nach (siehe SNAPSHOT_VERSION). */
  deserialize(raw: unknown): GolfPartie {
    const partie = codec.deserialize(raw) as GolfPartie & { bahnen?: readonly string[] };
    if (Array.isArray(partie.bahnen)) return partie;
    // Gegen den Katalog von damals, nicht den heutigen — siehe KATALOG_BIS_K40.
    return { ...partie, bahnen: waehleBahnen(partie.saat, partie.loecher, KATALOG_BIS_K40) };
  },

  /**
   * 15 Punkte je gespieltem Loch, fuer jeden Sitz gleich — auch bei
   * strittigem Ausgang: Dass Geraete auseinanderliefen, ist kein Verschulden
   * der Spieler, und gespielt haben trotzdem alle dieselbe Rundenzahl.
   */
  xpBasis(partie): Readonly<Record<number, number>> {
    if (!partie.ausgang) return {};
    const punkte = 15 * partie.loecher;
    const ergebnis: Record<number, number> = {};
    for (let s = 0; s < partie.sitze; s += 1) ergebnis[s] = punkte;
    return ergebnis;
  },
};

/**
 * Tabro als Spielmodul der Plattform.
 *
 * Eine Sache weicht vom Kartenspiel ab: Während erklärt wird, nennt
 * `currentActor` niemanden, und die Minute läuft als Schaupause
 * (`interludeMs`). Nennte es den Erklärer, spielte die Plattform nach dessen
 * Zugzeit einen Bot-Zug für ihn — und „Erraten" ohne Erratenes wäre ein
 * geschenkter Punkt. Handeln dürfen in der Pause trotzdem alle, die
 * `legalActions` nennt: der Erklärer und jeder aus dem Team, das zuhört.
 */

import { snapshotCodec, type ConfigProblem, type GameModule } from '@brauweg/game-api';

import { beendeZug, erzeugePartie, lasseAus, leiter, menschenIm, punkte, siegerTeam, steigeAus, verarbeite, type TabroPartie } from './partie.js';
import { BEREIT_MS, ERKLAER_MS, RUNDEN_MAX, SITZE, STANDARD_REGELN, ZUGZEIT_MS, type TabroAktion, type TabroRegeln } from './regeln.js';
import { erlaubteAktionen, sichtFuer, type TabroSicht } from './sicht.js';

export const tabro: GameModule<TabroPartie, TabroAktion, TabroSicht, TabroRegeln> = {
  meta: {
    id: 'tabro',
    nameKey: 'game.tabro',
    availability: 'playable',
    seatCounts: [...SITZE],
    // Falls doch einmal gesucht wird: vier Plätze, nicht zwölf.
    suchSitze: 4,
    rotationSize: () => 1,
    /*
     * Eine Runde sind zwei Minuten (beide Teams einmal). Zuerst die Zahl, bei
     * der jeder einmal erklärt, dann das Doppelte und Dreifache.
     */
    suggestedRounds: (sitze) => {
      const jeder = Math.ceil(sitze / 2);
      return [jeder, jeder * 2, jeder * 3].filter((r) => r <= RUNDEN_MAX);
    },
    xpBasisZaehltKarten: false,
    zugzeitMs: ZUGZEIT_MS,
    // `auslassen` nimmt das Modul auch an, wenn es nicht angeboten wird (sicht.ts).
    legalActionsUnvollstaendig: true,
    // Wer nur mitrat, tippt minutenlang nichts und ist trotzdem da.
    abwesendNurOhneVerbindung: true,
    // Zu zweit im Team geht es weiter: einer erklärt, einer rät.
    weiterNachAusstieg: (p: TabroPartie) => menschenIm(p, 0).length >= 2 && menschenIm(p, 1).length >= 2,
  },
  protocolVersion: 1,

  defaultConfig: () => STANDARD_REGELN,

  validateConfig(config, sitze, runden): ConfigProblem[] {
    const probleme: ConfigProblem[] = [];
    if (typeof config !== 'object' || config === null || Array.isArray(config)) {
      probleme.push({ path: 'config', messageKey: 'ruleset.notAnObject', severity: 'error' });
    }
    if (!SITZE.includes(sitze)) {
      probleme.push({ path: 'seats', messageKey: 'ruleset.tableSizeUnsupported', severity: 'error' });
    }
    if (!Number.isInteger(runden) || runden < 1 || runden > RUNDEN_MAX) {
      probleme.push({ path: 'rounds', messageKey: 'ruleset.roundsOutOfRange', severity: 'error' });
    }
    return probleme;
  },

  createParty: (o) =>
    erzeugePartie({
      // Die lange Saat, wo es sie gibt: Aus der kurzen Zahl ließe sich der Stapel vorausrechnen.
      saat: o.seedHex ?? String(o.seed),
      sitze: o.seats,
      runden: o.rounds,
      botSitze: o.botSeats ?? [],
    }),

  act: verarbeite,

  currentActor(p) {
    if (p.phase === 'aufstellung') return leiter(p);
    return p.phase === 'bereit' ? p.erklaerer : null;
  },

  legalActions: erlaubteAktionen,
  isFinished: (p) => p.phase === 'ende',
  // Nur abgegeben, nie erklärt: Alle stünden auf Platz 1 und gewönnen.
  nichtGespielt: (p) => p.verlauf.length === 0,

  interludeMs: (p) => (p.phase === 'erklaeren' ? ERKLAER_MS : null),
  interludeKey: (p) => p.zug,
  advanceInterlude: beendeZug,

  // Wer „Los" nicht tippt, wird übersprungen. Der Schlüssel nennt auch den
  // Erklärer: Springt der Nächste ein, bekommt er die volle Frist.
  phaseMs: (p) => (p.phase === 'bereit' ? BEREIT_MS : null),
  phaseKey: (p) => `${p.zug}:${p.erklaerer}`,
  advancePhase: lasseAus,

  standings(p) {
    const sieger = siegerTeam(p);
    const stand = punkte(p);
    const weg = (seat: number): boolean => p.ausgestiegen.includes(seat);
    const gewonnen = p.teams.filter((t, seat) => t === sieger && !weg(seat)).length;
    // Wer gegangen ist, steht hinter allen anderen (wie bei Kegeln und
    // Würfelglanz) und nie auf Platz 1: An dem hängen Sieg, Aufgabe und Trophäen.
    const hinten = Math.max(2, p.sitze - p.ausgestiegen.length + 1);
    return p.teams.map((team, seat) => ({
      seat,
      points: stand[team],
      place: weg(seat) ? hinten : sieger === null || team === sieger ? 1 : Math.max(1, gewonnen) + 1,
      left: weg(seat),
    }));
  },

  markLeft: steigeAus,
  viewFor: sichtFuer,
  spectatorView: (p) => sichtFuer(p, null),

  /**
   * Der Bot tippt nur zwei Dinge, beide für einen Menschen, der weg ist: Die
   * Aufstellung schickt er los, einen Zug gibt er ab. Erklären kann er nicht.
   */
  botAction: (sicht) => ({ art: sicht.phase === 'aufstellung' ? 'los' : 'auslassen' }),

  ...snapshotCodec<TabroPartie>(1),
  completedSegments: (p) => p.verlauf,

  /** Vier Punkte je Zug, also acht je Runde, für alle gleich — wer dabei war, war dabei (wie die Partykiste). */
  xpBasis: (p) =>
    p.verlauf.length === 0 ? {} : Object.fromEntries(p.teams.map((_, s) => [s, 4 * p.verlauf.length])),
};

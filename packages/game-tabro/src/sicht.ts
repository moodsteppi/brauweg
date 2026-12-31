/**
 * Was ein Sitz sieht. Hier — und nur hier — entscheidet sich, wer die Karte
 * bekommt: der Erklärer und das Team, das zuhört. Das ratende Team und
 * Zuschauer bekommen `karte: null` und keinen anderen Weg zum Begriff; auch
 * die schon gespielten Karten des laufenden Zugs bleiben weg.
 */

import {
  darfSummen, darfWechseln, karte, leiter, menschenIm, punkte, siegerTeam,
  type TabroPartie, type TabroPhase, type ZugErgebnis,
} from './partie.js';
import { WEITER_FREI, type KartenArt, type TabroAktion, type Team } from './regeln.js';

export type Rolle = 'erklaerer' | 'waechter' | 'rater' | 'zuschauer';

export interface TabroSicht {
  /** Der eigene Sitz, null beim Zuschauer. */
  readonly ich: number | null;
  readonly sitze: number;
  readonly phase: TabroPhase;
  readonly runde: number;
  readonly runden: number;
  readonly zug: number;
  readonly teams: readonly Team[];
  readonly punkte: readonly [number, number];
  readonly amTeam: Team;
  readonly erklaerer: number | null;
  /** Meine Aufgabe im laufenden Zug. */
  readonly rolle: Rolle;
  readonly leiter: number;
  /** Nummer der offenen Karte; gehört in „Erraten", „Weiter" und den Summer. */
  readonly karteNr: number;
  readonly karte: { readonly begriff: string; readonly verboten: readonly string[] } | null;
  /** Wie oft „Weiter" noch umsonst ist. */
  readonly weiterFrei: number;
  /** Punkte des laufenden Zugs. */
  readonly zugPunkte: number;
  /** Was mit der vorigen Karte dieses Zugs geschah — ohne den Begriff. */
  readonly letzte: { readonly art: KartenArt; readonly wert: number } | null;
  /** Der zuletzt beendete Zug mit seinen Karten; während erklärt wird null. */
  readonly letzterZug: ZugErgebnis | null;
  /** Teams mit weniger als zwei anwesenden Menschen: Dort kann niemand raten. */
  readonly zuWenige: readonly [boolean, boolean];
  readonly botSitze: readonly number[];
  readonly ausgestiegen: readonly number[];
  readonly sieger: Team | null;
  readonly fertig: boolean;
}

function rolleVon(p: TabroPartie, sitz: number | null): Rolle {
  if (sitz === null) return 'zuschauer';
  if (sitz === p.erklaerer) return 'erklaerer';
  return p.teams[sitz] === p.amTeam ? 'rater' : 'waechter';
}

export function sichtFuer(p: TabroPartie, sitz: number | null): TabroSicht {
  const rolle = rolleVon(p, sitz);
  const laeuft = p.phase === 'erklaeren';
  const offen = laeuft && (rolle === 'erklaerer' || rolle === 'waechter') ? karte(p) : null;
  const vorige = p.zugKarten.at(-1);
  return {
    ich: sitz,
    sitze: p.sitze,
    phase: p.phase,
    runde: p.runde,
    runden: p.runden,
    zug: p.zug,
    teams: p.teams,
    punkte: punkte(p),
    amTeam: p.amTeam,
    erklaerer: p.erklaerer,
    rolle,
    leiter: leiter(p),
    karteNr: p.karteNr,
    karte: offen && { begriff: offen.begriff, verboten: offen.verboten },
    weiterFrei: Math.max(0, WEITER_FREI - p.weiterBenutzt),
    zugPunkte: p.zugKarten.reduce((n, k) => n + k.wert, 0),
    letzte: laeuft && vorige && vorige.art !== 'offen' ? { art: vorige.art, wert: vorige.wert } : null,
    letzterZug: laeuft ? null : (p.verlauf.at(-1) ?? null),
    zuWenige: [menschenIm(p, 0).length < 2, menschenIm(p, 1).length < 2],
    botSitze: p.botSitze,
    ausgestiegen: p.ausgestiegen,
    sieger: p.phase === 'ende' ? siegerTeam(p) : null,
    fertig: p.phase === 'ende',
  };
}

/** Ist im Team des Erklärers noch ein anderer Mensch, der diesen Zug nicht schon ausgelassen hat? */
const andererOffen = (p: TabroPartie): boolean =>
  menschenIm(p, p.amTeam).some((s) => s !== p.erklaerer && !p.ausgelassen.includes(s));

/**
 * Alles, was ein Sitz gerade tippen darf. Für Bots und Ausgestiegene während
 * des Erklärens immer leer: Die Plattform ließe sonst einen Bot für sie
 * „Erraten" tippen (runtime/party.ts, `scheduleInterlude`).
 */
export function erlaubteAktionen(p: TabroPartie, sitz: number): TabroAktion[] {
  switch (p.phase) {
    case 'aufstellung': {
      const wechsel = p.teams.flatMap((_, ziel) =>
        darfWechseln(p, sitz, ziel) ? [{ art: 'wechsel', sitz: ziel } as const] : []);
      return sitz === leiter(p) ? [{ art: 'los' }, { art: 'mischen' }, ...wechsel] : wechsel;
    }
    case 'bereit':
      if (sitz !== p.erklaerer) return [];
      // Abgeben nur, wenn im Team noch jemand übernehmen kann, sonst verlöre
      // das Team seinen Zug. `verarbeite` nimmt es trotzdem an: Der Bot
      // schickt es für vertretene Sitze, und ältere Apps zeigen den Knopf immer.
      return andererOffen(p) ? [{ art: 'los' }, { art: 'auslassen' }] : [{ art: 'los' }];
    case 'erklaeren':
      if (sitz === p.erklaerer) return [{ art: 'erraten', karte: p.karteNr }, { art: 'weiter', karte: p.karteNr }];
      return darfSummen(p, sitz) ? [{ art: 'verboten', karte: p.karteNr }] : [];
    case 'ende':
      return [];
  }
}

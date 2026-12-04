/**
 * Was ein Sitz von der Partie sieht.
 *
 * Beim Bauernskat ist fast alles öffentlich: Jede offene Karte sehen beide,
 * und jede gespielte Karte liegt im Stich. Verborgen sind nur die
 * verdeckten Karten, auch vor ihrem Besitzer. Während der Ansage sieht jede
 * Person nur ihre ersten vier offenen Karten (Quiz „Wer wählt Trumpf?“),
 * der Rest gilt als noch nicht ausgeteilt.
 *
 * Zuschauer sehen dasselbe wie die Spieler, nur ohne erlaubte Züge. Das ist
 * hier kein Leck: Eine Hand, die man verraten könnte, gibt es nicht.
 */

import { type Karte, type Spielart, SPIELARTEN, karteZu } from './karten.js';
import {
  ANSAGE_SICHT,
  type Partie,
  type Phase,
  type RundenErgebnis,
  amZug,
  erlaubteKarten,
  pauseSitze,
} from './partie.js';

export interface StapelSicht {
  /** Offene Karte oben; null, wenn gespielt oder noch nicht ausgeteilt. */
  readonly oben: Karte | null;
  /** Untere Karte, sobald sie umgedreht ist. */
  readonly unten: Karte | null;
  /** Liegt unten noch eine verdeckte Karte? */
  readonly verdeckt: boolean;
  /** Während der Ansage: Die obere Karte ist noch nicht ausgeteilt. */
  readonly ungeteilt: boolean;
}

export interface GelegtSicht {
  readonly sitz: number;
  readonly karte: Karte;
}

export interface BauernskatSicht {
  /** Eigener Sitz, null für Zuschauer. */
  readonly ich: number | null;
  readonly phase: Phase | null;
  readonly spielart: Spielart | null;
  readonly geber: number;
  readonly vorhand: number;
  readonly amZug: number | null;
  /** Je Sitz acht Stapel, Sitz 0 und Sitz 1. */
  readonly stapel: readonly (readonly StapelSicht[])[];
  readonly stich: readonly GelegtSicht[];
  readonly letzterStich: { readonly karten: readonly GelegtSicht[]; readonly gewinner: number } | null;
  /** Alle Karten-Ids, die in dieser Runde schon im Stich liegen, in Legereihenfolge. */
  readonly gespielt: readonly number[];
  readonly augen: readonly number[];
  readonly stiche: readonly number[];
  /** Erlaubte Karten-Ids für mich, leer wenn ich nicht dran bin. */
  readonly legal: readonly number[];
  /** Spielarten, die ich ansagen darf (nur Vorhand in der Ansage). */
  readonly ansagen: readonly Spielart[];
  /** 1-basiert. */
  readonly runde: number;
  readonly runden: number;
  readonly punkte: readonly number[];
  readonly verlauf: readonly RundenErgebnis[];
  /** Abrechnung der gerade beendeten Runde. */
  readonly ergebnis: RundenErgebnis | null;
  readonly pause: boolean;
  /** Wer in der Abrechnung noch „Weiter“ tippen muss. */
  readonly weiterOffen: readonly number[];
  readonly schneiderSchwarz: boolean;
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
  readonly zuschauer: boolean;
}

export function sichtFuer(p: Partie, ich: number | null): BauernskatSicht {
  const r = p.runde;
  const ansage = r?.phase === 'ansage';
  const stapel = r
    ? r.stapel.map((reihe, sitz) =>
        reihe.map((s, i): StapelSicht => {
          const ungeteilt = ansage && !(sitz === ich && i < ANSAGE_SICHT);
          return {
            oben: s.oben !== null && !ungeteilt ? karteZu(s.oben) : null,
            unten: s.unten !== null && s.untenOffen ? karteZu(s.unten) : null,
            verdeckt: s.unten !== null && !s.untenOffen,
            ungeteilt,
          };
        }),
      )
    : [[], []];
  const letzter = r && r.stiche.length > 0 ? r.stiche[r.stiche.length - 1]! : null;
  const zug = amZug(p);
  const spieler = ich !== null && !p.pause;
  return {
    ich,
    phase: r?.phase ?? null,
    spielart: r?.spielart ?? null,
    geber: r?.geber ?? 0,
    vorhand: r?.vorhand ?? 1,
    amZug: zug,
    stapel,
    stich: r ? r.stich.map((g) => ({ sitz: g.sitz, karte: karteZu(g.karte) })) : [],
    letzterStich: letzter
      ? { karten: letzter.karten.map((g) => ({ sitz: g.sitz, karte: karteZu(g.karte) })), gewinner: letzter.gewinner }
      : null,
    gespielt: r ? [...r.stiche.flatMap((st) => st.karten.map((g) => g.karte)), ...r.stich.map((g) => g.karte)] : [],
    augen: r ? [...r.augen] : [0, 0],
    stiche: r ? [0, 1].map((s) => r.stiche.filter((st) => st.gewinner === s).length) : [0, 0],
    legal: spieler && r && zug === ich ? erlaubteKarten(r, ich) : [],
    ansagen: spieler && ansage && r!.vorhand === ich ? [...SPIELARTEN] : [],
    runde: p.rundeNr + 1,
    runden: p.runden,
    punkte: [...p.punkte],
    verlauf: p.verlauf,
    ergebnis: p.pause && r?.ergebnis ? r.ergebnis : null,
    pause: p.pause,
    weiterOffen: p.pause ? pauseSitze(p).filter((s) => !p.weiter.includes(s)) : [],
    schneiderSchwarz: p.regeln.schneiderSchwarz,
    botSitze: p.botSitze,
    verlassen: p.verlassen,
    fertig: p.fertig,
    zuschauer: ich === null,
  };
}

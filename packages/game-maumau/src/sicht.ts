/**
 * Was ein Sitz von der Partie sieht.
 *
 * Verborgen sind die Hände der anderen (nur ihre Anzahl ist öffentlich) und
 * der Nachziehstapel. Erst in der Abrechnung liegen alle Reste offen, damit
 * jede Person die Strafpunkte nachzählen kann.
 */

import { type Farbe, type Karte, karteZu, sortiere } from './karten.js';
import { type LetzterZug, type Partie, type Regeln, type RundenErgebnis, amZug, legbareKarten, pauseSitze } from './partie.js';

/** Abrechnung einer Runde mit den Resten als Karten statt Ids. */
export interface ErgebnisSicht extends Omit<RundenErgebnis, 'reste'> {
  readonly reste: readonly (readonly Karte[])[];
}

export interface MauMauSicht {
  /** Eigener Sitz, null für Zuschauer. */
  readonly ich: number | null;
  readonly sitze: number;
  /** Die eigene Hand, sortiert; leer für Zuschauer. */
  readonly hand: readonly Karte[];
  /** Kartenzahl je Sitz. */
  readonly anzahl: readonly number[];
  /** Oberste Karte des Ablagestapels. */
  readonly oben: Karte | null;
  readonly wunsch: Farbe | null;
  /** Offene Strafe aus Siebenen. */
  readonly ziehen: number;
  /** Eine Acht liegt: Wer dran ist, setzt aus oder kontert. */
  readonly aussetzen: boolean;
  /** 1 im Uhrzeigersinn, -1 dagegen (nach einer Neun). */
  readonly richtung: 1 | -1;
  readonly stapel: number;
  readonly geber: number;
  readonly amZug: number | null;
  /** Karten-Ids, die ich gerade legen darf. */
  readonly legal: readonly number[];
  readonly kannZiehen: boolean;
  readonly kannPassen: boolean;
  readonly kannAussetzen: boolean;
  /** Mit dieser Karte wäre „Mau“ bzw. „Mau-Mau“ zu sagen (nur mit `mauPflicht`). */
  readonly mauFaellig: boolean;
  /** Meine eben gezogene Karte, die ich noch legen darf. */
  readonly gezogen: Karte | null;
  readonly letzterZug: LetzterZug | null;
  /** 1-basiert. */
  readonly runde: number;
  readonly runden: number;
  /** Strafpunkte der Partie je Sitz. */
  readonly punkte: readonly number[];
  readonly verlauf: readonly RundenErgebnis[];
  readonly ergebnis: ErgebnisSicht | null;
  readonly pause: boolean;
  readonly weiterOffen: readonly number[];
  /** Der ganze Regelsatz des Tisches — für das Regelwerk am Tisch. */
  readonly regeln: Regeln;
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
  readonly zuschauer: boolean;
}

export function sichtFuer(p: Partie, ich: number | null): MauMauSicht {
  const r = p.runde;
  const zug = amZug(p);
  const dran = ich !== null && !p.pause && r !== null && zug === ich;
  const o = r ? karteZu(r.ablage[r.ablage.length - 1]!) : null;
  return {
    ich,
    sitze: p.sitze,
    hand: ich !== null && r ? sortiere(r.haende[ich]!.map(karteZu)) : [],
    anzahl: r ? r.haende.map((h) => h.length) : Array.from({ length: p.sitze }, () => 0),
    oben: o,
    wunsch: r?.wunsch ?? null,
    ziehen: r?.ziehen ?? 0,
    aussetzen: r?.aussetzen ?? false,
    richtung: r?.richtung ?? 1,
    stapel: r?.stapel.length ?? 0,
    geber: r?.geber ?? 0,
    amZug: zug,
    legal: dran ? legbareKarten(r!, ich!, p.regeln) : [],
    kannZiehen: dran && r!.gezogen === null && !r!.aussetzen,
    kannPassen: dran && r!.gezogen !== null,
    kannAussetzen: dran && r!.aussetzen,
    mauFaellig: dran && p.regeln.mauPflicht && r!.haende[ich!]!.length <= 2,
    gezogen: dran && r!.gezogen !== null ? karteZu(r!.gezogen) : null,
    letzterZug: r?.letzterZug ?? null,
    runde: p.rundeNr + 1,
    runden: p.runden,
    punkte: [...p.punkte],
    verlauf: p.verlauf,
    ergebnis: p.pause && r?.ergebnis ? { ...r.ergebnis, reste: r.ergebnis.reste.map((h) => sortiere(h.map(karteZu))) } : null,
    pause: p.pause,
    weiterOffen: p.pause ? pauseSitze(p).filter((s) => !p.weiter.includes(s)) : [],
    regeln: p.regeln,
    botSitze: p.botSitze,
    verlassen: p.verlassen,
    fertig: p.fertig,
    zuschauer: ich === null,
  };
}

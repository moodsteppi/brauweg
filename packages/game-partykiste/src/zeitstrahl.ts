/**
 * Zeitstrahl — seit dem 06.12.2026 (Robins Entscheidung).
 *
 * Vier Ereignisse mit paarweise verschiedenen Jahren, gemischt angezeigt und
 * OHNE Jahr. Alle bringen sie gleichzeitig in die Reihenfolge vom fruehesten
 * zum spaetesten (`zeitfolge`, eine Permutation der vier Kennungen). Gezaehlt
 * wird, wie viele an der richtigen STELLE stehen — nicht, wie viele Paare
 * richtig herum liegen: Das versteht man am Tisch ohne Erklaerung („zwei von
 * vier richtig"), und die Auflösung zeigt es direkt neben der richtigen
 * Reihenfolge.
 *
 * Die Ereignisse zieht `wissensStapel` (inhalte/schwierigkeit.ts) nach der
 * Schwierigkeitskurve des Abends, wie beim Quiz. Die Jahre gehen erst im
 * Ergebnis ueber die Leitung (sicht.ts) — vorher saehe man sie in den
 * Entwicklerwerkzeugen.
 *
 * Gleichzeitig wie das Quiz: Der allgemeine Weg in `amZug`/`weiter` traegt
 * es (wer nicht in `fertig` steht, ist dran). `legalActions` ist leer, weil
 * 24 Reihenfolgen keine Liste sind, die ein Bildschirm braucht — der baut die
 * Folge aus dem Antippen.
 */

import type { PartykistePartie, RundenBasis } from './partie.js';
import { PUNKTE, SCHLUECKE, ZEITSTRAHL_ANZAHL, type PartykisteAktion } from './regeln.js';

export interface ZeitstrahlKarte {
  readonly id: string;
  readonly text: string;
  readonly jahr: number;
}

export interface ZeitstrahlRunde extends RundenBasis {
  readonly art: 'zeitstrahl';
  /** In der ANZEIGEreihenfolge, gemischt aus der Saat — nicht nach Jahr. */
  readonly ereignisse: readonly ZeitstrahlKarte[];
  /** Je Sitz die abgegebene Folge (Kennungen, frueh nach spaet), null = keine. */
  readonly folgen: readonly (readonly string[] | null)[];
}

export interface ZeitstrahlSicht {
  readonly art: 'zeitstrahl';
  /** Die Ereignisse in Anzeigereihenfolge — ohne Jahr. */
  readonly ereignisse: readonly { readonly id: string; readonly text: string }[];
  /** Die eigene Folge, null solange keine (und immer beim Zuschauer). */
  readonly meineFolge: readonly string[] | null;
  /** Wer schon abgegeben hat — nicht, was. */
  readonly abgegeben: readonly number[];
  /** Erst im Ergebnis: die richtige Reihenfolge mit Jahren. */
  readonly richtig: readonly ZeitstrahlKarte[] | null;
  /** Erst im Ergebnis: alle Folgen und je Sitz die Zahl richtiger Stellen (-1 = nichts abgegeben). */
  readonly folgen: readonly (readonly string[] | null)[] | null;
  readonly treffer: readonly number[] | null;
}

/** Die richtige Reihenfolge: nach Jahr, bei (verbotenem, aber denkbarem) Gleichstand nach Kennung. */
export function richtigeFolge(ereignisse: readonly ZeitstrahlKarte[]): ZeitstrahlKarte[] {
  return [...ereignisse].sort((a, b) => a.jahr - b.jahr || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Wie viele Stellen der Folge stimmen — oder -1 ohne Folge. */
export function zeitstrahlTreffer(ereignisse: readonly ZeitstrahlKarte[], folge: readonly string[] | null | undefined): number {
  if (!folge) return -1;
  const richtig = richtigeFolge(ereignisse);
  return richtig.filter((e, i) => folge[i] === e.id).length;
}

export function zeitstrahlZug(
  partie: PartykistePartie,
  runde: ZeitstrahlRunde,
  sitz: number,
  aktion: PartykisteAktion,
): PartykistePartie | string {
  if (aktion.art !== 'zeitfolge') return 'jetzt wird sortiert';
  if (runde.fertig.includes(sitz)) return partie;
  const folge = aktion.folge;
  const ids = runde.ereignisse.map((e) => e.id);
  if (
    !Array.isArray(folge) ||
    folge.length !== ZEITSTRAHL_ANZAHL ||
    folge.length !== ids.length ||
    new Set(folge).size !== folge.length ||
    !folge.every((id) => typeof id === 'string' && ids.includes(id))
  ) {
    return 'die Folge nennt jedes Ereignis genau einmal';
  }
  const folgen = [...runde.folgen];
  folgen[sitz] = [...folge];
  return { ...partie, runde: { ...runde, folgen, fertig: [...runde.fertig, sitz] } };
}

/** Alle vier +3, zwei oder drei +1; keins 2 Schluecke, eins 1 Schluck. Ohne Abgabe zaehlt keins. */
export function werteZeitstrahl(
  runde: ZeitstrahlRunde,
  dabei: readonly number[],
  schluck: (wert: number) => number,
  punkte: number[],
  schlucke: number[],
): void {
  for (const s of dabei) {
    const treffer = Math.max(0, zeitstrahlTreffer(runde.ereignisse, runde.folgen[s]));
    if (treffer >= runde.ereignisse.length) punkte[s] = PUNKTE.zeitstrahlAlle;
    else if (treffer >= 2) punkte[s] = PUNKTE.zeitstrahlTeil;
    else if (treffer === 1) schlucke[s] = schluck(SCHLUECKE.zeitstrahlEins);
    else schlucke[s] = schluck(SCHLUECKE.zeitstrahlNull);
  }
}

export function zeitstrahlSicht(runde: ZeitstrahlRunde, sitz: number, auf: boolean): ZeitstrahlSicht {
  const zuschauer = sitz < 0;
  return {
    art: 'zeitstrahl',
    /* Ohne `jahr` — es ist die Loesung. */
    ereignisse: runde.ereignisse.map((e) => ({ id: e.id, text: e.text })),
    meineFolge: zuschauer ? null : (runde.folgen[sitz] ?? null),
    abgegeben: runde.fertig,
    richtig: auf ? richtigeFolge(runde.ereignisse) : null,
    folgen: auf ? runde.folgen : null,
    treffer: auf ? runde.folgen.map((f) => zeitstrahlTreffer(runde.ereignisse, f)) : null,
  };
}

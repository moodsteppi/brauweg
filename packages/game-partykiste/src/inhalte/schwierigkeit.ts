/**
 * Die Wissensspiele nach Schwierigkeit — seit dem 06.12.2026 (Robins
 * Entscheidung).
 *
 * Bis dahin zogen Quiz und Schaetzen wie jedes andere Minispiel nach
 * SCHAERFE: „genau pikant" hiess nur pikante Quizfragen, in der Eskalation
 * kam im letzten Drittel nur Derbes. Eine Wissensfrage wird durch Schaerfe
 * aber nicht besser — und weil es davon nur wenige gibt, kamen an einem
 * derben Abend jedes Mal dieselben. Jetzt gilt fuer Quiz, Schaetzen und den
 * Zeitstrahl:
 *
 *   - Die Haerte ist nur noch eine OBERGRENZE (Lesart „bis"), egal was
 *     `inhaltsMischung` sagt, auch in der Eskalation (dort die Stufe der
 *     Runde). Ein harmloser Tisch bekommt nach wie vor nie etwas Derbes.
 *   - Ausgewaehlt wird nach der SCHWIERIGKEIT (`stufe` am Eintrag, fehlt =
 *     mittel), und die folgt einer Kurve ueber den Abend wie
 *     `eskalationsStufe`: erstes Drittel leicht, zweites mittel, letztes
 *     schwer. Ist eine Stufe erschoepft, kommt die benachbarte (2 vor 3 fuer
 *     „leicht", 1 vor 3 fuer „mittel", 2 vor 1 fuer „schwer").
 *
 * „Wer bin ich" geht denselben Weg ohne Schwierigkeit: Die Haerte ist
 * Obergrenze, und davor steht die Themenwahl (`themenAuswahl`).
 *
 * WIE ES GEBAUT IST — dasselbe Muster wie die Eskalation (`stufenStapel`,
 * modi.ts): EIN gemischter Stapel je Partie (`rundenSaat(saat, 0, zweck)`),
 * und eine BELEGUNG ueber alle Plaetze des Abends. Platz j ist der Inhalt
 * fuer die j-te Ziehung dieser Art; die Plaetze zaehlt die geplante
 * Minispielfolge (`artDerRunde`). Jeder Platz nimmt den ersten UNBENUTZTEN
 * Eintrag unter seiner Grenze und mit seiner Wunschstufe. So kommt kein
 * Eintrag zweimal in eine Partie, solange der Vorrat reicht — je Runde neu
 * zu filtern haette fuer jede Stufe einen eigenen Stapel und damit
 * Wiederholungen ergeben (#205). Rein und deterministisch: nur Saat,
 * Regelsatz, Sitzzahl und Rundenzahl gehen ein.
 */

import { eskalationsStufe, regelnDerRunde } from '../modi.js';
import { RUNDEN_MAX, type MinispielId, type PartykisteRegeln, type WerBinIchThemen } from '../regeln.js';
import { baueZufall, gemischt, rundenSaat } from '../zufall.js';
import { MINDESTMENGE, haerteVon, waehlbareInhalte, type InhaltsRueckfall } from './filter.js';
import type { Haerte, Identitaet, Inhalt, Schwierigkeit } from './typen.js';

/** Die Schwierigkeit eines Eintrags — ohne Angabe mittel (typen.ts, `Schwierigkeit`). */
export function schwierigkeitVon(inhalt: { readonly stufe?: unknown }): Schwierigkeit {
  const s = inhalt.stufe;
  return s === 1 || s === 2 || s === 3 ? s : 2;
}

/** Welche Stufe ersatzweise kommt, wenn die gewollte erschoepft ist — erst die Nachbarin. */
const NACHBARN: Readonly<Record<Schwierigkeit, readonly Schwierigkeit[]>> = {
  1: [1, 2, 3],
  2: [2, 1, 3],
  3: [3, 2, 1],
};

/** Ein Platz der Belegung: die Haertegrenze seiner Runde und die gewuenschte Schwierigkeit. */
export interface WissensPlatz {
  readonly grenze: Haerte;
  /** null = egal (Wer bin ich). */
  readonly stufe: Schwierigkeit | null;
  /** Die Runde, zu der der Platz gehoert — Plaetze derselben Runde muessen zueinander passen. */
  readonly nr: number;
}

/**
 * Verteilt einen gemischten Stapel auf Plaetze. Fuer jeden Platz der erste
 * unbenutzte Eintrag unter der Grenze, in der Reihenfolge der Wunschstufe
 * und ihrer Nachbarn; `vertraeglich` prueft gegen die schon belegten Plaetze
 * DERSELBEN Runde (Zeitstrahl: kein Jahr zweimal). Ist der Stapel
 * aufgebraucht, faengt die Belegung von vorn an (ohne die Eintraege der
 * laufenden Runde) — wie `an()` in partie.ts. Gibt es gar nichts unter der
 * Grenze, kommt der mildeste Eintrag: Dann spielt die Runde ohnehin ein
 * anderes Minispiel (`spielbaresMinispiel`), der Platz wird nie gezogen.
 */
export function belegeNachSchwierigkeit<T extends Inhalt & { readonly stufe?: unknown }>(
  stapel: readonly T[],
  plaetze: readonly WissensPlatz[],
  vertraeglich?: (a: T, b: T) => boolean,
): T[] {
  if (stapel.length === 0) return [];
  let frei: T[] = [...stapel];
  const belegt: T[] = [];
  let runde = Number.NaN;
  let inRunde: T[] = [];
  for (const platz of plaetze) {
    if (platz.nr !== runde) {
      runde = platz.nr;
      inRunde = [];
    }
    const neuInRunde = (e: T): boolean => !inRunde.some((x) => x.id === e.id);
    const passt = (e: T): boolean =>
      haerteVon(e) <= platz.grenze && neuInRunde(e) && (!vertraeglich || inRunde.every((x) => vertraeglich(x, e)));
    let stelle = suche(frei, platz.stufe, passt);
    if (stelle < 0) {
      frei = stapel.filter(neuInRunde);
      stelle = suche(frei, platz.stufe, passt);
    }
    /* Nichts Vertraegliches mehr: lieber ein gleiches Jahr als eine leere Stelle. */
    if (stelle < 0) stelle = frei.findIndex((e) => haerteVon(e) <= platz.grenze && neuInRunde(e));
    if (stelle < 0) stelle = mildeste(frei);
    if (stelle < 0) {
      frei = [...stapel];
      stelle = mildeste(frei);
    }
    const eintrag = frei.splice(stelle, 1)[0]!;
    belegt.push(eintrag);
    inRunde.push(eintrag);
  }
  return belegt;
}

function suche<T extends { readonly stufe?: unknown }>(
  frei: readonly T[],
  stufe: Schwierigkeit | null,
  passt: (e: T) => boolean,
): number {
  if (stufe === null) return frei.findIndex(passt);
  for (const s of NACHBARN[stufe]) {
    const stelle = frei.findIndex((e) => passt(e) && schwierigkeitVon(e) === s);
    if (stelle >= 0) return stelle;
  }
  return -1;
}

function mildeste<T extends Inhalt>(frei: readonly T[]): number {
  if (frei.length === 0) return -1;
  let beste = 0;
  frei.forEach((e, i) => {
    if (haerteVon(e) < haerteVon(frei[beste]!)) beste = i;
  });
  return beste;
}

/**
 * Die Themenwahl fuer „Wer bin ich" — VOR dem Haertefilter, mit demselben
 * weichen Nachgeben wie beim Paket (filter.ts):
 *
 *   1. nur Namen der gewaehlten Themen,
 *   2. reicht das nicht fuer `mindestens` Namen unter der Grenze: dazu die
 *      Namen ohne Thema (der Altbestand, bis der Inhaltseinbau ihn einordnet),
 *   3. reicht auch das nicht: alle Namen.
 *
 * Ein Name ohne Thema gehoert zu keinem gewaehlten Thema; nur bei `null`
 * (alle Themen) zaehlt er sofort mit. Die Reihenfolge bleibt die des
 * Katalogs (Regel 1 in filter.ts).
 */
export function themenAuswahl<T extends Identitaet>(
  katalog: readonly T[],
  themen: WerBinIchThemen,
  grenze: Haerte,
  mindestens: number,
): readonly T[] {
  if (!themen || themen.length === 0) return katalog;
  const gewaehlt = new Set<string>(themen);
  const genug = (liste: readonly T[]): boolean => liste.filter((e) => haerteVon(e) <= grenze).length >= mindestens;
  const nurThemen = katalog.filter((e) => e.thema !== undefined && gewaehlt.has(e.thema));
  if (genug(nurThemen)) return nurThemen;
  const mitOhne = katalog.filter((e) => e.thema === undefined || gewaehlt.has(e.thema));
  if (genug(mitOhne)) return mitOhne;
  return katalog;
}

/** Was ein Wissensstapel liefert. */
export interface WissensStapel<T> {
  /** Die Belegung: Stelle j ist der Inhalt fuer Platz j. */
  readonly stapel: readonly T[];
  /** Zu jedem Platz die Runde, aus der er gezogen wird. */
  readonly runden: readonly number[];
  /** Der gemischte Vorrat, aus dem belegt wurde — fuer Ersatz und „Kenn ich nicht". */
  readonly vorrat: readonly T[];
  readonly rueckfall: InhaltsRueckfall | null;
}

export interface WissensAuftrag<T> {
  readonly katalog: readonly T[];
  /** Der Regelsatz der PARTIE — die Grenze je Runde rechnet `regelnDerRunde` selbst. */
  readonly regeln: PartykisteRegeln;
  readonly saat: string;
  readonly sitze: number;
  /** Saatzweck des Stapels, wie bisher der Name des Minispiels. */
  readonly zweck: string;
  readonly art: MinispielId;
  /** Rundenzahl des Abends; ohne sie gilt RUNDEN_MAX (die Kurve braucht eine Laenge). */
  readonly runden: number | undefined;
  readonly jeRunde: number;
  readonly artDerRunde: (nr: number) => MinispielId;
  /** false bei „Wer bin ich": nur die Haertegrenze, keine Schwierigkeitskurve. */
  readonly mitSchwierigkeit: boolean;
  readonly mindestens?: number;
  readonly vertraeglich?: (a: T, b: T) => boolean;
}

/** Der Stapel eines Wissensspiels fuer die ganze Partie — siehe Dateikopf. */
export function wissensStapel<T extends Inhalt & { readonly stufe?: unknown }>(a: WissensAuftrag<T>): WissensStapel<T> {
  const laenge = a.runden !== undefined && Number.isFinite(a.runden) && a.runden > 0 ? a.runden : RUNDEN_MAX;
  const plaetze: WissensPlatz[] = [];
  for (let nr = 0; nr < laenge; nr++) {
    if (a.artDerRunde(nr) !== a.art) continue;
    const grenze = grenzeDerRunde(a.regeln, nr, a.runden);
    const stufe = a.mitSchwierigkeit ? eskalationsStufe(nr, laenge) : null;
    for (let k = 0; k < a.jeRunde; k++) plaetze.push({ grenze, stufe, nr });
  }
  const decke = plaetze.reduce<Haerte>((h, p) => (p.grenze > h ? p.grenze : h), grenzeDerRunde(a.regeln, 0, a.runden));
  const mindestens = a.mindestens ?? MINDESTMENGE;
  /* Ausdruecklich OHNE inhaltsMischung: die Lesart „bis" (Dateikopf). */
  const auswahl = waehlbareInhalte(a.katalog, { inhaltsHaerte: decke, paket: a.regeln.paket ?? null }, a.sitze, mindestens);
  const vorrat = gemischt(auswahl.inhalte, baueZufall(rundenSaat(a.saat, 0, a.zweck)));
  /*
   * Wie in `stufenStapel`: die Auswahl jeder milderen Grenze hinten dran. Die
   * Auswahl auf der Decke kann in der Paketstufe stehen bleiben und keinen
   * einzigen harmlosen Eintrag enthalten — dann faenden die Plaetze des
   * harmlosen Drittels der Eskalation nichts.
   */
  const drin = new Set(vorrat.map((e) => e.id));
  for (let h = decke - 1; h >= 1; h--) {
    const milder = waehlbareInhalte(a.katalog, { inhaltsHaerte: h as Haerte, paket: a.regeln.paket ?? null }, a.sitze, mindestens);
    for (const e of gemischt(milder.inhalte, baueZufall(rundenSaat(a.saat, h, `${a.zweck}-milder`)))) {
      if (drin.has(e.id)) continue;
      drin.add(e.id);
      vorrat.push(e);
    }
  }
  return {
    stapel: belegeNachSchwierigkeit(vorrat, plaetze, a.vertraeglich),
    runden: plaetze.map((p) => p.nr),
    vorrat,
    rueckfall: auswahl.rueckfall,
  };
}

/** Die Haertegrenze der Runde `nr`: die Stufe des Regelsatzes, in der Eskalation die der Runde. */
export function grenzeDerRunde(regeln: PartykisteRegeln, nr: number, runden: number | undefined): Haerte {
  const h = regelnDerRunde(regeln, nr, runden).inhaltsHaerte;
  return h === 1 || h === 2 || h === 3 ? h : 1;
}

/**
 * Der Inhalt fuer die `k`-te Stelle der Runde `nr`. Gehoert die Runde nicht
 * zu den geplanten Plaetzen (ein Ersatzspiel, `spielbaresMinispiel`), zieht
 * sie aus dem Vorrat unter ihrer Grenze an der Stelle `ersatzStelle` — dann
 * ohne Kurve, der Fall kommt mit den heutigen Katalogen nicht vor.
 */
export function wissensZug<T extends Inhalt>(
  w: WissensStapel<T>,
  nr: number,
  k: number,
  grenze: Haerte,
  ersatzStelle: number,
): T {
  const ab = w.runden.indexOf(nr);
  if (ab >= 0 && ab + k < w.stapel.length && w.runden[ab + k] === nr) return w.stapel[ab + k]!;
  const erlaubt = w.vorrat.filter((e) => haerteVon(e) <= grenze);
  const liste = erlaubt.length > 0 ? erlaubt : w.vorrat;
  return liste[ersatzStelle % liste.length]!;
}

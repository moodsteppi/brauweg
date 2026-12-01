/**
 * Stichproben-Suche (PIMC, „Perfect Information Monte Carlo").
 *
 * Der Bot kennt nur seine Hand. Er zieht deshalb viele Tische, die zu allem
 * passen, was er gesehen hat, rechnet jeden mit offenen Karten durch und
 * waehlt den Zug mit dem besten Durchschnitt. Das ist das Verfahren, mit dem
 * die starken Skat- und Doppelkopf-Programme seit Jahren spielen, und es ist
 * schlicht genug fuer jedes Spiel mit verdeckten Karten.
 *
 * Diese Datei kennt kein Spiel. Das Spiel liefert eine Funktion, die EINEN
 * Tisch zieht und alle Kandidaten darauf bewertet; hier laeuft die Schleife
 * darum: Zeitbudget, Statistik, fruehes Aufhoeren, wenn ein Zug klar vorne
 * liegt (dann muss der Server nicht 300 ms rechnen, um eine ohnehin klare
 * Karte zu legen).
 *
 * **Die Uhr.** Grundsatz 1 der Schnittstelle sagt: keine Uhr im Modul. Der
 * Bot braucht trotzdem eine, sonst rechnet er auf einem langsamen Server zu
 * lange und auf einem schnellen zu wenig. Die Ausnahme ist eng gefasst: Die
 * Uhr entscheidet nur, WIE VIELE Stichproben gezogen werden, nie die Regel.
 * In Tests (node:test, vitest) gilt statt der Uhr eine feste, kleine Zahl von
 * Stichproben — dann ist der Bot deterministisch und schnell, und ein Test,
 * der eine Partie zweimal spielt, sieht zweimal dieselbe.
 */

import type { BotLevel } from '../index.js';
import { type Zufallsquelle } from './zufall.js';

export interface SuchBudget {
  /** Hoechstens so lange rechnen (Millisekunden). */
  readonly zeitMs: number;
  /** Hoechstens so viele Stichproben. */
  readonly maxWelten: number;
  /** Mindestens so viele, bevor frueh aufgehoert werden darf. */
  readonly minWelten: number;
}

/** Am Tisch: etwa 300 ms je Zug (Vorgabe aus dem Auftrag vom 29.11.2026). */
export const TISCH_BUDGET: SuchBudget = { zeitMs: 300, maxWelten: 200, minWelten: 24 };

/** In Tests: keine Uhr, wenige feste Stichproben. */
export const TEST_BUDGET: SuchBudget = { zeitMs: Number.POSITIVE_INFINITY, maxWelten: 6, minWelten: 6 };

let gesetztesBudget: SuchBudget | null = null;

function umgebung(name: string): string | undefined {
  const p = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return p?.env?.[name];
}

/**
 * Das Budget, mit dem der Bot gerade rechnet.
 *
 * Reihenfolge: ausdruecklich gesetzt (`setzeSuchBudget`, etwa die Arena) vor
 * Umgebungsvariable `BRAUWEG_BOT_ZEIT_MS` vor Testlauf-Erkennung vor dem
 * Tischbudget.
 */
export function aktuellesSuchBudget(): SuchBudget {
  if (gesetztesBudget) return gesetztesBudget;
  const ms = Number(umgebung('BRAUWEG_BOT_ZEIT_MS'));
  if (Number.isFinite(ms) && ms > 0) return { ...TISCH_BUDGET, zeitMs: ms };
  if (umgebung('NODE_TEST_CONTEXT') !== undefined || umgebung('VITEST') !== undefined) {
    return TEST_BUDGET;
  }
  return TISCH_BUDGET;
}

/**
 * Budget je Bot-Stufe (seit dem 30.11.2026, fuer Skat, Zauberer und Cambio,
 * die vorher keine Stufen kannten): Genie rechnet mit dem vollen Budget,
 * Experte mit etwa der Haelfte, Standard kurz (ein Fuenftel der Zeit, wenige
 * Stichproben). So ist jede Stufe ab Standard staerker als die alte
 * Faustregel. Gemessen am 30.11.2026: Bei Zauberer und Cambio staffeln sich
 * die Stufen spuerbar, bei Skat kaum — dort reichen schon wenige Stichproben
 * fuer fast dieselbe Staerke.
 */
export function stufenBudget(level?: BotLevel): SuchBudget {
  const b = aktuellesSuchBudget();
  if (level === 'standard') {
    return {
      zeitMs: b.zeitMs * 0.2,
      maxWelten: Math.max(4, Math.round(b.maxWelten * 0.08)),
      minWelten: Math.min(b.minWelten, 4),
    };
  }
  if (level === 'experte') {
    return {
      zeitMs: b.zeitMs * 0.5,
      maxWelten: Math.max(6, Math.round(b.maxWelten * 0.3)),
      minWelten: Math.min(b.minWelten, 12),
    };
  }
  return b;
}

/** Fuer Arena und Tests. `null` stellt die Vorgabe wieder her. */
export function setzeSuchBudget(b: SuchBudget | null): void {
  gesetztesBudget = b;
}

/** Millisekunden-Uhr; ohne `performance` die Systemzeit. */
export function jetztMs(): number {
  const perf = (globalThis as { performance?: { now(): number } }).performance;
  return perf ? perf.now() : Date.now();
}

export interface PimcErgebnis {
  /** Mittlerer Nutzen je Kandidat (gewichtet, falls die Stichproben Gewichte tragen). */
  readonly mittel: readonly number[];
  /** Gezogene und bewertete Stichproben. */
  readonly welten: number;
  readonly besterIndex: number;
  /** Warum aufgehoert wurde. */
  readonly grund: 'zeit' | 'welten' | 'klar' | 'keine';
}

/**
 * Eine bewertete Stichprobe mit Gewicht: wie plausibel dieser gezogene Tisch
 * ist, gemessen an dem, was die Mitspieler gespielt haben (Inferenz). Gewicht
 * 1 fuer alle ist die gleichverteilte Suche.
 */
export interface GewichteteStichprobe {
  readonly werte: ArrayLike<number>;
  readonly gewicht: number;
}

/**
 * Die Schleife.
 *
 * @param kandidaten Anzahl der Kandidaten.
 * @param stichprobe Zieht einen Tisch und bewertet alle Kandidaten darauf
 *                   (Nutzen aus Sicht des Bots, groesser ist besser), wahlweise
 *                   mit Gewicht. Null, wenn sich kein passender Tisch ziehen
 *                   liess.
 * @param vorzug     Index, der bei Gleichstand gewinnt — in der Regel die
 *                   Wahl der Faustregel-Stufe. Ohne ihn entschiede bei echtem
 *                   Gleichstand die Reihenfolge, und die ist Zufall.
 */
export function pimcSuche(
  kandidaten: number,
  stichprobe: (rng: Zufallsquelle) => ArrayLike<number> | GewichteteStichprobe | null,
  rng: Zufallsquelle,
  budget: SuchBudget = aktuellesSuchBudget(),
  vorzug = -1,
): PimcErgebnis {
  const summe = new Float64Array(kandidaten);
  const proWelt: Float64Array[] = [];
  const gewichte: number[] = [];
  let gewichtSumme = 0;
  const start = jetztMs();
  let fehlschlaege = 0;
  let grund: PimcErgebnis['grund'] = 'welten';

  while (proWelt.length < budget.maxWelten) {
    if (proWelt.length > 0 && jetztMs() - start >= budget.zeitMs) {
      grund = 'zeit';
      break;
    }
    const roh = stichprobe(rng);
    if (!roh) {
      if (++fehlschlaege > 20) break;
      continue;
    }
    const werte = 'werte' in roh ? roh.werte : roh;
    const g = 'werte' in roh ? Math.max(0, roh.gewicht) : 1;
    const kopie = new Float64Array(kandidaten);
    for (let i = 0; i < kandidaten; i++) {
      kopie[i] = werte[i]!;
      summe[i] += g * werte[i]!;
    }
    proWelt.push(kopie);
    gewichte.push(g);
    gewichtSumme += g;
    if (proWelt.length >= budget.minWelten && klarVorne(proWelt, gewichte, summe)) {
      grund = 'klar';
      break;
    }
  }

  const welten = proWelt.length;
  if (welten === 0 || gewichtSumme <= 0) {
    return { mittel: Array(kandidaten).fill(0), welten, besterIndex: Math.max(0, vorzug), grund: 'keine' };
  }
  const mittel = Array.from(summe, (s) => s / gewichtSumme);
  let besterIndex = vorzug >= 0 ? vorzug : 0;
  for (let i = 0; i < kandidaten; i++) {
    // Gleichstand bis auf Rundungsrauschen: der Vorzug bleibt.
    if (mittel[i]! > mittel[besterIndex]! + 1e-9) besterIndex = i;
  }
  return { mittel, welten, besterIndex, grund };
}

/**
 * Liegt der Beste klar vor dem Zweiten? Gepaarter Vergleich ueber dieselben
 * Stichproben: Auf jedem Tisch werden beide Zuege gerechnet, die Differenz
 * schwankt deshalb viel weniger als die Werte selbst. Mit Gewichten zaehlt
 * die effektive Stichprobenzahl (Summe der Gewichte im Quadrat durch die
 * Summe der Quadrate).
 */
function klarVorne(
  proWelt: readonly Float64Array[],
  gewichte: readonly number[],
  summe: Float64Array,
): boolean {
  const k = summe.length;
  if (k < 2) return true;
  let b = 0;
  for (let i = 1; i < k; i++) if (summe[i]! > summe[b]!) b = i;
  let w1 = 0;
  let w2 = 0;
  for (const g of gewichte) {
    w1 += g;
    w2 += g * g;
  }
  if (w1 <= 0) return false;
  const nEff = (w1 * w1) / w2;
  for (let j = 0; j < k; j++) {
    if (j === b) continue;
    let s = 0;
    let q = 0;
    proWelt.forEach((w, i) => {
      const d = w[b]! - w[j]!;
      s += gewichte[i]! * d;
      q += gewichte[i]! * d * d;
    });
    const m = s / w1;
    const varianz = Math.max(0, q / w1 - m * m);
    const fehler = Math.sqrt(varianz / nEff);
    // Gleiche Zuege (Differenz ueberall null) gelten als entschieden.
    if (varianz === 0 && m === 0) continue;
    if (m - 3 * fehler <= 0) return false;
  }
  return true;
}

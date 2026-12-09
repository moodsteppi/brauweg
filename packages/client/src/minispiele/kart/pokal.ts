/**
 * Pokale allein gegen Bots, mit Sternen und Freischaltungen (Robin, 09.12.2026: „Freischaltungen mit Sternen je
 * Cup“). Online gibt es die Pokale schon (`cup-bro`, `cup-stern` als Spielart); allein lief bisher nur ein
 * einzelnes Rennen auf dem Burghof.
 *
 * - Ein Pokal sind dieselben Strecken wie online, mit denselben Punkten je Platz.
 * - Wer am Ende Erster ist, bekommt drei Sterne, Zweiter zwei, Dritter einen. Gespeichert wird je Pokal das Beste,
 *   im Gerät (wie der Geist im Zeitfahren), dazu ob Gold auf „Schwer“ gelang — das ist die Krone.
 * - Der nächste Pokal ist allein erst frei, wenn der vorige mindestens einen Stern hat. Einzelrennen, Zeitfahren
 *   und alles online bleiben immer offen: Gesperrt wird nur der Weg durch die Pokale, nicht der Inhalt.
 *
 * Strecken und Punkte stehen im Modul (`game-kart`, `CUPS` und `CUP_PUNKTE`). Allein gibt es keinen Server, der sie
 * schicken könnte, also steht hier eine Abschrift — `pokal.test.ts` hält sie gegen das Modul.
 */

import type { BotWahl } from './rennen';

export interface Pokal {
  /** Kennung wie im Modul (`bro` → Spielart `cup-bro`). */
  readonly name: string;
  readonly titel: string;
  readonly strecken: readonly string[];
}

export const POKALE: readonly Pokal[] = [
  { name: 'bro', titel: 'Bro-Cup', strecken: ['burghof', 'wolkeninsel', 'piratenbucht', 'bergwerk'] },
  // Dieselbe Reihenfolge wie CUPS.stern im Modul. Robin, 09.12.2026: vier Rennen, Eisberg kommt an Stelle 3 vor Göttingen.
  { name: 'stern', titel: 'Stern-Cup', strecken: ['sofie', 'weihnachtsmarkt', 'goettingen'] },
];

/** Punkte je Platz, wie online. */
export const POKAL_PUNKTE = [15, 12, 10, 9, 8, 7, 6, 5] as const;

export interface PokalStand {
  /** Beste Sterne bisher (0–3). */
  sterne: number;
  /** Gold auf „Schwer“ geschafft. */
  krone: boolean;
}

const SCHLUESSEL = 'brauweg.kart.pokale';

type Speicher = Record<string, PokalStand>;

/**
 * Was dieser Besuch erreicht hat. Lässt sich nichts speichern (privater Modus, voller Speicher), meldete die
 * Endwertung „… freigeschaltet!“, und zurück im Menü war der Pokal doch gesperrt (codex-Prüfung 09.12.2026).
 */
const besuch: Speicher = {};

function lesen(): Speicher {
  try {
    const roh = globalThis.localStorage?.getItem(SCHLUESSEL);
    const w = roh ? (JSON.parse(roh) as unknown) : null;
    return { ...(w && typeof w === 'object' ? (w as Speicher) : {}), ...besuch };
  } catch {
    return { ...besuch };
  }
}

export function pokalStand(name: string): PokalStand {
  const s = lesen()[name];
  return { sterne: Math.max(0, Math.min(3, Math.floor(Number(s?.sterne) || 0))), krone: s?.krone === true };
}

/** Sterne für einen Endplatz: 1. → 3, 2. → 2, 3. → 1, sonst keiner. */
export function sterneFuer(platz: number): number {
  return platz >= 1 && platz <= 3 ? 4 - platz : 0;
}

/** Frei, wenn es der erste Pokal ist oder der davor schon einen Stern hat. */
export function pokalFrei(name: string): boolean {
  const i = POKALE.findIndex((p) => p.name === name);
  if (i <= 0) return i === 0;
  return pokalStand(POKALE[i - 1]!.name).sterne > 0;
}

export function sterneGesamt(): number {
  return POKALE.reduce((n, p) => n + pokalStand(p.name).sterne, 0);
}

/**
 * Trägt ein Endergebnis ein und sagt, was neu ist: mehr Sterne als bisher, die Krone, und welcher Pokal dadurch
 * frei wurde. Ein schlechteres Ergebnis ändert nichts.
 */
export function pokalEintragen(name: string, platz: number, stufe: BotWahl): { sterne: number; mehr: boolean; krone: boolean; frei: Pokal | null } {
  const vorher = pokalStand(name);
  const i = POKALE.findIndex((p) => p.name === name);
  const naechster = POKALE[i + 1] ?? null;
  const warFrei = naechster ? pokalFrei(naechster.name) : true;
  const sterne = sterneFuer(platz);
  const krone = platz === 1 && stufe === 'schwer';
  const neu: PokalStand = { sterne: Math.max(vorher.sterne, sterne), krone: vorher.krone || krone };
  try {
    globalThis.localStorage?.setItem(SCHLUESSEL, JSON.stringify({ ...lesen(), [name]: neu }));
  } catch {
    // Privater Modus: Das Ergebnis gilt dann nur für diesen Besuch.
    besuch[name] = neu;
  }
  return { sterne, mehr: sterne > vorher.sterne, krone: krone && !vorher.krone, frei: naechster && !warFrei && neu.sterne > 0 ? naechster : null };
}

/** Endstand: nach Punkten, bei Gleichstand entscheidet das letzte Rennen. */
export function pokalFolge(punkte: readonly number[], letztesRennen: readonly number[]): number[] {
  return punkte.map((_, i) => i).sort((a, b) => punkte[b]! - punkte[a]! || (letztesRennen[a] ?? 99) - (letztesRennen[b] ?? 99));
}

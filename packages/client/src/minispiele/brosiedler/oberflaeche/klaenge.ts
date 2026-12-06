/**
 * Klänge von Brosiedler (05.12.2026: Brosiedler kommt mit dem Update am
 * 07.12., „kein Klang“ war einer der offenen Punkte).
 *
 * NUR VORHANDENE TÖNE aus `klang.ts`, wie bei der Tafelrunde
 * (minispiele/tafelrunde/neu/klaenge.ts): Neue Dateien wandelt nur das
 * Klangwerkzeug auf dem Mac (CLAUDE.md, Regel 4). Eigene Töne (Hammer, Säge,
 * Möwen, Glocke) wären eine Bestellung nach `docs/KLANG.md`.
 *
 * Zwei Quellen:
 * - **Befehle** klingen nach dem Ergebnis des Kerns, nicht am Knopf: Ein Bau,
 *   den der Kern ablehnt (zu wenig Taler, Feld belegt), klingt nach Fehler.
 * - **Ereignisse** des Kerns (Aufstieg, Insel, Piraten …) klingen, wenn die
 *   Sicht sie zum ersten Mal zeigt. Je Auffrischen nur EIN Ton, der wichtigste
 *   gewinnt: Nach dem Nachrechnen einer Abwesenheit stehen Dutzende Ereignisse
 *   auf einmal da, und zwanzig Töne übereinander klingen nach Absturz.
 *
 * Dazu eine Drossel je Ton: Häuser steigen in einer großen Stadt alle paar
 * Sekunden auf, und derselbe Klang im Sekundentakt nervt.
 */

import { type Klangname, spiele } from '../../../klang';
import type { Befehl, Ereignis, Ergebnis } from '../kern';

export interface Ton {
  name: Klangname;
  lautstaerke: number;
  /** Höher gewinnt, wenn mehrere Ereignisse zugleich kommen. */
  rang: number;
}

const ton = (name: Klangname, lautstaerke: number, rang = 0): Ton => ({ name, lautstaerke, rang });

/** Der Ton zu einem ausgeführten Befehl, oder null (still). */
export function befehlsTon(b: Befehl, e: Ergebnis): Ton | null {
  if (!e.ok) return ton('fehler', 0.45);
  switch (b.art) {
    case 'bauen':
      // Das hölzerne Klacken des Kartenlegens passt zum Setzen eines Hauses.
      return ton('karte-legen', 0.8);
    case 'strasse':
    case 'aufforsten':
      return ton('tipp', 0.5);
    case 'abreissen':
    case 'strasseEntfernen':
      return ton('kampf-wucht', 0.3);
    case 'schiffBauen':
    case 'handel':
      return ton('kauf', 0.6);
    case 'stilllegen':
    case 'aufstiegSperre':
    case 'route':
    case 'handelsauftraege':
      return ton('schalter', 0.5);
    case 'fahren':
    case 'angriff':
      return ton('dran', 0.4);
  }
}

/** Der Ton zu einem Ereignis des Kerns, oder null. */
export function ereignisKlang(e: Pick<Ereignis, 'art' | 'daten'>): Ton | null {
  switch (e.art) {
    case 'stufe_erreicht':
      return ton('sieg', 0.8, 9);
    case 'insel_gegruendet':
    case 'insel_erobert':
      return ton('sieg', 0.7, 8);
    case 'ziel_erreicht':
      return ton('muenzenregen', 0.7, 7);
    case 'insel_verloren':
      return ton('niederlage', 0.7, 8);
    case 'piraten_ueberfall':
      return ton('kampf-hieb', 0.6, 6);
    case 'kontor_beschossen':
      return ton('kampf-fern', 0.6, 6);
    case 'schiff_versenkt':
      return ton('kampf-fall', 0.6, 5);
    case 'piraten_gesichtet':
      return ton('ansage', 0.6, 5);
    case 'schiff_fertig':
      return ton('truhe-auf', 0.5, 4);
    case 'mangel':
      return ton('fehler', 0.35, 3);
    case 'haendler_besuch':
      return e.daten.gekauft || e.daten.verkauft ? ton('kauf', 0.4, 2) : null;
    case 'haus_aufgestiegen':
      return ton('stufe', 0.35, 1);
    case 'aufstieg_wartet_platz':
      return null;
  }
}

/** Der wichtigste Ton aus mehreren Ereignissen, oder null. */
export function wichtigsterTon(ereignisse: readonly Pick<Ereignis, 'art' | 'daten'>[]): Ton | null {
  let best: Ton | null = null;
  for (const e of ereignisse) {
    const t = ereignisKlang(e);
    if (t && (!best || t.rang > best.rang)) best = t;
  }
  return best;
}

/** Wie lange derselbe Ton mindestens Pause hat (ms). */
export const DROSSEL_MS = 1500;
const zuletzt = new Map<Klangname, number>();

/** Spielt den Ton, wenn er nicht gerade erst lief und die Seite zu sehen ist. */
export function klinge(t: Ton | null, jetzt = performance.now()): boolean {
  if (!t) return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
  const vorher = zuletzt.get(t.name);
  if (vorher !== undefined && jetzt - vorher < DROSSEL_MS) return false;
  zuletzt.set(t.name, jetzt);
  spiele(t.name, t.lautstaerke);
  return true;
}

/** Nur für Tests. */
export function vergissDrossel(): void {
  zuletzt.clear();
}

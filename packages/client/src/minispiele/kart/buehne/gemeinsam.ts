/**
 * Was alle Teile der Kart-Bühne teilen: die Welt (Golf-Kurs), der Takt,
 * fester Zufall, die Typen für Steuerung und Anzeige.
 */

import { kursVon } from '../../golf/neu/kurse3d';
import { lageAuf, lageAufNebenweg, type Strecke } from '../strecke';

export const KURS = kursVon('burghof');
export const TAKT = 1 / 60;

export interface Steuerung {
  lenken: number;
  drift: boolean;
  bremse: boolean;
  /** Wird von der Bühne nach dem Takt zurückgesetzt. */
  zuenden: boolean;
}

export interface Anzeigestand {
  zeit: number;
  tempo: number;
  boost: boolean;
  driftStufe: number;
  /** Ein Wort zum letzten Kunststück („Raketenstart!", „Trick!"), sonst leer. */
  ansage: string;
}

/** Fester Zufall für die Deko — dieselbe Welt bei jedem Öffnen. */
export function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grad für `Scharteil.dreh` aus einer Streckenrichtung: Front (lokal +X … bei Häusern −Z) zur Strecke. */
export function gradAus(tx: number, tz: number): number {
  return (-Math.atan2(tz, tx) * 180) / Math.PI;
}

/**
 * Ist (x, z) weit genug weg von JEDER Fahrbahn — Hauptstrecke wie Nebenweg?
 * (Andere Streckenteile liegen manchmal nah, und die Scheune steht mitten auf der Abkürzung.)
 */
export function freiVonStrecke(strecke: Strecke, x: number, z: number, abstand: number): boolean {
  const l = lageAuf(strecke, x, z);
  if (Math.abs(l.quer) < abstand) return false;
  for (const nw of strecke.nebenwege) {
    const n = lageAufNebenweg(nw, x, z);
    if (n.s > -abstand && n.s < nw.laenge + abstand && Math.abs(n.quer) < Math.max(abstand - (l.halb - n.halb), n.halb + 2)) return false;
  }
  return true;
}

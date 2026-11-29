/**
 * Reine Regeln der Bühnen-Vorführung (`Vorfuehrung.tsx`) — ohne React und
 * ohne DOM, damit sie sich prüfen lassen: der Bauplatztest für den Geist und
 * das Lesen der Einstellungen aus der Adresse.
 */

import type { QualitaetWahl } from './Buehne';
import { BODEN, type WeltDaten, type Wetter } from './welt';

type Bauwelt = Pick<WeltDaten, 'breite' | 'hoehe' | 'hoehen' | 'boden' | 'strasse' | 'baum' | 'gebaeude'>;

/**
 * Darf auf der Grundfläche x..x+n−1 × y..y+n−1 gebaut werden? Die ganze Fläche
 * muss auf der Karte liegen (sonst rutschte ein Überstand am rechten Rand in
 * die nächste Zeile, und außerhalb des Feldes ergaben die Höhen `NaN`, an dem
 * jeder Vergleich scheiterte), frei sein und eben: ALLE Eckhöhen einschließlich
 * der Außenkante gleich der ersten — zwei gegenüberliegende Ecken übersahen
 * schiefe Flächen.
 */
export function bauplatzFrei(w: Bauwelt, x: number, y: number, n: number): boolean {
  if (!Number.isInteger(x) || !Number.isInteger(y) || n < 1) return false;
  if (x < 0 || y < 0 || x + n > w.breite || y + n > w.hoehe) return false;
  for (let j = y; j < y + n; j++) {
    for (let i = x; i < x + n; i++) {
      const f = j * w.breite + i;
      if (w.boden[f] === BODEN.wasser || w.strasse[f] || w.baum[f]) return false;
    }
  }
  for (const g of w.gebaeude) if (x < g.x + g.groesse && g.x < x + n && y < g.y + g.groesse && g.y < y + n) return false;
  const B = w.breite + 1;
  const bezug = w.hoehen[y * B + x];
  for (let j = y; j <= y + n; j++) for (let i = x; i <= x + n; i++) if (Math.abs(w.hoehen[j * B + i] - bezug) > 0.01) return false;
  return true;
}

/** Zahl aus der Adresse: nur wenn vorhanden, endlich und in [min, max]; sonst null. 0 ist ein gültiger Wert. */
export function leseZahl(wert: string | null, min: number, max: number): number | null {
  if (wert === null || wert.trim() === '') return null;
  const z = Number(wert);
  if (!Number.isFinite(z) || z < min || z > max) return null;
  return z;
}

const WETTER: readonly Wetter[] = ['klar', 'wolkig', 'regen', 'nebel'];
const STUFEN: readonly QualitaetWahl[] = ['auto', 'hoch', 'mittel', 'niedrig'];

export interface Starteinstellungen {
  tageszeit: number;
  wetter: Wetter;
  stufe: QualitaetWahl;
  blick: { x: number; z: number; dreh: number; abstand: number };
}

/**
 * Einstellungen aus der Adresse (`?zeit=0.8&wetter=regen&stufe=hoch&abstand=60&dreh=1&x=…&z=…`).
 * Unbekannte Werte fallen auf die Vorgabe zurück: `?stufe=foo` machte den DPR zu `NaN`,
 * `dreh=Infinity` die Kameraposition.
 */
export function leseStarteinstellungen(param: (name: string) => string | null, w: Pick<WeltDaten, 'breite' | 'hoehe'>, stadt: readonly [number, number]): Starteinstellungen {
  const wetter = param('wetter');
  const stufe = param('stufe');
  return {
    tageszeit: leseZahl(param('zeit'), 0, 1) ?? 0.4,
    wetter: WETTER.includes(wetter as Wetter) ? (wetter as Wetter) : 'klar',
    stufe: STUFEN.includes(stufe as QualitaetWahl) ? (stufe as QualitaetWahl) : 'auto',
    blick: {
      x: leseZahl(param('x'), 0, w.breite) ?? stadt[0] + 2,
      z: leseZahl(param('z'), 0, w.hoehe) ?? stadt[1] + 8,
      dreh: leseZahl(param('dreh'), -Math.PI * 2, Math.PI * 2) ?? 0.55,
      abstand: leseZahl(param('abstand'), 1, 1000) ?? 30,
    },
  };
}

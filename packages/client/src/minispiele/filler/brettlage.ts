import { nachbarAn, SEITEN, type Seite } from './nachbarn';

/**
 * Wo was auf dem Filler-Brett liegt: Spiegelung je Sitz, die weissen
 * Gegnerkanten im Nebel und die Reihenfolge im Kopf.
 *
 * Aus screens/Filler.tsx herausgeloest (06.12.2026), damit es sich ohne React
 * pruefen laesst — genau an der Spiegelung lag der Fehler mit den weissen
 * Linien im eigenen Gebiet (Punkt 16 der Ueberarbeitung), und den hat kein
 * Test gesehen, weil die Rechnung mitten im Bildschirm stand.
 */

/** Spiegelung des Bretts fuer einen Sitz. */
export interface Spiegel {
  readonly x: boolean;
  readonly y: boolean;
}

/**
 * Spiegelung des Bretts je Sitz, damit die eigene Startecke unten links liegt.
 * Die Ecken selbst stehen in `startEcke` im Modul; hier steht nur, wie man sie
 * nach unten links BEWEGT. Sitz 0 und Zuschauer (-1) bleiben, wie sie sind.
 */
const SPIEGEL_JE_SITZ: Record<number, Spiegel> = {
  1: { x: true, y: true },
  2: { x: false, y: true },
  3: { x: true, y: false },
};

export function spiegelFuer(sitz: number): Spiegel {
  return SPIEGEL_JE_SITZ[sitz] ?? { x: false, y: false };
}

/**
 * Platz im Modul <-> Stelle auf dem Bildschirm. Eine Spiegelung ist ihre
 * eigene Umkehrung, darum gilt dieselbe Rechnung in beide Richtungen.
 */
export function spiegle(n: number, spiegel: Spiegel, spalten: number, zeilen: number): number {
  const x = n % spalten;
  const y = Math.floor(n / spalten);
  const sx = spiegel.x ? spalten - 1 - x : x;
  const sy = spiegel.y ? zeilen - 1 - y : y;
  return sy * spalten + sx;
}

/**
 * Eine Seite im Modul, wie sie auf dem gespiegelten Bildschirm liegt.
 *
 * HIER LAG BIS ZUM 06.12.2026 DER FEHLER der weissen Kanten: Die Seite wurde
 * in Modul-Koordinaten bestimmt, der Schatten aber auf die GESPIEGELTE Zelle
 * gemalt. Fuer Sitz 1 (beide Achsen) landete „oben" unten — weisse Linien
 * mitten im eigenen Gebiet und im Nebel, und an der echten Grenze keine.
 */
export function seiteAufBildschirm(seite: Seite, spiegel: Spiegel): Seite {
  if (spiegel.x && (seite === 'links' || seite === 'rechts')) return seite === 'links' ? 'rechts' : 'links';
  if (spiegel.y && (seite === 'oben' || seite === 'unten')) return seite === 'oben' ? 'unten' : 'oben';
  return seite;
}

/** Was die weissen Kanten aus der Sicht brauchen. */
export interface KantenSicht {
  readonly spalten: number;
  readonly zeilen: number;
  readonly besitzer: readonly (number | null)[];
}

/**
 * Die weissen Gegnerkanten je Platz, schon in BILDSCHIRM-Seiten.
 *
 * Weiss wird eine Kante, an der sich der Besitz AENDERT: auf der einen Seite
 * ein Gegner, auf der anderen nicht. Das zeichnet einen Umriss statt eines
 * Gitters. `null` heisst „weiss ich nicht" (Nebel) und zaehlt als
 * Nicht-Gegner — dort endet das, was man vom Gegner sieht, und genau da soll
 * die Linie sitzen (Niklas: „Alle fuer mich sichtbaren Gegnerfelder sind
 * weiss umrandet, sonst nichts").
 */
export function weisseKanten(sicht: KantenSicht, eigenerSitz: number): Map<number, Seite[]> {
  const spiegel = spiegelFuer(eigenerSitz);
  const fremd = (p: number): boolean => {
    const b = sicht.besitzer[p] ?? null;
    return b !== null && b !== eigenerSitz;
  };
  const ergebnis = new Map<number, Seite[]>();
  for (let platz = 0; platz < sicht.spalten * sicht.zeilen; platz++) {
    for (const seite of SEITEN) {
      const n = nachbarAn(platz, seite, sicht.spalten, sicht.zeilen);
      if (n === null || fremd(platz) === fremd(n)) continue;
      const liste = ergebnis.get(platz) ?? [];
      liste.push(seiteAufBildschirm(seite, spiegel));
      ergebnis.set(platz, liste);
    }
  }
  return ergebnis;
}

/**
 * Reihenfolge im Kopf = Zugfolge (Niklas, 06.12.2026).
 *
 * Von mir aus im Kreis, wie `naechsterNach` im Modul zieht: Rechts neben mir
 * steht immer, wer nach mir dran ist. Bis dahin stand „ich, dann die anderen
 * nach Sitznummer" da — fuer Sitz 2 hiess das 2, 0, 1, 3, und der Blick auf
 * den Kopf sagte nichts darueber, wer als Naechstes faerbt. Ein Zuschauer
 * sieht die Sitze in Nummernfolge.
 */
export function kopfReihenfolge(alleSitze: readonly number[], eigenerSitz: number): number[] {
  const sortiert = [...alleSitze].sort((a, b) => a - b);
  const start = sortiert.indexOf(eigenerSitz);
  if (start < 0) return sortiert;
  return sortiert.map((_, i) => sortiert[(start + i) % sortiert.length]!);
}

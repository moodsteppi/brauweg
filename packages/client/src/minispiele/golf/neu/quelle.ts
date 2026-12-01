/**
 * Woher die 3D-Bühne ihre Partie bekommt.
 *
 * Die Bühne zeichnet nur; sie weiß nicht, ob dahinter ein örtlicher Lauf
 * (Probe, Übungsrunde) oder ein echter Tisch mit Gleichschritt und Netz
 * steht. Beides erfüllt diese Schnittstelle:
 *  - `Lauf` (lauf.ts) rechnet eine Bahn örtlich mit der echten Physik;
 *  - die Tischquelle (tischquelle.ts) hängt an `Golfnetz`.
 *
 * **Die Quelle ist die einzige Wahrheit.** Was die Bühne braucht und hier
 * nicht steht, kommt als neues Feld hierher — nicht als zweite Rechnung in
 * die Bühne.
 */

import type { Karte } from '../karte';
import type { Effektereignis, Partiezustand } from '../physik';

export interface Buehnenquelle {
  /** Die Bahnen der Partie in Spielfolge; `zustand().aktuell.karte` zeigt hier hinein. */
  readonly karten: readonly Karte[];
  /** Der Zustand, wie er JETZT gilt. Nur lesen. */
  zustand(): Partiezustand;
  /**
   * Die Zeit läuft um `dtMs` weiter. Der örtliche Lauf rechnet hier seine
   * Takte; am Tisch treibt die Wanduhr den Gleichschritt, und der Aufruf
   * sorgt nur dafür, dass `zustand()` und `ort()` zum Bild passen.
   */
  vor(dtMs: number): void;
  /** Ort eines Balls in Bahnkoordinaten, zwischen zwei Takten überblendet. Schreibt in `ziel` und gibt es zurück. */
  ort(sitz: number, ziel: [number, number]): [number, number];
  /** Höhe der Ballunterseite über Bahnnull, überblendet wie `ort`. Auf flachen Bahnen 0. */
  hoch(sitz: number): number;
  /** Darf dieser Sitz jetzt schlagen? */
  darfSchlagen(sitz: number): boolean;
  /**
   * Gibt einen Schlag ab (Einheitsvektor der Schussrichtung, Kraft in (0, 1]).
   * `false`, wenn der Sitz gerade nicht darf.
   */
  schlage(sitz: number, rx: number, ry: number, kraft: number): boolean;
  /**
   * Darf dieser Sitz JETZT die Fähigkeit in seiner Hand einsetzen? Die Antwort
   * gibt der Kern (`einsetzenErlaubt` in faehigkeit.ts) — warum nicht, sagt
   * `einsatzsperre(zustand(), sitz)`. An Bahnen ohne Kisten immer `false`.
   */
  darfEinsetzen(sitz: number): boolean;
  /**
   * Setzt die Fähigkeit in der Hand ein — derselbe Zug wie am Tisch
   * (`ausloesen`). Richtung und Kraft zählen nur bei einer gezielten
   * Fähigkeit (Bombe: die Zielstelle liegt `kraft · 16` Einheiten vor dem
   * Ball); sonst sind sie ohne Bedeutung (üblich: `0, -1, 1`). `false`, wenn
   * der Sitz gerade nichts einsetzen kann oder der Zug nicht abgesetzt wurde.
   * Ob er WIRKT, entscheidet der Kern zum Takt des Zugs.
   */
  setzeEin(sitz: number, rx: number, ry: number, kraft: number): boolean;
  /** Was seit dem letzten `vor` passiert ist — für Bild und Ton (eingelocht, Bande, Wasser …). */
  readonly effekte: readonly Effektereignis[];
  /**
   * Wie weit der laufende Takt schon vorbei ist, 0 bis 1 — derselbe Bruchteil,
   * mit dem `ort` überblendet. Die Bühne braucht ihn für alles, was am TAKT
   * hängt und nicht am Ball: Das Drehkreuz steht dort, wo die Physik es im
   * nächsten Takt sieht, und dreht dazwischen weich weiter. Optional — fehlt
   * er, zeigt die Bühne den Stand des Takts ohne Zwischenbild.
   */
  anteil?(): number;
}

/**
 * Ein örtlicher Lauf für die Stilprobe: eine Bahn, die echte Physik, kein Netz.
 *
 * Die Bühne braucht von einer Partie nur dreierlei: den Zustand, weiche
 * Ballorte zwischen zwei Takten und einen Weg, einen Schlag abzugeben. Am
 * echten Tisch liefert das später der Gleichschritt (`gleichschritt.ts`);
 * hier rechnet eine kleine Klasse dieselbe `schritt`-Funktion im selben
 * Takt. Gerechnet wird nichts Eigenes — eine zweite Physik für die Probe
 * wäre eine Probe von etwas, das es am Tisch nicht gibt.
 */

import { einsetzenErlaubt } from '../faehigkeit';
import type { Karte } from '../karte';
import type { Golfmodus } from '../modifikator';
import {
  TAKT_MS,
  type Botstufe,
  type Effektereignis,
  type Ereignis,
  type Partiezustand,
  ballHoehe,
  neuePartie,
  schlagErlaubt,
  schritt,
  starteLoch,
} from '../physik';
import type { Buehnenquelle } from './quelle';

/** Springt ein Ball weiter als das je Takt (Wasser, Portal), wird nicht überblendet. */
const SPRUNG = 2.5;

export class Lauf implements Buehnenquelle {
  readonly karten: readonly Karte[];
  z: Partiezustand;
  /** Effekte der seit dem letzten `vor` gerechneten Takte, für Bild und Ton. */
  effekte: Effektereignis[] = [];
  private warte: Ereignis[] = [];
  private nr = 0;
  private akk = 0;
  /** Je Ball Ort (x, y) und Höhe des Vortakts — dazwischen wird überblendet. */
  private vorher: number[] = [];
  private vorherHoch: number[] = [];

  constructor(
    karte: Karte,
    private readonly opts: {
      saat: number;
      sitze: number;
      botSitze: readonly number[];
      botStufe?: Botstufe;
      /** Mit `'fun'` liegen an einer Bahn mit Kisten die Kisten da (faehigkeit.ts); ohne Angabe klassisch. */
      modus?: Golfmodus;
    },
  ) {
    this.karten = [karte];
    this.z = this.frisch();
  }

  private frisch(): Partiezustand {
    const z = neuePartie({ ...this.opts, loecher: 1, karten: this.karten });
    starteLoch(z, 0, z.takt, this.karten);
    this.vorher = z.baelle.flatMap((b) => [b.x, b.y]);
    this.vorherHoch = z.baelle.map((b) => ballHoehe(b, this.karten[0]));
    this.warte = [];
    this.akk = 0;
    return z;
  }

  /** Dieselbe Bahn noch einmal von vorn. */
  neu(): void {
    this.z = this.frisch();
  }

  get karte(): Karte {
    return this.karten[0];
  }

  zustand(): Partiezustand {
    return this.z;
  }

  /**
   * Höhe der Ballunterseite, zwischen dem letzten und dem aktuellen Takt
   * überblendet wie der Ort. Was die Höhe eines Balls IST, sagt der Kern
   * (`ballHoehe`). Ohne das Überblenden ruckte ein Ball im Flug mit 20
   * Bildern je Sekunde, während er seitlich weich weiterzog.
   */
  hoch(sitz: number): number {
    const b = this.z.baelle[sitz];
    if (b === undefined) return 0;
    const jetzt = ballHoehe(b, this.karte);
    const vx = this.vorher[sitz * 2] ?? b.x;
    const vy = this.vorher[sitz * 2 + 1] ?? b.y;
    const dx = b.x - vx;
    const dy = b.y - vy;
    // Ein Sprung (Wasser, Portal) wird auch in der Höhe nicht überblendet.
    if (dx * dx + dy * dy > SPRUNG * SPRUNG) return jetzt;
    const davor = this.vorherHoch[sitz] ?? jetzt;
    return davor + (jetzt - davor) * (this.akk / TAKT_MS);
  }

  /** Bruchteil des laufenden Takts, 0 bis 1 — derselbe, mit dem `ort` und `hoch` überblenden. */
  anteil(): number {
    return this.akk / TAKT_MS;
  }

  darfSchlagen(sitz: number): boolean {
    return schlagErlaubt(this.z, sitz);
  }

  /** Gibt einen Schlag für den nächsten Takt ab. `false`, wenn der Sitz gerade nicht darf. */
  schlage(sitz: number, rx: number, ry: number, kraft: number): boolean {
    if (!this.darfSchlagen(sitz)) return false;
    this.warte.push({ art: 'schlag', takt: this.z.takt, sitz, nr: this.nr, rx, ry, kraft });
    this.nr += 1;
    return true;
  }

  /** Darf dieser Sitz jetzt die Fähigkeit in seiner Hand einsetzen? Die Antwort gibt der Kern (`einsetzenErlaubt`). */
  darfEinsetzen(sitz: number): boolean {
    return einsetzenErlaubt(this.z, sitz);
  }

  /**
   * Setzt die Fähigkeit in der Hand ein (faehigkeit.ts) — derselbe Zug wie am
   * Tisch (`ausloesen`, dort `Golfnetz.loeseAus`). Für eine ungezielte
   * Fähigkeit sind Richtung und Kraft ohne Bedeutung. `false`, wenn der Sitz
   * gerade nichts einsetzen kann (`einsatzsperre`).
   */
  setzeEin(sitz: number, rx: number, ry: number, kraft: number): boolean {
    if (!this.darfEinsetzen(sitz)) return false;
    this.warte.push({ art: 'ausloesen', takt: this.z.takt, sitz, nr: this.nr, rx, ry, kraft });
    this.nr += 1;
    return true;
  }

  /** Rechnet so viele Takte, wie in `dtMs` passen. Höchstens fünf je Bild, damit ein Hänger nicht aufholt. */
  vor(dtMs: number): void {
    this.effekte = [];
    this.akk = Math.min(this.akk + dtMs, TAKT_MS * 5);
    while (this.akk >= TAKT_MS) {
      this.akk -= TAKT_MS;
      const z = this.z;
      for (let i = 0; i < z.baelle.length; i += 1) {
        this.vorher[i * 2] = z.baelle[i].x;
        this.vorher[i * 2 + 1] = z.baelle[i].y;
        this.vorherHoch[i] = ballHoehe(z.baelle[i], this.karten[0]);
      }
      const jetzt = this.warte.filter((e) => e.takt <= z.takt).map((e) => ({ ...e, takt: z.takt }));
      this.warte = this.warte.filter((e) => e.takt > z.takt);
      schritt(z, jetzt, this.karten);
      for (const e of z.letzteEreignisse) this.effekte.push(e);
    }
  }

  /** Ort eines Balls, zwischen dem letzten und dem aktuellen Takt überblendet. */
  ort(sitz: number, ziel: [number, number]): [number, number] {
    const b = this.z.baelle[sitz];
    if (b === undefined) return ziel;
    const vx = this.vorher[sitz * 2] ?? b.x;
    const vy = this.vorher[sitz * 2 + 1] ?? b.y;
    const dx = b.x - vx;
    const dy = b.y - vy;
    if (dx * dx + dy * dy > SPRUNG * SPRUNG) {
      ziel[0] = b.x;
      ziel[1] = b.y;
      return ziel;
    }
    const t = this.akk / TAKT_MS;
    ziel[0] = vx + dx * t;
    ziel[1] = vy + dy * t;
    return ziel;
  }
}

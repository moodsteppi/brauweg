/**
 * Brosiedler-Oberfläche: der feste Zeitschritt der Spielschleife.
 *
 * Der Kern rechnet in ganzen Takten (1 Takt = 1 Spielsekunde) und ist
 * deterministisch; die Bildrate des Geräts darf deshalb nie bestimmen, wie
 * viel Spiel vergeht. `requestAnimationFrame` liefert die echte Zeit, hier
 * wird sie gesammelt und in ganze Takte geteilt. Der Rest (`anteil`, 0–1) geht
 * an die Bühne, damit Schiffe zwischen zwei Takten weich weiterfahren statt
 * einmal je Sekunde zu springen.
 *
 * Reine Rechnung ohne DOM, damit sie sich prüfen lässt.
 */

export type Tempo = 0 | 1 | 2 | 3;

/**
 * Höchstens so viele Takte je Bild. Kommt das Gerät nicht hinterher (alter
 * Akku-Sparmodus, Tab kurz im Hintergrund), wird Zeit verworfen statt
 * nachgeholt: Sonst rechnet jedes Bild mehr nach, als in ein Bild passt, und
 * das Spiel friert ganz ein („Todesspirale“). Längere Pausen deckt das
 * Nachrechnen des Kerns ab, nicht diese Schleife.
 */
export const MAX_TAKTE_JE_BILD = 4;
/** Längere Bildabstände zählen nur so lang (Sekunden), etwa nach einem Haltepunkt im Debugger. */
export const MAX_BILDABSTAND = 0.25;

export class Taktgeber {
  private akku = 0;
  tempo: Tempo = 1;
  /**
   * Nur zum Anspielen in der Probe (`?zeitraffer=20`): so viel schneller als
   * das gewählte Tempo. Die Obergrenze je Bild wächst mit, sonst schluckte
   * sie den Raffer gleich wieder.
   */
  raffer = 1;

  /**
   * Ein Bild ist vergangen (`dt` in Sekunden). Gibt zurück, wie viele Takte
   * der Kern jetzt rechnen soll.
   */
  bild(dt: number): number {
    if (this.tempo === 0 || !Number.isFinite(dt) || dt <= 0) return 0;
    this.akku += Math.min(dt, MAX_BILDABSTAND) * this.tempo * this.raffer;
    let n = Math.floor(this.akku);
    this.akku -= n;
    const grenze = MAX_TAKTE_JE_BILD * Math.max(1, Math.ceil(this.raffer));
    if (n > grenze) n = grenze;
    return n;
  }

  /** Wie weit der nächste Takt schon ist (0–1) — für weiche Bewegung auf der Bühne. */
  get anteil(): number {
    return this.akku;
  }

  /** Nach dem Laden oder Nachrechnen: keine angesammelte Zeit mitschleppen. */
  zuruecksetzen(): void {
    this.akku = 0;
  }
}

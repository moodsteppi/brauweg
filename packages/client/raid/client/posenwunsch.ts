// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/posenwunsch.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Heldenpose nach eigenem Abschuss (23.12.): Beim Abschuss selbst ist die Waffe noch im Anschlag (0,7 s) oder mitten im Schwung, und
// Zielen, Schuss und Laufen brechen die Pose ab (waffenhaltung.ts). Der Wunsch wartet deshalb, bis die Hände frei sind. Wer weiterkämpft,
// läuft oder zielt, bekommt keine: nach WUNSCH_DAUER verfällt er. Ob die Pose dann kommt (selten, höchstens alle 12 s), entscheidet Haltungslauf.
export const WUNSCH_DAUER = 2.5;

export class Posenwunsch {
  private rest = 0;
  /** eigener Abschuss */
  kill() { this.rest = WUNSCH_DAUER; }
  /** selbst erledigt oder umgehauen, auch im selben Takt wie der Abschuss */
  weg() { this.rest = 0; }
  /** je Bild; wahr genau einmal je Wunsch, im ersten Bild mit freien Händen */
  schritt(dt: number, frei: boolean): boolean {
    if (this.rest <= 0) return false;
    this.rest -= dt;
    if (!frei || this.rest <= 0) return false;
    this.rest = 0; return true;
  }
}

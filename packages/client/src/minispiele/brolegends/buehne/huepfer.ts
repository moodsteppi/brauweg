/**
 * BroLegends, Bühne: wer gerade durch die Luft fliegt — nur Bild, nichts davon rechnet am Spiel.
 *
 * Der Stampfer der Giraffe wirft „alle in einem riesen Umkreis kurz hoch" (Tom, 12.12.2026). Der Kern betäubt die
 * Getroffenen nur; dass sie dabei abheben, zeigt die Bühne: Die Regie (Zauber.tsx) trägt beim Beben ein, wen es
 * erwischt, und die Figuren (Einheiten.tsx) fragen hier ihre Höhe ab. Beide nehmen dieselbe Uhr (die der Bühne).
 */

const fluege = new Map<number, { ab: number; dauer: number; hoch: number }>();

/** Eine Einheit fliegt ab jetzt einen Bogen: `dauer` Sekunden, im Scheitel `hoch` Meter über dem Boden. */
export function wirfHoch(id: number, jetzt: number, dauer = 0.7, hoch = 2.8): void {
  fluege.set(id, { ab: jetzt, dauer, hoch });
}

/** Wie hoch die Einheit gerade über dem Boden ist (0 = sie steht). */
export function flughoehe(id: number, jetzt: number): number {
  const f = fluege.get(id);
  if (!f) return 0;
  const t = (jetzt - f.ab) / f.dauer;
  if (t < 0 || t >= 1) {
    fluege.delete(id);
    return 0;
  }
  return Math.sin(t * Math.PI) * f.hoch;
}

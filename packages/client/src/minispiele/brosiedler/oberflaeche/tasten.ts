/**
 * Brosiedler-Oberfläche: die Tastenkürzel am PC (R dreht, Esc bricht ab,
 * Leertaste hält an, 1–3 Tempo).
 *
 * Der Handler hängt am Fenster. Ein Kürzel darf aber keine Taste stehlen,
 * die ein Bedienelement selbst braucht: Die Leertaste auf einem fokussierten
 * Knopf („Speichern“, „Weiter“) löste vorher nicht den Knopf aus, sondern
 * schaltete das Tempo um — `preventDefault` schluckte den Klick.
 */

export type Kuerzel = 'drehen' | 'abbrechen' | 'pause' | 1 | 2 | 3;

/** Was am Ziel des Tastendrucks hängt — nur das, was hier gelesen wird. */
export interface Tastenziel {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
}

/** Felder, die jede Taste selbst brauchen (Text tippen: „r“, „1“, Leerzeichen). */
function schreibfeld(z: Tastenziel | null): boolean {
  const tag = z?.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || z?.isContentEditable === true;
}

/** Elemente, die Leertaste und Enter zum Auslösen brauchen. */
function knopf(z: Tastenziel | null): boolean {
  const tag = z?.tagName?.toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  const rolle = z?.getAttribute?.('role');
  return rolle === 'button' || rolle === 'tab' || rolle === 'checkbox' || rolle === 'switch' || rolle === 'menuitem';
}

/** Das Kürzel zu einem Tastendruck, oder null, wenn das Ziel die Taste selbst braucht. */
export function spielkuerzel(taste: string, ziel: Tastenziel | null): Kuerzel | null {
  if (schreibfeld(ziel)) return null;
  const k = taste.toLowerCase();
  if (k === ' ' || k === 'enter') return k === ' ' && !knopf(ziel) ? 'pause' : null;
  if (k === 'r') return 'drehen';
  if (k === 'escape') return 'abbrechen';
  if (k === '1' || k === '2' || k === '3') return Number(k) as 1 | 2 | 3;
  return null;
}

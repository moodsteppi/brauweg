/**
 * Ein Tipp knapp neben die Knöpfe des Alien meint den Knopf und nicht das Haus dahinter. Sonst flöge die Hand in die Ecke unten rechts, während der
 * Mensch, den sie gerade packen sollte, davonläuft. In der Hetze trifft der Daumen oft die Lücke dazwischen oder den Streifen am Rand.
 */
import type { Zeiger } from './alien';

/** So weit neben einem Knopf zählt der Tipp noch für ihn. Mit dem Stick mehr: Dort liegt der rechte Daumen nur für die Knöpfe da. */
export const DANEBEN = { finger: 28, stick: 60 } as const;

/** Drückt den nächsten Knopf, wenn der Finger knapp danebenliegt. Falsch heißt: Der Tipp gilt dem Haus. */
export function druckDaneben(flaeche: HTMLElement, e: PointerEvent, ort: Zeiger, weit: number): boolean {
  const knoepfe = [...(flaeche.parentElement?.querySelectorAll<HTMLElement>('.skj-hand button') ?? [])].map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.width > 0);
  if (knoepfe.length === 0) return false;
  // Rechts und unter dem Block kommt nur noch der Bildrand, quer neben der Kamera ein ganzer Daumen breit: Dort zählt jeder Abstand.
  const x = Math.min(ort.x, Math.max(...knoepfe.map(({ r }) => r.right))), y = Math.min(ort.y, Math.max(...knoepfe.map(({ r }) => r.bottom)));
  let naechster: HTMLElement | null = null, bis = weit;
  for (const { el, r } of knoepfe) {
    const ab = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2) - r.width / 2;
    if (ab <= bis) { bis = ab; naechster = el; }
  }
  if (!naechster) return false;
  naechster.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: ort.x, clientY: ort.y }));
  // Eingedrückt sieht er nur unter dem Finger aus. Dass er gemeint war, muss man trotzdem sehen.
  naechster.animate?.([{ scale: 0.88 }, { scale: 1 }], { duration: 180, easing: 'ease-out' });
  return true;
}

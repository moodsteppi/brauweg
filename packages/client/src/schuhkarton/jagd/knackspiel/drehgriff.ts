/**
 * Was ein Finger an einem Drehregler bewirkt. Er darf im Kreis drehen oder quer wischen, ohne dass man es ihm sagen muss: Wer am Rand anfasst und
 * an ihm entlangzieht, dreht; wer in der Mitte anfasst oder geradeaus zieht, schiebt, nach rechts oder oben wird es mehr. Ein gerader Strich, der am
 * Rand als Drehen begann, geht als Schieben in dieselbe Richtung weiter, statt neben dem Regler hängen zu bleiben. Reine Rechnung.
 */
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Halbmesser des Reglers in Einheiten der Karte, und so weit (Bogenmaß) geht er von Anschlag zu Anschlag. */
export const REGLER = { r: 31, weg: (270 * Math.PI) / 180 } as const;
/** So weit muss der Finger, bevor feststeht, was er will. */
const ENTSCHEIDET = 6;
/** Näher an der Mitte ist kein Drehen zu erkennen, und so weit außen ist ein gerader Strich keines mehr. */
const MITTE = 14, AUSSEN = 46;
/** Von -1 bis 1 über den ganzen Weg; ein Stück am Rand entlang ist gleich viel wert wie dasselbe Stück geradeaus. */
const JE_WINKEL = 2 / REGLER.weg, JE_STUECK = JE_WINKEL / REGLER.r;

export interface Drehgriff { /** Mitte des Reglers. */ mitte: Stelle; start: Stelle; letzter: Stelle; /** Geradeaus: In diese Richtung wird es mehr. */ art: 'offen' | 'kreis' | Stelle }
export const fasse = (mitte: Stelle, ort: Stelle): Drehgriff => ({ mitte, start: ort, letzter: ort, art: 'offen' });

/** Der Finger ist jetzt hier: Um so viel dreht sich der Regler. */
export function drehe(g: Drehgriff, ort: Stelle): number {
  const [mx, my] = g.mitte, ax = g.letzter[0] - mx, ay = g.letzter[1] - my, bx = ort[0] - mx, by = ort[1] - my, dx = bx - ax, dy = by - ay;
  if (g.art === 'offen') {
    const l = Math.hypot(dx, dy), r = Math.hypot(ax, ay);
    if (l < ENTSCHEIDET) return 0;
    // Am Rand entlang heißt quer zum Strahl aus der Mitte.
    g.art = r > MITTE && Math.abs(ax * dy - ay * dx) >= 0.7 * l * r ? 'kreis' : Math.abs(dx) >= Math.abs(dy) ? [1, 0] : [0, -1];
  }
  g.letzter = ort;
  if (g.art !== 'kreis') return (dx * g.art[0] + dy * g.art[1]) * JE_STUECK;
  const r = Math.hypot(bx, by), dreht = Math.atan2(ax * by - ay * bx, ax * bx + ay * by), hinaus = (dx * bx + dy * by) / (r || 1), l = Math.hypot(dx, dy);
  if (r > AUSSEN && hinaus > 0.75 * l && dreht !== 0) g.art = [(dx / l) * Math.sign(dreht), (dy / l) * Math.sign(dreht)];
  return dreht * JE_WINKEL;
}

/**
 * Wie viele Rasten das Mausrad gerade weiterging, nach oben mehr als 0. Eine Raste sind 100, auf einem vergrößerten Bildschirm aber nur 50 bis 80: Auch
 * das ist eine ganze. Ein Tastfeld meldet viele kleine Stücke, und wer schnell dreht, bekommt mehrere Rasten auf einmal.
 */
export function rasten(deltaY: number): number {
  const n = -deltaY / 100, viel = Math.abs(n);
  return viel < 0.4 ? n : Math.sign(n) * Math.min(5, Math.max(1, viel));
}

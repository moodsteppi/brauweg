/**
 * Hupe (Robin, 09.12.2026): Taste H, am Controller der gedrückte linke Stick
 * (Einstellungen → Tastenbelegung), und die anderen hören es — auch online.
 *
 * Gezählt wird je Fahrer in einer WeakMap statt in einem Feld am Fahrer:
 * `Fahrer` und `rennenSchritt` gehören den Regeln (rennen.ts), die Hupe ist
 * reine Zierde und soll dort nichts anfassen. Die Klangwache (klang.ts)
 * vergleicht die Zähler je Bild und hupt mit dem Klang des Fahrer-Motors.
 *
 * Online geht ein Druck als Ereignis über den Funk (funk.ts, `HUPE`), die
 * anderen Geräte zählen dann den fernen Fahrer hoch. Ältere Geräte kennen das
 * Ereignis nicht und überspringen es (kein Item mit dieser Nummer).
 */

import type { Fahrer, Rennen } from './rennen';

/** So schnell hintereinander zählt ein Druck nicht noch einmal (Sekunden Rennzeit): Dauerfeuer nervt, auch online. */
export const HUP_PAUSE = 0.3;

const zaehler = new WeakMap<Fahrer, { n: number; zuletzt: number }>();

/** Wie oft dieser Fahrer schon gehupt hat. */
export const hupZaehler = (f: Fahrer): number => zaehler.get(f)?.n ?? 0;

/**
 * Fahrer `i` hupt. `funken` nur für Karts dieses Geräts: Ein ferner Fahrer
 * kommt schon über den Funk, ein Echo zurück wäre doppelt.
 */
export function hupen(r: Rennen, i: number, funken = true): boolean {
  const f = r.fahrer[i];
  if (!f) return false;
  const z = zaehler.get(f) ?? { n: 0, zuletzt: -Infinity };
  if (r.zeit - z.zuletzt < HUP_PAUSE) return false;
  zaehler.set(f, { n: z.n + 1, zuletzt: r.zeit });
  if (funken && !f.fern) r.netz?.gehupt?.(r, i);
  return true;
}

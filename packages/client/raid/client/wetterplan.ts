// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/wetterplan.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Wetterverlauf einer Runde (Bild dazu: wetter.ts). Hängt allein an Rundenzeit und Startzahl: alle Spieler sehen dasselbe, ohne neues Feld im Netz.
import type { RundeInfo } from '../../../raid-kern/src/protokoll.ts';

/** Länge eines Wetterabschnitts und Dauer des Übergangs an seinem Anfang, in Rundensekunden bei Tempo 1 */
export const WETTER_ABSCHNITT = 70;
export const WETTER_UEBERGANG = 28;

function mischen(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export const anteil = (n: number) => mischen(n) / 4294967296;

const sanft = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * t * (t * (t * 6 - 15) + 10); };

/** Startzahl des Wetters aus dem, was jeder Client beim Beitritt schon bekommt. Die Startzahl der Runde selbst bleibt beim Server: aus ihr
 *  ließen sich die künftigen Kreise und der geheime Ausgang ausrechnen. Die Linie des Fliegers wird je Runde aus dem Rundenplan gewürfelt
 *  (Raum.rundeStarten) und steht auch bei Spätkommern in RundeInfo. Ohne Absprung zählt das Szenario. */
export function wetterSaat(r: Pick<RundeInfo, 'flug' | 'lage'> | null): number {
  if (!r) return 0;
  let s = 0; const dazu = (n: number) => { s = mischen(s ^ (Math.round(n) | 0)); };
  if (r.flug) for (const n of [r.flug.x0 * 100, r.flug.y0 * 100, r.flug.dx * 1e6, r.flug.dy * 1e6]) dazu(n);
  else for (const c of r.lage.name) dazu(c.charCodeAt(0));
  return s;
}

export interface Wetterlage {
  /** 0 klar … 1 bedeckt … 2 Regen, stetig */
  stufe: number;
  /** Regenstärke 0 … 1 */
  regen: number;
}
export const lage = (stufe: number): Wetterlage => ({ stufe, regen: Math.min(1, Math.max(0, stufe - 1)) });

/** Stufe im Abschnitt i. Nachbarn liegen höchstens eine Stufe auseinander (nie von klar in Regen), die Runde beginnt klar, Regen hält
 *  höchstens einen Abschnitt. Wenige Abschnitte je Runde, deshalb jedes Mal von vorn gerechnet statt gemerkt. */
function abschnitt(i: number, saat: number): number {
  let s = 0;
  for (let k = 1; k <= i; k++) { const z = anteil(saat ^ Math.imul(k, 0x9e3779b1)); s = s === 0 ? (z < 0.6 ? 1 : 0) : s === 1 ? (z < 0.25 ? 0 : z < 0.5 ? 1 : 2) : 1; }
  return s;
}

/** Wetter zur Rundenzeit t (s bei Tempo 1) */
export function wetterBei(t: number, saat: number): Wetterlage {
  const z = Math.max(0, t), i = Math.floor(z / WETTER_ABSCHNITT), a = i > 0 ? abschnitt(i - 1, saat) : 0, b = abschnitt(i, saat);
  return lage(a + (b - a) * sanft((z - i * WETTER_ABSCHNITT) / WETTER_UEBERGANG));
}

// Ablauf einer Battle-Royale-Runde: Abflug über die Stadt, dann die lila Zone, die in Stufen schrumpft.
// Alles ergibt sich aus der Rundenzeit und einer kleinen Beschreibung (`AblaufInfo`), die der Client einmal bekommt —
// Zone und Flugzeug rechnet er danach selbst, über das Netz geht nur die Zeit.
import { FLUG, MITTE, START_RADIUS, STUFEN } from './regeln.js';

export interface Kreis { x: number; y: number; r: number }
export interface Flug { ax: number; ay: number; bx: number; by: number; z: number; tempo: number; dauer: number }
export interface AblaufInfo { kreise: Kreis[]; flug: Flug }

export interface ZonenStand {
  /** aktueller Kreis (während des Schrumpfens dazwischen) */
  x: number; y: number; r: number;
  /** nächster Kreis (null nach der letzten Stufe) */
  naechster: Kreis | null;
  /** Stufe 0…STUFEN.length (dann ist die Zone zu) */
  stufe: number;
  schrumpft: boolean;
  /** Sekunden bis zum nächsten Wechsel (Schrumpfen beginnt / endet) */
  rest: number;
  /** Schaden je Sekunde draußen */
  schaden: number;
}

/** Kreise auswürfeln: jeder nächste liegt ganz im vorigen; die Mitte des Startkreises nahe der Altstadt */
export function ablaufWuerfeln(zufall: () => number, hoehe: (x: number, y: number) => number): AblaufInfo {
  const w0 = zufall() * Math.PI * 2, d0 = Math.sqrt(zufall()) * MITTE.streuung;
  const kreise: Kreis[] = [{ x: MITTE.x + Math.sin(w0) * d0, y: MITTE.y + Math.cos(w0) * d0, r: START_RADIUS }];
  for (const s of STUFEN) {
    const alt = kreise[kreise.length - 1];
    const spiel = Math.max(0, alt.r - s.r) * 0.85, w = zufall() * Math.PI * 2, d = Math.sqrt(zufall()) * spiel;
    kreise.push({ x: alt.x + Math.sin(w) * d, y: alt.y + Math.cos(w) * d, r: s.r });
  }
  // Flug quer durch den Startkreis, etwas neben der Mitte, damit nicht jede Runde gleich aussieht
  const k = kreise[0], kurs = zufall() * Math.PI * 2, quer = (zufall() - 0.5) * k.r * 0.8;
  const nx = Math.sin(kurs), ny = Math.cos(kurs), mx = k.x + ny * quer, my = k.y - nx * quer;
  const halb = Math.sqrt(Math.max(0, k.r * k.r - quer * quer)) + FLUG.ueberstand;
  const ax = mx - nx * halb, ay = my - ny * halb, bx = mx + nx * halb, by = my + ny * halb;
  let hoch = -Infinity;
  for (let i = 0; i <= 40; i++) hoch = Math.max(hoch, hoehe(ax + (bx - ax) * (i / 40), ay + (by - ay) * (i / 40)));
  const flug: Flug = { ax, ay, bx, by, z: hoch + FLUG.hoehe, tempo: FLUG.tempo, dauer: (2 * halb) / FLUG.tempo };
  return { kreise, flug };
}

/** Position des Flugzeugs zur Rundenzeit t (Sekunden seit Abflug), Anteil 0…1 der Strecke */
export function flugBei(f: Flug, t: number): { x: number; y: number; z: number; anteil: number; kurs: number } {
  const a = Math.max(0, Math.min(1, t / f.dauer));
  return { x: f.ax + (f.bx - f.ax) * a, y: f.ay + (f.by - f.ay) * a, z: f.z, anteil: a, kurs: Math.atan2(f.bx - f.ax, f.by - f.ay) };
}

/** Zone zur Rundenzeit t */
export function zoneBei(info: AblaufInfo, t: number): ZonenStand {
  const k = info.kreise;
  let s = 0, rest = t;
  for (; s < STUFEN.length; s++) {
    const st = STUFEN[s];
    if (rest < st.warten) {
      // Vor dem ersten Schrumpfen schadet die Zone nicht: Wer früh aus dem Flugzeug springt, landet oft außerhalb des Startkreises
      // und soll Zeit zum Hineinlaufen haben, statt schon beim Gleiten Leben zu verlieren (Probe 19.12.: 54 Leben weg bis zur Landung).
      return { x: k[s].x, y: k[s].y, r: k[s].r, naechster: k[s + 1], stufe: s, schrumpft: false, rest: st.warten - rest, schaden: s === 0 ? 0 : st.schaden };
    }
    rest -= st.warten;
    if (rest < st.schrumpfen) {
      const a = rest / st.schrumpfen;
      const x = k[s].x + (k[s + 1].x - k[s].x) * a, y = k[s].y + (k[s + 1].y - k[s].y) * a, r = k[s].r + (k[s + 1].r - k[s].r) * a;
      return { x, y, r, naechster: k[s + 1], stufe: s, schrumpft: true, rest: st.schrumpfen - rest, schaden: st.schaden };
    }
    rest -= st.schrumpfen;
  }
  const z = k[k.length - 1];
  return { x: z.x, y: z.y, r: z.r, naechster: null, stufe: STUFEN.length, schrumpft: false, rest: 0, schaden: STUFEN[STUFEN.length - 1].schaden };
}

export const draussen = (z: ZonenStand, x: number, y: number) => Math.hypot(x - z.x, y - z.y) > z.r;

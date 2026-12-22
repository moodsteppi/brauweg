// Was an einem Auto kaputt ist, fest aus seiner Nummer (gleich auf jedem Rechner). Zustand 4 = seit dem Ausbruch liegen geblieben:
// fünf Arten, damit keine zwei Wracks nebeneinander gleich aussehen. Zustand 3 = ausgebrannt.
import { delleVon } from '../../../../raid-kern/src/rammen.ts';
import { h2 } from '../umwelt/typen.ts';

export interface Schaden {
  /** Öffnung in rad */
  tuer: number; haube: number; klappe: number;
  /** Räder: fehlt/platt je Bit (vorn links, vorn rechts, hinten links, hinten rechts) */
  fehlt: number; platt: number;
  /** Scheiben: 1 Front gesprungen, 2 Front raus, 4 Seiten raus, 8 Heck raus */
  glas: number;
  /** eingedrückte Front/Flanke 0–1, Rost, Schmutz, Moos, verkohlt */
  delle: number; rost: number; schmutz: number; moos: number; kohle: number;
}
export const SCHEIBE = { GESPRUNGEN: 1, FRONT: 2, SEITE: 4, HECK: 8 };

export function schadenVon(id: number, zustand: number, befall: number): Schaden {
  const z = (n: number) => h2(id * 7 + n, id * 3 + 11 * n);
  // auch heile Wagen standen wochenlang draußen
  const s: Schaden = { tuer: 0, haube: 0, klappe: 0, fehlt: 0, platt: 0, glas: 0, delle: 0, rost: z(1) < 0.25 ? 0.12 : 0, schmutz: 0.3 + 0.45 * z(2), moos: Math.max(0, befall - 0.25) * 0.5, kohle: 0 };
  if (zustand === 3) return { ...s, tuer: z(3) < 0.5 ? 0.9 : 0, haube: 0.35 + 0.4 * z(4), platt: 15, glas: 14, delle: 0.8, rost: 0.5, schmutz: 0.6, moos: 0, kohle: 1 };
  if (zustand !== 4) return s;
  s.schmutz = 0.8 + 0.2 * z(5); s.rost = 0.3 + 0.35 * z(6); s.moos = Math.min(1, 0.2 + befall * 0.9);
  switch (Math.floor(z(7) * 5)) {
    case 0: s.platt = z(8) < 0.5 ? 15 : 5; s.glas = SCHEIBE.GESPRUNGEN; break; // plattgestanden
    case 1: s.fehlt = z(8) < 0.5 ? 1 : 9; s.platt = 6; s.tuer = 0.75 + 0.3 * z(9); break; // ausgeschlachtet, Rad weg, auf Steinen
    case 2: s.haube = 0.95; s.delle = 0.35; s.platt = 1; s.tuer = z(9) < 0.4 ? 0.5 : 0; break; // liegen geblieben, Haube offen
    case 3: s.delle = 1; s.glas = SCHEIBE.GESPRUNGEN | SCHEIBE.SEITE; s.haube = 0.22; s.platt = 2; break; // Unfall
    default: s.glas = SCHEIBE.SEITE | SCHEIBE.HECK | (z(9) < 0.5 ? SCHEIBE.FRONT : SCHEIBE.GESPRUNGEN); s.klappe = z(8) < 0.6 ? 0.9 : 0; s.tuer = 1.05; s.platt = 8; // geplündert
  }
  return s;
}

/** Was das Rammen an einem Wagen anrichtet, zusätzlich zu seinem Zustand: Scheiben, Haube, Klappe, platter Reifen. anteil = Lebenspunkte 0–1 */
export function rammSchaden(s: Schaden, dellen: number, anteil: number, id: number): Schaden {
  if (!dellen) return s;
  const d = (z: number) => delleVon(dellen, z), vorn = Math.max(d(0), (d(1) + d(7)) / 2), hinten = Math.max(d(4), (d(3) + d(5)) / 2), seite = Math.max(d(2), d(6)), z = (n: number) => h2(id * 7 + n, id * 3 + 11 * n); let glas = s.glas, platt = s.platt;
  if (vorn >= 5) glas |= SCHEIBE.FRONT; else if (vorn >= 3) glas |= SCHEIBE.GESPRUNGEN;
  if (seite >= 4) glas |= SCHEIBE.SEITE; if (hinten >= 4) glas |= SCHEIBE.HECK;
  // eingedrückte Ecken klemmen am Reifen
  [7, 1, 5, 3].forEach((q, i) => { if (d(q) >= 6) platt |= 1 << i; });
  return { ...s, glas, platt: platt & ~s.fehlt, haube: Math.max(s.haube, vorn >= 3 ? 0.08 + (vorn - 3) * 0.13 + z(21) * 0.1 : 0), klappe: Math.max(s.klappe, hinten >= 4 ? 0.12 + (hinten - 4) * 0.2 : 0), tuer: Math.max(s.tuer, d(6) >= 6 ? 0.3 + 0.3 * z(22) : 0), rost: s.rost, schmutz: Math.max(s.schmutz, Math.min(0.75, 0.35 + (1 - anteil) * 0.4)) };
}

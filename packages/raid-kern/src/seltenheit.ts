// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/seltenheit.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Seltenheit von Waffen (19.12., Robin: Battle Royale „richtig“ – Waffen in Stufen). Fünf Stufen, je Stufe etwas mehr Schaden,
// größeres Magazin, weniger Streuung, schnelleres Nachladen. Gemeinsamer Baustein für Raid und Battle Royale (royale-kern nutzt
// DINGE aus raid-kern; Stufe hängt am Ding bzw. am Inventarplatz, Grundwerte bleiben in DINGE).
import type { Waffe } from './kampf.js';

export interface Stufe { name: string; farbe: number; schaden: number; streuung: number; magazin: number; nachladen: number; gewicht: number }

export const STUFEN: readonly Stufe[] = [
  { name: 'Gewöhnlich', farbe: 0xb4b8bc, schaden: 1.0, streuung: 1.0, magazin: 1.0, nachladen: 1.0, gewicht: 50 },
  { name: 'Ungewöhnlich', farbe: 0x5ccf4a, schaden: 1.07, streuung: 0.9, magazin: 1.0, nachladen: 0.95, gewicht: 28 },
  { name: 'Selten', farbe: 0x3d9cff, schaden: 1.14, streuung: 0.8, magazin: 1.2, nachladen: 0.9, gewicht: 14 },
  { name: 'Episch', farbe: 0xb05cff, schaden: 1.22, streuung: 0.7, magazin: 1.25, nachladen: 0.85, gewicht: 6 },
  { name: 'Legendär', farbe: 0xffb02e, schaden: 1.32, streuung: 0.6, magazin: 1.4, nachladen: 0.8, gewicht: 2 },
];
export const MAX_STUFE = STUFEN.length - 1;

/** Waffenwerte einer Stufe (Grundwerte aus DINGE). Nahkampf: nur Schaden. */
export function mitStufe(w: Waffe, stufe = 0): Waffe {
  const s = STUFEN[Math.max(0, Math.min(MAX_STUFE, stufe | 0))];
  if (s === STUFEN[0]) return w;
  return { ...w, schaden: w.schaden * s.schaden, streuung: w.streuung * s.streuung,
    magazin: w.magazin > 0 && !w.festesMagazin ? Math.round(w.magazin * s.magazin) : w.magazin, nachladen: w.nachladen * s.nachladen };
}

/** Stufe würfeln; bonus verschiebt nach oben (0 = normal, 1 = gute Kiste, 2 = Boss-/Goldkiste – keine grauen mehr) */
export function stufeWuerfeln(zufall: () => number, bonus = 0): number {
  const g = STUFEN.map((s, k) => (k < bonus ? 0 : s.gewicht * (1 + bonus * 0.6 * k)));
  let r = zufall() * g.reduce((a, b) => a + b, 0);
  for (let k = 0; k < g.length; k++) { r -= g[k]; if (r < 0) return k; }
  return MAX_STUFE;
}

/** CSS-Farbe einer Stufe */
export const stufeCss = (stufe = 0) => '#' + STUFEN[Math.max(0, Math.min(MAX_STUFE, stufe | 0))].farbe.toString(16).padStart(6, '0');

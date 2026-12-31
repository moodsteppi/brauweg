/** Der Topf auf dem Herd, von oben: Darin dreht sich die Suppe mit, der Löffel rührt, und über dem Rand steht der Schaum. */
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';

export const TOPF: Ort = { x: 360, y: 206 }, RAND = 138;
const INNEN = 118, KREIS = 2 * Math.PI, SUPPE = '#dd9540';
/** So viele Stücke hat die Anzeige auf dem Rand. */
export const GLUT = 30;
/** Sechs Schaumberge über dem Rand, einer je Runde. */
export const SCHAUM = Array.from({ length: SPIEL.suppe.runden }, (_, i) => { const w = (i / SPIEL.suppe.runden) * KREIS - 0.9; return { x: TOPF.x + Math.cos(w) * 120, y: TOPF.y + Math.sin(w) * 114, dreh: (w * 180) / Math.PI + 90 }; });
/** Wo es blubbert. */
export const BLASEN = [[-60, -40, 13], [52, -30, 16], [-18, 46, 18], [44, 62, 11], [-72, 40, 10], [6, -72, 14]] as const;

export interface Suppenteile { flammen: Teil; einlage: Teil; blasen: Teil[]; glut: Teil[]; schaum: Teil[]; spritzer: Teil[]; loeffel: Teil }
export function baueSuppe(m: Modell): Suppenteile {
  const { x, y } = TOPF;
  m.stueck(() => {
    m.schatten(x + 12, y + 18, -60, 190, 186, 0.6);
    m.rund(x, y, -56, [[RAND - 8, 0], [RAND, 14], [RAND, 60], [RAND + 5, 63], [RAND + 5, 70], [INNEN + 4, 70], [INNEN, 64], [INNEN - 4, 30], [0, 30]], FARBE.terrakotta, { ecken: 34 });
    for (const s of [-1, 1]) { m.schlauch(`M${x + s * (RAND - 2)} ${y - 26}C${x + s * (RAND + 46)} ${y - 26} ${x + s * (RAND + 46)} ${y + 26} ${x + s * (RAND - 2)} ${y + 26}`, 10, '#8f3b2c', { z: -6, ecken: 12 }); }
  });
  m.stueck(() => { m.rund(x, y, -26, [[0, 0], [INNEN - 3, 0], [INNEN - 3, 22], [0, 22]], { farbe: SUPPE, linie: 0 }, { ecken: 34 }); });
  return {
    flammen: m.teil('flammen', () => { for (let i = 0; i < 20; i++) m.bei(0, 0, { dreh: i * 18 }, () => m.pappe(`M-13 ${-RAND + 6}Q-10 ${-RAND - 17} ${i % 2 ? -3 : 3} ${-RAND - 25}Q10 ${-RAND - 16} 13 ${-RAND + 6}Z`, { farbe: i % 2 ? '#f0a63c' : '#e8642f', licht: [0.4, 0.4] }, { z: -50, dick: 3, linie: 1.2 })); }),
    // Möhren, Erbsen, ein Lorbeerblatt und zwei Schlieren.
    einlage: m.teil('einlage', () => {
      m.strich('M-62 -14A64 64 0 0 1 20 -60M66 22A70 70 0 0 1 -22 66', '#f0bd74', 9, 0.8);
      for (const [a, b] of [[40, -52], [-74, 26], [18, 78], [-30, -78]] as const) { m.rund(a, b, -4, [[0, 0], [14, 0], [14, 9], [0, 9]], '#e0692f', { ecken: 14 }); m.rund(a, b, 5, [[0, 0], [6, 0], [6, 1], [0, 1]], { farbe: '#f3a15f', linie: 0 }, { ecken: 10 }); }
      for (const [a, b] of [[74, 10], [-46, 58], [-12, -52], [60, 56], [-84, -26], [-20, 30], [34, 22]] as const) m.kugel(a, b, 2, 8.5, FARBE.blattgruen, { ecken: 10 });
      m.pappe('M-70 -50Q-50 -72 -28 -50Q-50 -34 -70 -50Z', '#6f9650', { z: 6, dick: 4 }); m.strich('M-66 -50H-34', '#4d7034', 2.6, 6.8);
    }),
    blasen: BLASEN.map(([, , r]) => m.teil('blase', () => { m.kugel(0, 0, 0, r, { farbe: '#f5cf90', linie: 1.4 }, { rz: r * 0.8, ecken: 14 }); m.strich(`M${-r * 0.5} ${-r * 0.1}Q${-r * 0.45} ${-r * 0.5} ${-r * 0.05} ${-r * 0.55}`, { farbe: '#ffffff', licht: [0.4, 0.4] }, 3, r * 0.82); })),
    // Der Rand läuft voll, je hastiger man rührt. Hellblau und dunkel eingefasst: Rot sähe man auf dem roten Topf nicht.
    glut: Array.from({ length: GLUT }, (_, i) => m.teil('glut', () => { const a = (i / GLUT) * KREIS, b = ((i + 1.04) / GLUT) * KREIS, r = RAND - 7, p = (w: number): string => `${(Math.sin(w) * r).toFixed(1)} ${(-Math.cos(w) * r).toFixed(1)}`; const d = `M${p(a)}L${p((a + b) / 2)}L${p(b)}`; m.strich(d, FARBE.tinte, 20, 15.1, true); m.strich(d, { farbe: '#a9e2ff', licht: [0.75, 0.75] }, 13, 15.5, true); })),
    schaum: SCHAUM.map((_, i) => m.teil('schaum', () => { for (const [a, b, r] of [[-32, 2, 17], [-10, -9, 21], [15, -4, 19], [34, 4, 15], [2, 12, 16], [-20, 12, 13]] as const) m.kugel(a, b, 4 + (r % 5), r, FARBE.creme, { rz: r * 0.9, ecken: 12 }); m.strich(i % 2 ? 'M-16 -10Q-8 -20 0 -10' : 'M10 -8Q18 -16 24 -6', '#dcc394', 3.4, 26); })),
    spritzer: Array.from({ length: 7 }, () => m.teil('spritzer', () => { m.kugel(0, 0, 0, 9, { farbe: '#f0a94c', licht: [0.35, 0.35] }, { ry: 12, ecken: 10 }); })),
    // Ein Kochlöffel: Die Kelle steckt in der Suppe, der Stiel steht zum Alien hin heraus.
    loeffel: m.teil('loeffel', () => { m.bei(0, 0, { dreh: -48 }, () => { m.kugel(0, 0, 4, 18, '#c99a5f', { ry: 24, rz: 9 }); m.rund(0, 0, 10, [[0, 0], [11, 0], [11, 2], [0, 2]], { farbe: '#a97b43', linie: 0 }, { ecken: 16 }); }); m.schlauch('M8 7L74 66', (t) => 6 + 1.5 * t, '#c99a5f', { z: (t) => 6 + 84 * t, ecken: 10 }); m.schatten(10, 12, 0.5, 34, 34, 0.3); }),
  };
}

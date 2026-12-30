/** Vier Kippschalter auf einem Brett an der Wand, über jedem seine Birne. Ein Kabel hält sie zusammen: Wer hier drückt, trifft auch daneben. */
import { FARBE } from '../../farben';
import { baueBirne } from './kabel';
import type { Modell, Teil } from './modell';
import { eckig } from './pfad';

/** Mitte des ersten Schalters, Abstand zum nächsten, halbe Breite und Höhe eines Schalters, und wie weit darüber seine Birne hängt. */
export interface Leiste { x: number; y: number; je: number; b: number; h: number; birne: number }
export const QUER: Leiste = { x: 153, y: 232, je: 138, b: 52, h: 76, birne: 132 }, HOCH: Leiste = { x: 216, y: 236, je: 96, b: 42, h: 88, birne: 176 };
const AN = '#6fae4e';
/** So weit liegt der Hebel oben oder unten (Grad). */
export const KIPPT = 46;

export interface Schalterteile { hebel: { an: Teil; aus: Teil }[]; birnen: { an: Teil; aus: Teil }[] }
export function baueSchalter(m: Modell, hoch: boolean): Schalterteile {
  const l = hoch ? HOCH : QUER, ende = l.x + 3 * l.je, u = l.b - 6;
  m.stueck(() => {
    m.schatten(l.x + 1.5 * l.je + 14, l.y + 18, -14, 1.5 * l.je + 90, l.h + 40, 0.5, 'kasten');
    m.pappe(eckig(l.x - l.b - 22, l.y - l.h - 20, ende - l.x + 2 * l.b + 44, 2 * l.h + 40, 14), '#a4703f', { z: 0, dick: 14 });
    m.schlauch(`M${l.x} ${l.y}H${ende}`, 7, FARBE.senf, { z: 5 });
    for (let i = 0; i < 4; i++) m.schlauch(`M${l.x + i * l.je} ${l.y - l.h}V${l.y - l.birne + 36}`, 4.5, '#8d8296', { z: 4, ecken: 8 });
  });
  for (let i = 0; i < 4; i++) m.stueck(() => {
    const x = l.x + i * l.je;
    m.kasten(x, l.y, 0, 2 * l.b - 8, 2 * l.h, 14, FARBE.creme); m.schatten(x + 8, l.y + 12, 1, l.b + 6, l.h + 8, 0.36, 'kasten');
    for (const s of [-1, 1]) { m.rund(x, l.y + s * (l.h - 13), 13.5, [[0, 0], [6.5, 0], [6, 3], [0, 4]], '#c9d2d3', { ecken: 10 }); m.strich(`M${x - 4} ${l.y + s * (l.h - 13)}H${x + 4}`, FARBE.tinte, 1.8, 18); }
    // Oben ist an, unten ist aus; das steht auch auf dem Gehäuse.
    m.pappe(eckig(x - u + 8, l.y - l.h + 26, 2 * u - 16, 2 * l.h - 52, 14), '#d8c3a5', { z: 18, dick: 5 }); m.blatt(eckig(x - 11, l.y - 26, 22, 52, 11), FARBE.tinte, 19);
  });
  const hebel = (an: boolean): Teil => m.teil('hebel', () => {
    m.rund(0, 0, -6, [[8, 0], [9, 30], [11, 44]], '#c9d2d3', { ecken: 12 });
    m.kugel(0, 0, 50, 21, an ? { farbe: AN, licht: [0.2, 0.2] } : FARBE.terrakotta, { ecken: 16 });
  });
  const schild = (an: boolean): Teil => baueBirne(m, an, hoch ? 1 : 1.05);
  return { hebel: [0, 1, 2, 3].map(() => ({ an: hebel(true), aus: hebel(false) })), birnen: [0, 1, 2, 3].map(() => ({ an: schild(true), aus: schild(false) })) };
}

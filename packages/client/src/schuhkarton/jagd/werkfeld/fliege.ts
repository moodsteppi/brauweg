/** Eine Fliege vor dem Schirm der Stehlampe. Sie wirft ihren Schatten darauf; daran sieht man, wie nah sie ist. */
import { FARBE } from '../../farben';
import type { Modell, Teil } from './modell';
import { oval } from './pfad';

const RUMPF = '#59536b';
function leib(m: Modell): void {
  m.kugel(0, 7, 0, 15, RUMPF, { ry: 20, rz: 14 }); for (const y of [4, 13]) m.strich(`M-13 ${y - 3}Q0 ${y + 4} 13 ${y - 3}`, FARBE.creme, 3, 14.6);
  m.kugel(0, -14, 3, 12, RUMPF); for (const s of [-1, 1]) { m.kugel(s * 7, -18, 10, 7, FARBE.terrakotta, { ecken: 12 }); m.blatt(oval(s * 7 + 1, -19, 2.2), { farbe: FARBE.creme, licht: [0.3, 0.3] }, 17.6); m.strich(`M${s * 11} 2L${s * 24} 0L${s * 28} 8M${s * 12} 12L${s * 23} 15L${s * 25} 24`, FARBE.tinte, 2.6, -4); }
}
/** Ein Flügel, am Rücken angewachsen; `s` −1 links, 1 rechts. */
const fluegel = (m: Modell, s: number): void => m.bei(0, 0, { dreh: s * 28 }, () => m.pappe(`M${s * 2} -4C${s * 10} -22 ${s * 40} -24 ${s * 42} -8C${s * 42} 4 ${s * 14} 6 ${s * 2} -4Z`, { farbe: FARBE.creme, licht: [0.3, 0.3] }, { z: 12, dick: 2, linie: 1.5 }));

export interface Fliegenteile { leib: Teil; fluegel: Teil[]; tot: Teil; schatten: Teil; patsch: Teil }
export const baueFliege = (m: Modell): Fliegenteile => ({
  leib: m.teil('fliege', () => leib(m)), fluegel: [-1, 1].map((s) => m.teil('fluegel', () => fluegel(m, s))),
  tot: m.teil('tot', () => { leib(m); for (const s of [-1, 1]) fluegel(m, s); }),
  schatten: m.teil('schatten', () => m.schatten(0, 0, 0, 46, 42, 0.62)),
  patsch: m.teil('patsch', () => m.pappe('M0 -46L11 -19L40 -30L24 -4L48 14L18 17L14 46L-4 22L-30 40L-23 11L-50 2L-23 -12L-34 -38L-9 -22Z', { farbe: FARBE.senf, licht: [0.2, 0.2] }, { z: 4, dick: 6 })),
});

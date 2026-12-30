/** Neun Socken auf einem Laken am Boden und der Wäschekorb daneben. Farbe und Muster gehören zusammen; die Muster sind aufgenäht, jedes sieht schon im Umriss anders aus. */
import type { Muster, Socke } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { SPIELFARBE } from './farbe';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { alsPfad, eckig, istIn, linienAus, oval, streifenVon, type Punkt2 } from './pfad';

/** Quer oben fünf, unten vier auf Lücke; hochkant drei Reihen zu dreien. Der Punkt ist das Bündchen. */
export const QUER: readonly Ort[] = Array.from({ length: 9 }, (_, i) => (i < 5 ? { x: 96 + i * 126, y: 74 + Math.abs(i - 2) * -3 } : { x: 159 + (i - 5) * 126, y: 214 + Math.abs(i - 6.5) * -3 }));
const REIHEN = [-92, 74, 240] as const;
export const HOCH: readonly Ort[] = Array.from({ length: 9 }, (_, i) => ({ x: 232 + (i % 3) * 128, y: REIHEN[Math.floor(i / 3)]! }));
export const KORB_QUER: Ort = { x: 652, y: 304 }, KORB_HOCH: Ort = { x: 474, y: 440 };
/** Von der Mitte der Socke aus gezeichnet: Um sie dreht sie sich. */
const SOCKE = 'M-29 -56H17V4C17 12 24 18 34 24C48 32 44 54 26 54H-2C-20 54 -29 42 -29 26Z', VORN = 7;

function muster(m: Modell, was: Muster): void {
  const rand = linienAus(SOCKE)[0]!.punkte, hell = { farbe: FARBE.creme, licht: [0.1, 0.1] } as const, z = VORN + 0.7;
  const flicken = (p: readonly Punkt2[]): void => { const d = alsPfad(p); if (d) m.blatt(d, hell, z); };
  if (was === 'streifen') for (let x = -21; x < 40; x += 16) flicken(streifenVon(rand, 0, x, x + 7));
  if (was === 'ringel') for (let y = -36; y < 50; y += 18) flicken(streifenVon(rand, 1, y, y + 8));
  if (was === 'karo') for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) flicken(streifenVon(streifenVon(rand, 0, -29 + i * 13, -16 + i * 13), 1, -40 + j * 13, -27 + j * 13));
  if (was === 'punkte') for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { const x = -19 + i * 13, y = -33 + j * 14; if ((i + j) % 2 === 0 && [[-7, 0], [7, 0], [0, -7], [0, 7]].every(([a, b]) => istIn(rand, x + a!, y + b!))) m.blatt(oval(x, y, 5.6), hell, z); }
  if (was === 'sterne') for (const [x, y] of [[-14, -28], [5, -14], [-14, 4], [4, 22], [-12, 36], [26, 38]] as const) m.blatt(`M${Array.from({ length: 10 }, (_, k) => { const w = (k * Math.PI) / 5, r = k % 2 ? 4.4 : 10.5; return `${(x + Math.sin(w) * r).toFixed(1)} ${(y - Math.cos(w) * r).toFixed(1)}`; }).join('L')}Z`, hell, z);
}

export interface Sockenteile { socken: Teil[]; schein: Teil; augen: Teil }
export function baueSocken(m: Modell, socken: readonly Socke[], hoch: boolean): Sockenteile {
  const korb = hoch ? KORB_HOCH : KORB_QUER, [x, y, b, h] = hoch ? [160, -128, 404, 500] : [18, -6, 672, 344];
  m.stueck(() => {
    // Das Laken; darauf sieht man jede Socke, und was sonst am Boden liegt, stört nicht.
    m.schatten(x + b / 2 + 8, y + h / 2 + 10, -3, b * 0.6, h * 0.6, 0.4, 'kasten');
    m.pappe(eckig(x, y, b, h, 16), '#dbe7e6', { z: 0, dick: 4 }); m.strich(eckig(x + 13, y + 13, b - 26, h - 26, 8), '#9dbfc4', 4, 1);
    for (let i = 1; i < 6; i++) m.strich(`M${x + 24} ${y + (i * h) / 6}H${x + b - 24}`, '#cbdcdc', 3, 0.8);
  });
  m.stueck(() => {
    // Ein geflochtener Korb, von oben gesehen.
    m.schatten(korb.x + 8, korb.y + 10, 2, 78, 70, 0.5);
    m.rund(korb.x, korb.y, 1, [[44, 0], [58, 44], [60, 52], [52, 52], [40, 8], [0, 6]], '#d6a868', { ecken: 20 });
    m.rund(korb.x, korb.y, 48, [[50, 0], [62, 0], [62, 9], [50, 9]], '#b98548', { ecken: 20 });
    for (let i = 0; i < 20; i++) { const w = (i * Math.PI) / 10; m.strich(`M${korb.x + Math.cos(w) * 51} ${korb.y + Math.sin(w) * 51}L${korb.x + Math.cos(w + 0.12) * 61} ${korb.y + Math.sin(w + 0.12) * 61}`, FARBE.tinte, 2, 58); }
  });
  return {
    socken: m.teile('socke', socken, (s) => {
      m.pappe(SOCKE, SPIELFARBE[s.farbe], { z: VORN, dick: 11 }); muster(m, s.muster);
      // Ferse und Bündchen tragen auf.
      m.kasten(-6, -56, -6, 54, 17, 17, FARBE.creme); m.strich('M-20 -61V-51M-11 -61V-51M-2 -61V-51M7 -61V-51', '#d9c7a0', 3, 11.6);
      m.schatten(7, 9, -4.5, 44, 66, 0.34);
    }),
    schein: m.teil('wahl', () => { m.schein(4, 0, 1, 132, 160, '#fff2a8', 1); m.strich(SOCKE, { farbe: '#fff6cf', licht: [0.5, 0.5] }, 17, 2); }),
    augen: m.teil('augen', () => {
      for (const s of [-1, 1]) { m.rund(-6 + s * 12, -22, VORN, [[0, 0], [9.5, 0], [8, 5], [0, 6]], '#ffffff', { ecken: 14 }); m.blatt(oval(-5 + s * 12, -20, 3.8), FARBE.tinte, VORN + 7); }
      m.strich('M-16 0Q-6 -9 4 0', FARBE.creme, 9, VORN + 1.4); m.strich('M-16 0Q-6 -9 4 0', FARBE.tinte, 4, VORN + 2);
    }),
  };
}

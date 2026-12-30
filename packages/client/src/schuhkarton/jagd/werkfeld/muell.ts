/** Die beiden Tonnen auf dem Küchenboden und was hineinsoll. Glas ist eine runde Kuppel mit Loch, Papier ein eckiger Kasten mit Schlitz: Sie unterscheiden sich schon im Umriss. */
import type { Abfall, Sorte } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { bauePfeil } from './hand';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig } from './pfad';

/** Mitte der Tonnen auf dem Boden, ihre Größe, die Stelle des Stücks. */
export interface Hofmass { links: number; rechts: number; boden: number; s: number; stueck: Ort; gross: number; ruht: Ort }
export const QUER: Hofmass = { links: 130, rechts: 590, boden: 338, s: 1, stueck: { x: 360, y: 196 }, gross: 1.12, ruht: { x: 470, y: 400 } };
export const HOCH: Hofmass = { links: 254, rechts: 466, boden: 398, s: 0.94, stueck: { x: 360, y: 22 }, gross: 1.12, ruht: { x: 470, y: 470 } };
const PAPIER = '#fbf4df', GLAS = { farbe: '#a3d6cd', licht: [0.16, 0.16] } as const, GLANZ = { farbe: '#ffffff', licht: [0.4, 0.4] } as const;

function tonne(m: Modell, sorte: Sorte): void {
  m.schatten(10, -4, -52, 118, 40, 0.5);
  if (sorte === 'glas') {
    m.gedreht(0, 0, 0, [[82, 0], [92, 96], [93, 118], [86, 158], [66, 194], [36, 218], [0, 226]], FARBE.blaugrau, { ecken: 22, flach: 0.62 });
    m.gedreht(0, -86, 0, [[95, 0], [97, 4], [97, 16], [95, 20]], '#48798a', { ecken: 22, flach: 0.62 });
    m.rund(0, -166, 34, [[32, 0], [32, 26], [25, 26], [25, 14], [0, 14]], '#48798a'); m.rund(0, -166, 48, [[0, 0], [25, 0], [25, 1], [0, 1]], '#1d1a24');
  } else {
    m.kasten(0, -94, -54, 172, 188, 108, FARBE.senf); m.kasten(0, -196, -62, 200, 36, 124, '#b98525');
    m.blatt(eckig(-64, -204, 128, 15, 4), '#1d1a24', 62.6);
  }
  // Das Schild sagt es noch einmal.
  m.rund(0, -54, 50, [[0, 0], [46, 0], [46, 8], [0, 8]], FARBE.creme);
  if (sorte === 'glas') m.pappe('M-7 -90H7V-73Q17 -66 17 -56V-30Q17 -24 11 -24H-11Q-17 -24 -17 -30V-56Q-17 -66 -7 -73Z', GLAS, { z: 62, dick: 5 });
  else { m.pappe('M-22 -88H10L24 -74V-22H-22Z', '#ffffff', { z: 62, dick: 5 }); m.strich('M-12 -62H14M-12 -50H14M-12 -38H14', FARBE.tinte, 3.4, 63); }
}

/** Ein Stück Müll, rund 110 Einheiten hoch oder breit, Mitte bei (0, 0). */
function abfall(m: Modell, { sorte, form }: Abfall): void {
  if (sorte === 'glas') {
    if (form === 0) {
      m.gedreht(0, 60, 0, [[26, 0], [30, 5], [30, 62], [26, 78], [14, 94], [13, 116]], GLAS); m.gedreht(0, -52, 0, [[17, 0], [17, 14], [14, 17], [0, 17]], FARBE.senf);
      m.gedreht(0, 44, 0, [[31.5, 0], [31.5, 28]], FARBE.creme); m.strich('M-13 30H9', FARBE.tinte, 3, 30.5); m.strich('M-14 4Q-14 -8 -8 -18', GLANZ, 6, 28);
    } else if (form === 1) {
      m.gedreht(0, 58, 0, [[40, 0], [46, 7], [46, 78], [39, 92]], GLAS); m.gedreht(0, -34, 0, [[43, 0], [43, 20], [40, 23], [0, 23]], FARBE.terrakotta);
      m.strich('M-20 40V-14', GLANZ, 7, 43.5); m.strich('M12 20Q20 8 20 -6', GLANZ, 4, 43);
    } else {
      m.gedreht(0, 56, 0, [[28, 0], [27, 5], [8, 10], [6, 16], [6, 44], [22, 58], [33, 82], [35, 112], [31, 112], [28, 84]], GLAS);
      m.strich('M-18 -40Q-18 -26 -10 -14', GLANZ, 6, 30); m.strich('M16 -54L6 -38L17 -28L8 -14', FARBE.tinte, 3, 32);
    }
  } else if (form === 0) m.bei(0, 0, { dreh: -6 }, () => {
    // Eine gefaltete Zeitung, ein paar Lagen dick.
    for (const [i, x] of [[0, 5], [1, 2], [2, 0]] as const) m.pappe(`M${-50 + x} ${-46 + x}H${42 + x}V${50 + x}H${-50 + x}Z`, i === 2 ? PAPIER : '#e6dabb', { z: i * 6 - 4, dick: 5 });
    m.blatt('M-41 -36H33V-19H-41Z', FARBE.tinte, 9); m.blatt('M4 -8H33V18H4Z', FARBE.blaugrau, 9); m.strich('M-40 -6H-6M-40 6H-6M-40 18H-6M-40 32H32', FARBE.tinte, 3.6, 9);
  });
  else if (form === 1) {
    m.kugel(0, 0, 0, 50, PAPIER, { ry: 48, rz: 38, ecken: 7 });
    m.strich('M-30 -28L-10 -10L-38 8M-10 -10L20 -34M-10 -10L10 14L38 12M10 14L-4 40M10 14L24 -8M-14 20L-28 32', FARBE.tinte, 2.8, 38);
  } else {
    m.pappe('M-54 -37H54V41H-54Z', PAPIER, { z: 6, dick: 10 }); m.strich('M-52 39L-14 2M52 39L14 2', FARBE.tinte, 3, 7);
    m.pappe('M-54 -37H54L0 14Z', '#f3e7c6', { z: 10, dick: 3 }); m.rund(0, 8, 10, [[0, 0], [12, 0], [11, 5], [0, 6]], FARBE.terrakotta, { ecken: 12 });
  }
}

export interface Muellteile { glas: Teil; papier: Teil; stuecke: Teil[]; pfeile: Teil[] }
/** Säcke hinter den Tonnen: Der Müll quillt über. Sie stehen vor den beiden Tonnen des Hauses, denn die tauschen nicht mit. Mitte, halbe Breite, halbe Höhe. */
const SAECKE = { quer: [[150, 74, 128, 110], [366, 92, 122, 104], [-44, 210, 104, 116]], hoch: [[206, 66, 122, 128], [452, 84, 128, 120], [330, 190, 104, 100]] } as const;
export function baueMuell(m: Modell, stuecke: readonly Abfall[], hoch: boolean): Muellteile {
  m.stueck(() => {
    SAECKE[hoch ? 'hoch' : 'quer'].forEach(([x, y, b, h], i) => {
      const ton = ['#4b4757', '#565266', '#423f4d'][i]!, z = -190 + i * 34;
      m.gedreht(x, y + h, z, [[b * 0.7, 0], [b * 0.96, h * 0.4], [b, h * 0.85], [b * 0.84, h * 1.35], [b * 0.42, h * 1.75], [b * 0.12, h * 1.92], [b * 0.17, h * 2.02], [b * 0.3, h * 2.16]], ton, { ecken: 11, flach: 0.55 });
      m.strich(`M${x - b * 0.5} ${y - h * 0.2}Q${x - b * 0.3} ${y - h * 0.5} ${x - b * 0.1} ${y - h * 0.62}M${x + b * 0.34} ${y - h * 0.45}Q${x + b * 0.5} ${y - h * 0.2} ${x + b * 0.52} ${y + h * 0.1}`, '#777288', 5, z + b * 0.56);
    });
  });
  return {
    glas: m.teil('tonne', () => tonne(m, 'glas')), papier: m.teil('tonne', () => tonne(m, 'papier')),
    stuecke: m.teile('abfall', stuecke, (was) => abfall(m, was)), pfeile: [0, 1].map(() => bauePfeil(m)),
  };
}

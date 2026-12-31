/** Die Schleuder am Boden, der Napf und die Katze dahinter. Gebaut für „geradeaus ist oben“; quer liegt die Bahn um eine Vierteldrehung im Uhrzeigersinn. */

import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';

/** Wo die Schleuder steht, wie weit es bis zu einem Napf mit `weite` 1 ist, und wo die Katze neben ihm sitzt. */
export interface Bahn { fuss: Ort; lang: number; sitzt: Ort; katze: number; ruht: Ort }
export const QUER: Bahn = { fuss: { x: 226, y: 200 }, lang: 370, sitzt: { x: 66, y: 22 }, katze: 0.86, ruht: { x: 96, y: 420 } };
export const HOCH: Bahn = { fuss: { x: 360, y: 252 }, lang: 262, sitzt: { x: 0, y: -16 }, katze: 0.72, ruht: { x: 470, y: 470 } };
export const TASCHE = -8;
/** Ort auf der Bahn, so weit von der Schleuder in dieser Richtung. */
export const vor = (w: number, weit: number): Ort => ({ x: Math.sin(w) * weit, y: TASCHE - Math.cos(w) * weit });
/** Der Napf ist mit diesem Halbmesser gebaut. */
export const NAPF = 40;
/** Hier oben sitzt die Tasche des Gummis und das Fischchen darin. */
export const GABEL = 30;

const FELL = '#e39a4a', HOLZ = '#8d5a34';
function fisch(m: Modell): void {
  m.kugel(0, -4, 0, 12.5, '#7fb7c4', { ry: 22, rz: 9, ecken: 14 }); m.pappe('M0 12L14 29H-14Z', '#7fb7c4', { z: 3, dick: 6 });
  m.blatt('M-6.5 -14A2.8 2.8 0 1 1 -0.9 -14A2.8 2.8 0 1 1 -6.5 -14Z', FARBE.tinte, 9); m.strich('M-8 -3Q0 2 8 -3M-6 6Q0 10 6 6', FARBE.tinte, 2.2, 9.4);
}
export interface Katzenteile { katze: Teil; kopf: Teil; blick: { offen: Teil; zu: Teil }; brauen: Teil; schwanz: Teil; napf: Teil; ziel: Teil; drin: Teil; fisch: Teil; fliegt: Teil; schatten: Teil; linie: Teil; gummi: Teil[]; tasche: Teil; pfeil: Teil }
export function baueKatze(m: Modell, hoch: boolean): Katzenteile {
  const { fuss, lang } = hoch ? HOCH : QUER, dreh = hoch ? 0 : 90;
  m.stueck(() => m.bei(fuss.x, fuss.y, { dreh }, () => {
    // Die Schleuder steht auf einer eigenen Matte; auf der Zeitung, die hier liegt, ginge sie unter.
    m.pappe('M-92 -62Q0 -78 92 -62L84 112Q0 124 -84 112Z', '#4f7a69', { z: 1, dick: 2 }); m.pappe('M-78 -48Q0 -62 78 -48L71 98Q0 109 -71 98Z', '#86ad8f', { z: 1.6, dick: 2, linie: 0 });
    // Der Läufer ist der Fächer, in dem der Napf stehen kann.
    for (const [k, innen, ton, z] of [[1.24, 0.5, '#4f7a69', 1], [1.13, 0.6, '#86ad8f', 1.6]] as const) {
      const p = (w: number, r: number): string => { const o = vor(w, r); return `${o.x.toFixed(1)} ${o.y.toFixed(1)}`; };
      m.pappe(`M${p(-0.62, lang * k)}A${lang * k} ${lang * k} 0 0 1 ${p(0.62, lang * k)}L${p(0.62, lang * innen)}A${lang * innen} ${lang * innen} 0 0 0 ${p(-0.62, lang * innen)}Z`, ton, { z, dick: 2, linie: z > 1.2 ? 0 : 1.6 });
    }
    for (const r of [0.74, 0.88, 1.02]) { const a = vor(-0.56, lang * r), b = vor(0.56, lang * r); m.strich(`M${a.x} ${a.y}A${lang * r} ${lang * r} 0 0 1 ${b.x} ${b.y}`, '#a3c3a8', 5, 2); }
  }));
  m.stueck(() => m.bei(fuss.x, fuss.y, { dreh }, () => {
    m.schattenlang('M8 90V26C-28 14 -34 -4 -32 -30M8 26C44 14 48 -4 46 -30', 2.4, 26, 0.14);
    // Die Gabel, aus einem Ast geschnitzt; sie steht ein Stück über dem Boden.
    m.schlauch('M0 96V20', (t) => 14 - 2 * t, HOLZ, { z: GABEL - 14, ecken: 12 }); m.schlauch('M0 22C-34 14 -40 -8 -38 -36', 11, HOLZ, { z: GABEL - 12, ecken: 12 }); m.schlauch('M0 22C34 14 40 -8 38 -36', 11, HOLZ, { z: GABEL - 12, ecken: 12 }); m.kugel(0, 22, GABEL - 12, 14, HOLZ);
    for (const y of [38, 50, 62]) m.schlauch(`M0 ${y - 3}V${y + 3}`, 14.6, FARBE.creme, { z: GABEL - 14, ecken: 12 });
    for (const x of [-38, 38]) m.schlauch(`M${x} -38V-26`, 13.5, FARBE.senf, { z: GABEL - 12, ecken: 12 });
  }));
  const r = NAPF;
  return {
    // Sie liegt hinter dem Napf auf der Lauer: Rumpf, Pfoten, und der Kopf für sich, damit er kauen kann.
    katze: m.teil('katze', () => {
      m.schatten(6, -8, 1.5, 64, 60, 0.4); m.kugel(0, -34, 16, 46, FELL, { ry: 50, rz: 24 }); m.kugel(0, -22, 26, 26, FARBE.creme, { ry: 30, rz: 16 });
      for (const s of [-1, 1]) { m.kugel(s * 24, 12, 14, 13, FELL, { ry: 17, rz: 12 }); m.strich(`M${s * 24 - 4} 20V27M${s * 24 + 4} 20V27`, FARBE.tinte, 2.4, 24); }
      for (const s of [-1, 1]) m.strich(`M${s * 44} -44L${s * 30} -40M${s * 45} -30L${s * 31} -28`, '#a9632a', 6, 34);
    }),
    schwanz: m.teil('schwanz', () => m.schlauch('M0 0Q40 -4 44 -40Q46 -58 34 -66', (t) => 9 - 2 * t, FELL, { z: 12, ecken: 10 })),
    kopf: m.teil('kopf', () => {
      m.kugel(0, 0, 0, 42, FELL, { ry: 34, rz: 28, ecken: 18 });
      for (const s of [-1, 1]) { m.pappe(`M${s * 40} -14L${s * 39} -52L${s * 12} -32Z`, FELL, { z: 8, dick: 12 }); m.blatt(`M${s * 34} -24L${s * 34} -42L${s * 20} -32Z`, '#f3b9a8', 8.8); m.strich(`M${s * 46} 4L${s * 25} 6M${s * 45} 14L${s * 24} 11`, FARBE.creme, 2.6, 27); }
      m.strich('M-8 -31V-18M0 -33V-15M8 -31V-18', '#a9632a', 5, 25); m.kugel(0, 12, 20, 15, FARBE.creme, { ry: 11, rz: 10 }); m.pappe('M-6 4H6L0 11Z', '#c2604f', { z: 33, dick: 4, linie: 1.2 }); m.strich('M0 11Q-5 19 -12 14M0 11Q5 19 12 14', FARBE.tinte, 2.8, 31.5);
    }),
    blick: {
      offen: m.teil('blick', () => { for (const s of [-1, 1]) { m.rund(s * 18, -6, 22, [[0, 0], [10, 0], [8.5, 5], [0, 6.5]], '#ffffff', { ecken: 14 }); m.rund(s * 17, -3, 27.6, [[0, 0], [5, 0], [4, 2], [0, 2.4]], { farbe: FARBE.tinte, linie: 0 }, { ecken: 12 }); } }),
      zu: m.teil('blick', () => m.strich('M-27 -4Q-18 -15 -9 -4M9 -4Q18 -15 27 -4', FARBE.tinte, 4.6, 29)),
    },
    brauen: m.teil('brauen', () => m.strich('M-31 -22L-9 -14M31 -22L9 -14', FARBE.tinte, 5.5, 31)),
    napf: m.teil('napf', () => { m.schatten(6, 8, 1.4, r * 1.45, r * 1.4, 0.45); m.rund(0, 0, 0, [[r * 0.98, 0], [r, 5], [r * 0.93, 18], [r * 0.8, 18], [r * 0.7, 6], [0, 6]], FARBE.terrakotta); m.rund(0, 0, 6, [[0, 0], [r * 0.68, 0], [r * 0.68, 0.5], [0, 0.5]], { farbe: '#7d3529', linie: 0 }); }),
    // Eine Zielscheibe, solange nichts drin ist.
    ziel: m.teil('ziel', () => { m.strich(`M0 ${-r * 0.44}A${r * 0.44} ${r * 0.44} 0 1 1 0 ${r * 0.44}A${r * 0.44} ${r * 0.44} 0 1 1 0 ${-r * 0.44}Z`, { farbe: FARBE.creme, licht: [0.3, 0.3] }, 5, 8); m.rund(0, 0, 7, [[0, 0], [6, 0], [6, 1.5], [0, 1.5]], { farbe: FARBE.creme, licht: [0.3, 0.3], linie: 0 }); }),
    drin: m.teil('fisch', () => fisch(m)), fisch: m.teil('fisch', () => fisch(m)), fliegt: m.teil('fisch', () => fisch(m)), schatten: m.teil('schatten', () => m.schatten(0, 0, 3, 24, 30, 0.6)),
    linie: m.teil('linie', () => { for (let i = 0; i < 6; i++) m.kugel(0, -52 - i * ((lang * 0.5 - 52) / 5), 0, 8 - i * 0.7, { farbe: FARBE.creme, licht: [0.3, 0.3], linie: 1.4 }, { ecken: 10 }); }),
    // Zwei Stränge, je 10 Einheiten lang gebaut, und das Leder dazwischen.
    gummi: [0, 1].map(() => m.teil('gummi', () => m.schlauch('M-5 0H5', 4.6, FARBE.pflaume, { ecken: 8 }))),
    tasche: m.teil('tasche', () => m.schlauch('M-18 4Q-14 24 0 25Q14 24 18 4', 5.5, FARBE.pflaume, { ecken: 8 })),
    pfeil: m.teil('pfeil', () => m.pappe('M-9 -14V6H-22L0 30L22 6H9V-14Z', { farbe: FARBE.creme, licht: [0.2, 0.2] }, { z: 4, dick: 7 })),
  };
}

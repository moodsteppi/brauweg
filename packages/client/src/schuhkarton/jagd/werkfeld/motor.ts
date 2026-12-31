/** Fünf dicke Stecker auf einem Brett vor der offenen Motorplatte des Raumschiffs. Von unten kommen ihre Kabel herauf. Wer gerade Funken sprüht, sieht man auch ohne Farben: Es zackt rundherum. */
import { FARBE } from '../../farben';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig } from './pfad';

/** Wo die Stecker sitzen, wie weit neben der Mitte ein Finger noch zählt und wie tief ein gezogener am Kabel hängt. */
export interface Steckbrett { stecker: readonly Ort[]; kabel: readonly number[]; nahX: number; nahY: number; haengt: number; unten: number; ruht: Ort }
const REIHE = [0, 1, 2, 3, 4];
export const QUER: Steckbrett = { stecker: REIHE.map((i) => ({ x: 104 + i * 128, y: 162 })), kabel: REIHE.map((i) => 104 + i * 128), nahX: 63, nahY: 92, haengt: 132, unten: 384, ruht: { x: 424, y: 330 } };
/** Hochkant zwei oben, drei unten; die Kabel der oberen laufen zwischen den unteren hindurch. */
export const HOCH: Steckbrett = {
  stecker: [{ x: 270, y: -12 }, { x: 450, y: -12 }, { x: 220, y: 200 }, { x: 360, y: 200 }, { x: 500, y: 200 }], kabel: [290, 430, 220, 360, 500], nahX: 68, nahY: 88, haengt: 104, unten: 478, ruht: { x: 392, y: 400 },
};
export const STECKERFARBE = ['#d9785f', '#ffd23f', '#6fd6d0', '#e58fb4', '#cfe7a0'] as const;
const STAHL = '#c9d2d3', BRETT = '#8d7fa6', GLIEDER = 9;
/** So hoch über dem Brett sitzt ein Stecker, und so weit darüber sein Lämpchen. */
const VORN = 10;
export const LAEMPCHEN = 72;

/** Ein Kranz aus Zacken; zwei verschiedene wechseln sich ab. */
const zacken = (versatz: number): string => Array.from({ length: 7 }, (_, i) => {
  const w = ((i + versatz) / 7) * 2 * Math.PI, um = (r: number, v: number): string => `${(Math.cos(w + v) * r).toFixed(1)} ${(Math.sin(w + v) * r).toFixed(1)}`, lang = (i + (versatz > 0 ? 1 : 0)) % 2 ? 66 : 80;
  return `M${um(42, 0)}L${um(52, 0.16)}L${um(56, -0.1)}L${um(lang, 0.05)}`;
}).join('');

export interface Motorteile { steckt: Teil[]; haengt: Teil[]; kabel: Teil[][]; funken: Teil[][]; lampen: { funkt: Teil; ruht: Teil; aus: Teil }[] }
export function baueMotorbrett(m: Modell, hoch: boolean): Motorteile {
  const l = hoch ? HOCH : QUER, [x0, y0, b, h] = hoch ? [168, -118, 384, 406] : [36, 54, 648, 190];
  m.stueck(() => {
    m.schatten(x0 + b / 2 + 10, y0 + h / 2 + 18, -16, b * 0.6, h * 0.66, 0.5, 'kasten');
    m.pappe(eckig(x0, y0, b, h, 16), BRETT, { z: 0, dick: 16 });
    for (const [x, y] of [[x0 + 16, y0 + 16], [x0 + b - 16, y0 + 16], [x0 + 16, y0 + h - 16], [x0 + b - 16, y0 + h - 16]] as const) { m.rund(x, y, 0, [[0, 0], [7, 0], [6, 4], [0, 5]], STAHL, { ecken: 10 }); m.strich(`M${x - 4} ${y - 3}L${x + 4} ${y + 3}`, FARBE.tinte, 1.8, 6); }
  });
  l.stecker.forEach(({ x, y }, i) => m.stueck(() => {
    // Die Buchse: ein Ring in der Farbe des Steckers und zwei Löcher darin.
    m.rund(x, y, 0, [[0, 0], [44, 0], [43, 7], [36, 9], [34, 5], [0, 5]], STECKERFARBE[i]!, { ecken: 22 });
    for (const s of [-1, 1]) m.blatt(eckig(x + s * 12 - 4, y - 11, 8, 22, 3), FARBE.tinte, 6.2);
  }));
  const steckt = m.teile('stecker', REIHE, (i) => {
    m.schatten(5, 9, 1, 84, 84, 0.4);
    m.rund(0, 0, 0, [[30, 0], [34, 4], [34, 22], [29, 30], [22, 33], [0, 34]], STECKERFARBE[i]!, { ecken: 20 });
    // Quer darüber der Griff, unten geht das Kabel hinaus.
    m.schlauch('M0 6V44', (t) => 13 - 5 * t, STECKERFARBE[i]!, { z: 14, ecken: 10 });
    m.kasten(0, 0, 30, 46, 15, 20, FARBE.creme);
  });
  // Herausgezogen sieht man seine zwei Stifte. Er hängt kopfüber an seinem Kabel.
  const haengt = m.teile('gezogen', REIHE, (i) => {
    m.schlauch('M0 -34V-8', (t) => 8 + 6 * t, STECKERFARBE[i]!, { ecken: 12 });
    m.schlauch('M0 -10V14', 24, STECKERFARBE[i]!, { ecken: 14 });
    m.schlauch('M0 14V20', 21, FARBE.creme, { ecken: 14 });
    for (const s of [-1, 1]) m.schlauch(`M${s * 9} 20V40`, 4, '#e0a93a', { ecken: 8 });
  });
  const kabel = REIHE.map((i) => m.teile('glied', Array.from({ length: GLIEDER }), () => m.schlauch('M-5 0H5', 7.5, STECKERFARBE[i]!, { ecken: 9 })));
  const funken = REIHE.map(() => [0, 0.5].map((v) => m.teil('funken', () => { m.schein(0, 0, 0, 190, 190, '#ffe08a', 0.75); m.strich(zacken(v), { farbe: '#fff3b0', licht: [0.6, 0.6] }, 6, 6); })));
  const lampe = (farbe: string, an: boolean): Teil => m.teil('lampe', () => { if (an) m.schein(0, 0, 12, 60, 60, farbe, 0.85); m.kugel(0, 0, 4, 11, an ? { farbe, licht: [0.5, 0.5] } : farbe, { ecken: 12 }); });
  const lampen = REIHE.map(() => ({
    funkt: lampe('#ff6b4a', true),
    ruht: m.teil('lampe', () => { m.schein(0, 0, 12, 76, 76, '#a6e07a', 0.95); m.kugel(0, 0, 4, 13, { farbe: '#a6e07a', licht: [0.5, 0.5] }); m.strich('M-6 0L-1 6L7 -5', FARBE.tinte, 4, 19); }),
    aus: lampe('#5f566f', false),
  }));
  return { steckt, haengt, kabel, funken, lampen };
}
export const HOEHE = VORN;

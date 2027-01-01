/** Der offene Sicherungskasten: links vier Klemmen mit losen Kabeln, rechts vier Buchsen, dazwischen eine Birne. Welches Kabel wohin gehört, sagt die Form auf beiden Seiten. */
import type { Form, Kabelende } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { SPIELFARBE } from './farbe';
import type { Ort } from './lage';
import type { Modell, Teil } from './modell';
import { eckig } from './pfad';

/** Wo die Enden sitzen und wie weit neben der Mitte es noch greift oder steckt: Ziele von 150 × 70, hochkant 150 × 96. */
export interface Kastenmass { links: number; rechts: number; oben: number; je: number; nahX: number; nahY: number; birne: Ort; ruht: Ort }
export const QUER: Kastenmass = { links: 176, rechts: 544, oben: 100, je: 70, nahX: 75, nahY: 35, birne: { x: 360, y: 104 }, ruht: { x: 372, y: 326 } };
export const HOCH: Kastenmass = { links: 232, rechts: 462, oben: 50, je: 100, nahX: 75, nahY: 48, birne: { x: 360, y: -46 }, ruht: { x: 372, y: 430 } };

const FORM: Record<Form, string> = {
  kreis: 'M0 -15A15 15 0 1 1 0 15A15 15 0 1 1 0 -15Z', dreieck: 'M0 -17L18 14H-18Z', quadrat: 'M-14 -14H14V14H-14Z',
  stern: 'M0 -19L5.6 -6.5L19 -5.6L8.6 3.2L12 16.5L0 9.4L-12 16.5L-8.6 3.2L-19 -5.6L-5.6 -6.5Z',
};
const BLECH = '#8b9a92', STAHL = '#c9d2d3';
/** So viele Glieder hat ein Kabel, und so weit steht der Stecker von Klemme und Buchse. */
const GLIEDER = 14;
export const RUHE = 62, STECKT = -44;

/** Eine Birne in ihrer Fassung, Mitte des Glases bei (x, y). */
export function baueBirne(m: Modell, an: boolean, s = 1): Teil {
  return m.teil('birne', () => m.bei(0, 0, { s }, () => {
    if (an) { m.schein(0, 0, 4, 190, 190, '#ffd76a', 0.85); for (let i = 0; i < 8; i++) { const w = (i * Math.PI) / 4 + 0.39, c = Math.cos(w), n = Math.sin(w); if (n > 0.8) continue; m.strich(`M${c * 40} ${n * 40}L${c * 54} ${n * 54}`, { farbe: '#ffe08a', licht: [0.5, 0.5] }, 6, 10); } }
    m.gedreht(0, 40, 14, [[13, 0], [13, 6], [11, 8], [13, 11], [11, 14], [13, 17]], STAHL, { ecken: 12 });
    m.gedreht(0, 24, 14, [[11, 0], [15, 6], [25, 20], [27, 32], [20, 45], [8, 51], [0, 52]], an ? { farbe: '#ffe48a', licht: [0.5, 0.5] } : '#a49fae', { ecken: 16 });
    m.strich('M-8 14L-4 -4L0 5L4 -4L8 14', an ? FARBE.terrakotta : FARBE.tinte, 3, 42);
  }));
}

export interface Kabelteile { kabel: Teil[][]; stecker: Teil[]; lampen: { an: Teil; aus: Teil }[]; birne: { an: Teil; aus: Teil } }
export function baueKabel(m: Modell, a: { kabel: readonly Kabelende[]; stecker: readonly Kabelende[] } | null, hoch: boolean): Kabelteile {
  const { links, rechts, oben, je } = hoch ? HOCH : QUER, [x0, y0, b, h] = hoch ? [166, -122, 402, 542] : [52, 48, 616, 324], zeile = (i: number): number => oben + i * je;
  m.stueck(() => {
    m.schatten(x0 + b / 2 + 14, y0 + h / 2 + 20, -28, b * 0.62, h * 0.62, 0.5, 'kasten');
    m.pappe(eckig(x0 + 6, y0 + 6, b - 12, h - 12, 8), '#d8caa8', { z: 0, dick: 8 });
    m.pappe(eckig(x0, y0, b, h, 12) + eckig(x0 + 20, y0 + 20, b - 40, h - 40, 4), BLECH, { z: 40, dick: 62 });
    for (const [x, y] of [[x0 + 10, y0 + 10], [x0 + b - 10, y0 + 10], [x0 + 10, y0 + h - 10], [x0 + b - 10, y0 + h - 10]] as const) { m.rund(x, y, 39, [[0, 0], [6, 0], [5, 4], [0, 5]], STAHL, { ecken: 10 }); m.strich(`M${x - 3} ${y - 3}L${x + 3} ${y + 3}`, FARBE.tinte, 1.8, 44.4); }
    // Eine Schiene, auf der die Klemmen sitzen.
    for (const x of [links - 10, rechts + 13]) m.kasten(x, zeile(1.5), 0, 34, je * 3 + 90, 6, STAHL);
  });
  if (!hoch) m.stueck(() => {
    // Die Tür hängt rechts offen, mit dem Blitz darauf.
    m.kasten(x0 + b + 3, y0 + 40, 10, 14, 34, 24, STAHL); m.kasten(x0 + b + 3, y0 + h - 40, 10, 14, 34, 24, STAHL);
    m.bei(x0 + b + 8, y0 + h / 2, { wende: -62, z: 26 }, () => { m.pappe(eckig(0, -h / 2, 230, h, 10), BLECH, { z: 0, dick: 8 }); m.pappe('M116 -62L176 44H56Z', FARBE.senf, { z: 6, dick: 4 }); m.blatt('M122 -34L94 6H112L104 34L138 -8H118Z', FARBE.tinte, 7); });
  });
  const form = (e: Kabelende, x: number, y: number): void => m.bei(x, y, { s: 1.3 }, () => m.pappe(FORM[e.form], { farbe: SPIELFARBE[e.farbe], licht: [0.12, 0.12] }, { z: 22, dick: 6 }));
  a?.kabel.forEach((k, i) => m.stueck(() => { m.kasten(links - 12, zeile(i), 6, 68, 58, 16, FARBE.creme); form(k, links - 12, zeile(i)); m.schlauch(`M${links + 20} ${zeile(i)}H${links + 30}`, 11, STAHL, { z: 14 }); m.schatten(links - 4, zeile(i) + 10, 1, 52, 40, 0.4, 'kasten'); }));
  a?.stecker.forEach((s, i) => m.stueck(() => {
    const y = zeile(i);
    m.kasten(rechts + 13, y, 6, 78, 58, 16, FARBE.creme); form(s, rechts + 17, y); m.schatten(rechts + 20, y + 10, 1, 56, 40, 0.4, 'kasten');
    // Der Trichter, in den der Stecker geht.
    m.schlauch(`M${rechts - 34} ${y}H${rechts - 22}`, 17, STAHL, { z: 15 }); m.rund(rechts + 78, y, 2, [[0, 0], [16, 0], [16, 8], [0, 8]], STAHL, { ecken: 14 });
  }));
  const lampen = [0, 1, 2, 3].map(() => ({ an: m.teil('lampe', () => { m.schein(0, 0, 16, 64, 64, '#a6e07a', 0.9); m.kugel(0, 0, 8, 12, { farbe: '#a6e07a', licht: [0.5, 0.5] }); m.strich('M-6 0L-1 6L7 -5', FARBE.tinte, 4, 21); }), aus: m.teil('lampe', () => m.kugel(0, 0, 8, 12, '#6d6876')) }));
  const farbe = (i: number): string => SPIELFARBE[a!.kabel[i]!.farbe];
  const kabel = (a?.kabel ?? []).map((_, i) => m.teile('glied', Array.from({ length: GLIEDER }), () => m.schlauch('M-5 0H5', 6.5, farbe(i), { ecken: 10 })));
  const stecker = (a?.kabel ?? []).map((_, i) => m.teil('stecker', () => {
    m.schlauch('M-20 0L-8 0L10 0', (t) => 8 + 6 * Math.min(1, t * 2), farbe(i), { ecken: 12 });
    m.schlauch('M8 0H14', 15, FARBE.creme, { ecken: 12 });
    for (const y of [-6, 6]) m.schlauch(`M14 ${y}H28`, 3.2, '#e0a93a', { ecken: 8 });
    m.schatten(4, 12, -11, 30, 20, 0.4);
  }));
  return { kabel, stecker, lampen, birne: { an: baueBirne(m, true, 1.1), aus: baueBirne(m, false, 1.1) } };
}

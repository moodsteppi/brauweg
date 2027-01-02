/** Was auf Riff und Kies wächst und sich nicht wiegt: Korallen in sechs Formen, Schwämme, die Füße der Anemonen, und in der Höhle leuchtende Pilze. */
import { RIFFHOEHLE, RIFFSIMS } from '@brauweg/schuhkarton-kern/jagd/aquarium';

import { lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { GLIMMT, kristalle, LEUCHTET, papp, type P3 } from '../terrarien/bauteile';
import { kieshoehe, R } from './mass';
import { ANEMONEN } from './wald';

/** Verzweigt sich, jeder Ast dünner als der, aus dem er kommt. */
export function baumkoralle(k: Bastler, x: number, y: number, z: number, hoch: number, farbe: string, spitze: string, dreh: number, fein: boolean): void {
  // Die Seitenäste ohne Umriss: So dünn sind sie im Wasser auch so zu erkennen.
  const a = papp(farbe, 1.2, GLIMMT), duenn = papp(farbe, 0, GLIMMT);
  k.bei(lage(x, y - 0.05, z, dreh), () => {
    for (const [u, v, h, g] of ([[0.05, 0, 1, 1], [0.42, 0.1, 0.78, 0.8], [-0.4, 0.06, 0.84, 0.85], [0.16, -0.3, 0.62, 0.7], [-0.2, 0.28, 0.58, 0.7]] as const).slice(0, fein ? 4 : 3)) {
      const p: P3[] = [[0, 0, 0], [u * hoch * 0.3, h * hoch * 0.34, v * hoch * 0.4], [u * hoch * 0.8, h * hoch * 0.7, v * hoch * 0.8], [u * hoch * 0.95, h * hoch, v * hoch]], s = u >= 0 ? 1 : -1;
      k.schlauch(fein ? p : [p[0]!, p[1]!, p[3]!], (t) => 0.085 * g * hoch * (1 - 0.45 * t) + 0.01, fein ? 5 : 4, a);
      const ast: P3[] = [p[1]!, [p[1]![0] + s * 0.17 * hoch, p[1]![1] + 0.15 * hoch, p[1]![2] + 0.06], [p[1]![0] + s * 0.22 * hoch, p[1]![1] + 0.36 * hoch, p[1]![2] + 0.08]];
      k.schlauch(fein ? ast : [ast[0]!, ast[2]!], (t) => 0.058 * g * hoch * (1 - 0.4 * t) + 0.008, 4, duenn);
      if (fein) for (const q of [p[3]!, ast[2]!]) k.bei(lage(...q), () => k.kugel(0.062 * hoch, 4, papp(spitze, 0, GLIMMT)));
    }
  });
}
/** Ein Teller auf einem Stiel, mit welligem Rand. */
function tisch(k: Bastler, x: number, y: number, z: number, r: number, hoch: number, farbe: string, hell: string, fein: boolean): void {
  const n = fein ? 11 : 7;
  k.bei(lage(x, y, z, x * 2, 0.08, 0.06), () => {
    k.drehkoerper([[r * 0.3, -0.04], [r * 0.14, hoch * 0.4], [r * 0.3, hoch * 0.8]], 6, papp(farbe, 0));
    const ring = (g: number, h: number): P3[] => kreis(1, n).map(([a, b], i): P3 => [a * r * g * (1 + 0.07 * Math.sin(i * 2.5)), h + 0.035 * Math.sin(i * 1.9) * g, -b * r * g]);
    k.haut([ring(0.25, hoch * 0.78), ring(0.95, hoch * 0.9), ring(1, hoch), ring(0.8, hoch * 0.985), ring(0.03, hoch * 0.93)], papp(farbe, 1.3, GLIMMT), 0.5);
    for (let i = 0; i < (fein ? 4 : 0); i++) { const a = i * 2.4, q = r * 0.68 * Math.sqrt((i + 0.5) / 4); k.bei(lage(Math.cos(a) * q, hoch * 0.955, Math.sin(a) * q), () => k.kugel(0.045, 5, papp(hell, 0, LEUCHTET), 0.03)); }
  });
}
/** Eine runde Koralle mit Furchen wie ein Hirn. */
function hirn(k: Bastler, x: number, y: number, z: number, r: number, farbe: string, tief: string, fein: boolean): void {
  k.bei(lage(x, y + r * 0.35, z, x), () => {
    k.kugel(r, fein ? 9 : 7, papp(farbe, 1.3, GLIMMT), r * 0.8);
    if (fein) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const p = (t: number): P3 => { const a = t * 2.1 + j, b = 0.2 + j * 0.3 + 0.1 * Math.sin(t * 5 + j), g = r * 1.02; return [Math.cos(a) * Math.cos(b) * g, Math.sin(b) * g * 0.8, Math.sin(a) * Math.cos(b) * g]; }; k.linie(p((i / 6) * 3), p(((i + 1) / 6) * 3), 1.3, tief); }
  });
}
/** Ein Bündel offener Röhren. */
function roehren(k: Bastler, x: number, y: number, z: number, g: number, farben: readonly string[], fein: boolean): void {
  for (const [i, [u, v, h, r]] of ([[0, 0, 0.9, 0.13], [0.24, 0.06, 0.62, 0.11], [-0.21, 0.11, 0.7, 0.115], [0.07, -0.2, 0.45, 0.09], [-0.15, -0.15, 0.32, 0.08]] as const).entries()) if (fein || i < 3) k.bei(lage(x + u * g, y - 0.04, z + v * g, 0, v * 0.9, -u * 0.9), () => k.drehkoerper([[r * 0.7 * g, 0], [r * g, h * 0.7 * g], [r * 1.25 * g, h * g], [r * 0.95 * g, h * g], [r * 0.6 * g, h * 0.7 * g], [0, h * 0.66 * g]], fein ? 7 : 5, papp(farben[i % farben.length]!, 1.1, GLIMMT)));
}
/** Ein Fächer: Adern aus Strichen auf einem dünnen Blatt, das quer zur Strömung steht. */
function faecher(k: Bastler, x: number, y: number, z: number, r: number, dreh: number, farbe: string, ader: string, fein: boolean): void {
  k.bei(lage(x, y, z, dreh, -0.12), () => {
    const n = fein ? 11 : 8, um: P2[] = [[-0.03 * r, 0], [0.03 * r, 0], ...Array.from({ length: n }, (_, i): P2 => { const a = -0.25 + (i / (n - 1)) * (Math.PI + 0.5), g = r * (1 + 0.08 * Math.sin(i * 2.2)); return [Math.cos(a) * g * 0.85, r * 0.75 + Math.sin(a) * g * 0.75]; })];
    k.blatt(um, { farbe, muster: 'papier', linie: 1.3, licht: GLIMMT });
    for (let i = 0; i < (fein ? 7 : 4); i++) { const a = 0.2 + (i / (fein ? 6 : 3)) * (Math.PI - 0.4), zu: P2 = [Math.cos(a) * r * 0.7, r * 0.75 + Math.sin(a) * r * 0.6], mitte: P2 = [zu[0] * 0.4, zu[1] * 0.5]; for (const s of [0.006, -0.006]) k.zug([[0, 0.05], mitte, zu], ader, 2.4 - 0.2 * i, s); }
  });
}
/** Ein Kelch wie eine Vase, in dem es leuchtet. */
function kelch(k: Bastler, x: number, y: number, z: number, r: number, hoch: number, farbe: string, licht: string, fein: boolean): void {
  k.bei(lage(x, y - 0.03, z, 0, 0.1, x % 0.2), () => { k.drehkoerper([[r * 0.35, 0], [r * 0.3, hoch * 0.3], [r, hoch * 0.85], [r * 1.05, hoch], [r * 0.85, hoch * 0.97], [r * 0.3, hoch * 0.45], [0, hoch * 0.4]], fein ? 9 : 6, papp(farbe, 1.3, GLIMMT)); k.bei(lage(0, hoch * 0.6, 0), () => k.kugel(r * 0.36, 6, papp(licht, 0, LEUCHTET))); });
}

export function baueKorallen(k: Bastler, w: Zufall, fein: boolean): void {
  const H = RIFFHOEHLE, S = RIFFSIMS, kies = (x: number, z: number): number => kieshoehe(x, z);
  k.stueck(() => {
    // Um den Mund der Höhle: Er soll locken.
    baumkoralle(k, 52.25, kies(52.25, 60.6), 60.6, 1.25, '#ff7a6b', '#ffe3c8', 0.4, fein); tisch(k, 52.35, 0.02, 63.35, 0.42, 0.75, '#7fd0b8', '#eafff0', fein); faecher(k, 52.02, 2.2, 60.75, 0.5, R + 0.3, '#f090c0', '#a83f84', fein); roehren(k, 51.7, H.dach, 62.6, 0.8, ['#ffb85c', '#ff9a4a'], fein);
    kelch(k, 51.4, H.dach, 62.0, 0.26, 0.5, '#b08ae8', '#fff2a8', fein); hirn(k, 51.75, H.dach - 0.02, 60.5, 0.3, '#f6c453', '#b0762a', fein);
    // An der Nordseite vom Riff, von draußen durch die Scheibe zu sehen.
    faecher(k, 48.4, 2.62, 61.1, 0.95, 0.2, '#c77ff0', '#7a3fb0', fein); tisch(k, 49.9, H.dach - 0.02, 60.75, 0.5, 0.6, '#ff9fae', '#fff0e0', fein); baumkoralle(k, 47.75, H.dach, 60.45, 0.95, '#57d0c0', '#eaffef', 1.4, fein); if (fein) hirn(k, 49.05, H.dach - 0.02, 60.45, 0.26, '#8fdc8a', '#3f8a4a', fein);
    faecher(k, 50.72, 3.72, 62.6, 0.55, R, '#ffb05c', '#b5561f', fein); if (fein) tisch(k, 50.72, 4.62, 63.1, 0.34, 0.3, '#8f8aec', '#eef0ff', fein); baumkoralle(k, 49.6, 4.42, 61.35, 0.7, '#ffcf5a', '#fff6d0', 2.1, fein); if (fein) roehren(k, 48.0, 5.25, 61.25, 0.7, ['#4fc3d9', '#7fe0e8'], fein);
    // Oben auf dem Sims, am Rand.
    baumkoralle(k, 47.75, S.hoehe, 61.85, 1.1, '#ff6fa0', '#ffe6f0', 0.9, fein); if (fein) hirn(k, 50.35, S.hoehe - 0.02, 61.8, 0.24, '#8fe0d0', '#2f8a80', fein);
    // Auf dem Kies in Gruppen.
    baumkoralle(k, 63.25, kies(63.25, 61.6), 61.6, 1.5, '#b86ff0', '#f6e4ff', 2.2, fein); tisch(k, 62.85, kies(62.85, 59.15) - 0.03, 59.15, 0.55, 0.55, '#ff9a6b', '#fff0d0', fein); roehren(k, 59.9, kies(59.9, 58.25), 58.25, 1.05, ['#e06fb0', '#f59acb'], fein); hirn(k, 61.2, kies(61.2, 58.35) - 0.02, 58.35, 0.34, '#7fc8e8', '#2f6f9a', fein);
    kelch(k, 54.2, kies(54.2, 58.25), 58.25, 0.34, 0.8, '#f0a04f', '#fff3b0', fein); baumkoralle(k, 52.1, kies(52.1, 58.25), 58.25, 0.95, '#57b8e8', '#eafaff', 0.2, fein); faecher(k, 47.55, kies(47.55, 59.35), 59.35, 0.75, 0.9, '#ff8a8f', '#b03a52', fein); roehren(k, 56.6, kies(56.6, 58.2), 58.2, 0.7, ['#a5e06a', '#d2f08a'], fein);
  });
  for (const a of ANEMONEN) k.stueck(() => k.bei(lage(a.x, (a.y ?? kies(a.x, a.z)) - 0.04, a.z), () => k.drehkoerper([[a.r * 0.75, 0], [a.r * 0.62, 0.1], [a.r * 0.85, 0.2], [a.r * 0.5, 0.21], [0, 0.18]], fein ? 9 : 6, papp(a.unten, 0, GLIMMT))));
  // In der Höhle: Kristalle und Pilzchen geben das einzige Licht, und an der Rückwand hat jemand gemalt.
  k.stueck(() => {
    kristalle(k, 47.85, 0, 60.75, 0.85, '#58d6e6', '#c8fbff', 0.4, fein ? 5 : 3); kristalle(k, 50.7, 0, 60.55, 0.5, '#f08fe0', '#ffd6fa', 1.9, 3); kristalle(k, 50.2, 0, 63.45, 0.6, '#8dffb0', '#e0ffe8', 2.6, 3);
    for (let i = 0; i < (fein ? 8 : 4); i++) { const x = 47.8 + w() * 3, s = i % 2, z = s ? 60.55 + w() * 0.15 : 63.45 + w() * 0.12, h = 0.14 + w() * 0.2; k.bei(lage(x, -0.02, z, 0, (w() - 0.5) * 0.4), () => { k.drehkoerper([[0.022, 0], [0.018, h]], 5, papp('#f6ead2', 0, GLIMMT)); k.bei(lage(0, h, 0), () => k.drehkoerper([[0.09, -0.01], [0.075, 0.05], [0, 0.085]], 7, papp(['#ffd76a', '#9bffe0', '#ffa0e0'][i % 3]!, 0.9, LEUCHTET))); }); }
    k.bei(lage(H.x0 + 0.27, 0.95, 62.05, R), () => hoehlenbild(k));
  });
}
/** Höhlenmalerei: drei Dreiäugige reiten auf Fischen davon, hinter ihnen eine riesige Hand. Die Hand kennt hier jeder. */
function hoehlenbild(k: Bastler): void {
  const OCKER = '#ffb56a', ROST = '#ff7a5a';
  for (const [x, y, g] of [[-0.75, 0.05, 1], [-0.2, 0.32, 0.8], [0.15, -0.12, 0.9]] as const) {
    k.zug([[x - 0.26 * g, y], [x - 0.06 * g, y + 0.1 * g], [x + 0.16 * g, y], [x + 0.28 * g, y + 0.09 * g], [x + 0.28 * g, y - 0.09 * g], [x + 0.16 * g, y], [x - 0.06 * g, y - 0.1 * g], [x - 0.26 * g, y]], OCKER, 3.4, 0.05);
    k.zug([[x - 0.02, y + 0.1 * g], [x - 0.05, y + 0.28 * g]], ROST, 3.4, 0.05); k.zug([[x - 0.04, y + 0.2 * g], [x - 0.18 * g, y + 0.16 * g]], ROST, 2.6, 0.05); k.bogen(x - 0.06, y + 0.36 * g, 0.08 * g, ROST, 3.2);
  }
  k.zug([[0.95, -0.35], [0.9, 0.1], [0.62, 0.3]], ROST, 5, 0.05); for (const [a, b] of [[0.5, 0.12], [0.46, 0.28], [0.52, 0.44], [0.72, 0.5]] as const) k.zug([[0.88, 0.14], [(a + 0.88) / 2, b + 0.05], [a, b]], ROST, 4.2, 0.05);
}

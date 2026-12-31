/**
 * Womit man am Terrarium arbeitet, als Modelle für das Werkfeld (werkfeld/modell.ts), in den Einheiten der Aufgaben: Linie und Glasschneider, das Schloss mit Stift und Haken, die Schale mit
 * der Glöckchenkugel. Bewegt wird hier nichts; das tun Schnitt.tsx, Haken.tsx und Gloeckchen.tsx.
 */
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, TERRARIUMFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import type { Modell, Teil } from '../werkfeld/modell';
import { eckig, oval } from '../werkfeld/pfad';

const MESSING = '#e0b04a', MESSING_TIEF = '#a87a24', STAHL = '#d3dde0', RILLE = '#3a2f45', ROT = '#c8566d', GRUEN = '#7ff0cf';
const pfadAus = (p: readonly Stelle[]): string => `M${p.map(([x, y]) => `${x} ${y}`).join('L')}`;

// ---------------------------------------------------------------- Glasschneider

export interface Schnittteile { schneider: Teil; geschnitten: Teil[]; kratzer: Teil[]; start: Teil }
export function baueSchnitt(m: Modell, linie: readonly Stelle[]): Schnittteile {
  // Die Linie ist mit Kreide aufs Glas gemalt: dunkel unterlegt, damit man sie vor dem hellen Moos sieht wie vor dem dunklen Fell.
  m.stueck(() => {
    m.strich(`${pfadAus(linie)}Z`, { farbe: RILLE, licht: [0.2, 0.3] }, 8.5, 1);
    for (let i = 0; i + 1 < linie.length; i++) { const [a, b] = [linie[i]!, linie[i + 1]!], um = (k: number): string => `${a[0] + (b[0] - a[0]) * k} ${a[1] + (b[1] - a[1]) * k}`; m.strich(`M${um(0.16)}L${um(0.84)}`, { farbe: '#ffe9a8', licht: [0.6, 0.7] }, 4.2, 1.6); }
  });
  const geschnitten = m.teile('schnittstueck', linie.slice(1), (b, i) => m.strich(pfadAus([linie[i]!, b]), { farbe: GRUEN, licht: [0.8, 0.9] }, 7, 2.6));
  // Der Schneider steht mit dem Rädchen auf dem Glas und lehnt sich nach rechts unten: So sieht man links und oben, wohin es geht.
  const schneider = m.teil('schneider', () => {
    m.schatten(20, 26, 1, 60, 60, 0.35);
    m.rund(0, 0, 0, [[0, 0], [3, 0], [3, 6], [0, 6]], STAHL, { ecken: 10 });
    m.schlauch('M2 3L16 28', 7, STAHL, { z: (t) => 6 + 14 * t, ecken: 8 });
    m.schlauch('M14 25L44 78', (t) => 11 + 5 * Math.sin(t * Math.PI), ROT, { z: (t) => 20 + 24 * t, ecken: 12 });
    m.schlauch('M22 39L25 45', 13.4, FARBE.creme, { z: 27, ecken: 12 });
    m.kugel(45, 80, 45, 12, '#e6b13f', { ecken: 10 });
  });
  const kratzer = m.teile('kratzer', [0, 1, 2], (i) => m.strich(['M-14 -12L-24 -20', 'M-2 -18L-4 -31', 'M-18 2L-31 4'][i]!, { farbe: '#fff3b0', licht: [0.8, 0.8] }, 4, 8));
  const start = m.teil('start', () => { m.strich('M16 -21H46M36 -31L47 -21L36 -11', FARBE.tinte, 10, 3); m.strich('M16 -21H46M36 -31L47 -21L36 -11', { farbe: GRUEN, licht: [0.7, 0.7] }, 5, 4); });
  return { schneider, geschnitten, kratzer, start };
}

// ---------------------------------------------------------------- Haken

const { haken: H } = KNACK;
export const SCHNUR = 10;
export interface Hakenteile { stift: Teil; schnur: Teil[]; griff: Teil; funkt: Teil; ziel: Teil }
export function baueSchloss(m: Modell, bahn: readonly Stelle[]): Hakenteile {
  const { b, h } = TERRARIUMFELD, d = pfadAus(bahn), start = bahn[0]!, ende = bahn[bahn.length - 1]!;
  m.stueck(() => {
    m.schatten(b / 2 + 8, h / 2 + 14, -10, b * 1.06, h * 1.1, 0.45, 'kasten');
    m.pappe(eckig(-4, 0, b + 8, h, 26), { farbe: MESSING, muster: 'stift' }, { z: 0, dick: 14 });
    m.strich(eckig(8, 12, b - 16, h - 24, 18), MESSING_TIEF, 2.4, 0.6);
    // Die Rinne: außen eine helle Kante, darin tief und dunkel.
    m.strich(d, '#f7dc92', H.rinne + 9, 1);
    m.strich(d, FARBE.tinte, H.rinne + 4, 1.4);
    m.strich(d, RILLE, H.rinne, 1.8);
    for (const [x, y] of [[20, 24], [b - 20, 24], [20, h - 24], [b - 20, h - 24]] as const) { m.rund(x, y, 0, [[0, 0], [8, 0], [7, 4], [0, 5]], STAHL, { ecken: 10 }); m.strich(`M${x - 4} ${y - 3}L${x + 4} ${y + 3}`, FARBE.tinte, 2, 5.4); }
    m.blatt(oval(start[0], start[1], 15), '#5a4a68', 2.2);
  });
  // Hier muss er hinaus.
  const ziel = m.teil('ziel', () => { m.schein(0, 0, 3, 96, 96, GRUEN, 0.8); m.strich(oval(0, 0, 15), { farbe: GRUEN, licht: [0.8, 0.9] }, 5, 3.4); m.strich('M-6 0L-1 6L7 -6', { farbe: GRUEN, licht: [0.8, 0.9] }, 4, 3.4); });
  ziel.setze(ende[0], ende[1]);
  const stift = m.teil('stift', () => {
    m.schatten(3, 5, 2.4, 30, 30, 0.55);
    m.rund(0, 0, 2, [[0, 0], [H.stift, 0], [H.stift, 10], [H.stift * 0.72, 14], [0, 15]], '#ff9a7a', { ecken: 14 });
    m.strich(oval(0, 0, 3.4), FARBE.tinte, 1.6, 17.6);
    // Der Haken greift von vorn um den Stift.
    m.schlauch('M0 -2C-13 2 -11 17 2 16C14 14 13 0 6 -7L2 -13', 3.4, STAHL, { z: 21, ecken: 8 });
  });
  const schnur = m.teile('schnur', Array.from({ length: SCHNUR }), () => m.schlauch('M-5.6 0H5.6', 2.6, FARBE.creme, { ecken: 6 }));
  const griff = m.teil('griff', () => {
    m.schatten(5, 8, 3, 58, 58, 0.3);
    m.schlauch('M0 -20A20 20 0 1 1 -0.1 -20', 5.4, ROT, { ecken: 10 });
    m.kugel(0, -20, 0, 7, '#e6b13f', { ecken: 10 });
  });
  const funkt = m.teil('klirrt', () => m.strich('M0 -30V-44M21 -21L31 -31M30 0H44M-21 -21L-31 -31M-30 0H-44', { farbe: '#fff3b0', licht: [0.8, 0.8] }, 5, 24));
  return { stift, schnur, griff, funkt, ziel };
}

// ---------------------------------------------------------------- Glöckchen

/** Mitte und Halbmesser der Schale im Feld, und so groß ist die Kugel darin: Berührt sie den Rand, liegt ihre Mitte bei 1 (KNACK.gloeckchen). */
export const RUND = { x: TERRARIUMFELD.b / 2, y: TERRARIUMFELD.h / 2, r: 112, kugel: 19, weit: 112 - 9 - 19 } as const;
export const PERLEN = 28;
export interface Schalenteile { schale: Teil; kugel: Teil; schatten: Teil; perlen: Teil[]; klingelt: Teil }
export function baueSchale(m: Modell): Schalenteile {
  const { r } = RUND;
  m.stueck(() => m.schatten(RUND.x + 6, RUND.y + 10, 0, r * 2.2, r * 2.2, 0.4));
  const schale = m.teil('schale', () => {
    m.rund(0, 0, 8, [[0, 0], [r - 10, 0], [r, 8], [r, 30], [r - 8, 30], [r - 9, 9], [0, 7]], ROT, { ecken: 32 });
    m.strich(oval(0, 0, r * 0.34), '#e58b9c', 3, 15.6);
    m.strich(oval(0, 0, r * 0.66), '#e58b9c', 3, 15.6);
    // Der Rand, an dem es klingelt.
    m.strich(oval(0, 0, r - 13), '#8f3348', 6, 15.8);
  });
  const perlen = m.teile('perle', Array.from({ length: PERLEN }), () => m.kugel(0, 0, 0, 5.4, { farbe: GRUEN, licht: [0.8, 0.9] }, { ecken: 8 }));
  const schatten = m.teil('kugelschatten', () => m.schatten(4, 6, 0, 46, 46, 0.55));
  const kugel = m.teil('kugel', () => {
    m.kugel(0, 0, 0, RUND.kugel, { farbe: '#f0b93a', licht: [0.2, 0.3] }, { ecken: 16 });
    m.rund(0, 0, -1.6, [[RUND.kugel + 0.6, 0], [RUND.kugel + 1.6, 1.6], [RUND.kugel + 0.6, 3.2]], '#c98f22', { ecken: 18 });
    for (const d of [`M-9 0H9`, 'M0 -9V9']) m.strich(d, FARBE.tinte, 3.2, RUND.kugel - 0.6);
    m.strich('M-9 0H9', FARBE.tinte, 3.2, -RUND.kugel - 0.4);
  });
  const klingelt = m.teil('klingelt', () => m.strich('M0 -30V-46M22 -22L34 -34M30 0H46M-22 -22L-34 -34M-30 0H-46M0 30V46', { farbe: '#fff3b0', licht: [0.8, 0.8] }, 6, 24));
  return { schale, kugel, schatten, perlen, klingelt };
}

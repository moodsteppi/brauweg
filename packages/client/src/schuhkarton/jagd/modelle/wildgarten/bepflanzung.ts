/** Pflanzt den Wildgarten: erst, worin man sich versteckt (`WILDGRUEN`), jede Art mit eigenem Gesicht, dann alles, was dazwischen, am Ufer und unter Wasser wächst. */
import { DAMM, FLUSSSTEINE, STEG, WILDGRUEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, lage, type Bastler } from '../../../modelle/stil-haus';
import type { Zufall } from '../formen';
import { randabstand } from './feld';
import { flussort, pfadabstand, senke, SPIEGEL, uferabstand, WIESE } from './fluss';
import { HECKENGRUEN, laubballen } from './hecke';
import { ART, FORM, type Laubnetz } from './laubwerk';
import { frei, streue } from './streu';

const GRAS = ['#7fb25c', '#6da554', '#92c263', '#a6c961'] as const, FARN = ['#4f9a55', '#5fa85a', '#458c4f'] as const, SCHILF = ['#7fa94f', '#94b65a', '#6b9a4c'] as const, HERBST = ['#e08a3c', '#d9643a', '#e9b545', '#b9703f', '#c94f3d'] as const;
const BUNT = ['#fffaf0', '#e4574a', '#8f7fe0', '#ffd44f', '#f08fb0', '#6fa4ea'] as const;

/** Ein Büschel hoher Halme; manche tragen eine Ähre. */
function grasbueschel(l: Laubnetz, x: number, z: number, hoch: number, halme: number, r: Zufall): void {
  for (let i = 0; i < halme; i++) { const w = (i / halme) * 6.283 + r() * 0.8, d = 0.05 + r() * 0.17; l.halm([x + Math.sin(w) * d, WIESE, z + Math.cos(w) * d], w, { hoch: hoch * (0.7 + r() * 0.42), breit: 0.055 + r() * 0.03, aus: 0.12 + r() * 0.42, farbe: GRAS[Math.floor(r() * 4)]!, dreh: (r() - 0.5) * 1.6 }); }
  if (r() < 0.3) { const w = r() * 6.28, h = hoch * 1.15; l.halm([x, WIESE, z], w, { hoch: h, breit: 0.018, aus: 0.2, farbe: '#b9b866' }); l.halm([x + Math.sin(w) * 0.14, h * 0.86, z + Math.cos(w) * 0.14], w, { hoch: 0.34, breit: 0.06, aus: 0.1, farbe: '#e2cf86', fuss: 0.9, steif: 0.2 }); }
}
export function farn(l: Laubnetz, x: number, z: number, g: number, wedel: number, r: Zufall, y = WIESE): void {
  const ab = r() * 6.28;
  for (let i = 0; i < wedel; i++) { const w = ab + (i / wedel) * 6.283 + (r() - 0.5) * 0.4, innen = i % 3 === 0; l.halm([x + Math.sin(w) * 0.08, y, z + Math.cos(w) * 0.08], w, { hoch: g * (innen ? 1.05 : 0.78) * (0.85 + r() * 0.3), breit: g * 0.25, aus: g * (innen ? 0.45 : 0.85) * (0.85 + r() * 0.3), farbe: FARN[i % 3]!, form: FORM.wedel, teile: 5, fuss: 0.62 }); }
}
function schilf(l: Laubnetz, x: number, z: number, g: number, r: Zufall, y = WIESE): void {
  for (let i = 0; i < 5; i++) { const w = r() * 6.28; l.halm([x + (r() - 0.5) * 0.24, y, z + (r() - 0.5) * 0.24], w, { hoch: g * (0.72 + r() * 0.4), breit: 0.06 + r() * 0.025, aus: 0.15 + r() * 0.5, farbe: SCHILF[i % 3]!, teile: 3, dreh: r() * 2 }); }
  // Jeder zweite trägt einen Kolben.
  if (r() < 0.55) { const w = r() * 6.28, h = g * (0.95 + r() * 0.15), aus = 0.16; l.halm([x, y, z], w, { hoch: h, breit: 0.02, aus, farbe: '#9aa85a', teile: 2 }); for (const d of [0, 1.57]) l.halm([x + Math.sin(w) * aus * 0.72, y + h * 0.79, z + Math.cos(w) * aus * 0.72], w, { hoch: 0.42, breit: 0.075, aus: 0.05, farbe: '#8a5533', fuss: 0.85, dreh: d, steif: 0.35 }); }
}
/** Eine Staude mit Blüten auf langen Stielen. */
function blume(l: Laubnetz, x: number, z: number, g: number, farbe: string, r: Zufall): void {
  for (let i = 0; i < 3; i++) { const w = r() * 6.28; l.halm([x, WIESE, z], w, { hoch: 0.22 * g, breit: 0.09 * g, aus: 0.3 * g, farbe: GRAS[i]!, form: FORM.blatt, teile: 2 }); }
  for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const w = r() * 6.28, h = g * (0.55 + r() * 0.5), aus = 0.08 + r() * 0.2; l.halm([x, WIESE, z], w, { hoch: h, breit: 0.018, aus, farbe: '#6a9a4c' }); l.bluete([x + Math.sin(w) * aus, h * 0.97, z + Math.cos(w) * aus], [Math.sin(w) * 0.6, 1, Math.cos(w) * 0.6 + 0.35], 0.13 * g + 0.035, farbe, 1, ART.luft, FORM.bluete, [x, z]); }
}
/** Große Blätter dicht am Boden. */
function kraut(l: Laubnetz, x: number, z: number, g: number, r: Zufall): void {
  const n = 6 + Math.floor(r() * 3), ab = r() * 6.28, farbe = r() < 0.5 ? '#6faf5c' : '#86bb5e';
  for (let i = 0; i < n; i++) { const w = ab + (i / n) * 6.283; l.halm([x, WIESE, z], w, { hoch: g * (0.35 + r() * 0.3), breit: g * 0.2, aus: g * (0.6 + r() * 0.25), farbe, form: FORM.blatt, teile: 3, fuss: 0.7 }); }
}

export function bepflanze(k: Bastler, l: Laubnetz, r: Zufall, fein: boolean): void {
  for (const g of WILDGRUEN) {
    const flaeche = g.rund ? (Math.PI * g.b * g.b) / 4 : g.b * g.t, wuerfle = (rand = 0.92): [number, number] => { if (!g.rund) return [g.x + (r() - 0.5) * g.b * rand, g.z + (r() - 0.5) * g.t * rand]; const w = r() * 6.283, d = Math.sqrt(r()) * (g.b / 2) * rand; return [g.x + Math.cos(w) * d, g.z + Math.sin(w) * d]; };
    if (g.art === 'gras') {
      // Gleichmäßig verteilt, sonst hätte es kahle Stellen, in denen man sich sicher glaubt.
      const s = 1 / Math.sqrt(fein ? 4 : 2.3), nx = Math.round(g.b / s), nz = Math.round(g.t / s);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) grasbueschel(l, g.x - g.b / 2 + ((i + 0.1 + r() * 0.8) * g.b) / nx, g.z - g.t / 2 + ((j + 0.1 + r() * 0.8) * g.t) / nz, 1.4, fein ? 7 : 5, r);
      for (let i = 0; i < flaeche * 0.35; i++) { const [x, z] = wuerfle(); blume(l, x, z, 1.35, BUNT[Math.floor(r() * 6)]!, r); }
    } else if (g.art === 'farn') {
      farn(l, g.x, g.z, 1.75, fein ? 15 : 11, r);
      for (let i = 0; i < 6; i++) { const w = i * 1.047 + r() * 0.4; farn(l, g.x + Math.cos(w) * g.b * 0.31, g.z + Math.sin(w) * g.b * 0.31, 1.25 + r() * 0.35, fein ? 11 : 8, r); }
    } else if (g.art === 'schilf') {
      for (let i = 0; i < flaeche * (fein ? 5.5 : 3.6); i++) { const [x, z] = wuerfle(); schilf(l, x, z, 2.3, r); }
    } else if (g.art === 'busch') busch(k, l, g.x, g.z, g.b / 2, r, fein);
    else laubhaufen(k, l, g.x, g.z, g.b / 2, r, fein);
  }
  streuBlumen(l, r, fein);
  ufer(l, r, fein);
}
/** Ein Beerenstrauch: höher als ein Mensch, voller Beeren und Blüten. */
function busch(k: Bastler, l: Laubnetz, x: number, z: number, r: number, zz: Zufall, fein: boolean): void {
  const n = fein ? 8 : 6, H = 2.25;
  k.bei(amBoden(x, 0.02, z), () => k.fleck(FLECK.rund, r + 0.5, r + 0.5, FARBE.loch, 0.4, 0.4));
  k.bei(lage(x, 0, z, zz() * 6), () => k.stueck(() => {
    for (let i = 0; i < 6; i++) { const w = (i / 6) * 6.28 + zz() * 0.3, q = r * 0.52; k.bei(lage(Math.sin(w) * (r - q), 0, Math.cos(w) * (r - q)), () => laubballen(k, q * 2, q * 2, 0.08, H * (i % 2 ? 0.86 : 0.7), { farbe: HECKENGRUEN.tief[i % 3]!, muster: 'stift', gross: 2, linie: 1.3 }, zz, n)); }
    laubballen(k, r * 1.35, r * 1.3, H * 0.4, H * 1.02, { farbe: HECKENGRUEN.mitte[0], muster: 'stift', gross: 2, linie: 1.3 }, zz, n);
    k.bei(lage(-r * 0.12, 0, r * 0.1), () => laubballen(k, r * 0.9, r * 0.85, H * 0.72, H * 1.1, { farbe: HECKENGRUEN.hell[0], muster: 'stift', gross: 2, linie: 1.1 }, zz, n));
  }));
  for (let i = 0; i < (fein ? 120 : 60); i++) {
    const w = zz() * 6.283, h = zz(), oben = 0.15 + h * 0.82, q = r * (1.02 - 0.62 * Math.max(0, h - 0.35) ** 1.3), px = x + Math.cos(w) * q, pz = z + Math.sin(w) * q, g = 0.34 + zz() * 0.2, y = H * oben;
    if (i % 7 === 0) { l.bluete([px + Math.cos(w) * 0.12, y, pz + Math.sin(w) * 0.12], [Math.cos(w), 0.5, Math.sin(w)], 0.12, '#fffaf0', 0.4); continue; }
    if (i % 5 === 0) { for (let j = 0; j < 3; j++) k.bei(lage(px + Math.cos(w) * 0.1 + (zz() - 0.5) * 0.2, y + (zz() - 0.5) * 0.18, pz + Math.sin(w) * 0.1 + (zz() - 0.5) * 0.2), () => k.kugel(0.075, 6, { farbe: '#5b4fa8', linie: 0.9 })); continue; }
    l.blatt([px, y, pz], [Math.cos(w) * g * 0.8, -g * (0.1 + zz() * 0.5), Math.sin(w) * g * 0.8], [-Math.sin(w) * g * 0.6, (zz() - 0.5) * 0.25, Math.cos(w) * g * 0.6], (oben > 0.6 ? HECKENGRUEN.hell : HECKENGRUEN.mitte)[i % 3]!, FORM.buschel, 0.45, ART.luft, [px, pz]);
  }
}
/** Ein Haufen aus dem Laub der Krone: Man steckt bis zum Hals darin, und beim Hindurchlaufen fliegt es. */
function laubhaufen(k: Bastler, l: Laubnetz, x: number, z: number, r: number, zz: Zufall, fein: boolean): void {
  const H = 1.25;
  k.bei(amBoden(x, 0.02, z), () => k.fleck(FLECK.rund, r + 0.45, r + 0.45, FARBE.loch, 0.4, 0.4));
  k.bei(lage(x, 0, z), () => k.stueck(() => { laubballen(k, r * 1.96, r * 1.96, -0.1, H * 0.84, { farbe: '#c97b3d', muster: 'stift', gross: 2, linie: 1.2 }, zz, fein ? 12 : 9, [[1, 0], [0.88, 0.36], [0.6, 0.74], [0.3, 0.95], [0, 1]]); }));
  for (let i = 0; i < (fein ? 230 : 120); i++) {
    const w = zz() * 6.283, q = Math.sqrt(zz()), y = q < 1 ? H * 0.86 * (1 - q ** 2.1) + 0.05 : 0.03, weit = i % 6 === 0 ? 1.05 + zz() * 0.35 : q, px = x + Math.cos(w) * r * weit, pz = z + Math.sin(w) * r * weit, g = 0.26 + zz() * 0.16, d = zz() * 6.28, steigt = i % 6 === 0 ? 0.02 : (zz() - 0.25) * 0.7;
    l.blatt([px, i % 6 === 0 ? 0.03 : y + 0.04, pz], [Math.cos(d) * g, steigt * g, Math.sin(d) * g], [-Math.sin(d) * g * 0.5, (zz() - 0.5) * 0.25 * (i % 6 ? 1 : 0), Math.cos(d) * g * 0.5], HERBST[i % 5]!, i % 4 ? FORM.blatt : FORM.efeu, i % 6 === 0 ? 0.05 : 0.5, ART.luft, [px, pz], 1.05);
  }
}
function streuBlumen(l: Laubnetz, r: Zufall, fein: boolean): void {
  const m = fein ? 1 : 0.45;
  // Blumen stehen in Nestern beisammen, jedes in einer Farbe.
  for (const [i, o] of streue(r, Math.round(34 * m), 2.1, (x, z) => frei(x, z, 0.7)).entries()) for (let j = 0, n = 3 + Math.floor(r() * 5); j < n; j++) { const w = r() * 6.28, d = Math.sqrt(r()) * 0.85, x = o.x + Math.cos(w) * d, z = o.z + Math.sin(w) * d; if (frei(x, z, 0.15)) blume(l, x, z, 0.7 + r() * 0.5, BUNT[(i + (j % 4 === 3 ? 1 : 0)) % 6]!, r); }
  for (const o of streue(r, Math.round(26 * m), 2.4, (x, z) => frei(x, z, 0.75) || (randabstand(x, z) < 1.1 && frei(x, z, 0.4)))) farn(l, o.x, o.z, 0.6 + r() * 0.5, fein ? 9 : 7, r);
  for (const o of streue(r, Math.round(46 * m), 1.3, (x, z) => frei(x, z, 0.5))) kraut(l, o.x, o.z, 0.5 + r() * 0.5, r);
  for (const o of streue(r, Math.round(150 * m), 0.7, (x, z) => frei(x, z, 0.2) && pfadabstand(x, z) > 0.75)) grasbueschel(l, o.x, o.z, 0.3 + r() * 0.35, 4, r);
  // Am Fuß der Hecke wird es wilder.
  for (const o of streue(r, Math.round(120 * m), 0.7, (x, z) => randabstand(x, z) < 0.75 && uferabstand(x, z) > 0.3 && frei(x, z, 0.1, true))) { if (r() < 0.4) farn(l, o.x, o.z, 0.8 + r() * 0.5, 7, r); else grasbueschel(l, o.x, o.z, 0.7 + r() * 0.4, 5, r); }
  // Gefallene Blätter unter der Krone.
  for (const o of streue(r, Math.round(130 * m), 0.4, (x, z) => Math.hypot(x - 3.6, z - 78) < 9.5 && frei(x, z, 0.05, true))) { const d = r() * 6.28, g = 0.16 + r() * 0.12; l.blatt([o.x, 0.012 + r() * 0.03, o.z], [Math.cos(d) * g, 0.02, Math.sin(d) * g], [-Math.sin(d) * g * 0.5, 0.02, Math.cos(d) * g * 0.5], HERBST[Math.floor(r() * 5)]!, FORM.blatt, 0.03); }
}
/** Am Ufer Gräser und Schilf, auf dem Wasser Seerosen, darunter lange Bänder, die in der Strömung schwingen. */
function ufer(l: Laubnetz, r: Zufall, fein: boolean): void {
  const m = fein ? 1 : 0.45, stein = (x: number, z: number, q: number): boolean => FLUSSSTEINE.every((s) => Math.hypot(s.x - x, s.z - z) > q) && Math.hypot(STEG.x - x, STEG.z - z) > 1.9 && !(z > DAMM.z - 1.2 && x > 10) && randabstand(x, z) > 0.4;
  for (const o of streue(r, Math.round(150 * m), 0.45, (x, z) => { const u = uferabstand(x, z); return u > 0.22 && u < 0.85 && pfadabstand(x, z) > 0.8 && stein(x, z, 1.1); })) { if (r() < 0.16) blume(l, o.x, o.z, 1.1, r() < 0.5 ? '#6fa4ea' : '#ffd44f', r); else grasbueschel(l, o.x, o.z, 0.45 + r() * 0.5, 5, r); }
  for (const o of streue(r, Math.round(13 * m), 3, (x, z) => { const u = uferabstand(x, z); return u > -0.28 && u < 0.1 && stein(x, z, 1.6) && pfadabstand(x, z) > 1.3; })) for (let i = 0; i < 5; i++) schilf(l, o.x + (r() - 0.5) * 0.8, o.z + (r() - 0.5) * 0.8, 1.5, r, WIESE - 0.3);
  for (const o of streue(r, Math.round(62 * m), 0.85, (x, z) => uferabstand(x, z) < -0.35 && stein(x, z, 1.0))) {
    const f = flussort(o.x, o.z).stelle, hin = Math.atan2(f.rx, f.rz), grund = WIESE - senke(uferabstand(o.x, o.z)), hoch = Math.max(0.12, SPIEGEL - grund - 0.08);
    for (let i = 0; i < 4; i++) l.halm([o.x + (r() - 0.5) * 0.3, grund, o.z + (r() - 0.5) * 0.3], hin + (r() - 0.5) * 0.5, { hoch: hoch * (0.7 + r() * 0.3), breit: 0.05 + r() * 0.04, aus: 0.7 + r() * 0.8, farbe: ['#5fae62', '#7cc06a', '#3f9a6a'][i % 3]!, teile: 5, art: ART.wasser, dreh: (r() - 0.5) * 1.2, fuss: 0.7, steif: 1.2 });
  }
  // Seerosen liegen dort, wo sich das Wasser staut.
  for (const o of streue(r, fein ? 15 : 10, 0.75, (x, z) => uferabstand(x, z) < -0.32 && x > 11 && z > 74 && z < 82.6 && stein(x, z, 1) && Math.hypot(STEG.x - 1.6 - x, STEG.z - z) > 1.7)) {
    const g = 0.3 + r() * 0.16, w = r() * 6.28;
    l.blatt([o.x - Math.cos(w) * g, SPIEGEL + 0.018, o.z - Math.sin(w) * g], [Math.cos(w) * 2 * g, 0, Math.sin(w) * 2 * g], [Math.sin(w) * g, 0, -Math.cos(w) * g], r() < 0.5 ? '#6fb257' : '#83bf5f', FORM.rose, 0, ART.schwimmt, [o.x, o.z], 1.1);
    if (r() < 0.5) for (const [q, y, f] of [[0.21, 0.07, '#f7b9cf'], [0.15, 0.13, '#fff0f4']] as const) l.bluete([o.x, SPIEGEL + y, o.z], [0.15, 1, 0.2], q, f, 0, ART.schwimmt);
  }
}

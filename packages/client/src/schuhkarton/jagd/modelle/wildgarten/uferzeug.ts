/** Was am Fluss liegt und steht: Trittsteine, Findlinge, der umgestürzte Stamm, der Steg, dazu Pilze und Stümpfe im Gras. Worauf man steht, liegt genau, wo der Kern es hat. */
import { FLUSSSTAMM, FLUSSSTEINE, STEG } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { GRUND, SPIEGEL, TRITTHOCH } from './fluss';
import { ART, FORM, type Laubnetz } from './laubwerk';
import type { Streu } from './streu';

const R = Math.PI / 2, STEIN = ['#c9c5b5', '#b4b8ae', '#bdb3a6'] as const, MOOS = ['#8fb556', '#7ba64f'] as const;
const RINDE: Anstrich = { farbe: '#9a7350', muster: 'dielen', linie: 1.4 };

/** Ein Stein mit ebener Oberkante bei `oben`. */
function trittstein(k: Bastler, x: number, zz: number, dreh: number, z: Zufall, fein: boolean, farbe: string): void {
  const n = fein ? 10 : 7, beule = Array.from({ length: n }, () => 0.9 + z() * 0.2), ring = (r: number, y: number): [number, number, number][] => beule.map((b, j) => { const w = -(j / n) * 2 * Math.PI; return [Math.cos(w) * r * b, y, Math.sin(w) * r * b * 0.94]; });
  k.bei(lage(x, 0, zz, dreh), () => k.stueck(() => {
    k.haut([ring(0.78, GRUND - 0.15), ring(0.76, SPIEGEL), ring(0.7, TRITTHOCH - 0.12), ring(0.6, TRITTHOCH), ring(0, TRITTHOCH)], { farbe, muster: 'stift', linie: 1.5 }, 0.55);
    // Bis zum Wasser ist er nass.
    k.haut([ring(0.8, SPIEGEL - 0.12), ring(0.775, SPIEGEL + 0.1)], { farbe: '#7f8c88', muster: 'stift', linie: 0 }, 0.3);
    k.bei(amBoden(0.12, TRITTHOCH + 0.012, -0.1), () => k.blatt(kreis(0.3, 8).map(([p, q]): P2 => [p * (1 + z() * 0.4), q * (0.8 + z() * 0.4)]), { farbe: MOOS[0], muster: 'stift', linie: 0.9 }));
    for (let i = 0; i < 2; i++) k.bei(amBoden((z() - 0.5) * 0.6, TRITTHOCH + 0.004, (z() - 0.5) * 0.5, z() * 6), () => k.zug([[-0.18, 0], [0, 0.05], [0.16, -0.03]], '#77766c', 1.3, 0.004));
  }));
}
export function findling(k: Bastler, x: number, y: number, zz: number, g: number, z: Zufall, fein: boolean): void {
  const n = fein ? 8 : 5, beule = Array.from({ length: n }, () => 0.82 + z() * 0.36), ring = (r: number, h: number): [number, number, number][] => beule.map((b, j) => { const w = -(j / n) * 2 * Math.PI; return [Math.cos(w) * r * b * g, h * g * (0.88 + 0.24 * beule[(j + 2) % n]!), Math.sin(w) * r * b * g * 0.82]; }), farbe = STEIN[Math.floor(z() * 3)]!, moos = z() > 0.35;
  k.bei(lage(x, y, zz, z() * 6.28), () => k.stueck(() => {
    k.haut([ring(1.02, -0.35), ring(1, 0.3), ring(0.68, 0.8), ring(0, 0.92)], { farbe, muster: 'stift', linie: 1.4 }, 0.6);
    if (moos) k.haut([ring(0.84, 0.62), ring(0.56, 0.95), ring(0, 1.02)], { farbe: MOOS[g > 0.6 ? 0 : 1], muster: 'stift', linie: 0 }, 0.3);
  }));
}
export function pilz(k: Bastler, x: number, zz: number, g: number, farbe: string, fein: boolean, dreh: number): void {
  const n = fein ? 10 : 6;
  k.bei(lage(x, -0.02, zz, dreh, 0.08), () => k.stueck(() => {
    k.drehkoerper([[0.2 * g, -0.05], [0.13 * g, 0.3 * g], [0.13 * g, 0.7 * g]], 7, { farbe: FARBE.creme, muster: 'papier', linie: 1.1 });
    k.bei(lage(0, 0.62 * g, 0), () => { k.drehkoerper([[0.13 * g, 0.03], [0.48 * g, 0], [0.56 * g, 0.08 * g], [0.44 * g, 0.34 * g], [0.2 * g, 0.47 * g], [0, 0.5 * g]], n, { farbe, muster: 'stift', linie: 1.3 }, 0.2); for (let i = 0; i < (fein ? 6 : 4); i++) k.bei(lage(0, 0, 0, i * 1.05 + (i % 2) * 0.3), () => k.bei(lage(0, (i % 2 ? 0.25 : 0.4) * g, (i % 2 ? 0.505 : 0.33) * g, 0, i % 2 ? -0.62 : -1.02), () => k.blatt(kreis((i % 2 ? 0.075 : 0.06) * g, 7), { farbe: '#fffdf4' }, [], 0.012))); });
  }));
}

export function baueUferzeug(k: Bastler, laub: Laubnetz, streu: Streu, z: Zufall, fein: boolean): void {
  FLUSSSTEINE.forEach((s, i) => trittstein(k, s.x, s.z, i * 1.7, z, fein, STEIN[i % 3]!));
  stamm(k, laub, z, fein);
  steg(k, z);
  for (const s of streu.steine) findling(k, s.x, s.y, s.z, s.g, z, fein);
  for (const s of streu.pilze) { k.bei(amBoden(s.x, 0.015, s.z), () => k.fleck(FLECK.rund, 0.5 * s.g, 0.5 * s.g, FARBE.loch, 0.3, 0.3)); pilz(k, s.x, s.z, s.g, s.farbe, fein, s.w); }
}
/** Der umgestürzte Stamm quer über dem Zulauf: rund, oben ein Streifen Moos, an den Enden sieht man die Jahresringe. */
function stamm(k: Bastler, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const { a, b, r, y } = FLUSSSTAMM, dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = fein ? 12 : 8, mitte = y - r;
  // +z läuft den Stamm entlang.
  k.bei(lage(a.x, 0, a.z, Math.atan2(dx, dz)), () => {
    for (const s of [0.5, l - 0.5]) k.bei(amBoden(0, 0.012, s), () => k.fleck(FLECK.rund, 0.95, 0.9, FARBE.loch, 0.45, 0.45));
    k.stueck(() => {
      k.bei(lage(0, mitte, -0.35, 0, R), () => k.drehkoerper([[r * 1.22, 0], [r * 1.05, 0.5], [r, 1.4], [r * 0.98, l * 0.6], [r * 0.9, l + 0.7]], n, { ...RINDE, quer: true, gross: 1.4 }));
      for (const [s, g, dreh] of [[-0.35, 1.22, Math.PI], [l + 0.35, 0.9, 0]] as const) k.bei(lage(0, mitte, s, dreh), () => { k.blatt(kreis(r * g, n), { farbe: '#e6c491', muster: 'papier', linie: 1.4 }); for (const t of [0.7, 0.42, 0.18]) k.bogen(0, 0, r * g * t, '#a87b4e', 1.3, 0, 6.283, n); });
      // Zwei Stützen aus Aststummeln, dazu einer, der noch ein Blatt trägt.
      for (const [s, w, g] of [[1.4, 1.3, 0.55], [l - 1.3, -1.4, 0.5], [l * 0.45, -0.9, 0.7]] as const) k.bei(lage(0, mitte, s, 0, 0, -w), () => k.drehkoerper([[0.17, r * 0.8], [0.12, r + g], [0, r + g + 0.04]], 6, RINDE));
    });
    k.stueck(() => { for (const [s, t, b2] of [[l * 0.2, 0.9, 0.38], [l * 0.52, 1.1, 0.42], [l * 0.83, 0.75, 0.36]] as const) k.bei(lage(0, y - 0.115, s), () => k.kugel(b2, 9, { farbe: MOOS[t > 1 ? 1 : 0], muster: 'stift', linie: 0 }, 0.12)); });
  });
  const rx = dx / l, rz = dz / l;
  for (let i = 0; i < (fein ? 26 : 14); i++) { const s = 0.4 + z() * (l - 0.8), seite = z() < 0.5 ? -1 : 1, x = a.x + rx * s - rz * seite * r * 0.8, zz = a.z + rz * s + rx * seite * r * 0.8; laub.halm([x, mitte + 0.25, zz], z() * 6.28, { hoch: 0.25 + z() * 0.25, breit: 0.09, aus: 0.3, farbe: i % 2 ? '#8dbb63' : '#6fa556', form: i % 3 ? FORM.wedel : FORM.blatt, teile: 2 }); }
}
/** Der Steg: Bretter auf vier Pfählen, einer davon ragt hoch, daran macht man fest. */
function steg(k: Bastler, z: Zufall): void {
  const { x, z: zz, b, t, y } = STEG, brett: Anstrich = { farbe: '#d3a468', muster: 'dielen', linie: 1.4 }, n = 5;
  k.bei(amBoden(x, 0.015, zz), () => k.fleck(FLECK.kasten, b / 2 + 0.35, t / 2 + 0.35, FARBE.loch, 0.4, 0.4));
  k.bei(lage(x, 0, zz), () => k.stueck(() => {
    for (let i = 0; i < n; i++) k.bei(lage(-b / 2 + ((i + 0.5) * b) / n, y - 0.09, (z() - 0.5) * 0.08, (z() - 0.5) * 0.03), () => k.quader(b / n - 0.04, 0.09, t + 0.12, { ...brett, farbe: i % 2 ? '#d3a468' : '#c99859', quer: true }));
    for (const s of [-1, 1]) k.bei(lage(0, y - 0.24, s * t * 0.32), () => k.quader(b + 0.1, 0.13, 0.14, RINDE));
    for (const [px, pz, h] of [[-1, -1, 0.95], [-1, 1, 0.5], [1, -1, 0.4], [1, 1, 0.4]] as const) k.bei(lage(px * (b / 2 - 0.02), GRUND, pz * (t / 2 + 0.03)), () => k.drehkoerper([[0.13, 0], [0.12, h - GRUND], [0.05, h - GRUND + 0.08], [0, h - GRUND + 0.08]], 7, RINDE));
    k.bei(lage(-b / 2 + 0.02, 0.72, -t / 2 - 0.03), () => { for (const h of [0, 0.06, 0.12]) k.bei(lage(0, h, 0), () => k.drehkoerper([[0.13, -0.03], [0.17, 0], [0.13, 0.03]], 8, { farbe: '#f0e2bd', linie: 0.9 })); });
  }));
}
void ART;

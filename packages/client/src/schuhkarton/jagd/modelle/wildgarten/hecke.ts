/**
 * Die Hecke ringsum: dicht, hoch und voller Blüten, niemand kommt hindurch. Gebaut aus dicken Laubballen, davor stehen Blätter aus dem Laubwerk heraus. Jedes Stück ist EIN Gegenstand: Steht
 * die Kamera darin oder dahinter, wird es im Ganzen durchscheinend. Wo der Fluss hindurchgeht, ist unten ein Bogen aus Wurzeln, am linken Arm mit einem Gitter davor.
 */
import type { Bone } from 'three';

import { BADECKE, FLUSS, FLUSSBOGEN, SCHNEISE, WILDGARTEN, WILDHECKE } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, type Zufall } from '../formen';
import { ART, FORM, type Laubnetz, type P3 } from './laubwerk';

const W = WILDGARTEN, H = WILDHECKE;
export const HECKENGRUEN = { tief: ['#3f7a4a', '#478450', '#3a7148'], mitte: ['#559454', '#5f9e57', '#4e8c52'], hell: ['#7ab561', '#8ac367', '#6faa5b'] } as const;
const BLUETEN = ['#fffaf0', '#f3b6c4', '#fffaf0', '#f7d774', '#e98fa6'] as const;
const LAENGE = 2.35;

/** Eine Reihe: von hier nach dort, `nx`/`nz` zeigt aus dem Garten hinaus, `dick`: so viel Platz ist dahinter. */
interface Reihe { x0: number; z0: number; x1: number; z1: number; nx: number; nz: number; dick: number }
const REIHEN: readonly Reihe[] = [
  { x0: W.x0, z0: W.z0, x1: W.x0, z1: W.z1, nx: -1, nz: 0, dick: H.dick }, { x0: W.x0, z0: W.z1, x1: W.x1, z1: W.z1, nx: 0, nz: 1, dick: H.dick },
  { x0: W.x1, z0: BADECKE.z - 1.2, x1: W.x1, z1: W.z1, nx: 1, nz: 0, dick: H.dick }, { x0: W.x0, z0: W.z0, x1: BADECKE.x, z1: W.z0, nx: 0, nz: -1, dick: 0.8 },
  { x0: 32.7, z0: BADECKE.z, x1: W.x1 + 0.4, z1: BADECKE.z, nx: 0, nz: -1, dick: H.dick },
];
/** Hier geht der Fluss hindurch. */
const zu = FLUSS.zulauf[0]!, links = FLUSS.links.at(-1)!;
const DURCHLASS = [{ x: zu.x, z: zu.z, art: 'zulauf' }, { x: links.x, z: links.z, art: 'gitter' }, { x: FLUSSBOGEN.x, z: FLUSSBOGEN.z, art: 'damm' }] as const;
const BOGEN = { b: FLUSSBOGEN.b, h: FLUSSBOGEN.h } as const;

/** Ein runder Laubballen: `b` breit, `t` tief, von `y0` bis `y1`, jede Seite ein wenig anders. */
export function laubballen(k: Bastler, b: number, t: number, y0: number, y1: number, a: Anstrich, z: Zufall, n: number, stufen: readonly P2[] = [[0.8, 0], [1.02, 0.26], [0.98, 0.56], [0.7, 0.84], [0, 1]]): void {
  const beule = Array.from({ length: n }, () => 0.9 + z() * 0.2), dreh = z() * 6.28;
  k.haut(stufen.map(([g, h]) => beule.map((q, j): [number, number, number] => { const w = dreh - (j / n) * 2 * Math.PI, r = g * q; return [Math.cos(w) * r * (b / 2), y0 + (y1 - y0) * (h + (h > 0 && h < 1 ? (q - 1) * 0.35 : 0)), Math.sin(w) * r * (t / 2)]; })), a, -1);
}

export function baueHecke(k: Bastler, hecke: Bone, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const n = fein ? 8 : 5;
  for (const [nr, r] of REIHEN.entries()) {
    const lang = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), tx = (r.x1 - r.x0) / lang, tz = (r.z1 - r.z0) / lang, dreh = Math.atan2(-tz, tx);
    // Vor dem Mäher bleibt eine Lücke, genau so breit wie die Schneise: Das Stück darin brennt heraus und wächst wieder zu, das baut der Fluchtweg selbst.
    const grenzen = r.nz === 1 ? [0, SCHNEISE.x - SCHNEISE.b / 2 - r.x0, SCHNEISE.x + SCHNEISE.b / 2 - r.x0, lang] : [0, lang];
    for (let g = 0; g + 1 < grenzen.length; g++) {
      if (r.nz === 1 && g === 1) continue;
      const von = grenzen[g]!, bis = grenzen[g + 1]!, m = Math.max(1, Math.round((bis - von) / LAENGE)), l = (bis - von) / m;
      for (let i = 0; i < m; i++) {
        const s = von + (i + 0.5) * l, mitte = r.dick / 2 + (z() - 0.5) * 0.12, x = r.x0 + tx * s + r.nx * mitte, zz = r.z0 + tz * s + r.nz * mitte;
        const loch = DURCHLASS.some((d) => Math.abs((d.x - r.x0) * tx + (d.z - r.z0) * tz - s) < BOGEN.b / 2 + l * 0.42 && Math.abs((d.x - r.x0) * r.nx + (d.z - r.z0) * r.nz) < 0.5), hoch = H.hoch + (z() - 0.35) * 0.7;
        k.an(hecke, () => k.bei(lage(x, 0, zz, dreh), () => k.stueck(() => {
          const t = r.dick + 0.36, ton = (nr + i) % 3;
          // Hinten ein dunkler Kern, damit zwischen zwei Ballen nichts hindurchscheint.
          k.bei(lage(0, loch ? BOGEN.h + 0.5 : -0.05, 0), () => k.quader(l - 0.03, (loch ? H.hoch - BOGEN.h - 0.5 : H.hoch) - 0.75, r.dick * 0.55, { farbe: '#2f5f3f', muster: 'stift', gross: 2, linie: 0 }));
          if (!loch) laubballen(k, l * 1.3, t, -0.25, 3 + z() * 0.4, { farbe: HECKENGRUEN.tief[ton]!, muster: 'stift', gross: 2, linie: fein ? 1.2 : 0 }, z, n);
          k.bei(lage((z() - 0.5) * 0.5, 0, 0.02), () => laubballen(k, l * 1.24, t * 0.98, loch ? BOGEN.h + 0.1 : 1.9 + z() * 0.4, hoch, { farbe: HECKENGRUEN.mitte[ton]!, muster: 'stift', gross: 2, linie: 1.3 }, z, n));
          k.bei(lage((z() - 0.5) * 0.9, 0, 0), () => laubballen(k, l * 0.86, t * 0.8, hoch - 1.35, hoch + 0.32, { farbe: HECKENGRUEN.hell[(ton + i) % 3]!, muster: 'stift', gross: 2, linie: 1.2 }, z, n));
        })));
        // Blätter und Blüten auf der Seite zum Garten. Unten die dunklen, oben, wo Sonne hinkommt, die hellen.
        const viele = Math.round(l * (fein ? 15 : 6.5));
        for (let j = 0; j < viele; j++) {
          const q = s + (z() - 0.5) * l * 1.05, y = 0.12 + z() ** 0.85 * (hoch - 0.25), oben = y / H.hoch;
          if (loch && y < BOGEN.h + 0.55) continue;
          // Der Bauch der Ballen steht weiter vor als ihr Fuß.
          const vor = 0.04 + 0.13 * Math.sin(Math.min(1, oben * 1.15) * Math.PI) - (y > 4.4 ? (y - 4.4) * 0.55 : 0), px = r.x0 + tx * q - r.nx * vor, pz = r.z0 + tz * q - r.nz * vor, g = 0.34 + z() * 0.26, kipp = (z() - 0.5) * 1.5, faellt = 0.35 + z() * 0.75;
          const quer: P3 = [tx * Math.cos(kipp) * g * 0.62, Math.sin(kipp) * g * 0.62, tz * Math.cos(kipp) * g * 0.62], ab: P3 = [(-r.nx * 0.55 - tx * Math.sin(kipp) * 0.6) * g, -faellt * g * 0.9, (-r.nz * 0.55 - tz * Math.sin(kipp) * 0.6) * g];
          const toene = oben > 0.62 ? HECKENGRUEN.hell : oben > 0.3 ? HECKENGRUEN.mitte : ['#4e8c52', '#478450', '#559454'];
          laub.blatt([px, y, pz], ab, quer, toene[j % 3]!, FORM.buschel, 0.32, ART.hecke, [px, pz], 0.96 + z() * 0.2);
        }
        // Blüten in Büscheln: Jede Handbreit eine sähe nach Tapete aus.
        if (z() < 0.72) {
          const bx = s + (z() - 0.5) * l * 0.5, by = 1.1 + z() * 3.3, farbe = BLUETEN[Math.floor(z() * 5)]!, wie = 4 + Math.floor(z() * (fein ? 7 : 4));
          for (let j = 0; j < wie; j++) {
            const w = z() * 6.28, weit = Math.sqrt(z()) * 0.75, q = bx + Math.cos(w) * weit, y = by + Math.sin(w) * weit * 0.8;
            if (loch && y < BOGEN.h + 0.6) continue;
            laub.bluete([r.x0 + tx * q - r.nx * (0.3 + z() * 0.08), y, r.z0 + tz * q - r.nz * (0.3 + z() * 0.08)], [-r.nx + (z() - 0.5) * 0.6, 0.25 + z() * 0.4, -r.nz + (z() - 0.5) * 0.6], 0.13 + z() * 0.07, farbe, 0.32, ART.hecke);
          }
        }
      }
    }
  }
  // Wo zwei Reihen aufeinanderstoßen, bliebe außen eine Ecke frei, und man sähe durch den Spalt hinaus.
  k.an(hecke, () => { for (const [i, [x, zz]] of ([[W.x0, W.z1], [W.x1, W.z1], [W.x0, W.z0]] as const).entries()) k.bei(lage(x + Math.sign(x) * 0.62, 0, zz + (zz === W.z1 ? 0.62 : -0.5)), () => k.stueck(() => {
    laubballen(k, 2.5, 2.5, -0.25, 3.4, { farbe: HECKENGRUEN.tief[i]!, muster: 'stift', gross: 2, linie: fein ? 1.2 : 0 }, z, n);
    laubballen(k, 2.3, 2.3, 2, H.hoch + 0.1, { farbe: HECKENGRUEN.mitte[i]!, muster: 'stift', gross: 2, linie: 1.3 }, z, n);
    laubballen(k, 1.6, 1.6, 3.7, H.hoch + 0.45, { farbe: HECKENGRUEN.hell[i]!, muster: 'stift', gross: 2, linie: 1.2 }, z, n);
  })); });
  // Alles daran gehört zur Hecke: Für das Alien wird es mit ihr niedrig.
  k.an(hecke, () => { for (const d of DURCHLASS) durchlass(k, d.x, d.z, d.art, z, fein); });
}

/** Der Bogen aus Wurzeln und Steinen, durch den der Fluss kommt oder geht. Dahinter wird es dunkel. */
function durchlass(k: Bastler, x: number, zz: number, art: (typeof DURCHLASS)[number]['art'], z: Zufall, fein: boolean): void {
  const holz: Anstrich = { farbe: '#8a6547', muster: 'dielen', linie: 1.3 }, b = BOGEN.b / 2 + 0.25, h = BOGEN.h;
  // +z zeigt aus dem Garten hinaus.
  k.bei(lage(x, 0, zz, art === 'zulauf' ? -Math.PI / 2 : 0), () => {
    k.bei(lage(0, 0, H.dick - 0.1, Math.PI), () => k.blatt(kasten(BOGEN.b + 0.7, h + 1.7).map(([p, q]): P2 => [p, q + 0.55]), { farbe: '#16302c' }));
    for (const s of [-1, 1]) k.bei(lage(s * (b + 0.22), -0.7, H.dick / 2 + 0.2), () => k.quader(0.3, h + 1.1, H.dick - 0.5, { farbe: '#25483a', muster: 'stift', linie: 0 }));
    // Links, rechts und darüber wächst die Hecke bis an die Wurzeln.
    k.stueck(() => {
      for (const s of [-1, 1]) for (const [vor, weg, oben, i] of [[0.55, 0.95, 2.5, 0], [0.85, 1.5, 3.4, 1]] as const) k.bei(lage(s * (b + weg * 0.72), 0, vor), () => laubballen(k, 1.5, 1.5, -0.3, oben, { farbe: HECKENGRUEN.tief[i]!, muster: 'stift', gross: 2, linie: 1.2 }, z, fein ? 8 : 6));
      for (const [p, i] of [[-0.95, 1], [0, 0], [0.95, 2]] as const) k.bei(lage(p, 0, 0.62), () => laubballen(k, 1.7, 1.35, h - 0.02 - Math.abs(p) * 0.32, h + 1.5, { farbe: HECKENGRUEN.mitte[i]!, muster: 'stift', gross: 2, linie: 1.2 }, z, fein ? 8 : 6));
    });
    k.stueck(() => {
      for (const [i, r] of [[0, 0.24], [1, 0.16]] as const) k.schlauch(Array.from({ length: 9 }, (_, j): [number, number, number] => { const w = Math.PI * (j / 8), u = 1 + i * 0.12; return [Math.cos(w) * (b + 0.05) * u + (z() - 0.5) * 0.14, -0.55 + Math.sin(w) ** 0.8 * (h + 0.62) * u, -0.06 - i * 0.1 + (z() - 0.5) * 0.1]; }), (t) => r * (1.25 - Math.sin(t * Math.PI) * 0.35), fein ? 7 : 5, holz);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.schlauch([[s * (b - 0.05), 0.5 + i * 0.5, -0.05], [s * (b + 0.4), 0.2 + i * 0.25, -0.25], [s * (b + 0.55 + i * 0.25), -0.1, -0.3 - i * 0.12]], (t) => 0.13 - t * 0.08, 5, holz);
    });
    if (art === 'gitter') k.stueck(() => {
      const eisen: Anstrich = { farbe: '#6d7a7c', muster: 'stift', linie: 1.2 };
      for (let i = 0; i < 6; i++) { const p = -BOGEN.b / 2 + ((i + 0.5) * BOGEN.b) / 6, oben = -0.55 + Math.sin(Math.acos(p / b)) ** 0.8 * (h + 0.5); k.bei(lage(p, -0.65, 0.1), () => k.drehkoerper([[0.065, 0], [0.065, oben + 0.65]], 6, eisen)); }
      for (const y of [0.35, 1.15]) k.bei(lage(-BOGEN.b / 2 - 0.1, y, 0.1, 0, 0, -Math.PI / 2), () => k.drehkoerper([[0.055, 0], [0.055, BOGEN.b + 0.2]], 6, eisen));
    });
    k.bei(amBoden(0, 0.4, 0.75), () => k.fleck(FLECK.kante, BOGEN.b / 2 + 0.2, 0.7, '#0f2622', 0.7, 0.7));
  });
}

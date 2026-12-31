/**
 * Der Riesenbaum auf der Insel, von außen. Der Stamm steht unten als Ring aus Holz da, denn er ist hohl (was darin ist, baut „ameisen“): Durch das Loch zwischen zwei Wurzeln
 * geht man hinein, und das Alien schaut von oben in den abgesägten Stumpf. Ringsum führen Baumpilze hinauf auf den breiten Ast. Die Krone hängt über allem und besteht aus
 * einzelnen Ballen; was davon zwischen Kamera und Figur gerät, scheint durch. Für das Alien fehlen sie und der Stamm darüber, dort stehen nur ein paar Striche.
 */
import type { Bone } from 'three';

import { BAUMLOCH, BAUMPILZE, EICHHORNAST, PILZMASS, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { HECKENGRUEN, laubballen } from './hecke';
import { ART, FORM, type Laubnetz, type P3 } from './laubwerk';

const B = RIESENBAUM, L = BAUMLOCH;
/** So hoch bleibt der Stamm für das Alien stehen. */
export const STUMPF = 2;
const RINDE: Anstrich = { farbe: '#a07652', muster: 'dielen', gross: 2, quer: true, linie: 1.5 }, HELL: Anstrich = { farbe: '#b98a5c', muster: 'dielen', linie: 1.3 };
/** So weit ist es bis zur Rinde: unten ausgestellt, mit Buckeln, darin tiefe Rinnen. */
function dicke(w: number, y: number, rinne: number): number {
  const fuss = 0.5 * Math.exp(-y * 1.1), oben = y > 11 ? (y - 11) ** 1.5 * 0.09 : 0;
  return B.r - 0.12 - 0.022 * Math.min(y, 11) + fuss + oben + 0.1 * Math.sin(w * 3 + y * 0.35 + 1) + 0.07 * Math.sin(w * 7 - y * 0.5) - rinne * (0.13 + 0.03 * Math.sin(w * 5));
}
const an = (w: number, r: number, y: number): [number, number, number] => [Math.cos(w) * r, y, Math.sin(w) * r];

export function baueBaum(k: Bastler, bones: { fest: Bone; oben: Bone; krone: Bone; schnitt: Bone }, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const n = fein ? 40 : 24, hier = lage(B.x, 0, B.z);
  k.an(bones.fest, () => k.bei(hier, () => { stumpf(k, z, n); wurzeln(k, z, fein); for (const p of BAUMPILZE) pilz(k, p.x - B.x, p.y, p.z - B.z, fein); }));
  k.an(bones.oben, () => k.bei(hier, () => stamm(k, z, n)));
  bewuchs(laub, z, fein);
  k.an(bones.schnitt, () => k.bei(hier, () => skizze(k, n)));
  k.an(bones.fest, () => ast(k, laub, z, fein));
  k.an(bones.krone, () => k.bei(hier, () => krone(k, laub, z, fein)));
}

/** Unten: ein Ring aus Holz mit einer Lücke. */
function stumpf(k: Bastler, z: Zufall, n: number): void {
  const halb = L.b / 2 / B.r, ab = L.w + halb, bis = L.w - halb + 2 * Math.PI, m = n - 4, innen = B.hohl + 0.12;
  k.stueck(() => {
    const quer = (w: number, y0: number, y1: number, rinne: number): [number, number, number][] => [an(w, dicke(w, y0, rinne), y0), an(w, dicke(w, (y0 + y1) / 2, rinne), (y0 + y1) / 2), an(w, dicke(w, y1, rinne), y1), an(w, innen, y1), an(w, innen, y0)];
    const zu = (r: [number, number, number][]): [number, number, number][] => { const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length, s[2] + p[2] / r.length] as [number, number, number], [0, 0, 0] as [number, number, number]); return r.map(() => c); };
    const wand = Array.from({ length: m + 1 }, (_, i) => quer(ab + ((bis - ab) * i) / m, -0.06, STUMPF, i % 2));
    k.haut([zu(wand[0]!), ...wand, zu(wand.at(-1)!)], RINDE, 0.35);
    const sturz = Array.from({ length: 4 }, (_, i) => quer(L.w - halb - 0.01 + ((2 * halb + 0.02) * i) / 3, L.h, STUMPF, i % 2));
    k.haut([zu(sturz[0]!), ...sturz, zu(sturz.at(-1)!)], RINDE, 0.35);
  });
  // Um das Loch ein dicker Wulst aus Rinde, und warmes Licht von drinnen.
  k.bei(lage(Math.cos(L.w) * (B.r + 0.2), 0, Math.sin(L.w) * (B.r + 0.2), Math.PI / 2 - L.w), () => {
    k.stueck(() => {
      for (const [i, r] of [[0, 0.2], [1, 0.13]] as const) k.schlauch(Array.from({ length: 11 }, (_, j): P3 => { const w = -0.06 * Math.PI + 1.12 * Math.PI * (j / 10), u = 1 + i * 0.2; return [Math.cos(w) * (L.b / 2 + 0.14) * u + (z() - 0.5) * 0.06, 0.35 + Math.sin(w) * (L.h - 0.2) * (1 + i * 0.1), 0.06 - i * 0.1 + (z() - 0.5) * 0.06]; }), (t) => r * (1.3 - 0.4 * Math.sin(t * Math.PI)), 6, HELL);
    });
    k.bei(lage(0, 0.85, -0.5), () => k.fleck(FLECK.schein, 1.5, 1.5, '#ffb347', 0.55, 0.9));
    k.bei(amBoden(0, 0.02, 0.75), () => k.fleck(FLECK.schein, 1.2, 1.3, '#ffc56b', 0.34, 0.6));
  });
}
function stamm(k: Bastler, z: Zufall, n: number): void {
  const hoehen = [STUMPF, 3.2, 4.8, 6.6, 8.4, 10.2, 11.8, 13.4, 15.2, 17];
  k.stueck(() => {
    k.haut(hoehen.map((y) => Array.from({ length: n }, (_, j) => { const w = -(j / n) * 2 * Math.PI + y * 0.022; return an(w, dicke(w, y, j % 2), y); })), RINDE, 0.35);
    // Die Rinnen mit der Feder nachgezogen, mal ein Stück ausgelassen.
    for (let j = 1; j < n; j += 2) for (let i = 0; i + 1 < hoehen.length; i++) if (z() < 0.8) { const [y0, y1] = [hoehen[i]!, hoehen[i + 1]!], p = (y: number): P3 => { const w = -(j / n) * 2 * Math.PI + y * 0.022; return an(w, dicke(w, y, 1) + 0.02, y); }; k.linie(p(y0), p(y1), 1 + z() * 1.4, '#5b3d2b'); }
    // Astlöcher, und Moos, wo es feucht ist.
    for (const [w, y, r] of [[1.9, 5.4, 0.42], [3.7, 3.6, 0.3], [5.3, 8.2, 0.36], [2.7, 9.6, 0.26]] as const) k.bei(lage(Math.cos(w) * (dicke(w, y, 0) + 0.03), y, Math.sin(w) * (dicke(w, y, 0) + 0.03), Math.PI / 2 - w), () => { k.blatt(kreis(r * 1.35, 10).map(([a, b]): P2 => [a, b * 1.2]), { ...HELL, linie: 1.3 }); k.blatt(kreis(r, 9).map(([a, b]): P2 => [a * 0.9, b * 1.15]), { farbe: '#3d2a22', linie: 1.1 }, [], 0.02); });
  });
}
/** Efeu klettert in zwei Strängen hinauf, und ringsum wächst Moos: So sieht man, wie alt er ist. Rings um die Stelle, an der der Stumpf für das Alien aufhört, steht ein Kranz davon. */
function bewuchs(laub: Laubnetz, z: Zufall, fein: boolean): void {
  const setze = (w: number, y: number, g: number, farbe: string, form: number): void => {
    const r = dicke(w, y, 0) + 0.05 + z() * 0.1, x = B.x + Math.cos(w) * r, zz = B.z + Math.sin(w) * r, kipp = (z() - 0.5) * 1.6, tx = -Math.sin(w), tz = Math.cos(w);
    laub.blatt([x, y + g * 0.5, zz], [(tx * Math.sin(kipp) + Math.cos(w) * 0.22) * g, -Math.cos(kipp) * g, (tz * Math.sin(kipp) + Math.sin(w) * 0.22) * g], [tx * Math.cos(kipp) * g * 0.55, Math.sin(kipp) * g * 0.55, tz * Math.cos(kipp) * g * 0.55], farbe, form, 0.12, y > STUMPF - 0.1 ? ART.krone : ART.luft, [x, zz]);
  };
  const efeu = ['#4f8f4c', '#63a556', '#3f7d47', '#79b75f'];
  for (const [ab, dreht, hoch, zahl] of [[2.35, 0.13, 10.5, 170], [4.55, -0.1, 7.5, 120], [0.35, 0.05, 5, 70]] as const) for (let i = 0; i < zahl * (fein ? 1 : 0.55); i++) { const h = z() ** 1.2, y = 0.3 + h * hoch, w = ab + dreht * y + (z() - 0.5) * (0.62 - 0.42 * h) * (0.7 + 0.5 * Math.sin(y * 1.7)); setze(w, y, 0.34 + z() * 0.24, efeu[i % 4]!, FORM.efeu); }
  for (let i = 0; i < (fein ? 110 : 60); i++) { const w = z() * 6.283; if (Math.abs(Math.atan2(Math.sin(w - L.w), Math.cos(w - L.w))) > 0.32) setze(w, STUMPF - 0.25 + z() * 0.5 + 0.25 * Math.sin(w * 4), 0.3 + z() * 0.2, i % 3 ? '#8fb556' : '#7ba64f', FORM.buschel); }
}
/** Für das Alien: die Schnittfläche mit Jahresringen, und darüber nur mit dem Stift angedeutet, wo der Stamm weitergeht. So bleiben die Pilze zu sehen und alles dahinter auch. */
function skizze(k: Bastler, n: number): void {
  const r = (w: number): number => dicke(w, STUMPF, 0) - 0.02, rand = (g: number): P2[] => Array.from({ length: n }, (_, j): P2 => { const w = (j / n) * 2 * Math.PI, q = B.hohl + 0.12 + (r(-w) - B.hohl - 0.12) * g; return [Math.cos(w) * q, Math.sin(w) * q]; });
  k.bei(amBoden(0, STUMPF + 0.012, 0), () => { k.blatt(rand(1), { farbe: '#e6c491', muster: 'papier', linie: 1.6 }, [[...rand(0)].reverse()]); for (const g of [0.3, 0.55, 0.8]) k.zug(rand(g), '#b2834f', 1.3, 0.01, true); });
  for (let j = 0; j < 14; j++) for (const [y0, y1] of [[STUMPF, 4.6], [5.4, 8.2], [8.8, 11.4]] as const) { const w = (j / 14) * 2 * Math.PI + y0; k.linie(an(w, dicke(w, y0, 0), y0), an(w, dicke(w, y1, 0), y1), 1.4, '#7d5a3e'); }
}
function wurzeln(k: Bastler, z: Zufall, fein: boolean): void {
  // Zwischen zwei von ihnen liegt das Loch; davor bleibt frei.
  for (let i = 0; i < 9; i++) {
    const w = L.w + 0.52 + (i / 8) * (2 * Math.PI - 1.04) + (i % 8 ? (z() - 0.5) * 0.2 : 0), weit = B.wurzel - 0.2 + z() * 0.9, krumm = (z() - 0.5) * 0.7;
    // Am untersten Pilz fängt die Treppe an: Dort steht keine.
    if (Math.abs(Math.atan2(Math.sin(w - 0.1), Math.cos(w - 0.1))) < 0.5) continue;
    k.stueck(() => {
      const p: P3[] = [[3.0, 1.35], [3.45, 0.8], [4.3, 0.3], [weit, 0.04], [weit + 0.8, -0.12]].map(([r, y], j) => an(w + (krumm * j * j) / 16, r!, y!));
      // Innen im Baum schaut nur ihre Spitze heraus, wenn der Stamm gerade durchscheint.
      k.schlauch(p, (t) => (t < 0.1 ? 0.2 : 0.66 - 0.54 * t), fein ? 8 : 6, RINDE);
      if (i % 2) k.schlauch([an(w, 3.7, 0.5), an(w + 0.16, 4.5, 0.18), an(w + 0.3, 5.2, -0.06)], (t) => 0.28 - 0.18 * t, 6, RINDE);
    });
    if (i % 3 === 1) k.bei(lage(...an(w, 4, 0.72)), () => k.kugel(0.44, 7, { farbe: '#8fb556', muster: 'stift', linie: 0 }, 0.2));
  }
}
/** Ein Baumpilz, breit genug zum Stehen: oben flach, mit hellem Rand, damit man jede Stufe von weitem sieht. */
function pilz(k: Bastler, x: number, y: number, zz: number, fein: boolean): void {
  const w = Math.atan2(zz, x), n = fein ? 18 : 11, b = PILZMASS.b / 2;
  // +z zeigt vom Stamm weg.
  k.bei(lage(x, y, zz, Math.PI / 2 - w), () => k.stueck(() => {
    const um: P2[] = Array.from({ length: n }, (_, i): P2 => { const v = (i / n) * 2 * Math.PI; return [Math.cos(v) * (b + 0.1), Math.sin(v) * b * (Math.sin(v) > 0 ? 1.15 : 1)]; });
    k.polster(um, [[0.42, -PILZMASS.dick - 0.32], [0.8, -PILZMASS.dick - 0.06], [1, -PILZMASS.dick * 0.62], [1.02, -0.1], [0.95, 0]], { farbe: '#ffe9bf', muster: 'stift', linie: 1.5 }, 0.2);
    k.bei(amBoden(0, 0, 0), () => {
      for (const [g, farbe, linie, h] of [[0.95, '#fbeecb', 0, 0], [0.82, '#ef9d4e', 1.1, 0.012], [0.58, '#e07f3a', 0, 0.024], [0.34, '#f3b368', 0, 0.036]] as const) k.blatt(um.map(([p, q]): P2 => [p * g, q * g + (1 - g) * 0.28]), { farbe, muster: 'stift', linie }, [], h);
    });
  }));
}
/** Der breite Ast: oben flach und mit Moos bewachsen, darauf läuft man. */
function ast(k: Bastler, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const { von, bis, b } = EICHHORNAST, dx = bis.x - von.x, dz = bis.z - von.z, l = Math.hypot(dx, dz), dreh = Math.atan2(dx, dz);
  k.bei(lage(von.x, von.y, von.z, dreh), () => k.stueck(() => {
    const schnitt = (s: number, g: number, y = 0, seit = 0): P3[] => [[0.42, 0], [0.5, -0.12], [0.46, -0.42], [0.26, -0.66], [0, -0.74], [-0.26, -0.66], [-0.46, -0.42], [-0.5, -0.12], [-0.42, 0]].map(([p, q]): P3 => [p! * b * g + seit, q! * b * 0.8 * g + y, s]);
    k.haut([schnitt(-1.6, 0.01, -0.4), schnitt(-1.6, 1.35, 0), schnitt(-0.4, 1.18, 0), schnitt(l * 0.4, 1.03, 0), schnitt(l, 0.94, 0), schnitt(l + 0.5, 0.8, -0.04, 0.05), schnitt(l + 0.5, 0.01, -0.3, 0.05)], { ...RINDE, quer: false }, 0.4);
    k.bei(amBoden(0, 0.015, 0), () => k.blatt([[-0.42, 0.7], [-0.52, -l * 0.1], [-0.36, -l * 0.2], [-0.5, -l * 0.33], [-0.3, -l * 0.45], [-0.46, -l * 0.6], [-0.2, -l * 0.78], [-0.34, -l * 0.9], [-0.1, -l - 0.3], [0.2, -l * 0.95], [0.42, -l * 0.8], [0.26, -l * 0.66], [0.5, -l * 0.5], [0.34, -l * 0.36], [0.52, -l * 0.2], [0.5, 0.7]], { farbe: '#93b158', muster: 'stift', gross: 0.7, linie: 0 }));
  }));
  // Was höher ragt als der Weg, ist ein Gegenstand für sich: Sonst würde der ganze Ast durchscheinend, sobald jemand darauf steht.
  k.bei(lage(von.x, von.y, von.z, dreh), () => k.stueck(() => {
    const dick = (s: number, g: number, y: number, seit: number): P3[] => Array.from({ length: 7 }, (_, j): P3 => { const w = -(j / 7) * 2 * Math.PI; return [seit + Math.cos(w) * g, y + Math.sin(w) * g, s]; });
    k.haut([dick(l + 0.35, 0.44, -0.5, 0.05), dick(l + 1.6, 0.36, -0.2, 0.25), dick(l + 3.2, 0.2, 0.4, 0.9), dick(l + 4.4, 0.02, 0.95, 1.3)], { ...RINDE, quer: false }, 0.2);
    for (const [s, seite] of [[l * 0.55, -1], [l + 0.9, 1], [l + 2.2, -1]] as const) k.schlauch([[seite * 0.4, -0.35, s], [seite * 1.4, 0.15, s + 0.7], [seite * 2.2, 0.75, s + 1.1]], (t) => 0.2 - 0.15 * t, 6, RINDE);
  }));
  // Blätter an den Zweigen, nur vorn und an den Seiten: Der Weg bleibt frei.
  const s = Math.sin(dreh), c = Math.cos(dreh);
  for (let i = 0; i < (fein ? 90 : 46); i++) {
    const [seit, laengs, y] = i % 3 === 0 ? [-1.5 - z() * 1, l * 0.55 + 0.7 + z() * 0.7, 0.2 + z() * 0.7] : i % 3 === 1 ? [1 + z() * 1.4, l + 1.3 + z() * 1.4, 0.1 + z() * 1] : [0.3 + (z() - 0.5) * 2.4, l + 2.2 + z() * 2.6, 0.2 + z() * 1.1];
    const x = von.x + s * laengs + c * seit, zz = von.z + c * laengs - s * seit, w = z() * 6.28, g = 0.42 + z() * 0.25;
    laub.blatt([x, von.y + y, zz], [Math.sin(w) * g, -g * (0.1 + z() * 0.5), Math.cos(w) * g], [Math.cos(w) * g * 0.6, (z() - 0.5) * 0.2, -Math.sin(w) * g * 0.6], HECKENGRUEN.hell[i % 3]!, FORM.buschel, 0.5, ART.luft, [x, zz]);
  }
}
/** Mitte, Halbmesser und Höhe je Ballen. Über dem Ast bleibt Luft: Dort steht jemand, und die Kamera schaut darüber hinweg. */
export const KRONENBALLEN: readonly (readonly [x: number, y: number, z: number, r: number])[] = [
  [0, 20.6, 0, 5.4], ...Array.from({ length: 8 }, (_, i) => { const w = i * 0.785 + 0.3; return [Math.cos(w) * 6, 17.3 + (i % 2) * 1.2, Math.sin(w) * 5.8, 3.7 + (i % 3) * 0.35] as const; }), [2.6, 23.4, 1.4, 3.6], [-2.8, 22.8, -1.2, 3.8],
];
function krone(k: Bastler, laub: Laubnetz, z: Zufall, fein: boolean): void {
  const n = fein ? 11 : 8;
  for (const [i, [x, y, zz, r]] of KRONENBALLEN.entries()) {
    k.bei(lage(x, 0, zz), () => k.stueck(() => {
      laubballen(k, r * 2, r * 2, y - r * 0.82, y + r * 0.86, { farbe: HECKENGRUEN.mitte[i % 3]!, muster: 'stift', gross: 3, linie: 1.7 }, z, n, [[0.35, 0], [0.82, 0.12], [1.02, 0.4], [0.9, 0.7], [0.5, 0.93], [0, 1]]);
      k.bei(lage(-r * 0.16, 0, r * 0.12), () => laubballen(k, r * 1.5, r * 1.5, y + r * 0.12, y + r * 1.02, { farbe: HECKENGRUEN.hell[i % 3]!, muster: 'stift', gross: 3, linie: 1.4 }, z, n));
    }));
    // Ringsum stehen Blätter heraus und hängen am unteren Rand: Von dort schaut man meist hinauf.
    for (let j = 0; j < (fein ? 46 : 16); j++) {
      const w = z() * 6.28, h = -0.75 + z() * 1.15, q = Math.sqrt(1 - Math.min(0.96, h * h)) * r * 1.0, g = 0.75 + z() * 0.6, px = B.x + x + Math.cos(w) * q, pz = B.z + zz + Math.sin(w) * q;
      laub.blatt([px, y + h * r * 0.84, pz], [Math.cos(w) * g * 0.7, -g * (0.25 + z() * 0.6), Math.sin(w) * g * 0.7], [-Math.sin(w) * g * 0.62, (z() - 0.5) * 0.3, Math.cos(w) * g * 0.62], (h > 0 ? HECKENGRUEN.hell : HECKENGRUEN.mitte)[j % 3]!, FORM.buschel, 0.9, ART.krone, [px, pz]);
    }
  }
  for (let i = 0; i < 6; i++) { const w = i * 1.05 + 0.5, h = 13.6 + (i % 3) * 0.7; k.stueck(() => k.schlauch([an(w, 2.2, h - 1.4), an(w + 0.1, 3.9, h), an(w + 0.05, 6, h + 1.9), an(w, 7, h + 3)], (t) => 0.85 - 0.5 * t, fein ? 7 : 6, RINDE)); }
}

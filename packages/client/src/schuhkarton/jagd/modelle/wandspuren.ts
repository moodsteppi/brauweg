/**
 * Was die Jahre mit den Wänden gemacht haben. In der Garage bröckelt der Putz, es tropft, und das Alien klebt und kritzelt; in den Zimmern löst sich hier und da die
 * Tapete. Dort bleibt es bei wenigen, blassen Stellen: Davor muss man noch jede Figur sofort sehen. Die Struktur dazwischen steckt in den Mustern (stil-haus.ts).
 * Alles hängt flach an der Wand und an `oben`: Dagegen stößt niemand, und fürs Alien, das von oben hineinschaut, klappt es mit den Wänden weg.
 */
import type { Matrix4 } from 'three';

import { GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { kasten, kreis, type Haus } from './formen';
import { RAUM } from './zimmer';

const R = Math.PI / 2, G = GARAGE;
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const RITZE = '#4b4458', BLECH = papp('#a9b3bd'), DUNKEL = papp('#6d6780');

/** Vor eine Wand der Garage gestellt: `s` von links nach rechts, wie man davorsteht, ist hier gleich die Koordinate der Welt. */
const WAND = {
  nord: (x: number, y: number): Matrix4 => lage(x, y, G.z0 + 0.012),
  sued: (x: number, y: number): Matrix4 => lage(x, y, G.z1 - 0.012, Math.PI),
  west: (z: number, y: number): Matrix4 => lage(G.x0 + 0.012, y, z, R),
  ost: (z: number, y: number): Matrix4 => lage(G.x1 - 0.012, y, z, -R),
} as const;

/** Ein Rand, der nach Bruch aussieht: rundum mal weiter, mal enger. */
function brocken(b: number, h: number, z: () => number, n = 15): P2[] {
  return Array.from({ length: n }, (_, i) => { const w = (i / n) * 2 * Math.PI, r = 0.78 + z() * 0.34; return [(Math.cos(w) * b * r) / 2, (Math.sin(w) * h * r) / 2] as const; });
}
/** Ein Riss läuft im Zickzack von hier nach dort und verzweigt sich einmal. */
function riss(k: Bastler, von: P2, bis: P2, z: () => number, breite = 3.4): void {
  const n = 6, quer = (a: number): P2 => { const w = (z() - 0.5) * 0.5; return [von[0] + (bis[0] - von[0]) * a + w, von[1] + (bis[1] - von[1]) * a + w * 0.4]; };
  const p: P2[] = [von, ...Array.from({ length: n - 1 }, (_, i) => quer((i + 1) / n)), bis];
  for (let i = 0; i < n; i++) k.zug([p[i]!, p[i + 1]!], RITZE, breite * (1 - (i / n) * 0.7), 0.006);
  const a = p[2]!; k.zug([a, [a[0] + 0.5, a[1] - 0.34], [a[0] + 0.62, a[1] - 0.74]], RITZE, breite * 0.45, 0.006);
}
/** Hier fehlt der Putz. Darunter liegen Ziegel; oben am Rand ist es dunkel, weil das Loch tiefer ist als die Wand ringsum. */
function putzloch(k: Bastler, b: number, h: number, same: number): void {
  const z = wuerfel(same), rand = brocken(b, h, z);
  k.blatt(rand.map(([x, y]): P2 => [x * 1.1, y * 1.12]), { farbe: '#c9c3d3', muster: 'stift', linie: 1.1, linienfarbe: '#6d6780' }, [], 0.003);
  k.blatt(rand, { farbe: '#4f4757' }, [], 0.006);
  k.blatt(rand.map(([x, y]): P2 => [x * 0.985, y * 0.95 - h * 0.03]), { farbe: '#d2b9bd', muster: 'ziegel', gross: 2.1 }, [], 0.009);
  // Zwei Steine sind ganz heraus.
  for (const [x, y] of [[-0.18, 0.12], [0.16, -0.16]] as const) k.bei(lage(x * b, y * h, 0.012), () => { k.blatt(kasten(0.76, 0.4), { farbe: '#3b3444', linie: 1.2 }); k.blatt([[-0.38, -0.2], [0.38, -0.2], [0.3, -0.1], [-0.3, -0.1]], { farbe: '#8d6a6a' }, [], 0.003); });
  // Lose Bröckchen am Rand.
  for (let i = 0; i < 4; i++) { const w = z() * 6.28; k.bei(lage(Math.cos(w) * b * 0.62, Math.sin(w) * h * 0.64, 0.004), () => k.blatt(brocken(0.2, 0.16, z, 6), { farbe: '#c9c3d3', linie: 0.8 })); }
}
/** Farbe, die einmal übergelaufen ist: oben breit, unten in Nasen, jede verschieden lang. */
function laeufe(k: Bastler, breit: number, lang: number, farbe: string, same: number): void {
  const z = wuerfel(same), n = Math.round(breit / 0.26);
  k.blatt(kasten(breit, 0.22), { farbe, muster: 'stift' }, [], 0.004);
  for (let i = 0; i < n; i++) { const x = -breit / 2 + ((i + 0.5) * breit) / n, w = 0.05 + z() * 0.05, l = lang * (0.2 + z() * 0.8); k.blatt([[x - w * 1.5, 0], [x - w, -l], [x - w * 0.8, -l - w], [x, -l - w * 1.5], [x + w * 0.8, -l - w], [x + w, -l], [x + w * 1.5, 0]], { farbe, muster: 'stift' }, [], 0.004); }
}
/** Öl: ein dicker Klecks und ringsum immer kleinere. */
function spritzer(k: Bastler, weit: number, farbe: string, same: number): void {
  const z = wuerfel(same);
  k.blatt(brocken(weit * 0.62, weit * 0.52, z, 13), { farbe }, [], 0.004);
  for (let i = 0; i < 11; i++) { const w = z() * 6.28, a = 0.42 + z() * 0.62, r = 0.03 + (1.1 - a) * 0.13 * z(); k.blatt(kreis(r, 7).map(([x, y]): P2 => [x + Math.cos(w) * weit * a * 0.8, y + Math.sin(w) * weit * a * 0.62]), { farbe }, [], 0.004); }
  k.blatt(kasten(0.07, weit * 0.5).map(([x, y]): P2 => [x + 0.08, y - weit * 0.4]), { farbe }, [], 0.004);
}
/** Ein Gitter, hinter dem es dunkel ist. Eine Lamelle hängt schief. */
function luefter(k: Bastler, b: number, h: number): void {
  k.bei(lage(0, -h / 2, 0.05), () => k.brett(b, h, 0.1, BLECH));
  k.bei(lage(0, 0, 0.106), () => k.blatt(kasten(b - 0.36, h - 0.36), { farbe: '#2f2a3c' }));
  const n = 5; for (let i = 0; i < n; i++) k.bei(lage(0, ((i + 0.5) / n - 0.5) * (h - 0.42), 0.13, 0, -0.5, i === 1 ? 0.12 : 0), () => k.blatt(kasten(b - 0.42, 0.13), DUNKEL));
  for (const x of [-1, 1]) for (const y of [-1, 1]) k.bei(lage(x * (b / 2 - 0.1), y * (h / 2 - 0.1), 0.108), () => k.blatt(kreis(0.05, 6), { farbe: '#5f5873' }));
}
/** Ein Rohr an der Wand, alle paar Meter von einer Schelle gehalten; `leck`: Dort ist es umwickelt, und darunter läuft es die Wand hinab. */
function rohr(k: Bastler, lang: number, leck: number): void {
  const r = 0.17, vor = 0.3, m = lang / 2;
  k.schlauch([[-m, 0, -0.05], [-m, 0, vor * 0.8], [-m + 0.24, 0, vor], [m - 0.24, 0, vor], [m, 0, vor * 0.8], [m, 0, -0.05]], r, 7, papp('#8d86a0', 1.3));
  for (const s of [-1, 1]) k.bei(lage(s * m, 0, 0.02), () => k.blatt(kreis(0.36, 10), BLECH));
  for (let x = -m + 1.3; x < m - 0.6; x += 2.7) k.bei(lage(x, 0, 0), () => { k.bei(lage(0, 0.02, vor, 0, 0, R), () => k.bei(lage(0, -0.12, 0), () => k.drehkoerper([[r + 0.05, 0], [r + 0.05, 0.24]], 7, BLECH))); for (const y of [-0.36, 0.36]) k.bei(lage(0, y, 0.03), () => { k.blatt(kasten(0.28, 0.34), BLECH); k.blatt(kreis(0.05, 6), { farbe: '#5f5873' }, [], 0.004); }); });
  k.bei(lage(leck, 0, vor, 0, 0, R), () => k.bei(lage(0, -0.2, 0), () => k.drehkoerper([[r + 0.03, 0], [r + 0.07, 0.08], [r + 0.04, 0.2], [r + 0.08, 0.3], [r + 0.03, 0.4]], 7, { farbe: FARBE.band, muster: 'band', linie: 1 })));
  k.bei(lage(leck, -0.2, 0), () => laeufe(k, 0.5, 2.6, '#7d8f8a', 7));
}
/** „Vermisst": So sucht das Alien nach seinen Haustieren. Unten hängen Streifen zum Abreißen, zwei fehlen schon. */
function vermisst(k: Bastler): void {
  k.blatt([[-1.05, -1.2], [1.05, -1.24], [1.08, 1.5], [-1.02, 1.54]], { farbe: '#fbf4e0', muster: 'papier', linie: 1.3 });
  k.bei(lage(0, 0, 0.004), () => {
    k.zug([[-0.8, 1.28], [0.8, 1.25]], '#c2604f', 9); k.zug([[-0.5, 1.05], [0.5, 1.03]], FARBE.tinte, 3);
    k.zug([[-0.72, -0.72], [0.72, -0.74], [0.74, 0.8], [-0.7, 0.82]], FARBE.tinte, 2, 0, true);
    k.blatt(kreis(0.24, 12).map(([x, y]): P2 => [x, y + 0.42]), { farbe: '#f0c9a0', linie: 1 }, [], 0.002);
    k.blatt([[-0.26, 0.46], [-0.16, 0.7], [0.1, 0.74], [0.27, 0.5], [0.1, 0.58], [-0.1, 0.56]], { farbe: '#6b432c' }, [], 0.006);
    k.blatt([[-0.2, 0.16], [0.2, 0.16], [0.26, -0.24], [-0.26, -0.24]], { farbe: '#5f97a8', linie: 1 }, [], 0.002);
    for (const s of [-1, 1]) { k.zug([[s * 0.12, -0.24], [s * 0.14, -0.58]], FARBE.tinte, 4); k.zug([[s * 0.2, 0.1], [s * 0.44, 0.24]], FARBE.tinte, 3); k.blatt(kreis(0.035, 6).map(([x, y]): P2 => [x + s * 0.09, y + 0.42]), { farbe: FARBE.tinte }, [], 0.008); }
    // Finderlohn: drei Münzen.
    for (const x of [-0.4, 0, 0.4]) k.blatt(kreis(0.13, 10).map(([p, q]): P2 => [p + x, q - 0.95]), { farbe: '#dba63c', linie: 1 }, [], 0.002);
  });
  for (let i = 0; i < 6; i++) if (i !== 1 && i !== 4) k.bei(lage(-0.87 + i * 0.35, -1.22, 0.01, 0, 0.16, (i - 2) * 0.03), () => { k.blatt([[-0.16, 0], [0.16, 0], [0.16, -0.5], [-0.16, -0.5]], { farbe: '#fbf4e0', linie: 1 }); k.zug([[-0.04, -0.12], [-0.04, -0.4]], FARBE.tinte, 1.6, 0.003); k.zug([[0.06, -0.12], [0.06, -0.34]], FARBE.tinte, 1.6, 0.003); });
  k.streifen(-0.8, 1.5, 0.7, 0.24, 0.6); k.streifen(0.85, 1.46, 0.7, 0.24, -0.5);
}
/** Ein altes Plakat: Konzert dreier Monde. Unten rechts ist es abgerissen. */
function plakat(k: Bastler): void {
  k.blatt([[-1.2, -1.7], [0.1, -1.62], [0.32, -1.2], [0.62, -1.28], [0.8, -0.7], [1.2, -0.62], [1.18, 1.7], [-1.16, 1.74]], { farbe: '#7a3358', muster: 'papier', linie: 1.3 });
  k.blatt([[0.1, -1.62], [0.32, -1.2], [0.62, -1.28], [0.8, -0.7], [1.2, -0.62], [1.16, -0.84], [0.94, -0.96], [0.74, -1.46], [0.42, -1.4]], { farbe: '#f1e6ea', linie: 0.9 }, [], 0.003);
  k.bei(lage(0, 0, 0.005), () => {
    for (const [x, y, r, f] of [[-0.42, 0.5, 0.52, '#f3d27a'], [0.5, 0.9, 0.32, '#7df0d2'], [0.44, 0.06, 0.24, '#ff9ed2']] as const) { k.blatt(kreis(r, 14).map(([p, q]): P2 => [p + x, q + y]), { farbe: f, muster: 'stift', linie: 1.1 }, [], 0.002); for (const s of [-1, 1]) k.blatt(kreis(r * 0.13, 6).map(([p, q]): P2 => [p + x + s * r * 0.34, q + y + r * 0.1]), { farbe: FARBE.tinte }, [], 0.006); k.zug([[x - r * 0.3, y - r * 0.26], [x, y - r * 0.46], [x + r * 0.3, y - r * 0.26]], FARBE.tinte, 2.4, 0.006); }
    for (const [i, h] of [0.3, 0.62, 0.44, 0.8, 0.5].entries()) k.blatt([[-1 + i * 0.22, -1.4], [-0.86 + i * 0.22, -1.4], [-0.86 + i * 0.22, -1.4 + h], [-1 + i * 0.22, -1.4 + h]], { farbe: '#7df0d2' }, [], 0.002);
    k.zug([[-0.9, 1.44], [0.9, 1.42]], '#fbf4e0', 8);
  });
  k.streifen(-1.1, 1.66, 0.9, 0.28, 0.7); k.streifen(1.1, 1.62, 0.9, 0.28, -0.6);
}

export function garagenspuren(h: Haus): void {
  const { k, oben } = h.garage, an = (m: Matrix4, bau: () => void): void => k.an(oben, () => k.bei(m, () => k.stueck(bau)));
  const { nord, sued, west, ost } = WAND;
  // Fünf Stellen, an denen der Putz ab ist, jede mit einem Riss, der weiterläuft.
  for (const [m, b, hh, same, bis] of [[nord(42.2, 10.4), 3, 1.9, 3, [1.7, -1.8]], [west(55.2, 9.9), 3.2, 2.1, 11, [1.6, -2.2]], [sued(61.4, 9.1), 3.1, 2.3, 19, [-1.9, -2.3]], [ost(57.1, 10.5), 3, 2.4, 27, [2.2, 0.9]], [sued(49.6, 9), 2.2, 1.6, 35, [1.5, 1.7]]] as const) an(m, () => {
    riss(k, [bis[0] * 0.5, bis[1] * 0.4], bis, wuerfel(same + 1));
    putzloch(k, b, hh, same);
  });
  // Neben der Tür des Alien ist der Putz von oben bis zum Rahmen gesprungen.
  an(nord(53.4, 10.6), () => riss(k, [0.7, 1.7], [-0.9, -1.8], wuerfel(43), 4));
  // Über der Waschmaschine der Sicherungskasten, daneben hat es einmal gequalmt.
  an(nord(62.3, 6.4), () => {
    k.fleck(FLECK.rund, 1.9, 2.1, '#2b2830', 0.3, 0.3);
    k.bei(lage(0, -1, 0.14), () => k.brett(1.7, 2, 0.28, papp('#8d86a0', 1.5)));
    k.bei(lage(0, 0, 0.286), () => {
      k.blatt(kasten(1.4, 1.7), papp('#a9a1b3', 1.1)); k.blatt([[-0.1, 0.72], [0.26, 0.72], [0.08, 0.36], [0.3, 0.36], [-0.14, -0.18], [-0.02, 0.2], [-0.24, 0.2]], { farbe: '#e9bb3c', linie: 1.2 }, [], 0.004);
      for (let i = 0; i < 4; i++) k.bei(lage(-0.45 + i * 0.3, -0.5, 0.004), () => { k.blatt(kasten(0.2, 0.36), { farbe: '#4b4458', linie: 0.9 }); k.blatt(kasten(0.12, 0.13).map(([x, y]): P2 => [x, y + (i === 2 ? -0.09 : 0.09)]), { farbe: i === 2 ? '#c2604f' : '#7df0d2' }, [], 0.003); });
    });
    for (const x of [-0.4, 0.3]) k.schlauch([[x, 0.95, 0.14], [x, 3.4, 0.14], [x + 0.2, 5.4, 0.12]], 0.07, 5, papp('#6d6780', 0.9));
  });
  an(west(55.6, 5.2), () => { plakat(k); });
  an(ost(60.9, 3.9), () => vermisst(k));
  // Beide Gitter sitzen über den hohen Brettern (fliegerecke.ts); das Rohr hört vor dem Flugbrett auf, sonst stieße man sich dort den Kopf.
  an(west(61.2, 11.55), () => luefter(k, 1.9, 1.3));
  an(ost(60.9, 11.55), () => luefter(k, 2.4, 1.4));
  an(west(52.6, 11.7), () => rohr(k, 9, 1.9));
  // Unter dem Werkzeugbrett ist einmal eine Ölkanne geplatzt, auf dem zweiten Brett ein Farbeimer umgefallen.
  an(ost(57, 3.95), () => spritzer(k, 0.95, '#3b3444', 51));
  an(sued(44.9, 3.94), () => laeufe(k, 1.5, 1.3, '#6fbfae', 59));
  an(sued(47.6, 5.14), () => laeufe(k, 0.8, 0.9, '#d9785f', 63));
  // Mit Kreide: wie viele es schon gefangen hat. Der Strich ganz am Ende ist wieder weggewischt.
  an(sued(40.2, 7.4), () => {
    const weiss = '#f1eef6';
    for (const [x, y, n] of [[-1.5, 0.55, 5], [0, 0.6, 5], [1.5, 0.52, 5], [-1.5, -0.62, 5], [0, -0.58, 3]] as const) { for (let i = 0; i < Math.min(4, n); i++) k.zug([[x - 0.42 + i * 0.26, y - 0.4], [x - 0.38 + i * 0.26, y + 0.4]], weiss, 5); if (n > 4) k.zug([[x - 0.6, y - 0.24], [x + 0.56, y + 0.22]], weiss, 5); }
    k.fleck(FLECK.rund, 0.62, 0.42, '#d8d4e4', 0.24, 0.24);
    k.bei(lage(1.5, -0.6, 0), () => { k.zug(kreis(0.17, 10).map(([x, y]): P2 => [x, y + 0.34]), weiss, 4, 0.006, true); k.zug([[0, 0.16], [0, -0.16], [-0.18, -0.46]], weiss, 4); k.zug([[0, -0.16], [0.18, -0.46]], weiss, 4); k.zug([[-0.26, 0.12], [0, 0.04], [0.26, 0.12]], weiss, 4); });
  });
}

/** Wo sich in den Zimmern die Tapete löst: Darunter kommt der Putz hervor, und der Streifen rollt sich nach vorn. */
function geloest(k: Bastler, b: number, hh: number, papier: string): void {
  k.blatt([[0, 0], [b, 0], [b * 0.92, -hh * 0.3], [b * 0.7, -hh * 0.42], [b * 0.62, -hh * 0.7], [b * 0.3, -hh * 0.8], [0, -hh]], { farbe: '#e6dcc9', muster: 'stift', linie: 1, linienfarbe: '#8d8478' }, [], 0.004);
  k.bei(lage(b * 0.5, -hh * 0.62, 0.05, 0, 0, Math.atan2(hh, b)), () => { k.bei(lage(-Math.hypot(b, hh) * 0.36, 0, 0.06, 0, 0, -R), () => k.drehkoerper([[0.1, 0], [0.13, Math.hypot(b, hh) * 0.36], [0.1, Math.hypot(b, hh) * 0.72]], 8, { farbe: papier, muster: 'papier', linie: 1.1 })); });
}
export function zimmerspuren(h: Haus): void {
  const an = (r: keyof Haus, m: Matrix4, bau: (k: Bastler) => void): void => { const { k, oben } = h[r]; k.an(oben, () => k.bei(m, () => k.stueck(() => bau(k)))); };
  const { wohnzimmer: w, kueche: q, schlafzimmer: s, flur: e } = RAUM, V = 0.012;
  /** Ein alter Wasserrand: außen ein wenig dunkler als innen. Von Weitem fällt er kaum auf. */
  const fleck = (k: Bastler, b: number, hh: number, farbe: string): void => { k.fleck(FLECK.rund, b, hh, farbe, 0.16, 0.16); k.bei(lage(0.1, 0.06, 0.002), () => k.fleck(FLECK.rund, b * 0.62, hh * 0.6, farbe, 0.1, 0.1)); };
  an('wohnzimmer', lage(w.x0 + V, 11.3, 29.4, R), (k) => geloest(k, 1.6, 2.1, '#f2efdf'));
  an('wohnzimmer', lage(20.4, 9.4, w.z1 - V, Math.PI), (k) => fleck(k, 1.7, 1.2, '#7d7346'));
  an('wohnzimmer', lage(w.x1 - V, 8.6, 27.2, -R), (k) => riss(k, [0, 2.4], [-0.7, -0.4], wuerfel(71), 2));
  an('schlafzimmer', lage(s.x1 - V, 11.3, 4.2, -R), (k) => geloest(k, 1.7, 2.3, '#eef1ea'));
  an('schlafzimmer', lage(8.6, 9.2, s.z0 + V), (k) => fleck(k, 1.5, 1.4, '#3f5f70'));
  an('kueche', lage(q.x0 + V, 9.2, 41.4, R), (k) => { fleck(k, 1.8, 1.3, '#a8713a'); k.bei(lage(0, -0.4, 0.01), () => laeufe(k, 0.3, 1.6, '#e3cf9c', 77)); });
  an('kueche', lage(57, 8.8, q.z0 + V), (k) => riss(k, [0, 2.2], [0.9, -0.6], wuerfel(79), 2));
  an('flur', lage(e.x1 - V, 11.3, 11, -R), (k) => geloest(k, 1.6, 2, '#f6ead9'));
  an('flur', lage(e.x1 - V, 9.6, 20, -R), (k) => fleck(k, 1.6, 1.3, '#8a5b4a'));
}

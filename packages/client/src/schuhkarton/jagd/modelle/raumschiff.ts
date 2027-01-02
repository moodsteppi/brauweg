/**
 * Das Raumschiff des Alien in der Garage. Es steht auf drei Beinen, man läuft darunter hindurch. Hinein geht es heimlich: durch eine lose Platte in der Unterseite, an
 * der nur ein Lichtspalt und ein paar Kratzer verraten, dass sie nicht festsitzt. Oben sitzt die Glaskuppel, innen stehen Sitz, Pult und der Motor (sabotage/motor.ts).
 * Außen am Rumpf liegt über dem Motor die Motorplatte: Zu sieht man nur einen Deckel, läuft der Motor heiß, klappt er auf, und dahinter liegt, was das Alien repariert.
 * Von der Kuppel sieht das Alien nichts, sie klappt mit den Wänden weg; so schaut es von oben hinein.
 *
 * Rumpf, Boden, Haube und Beine hängen an eigenen Gelenken: Beim Fehlstart fliegt es damit ins Rolltor (schiffsflug.ts).
 */
import type { Bone, Matrix4 } from 'three';

import { RAUMSCHIFF_MASS as RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';

import { STECKERFARBE } from '../werkfeld/motor';
import { amBoden, FARBE, FLECK, lage, mische, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { kasten, kreis, type Haus } from './formen';
import { leereFassung } from './stadt/fassung';

const R = Math.PI / 2, S = RAUMSCHIFF, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const HELL = papp('#c9c2d4', 1.4), MITTEL = papp('#9d95b3', 1.2), DUNKEL = papp('#6d6780', 1.2), STAHL = papp('#a9b3bd'), CHROM = papp('#dfe6ea', 1.1);
const NEON = '#7df0d2', GELB = '#e9bb3c';
/**
 * Die Motorplatte: in welcher Richtung sie am Rumpf sitzt (von der Mitte aus gesehen über dem Motor), wo die Mitte ihrer Öffnung liegt, wie weit sie sich nach hinten
 * lehnt, wie die Haube eines Autos, und wie groß die Öffnung ist. Das Steckerspiel schwebt gleich davor (werkfeld/lage.ts).
 */
export const MOTORPLATTE = { winkel: Math.atan2(-0.823, 0.568), weit: 5.5, y: 2.82, lehnt: 0.55, breit: 3.3, hoch: 1.24 } as const;
/** Die Mitte ihrer Öffnung in der Welt, mit dem Gesicht nach außen. */
export const vorDerPlatte = (): Matrix4 => lage(S.x, 0, S.z).multiply(an(MOTORPLATTE.winkel, MOTORPLATTE.weit, MOTORPLATTE.y, false, -MOTORPLATTE.lehnt));
/** Dieselbe Stelle, wenn schon um die Mitte des Schiffs gebaut wird, wahlweise mit dem Gesicht nach innen. */
export const an = (w: number, r: number, y: number, nachInnen = false, kippt = 0): Matrix4 => lage(Math.cos(w) * r, y, Math.sin(w) * r, R - w + (nachInnen ? Math.PI : 0), kippt);
/** Wo der Boden drinnen aufhört und die Wand hochgeht. */
const INNEN = 3.65, LUKE = { x: S.luke.x - S.x, z: S.luke.z - S.z, r: 0.78 } as const;

/** Die Gelenke, an denen es hängt. `boden` trägt das Cockpit, und je Bein eines. */
export interface Schiffsgelenke { rumpf: Bone; boden: Bone; haube: Bone; beine: readonly Bone[] }
export const schiffsgelenke = ({ garage: { k } }: Haus): Schiffsgelenke => {
  const g = (name: string): Bone => k.gelenke.find((b) => b.name === `schiff-${name}`) ?? k.gelenk(`schiff-${name}`);
  return { rumpf: g('rumpf'), boden: g('boden'), haube: g('haube'), beine: S.beine.winkel.map((_, i) => g(`bein-${i}`)) };
};
export function baueRaumschiff(h: Haus, ecken: number): void {
  const { k, boden } = h.garage, n = ecken > 12 ? 44 : 28, g = schiffsgelenke(h);
  k.bei(lage(S.x, 0, S.z), () => {
    k.an(g.rumpf, () => k.stueck(() => { rumpf(k, n); bucht(k); }));
    for (const [i, b] of g.beine.entries()) k.an(b, () => bein(k, S.beine.winkel[i]!));
    k.an(g.boden, () => { deck(k); k.stueck(() => cockpit(k)); });
    k.an(g.haube, () => k.stueck(() => kuppel(k, n)));
    k.an(boden, () => verraten(k));
  });
}

function rumpf(k: Bastler, n: number): void {
  k.drehkoerper([[0, S.unten], [4.3, S.unten]], n, DUNKEL);
  k.drehkoerper([[4.3, S.unten], [5.2, 1.94], [5.72, 2.32]], n, MITTEL, 0.5);
  k.drehkoerper([[4.72, 3.194], [4.38, 3.4], [3.74, 3.4]], n, { ...HELL, linie: 0 }, 0.5);
  // Der helle Teil hat dort eine Lücke, wo die Motorplatte sitzt; der Kasten darum verdeckt ihre Kanten.
  const halb = 0.32, ringsum = (p: readonly P2[], a: Anstrich): void => k.haut(Array.from({ length: n + 1 }, (_, i) => { const w = MOTORPLATTE.winkel + mische(halb, 2 * Math.PI - halb, i / n); return p.map(([r, y]) => [Math.cos(w) * r, y, Math.sin(w) * r] as const); }), a, 0.5);
  ringsum([[5.72, 2.32], [5.86, 2.36], [5.86, 2.54], [5.7, 2.6], [5.6, 2.5]], papp(FARBE.senf, 1.3));
  ringsum([[5.7, 2.6], [4.7, 3.206], [4.7, 3.1], [5.6, 2.5]], HELL);
  // Nach unten reicht die Innenwand über den Boden hinaus: Liegt das Schiff danach schief, klaffte dort sonst ein Spalt.
  k.drehkoerper([[3.74, 3.4], [INNEN, 3.3], [INNEN, S.unten + 0.05]], n, papp('#a39cb9', 1.2), 0.5);
  // Fenster und Flicken auf der Schräge; wo die Motorplatte sitzt, ist Platz.
  const frei = (w: number): boolean => Math.abs(Math.atan2(Math.sin(w - MOTORPLATTE.winkel), Math.cos(w - MOTORPLATTE.winkel))) > 0.52;
  for (let i = 0; i < 11; i++) { const w = (i / 11) * 2 * Math.PI; if (frei(w)) k.bei(an(w, 5.06, 3.0, false, -1.0), () => {
    if (i % 4 === 1) { k.blatt([[-0.5, -0.3], [0.52, -0.34], [0.46, 0.34], [-0.52, 0.3]], { ...MITTEL, linie: 1.2 }, [], 0.01); k.streifen(-0.44, 0.24, 0.6, 0.2, 0.7, 0.02); k.streifen(0.46, -0.24, 0.6, 0.2, 0.8, 0.02); return; }
    k.blatt(kreis(0.42, 16), papp('#4b4458', 1.3), [], 0.012); k.blatt(kreis(0.31, 14), { farbe: i % 3 ? '#ffd98a' : NEON, linie: 0.8, licht: [0.25, 0.75] }, [], 0.02); k.zug([[-0.16, 0.04], [-0.04, 0.18]], '#ffffff', 4, 0.03);
  }); }
  for (let i = 0; i < 20; i++) { const w = ((i + 0.5) / 20) * 2 * Math.PI; if (frei(w)) k.bei(an(w, 5.87, 2.45), () => k.kugel(0.13, 7, { farbe: [FARBE.terrakotta, NEON, '#ff9ed2'][i % 3]!, linie: 1, licht: [0.35, 0.9] })); }
  // Nähte und Nieten unten herum, und eine Beule von der letzten Landung.
  for (let i = 0; i < 9; i++) { const w = ((i + 0.3) / 9) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); k.linie([c * 0.9, S.unten - 0.008, s * 0.9], [c * 4.28, S.unten - 0.008, s * 4.28], 1.6, '#4b4458'); k.linie([c * 4.32, S.unten - 0.004, s * 4.32], [c * 5.24, 1.93, s * 5.24], 1.4, '#6d6780'); }
  k.bei(an(1.1, 5.5, 2.06, false, 0.6), () => { k.zug([[-0.7, 0.06], [-0.3, -0.08], [0.1, 0.1], [0.6, -0.04]], '#5f5873', 3.4); k.zug([[-0.3, -0.08], [-0.2, -0.3]], '#5f5873', 2.6); });
  luke(k);
}
/** Die Unterseite rund um die Luke. Was sich bewegt, hängt an garagenwege.ts; hier sind das Loch, der Lichtspalt darum und die Kratzer daneben. */
function luke(k: Bastler): void {
  k.bei(lage(LUKE.x, S.unten - 0.012, LUKE.z, 0, R), () => {
    k.blatt(kreis(LUKE.r + 0.1, 8), { farbe: '#fff0b0', licht: [0.55, 1] });
    k.blatt(kreis(LUKE.r, 8), { farbe: '#3b3444', linie: 1.2 }, [], 0.006);
    // Hier rutscht immer wieder jemand mit den Schuhen ab.
    for (const [x, y, w, l] of [[1.25, 0.2, 0.3, 0.7], [1.32, 0.02, 0.42, 0.5], [1.2, -0.2, 0.2, 0.6], [-1.15, -0.5, -0.5, 0.5], [-1.22, -0.3, -0.4, 0.36]] as const) k.bei(lage(x, y, 0.006, 0, 0, w), () => k.zug([[-l / 2, 0], [0, 0.03], [l / 2, -0.02]], '#a49db5', 2.6));
  });
}
/** Auf dem Rumpf ein flacher Kasten, darin der Teil vom Motor, an den das Alien von außen herankommt. Der Deckel davor hängt an sabotage/motor.ts. */
function bucht(k: Bastler): void {
  const { winkel, weit, y, lehnt, breit, hoch } = MOTORPLATTE, tief = 0.72, b = breit + 0.44, hh = hoch + 0.36;
  k.bei(an(winkel, weit, y, false, -lehnt), () => {
    k.blatt(kasten(b, hh), papp(FARBE.senf, 1.4), [kasten(breit, hoch)]);
    const wand = (x: number, yy: number, dy: number, dx: number, w: number, h: number, a: Anstrich): void => k.bei(lage(x, yy, -tief / 2, dy, dx), () => k.blatt(kasten(w, h), a));
    // Außen ein Kasten, innen ein dunkler Schacht.
    wand(0, hh / 2, 0, -R, b, tief, HELL); wand(0, -hh / 2, 0, R, b, tief, MITTEL);
    for (const s of [-1, 1]) { wand((s * b) / 2, 0, s * R, 0, tief, hh, papp('#b5adc4', 1.3)); wand((s * breit) / 2, 0, -s * R, 0, tief, hoch, papp('#4b4458', 1)); }
    wand(0, hoch / 2, 0, R, breit, tief, papp('#3b3444', 0)); wand(0, -hoch / 2, 0, -R, breit, tief, papp('#4b4458', 1));
    k.bei(lage(0, 0, -tief + 0.02), () => k.blatt(kasten(breit, hoch), { farbe: '#2f2a3c', muster: 'stift' }));
    // Unten die fünf Stecker, wie im Minispiel, jeder mit seinem Kabel nach hinten.
    k.bei(lage(0, -hoch / 2 + 0.03, -0.32), () => { k.brett(breit - 0.1, 0.48, 0.1, papp('#8d7fa6', 1.3)); });
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.62, u = -hoch / 2, a = papp(STECKERFARBE[i]!, 1.2); k.bei(lage(x, u + 0.28, -0.27, 0, R), () => k.drehkoerper([[0.21, 0], [0.2, 0.05], [0.16, 0.05], [0.16, 0.18], [0.1, 0.2], [0, 0.21]], 12, a)); k.schlauch([[x, u + 0.27, -0.1], [x, u + 0.1, -0.05], [x * 0.95, u + 0.04, -0.2], [x * 0.7, u + 0.08, -0.7]], 0.05, 5, a); }
    for (const x of [-1, 1]) for (const yy of [-1, 1]) k.bei(lage(x * (b / 2 - 0.1), yy * (hh / 2 - 0.09), 0.008), () => k.blatt(kreis(0.06, 6), { farbe: '#5f5873' }));
  });
}
function bein(k: Bastler, w: number): void {
  k.bei(an(w, S.beine.weit, 0), () => k.stueck(() => {
    k.drehkoerper([[0.62, 0], [0.66, 0.06], [0.52, 0.17], [0.2, 0.24]], 14, papp(FARBE.senf, 1.4));
    k.drehkoerper([[0.19, 0.18], [0.19, 1.0]], 10, CHROM);
    k.drehkoerper([[0.3, 0.92], [0.33, 0.96], [0.33, S.unten]], 12, papp('#8d86a3', 1.3));
    for (const y of [1.1, 1.3]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.33, 0], [0.37, 0.02], [0.37, 0.07], [0.33, 0.09]], 12, STAHL));
    k.schlauch([[0.12, 0.34, -0.1], [0.5, 0.7, -0.3], [0.34, 1.2, -0.5], [0.1, S.unten + 0.02, -0.6]], 0.05, 5, papp('#d9583f', 0.9));
    k.schlauch([[0, 0.6, -0.14], [0, S.unten + 0.02, -1.0]], 0.09, 6, STAHL);
  }));
}
/** Der Boden im Schiff: Platten im Kreis, Licht am Rand. */
function deck(k: Bastler): void {
  const y = S.boden;
  k.bei(amBoden(0, y, 0), () => {
    k.blatt(kreis(INNEN + 0.03, 40), { farbe: '#8f88a6', muster: 'stift', linie: 1 });
    k.blatt([...kreis(3.42, 36)], { farbe: '#a39cb9', muster: 'stift' }, [[...kreis(2.35, 28)]], 0.004);
    for (let i = 0; i < 12; i++) { const w = (i / 12) * 2 * Math.PI; k.zug([[Math.cos(w) * 2.35, Math.sin(w) * 2.35], [Math.cos(w) * 3.62, Math.sin(w) * 3.62]], '#5f5873', 1.8, 0.008); }
    k.zug(kreis(2.35, 28), '#5f5873', 1.8, 0.008, true);
    // Der Rahmen der Luke, innen gut zu finden: Von hier geht es wieder hinaus.
    k.bei(lage(LUKE.x, -LUKE.z, 0.01), () => { k.blatt(kreis(LUKE.r + 0.2, 8), { farbe: GELB, muster: 'stift', linie: 1.4 }); k.blatt(kreis(LUKE.r + 0.02, 8), { farbe: '#3b3444', linie: 1.2 }, [], 0.004); });
  });
  // Ein Lichtband dort, wo der Rand aus dem Boden steigt. Es reicht tief in die Wand: Liegt das Schiff schief, geriete seine Rückseite sonst mit ihr in eine Ebene.
  k.haut(Array.from({ length: 37 }, (_, i) => { const w = (i / 36) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); return ([[INNEN - 0.03, y + 0.2], [INNEN - 0.03, y + 0.12], [INNEN + 0.08, y + 0.12], [INNEN + 0.08, y + 0.2]] as const).map(([r, yy]) => [c * r, yy, s * r] as const).reverse(); }), { farbe: NEON, linie: 0, licht: [0.4, 1] });
}
/** Vor dem Sitz das Pult mit einem Schirm, auf dem ein Planet kreist, ringsum an der Wand Anzeigen, die niemand lesen kann. */
function cockpit(k: Bastler): void {
  k.bei(lage(0, 2.62, 3.42, Math.PI, -0.42), () => {
    k.quader(2.9, 0.7, 0.42, papp('#77708d', 1.5));
    k.bei(lage(0, 0, 0.215), () => {
      k.blatt(kasten(1.1, 0.54).map(([x, y]): P2 => [x, y + 0.36]), { farbe: '#2c3f4c', linie: 1.4, licht: [0.2, 0.55] });
      k.bogen(0, 0.36, 0.14, '#9fe8b6', 4); k.zug(kreis(1, 16).map(([x, y]): P2 => [x * 0.36, 0.36 + y * 0.08]), '#9fe8b6', 3, 0.008, true);
      for (const [i, farbe] of ['#ff6b5e', GELB, NEON, '#ff9ed2', '#cfe7a0', '#ff6b5e'].entries()) k.bei(lage((i < 3 ? -1.24 : 0.74) + (i % 3) * 0.25, 0.46 - (i % 2) * 0.2, 0), () => k.blatt(kreis(0.09, 9), { farbe, linie: 1.1, licht: [0.4, 0.95] }));
    });
    for (const [x, w] of [[-0.95, 0.24], [1.0, -0.18]] as const) { k.schlauch([[x, 0.66, 0], [x + w * 0.5, 0.9, 0.05], [x + w, 1.1, 0.1]], 0.045, 5, STAHL); k.bei(lage(x + w, 1.14, 0.11), () => k.kugel(0.11, 7, papp('#d9583f', 1.1))); }
  });
  // Die Fassung, in der der leuchtende Stein saß (Tropfstadt).
  k.bei(an(5.95, INNEN - 0.05, 2.78, true), () => leereFassung(k));
  for (const [i, w] of [0.35, 2.75, 3.5, 4.35].entries()) k.bei(an(w, INNEN - 0.05, 2.78, true), () => {
    k.blatt([[-0.56, -0.32], [0.56, -0.32], [0.5, 0.34], [-0.5, 0.34]], papp('#5f5873', 1.3));
    if (i % 2) { k.blatt(kasten(0.84, 0.44), { farbe: '#2c3f4c', licht: [0.2, 0.55] }, [], 0.008); k.zug([[-0.36, -0.08], [-0.2, 0.1], [-0.08, -0.12], [0.1, 0.14], [0.22, -0.02], [0.36, 0.04]], '#ff9ed2', 3.4, 0.014); }
    else for (const s of [-1, 1]) k.bei(lage(s * 0.25, 0.01, 0.008), () => { k.blatt(kreis(0.2, 12), { farbe: FARBE.creme, linie: 1.1 }); k.zug([[0, -0.03], [s * 0.1, 0.12]], '#d9583f', 4, 0.006); });
  });
}
/** Die Haube: ein Reif, vier dünne Rippen und dazwischen ein Hauch von Glas, auf dem es glänzt. So bleibt der Blick auf jeden frei, der drinnen steht. */
function kuppel(k: Bastler, n: number): void {
  const r = 4.05, y0 = 3.4, hoch = 3.1, m = 8, bei = (a: number): P2 => [Math.cos(a) * r, y0 + Math.sin(a) * hoch], ort = (w: number, a: number, vor = 0): readonly [number, number, number] => { const [rr, y] = bei(a); return [Math.cos(w) * (rr + vor), y + vor * 0.6, Math.sin(w) * (rr + vor)]; };
  k.drehkoerper([[r - 0.26, y0], [r - 0.2, y0 + 0.16], [r + 0.12, y0 + 0.16], [r + 0.2, y0]], n, papp(FARBE.senf, 1.3));
  for (let i = 0; i < 4; i++) k.schlauch(Array.from({ length: 9 }, (_, j) => ort((i + 0.5) * R, 0.05 + (j / 8) * 1.42)), 0.045, 5, { ...CHROM, linie: 0.8 });
  k.drehkoerper([[0.5, y0 + hoch - 0.1], [0.52, y0 + hoch + 0.04], [0.3, y0 + hoch + 0.14], [0.1, y0 + hoch + 0.2], [0.06, y0 + hoch + 0.7], [0, y0 + hoch + 0.72]], 12, CHROM);
  k.bei(lage(0, y0 + hoch + 0.78, 0), () => k.kugel(0.15, 8, { farbe: '#ff6b5e', linie: 1, licht: [0.4, 0.95] }));
  for (let i = 0; i < m; i++) { const w = (i / m) * 2 * Math.PI; for (const [a, b, h] of [[0.32, 1.6, 0.9], [0.92, 1.1, 0.9]] as const) { const [rr, y] = bei(a); k.bei(an(w, rr * 0.955, y, false, -a * 0.92), () => k.fleck(FLECK.kasten, b, h, '#bfeee6', 0.24, 0.16)); } }
  // Glanzlichter wie mit dem Pinsel gesetzt: ein langer Bogen und ein kurzer daneben.
  const glanz = (w: number, von: number, bis: number, breit: number): void => { for (let j = 0; j < 6; j++) k.linie(ort(w + j * 0.012, von + ((bis - von) * j) / 6, 0.03), ort(w + (j + 1) * 0.012, von + ((bis - von) * (j + 1)) / 6, 0.03), breit * Math.sin(((j + 0.7) / 6.6) * Math.PI), '#ffffff'); };
  for (let i = 0; i < 4; i++) { glanz(i * R + 0.2, 0.34, 0.96, 6); glanz(i * R + 0.31, 0.5, 0.74, 4); }
}
/** Am Boden darunter, was die Luke verrät: ein schmaler Schein, eine Schraube, und viele kleine Kratzer. Kein Pfeil, man soll es selbst finden. */
function verraten(k: Bastler): void {
  k.bei(amBoden(LUKE.x, 0.02, LUKE.z), () => {
    k.fleck(FLECK.schein, 1.5, 1.4, '#ffe9a8', 0.24, 0.5);
    for (const [x, y, w] of [[0.5, 0.3, 0.4], [0.62, 0.05, 0.6], [-0.44, 0.42, -0.5], [-0.3, -0.5, 0.2], [0.2, -0.56, 0]] as const) k.bei(lage(x, y, 0, 0, 0, w), () => k.zug([[-0.16, 0], [0.16, 0.02]], '#77718a', 2.6));
  });
  k.bei(lage(LUKE.x + 0.95, 0.07, LUKE.z + 0.55, 0.7, 0, R), () => k.drehkoerper([[0.05, -0.16], [0.05, 0.05], [0.11, 0.05], [0.11, 0.13], [0, 0.14]], 6, STAHL));
}

/** Wie weit die beiden Klappen der Luke offen sind, 0 bis 1; ein wenig hängt die untere immer. */
export const lukenlage = (offen: number): { unten: Matrix4; oben: Matrix4 } => ({
  unten: lage(S.luke.x - LUKE.r, S.unten - 0.03, S.luke.z, 0, 0, -mische(0.055, 1.45, offen)),
  oben: lage(S.luke.x - LUKE.r, S.boden + 0.02, S.luke.z, 0, 0, mische(0, 1.75, offen)),
});
/** Um ihr Scharnier gebaut, das links an der Kante sitzt: die lose Platte unten und der Deckel im Boden mit seinem Griff. */
export function baueLukenplatte(k: Bastler, unten: boolean): void {
  const a = papp(unten ? '#77708d' : '#8d86a3', 1.3);
  k.bei(unten ? lage(LUKE.r, 0, 0, 0, R) : lage(LUKE.r, 0.045, 0, 0, -R), () => {
    k.platte(kreis(LUKE.r - 0.03, 8), 0.05, a, papp('#77708d', 1.3), STAHL);
    if (unten) for (const [x, y] of [[0.4, 0.36], [-0.4, 0.36], [-0.4, -0.36]] as const) k.blatt(kreis(0.06, 6).map(([u, v]): P2 => [u + x, v + y]), { farbe: '#3b3444' }, [], 0.006);
    else k.zug([[0.2, -0.18], [0.46, -0.18], [0.46, 0.18], [0.2, 0.18]], FARBE.tinte, 5, 0.01, true);
  });
}

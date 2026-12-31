/**
 * Der Biberdamm mit dem Schieber: kreuz und quer geschichtete Äste zwischen zwei Pfosten, in der Mitte ein altes Brett an einer Zahnstange. Rechts am Ufer steht der Bock
 * mit der Kurbelwelle. Ihre Kurbel fehlt; auf dem runden Manometer darüber sieht man, wann der Druck es zulässt zu ziehen: Steht der Zeiger im Grünen, geht es ein Stück.
 *
 * Der Ursprung liegt am Boden in der Mitte des Damms (DAMM). Das Wasser kommt von −z und will nach +z. Wer kurbelt, steht mit dem Gesicht nach +z.
 */
import { Matrix4, type Bone } from 'three';

import { DAMM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { kurbelform } from './werkzeuge';

type P3 = readonly [number, number, number];
const R = Math.PI / 2, RUND = Math.PI * 2, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), holz = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'dielen', linie });
const AST = ['#8a6443', '#a07a52', '#74543a', '#b48d62', '#94704c'] as const, EISEN = papp('#7d8a92', 1.3), MESSING = papp('#d9a441', 1.3), WASSER: Anstrich = { farbe: '#8ccbdc', muster: 'stift', linie: 1.2, licht: [0.12, 0.15] }, GISCHT: Anstrich = { farbe: '#f6fcfb', linie: 1, licht: [0.2, 0.25] };
const { b: BREIT, h: HOCH } = DAMM;
/** Die Öffnung in der Mitte, und so weit hebt sich der Schieber darin. */
const TOR = { b: 1.5, hoch: 1.36, hub: 1.3 } as const, BALKEN = 2.62;
/** Der Bock mit der Welle, vom Damm aus. */
export const BOCK = { x: DAMM.kurbel.x - DAMM.x, z: DAMM.kurbel.z - DAMM.z, welle: 1.02, uhr: 1.92 } as const;
const UHR = 0.42;

export interface Dammglieder { fest: Bone; schieber: Bone; rad: Bone; ritzel: Bone; kette: Bone; kurbel: Bone; leer: Bone; zeiger: Bone; gruen: Bone; sickert: Bone; schwall: readonly Bone[]; gischt: readonly Bone[]; stamm: readonly Bone[] }
export const dammknochen = (g: Dammglieder): Bone[] => [g.fest, g.schieber, g.rad, g.ritzel, g.kette, g.kurbel, g.leer, g.zeiger, g.gruen, g.sickert, ...g.schwall, ...g.gischt, ...g.stamm];

function zahnrad(k: Bastler, r: number, zaehne: number, dick: number, a: Anstrich): void {
  const um = Array.from({ length: zaehne * 4 }, (_, i): P2 => { const w = (i / (zaehne * 4)) * RUND, h = i % 4 < 2 ? r : r * 0.8; return [Math.cos(w) * h, Math.sin(w) * h]; }), loecher = Array.from({ length: 4 }, (_, i) => kreis(r * 0.17, 7).map(([x, y]): P2 => [x + Math.cos(i * R + 0.4) * r * 0.46, y + Math.sin(i * R + 0.4) * r * 0.46]));
  k.bei(lage(0, 0, dick / 2), () => k.platte(um, dick, a, a, { ...a, linie: 0.8 }, loecher));
  k.bei(lage(0, 0, -dick * 0.9, 0, R), () => k.drehkoerper([[0, 0], [r * 0.2, 0], [r * 0.2, dick * 1.8], [0, dick * 1.8]], 8, EISEN));
}
/** Ein Ast mit abgenagten Enden; die Biber waren gründlich. */
function ast(k: Bastler, a: P3, b: P3, r: number, z: Zufall, linie = 1.2): void {
  const m: P3 = [(a[0] + b[0]) / 2 + (z() - 0.5) * 0.16, (a[1] + b[1]) / 2 + (z() - 0.5) * 0.12, (a[2] + b[2]) / 2 + (z() - 0.5) * 0.12], farbe = AST[Math.floor(z() * 5)]!;
  k.schlauch([a, m, b], (t) => r * (1.06 - 0.24 * t), 6, holz(farbe, linie));
  for (const [e, w] of [[a, b], [b, a]] as const) { const l = Math.hypot(e[0] - w[0], e[1] - w[1], e[2] - w[2]), v = [(e[0] - w[0]) / l, (e[1] - w[1]) / l, (e[2] - w[2]) / l]; k.schlauch([[e[0] - v[0]! * 0.02, e[1] - v[1]! * 0.02, e[2] - v[2]! * 0.02], [e[0] + v[0]! * r * 1.5, e[1] + v[1]! * r * 1.5, e[2] + v[2]! * r * 1.5]], (t) => r * (0.84 - 0.66 * t), 6, holz('#ecd3a2', linie * 0.8)); }
}

export function baueDamm(k: Bastler, neu: (name: string) => Bone, fein: boolean): Dammglieder {
  const n = fein ? 10 : 7, z = wuerfel(733), g: Dammglieder = {
    fest: neu('fest'), schieber: neu('schieber'), rad: neu('rad'), ritzel: neu('ritzel'), kette: neu('kette'), kurbel: neu('kurbel'), leer: neu('leer'), zeiger: neu('zeiger'), gruen: neu('gruen'), sickert: neu('sickert'),
    schwall: [0, 1, 2].map((i) => neu(`schwall${i}`)), gischt: Array.from({ length: 10 }, (_, i) => neu(`gischt${i}`)), stamm: [0, 1, 2, 3].map((i) => neu(`stamm${i}`)),
  };
  k.an(g.fest, () => {
    // Links und rechts vom Tor: unten ein Wall aus Schlamm, darauf die Äste, immer einer quer über zweien.
    for (const s of [-1, 1]) {
      const innen = TOR.b / 2 + 0.12, aussen = BREIT / 2 + 0.35, mitte = (s * (innen + aussen)) / 2, halb = (aussen - innen) / 2;
      k.stueck(() => {
        k.bei(lage(mitte, 0, 0), () => k.haut([[1, 0, 1], [0.96, 0.5, 0.8], [0.84, 1, 0.5], [0.7, HOCH - 0.24, 0.26]].map(([b, y, t]) => Array.from({ length: 10 }, (_, j) => { const w = -(j / 10) * RUND; return [Math.cos(w) * halb * b!, y!, Math.sin(w) * 0.86 * t!] as const; })), papp('#7a6044', 1.3), 0.3));
        for (let i = 0; i < (fein ? 17 : 10); i++) {
          const y = 0.16 + (i / (fein ? 17 : 10)) * (HOCH - 0.24), seite = i % 2 ? 1 : -1, tief = seite * (0.78 - 0.4 * (y / HOCH)), schraeg = (z() - 0.5) * 0.44;
          ast(k, [s * (innen - 0.02 + z() * 0.1), y - schraeg * 0.3, tief], [s * (aussen + z() * 0.3), y + schraeg, tief + (z() - 0.5) * 0.3], 0.08 + z() * 0.055, z);
        }
        for (let i = 0; i < 5; i++) ast(k, [mitte + (z() - 0.5) * halb, 0.4 + z() * 0.5, 0.75], [mitte + (z() - 0.5) * halb * 1.8, HOCH + 0.1 + z() * 0.3, -0.2 - z() * 0.3], 0.06 + z() * 0.04, z);
        // Obenauf Moos, ein Zweig grünt noch.
        for (const x of [-0.5, 0.25]) k.bei(lage(mitte + x * halb, HOCH - 0.14, 0.02), () => k.kugel(0.32, n, { farbe: '#7f9e4d', muster: 'flausch', linie: 1.1 }, 0.13));
        k.schlauch([[mitte + s * 0.3, HOCH - 0.2, 0.1], [mitte + s * 0.42, HOCH + 0.4, 0.2], [mitte + s * 0.62, HOCH + 0.75, 0.16]], (t) => 0.04 - t * 0.025, 5, holz('#8a6443', 1));
        for (const [dx, dy, w] of [[0.38, 0.3, 0.9], [0.5, 0.52, -0.6], [0.62, 0.78, 0.3]] as const) k.bei(lage(mitte + s * dx, HOCH + dy, 0.18, 0.3, -0.3, w), () => { const b: P2[] = [[0, 0], [0.1, 0.13], [0.07, 0.28], [0, 0.36], [-0.07, 0.28], [-0.1, 0.13]]; k.blatt(b, papp('#8fbf5e', 1)); k.blatt(b, papp('#8fbf5e', 0), [], -0.006, true); });
      });
      // Die Führung: ein Pfosten mit Eisenband.
      k.stueck(() => { k.bei(lage(s * (TOR.b / 2 + 0.1), 0, 0), () => { k.quader(0.26, BALKEN, 0.34, holz('#9a7148', 1.5), 0.02, z); for (const y of [0.5, 1.6, 2.36]) k.bei(lage(0, y, 0), () => k.quader(0.3, 0.09, 0.38, EISEN)); }); });
    }
    k.stueck(() => {
      k.bei(lage(0, BALKEN, 0), () => k.quader(TOR.b + 0.72, 0.24, 0.42, holz('#84603d', 1.5), 0.02, z));
      // Auf dem Balken wacht ein geschnitztes Schild: Zahn über Welle, das Zeichen der Biber.
      k.bei(lage(0, BALKEN + 0.02, -0.225, Math.PI), () => { k.blatt(kreis(0.17, 12).map(([x, y]): P2 => [x, y + 0.1]), MESSING, [], 0.01); k.blatt([[-0.07, 0.17], [-0.07, 0.02], [-0.005, 0.02], [-0.005, 0.17]], { farbe: '#fffbe8', linie: 0.8 }, [], 0.018); k.blatt([[0.005, 0.17], [0.005, 0.02], [0.07, 0.02], [0.07, 0.17]], { farbe: '#fffbe8', linie: 0.8 }, [], 0.018); });
    });
    // Der Bock am Ufer mit Welle und Manometer.
    k.bei(lage(BOCK.x, 0, BOCK.z), () => k.stueck(() => {
      for (const s of [-1, 1]) k.bei(lage(s * 0.36, 0, 0.2, 0, 0, s * 0.14), () => k.quader(0.17, 1.4, 0.26, holz('#9a7148', 1.4)));
      k.bei(lage(0, 1.26, 0.2), () => k.quader(0.86, 0.16, 0.32, holz('#84603d', 1.4)));
      k.bei(lage(0, BOCK.welle, -0.1, 0, R), () => { k.drehkoerper([[0.13, 0.04], [0.16, 0.08], [0.16, 0.3], [0, 0.3]], n, EISEN, 0.4); });
      k.schlauch([[0, 1.36, 0.2], [0, BOCK.uhr - UHR, 0.2]], 0.05, 6, MESSING);
      k.bei(lage(0, BOCK.uhr, 0.24, Math.PI), () => {
        k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0, -0.1], [UHR, -0.1], [UHR + 0.05, 0], [UHR + 0.03, 0.09], [UHR - 0.03, 0.09], [UHR - 0.03, 0.04], [0, 0.04]], 20, MESSING, 0.4));
        k.blatt(kreis(UHR - 0.035, 20), { farbe: '#fffaf0', muster: 'papier', licht: [0.25, 0.35] }, [], 0.045);
        for (let i = 0; i <= 8; i++) { const w = Math.PI * 1.25 - (i / 8) * Math.PI * 1.5, r = UHR - 0.05; k.zug([[Math.cos(w) * r, Math.sin(w) * r], [Math.cos(w) * (r - 0.06), Math.sin(w) * (r - 0.06)]], i > 6 ? '#c8313c' : FARBE.tinte, i % 2 ? 1.6 : 2.8, 0.056); }
        // Ein Tropfen, damit klar ist, was hier drückt.
        k.blatt([[0, -0.07], [0.055, -0.16], [0.04, -0.215], [0, -0.235], [-0.04, -0.215], [-0.055, -0.16]], { farbe: '#4a9ac0', linie: 1 }, [], 0.056);
      });
      k.schlauch([[0.02, BOCK.uhr - 0.2, 0.36], [-0.3, 1.5, 0.5], [-1.1, 0.7, 0.62], [-1.6, 0.4, 0.7]], 0.045, 6, papp('#c08a4a', 1));
    }));
    k.bei(amBoden(0, 0.05, 0.1), () => k.fleck(FLECK.rund, 2.7, 1.4, FARBE.loch, 0.34, 0.3)); k.bei(amBoden(BOCK.x, 0.05, BOCK.z + 0.1), () => k.fleck(FLECK.rund, 0.85, 0.6, FARBE.loch, 0.3, 0.26));
  });
  // Der Schieber: drei Bohlen mit Eisenbändern, oben die Zahnstange.
  k.an(g.schieber, () => k.stueck(() => {
    for (const [i, x] of [-0.46, 0, 0.46].entries()) k.bei(lage(x, 0, 0), () => k.quader(0.45, TOR.hoch, 0.12, holz(AST[i + 1]!, 1.3), 0.015, z));
    for (const y of [0.24, 0.98]) k.bei(lage(0, y, 0), () => { k.quader(TOR.b - 0.04, 0.12, 0.17, EISEN); for (const x of [-0.58, 0, 0.58]) for (const s of [-1, 1]) k.bei(lage(x, 0.06, s * 0.09), () => k.kugel(0.035, 5, EISEN)); });
    k.bei(lage(0, TOR.hoch, 0), () => k.quader(0.13, 1.42, 0.1, EISEN)); for (let i = 0; i < 9; i++) k.bei(lage(0.09, TOR.hoch + 0.1 + i * 0.145, 0), () => k.quader(0.07, 0.07, 0.1, { ...EISEN, linie: 0.8 }));
  }));
  k.an(g.rad, () => zahnrad(k, 0.42, 11, 0.1, MESSING)); k.an(g.ritzel, () => zahnrad(k, 0.25, 8, 0.1, MESSING));
  // Die Kette von der Welle zum großen Rad; ihre Glieder laufen, wenn sie zieht.
  k.an(g.kette, () => { const l = Math.hypot(BOCK.x - 0.44, BOCK.welle - BALKEN + 0.02), m = Math.round(l / 0.2); for (const s of [-1, 1]) for (let i = 0; i < m; i++) k.bei(lage((i + 0.5) * (l / m), s * 0.19, 0, 0, i % 2 ? R : 0, 0), () => k.quader(0.16, 0.055, 0.055, { ...EISEN, linie: 0.8 })); });
  k.an(g.kurbel, () => k.bei(new Matrix4().makeScale(1.15, 1.15, 1.15), () => kurbelform(k)));
  // Die leere Welle: ein Vierkant, rot umrandet, und daneben, was fehlt.
  k.an(g.leer, () => { k.bei(lage(0, 0, -0.2), () => k.quader(0.1, 0.1, 0.16, { farbe: '#c8d0d4', linie: 1.2 })); k.bei(lage(0, 0.05, -0.16, Math.PI), () => k.bogen(0, 0, 0.24, '#ff6a55', 5, 0.5, RUND - 0.6, 14)); k.bei(lage(0, 0.05, -0.16, Math.PI), () => k.zug([[0.09, 0.2], [0.21, 0.13], [0.2, 0.27]], '#ff6a55', 5)); });
  k.an(g.zeiger, () => { k.blatt([[-0.03, -0.09], [0.03, -0.09], [0.012, 0.29], [-0.012, 0.29]], { farbe: '#c8313c', linie: 1.2, licht: [0.3, 0.4] }, [], 0.012); k.bei(lage(0, 0, 0.012, 0, R), () => k.drehkoerper([[0.05, 0], [0.04, 0.025], [0, 0.03]], 9, papp(FARBE.tinte, 1))); });
  // Das Grüne auf dem Manometer, um den Winkel null herum; wie breit es ist, setzt die Lage.
  k.an(g.gruen, () => { const bogen = (r: number): P2[] => Array.from({ length: 9 }, (_, i): P2 => { const w = R + (i / 8 - 0.5) * GRUENBREIT; return [Math.cos(w) * r, Math.sin(w) * r]; }); k.blatt([...bogen(0.2), ...bogen(0.335).reverse()].reverse(), { farbe: '#5fc13f', linie: 1.1, licht: [0.4, 0.6] }, [], 0.004); });
  // Was durch die Ritzen tropft, solange er zu ist.
  k.an(g.sickert, () => { for (const [x, y, l] of [[-0.5, 0.5, 0.3], [0.24, 0.3, 0.22], [0.62, 0.72, 0.36]] as const) k.schlauch([[x, y, 0.1], [x, y - 0.04, 0.24], [x, y - l, 0.36]], (t) => 0.035 + t * 0.02, 5, WASSER); k.bei(amBoden(0.1, 0.03, 0.6), () => k.blatt(kreis(0.5, 12).map(([a, b]): P2 => [a, b * 0.5]), { ...WASSER, linie: 1 })); });
  // Der Schwall in drei Stücken: eine Zunge, die aus dem Tor schießt, sich überschlägt und breit wird.
  g.schwall.forEach((b, i) => k.an(b, () => zunge(k, i)));
  g.gischt.forEach((b, i) => k.an(b, () => { for (const [x, y, q, r] of [[0, 0, 0, 0.2], [0.2, 0.08, 0.06, 0.13], [-0.17, 0.05, 0.08, 0.14], [0.03, 0.17, -0.05, 0.12]] as const) k.bei(lage(x, y, q), () => k.kugel(r * (0.8 + (i % 3) * 0.2), 7, GISCHT)); }));
  // Was die Stammkanone zurücklässt: vier Stämme quer davor, jeder mit einer blauen Banderole.
  g.stamm.forEach((b, i) => k.an(b, () => stamm(k, 1.16, 0.2, i)));
  return g;
}
/** Ein Stamm längs x, `halb` lang und `r` dick, an den Enden sauber abgenagt. */
export function stamm(k: Bastler, halb: number, r: number, nr: number): void {
  k.bei(lage(-halb, 0, 0, 0, 0, -R), () => { k.drehkoerper([[r * 0.2, -r * 0.9], [r * 0.9, 0], [r, r * 0.4], [r * 0.96, halb * 2 - r * 0.4], [r * 0.88, halb * 2], [r * 0.2, halb * 2 + r * 0.9], [0, halb * 2 + r * 0.92]], 10, holz(AST[nr % 5]!, 1.5), 0.5); k.drehkoerper([[r * 1.02, halb - 0.14], [r * 1.05, halb], [r * 1.02, halb + 0.14]], 10, papp('#4a9ac0', 1.1)); for (const e of [-0.01, halb * 2]) k.bei(lage(0, e, 0), () => k.drehkoerper(e < 0 ? [[r * 0.12, -r * 0.94], [r * 0.86, -0.02]] : [[r * 0.86, 0.02], [r * 0.12, r * 0.94]], 10, holz('#ecd3a2', 0))); });
  k.bei(lage(-halb * 0.5, r * 0.8, 0, 0.4), () => k.drehkoerper([[r * 0.3, 0], [r * 0.24, r * 0.8], [0, r * 0.84]], 6, holz('#8a6443', 1)));
}
function zunge(k: Bastler, i: number): void {
  const b = TOR.b / 2, quer = (z: number, w: number, y: number, h: number): P3[] => ([[w, y, z], [w * 0.86, y + h * 0.8, z], [w * 0.35, y + h, z], [-w * 0.35, y + h, z], [-w * 0.86, y + h * 0.8, z], [-w, y, z], [0, y - 0.05, z]] as P3[]).reverse();
  const lagen = [[quer(-0.3, b * 0.96, 0, 1.15), quer(0.3, b, 0, 1.08), quer(0.9, b * 1.12, 0, 0.8)], [quer(0.9, b * 1.12, 0, 0.8), quer(1.5, b * 1.35, 0, 0.44), quer(2.1, b * 1.6, 0, 0.5)], [quer(2.1, b * 1.6, 0, 0.5), quer(2.8, b * 1.8, 0, 0.32), quer(3.6, b * 1.7, 0, 0.16)]][i]!;
  k.haut(lagen, i === 1 ? { ...WASSER, farbe: '#a4d9e6' } : WASSER, 0.2);
  const [z0, z1, y0, y1] = ([[-0.2, 0.9, 1.12, 0.84], [0.9, 2, 0.84, 0.54], [2.1, 3.4, 0.54, 0.24]] as const)[i]!;
  for (const x of [-0.55, -0.12, 0.34, 0.66]) k.schlauch([[x * b, y0 - 0.03, z0], [x * b * 1.15, (y0 + y1) / 2 - 0.02 - (i === 1 ? 0.14 : 0), (z0 + z1) / 2], [x * b * 1.4, y1 - 0.02, z1]], 0.032, 4, { farbe: '#ffffff', linie: 0, licht: [0.3, 0.35] });
}
/** Bogenmaß auf dem Manometer: von 0 bis 1 läuft der Zeiger über einen Dreiviertelkreis. */
const BOGEN = Math.PI * 1.5, GRUENBREIT = 0.9;
const zeigerwinkel = (druck: number): number => BOGEN / 2 - druck * BOGEN;

export interface Dammlage {
  t: number;
  /** 0 zu, 1 ganz offen: So hoch steht der Schieber. */
  weit: number;
  /** Steckt die Kurbel, und wie weit ist sie gedreht (Umdrehungen)? */
  kurbel: number | null;
  /** 0 bis 1 auf dem Manometer, und wo es grün ist. */
  druck: number;
  gruen: { von: number; bis: number };
  /** 0 bis 1: So heftig schießt das Wasser hindurch. */
  strom: number;
  /** 0 bis 4: So viele Stämme liegen davor. */
  staemme: number;
  /** Kurz nach einem Fehler: Die Kette schlägt, und alles zittert. */
  kracht?: number;
}
const LEER = new Matrix4().makeScale(0, 0, 0), M = new Matrix4();
export function stelleDamm(g: Dammglieder, ort: Matrix4, { t, weit, kurbel, druck, gruen, strom, staemme, kracht = 0 }: Dammlage): void {
  const zittert = kracht * Math.sin(t * 70) * 0.03, dreht = weit * 3.1;
  g.fest.matrix.copy(ort);
  g.schieber.matrix.copy(ort).multiply(lage(zittert * 0.6, 0.02 + TOR.hub * weit, 0, 0, 0, Math.sin(weit * 21) * 0.02 + zittert));
  // Das große Rad greift in die Zahnstange, die Welle zieht es über die Kette.
  g.rad.matrix.copy(ort).multiply(lage(0.55, BALKEN - 0.02, -0.26, 0, 0, -dreht));
  g.ritzel.matrix.copy(ort).multiply(lage(BOCK.x, BOCK.welle, BOCK.z + 0.34, 0, 0, -dreht * 1.7));
  const dx = BOCK.x - 0.55, dy = BOCK.welle - BALKEN + 0.02, dz = BOCK.z + 0.34 + 0.26, l = Math.hypot(dx, dy, dz);
  g.kette.matrix.copy(ort).multiply(lage(0.55, BALKEN - 0.02 + zittert, -0.26, -Math.asin(dz / l), 0, 0)).multiply(M.makeRotationZ(Math.atan2(dy, Math.hypot(dx, dz)) + kracht * 0.06 * Math.sin(t * 50)));
  const welle = lage(BOCK.x, BOCK.welle, BOCK.z);
  if (kurbel === null) { g.kurbel.matrix.copy(LEER); if (weit < 1 && staemme === 0) g.leer.matrix.copy(ort).multiply(welle); else g.leer.matrix.copy(LEER); }
  else { g.kurbel.matrix.copy(ort).multiply(welle).multiply(lage(0, 0, -0.26, 0, 0, -kurbel * RUND + zittert * 3)); g.leer.matrix.copy(LEER); }
  // Das Zifferblatt schaut zu dem, der kurbelt, also nach −z.
  const blatt = lage(BOCK.x, BOCK.uhr, BOCK.z + 0.24, Math.PI).multiply(lage(0, 0, 0.055)), mitte = (gruen.von + gruen.bis) / 2;
  g.zeiger.matrix.copy(ort).multiply(blatt).multiply(lage(0, 0, 0.012, 0, 0, zeigerwinkel(klemme(druck)) + 0.03 * Math.sin(t * 23)));
  if (kurbel !== null && weit < 1) g.gruen.matrix.copy(ort).multiply(blatt).multiply(M.makeRotationZ(zeigerwinkel(mitte))); else g.gruen.matrix.copy(LEER);
  if (weit < 0.05 && staemme === 0) g.sickert.matrix.copy(ort).multiply(M.makeScale(1, 1 + 0.06 * Math.sin(t * 9), 1)); else g.sickert.matrix.copy(LEER);
  g.schwall.forEach((b, i) => {
    const da = klemme(strom * 3 - i), auf = klemme(0.12 + weit * 1.05);
    if (strom <= 0.01 || da <= 0) { b.matrix.copy(LEER); return; }
    b.matrix.copy(ort).multiply(M.makeScale(1 + 0.025 * Math.sin(t * 13 + i), auf * (0.92 + 0.08 * Math.sin(t * 17 + i * 2)) * (0.4 + 0.6 * da), 1));
  });
  g.gischt.forEach((b, i) => {
    const takt = (t * (1.5 + (i % 3) * 0.3) + i * 0.37) % 1, s = strom * (0.5 + 0.9 * Math.sin(Math.PI * takt)) * (0.7 + 0.12 * (i % 4));
    if (s < 0.05) { b.matrix.copy(LEER); return; }
    b.matrix.copy(ort).multiply(lage(((i * 0.618) % 1 - 0.5) * (1.2 + 2.2 * takt), 0.2 + 1.5 * takt * (1 - takt) * (1 + (i % 3) * 0.5), 0.9 + (i % 5) * 0.45 + takt * 0.9, i * 1.3)).multiply(M.makeScale(s, s, s));
  });
  g.stamm.forEach((b, i) => { const da = klemme(staemme - i); if (da <= 0) b.matrix.copy(LEER); else b.matrix.copy(ort).multiply(lage((i % 2 ? 0.07 : -0.05), 0.22 + i * 0.36 + (1 - da) * 1.4, -0.46 - (i % 2) * 0.05, (i % 2 ? 0.05 : -0.07), 0, (i % 2 ? 0.04 : -0.05) + (1 - da) * 0.6)); });
}

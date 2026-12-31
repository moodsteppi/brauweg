/**
 * Was in Tropfstadt immer gleich dasteht: der Hohlraum unter der Wanne mit dem Bauch des Beckens darüber, die Rückseiten der Fliesen ringsum, Pflaster, Kanal und Kai, das
 * Tor, Stege und Bretter. Maße und Orte kommen aus dem Grundriss im Kern; hier kommt nur dazu, woraus es ist.
 *
 * Der Himmel ist ein Bild vom Bad: Wohin man auch schaut, oben hängt die Badewanne, mit Kalk, Rost und Schweißnaht, und sie steht auf ihren vier Füßen mitten in der Stadt.
 */
import { ABFLUSS, ARMENVIERTEL, BAUCH, BAUPLAETZE, DACHWEGE, FUESSE, KANAL, LEITUNG, PFLASTER, STADTEINGANG, STADTRAND, STEGE, STEINPLATZ, TONNEN, TORHOEHE, TORPLATZ, TORSTUFE } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, rundeck, type Zufall } from '../formen';
import { BUNT, glueht, kabel, kammzaun, klotz, knopf, laterne, lichterkette, MESSING, papp, R, STAHL, STEINLICHT, WARM } from './bau';
import { LATERNEN } from './lampen';
import { EMAILLICHT } from './stoff';
import { zierde } from './zierde';

const S = STADTRAND, P = PFLASTER, G = TORHOEHE, B = BAUCH, HOCH = S.decke;
const MOERTEL: Anstrich = { farbe: '#a79aa6', muster: 'stift', linie: 0 }, PFLASTERSTEIN: Anstrich = { farbe: '#8f8099', muster: 'stift', linie: 0 }, EISSTIEL: Anstrich = { farbe: '#e6c594', muster: 'dielen', linie: 1, gross: 0.5 };
/** Email, auch von unten noch hell: Es fängt das Licht aller Laternen. */
const EMAIL: Anstrich = { farbe: '#e6e4d8', muster: 'papier', linie: 0, licht: EMAILLICHT };
/** So weit steht die Wand hinter dem, was daran gebaut ist. Auf gleicher Höhe flackerte beides. */
const HINTER = 0.035;

export function baueGrund(k: Bastler, fein: boolean): void {
  const z = wuerfel(4711);
  huelle(k, z, fein); bauch(k, z, fein); pflaster(k, z, fein); tor(k); fuesse(k, fein); bruecken(k); seile(k); zierde(k, z, fein);
}

// ---------------------------------------------------------------- Die Wände und der Rand

function huelle(k: Bastler, z: Zufall, fein: boolean): void {
  const x0 = S.x0 - HINTER, x1 = S.x1 + HINTER, z0 = S.z0 - HINTER, z1 = S.z1 + HINTER, lx = x1 - x0, lz = z1 - z0, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, oben = HOCH + 0.12;
  const glatt = (b: number, loch?: P2[]): void => k.blatt([[-b / 2, 0], [b / 2, 0], [b / 2, oben], [-b / 2, oben]], MOERTEL, loch ? [loch] : []);
  const { b, h } = STADTEINGANG, w = b / 2;
  k.bei(lage(mx, 0, z0), () => { glatt(lx, [[-w - mx, G], [w - mx, G], [w - mx, G + h], [-w - mx, G + h]]); fliesenruecken(k, z, lx, 1.6, (x, y) => Math.abs(x + mx) < 1.32 && y < G + h + 0.7); fenster(k, z, lx / 2, fein ? 9 : 5, 3.4, 4.35); });
  k.bei(lage(mx, 0, z1, Math.PI), () => { glatt(lx); fliesenruecken(k, z, lx, 1.6); fenster(k, z, lx / 2, fein ? 7 : 4, 3.3, 4.35); });
  k.bei(lage(x1, 0, mz, -R), () => { glatt(lz); fliesenruecken(k, z, lz, 0.3); fenster(k, z, lz / 2 - 0.6, fein ? 8 : 5, 1.7, 4.3); });
  k.bei(lage(x0, 0, mz, R), () => { glatt(lz); fliesenruecken(k, z, lz, 1.6); });
  // Von unten an den Rand: Er liegt ringsum auf den Wänden, dazwischen hängt das Becken.
  k.bei(lage(0, HOCH, 0, 0, R), () => { for (const r of [{ x0, x1, z0, z1: B.z0 + 0.2 }, { x0, x1, z0: B.z1 - 0.2, z1 }, { x0, x1: B.x0 + 0.3, z0: B.z0 + 0.2, z1: B.z1 - 0.2 }, { x0: B.x1 - 0.3, x1, z0: B.z0 + 0.2, z1: B.z1 - 0.2 }]) k.blatt([[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], { ...EMAIL, linie: 1 }); });
  // Die Fuge darunter ist nie ganz dicht: Hier fällt Tageslicht herein.
  const fuge = (m: ReturnType<typeof lage>, l: number): void => k.bei(m, () => { k.blatt(kasten(l, 0.09), { farbe: '#f4fbff', licht: [1.1, 0] }, [], 0.05); for (let i = 0; i < Math.round(l / 1.7); i++) k.bei(lage(-l / 2 + 0.85 + i * 1.7, -0.32, 0.1), () => k.fleck(FLECK.schein, 1.15, 0.62, '#e6f4ff', 0.3, 0)); });
  fuge(lage(mx, HOCH - 0.16, z0), lx - 0.1); fuge(lage(mx, HOCH - 0.16, z1, Math.PI), lx - 0.1); fuge(lage(x1, HOCH - 0.16, mz, -R), lz - 0.1); fuge(lage(x0, HOCH - 0.16, mz, R), lz - 0.1);
  // Der Überlauf vom Becken geht in die Ostwand.
  k.stueck(() => { k.schlauch([[B.x1 + 0.02, 4.2, 3.3], [B.x1 + 0.4, 4.18, 3.3], [B.x1 + 0.56, 4.02, 3.3], [B.x1 + 0.56, 3.3, 3.3], [B.x1 + 0.7, 3.08, 3.3], [S.x1 + HINTER, 3.02, 3.3]], 0.1, 7, STAHL); for (const y of [3.95, 3.35]) k.bei(lage(B.x1 + 0.56, y, 3.3), () => k.drehkoerper([[0.14, -0.05], [0.14, 0.05]], 8, papp('#8fa0ad'))); });
}
/** Die Rückseiten der Fliesen vom Bad: grau und rau, mit Mörtelwülsten, hier und da ein Sprung. Sie sind so groß wie die eine, die fehlt. */
function fliesenruecken(k: Bastler, z: Zufall, breit: number, ab: number, frei: (x: number, y: number) => boolean = () => false): void {
  const n = Math.round(breit / STADTEINGANG.b), b = breit / n, h = 1.1;
  for (let r = 0; ab + r * h < HOCH - 0.35; r++) for (let i = 0; i < n; i++) {
    const x = -breit / 2 + (i + 0.5) * b, y0 = ab + r * h + 0.03, y1 = Math.min(HOCH - 0.24, ab + (r + 1) * h - 0.03), d = (): number => (z() - 0.5) * 0.04, ecke = z() < 0.22 ? 0.24 : 0.04, a = b / 2 - 0.035;
    if (frei(x, y0) || y1 - y0 < 0.2) continue;
    k.blatt([[x - a, y0 + d()], [x + a - ecke, y0], [x + a, y0 + ecke], [x + a, y1 + d()], [x - a, y1]], { farbe: ['#8ea3ae', '#9badb4', '#8597a6', '#a3aeb0'][Math.floor(z() * 4)]!, muster: 'stift', linie: 0.9 }, [], 0.012);
    if (z() < 0.45) for (let q = 0; q < 3; q++) { const y = y0 + ((q + 0.7) / 3.4) * (y1 - y0); k.linie([x - a * 0.75, y, 0.016], [x + a * (0.4 + z() * 0.35), y + d(), 0.016], 2.6, '#b9aaa6'); }
  }
}
/** Dahinter wohnt noch jemand: kleine Fenster in der Wand, manche mit einem Balkon aus einem halben Knopf. */
function fenster(k: Bastler, z: Zufall, halb: number, zahl: number, von: number, bis: number): void {
  const da: P2[] = [];
  for (let i = 0, mal = 0; i < zahl && mal < 200; mal++) {
    const x = (z() * 2 - 1) * (halb - 0.4), y = von + z() * (bis - von);
    if (da.some(([a, b]) => Math.abs(a - x) < 0.6 && Math.abs(b - y) < 0.5)) continue;
    da.push([x, y]); i++;
    const farbe = [WARM, WARM, '#ffdf9a', STEINLICHT, '#ff9ed2'][Math.floor(z() * 5)]!, h = 0.12 + z() * 0.05, u: P2[] = z() < 0.45 ? kreis(h, 8) : [[-h * 0.75, -h], [h * 0.75, -h], [h * 0.75, h * 0.6], [0, h * 1.1], [-h * 0.75, h * 0.6]];
    k.stueck(() => k.bei(lage(x, y, 0.028), () => {
      k.blatt(u.map(([a, b]): P2 => [a * 1.35, b * 1.3]), papp(BUNT[Math.floor(z() * 8)]!, 0.9)); k.blatt(u, glueht(farbe, 0.95), [], 0.012);
      k.linie([0, -h, 0.016], [0, h, 0.016], 0.8, '#3a2c3e'); k.linie([-h, 0, 0.016], [h, 0, 0.016], 0.8, '#3a2c3e');
      if (z() < 0.6) k.bei(lage(0, -h * 1.35, 0.01, 0, -R), () => k.blatt(kreis(0.2, 8).filter(([, b]) => b < 0.01).concat([[0.2, 0]]), papp(BUNT[Math.floor(z() * 8)]!, 1)));
    }));
  }
}

// ---------------------------------------------------------------- Der Bauch des Beckens

function bauch(k: Bastler, z: Zufall, fein: boolean): void {
  const mx = (B.x0 + B.x1) / 2, mz = (B.z0 + B.z1) / 2, y = B.y;
  // Knapp unter dem Becken vom Badezimmer (wannenbau.ts) und überall außerhalb davon: Sieht man durch das Loch hinaus, stehen beide im Bild.
  k.bei(lage(mx, 0, mz), () => k.polster(rundeck(12, 4.6, 0.9, fein ? 5 : 3), [[0, y], [0.9, y + 0.004], [0.953, y + 0.08], [0.984, y + 0.36], [1.004, y + 0.95], [1.014, HOCH + 0.05]], EMAIL, 0.15));
  // `an` schaut von unten darauf: rechts ist +x, oben ist +z.
  const an = (x: number, zz: number, tief: number, bau: () => void, dreh = 0): void => k.bei(lage(x, y - tief, zz, 0, R).multiply(lage(0, 0, 0, 0, 0, dreh)), bau);
  // Zwei Schweißnähte quer, eine längs.
  for (const x of [0.62, 7.55]) for (let i = 0; i < 8; i++) an(x, 1.45 + i * 0.52, 0.012, () => k.zug([[0, 0], [0.03, 0.17], [-0.03, 0.34], [0, 0.52]], '#c3c4bd', 3.2, 0));
  // Rost: um den Abfluss, an den Füßen und in Zungen davon weg.
  for (const [x, zz, b, t, stark] of [[ABFLUSS.x, ABFLUSS.z, 1.15, 1, 0.55], [ABFLUSS.x - 0.85, ABFLUSS.z + 0.2, 0.75, 0.3, 0.5], [ABFLUSS.x + 1.05, ABFLUSS.z - 0.25, 0.95, 0.32, 0.5], [ABFLUSS.x + 0.2, ABFLUSS.z + 1, 0.34, 0.75, 0.5], [9.6, 4.2, 0.55, 0.4, 0.4], [-0.6, 1.9, 0.5, 0.36, 0.4], ...FUESSE.map((f) => [f.x, f.z, 0.5, 0.5, 0.5] as const)] as const) an(x, zz, 0.02, () => k.fleck(FLECK.rund, b, t, '#b5632f', stark, 0));
  // Kalk: Ringe wie auf einer Landkarte, einer im anderen, und wo es am längsten tropft, wachsen Zapfen.
  const klecks = (r: number, n: number): P2[] => { const w: number[] = Array.from({ length: n }, () => 0.8 + z() * 0.4); return w.map((q, i) => [Math.cos((i / n) * 6.283) * r * q * 1.25, Math.sin((i / n) * 6.283) * r * q] as P2); };
  for (const [x, zz, r] of [[1.7, 2.4, 0.62], [5.55, 4.5, 0.55], [2.4, 4.6, 0.42], [8.7, 3, 0.66], [6.6, 1.75, 0.4], [-0.2, 3.1, 0.46], [9.7, 1.6, 0.34], [7.9, 4.8, 0.36]] as const) {
    const form = klecks(r, 11);
    an(x, zz, 0.012, () => { k.blatt(form, { farbe: '#d3e3dc', linie: 1.1, linienfarbe: '#a5bcb5', licht: EMAIL.licht! }); k.blatt(form.map(([a, b]): P2 => [a * 0.62, b * 0.6]), { farbe: '#fbfaf1', linie: 0.9, linienfarbe: '#a5bcb5', licht: EMAIL.licht! }, [], 0.011); });
    for (let i = 0; i < (fein ? 4 : 2); i++) k.stueck(() => k.bei(lage(x + (z() - 0.5) * r, y + 0.02, zz + (z() - 0.5) * r * 0.8, 0, Math.PI), () => { const l = 0.1 + z() * 0.16; k.drehkoerper([[0.045, 0], [0.026, l * 0.5], [0, l]], 6, { farbe: '#f6f8ef', linie: 0.7, licht: [0.08, 0.06] }); }));
  }
  // Hier ist das Email abgeplatzt, darunter ist schwarzes Eisen.
  for (const [x, zz, r] of [[4.9, 2.1, 0.17], [0.2, 4.85, 0.2], [9.2, 4.9, 0.16], [2.9, 1.7, 0.12]] as const) { const form = klecks(r, 8); an(x, zz, 0.012, () => { k.blatt(form.map(([a, b]): P2 => [a * 1.25, b * 1.25]), { farbe: '#b9a58f', linie: 0.8 }); k.blatt(form, { farbe: '#4b4450', muster: 'stift' }, [], 0.011); }); }
  // Wer unter dem Bauch wohnt, sieht keinen Himmel. Also haben sie sich einen gemalt.
  for (const v of ARMENVIERTEL) for (let i = 0; i < (fein ? 15 : 8); i++) {
    const x = v.x0 + 0.25 + z() * (v.x1 - v.x0 - 0.5), zz = Math.max(B.z0 + 0.4, v.z0) + 0.1 + z() * (v.z1 - Math.max(B.z0 + 0.4, v.z0) - 0.2), g = 0.05 + z() * 0.055;
    an(x, zz, 0.034, () => k.blatt(Array.from({ length: 10 }, (_, j): P2 => { const w = (j / 10) * 6.283, q = j % 2 ? g * 0.42 : g; return [Math.cos(w) * q, Math.sin(w) * q]; }), { farbe: ['#eab04a', '#e79a78', '#7fb7c9'][i % 3]!, linie: 0.7, licht: [0.2, 0.15] }), z() * 1.2);
  }
  an(-0.1, 2.0, 0.034, () => k.blatt([...Array.from({ length: 9 }, (_, i): P2 => { const w = -1.2 + (i / 8) * 3.6; return [Math.cos(w) * 0.21, Math.sin(w) * 0.21]; }), ...Array.from({ length: 7 }, (_, i): P2 => { const w = 2.1 - (i / 6) * 3; return [Math.cos(w) * 0.15 - 0.06, Math.sin(w) * 0.17 + 0.03]; })], { farbe: '#f0c65c', linie: 1, licht: [0.25, 0.2] }), 0.4);
  // Das Schild des Herstellers, genietet, seitlich am Bauch.
  k.bei(lage(5.05, 3.72, B.z0 - 0.09, Math.PI), () => { k.blatt(kasten(0.9, 0.4), MESSING); k.blatt(tropfen(0.13), papp('#7fb7c9', 0.9), [], 0.012); for (const s of [-1, 1]) { for (const q of [-1, 1]) k.blatt(kreis(0.025, 6).map(([a, b]): P2 => [a + s * 0.4, b + q * 0.15]), papp('#7a5636', 0), [], 0.012); for (const q of [0.07, 0, -0.07]) k.linie([s * 0.16, q, 0.014], [s * 0.33, q, 0.014], 1.3, '#7a5636'); } });
}

// ---------------------------------------------------------------- Pflaster und Kanal

/** Hier läuft niemand: Hier steht etwas. */
const bebaut = (x: number, z: number, r: number): boolean =>
  BAUPLAETZE.some((p) => Math.abs(x - p.x) < p.b / 2 + r && Math.abs(z - p.z) < p.t / 2 + r) || (x < TORPLATZ.x1 + r && z < TORSTUFE.z1 + r) || (x > KANAL.x0 - r && z > KANAL.z0 - r && z < KANAL.z1 + r) || Math.hypot(x - STEINPLATZ.x, z - STEINPLATZ.z) < STEINPLATZ.stufe.r + r || Math.hypot(x - ABFLUSS.x, z - ABFLUSS.z) < ABFLUSS.r + r || (Math.abs(x - ABFLUSS.x) < 0.12 + r && z < ABFLUSS.z && z > KANAL.z1) || TONNEN.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + r);

function pflaster(k: Bastler, z: Zufall, fein: boolean): void {
  const K = KANAL, lk = K.x1 - K.x0;
  k.bei(lage(0, 0, 0, 0, -R), () => k.blatt(alsUmriss(K), papp('#3f5a6e', 0)));
  k.bei(lage(0, P, 0, 0, -R), () => { for (const f of [{ x0: S.x0, x1: S.x1, z0: S.z0, z1: K.z0 }, { x0: S.x0, x1: K.x0, z0: K.z0, z1: K.z1 }, { x0: S.x0, x1: S.x1, z0: K.z1, z1: S.z1 }]) k.blatt(alsUmriss({ x0: f.x0 - 0.04, x1: f.x1 === S.x1 ? f.x1 + 0.04 : f.x1, z0: f.z0 === S.z0 ? f.z0 - 0.04 : f.z0, z1: f.z1 === S.z1 ? f.z1 + 0.04 : f.z1 }), PFLASTERSTEIN); });
  // Die Ufermauer aus Seifenresten, jeder Stein ein anderer Ton.
  for (const [zz, dreh] of [[K.z0, 0], [K.z1, Math.PI]] as const) k.bei(lage((K.x0 + K.x1) / 2, 0, zz, dreh), () => { const n = 20, b = lk / n; for (let i = 0; i < n; i++) k.blatt([[-lk / 2 + i * b, 0], [-lk / 2 + (i + 1) * b, 0], [-lk / 2 + (i + 1) * b, P], [-lk / 2 + i * b, P]], papp(['#e2b9c4', '#c9d8c6', '#c9c1de', '#e8d6b0'][(i * 3 + (dreh ? 1 : 0)) % 4]!, 0.8)); });
  k.bei(lage(K.x0, 0, (K.z0 + K.z1) / 2, R), () => k.blatt([[-0.3, 0], [0.3, 0], [0.3, P], [-0.3, P]], papp('#c9c1de', 0.8)));
  // Hier läuft ab, was übrig ist: ein Sieb in der Ostwand.
  k.bei(lage(K.x1 + 0.01, 0.16, (K.z0 + K.z1) / 2, -R), () => { k.blatt(kasten(0.6, 0.3), papp('#9aa6b4', 1.2)); k.blatt(kasten(0.5, 0.22), { farbe: '#1a1730' }, [], 0.012); for (const x of [-0.17, 0, 0.17]) k.linie([x, -0.11, 0.02], [x, 0.11, 0.02], 2.6, '#9aa6b4'); });
  // Kopfsteine: am Rand Scherben von Fliesen, unter dem Bauch Pappe, Knöpfe und was sich fand.
  const zahl = fein ? 330 : 170, da: P2[] = [], arm = (x: number, zz: number): boolean => ARMENVIERTEL.some((v) => x > v.x0 && x < v.x1 && zz > v.z0 && zz < v.z1);
  for (let i = 0, mal = 0; i < zahl && mal < 5000; mal++) {
    const x = S.x0 + z() * (S.x1 - S.x0), zz = S.z0 + z() * (S.z1 - S.z0), r = 0.09 + z() * 0.07, unten = arm(x, zz);
    if (bebaut(x, zz, r + 0.02) || Math.abs(zz - 5) < 0.14 + r || da.some(([a, b]) => Math.hypot(a - x, b - zz) < 0.29)) continue;
    da.push([x, zz]); i++;
    k.bei(lage(x, P + 0.011, zz, z() * 6.28, -R), () => {
      if (z() < (unten ? 0.2 : 0.05)) { knopf(k, r, BUNT[Math.floor(z() * 8)]!, 8); return; }
      const n = 4 + Math.floor(z() * 2);
      k.blatt(Array.from({ length: n }, (_, j): P2 => { const w = ((j + z() * 0.45) / n) * 2 * Math.PI; return [Math.cos(w) * r, Math.sin(w) * r]; }), { farbe: (unten ? ['#b98e62', '#a67d58', '#8a7596', '#c7a57c'] : ['#e6f1f4', '#cfe3ea', '#f3ece0', '#b9d6de', '#ead9e4'])[Math.floor(z() * (unten ? 4 : 5))]!, linie: 0.7, linienfarbe: '#5a4d70' });
    });
  }
  // Durch die Südgasse läuft ein Band aus ganzen Mosaiksteinen, wie es sich am Rand gehört.
  for (let i = 0, n = 52, b = (S.x1 - S.x0 - 1.1) / n; i < n; i++) k.bei(lage(S.x0 + 0.8 + (i + 0.5) * b, P + 0.012, 5, 0, -R), () => k.blatt(kasten(b * 0.86, 0.24), { farbe: ['#7fb7c9', '#fdf8ec', '#e8a04b', '#fdf8ec'][i % 4]!, linie: 0.7, linienfarbe: '#5a4d70' }));
  // Und am Wasser Kämme als Geländer: Man steigt darüber.
  const zaun = (a: number, b: number, zz: number, farbe: string): void => kammzaun(k, a, b, P, zz, farbe, 0.13);
  zaun(6.7, 10.5, K.z0 - 0.04, '#7fb7c9');
  // Pfützen, wo es am meisten tropft.
  for (const [x, zz, r] of [[0.1, 3.3, 0.3], [1.9, 3.28, 0.2], [8.4, 3.5, 0.26], [8.2, 4.35, 0.2], [2.45, 4.1, 0.24]] as const) k.bei(lage(x, P + 0.024, zz, r * 9, -R), () => k.blatt(kreis(r, 11).map(([a, b], i): P2 => [a * (1 + 0.25 * Math.sin(i * 2.1)), b * 0.7]), { farbe: '#5f93a8', linie: 0.8, linienfarbe: '#3d5f74', licht: [0.05, 0.12] }));
}

// ---------------------------------------------------------------- Das Tor

function tor(k: Bastler): void {
  const { b, h } = STADTEINGANG, w = b / 2, hinten = S.z0 - HINTER, t = hinten - 0.004, flanke = (m: ReturnType<typeof lage>, l: number): void => k.bei(m, () => k.blatt(kasten(t, l), { farbe: '#cbbfae', muster: 'stift', linie: 0.9 }));
  // Die Laibung: so dick wie die Wand ist, ringsum heller Mörtel.
  flanke(lage(-w, G + h / 2, 0.002 + t / 2, R), h); flanke(lage(w, G + h / 2, 0.002 + t / 2, -R), h);
  k.bei(lage(0, G + h, 0.002 + t / 2, 0, R), () => k.blatt(kasten(b, t), { farbe: '#b9ad9e', muster: 'stift', linie: 0.9 }));
  // Der Torplatz: Bretter aus Eisstielen, die draußen auf Höhe der Fliesen beginnen, darunter Balken.
  const p = TORPLATZ, n = Math.round((p.x1 - p.x0) / 0.2), l = (p.x1 - p.x0) / n, zt = p.z1 - 0.002, zv = 0.002;
  for (let i = 0; i < n; i++) { const x = p.x0 + (i + 0.5) * l, vorn = Math.abs(x) < w - l * 0.4 ? zv : S.z0; k.bei(lage(x, G - 0.004, (vorn + zt) / 2, 0, -R), () => k.blatt(kasten(l - 0.014, zt - vorn), { ...EISSTIEL, farbe: ['#e6c594', '#dab884', '#efd3a8'][i % 3]!, quer: true, linie: 0.8 })); }
  k.bei(lage(0, G - 0.02, 0.3, 0, -R), () => k.blatt(kasten(b, 0.6), papp('#6b5a78', 0)));
  k.bei(lage((p.x0 + p.x1) / 2, 0, p.z1), () => k.blatt([[p.x0 - (p.x0 + p.x1) / 2, P], [p.x1 - (p.x0 + p.x1) / 2, P], [p.x1 - (p.x0 + p.x1) / 2, G - 0.01], [p.x0 - (p.x0 + p.x1) / 2, G - 0.01]], { farbe: '#c79a66', muster: 'dielen', linie: 1.1, gross: 0.5 }));
  k.bei(lage(p.x1, 0, (p.z0 + p.z1) / 2, R), () => k.blatt([[-(p.z1 - p.z0) / 2, P], [(p.z1 - p.z0) / 2, P], [(p.z1 - p.z0) / 2, G - 0.01], [-(p.z1 - p.z0) / 2, G - 0.01]], { farbe: '#c79a66', muster: 'dielen', linie: 1.1, gross: 0.5 }));
  // Die Stufe ist ein Dominostein.
  const s = TORSTUFE; klotz(k, { ...s, z0: s.z0 - 0.02 }, P, s.y, papp('#f2e6cf', 1.2)); for (const x of [-0.42, -0.24, 0.24, 0.42]) k.bei(lage(x, 0.45, s.z1 + 0.012), () => k.blatt(kreis(0.035, 7), { farbe: '#4d4668' })); k.linie([0, P + 0.03, s.z1 + 0.012], [0, s.y - 0.03, s.z1 + 0.012], 1.2);
  // Zwei Zahnbürsten halten einen Bogen aus einem Löffelstiel, darüber hängt der Tropfen, das Wappen der Stadt.
  for (const q of [-1, 1]) zahnbuerste(k, q * (w + 0.12), G, 0.2, 1.62, q < 0 ? '#e2694f' : '#5f8fae', q < 0 ? '#fdf3e0' : '#ffe08a');
  k.stueck(() => k.schlauch([[-w - 0.14, G + 1.5, 0.2], [-w * 0.6, G + 1.7, 0.21], [0, G + 1.78, 0.22], [w * 0.6, G + 1.7, 0.21], [w + 0.14, G + 1.5, 0.2]], 0.045, 7, STAHL));
  k.bei(lage(0, G + 1.72, 0.29), () => { k.blatt(kreis(0.19, 14), papp('#3f3a5c', 1.4)); k.blatt(tropfen(0.13), { ...glueht('#9be7ff', 0.8, 1.1) }, [], 0.014); });
  for (const q of [-1, 1]) laterne(k, q * 0.72, G + 1.36, 0.34, WARM, '#7a3358', 0.5);
  // Das Tageslicht aus dem Bad liegt auf den Brettern.
  k.bei(lage(0, G + 0.012, 0.62, 0, -R), () => k.fleck(FLECK.schein, 0.72, 0.72, '#eef8ff', 0.42, 0));
}
/** Spitze oben, unten rund. */
export const tropfen = (r: number): P2[] => [...Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI * 0.9 + (i / 8) * Math.PI * 1.2; return [Math.cos(w) * r * 0.72, Math.sin(w) * r * 0.72 - r * 0.22]; }), [0, r]];
/** Steht aufrecht: ein Stiel, oben der Kopf mit Borsten zur Seite. */
function zahnbuerste(k: Bastler, x: number, y: number, z: number, h: number, farbe: string, borsten: string): void {
  k.stueck(() => k.bei(lage(x, y, z), () => {
    k.drehkoerper([[0.055, 0], [0.065, h * 0.2], [0.05, h * 0.5], [0.04, h * 0.7], [0.055, h * 0.78], [0.055, h * 0.97], [0.03, h]], 7, papp(farbe));
    k.bei(lage(0, h * 0.78, 0.04), () => k.brett(0.08, h * 0.19, 0.08, { farbe: borsten, muster: 'welle', linie: 0.9 }));
  }));
}

// ---------------------------------------------------------------- Füße, Stege, Bretter

/** Die Wanne steht auf Löwenfüßen, und die Stadt hat sich darum herumgebaut. */
function fuesse(k: Bastler, fein: boolean): void {
  for (const f of FUESSE) k.stueck(() => k.bei(lage(f.x, 0, f.z), () => {
    const n = fein ? 12 : 8, r = f.r;
    k.drehkoerper([[r * 1.05, P], [r * 1.2, P + 0.08], [r * 1.1, P + 0.18], [r * 0.6, P + 0.34], [r * 0.52, 1.1], [r * 0.62, 1.7], [r * 0.95, 2.15], [r * 1.5, 2.5], [r * 2.3, 2.72], [r * 2.7, B.y - 0.012]], n, MESSING);
    for (const [y, q] of [[1.02, 0.66], [1.62, 0.74]] as const) k.drehkoerper([[r * q, y - 0.03], [r * (q + 0.1), y], [r * q, y + 0.03]], n, papp('#b9853a', 0.8));
    for (let i = 0; i < 5; i++) { const w = (i / 5) * 6.283 + 0.3; k.bei(lage(Math.cos(w) * r * 1.08, P + 0.05, Math.sin(w) * r * 1.08), () => k.kugel(0.055, 6, papp('#d8a24e', 0.8), 0.05)); }
  }));
}
function bruecken(k: Bastler): void {
  // Die Stege: Eisstiele auf zwei Bleistiften.
  for (const { x, b } of STEGE) k.stueck(() => {
    for (const s of [-1, 1]) k.schlauch([[x + s * (b / 2 - 0.12), 0.21, KANAL.z0 - 0.06], [x + s * (b / 2 - 0.12), 0.21, KANAL.z1 + 0.06]], 0.035, 6, papp('#eab04a', 0.8));
    const n = 6, t = (KANAL.z1 - KANAL.z0 + 0.2) / n;
    for (let i = 0; i < n; i++) k.bei(lage(x, P - 0.022, KANAL.z0 - 0.1 + (i + 0.5) * t, (i % 2 ? 1 : -1) * 0.02), () => k.quader(b, 0.036, t - 0.016, { ...EISSTIEL, farbe: i % 2 ? '#e6c594' : '#d9b27c', linie: 0.8 }));
  });
  for (const w of DACHWEGE) {
    const b = w.x1 - w.x0, t = w.z1 - w.z0, quer = b > t, l = quer ? b : t, s = quer ? t : b, r = s * 0.48, um: P2[] = [[1, 1], [-1, -1]].flatMap(([, q]) => Array.from({ length: 5 }, (_, i): P2 => { const g = (q! > 0 ? 0 : Math.PI) + (i / 4) * Math.PI; return [Math.cos(g) * r, Math.sin(g) * r * 0.6 + q! * (l / 2 - r * 0.6)]; }));
    k.stueck(() => k.bei(lage((w.x0 + w.x1) / 2, w.y, (w.z0 + w.z1) / 2, quer ? R : 0, -R), () => {
      if (w.id === 'feile') { k.platte(um, 0.08, { farbe: '#e8a7a0', muster: 'stift', linie: 1.4 }, papp('#d9d3cb'), papp('#cfc7bd')); k.blatt(kasten(s * 0.72, l * 0.74), { farbe: '#cf8683', muster: 'flausch', linie: 0.7, gross: 0.5 }, [], 0.011); }
      else k.platte(um, 0.07, { ...EISSTIEL, quer: true }, { ...EISSTIEL, farbe: '#cfa871' }, papp('#d9b27c'));
    }));
    // Woran sie hängen: Schnüre hinauf zum Bauch.
    for (const q of [-1, 1]) for (const o of [-1, 1]) { const x = quer ? (w.x0 + w.x1) / 2 + q * (l / 2 - 0.16) : (w.x0 + w.x1) / 2 + o * (s / 2), zz = quer ? (w.z0 + w.z1) / 2 + o * (s / 2) : (w.z0 + w.z1) / 2 + q * (l / 2 - 0.16); if (zz > B.z0 + 0.3) k.linie([x, w.y - 0.03, zz], [x, B.y, zz], 1.6, '#e6d3ae'); }
  }
}

// ---------------------------------------------------------------- Seile

/** An den Kabeln hängen die Laternen, und alle führen zum Stein. Die langen Ketten gehen von Fuß zu Fuß. */
function seile(k: Bastler): void {
  for (const [i, { x, y, z, viertel }] of LATERNEN.entries()) {
    laterne(k, x, y, z, viertel === 'reich' ? WARM : '#ff9a4a', ['#c2604f', '#5f8fae', '#7a3358', '#527f55'][i % 4], viertel === 'reich' ? 0.72 : 0.44);
    const bis = viertel === 'reich' && z === LEITUNG.hinauf[4]!.z && x < LEITUNG.hinauf[3]!.x ? LEITUNG.hinauf[4]!.y - LEITUNG.r : z < B.z0 + 0.1 || x > B.x1 - 0.1 || x < B.x0 + 0.1 ? HOCH : B.y; k.linie([x, y + 0.1, z], [x, bis, z], 1.3, '#3a3350');
  }
  const s: readonly [number, number, number] = [STEINPLATZ.x, STEINPLATZ.y + 0.32, STEINPLATZ.z], rand = LATERNEN.filter((l) => l.viertel === 'reich'), an = (nr: number): readonly [number, number, number] => { const l = rand[nr]!; return [l.x, l.y + 0.16, l.z]; };
  const zug = (l: readonly (readonly [number, number, number])[], durch = 0.1): void => { for (let i = 0; i + 1 < l.length; i++) kabel(k, l[i]!, l[i + 1]!, durch, '#3a3350', 1.8, 5); };
  zug([s, an(2), an(1), an(0)]); zug([an(2), an(3), an(4), an(15)]); zug([s, an(14), an(9), an(8), an(7), an(6), an(5)]); zug([an(9), an(10), an(11), an(12)]); zug([an(5), an(13)]);
  const [a, b, c, d] = FUESSE.map((f): [number, number, number] => [f.x, 2.42, f.z]) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
  lichterkette(k, a, b, 0.22); lichterkette(k, a, [ABFLUSS.x - 0.3, 2.5, ABFLUSS.z - 0.2], 0.24, [WARM]); lichterkette(k, [ABFLUSS.x + 0.3, 2.5, ABFLUSS.z + 0.2], c, 0.26, [WARM, STEINLICHT]); lichterkette(k, c, d, 0.24);
}

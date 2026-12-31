/**
 * Was in Tropfstadt immer gleich dasteht: die Höhle unter der Wanne mit ihren Wänden, Pflaster und Kanal, Tor, Galerie, Terrasse, Treppen, Brücken. Maße und Orte kommen aus
 * dem Grundriss im Kern; hier kommt nur dazu, woraus es ist: Fliesenscherben, Eisstiele, Zahnbürsten, eine Nagelfeile.
 */
import { ABFLUSS, ABSATZ, AUFZUG, BRUNNEN, FEILE, GALERIE, GERUESTE, KANAL, PFEILER, PFLASTER, PFOSTEN, STADTEINGANG, STADTRAND, STAPEL, TERRASSE, TORHOEHE, TORPLATZ, TREPPEN, UNTERBAU, type Kasten } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, type Zufall } from '../formen';
import { BUNT, glueht, HOLZ, kabel, KACHEL, kammzaun, klotz, knopf, KUPFER, laterne, lichterkette, papp, R, schatten, STAHL, STEINLICHT, WARM, wimpel } from './bau';
import { LATERNEN } from './lampen';
import { zierde } from './zierde';

const S = STADTRAND, P = PFLASTER, G = TORHOEHE, T = TERRASSE.y;
const MAUER: Anstrich = { farbe: '#8d6f86', muster: 'ziegel', linie: 0 }, PFLASTERSTEIN: Anstrich = { farbe: '#8b7c9c', muster: 'stift', linie: 0 }, EISSTIEL: Anstrich = { farbe: '#e6c594', muster: 'dielen', linie: 1 };

export function baueGrund(k: Bastler, fein: boolean): void {
  const z = wuerfel(4711);
  hoehle(k, z, fein); pflaster(k, z, fein); tor(k, z); hochbau(k, z); treppen(k, z); bruecken(k); stapel(k, z); geruest(k); seile(k); zierde(k, z, fein);
}

// ---------------------------------------------------------------- Die Höhle

function hoehle(k: Bastler, z: Zufall, fein: boolean): void {
  const hoch = S.decke, wand = (m: ReturnType<typeof lage>, b: number, bau: (halb: number) => void): void => k.bei(m, () => { k.blatt([[-b / 2, 0], [b / 2, 0], [b / 2, hoch + 0.6], [-b / 2, hoch + 0.6]], MAUER); bau(b / 2); });
  const lx = S.x1 - S.x0, lz = S.z1 - S.z0, mx = (S.x0 + S.x1) / 2, mz = (S.z0 + S.z1) / 2;
  wand(lage(mx, 0, S.z0), lx, (h) => { fliesenruecken(k, z, h, 6.2); fenster(k, z, h, fein ? 46 : 26, 5.4, 9.6); });
  wand(lage(mx, 0, S.z1, Math.PI), lx, (h) => { fliesenruecken(k, z, h, 7.4); fenster(k, z, h, fein ? 34 : 20, 6.6, 9.8); });
  wand(lage(S.x1, 0, mz, -R), lz, (h) => { fliesenruecken(k, z, h, 5.6); fenster(k, z, h, fein ? 26 : 14, 4.6, 9.4); });
  wand(lage(S.x0, 0, mz, R), lz, (h) => { fliesenruecken(k, z, h, 7.6); fenster(k, z, h, fein ? 20 : 12, 7.4, 9.8); });
  // Der Bauch der Wanne: weißes Email mit Rippen und Rost, in der Mitte am tiefsten.
  const bogen = [[S.z0, 11.4], [-7.4, 11], [-3.8, 10.45], [-0.6, 10.25], [2.6, 10.35], [6, 10.8], [S.z1, 11.4]] as const, stuecke = 7;
  for (let i = 0; i < stuecke; i++) {
    const x0 = S.x0 + (lx / stuecke) * i, x1 = x0 + lx / stuecke;
    for (let j = 0; j + 1 < bogen.length; j++) {
      const [za, ya] = bogen[j]!, [zb, yb] = bogen[j + 1]!, weit = Math.hypot(zb - za, yb - ya);
      k.bei(lage((x0 + x1) / 2, (ya + yb) / 2, (za + zb) / 2, 0, R + Math.atan2(ya - yb, zb - za)), () => {
        k.blatt(kasten(x1 - x0, weit), { farbe: '#cdd9e6', muster: 'papier' });
        if (i) k.linie([-(x1 - x0) / 2, -weit / 2, 0.01], [-(x1 - x0) / 2, weit / 2, 0.01], 2.2, '#8fa0b8');
      });
    }
  }
  for (const [x, zz, r] of [[-6, 3, 1.3], [2, -5, 1], [6.6, 4.4, 1.5], [17.4, 5.2, 1], [-1.8, 6.4, 0.8], [8, -6.6, 1.1]] as const) k.bei(lage(x, 10.2 + Math.abs(zz) * 0.045, zz, 0, R), () => k.fleck(FLECK.rund, r * 1.4, r, '#b0643c', 0.5, 0));
  // Rohre an der Wand: eins aus Kupfer die ganze Nordseite entlang, eins mit Ventil im Süden, und das Fallrohr in der Ecke.
  k.schlauch([[S.x0, 7.6, -9.2], [6.4, 7.6, -9.2], [7.4, 7.6, -9.2], [7.8, 7.2, -9.2], [7.8, 3, -9.25]], 0.26, 8, KUPFER);
  k.schlauch([[S.x0, 9, 8.2], [8, 9, 8.2], [S.x1, 8.6, 8.2]], 0.2, 7, papp('#8fb3b8'));
  k.schlauch([[19.1, 0, 8.05], [19.1, 11, 8.05]], 0.34, 8, papp('#7d8fa8'));
  k.schlauch([[-8.2, 0, -9.1], [-8.2, 11, -9.1]], 0.24, 7, KUPFER);
  for (const [x, y, zz, r] of [[-3, 7.6, -9.2, 0.34], [3.4, 7.6, -9.2, 0.34], [-7, 9, 8.2, 0.27], [2.4, 9, 8.2, 0.27], [13, 8.8, 8.2, 0.27]] as const) k.bei(lage(x, y, zz, 0, 0, R), () => k.drehkoerper([[r - 0.04, -0.12], [r, -0.1], [r, 0.1], [r - 0.04, 0.12]], 8, papp('#b06f45')));
  k.bei(lage(5, 8.98, 7.92, Math.PI), () => { k.bogen(0, 0, 0.44, '#c8483a', 6, 0, 2 * Math.PI, 14); for (let i = 0; i < 3; i++) { const w = (i / 3) * Math.PI; k.linie([Math.cos(w) * 0.44, Math.sin(w) * 0.44, 0], [-Math.cos(w) * 0.44, -Math.sin(w) * 0.44, 0], 4, '#c8483a'); } });
}
/** Oben schaut man auf die Rückseite der Fliesen: Mörtel, und hier und da fehlt eine Ecke. */
function fliesenruecken(k: Bastler, z: Zufall, halb: number, ab: number): void {
  const n = Math.round((halb * 2) / 1.75), b = (halb * 2) / n;
  for (let r = 0; ab + r * 1.7 < 11; r++) for (let i = 0; i < n; i++) {
    if (z() < 0.34 - r * 0.1) continue;
    const x = -halb + (i + 0.5) * b, y = ab + r * 1.7 + 0.85, d = (): number => (z() - 0.5) * 0.08, ecke = z() < 0.2 ? 0.45 : 0.06;
    k.blatt([[x - b / 2 + 0.06, y - 0.8 + d()], [x + b / 2 - ecke, y - 0.8], [x + b / 2 - 0.06, y - 0.8 + ecke], [x + b / 2 - 0.06, y + 0.79 + d()], [x - b / 2 + 0.06, y + 0.79]], { farbe: ['#7f8fa6', '#8896ab', '#75879e'][Math.floor(z() * 3)]!, muster: 'stift', linie: 1 }, [], 0.05 + z() * 0.03);
  }
}
/** Dahinter wohnen noch viel mehr: lauter kleine Fenster in der Wand, mit Leitern und Balkonen aus Knöpfen. */
function fenster(k: Bastler, z: Zufall, halb: number, zahl: number, von: number, bis: number): void {
  const da: P2[] = [];
  for (let i = 0, mal = 0; i < zahl && mal < 400; mal++) {
    const x = (z() * 2 - 1) * (halb - 0.6), y = von + z() ** 1.3 * (bis - von);
    if (da.some(([a, b]) => Math.abs(a - x) < 0.75 && Math.abs(b - y) < 0.7)) continue;
    da.push([x, y]); i++;
    const farbe = [WARM, WARM, '#ffdf9a', STEINLICHT, '#ff9ed2'][Math.floor(z() * 5)]!, rund = z() < 0.45, h = 0.2 + z() * 0.1;
    k.bei(lage(x, y, 0.12), () => {
      const u: P2[] = rund ? kreis(h, 8) : [[-h * 0.75, -h], [h * 0.75, -h], [h * 0.75, h * 0.6], [0, h * 1.1], [-h * 0.75, h * 0.6]];
      k.blatt(u.map(([a, b]): P2 => [a * 1.35, b * 1.3]), papp(BUNT[Math.floor(z() * 8)]!, 0.9)); k.blatt(u, glueht(farbe, 0.95), [], 0.015);
      k.linie([0, -h, 0.02], [0, h, 0.02], 1, '#3a2c3e'); k.linie([-h, 0, 0.02], [h, 0, 0.02], 1, '#3a2c3e');
      if (z() < 0.4) k.bei(lage(0, -h * 1.35, 0.02, 0, -R), () => { k.blatt(kreis(0.32, 8).filter(([, b]) => b < 0.01).concat([[0.32, 0]]), papp(BUNT[Math.floor(z() * 8)]!, 1)); });
      else if (z() < 0.4) { const l = 0.6 + z() * 0.9; for (const s of [-0.11, 0.11]) k.linie([s, -h * 1.2, 0.03], [s, -h - l, 0.03], 1.1, '#e6c594'); for (let q = 0.2; q < l; q += 0.2) k.linie([-0.11, -h - q, 0.03], [0.11, -h - q, 0.03], 1, '#e6c594'); }
      k.fleck(FLECK.schein, h * 3.4, h * 3.4, farbe, 0.02, 0.2);
    });
  }
}

// ---------------------------------------------------------------- Pflaster und Kanal

function pflaster(k: Bastler, z: Zufall, fein: boolean): void {
  k.bei(lage(0, 0, 0, 0, -R), () => {
    k.blatt(alsUmriss({ x0: S.x0, x1: KANAL.x1, z0: KANAL.z0, z1: KANAL.z1 }), papp('#3f5a6e', 0));
  });
  const flaechen: Kasten[] = [{ x0: S.x0, x1: S.x1, z0: S.z0, z1: KANAL.z0 }, { x0: KANAL.x1, x1: S.x1, z0: KANAL.z0, z1: KANAL.z1 }, { x0: S.x0, x1: S.x1, z0: KANAL.z1, z1: S.z1 }];
  for (const f of flaechen) k.bei(lage(0, P, 0, 0, -R), () => k.blatt(alsUmriss(f), PFLASTERSTEIN));
  // Die Ufermauer aus Seifenresten.
  const ufer = papp('#c9a9b8', 1.1);
  for (const [zz, dreh] of [[KANAL.z0, 0], [KANAL.z1, Math.PI]] as const) k.bei(lage((KANAL.x0 + KANAL.x1) / 2, 0, zz, dreh), () => k.blatt([[-(KANAL.x1 - KANAL.x0) / 2, 0], [(KANAL.x1 - KANAL.x0) / 2, 0], [(KANAL.x1 - KANAL.x0) / 2, P], [-(KANAL.x1 - KANAL.x0) / 2, P]], ufer));
  k.bei(lage(KANAL.x1, 0, (KANAL.z0 + KANAL.z1) / 2, -R), () => k.blatt([[-0.6, 0], [0.6, 0], [0.6, P], [-0.6, P]], ufer));
  // Hier läuft ab, was übrig ist: ein Sieb in der Westwand.
  k.bei(lage(S.x0 + 0.03, 0.62, -4.5, R), () => { k.blatt([...kreis(0.62, 14)], papp('#9aa6b4', 1.6)); k.blatt(kreis(0.5, 14), { farbe: '#1a1730' }, [], 0.01); for (const x of [-0.3, -0.1, 0.1, 0.3]) k.linie([x, -0.48, 0.02], [x, 0.48, 0.02], 3.4, '#9aa6b4'); });
  // Scherben der fehlenden Fliese und viele andere, Knöpfe und Münzen dazwischen.
  const frei = (x: number, zz: number): boolean => !(zz > KANAL.z0 - 0.2 && zz < KANAL.z1 + 0.2 && x < KANAL.x1 + 0.2) && !(x < UNTERBAU.x1 && zz > UNTERBAU.z0 && zz < UNTERBAU.z1) && !(zz > TERRASSE.z0 && x > TERRASSE.x0 && x < TERRASSE.x1) && !(Math.abs(x) < 1.9 && zz > -1.4 && zz < 0) && Math.hypot(x - BRUNNEN.x, zz - BRUNNEN.z) > 3.05;
  const farben = ['#cfe3ea', '#b9d6de', '#e9eef0', '#9fc3cf', '#d9c7d6', '#efe0c8'], zahl = fein ? 420 : 230, da: [number, number][] = [];
  for (let i = 0, mal = 0; i < zahl && mal < 4000; mal++) {
    const x = S.x0 + 0.2 + z() * (S.x1 - S.x0 - 0.4), zz = S.z0 + 2.2 + z() * (S.z1 - S.z0 - 2.5);
    if (!frei(x, zz) || da.some(([a, b]) => Math.hypot(a - x, b - zz) < 0.52)) continue;
    da.push([x, zz]); i++;
    k.bei(lage(x, P + 0.006, zz, z() * 6.28, -R), () => {
      if (z() < 0.1) { knopf(k, 0.19 + z() * 0.07, BUNT[Math.floor(z() * 8)]!, 9); return; }
      const n = 4 + Math.floor(z() * 2), r = 0.2 + z() * 0.12;
      k.blatt(Array.from({ length: n }, (_, j): P2 => { const w = ((j + z() * 0.45) / n) * 2 * Math.PI; return [Math.cos(w) * r, Math.sin(w) * r]; }), { farbe: farben[Math.floor(z() * 6)]!, linie: 0.8, linienfarbe: '#5a4d70' });
    });
  }
  // Um den Brunnen liegt es in Ringen: Fliesenstücke, dann Kronkorken.
  for (const [r, n, l, b, farbe] of [[1.75, 18, 0.5, 0.4, '#b9d6de'], [2.24, 22, 0.52, 0.4, '#e9eef0'], [2.72, 26, 0.54, 0.38, '#9fc3cf']] as const) for (let i = 0; i < n; i++) {
    const w = ((i + (r > 2 && r < 2.5 ? 0.5 : 0)) / n) * 2 * Math.PI;
    k.bei(lage(BRUNNEN.x + Math.cos(w) * r, P + 0.007, BRUNNEN.z + Math.sin(w) * r, R - w, -R), () => k.blatt([[-l / 2 + z() * 0.04, -b / 2], [l / 2 - z() * 0.04, -b / 2], [l / 2 + 0.01, b / 2], [-l / 2, b / 2]], { farbe: i % 5 === 2 ? '#7fb7c9' : farbe, linie: 0.8, linienfarbe: '#5a4d70' }));
  }
  kammzaun(k, S.x0 + 0.1, -3.9, P, KANAL.z0 - 0.06, '#e79a78'); kammzaun(k, -2.3, 3.8, P, KANAL.z0 - 0.06, '#7fb7c9'); kammzaun(k, 5.4, 7.5, P, KANAL.z0 - 0.06, '#c78ac0');
  kammzaun(k, S.x0 + 0.1, -3.9, P, KANAL.z1 + 0.06, '#9ccb86'); kammzaun(k, -2.3, 3.8, P, KANAL.z1 + 0.06, '#eab04a'); kammzaun(k, 5.4, 7.5, P, KANAL.z1 + 0.06, '#e2694f');
  schatten(k, 14, P, -7.3, 2.5, 2.4, 0.4, FLECK.rund);
}

// ---------------------------------------------------------------- Tor, Galerie, Terrasse

function tor(k: Bastler, z: Zufall): void {
  const { b, h } = STADTEINGANG;
  // Unter dem Tor steht die Wannenfront auf einem Pfeiler aus dicken Steinen.
  klotz(k, { ...PFEILER }, 0, G, { ...MAUER, linie: 1.4 }, null);
  const oben = S.decke - G, loch: P2[] = [[-b / 2, 0], [b / 2, 0], [b / 2, h], [-b / 2, h]];
  k.bei(lage(0, G, 0), () => {
    // Das Loch: drüben ist das helle Bad.
    k.blatt([[-1.9, 0], [-b / 2, 0], [-b / 2, h], [b / 2, h], [b / 2, 0], [1.9, 0], [1.9, oben], [-1.9, oben]], { farbe: '#93a3b8', muster: 'stift', linie: 1.3 });
    // Seine Tiefe ist nur gemalt: Eine echte Nische sähe man, sobald die Kamera neben der Front steht, von hinten als weißen Kasten.
    const w = b / 2, t = 0.17, hinten = h - 0.2;
    k.blatt(loch, { ...KACHEL, linie: 1.2 }, [], 0.004);
    k.blatt([[-w + t, 0.1], [w - t, 0.1], [w - t, hinten], [-w + t, hinten]], { farbe: '#eaf6ff', licht: [0.95, 0], linie: 0.8 }, [], 0.008);
    for (const [x, y, x1, y1] of [[-w, 0, -w + t, 0.1], [w, 0, w - t, 0.1], [w, h, w - t, hinten], [-w, h, -w + t, hinten]] as const) k.linie([x, y, 0.008], [x1, y1, 0.008], 1.1);
    // Drüben ahnt man die Fliesen vom Bad.
    for (const y of [0.55, 1]) k.linie([-w + t, y, 0.012], [w - t, y, 0.012], 0.8, '#b9d3e2'); for (const x of [-0.22, 0.22]) k.linie([x, 0.1, 0.012], [x, hinten, 0.012], 0.8, '#b9d3e2');
    schein(k, 0, h * 0.55, 0.05);
    // Stadttor: zwei Zahnbürsten halten einen Bogen aus einem Löffelstiel, darüber hängt der Tropfen, das Wappen der Stadt.
    for (const s of [-1, 1]) zahnbuerste(k, s * 1.02, 0, 0.14, 2.5, s < 0 ? '#e2694f' : '#5f8fae', s < 0 ? '#fdf3e0' : '#ffe08a');
    k.stueck(() => k.schlauch([[-1.06, 2.28, 0.14], [-0.6, 2.62, 0.16], [0, 2.74, 0.17], [0.6, 2.62, 0.16], [1.06, 2.28, 0.14]], 0.075, 7, STAHL));
    k.bei(lage(0, 2.06, 0.22), () => { k.blatt(kreis(0.34, 14), papp('#3f3a5c', 1.6)); k.blatt(tropfen(0.24), { ...glueht('#9be7ff', 0.8, 1.2) }, [], 0.02); k.linie([0, 0.34, 0], [0, 0.66, -0.05], 1.6); });
  });
  for (const s of [-1, 1]) laterne(k, s * 1.24, G + 1.9, 0.36, WARM, '#7a3358', 0.85);
  // Und der Lichtstreifen, der durch das Loch auf die Bretter fällt.
  k.bei(lage(0, G + 0.02, 0.95, 0, -R), () => k.fleck(FLECK.schein, 0.95, 1.35, '#dff1ff', 0.5, 0));
  void z;
}
const schein = (k: Bastler, x: number, y: number, z: number): void => k.bei(lage(x, y, z), () => k.fleck(FLECK.schein, 1.25, 1.4, '#dff1ff', 0.4, 0));
/** Spitze oben, unten rund. */
export const tropfen = (r: number): P2[] => [...Array.from({ length: 9 }, (_, i): P2 => { const w = Math.PI * 0.9 + (i / 8) * Math.PI * 1.2; return [Math.cos(w) * r * 0.72, Math.sin(w) * r * 0.72 - r * 0.22]; }), [0, r]];
/** Steht aufrecht: ein Stiel, oben der Kopf mit Borsten zur Seite. */
export function zahnbuerste(k: Bastler, x: number, y: number, z: number, h: number, farbe: string, borsten: string, dreh = 0): void {
  k.stueck(() => k.bei(lage(x, y, z, dreh), () => {
    k.drehkoerper([[0.1, 0], [0.115, h * 0.2], [0.085, h * 0.5], [0.07, h * 0.7], [0.1, h * 0.78], [0.1, h * 0.97], [0.05, h]], 7, papp(farbe));
    k.bei(lage(0, h * 0.78, 0.07), () => k.brett(0.16, h * 0.19, 0.15, { farbe: borsten, muster: 'welle', linie: 0.9 }));
  }));
}

function hochbau(k: Bastler, z: Zufall): void {
  // Torplatz und Galerie: Eisstiele, darunter Balken.
  for (const f of [TORPLATZ, GALERIE]) klotz(k, f, G - 0.3, G, { farbe: '#c79a66', muster: 'dielen', linie: 1.3 }, EISSTIEL, true);
  for (const x of [-7.6, -5.8, -4, -1.6, 0, 1.7]) klotz(k, { x0: x - 0.09, x1: x + 0.09, z0: x > -2 ? 0.05 : -1.3, z1: 2.55 }, G - 0.46, G - 0.3, { ...HOLZ, linie: 1 }, null, true);
  // Unter der Galerie: ein Haus aus alten Kacheln mit Läden auf beiden Seiten.
  klotz(k, UNTERBAU, P, G - 0.3, { farbe: '#b98fa6', muster: 'ziegel', linie: 1.6 }, null);
  klotz(k, { x0: UNTERBAU.x0 - 0.04, x1: UNTERBAU.x1 + 0.04, z0: UNTERBAU.z0 - 0.04, z1: UNTERBAU.z1 + 0.04 }, P, P + 0.22, papp('#6b5a78'), papp('#6b5a78'));
  // Die Terrasse: unten Schwammkork, oben Bretter, vorn eine Kante aus einem Lineal.
  klotz(k, TERRASSE, P, T, { farbe: '#a98a72', muster: 'ziegel', linie: 1.6 }, { ...EISSTIEL, farbe: '#d8b487', quer: true });
  k.stueck(() => k.bei(lage((TERRASSE.x0 + TERRASSE.x1) / 2, T - 0.24, TERRASSE.z0 - 0.045, Math.PI), () => {
    const l = (TERRASSE.x1 - TERRASSE.x0) / 2;
    k.brett(l * 2, 0.24, 0.09, papp('#f0c95c', 1.1));
    for (let i = 0; i < 82; i++) { const x = -l + 0.2 * (i + 0.5); k.linie([x, 0.24, 0.055], [x, i % 5 ? 0.16 : 0.1, 0.055], 0.9); }
  }));
  for (const x of [-4, 0.95, 3.55, 6.5, 9.5, 12]) k.stueck(() => k.bei(lage(x, P, TERRASSE.z0 - 0.02, Math.PI), () => k.brett(0.24, T - P - 0.24, 0.1, { ...HOLZ, linie: 1.2 })));
  // Niedrige Kämme als Geländer: Man steigt darüber.
  kammzaun(k, -8.4, -2.5, G, GALERIE.z1 - 0.05, '#c78ac0', 0.24); kammzaun(k, -2.3, -0.65, G, TORPLATZ.z1 - 0.05, '#7fb7c9', 0.24); kammzaun(k, 0.65, 2.5, G, TORPLATZ.z1 - 0.05, '#7fb7c9', 0.24);
  kammzaun(k, -4.1, -2.5, T, TERRASSE.z0 + 0.06, '#e79a78', 0.24); kammzaun(k, 0.6, 5.6, T, TERRASSE.z0 + 0.06, '#e79a78', 0.24); kammzaun(k, 7.2, 12.1, T, TERRASSE.z0 + 0.06, '#9ccb86', 0.24);
  for (const [i, p] of PFOSTEN.entries()) k.stueck(() => k.bei(lage(p.x, 0.02, p.z), () => {
    const farbe = ['#e2694f', '#7fb7c9', '#eab04a', '#9ccb86', '#f0e3c4', '#c78ac0', '#a9b3bd', '#a9b3bd'][i % 8]!;
    k.drehkoerper([[p.r * 1.5, P], [p.r * 1.5, P + 0.12], [p.r, P + 0.2], [p.r * 0.86, p.y * 0.5], [p.r, p.y - 0.02]], 8, papp(farbe));
    if (p.y > 4) k.drehkoerper([[p.r * 1.12, p.y * 0.62], [p.r * 1.16, p.y * 0.62 + 0.1], [p.r * 1.12, p.y * 0.62 + 0.2]], 8, papp('#fdf3e0'));
  }));
  void z;
}

// ---------------------------------------------------------------- Treppen, Brücken, Aufzug

function treppen(k: Bastler, z: Zufall): void {
  const farben = ['#f2e6cf', '#e7d3b4', '#f2e6cf', '#dfc7a2'];
  // Stufen aus Dominosteinen: Punkte auf der Vorderkante.
  for (const [i, f] of TREPPEN.entries()) k.stueck(() => {
    const u = f.y - f.dicke, massiv = u < 0.01;
    k.bei(lage(f.x, massiv ? P : u, f.z), () => k.quader(f.b, f.y - (massiv ? P : u), f.t, papp(farben[i % 4]!, 1.2), 0.012, z));
    const auf = f.id.startsWith('west') ? -1 : 1, x = f.x + (auf * f.b) / 2;
    k.bei(lage(x + auf * 0.014, f.y - 0.15, f.z, auf * R), () => { for (const s of [-1, 1]) for (let q = 0; q <= (i * 7) % 3; q++) k.blatt(kreis(0.045, 6).map(([a, b]): P2 => [a + s * f.t * 0.25 + (q - 1) * 0.16, b]), { farbe: '#4d4668' }, [], 0.004); });
  });
  klotz(k, ABSATZ, ABSATZ.y - 0.34, ABSATZ.y, papp('#e7d3b4', 1.2), papp('#f2e6cf', 0), true);
}
function bruecken(k: Bastler): void {
  // Die Nagelfeile: vorn und hinten rund, rau in der Mitte.
  const l = FEILE.z1 - FEILE.z0 + 0.5, b = FEILE.x1 - FEILE.x0, x = (FEILE.x0 + FEILE.x1) / 2, zm = (FEILE.z0 + FEILE.z1) / 2, rund: P2[] = [[-b / 2, -l / 2 + 0.2], [-b / 4, -l / 2], [b / 4, -l / 2], [b / 2, -l / 2 + 0.2], [b / 2, l / 2 - 0.2], [b / 4, l / 2], [-b / 4, l / 2], [-b / 2, l / 2 - 0.2]];
  k.stueck(() => {
    k.bei(lage(x, FEILE.y + 0.004, zm, 0, -R), () => {
      k.platte(rund, 0.12, { farbe: '#e8a7a0', muster: 'stift', linie: 1.6 }, papp('#d9d3cb'), papp('#cfc7bd'));
      k.blatt(kasten(b * 0.78, l * 0.8), { farbe: '#cf8683', muster: 'flausch', linie: 0.7 }, [], 0.006);
    });
    // Sie hängt an zwei Bügeln aus einer Haarklammer.
    for (const zz of [FEILE.z0 + 0.7, FEILE.z1 - 0.7]) k.schlauch([[FEILE.x0 - 0.02, FEILE.y - 0.14, zz], [FEILE.x0 - 0.1, FEILE.y - 0.3, zz], [x, FEILE.y - 0.42, zz], [FEILE.x1 + 0.1, FEILE.y - 0.3, zz], [FEILE.x1 + 0.02, FEILE.y - 0.14, zz]], 0.035, 5, papp('#4d4668', 0.9));
  });
  // Die Stege über den Kanal: Eisstiele auf zwei Bleistiften.
  for (const sx of [-3.1, 4.6]) k.stueck(() => {
    for (const s of [-0.42, 0.42]) k.schlauch([[sx + s, 0.14, KANAL.z0 - 0.1], [sx + s, 0.14, KANAL.z1 + 0.1]], 0.05, 6, papp('#eab04a', 0.8));
    for (let i = 0; i < 6; i++) k.bei(lage(sx, P - 0.035, KANAL.z0 + 0.02 + i * 0.235, (i % 2 ? 1 : -1) * 0.02), () => k.quader(1.24, 0.055, 0.21, { ...EISSTIEL, farbe: i % 2 ? '#e6c594' : '#d9b27c', linie: 0.9 }));
  });
  // Am Aufzug: zwei Häkelnadeln und oben ein Rad, das Seil läuft zum Wasserrad.
  k.stueck(() => {
    for (const s of [-1, 1]) k.bei(lage(AUFZUG.x + s * AUFZUG.saeule, P, AUFZUG.z), () => k.drehkoerper([[0.075, 0], [0.06, 2], [0.06, G + 1.2], [0.09, G + 1.28], [0, G + 1.32]], 7, STAHL));
    k.schlauch([[-AUFZUG.saeule, G + 1.5, AUFZUG.z], [AUFZUG.saeule, G + 1.5, AUFZUG.z]], 0.05, 6, STAHL);
  });
}

// ---------------------------------------------------------------- Kleines

/** Was zwischen den Häusern gestapelt ist: Kisten aus Streichholzschachteln, Garnrollen, Zuckerwürfel. */
function stapel(k: Bastler, z: Zufall): void {
  for (const s of STAPEL) {
    const b = s.x1 - s.x0, t = s.z1 - s.z0, x = (s.x0 + s.x1) / 2, zz = (s.z0 + s.z1) / 2;
    for (let y = s.y0, i = 0; y < s.y - 0.02; i++) {
      const h = Math.min(s.y - y, 0.42 + z() * 0.36), rest = s.y - y - h < 0.24 ? s.y - y : h, a: Anstrich = [papp('#d9a566'), { farbe: '#b9d6de', muster: 'karo' as const, linie: 1 }, { ...HOLZ }, papp('#f5efe2'), papp('#c97a68')][Math.floor(z() * 5)]!;
      k.bei(lage(x, y, zz), () => { k.quader(b, rest, t, { ...a, linie: 1.1 }, 0.01, z); if (i % 2) k.bei(lage(0, rest * 0.5, t / 2 + 0.02), () => k.blatt(kasten(b * 0.5, rest * 0.4), papp('#fdf3e0', 0.7))); });
      y += rest;
    }
  }
}
/** Gerüst aus Wattestäbchen: zwei Holme mit Köpfen aus Watte, dazwischen Sprossen. Daran klettert man. */
function geruest(k: Bastler): void {
  for (const g of GERUESTE) k.stueck(() => {
    const quer = g.t > g.b, weit = (quer ? g.t : g.b) / 2 - 0.06, h = g.y - g.y0, watte: Anstrich = { farbe: '#fffdf6', muster: 'flausch', linie: 0.9 };
    k.bei(lage(g.x, g.y0, g.z, quer ? R : 0), () => {
      for (const s of [-1, 1]) for (const tief of [-0.07, 0.07]) {
        k.linie([s * weit, 0.1, tief], [s * weit, h, tief], 5, tief < 0 ? '#cfe0ea' : '#eef4f7');
        k.bei(lage(s * weit, h - 0.02, tief), () => k.drehkoerper([[0.03, -0.16], [0.06, -0.1], [0.062, 0], [0, 0.05]], 6, watte, -1));
        k.bei(lage(s * weit, 0, tief), () => k.drehkoerper([[0.05, 0], [0.062, 0.1], [0.03, 0.2]], 6, watte, -1));
      }
      for (let y = 0.34; y < h - 0.1; y += 0.32) k.bei(lage(0, y, 0), () => k.quader(weit * 2 + 0.1, 0.045, 0.13, { farbe: '#9cc4dc', linie: 0.9 }));
    });
  });
}
/** Seile, Kabel und Wimpel über den Gassen. An den Kabeln hängen die Laternen, und alle führen zum Stein. */
function seile(k: Bastler): void {
  for (const [i, [x, y, z]] of LATERNEN.entries()) laterne(k, x, y, z, WARM, ['#c2604f', '#5f8fae', '#7a3358', '#527f55'][i % 4]);
  const zug = (l: readonly (readonly [number, number, number])[], durch = 0.24): void => { for (let i = 0; i + 1 < l.length; i++) kabel(k, l[i]!, l[i + 1]!, durch, '#3a3350', 2.2, 5); };
  const an = (nr: number): readonly [number, number, number] => { const [x, y, z] = LATERNEN[nr]!; return [x, y + 0.25, z]; };
  // Vom Stein zum Rathaus, die Ladenstraße hinab; zum Tor und zur Galerie; und über den Markt zur Terrasse.
  zug([[17.2, 5.3, 0.4], an(7), [14, 5, -6.2], an(5), an(4), an(3), an(2), an(1), an(0), [S.x0, 3.9, -6]]);
  zug([[17.2, 5.3, 0.4], an(6), [6, 6.6, 1.2], an(20), an(19), an(18), [S.x0, 7.6, 1.2]], 0.3);
  zug([[17.2, 5.3, 0.4], an(9), an(12), an(17), an(16), an(15), an(14), an(13), an(21), an(22), [S.x0, 3.6, 4.4]]);
  zug([an(9), an(8), an(10), an(24), an(23)]); zug([an(7), an(11), [S.x1, 4.2, -8.4]]);
  // Hoch oben zum Email: Haken, an denen die Seile hängen.
  for (const [x, z] of [[6, 1.2], [14, -6.2]] as const) k.linie([x, 6.6, z], [x, 10.6, z], 1.4, '#3a3350');
  wimpel(k, [8, 5.2, -7.2], [7.4, 5, 5.8], 0.9); wimpel(k, [15.6, 4.6, -6.2], [16.8, 4.3, 4.2], 0.8); wimpel(k, [-6.2, 4.3, -7.1], [-6.4, 4.4, -1.4], 0.4); wimpel(k, [2.4, 4.4, -7.1], [2.2, 5.4, -0.1], 0.5);
  wimpel(k, [6.4, 6.2, 6.9], [16.8, 4.9, 6.2], 0.9, ['#f0e3c4', '#e2694f']);
  lichterkette(k, [-1.9, 7.2, 0.1], [-8.4, 7.6, -0.9], 0.5); lichterkette(k, [2.5, 6.6, 2.4], [8, 4.6, 6.9], 0.7); lichterkette(k, [11.4, 4.6, -3.4], [17, 4.4, -4], 0.6); lichterkette(k, [-4.1, 4.2, 6.9], [-8.3, 4.4, 4.2], 0.4);
  lichterkette(k, [ABFLUSS.x - 2, 9.9, ABFLUSS.z], [6.2, 6.7, 1.3], 0.7, [WARM]); lichterkette(k, [ABFLUSS.x + 2, 9.9, ABFLUSS.z], [18.2, 5, -5.2], 0.6, [WARM]); lichterkette(k, [ABFLUSS.x, 9.9, ABFLUSS.z + 2], [13.4, 5, 7.6], 0.5, [WARM]);
}

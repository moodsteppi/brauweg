/**
 * Das Aquarium an der Südwand: Kies, Pflanzen, Korallen und mitten darin eine kleine Untertasse, die hier untergegangen ist, neben dem Rest eines Tempels. Wasser, Licht und Blasen malt luft.ts,
 * die Fische und was im Wasser schwankt bewegt leben.ts. Man schaut von Norden hinein.
 */
import { AQUARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Haus, type Zufall } from '../formen';
import { fladen, gelaende, GLIMMT, LEUCHTET, nachNorden, papp, R, rahmen, schichten, stein, type P3 } from './bauteile';
import { GLASTIEF, LUFT, WANNE } from './mass';

const A = AQUARIUM;
/** So hoch liegt der Kies: vorn flach, hinten und links ein Hang. */
export const kieshoehe = (x: number, z: number): number => 0.62 + 0.32 * Math.max(0, (z - 61.6) / 2.2) + 0.13 * Math.sin(x * 1.1 + 0.6) + 0.06 * Math.sin(x * 2.9 + z * 2);

export function baueAquarium(h: Haus, w: Zufall, fein: boolean): void {
  const { k, fest } = h.terrarien, vorn = A.z0 + LUFT + GLASTIEF + 0.03, hinten = A.z1 - LUFT - 0.03, lang = A.x1 - A.x0 - 2 * LUFT - 0.2;
  k.an(fest, () => k.stueck(() => {
    rahmen(k, A, papp('#5c6f95', 1.4), papp('#37405f', 1.5), 3);
    // Hinten: Blau in Schichten, oben hell, mit dem Umriss von Felsen in der Ferne.
    k.bei(nachNorden(A.x1 - LUFT - 0.03, WANNE, hinten), () => {
      const b = A.x1 - A.x0 - 2 * LUFT - 0.06, hoch = A.hoehe - WANNE - 0.1, n = fein ? 18 : 10;
      k.blatt([[0, 0], [b, 0], [b, hoch], [0, hoch]], { farbe: '#62d0dc', muster: 'papier', gross: 2, licht: GLIMMT });
      for (const [anteil, farbe, a, f] of [[0.78, '#3fa6c2', 0.16, 1.1], [0.56, '#2f86ad', 0.22, 0.8], [0.34, '#2a6796', 0.3, 1.4]] as const) { const i = (0.78 - anteil) * 0.1; k.blatt([[0, 0], [b, 0], ...Array.from({ length: n + 1 }, (_, j): P2 => { const u = (1 - j / n) * b; return [u, hoch * anteil + a * Math.sin(u * f + anteil * 9) + a * 0.5 * Math.sin(u * f * 2.3)]; })], { farbe, muster: 'papier', gross: 2, licht: GLIMMT }, [], 0.01 + i); }
    });
    // Dahinter eine dunkle Platte: Das Alien schaut von Süden über die gekappte Wand und sähe sonst die grelle Rückseite vom Bild.
    k.bei(lage((A.x0 + A.x1) / 2, WANNE, hinten + 0.015), () => k.blatt([[-(A.x1 - A.x0) / 2 + LUFT, 0], [(A.x1 - A.x0) / 2 - LUFT, 0], [(A.x1 - A.x0) / 2 - LUFT, A.hoehe - WANNE - 0.1], [-(A.x1 - A.x0) / 2 + LUFT, A.hoehe - WANNE - 0.1]], papp('#3f4a6e', 0)));
    gelaende(k, { x0: A.x0 + LUFT + 0.1, x1: A.x1 - LUFT - 0.1, z0: vorn + 0.02, z1: hinten - 0.06 }, WANNE - 0.05, kieshoehe, fein ? 22 : 12, fein ? 5 : 3, { farbe: '#e6cfa4', muster: 'papier', linie: 1.3 }, -1);
    k.bei(nachNorden(A.x1 - LUFT - 0.1, 0, vorn), () => schichten(k, lang, WANNE, (u) => kieshoehe(A.x1 - LUFT - 0.1 - u, vorn) - 0.015, ['#8a6f8e', '#c39a86', '#e0c08f'], fein ? 22 : 12));
    wrack(k, fein);
    tempel(k, fein);
    for (const [x, z, r, f] of [[52.3, 62.3, 0.3, '#7a7fa6'], [52.75, 61.75, 0.17, '#9a8fb4'], [57.6, 62.95, 0.34, '#6f7aa0'], [60.9, 62.9, 0.38, '#8388ad'], [60.5, 62.2, 0.2, '#a79bbd'], [56.4, 61.35, 0.13, '#9a8fb4'], [54.6, 61.3, 0.11, '#7a7fa6']] as const) stein(k, x, kieshoehe(x, z), z, r, f, fein);
    for (let i = 0; i < (fein ? 16 : 5); i++) { const x = A.x0 + 0.4 + w() * 9.3, z = 61.0 + w() * 2.2, r = 0.035 + w() * 0.035; k.bei(lage(x, kieshoehe(x, z) + r * 0.3, z), () => k.kugel(r, 5, { farbe: ['#f08f9f', '#8ad6c9', '#fff0c8', '#b79ae0'][i % 4]!, linie: 0 }, r * 0.7)); }
    koralle(k, 53.35, 63.0, 1.35, '#f0705f', 0.2, fein); koralle(k, 58.7, 63.15, 1.7, '#f59ac0', 1.3, fein); koralle(k, 60.95, 61.55, 0.8, '#ffb05c', 2.4, fein);
    hirn(k, 59.5, 61.5, 0.3, fein); hirn(k, 52.0, 61.35, 0.2, fein);
    roehren(k, 58.15, 61.9, fein);
    filter(k, fein);
  }));
}

/** Die Untertasse steckt schräg im Kies. Aus dem Loch in der Seite kommen Blasen (mass.ts). */
function wrack(k: Bastler, fein: boolean): void {
  const n = fein ? 15 : 11, blech = papp('#a9b6c9', 1.4), x = 56.0, z = 62.25;
  k.bei(lage(x, kieshoehe(x, z) + 0.34, z, 0.35, -0.16, 0.3), () => {
    k.drehkoerper([[0, -0.22], [0.5, -0.2], [1.18, 0.06], [1.24, 0.13], [1.14, 0.2], [0.58, 0.4], [0.5, 0.42], [0, 0.42]], n, blech, 0.8);
    k.drehkoerper([[1.25, 0.09], [1.285, 0.13], [1.25, 0.17]], n, papp('#d98a4f', 0), -1);
    // Die Kuppel, zur Hälfte zerbrochen, mit Algen auf dem Rand.
    k.drehkoerper([[0.5, 0.4], [0.47, 0.58], [0.34, 0.74], [0.16, 0.82], [0, 0.84]], fein ? 12 : 8, papp('#7fd8c8', 1.3, GLIMMT));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * Math.PI + 0.2; k.bei(lage(Math.cos(a) * 0.9, 0.287, -Math.sin(a) * 0.9, a, 0, -0.34), () => k.kugel(0.065, 6, papp(i % 3 ? '#4f5d78' : '#9bffdf', 1, i % 3 ? undefined : LEUCHTET), 0.04)); }
    k.bei(lage(-0.1, 0.06, -1.06, Math.PI, 0.34), () => { k.blatt([[-0.3, -0.05], [-0.12, -0.17], [0.16, -0.14], [0.33, 0.02], [0.14, 0.1], [0.02, 0.16], [-0.2, 0.1]], { farbe: '#2b3350', linie: 1.6 }, [], 0.03); });
    for (const [a, r, g] of [[0.8, 0.85, 0.34], [2.9, 0.7, 0.4], [4.7, 0.95, 0.26]] as const) k.bei(lage(Math.cos(a) * r, 0.3, -Math.sin(a) * r, a, 0, -0.34), () => k.bei(amBoden(0, 0.012, 0), () => k.blatt(fladen(g, g * 0.7, 8, 0.2, a), { farbe: '#6fa06a', muster: 'flausch', linie: 0.9 })));
  });
  // Ein Landebein ist abgerissen und liegt davor.
  k.schlauch([[57.05, kieshoehe(57.05, 61.35) + 0.07, 61.35], [57.5, kieshoehe(57.5, 61.2) + 0.1, 61.2]], 0.045, 6, papp('#7f8ca3', 1.1)); stein(k, 57.58, kieshoehe(57.58, 61.18), 61.18, 0.1, '#7f8ca3', fein, 0.4);
}

/** Zwei Säulen und ein Balken, die dritte ist umgefallen: So alt ist das Aquarium angeblich. */
function tempel(k: Bastler, fein: boolean): void {
  const stoff = papp('#d9d2c2', 1.2), n = fein ? 9 : 6;
  const saeule = (hoch: number): void => { k.quader(0.42, 0.12, 0.42, stoff); k.bei(lage(0, 0.12, 0), () => k.drehkoerper([[0.15, 0], [0.13, hoch * 0.5], [0.12, hoch]], n, stoff, 0.95)); k.bei(lage(0, 0.12 + hoch, 0), () => k.quader(0.38, 0.1, 0.38, stoff)); };
  for (const [x, hoch] of [[59.35, 1.75], [60.35, 1.75]] as const) k.bei(lage(x, kieshoehe(x, 62.75) - 0.06, 62.75, 0.05), () => saeule(hoch - (x > 60 ? 0.02 : 0)));
  k.bei(lage(59.88, kieshoehe(59.35, 62.75) + 1.915, 62.75, 0.05, 0, -0.03), () => { k.quader(1.55, 0.22, 0.44, stoff); k.bei(lage(0, 0.11, -0.226, Math.PI), () => { for (const u of [-0.5, 0, 0.5]) k.bogen(u, 0, 0.07, '#8f8a80', 2); }); });
  k.bei(lage(59.1, kieshoehe(59.1, 61.95) + 0.1, 61.95, 0.5, 0, R - 0.06), () => k.drehkoerper([[0, 0], [0.14, 0], [0.12, 0.85], [0, 0.85]], n, stoff, 0.95));
}

/** Verzweigt sich dreimal, jeder Ast dünner als der, aus dem er kommt. */
function koralle(k: Bastler, x: number, z: number, hoch: number, farbe: string, dreh: number, fein: boolean): void {
  const a = papp(farbe, 1.2, GLIMMT);
  k.bei(lage(x, kieshoehe(x, z) - 0.05, z, dreh), () => {
    for (const [u, v, h, g] of ([[0, 0, 1, 1], [0.34, 0.08, 0.76, 0.8], [-0.32, 0.05, 0.8, 0.85], [0.14, -0.22, 0.6, 0.7], [-0.16, 0.2, 0.55, 0.7]] as const).slice(0, fein ? 4 : 3)) {
      const p: P3[] = [[0, 0, 0], [u * hoch * 0.35, h * hoch * 0.36, v * hoch * 0.4], [u * hoch * 0.75, h * hoch * 0.7, v * hoch * 0.8], [u * hoch * 0.9, h * hoch, v * hoch]];
      k.schlauch(p, (t) => 0.075 * g * hoch * (1 - 0.45 * t) + 0.01, fein ? 6 : 5, a);
      k.schlauch([p[1]!, [p[1]![0] + (u >= 0 ? 0.15 : -0.15) * hoch, p[1]![1] + 0.16 * hoch, p[1]![2] + 0.06], [p[1]![0] + (u >= 0 ? 0.19 : -0.19) * hoch, p[1]![1] + 0.34 * hoch, p[1]![2] + 0.08]], (t) => 0.05 * g * hoch * (1 - 0.4 * t) + 0.008, 5, a);
      if (fein) k.bei(lage(...p[3]!), () => k.kugel(0.055 * hoch, 5, papp('#fff0e0', 0, GLIMMT)));
    }
  });
}
/** Eine runde Koralle mit Furchen wie ein Hirn. */
function hirn(k: Bastler, x: number, z: number, r: number, fein: boolean): void {
  k.bei(lage(x, kieshoehe(x, z) + r * 0.35, z), () => {
    k.kugel(r, fein ? 10 : 7, papp('#b38be0', 1.3, GLIMMT), r * 0.8);
    if (fein) for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { const p = (t: number): P3 => { const a = t * 0.9 + 3.4, b = 0.25 + j * 0.3 + 0.1 * Math.sin(t * 5 + j), g = r * 1.015; return [Math.cos(a) * Math.cos(b) * g, Math.sin(b) * g * 0.8, Math.sin(a) * Math.cos(b) * g]; }; k.linie(p((i / 7) * 3), p(((i + 1) / 7) * 3), 1.3, '#7b55ae'); }
  });
}
function roehren(k: Bastler, x: number, z: number, fein: boolean): void {
  for (const [u, v, h, r, f] of [[0, 0, 0.62, 0.1, '#4fb8c9'], [0.19, 0.05, 0.42, 0.08, '#6fd0d8'], [-0.16, 0.09, 0.48, 0.085, '#3f9fb8'], [0.06, -0.16, 0.3, 0.07, '#6fd0d8']] as const) k.bei(lage(x + u, kieshoehe(x + u, z + v) - 0.04, z + v, 0, v, -u * 0.8), () => {
    k.drehkoerper([[r * 0.7, 0], [r, h * 0.7], [r * 1.15, h], [r * 0.8, h], [r * 0.55, h * 0.72], [0, h * 0.7]], fein ? 8 : 6, papp(f, 1.1));
  });
}
/** In der Ecke rechts hinten: ein Kasten mit Schlitzen und einem Rohr bis unter den Spiegel. */
function filter(k: Bastler, fein: boolean): void {
  k.bei(lage(A.x1 - 0.5, 2.9, A.z1 - 0.42), () => {
    k.quader(0.5, 1.5, 0.46, papp('#3f4a66', 1.3));
    for (let i = 0; i < 4; i++) k.bei(lage(0, 0.25 + i * 0.22, -0.234, Math.PI), () => k.blatt([[-0.16, 0], [0.16, 0], [0.16, 0.08], [-0.16, 0.08]], { farbe: '#222a40' }));
    k.bei(lage(0.12, 1.28, -0.24, Math.PI), () => k.blatt(kreis(0.05, 8), { farbe: '#8dffb0', linie: 0.9, licht: LEUCHTET }));
    k.schlauch([[-0.2, 1.1, -0.1], [-0.42, 1.12, -0.12], [-0.5, 1.0, -0.2]], 0.06, 6, papp('#76e0c8', 1.1, GLIMMT));
    k.schlauch([[0, 0.02, 0], [0, -0.9, 0], [-0.05, -1.5, 0]], 0.07, fein ? 7 : 5, papp('#6a7590', 1.1));
  });
}

/** Was im Wasser schwankt: je Gelenk ein Büschel langer Blätter, gebaut um seine Wurzel. */
export const TANG = [
  { x: 52.0, z: 62.95, hoch: 3.3, breit: 0.2, farben: ['#3f9a6a', '#58b578', '#2f7d5c'], n: 7 }, { x: 54.35, z: 63.1, hoch: 2.6, breit: 0.17, farben: ['#8fc45a', '#6fae4f'], n: 6 },
  { x: 57.25, z: 63.2, hoch: 3.7, breit: 0.2, farben: ['#c2587a', '#a8436b', '#d9778f'], n: 6 }, { x: 61.0, z: 62.25, hoch: 2.2, breit: 0.16, farben: ['#58b578', '#3f9a6a'], n: 5 }, { x: 53.75, z: 61.5, hoch: 0.95, breit: 0.11, farben: ['#a6d96a', '#7fc05c'], n: 7 },
] as const;
export function tang(k: Bastler, { hoch, breit, farben, n }: (typeof TANG)[number], w: Zufall, fein: boolean): void {
  const teile = fein ? 5 : 3, viele = fein ? n : Math.ceil(n * 0.6);
  for (let i = 0; i < viele; i++) {
    const a = (i / viele) * 2 * Math.PI, h = hoch * (0.62 + 0.38 * w()), r = hoch > 1.5 ? 0.16 : 0.1, f: Anstrich = { farbe: farben[i % farben.length]!, muster: 'papier', linie: 0.9 }, breitbei = (t: number): number => breit * 0.5 * Math.sin(Math.PI * (0.16 + 0.84 * t) ** 0.8) * (1 + 0.2 * Math.sin(t * 19));
    const links: P2[] = [], rechts: P2[] = [];
    for (let j = 0; j <= teile; j++) { const t = j / teile, mitte = 0.09 * Math.sin(t * 5 + i) * hoch * 0.3; rechts.push([mitte + breitbei(t) + 0.012, t * h]); links.unshift([mitte - breitbei(t) - 0.012, t * h]); }
    k.bei(lage(Math.sin(a) * r, -0.05, Math.cos(a) * r, a + w(), 0.05 + 0.08 * w()), () => k.blatt([...rechts, ...links], f));
  }
}

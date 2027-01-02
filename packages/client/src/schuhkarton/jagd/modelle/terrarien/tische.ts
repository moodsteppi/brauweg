/**
 * Die Tische, auf denen die Terrarien stehen (MOMOTISCH und BECKENTISCH im Kern), das Brett vor dem Schlupfloch und der Sand- und der Futtersack, über die man bequem hinaufkommt.
 *
 * Oben ist alles flach: Dort läuft man. Was vorsteht, hängt unter der Kante und immer noch hoch über jedem Kopf. Das Alien sieht statt der Platten tischglas.ts.
 */
import type { MoebelArt, Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HOCHPLATTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GLASHAUS, WARTEPLATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import { BECKENTISCH, MOMOTISCH, WELTBECKEN } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, rundeck, type Haus } from '../formen';
import { fladen, GLIMMT, LEUCHTET, papp, R, type P3 } from './bauteile';

type Kasten = { x0: number; x1: number; z0: number; z1: number };
/** So tief hängt die Zarge unter der Platte, und so weit innen. Die Kreatur mit Reiter passt noch darunter hindurch. */
const ZARGE = { tief: 0.2, innen: 0.55, dick: 0.16 } as const;
const PLATTE: Anstrich = { farbe: '#9a6548', muster: 'tischholz', linie: 1.5, gross: 2.2 }, KANTE: Anstrich = { farbe: '#6f4634', muster: 'tischholz', linie: 1.3 }, HELL: Anstrich = { farbe: '#c2905f', muster: 'tischholz', linie: 1.4, gross: 1.4 };

/** Platte und Zarge. Die Platte füllt genau ihre Fläche im Kern. */
function tisch(k: Bastler, { x0, x1, z0, z1 }: Kasten, oben: number, dick: number, holz: Anstrich): void {
  const b = x1 - x0, t = z1 - z0, { tief, innen, dick: d } = ZARGE;
  k.bei(lage((x0 + x1) / 2, oben - dick, (z0 + z1) / 2), () => {
    k.quader(b, dick, t, holz);
    // Sie steckt ein wenig in der Platte, sonst lägen ihre Oberseite und deren Unterseite in einer Ebene.
    for (const s of [-1, 1]) { k.bei(lage(0, -tief, s * (t / 2 - innen)), () => k.quader(b - 2 * innen, tief + 0.05, d, KANTE)); k.bei(lage(s * (b / 2 - innen), -tief, 0), () => k.quader(d, tief + 0.04, t - 2 * innen, KANTE)); }
  });
}
/** Die Fugen zwischen den Dielen einer Platte, von links nach rechts. */
function fugen(k: Bastler, { x0, x1, z0, z1 }: Kasten, y: number, breit: number): void {
  for (let z = z0 + breit; z < z1 - breit / 2; z += breit) k.linie([x0 + 0.06, y + 0.006, z], [x1 - 0.06, y + 0.006, z], 1.4, '#5d3b2c');
}

/** Eine runde Matte mit einer Pfote darauf: Hier sitzt sie, wenn man sie eben herausgelassen hat. */
function matte(k: Bastler, fein: boolean): void {
  k.bei(amBoden(WARTEPLATZ.x, WARTEPLATZ.y + 0.016, WARTEPLATZ.z), () => {
    k.blatt(kreis(1.15, fein ? 22 : 14), { farbe: '#7b5aa6', muster: 'stoff', gross: 2, linie: 1.4 });
    k.blatt(kreis(0.9, fein ? 20 : 12), { farbe: '#8f6fc0', muster: 'stoff', gross: 2, linie: 0.9 }, [], 0.012);
    const pfote = { farbe: '#f3e6c8', linie: 0 } as const;
    k.blatt(fladen(0.62, 0.5, 9, 0.06).map(([x, y]): P2 => [x, y - 0.14]), pfote, [], 0.024);
    for (const [x, y, r] of [[-0.36, 0.14, 0.11], [-0.13, 0.33, 0.12], [0.13, 0.33, 0.12], [0.36, 0.14, 0.11]] as const) k.blatt(kreis(r, 8).map(([a, b]): P2 => [a + x, b + y]), pfote, [], 0.024);
    if (fein) for (let i = 0; i < 20; i++) { const a = (i / 20) * 2 * Math.PI; k.zug([[Math.cos(a) * 1.13, Math.sin(a) * 1.13], [Math.cos(a) * 1.27, Math.sin(a) * 1.27]], '#7b5aa6', 2.4, 0.002); }
  });
}
function momotisch(h: Haus, fein: boolean): void {
  const { k, oben, fest } = h.terrarien, M = MOMOTISCH, y = M.hoehe;
  k.an(oben, () => {
    k.stueck(() => { tisch(k, M, y, M.platte, PLATTE); fugen(k, { ...M, x0: GLASHAUS.x1 }, y, 1.12); });
    k.stueck(() => matte(k, fein));
    // Krümel, ein umgekippter Napf und der Löffel: Hier wird sie gefüttert.
    k.stueck(() => {
      for (const [x, z, r] of [[51.3, 54.9, 0.07], [51.6, 55.2, 0.05], [51.9, 54.75, 0.06], [52.3, 55.3, 0.05], [51.2, 55.5, 0.05]] as const) k.bei(amBoden(x, y + 0.016, z), () => k.blatt(kreis(r, 6), { farbe: '#d98a3f', linie: 0.9 }));
      k.bei(amBoden(52.9, y + 0.016, 48.6, 0.5), () => { k.blatt(rundeck(1.1, 0.8, 0.1, 3), { farbe: '#fff3d6', muster: 'papier', linie: 1.3 }); for (let i = 0; i < 4; i++) k.zug([[-0.4, 0.24 - i * 0.16], [0.1 + 0.25 * Math.sin(i * 2), 0.24 - i * 0.16]], '#8a7d96', 2.4, 0.004); });
      // Ein Pfeil aus Klebeband zum Loch im Glas: So herum geht es hinein.
      k.bei(amBoden(51.5, y + 0.016, 56.05, R), () => k.zug([[-0.16, -0.35], [0.14, 0], [-0.16, 0.35]].map(([a, b]): P2 => [b!, a!]), '#ffd76a', 7, 0.002));
    });
    // Unter der Kante ein Lichtband: Wer darunter läuft, findet hindurch.
    k.stueck(() => { for (const [a, b] of [[[M.x0 + 0.9, M.z1 - 0.45], [M.x1 - 0.9, M.z1 - 0.45]], [[M.x1 - 0.45, M.z0 + 1.2], [M.x1 - 0.45, M.z1 - 1.2]]] as const) k.schlauch([[a[0], y - M.platte - 0.03, a[1]], [b[0], y - M.platte - 0.03, b[1]]] as P3[], 0.045, fein ? 6 : 4, papp('#b79bff', 0, LEUCHTET)); });
  });
  k.an(fest, () => {
    k.bei(amBoden((M.x0 + M.x1) / 2, 0.03, (M.z0 + M.z1) / 2), () => k.fleck(FLECK.kasten, (M.x1 - M.x0) / 2 + 0.4, (M.z1 - M.z0) / 2 + 0.4, '#1f1830', 0.42, 0.42));
  });
}
function beckentisch(h: Haus, fein: boolean): void {
  const { k, oben, fest } = h.terrarien, B = BECKENTISCH, y = B.hoehe;
  k.an(oben, () => {
    k.stueck(() => {
      tisch(k, B, y, B.platte, { ...PLATTE, farbe: '#7d5a78' });
      // Vor jeder Welt ihr Licht auf dem Holz, über den Köpfen der Tischbeine, die ein wenig herausschauen, und ein Messingschild an der Kante.
      for (const w of WELTBECKEN) {
        const z = (w.z0 + w.z1) / 2, farbe = { duenen: '#ffb45e', kristalle: '#b98cff', pilzwald: '#7fe0b0' }[w.welt];
        k.bei(amBoden((B.x0 + w.x0) / 2, y + 0.034, z), () => k.fleck(FLECK.schein, 0.62, (w.z1 - w.z0) / 2, farbe, 0.5, 0.7));
        k.bei(lage(B.x0 - 0.008, y - B.platte / 2, z, -R), () => { k.blatt(rundeck(0.95, 0.2, 0.05, 2), { farbe: '#e6b84f', muster: 'stift', linie: 1.1, licht: GLIMMT }); k.blatt(kreis(0.06, 7), { farbe, linie: 0.9, licht: LEUCHTET }, [], 0.006); });
      }
    });
  });
  k.an(fest, () => k.bei(amBoden((B.x0 + B.x1) / 2, 0.03, (B.z0 + B.z1) / 2), () => k.fleck(FLECK.kasten, (B.x1 - B.x0) / 2 + 0.3, (B.z1 - B.z0) / 2 + 0.3, '#1f1830', 0.4, 0.4)));
}
/** Vor dem Loch im Glas ragt ein helles Brett über die Kante, auf zwei Latten, die unter den Tisch geschraubt sind. */
function schlupfbrett(h: Haus): void {
  const { k, oben } = h.terrarien, p = HOCHPLATTEN.find((q) => q.art === 'schlupfbrett')!;
  k.an(oben, () => k.stueck(() => k.bei(lage(p.x, p.y - p.dicke, p.z), () => {
    k.quader(p.b, p.dicke, p.t, HELL);
    for (const s of [-1, 1]) k.bei(lage(s * (p.b / 2 - 0.35), -0.12, -0.5), () => k.quader(0.2, 0.16, p.t + 0.7, KANTE));
    k.bei(amBoden(0, p.dicke + 0.012, 0), () => { for (const x of [-0.5, 0.1]) k.zug([[x, -0.25], [x + 0.2, 0.1], [x + 0.4, -0.25]], '#fff3d6', 7, 0); });
  })));
}

export function baueTische(h: Haus, fein: boolean): void { momotisch(h, fein); beckentisch(h, fein); schlupfbrett(h); }

/** Ein praller Sack, oben eben, denn darauf springt man. `zeichen` malt auf die Vorderseite. */
function sack(k: Bastler, { b, t, y: hoch }: Moebel, farbe: string, band: string, zeichen: () => void): void {
  const um = rundeck(1, 1, 0.24, 4), stoff: Anstrich = { farbe, muster: 'stoff', gross: 3, linie: 1.5 }, ring = (y: number, g: number): P3[] => [...um].reverse().map(([u, v]): P3 => [u * b * g, y, v * t * g]);
  k.haut([um.map((): P3 => [0, 0, 0]), ring(0, 0.94), ring(hoch * 0.3, 1.02), ring(hoch * 0.72, 1.0), ring(hoch, 0.9), um.map((): P3 => [0, hoch, 0])], stoff, 0.2);
  // Der umgeschlagene Rand und die Naht.
  k.bei(amBoden(0, hoch + 0.012, 0), () => { k.blatt(rundeck(b * 0.66, t * 0.66, 0.16, 3), { farbe: band, muster: 'stoff', linie: 1.2 }); });
  k.bei(lage(0, hoch * 0.5, t * 0.512), zeichen);
}
export const TISCHBAU: Partial<Record<MoebelArt, (k: Bastler, m: Moebel, ecken: number) => void>> = {
  sandsack(k, m) {
    sack(k, m, '#d9b37a', '#f0dcae', () => { k.blatt(kasten(m.b * 0.62, m.y * 0.5), { farbe: '#fff3d6', muster: 'papier', linie: 1.2 }); k.zug([[-0.3, -0.06], [-0.12, 0.08], [0.06, -0.04], [0.28, 0.1]], '#b9733f', 4, 0.006); });
  },
  futtersack(k, m) {
    sack(k, m, '#5f8a6a', '#a9cf8f', () => {
      k.blatt(kreis(0.42, 14), { farbe: '#fff3d6', muster: 'papier', linie: 1.3 });
      // Ein fröhlicher Käfer: Den gibt es hier zum Abendbrot.
      k.blatt(fladen(0.42, 0.32, 9, 0.05), { farbe: '#c8503f', linie: 1.1 }, [], 0.006); k.zug([[0, 0.14], [0, -0.14]], '#4b2230', 2.4, 0.012);
      for (const s of [-1, 1]) { k.blatt(kreis(0.05, 7).map(([a, b]): P2 => [a + s * 0.1, b + 0.03]), { farbe: '#4b2230', linie: 0 }, [], 0.012); k.zug([[s * 0.06, 0.15], [s * 0.16, 0.27]], '#4b2230', 2.2, 0.008); }
    });
  },
};

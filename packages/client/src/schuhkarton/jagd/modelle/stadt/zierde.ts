/**
 * Woran man in Tropfstadt merkt, wo man ist. Unter dem Bauch hängt Wäsche quer über die Gassen, Planen fangen das Tropfen auf, und wo keine hinpasst, steht ein Becher. Am Rand ist Platz
 * für Zierde: ein Läufer vor dem Tor, Töpfe mit Moos, und an der Ostwand die Geschichte der Stadt als Mosaik. Nichts davon steht im Weg, man läuft daran vorbei oder darunter durch.
 */
import { BAUCH, PFLASTER as P, STADTRAND as S, TORHOEHE as G } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { BUNT, glatt, glueht, haengt, MESSING, papp, R, STEINLICHT, WARM } from './bau';
import { stern } from './fundstueck';
import { tropfen } from './grund';
import { LECKS, TROPFT } from './wasser';

type Plakat = 'keineHand' | 'stein' | 'boot' | 'markt' | 'tropfen';
const versetzt = (l: readonly P2[], x: number, y: number): P2[] => l.map(([a, b]): P2 => [a + x, b + y]);
/** Eine Riesenhand von oben, durchgestrichen: Hier passt sie nicht hinein. */
function hand(k: Bastler, g: number, farbe: string): void {
  const f: P2[] = [[-0.2, 0.5], [0.2, 0.5], [0.22, 0.05], [0.36, -0.12], [0.3, -0.22], [0.18, -0.12], [0.17, -0.42], [0.07, -0.42], [0.05, -0.16], [-0.01, -0.16], [-0.03, -0.46], [-0.13, -0.44], [-0.13, -0.14], [-0.22, -0.32], [-0.3, -0.26], [-0.22, 0.05]];
  k.blatt(f.map(([x, y]): P2 => [x * g, y * g]), glatt(farbe, 1), [], 0.012);
}
function plakat(k: Bastler, art: Plakat, z: Zufall): void {
  const schief = (z() - 0.5) * 0.12;
  k.bei(lage(0, 0, 0, 0, 0, schief), () => {
    k.blatt([[-0.36, -0.47], [0.35, -0.5], [0.37, 0.46], [-0.35, 0.49]], glatt(art === 'stein' ? '#3f3a5c' : art === 'boot' ? '#bfe3ee' : '#fbf0d8', 1.1));
    switch (art) {
      case 'keineHand': k.bei(lage(0, 0.02, 0), () => hand(k, 0.62, '#9ccb86')); k.bogen(0, 0.02, 0.3, '#d9483f', 5, 0, 2 * Math.PI, 16); k.linie([-0.21, 0.23, 0.016], [0.21, -0.19, 0.016], 5, '#d9483f'); break;
      case 'stein': k.blatt([[0, 0.32], [0.17, 0.04], [0, -0.26], [-0.17, 0.04]], glueht(STEINLICHT, 0.5, 1), [], 0.012); for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI; k.linie([Math.cos(w) * 0.22, 0.03 + Math.sin(w) * 0.32, 0.014], [Math.cos(w) * 0.3, 0.03 + Math.sin(w) * 0.42, 0.014], 2, '#ffe9a8'); } break;
      case 'boot': k.blatt([[-0.25, -0.06], [0.25, -0.06], [0.17, -0.2], [-0.17, -0.2]], papp('#c2604f', 1), [], 0.012); k.linie([0, -0.06, 0.012], [0, 0.32, 0.012], 2); k.blatt([[0.02, 0.3], [0.22, 0.02], [0.02, 0.02]], papp('#fbf0d8', 1), [], 0.014); for (const y of [-0.27, -0.34]) k.zug([[-0.28, y], [-0.14, y + 0.04], [0, y], [0.14, y + 0.04], [0.28, y]], '#3f7a9a', 2.4, 0.014); break;
      case 'markt': k.blatt(kasten(0.52, 0.2).map(([x, y]): P2 => [x, y + 0.2]), papp('#e2694f', 1), [], 0.012); for (const x of [-0.13, 0.13]) k.blatt(versetzt(kasten(0.13, 0.2), x, 0.2), papp('#fbf0d8', 0), [], 0.024); k.blatt(versetzt(kasten(0.46, 0.14), 0, -0.22), papp('#c79a66', 1), [], 0.012); for (const [i, x] of [-0.14, 0, 0.14].entries()) k.blatt(versetzt(kreis(0.06, 7), x, -0.09), papp(BUNT[i * 2]!, 0.8), [], 0.014); break;
      case 'tropfen': k.blatt(tropfen(0.27), papp('#7fb7c9', 1.1), [], 0.012); for (const s of [-1, 1]) k.blatt(versetzt(kreis(0.026, 6), s * 0.07, -0.05), { farbe: '#2d2a32' }, [], 0.016); k.bogen(0, -0.08, 0.06, '#2d2a32', 1.5, -2.7, -0.44, 5); break;
    }
    for (const s of [-1, 1]) k.blatt(versetzt(kreis(0.025, 5), s * 0.29, 0.42), papp('#eab95c', 0.5), [], 0.012);
  });
}
/** Aus Scherben gelegt: der Absturz, der Stein, das Wasser, und in der Mitte die Stadt, die daraus wurde. */
function mosaik(k: Bastler, z: Zufall): void {
  k.blatt([[-1.5, -1.05], [1.5, -1.05], [1.5, 0.75], [0.9, 1.2], [0, 1.36], [-0.9, 1.2], [-1.5, 0.75]], glatt('#e9dcc2', 1.6)); k.blatt([[-1.4, -0.95], [1.4, -0.95], [1.4, 0.7], [0.84, 1.1], [0, 1.25], [-0.84, 1.1], [-1.4, 0.7]], glatt('#3f4a78', 0), [], 0.01);
  for (let i = 0; i < 26; i++) { const x = (z() - 0.5) * 2.6, y = 0.25 + z() * 0.75; if (y > 1.15 - Math.abs(x) * 0.35) continue; k.blatt(versetzt(kasten(0.07, 0.07), x, y), glatt(['#dff1ff', '#ffe08a', '#7fb7c9'][i % 3]!, 0), [], 0.016); }
  // Die Wanne oben, aus ihr der Tropfen.
  k.blatt([[-0.62, 1.02], [0.62, 1.02], [0.5, 0.74], [-0.5, 0.74]], glatt('#fbf6ec', 1), [], 0.018); k.blatt(versetzt(tropfen(0.15), 0, 0.5), glueht('#9be7ff', 0.4, 1), [], 0.02);
  // Links stürzt das Schiff, rechts tragen sie den Stein, darunter die Häuser.
  k.bei(lage(-0.94, 0.3, 0.018, 0, 0, -0.5), () => { k.blatt(kreis(0.24, 12).map(([x, y]): P2 => [x, y * 0.42]), papp('#a9b3bd', 1)); k.blatt([[-0.12, 0.06], [0.12, 0.06], [0.08, 0.18], [-0.08, 0.18]], papp('#e9bb3c', 0.9), [], 0.006); for (const x of [-0.3, -0.42]) k.linie([x, 0.1, 0], [x - 0.12, 0.2, 0], 3, '#e2694f'); });
  k.blatt([[0.94, 0.62], [1.1, 0.34], [0.94, 0.06], [0.78, 0.34]], glueht(STEINLICHT, 0.7, 1.1), [], 0.018);
  for (let i = 0; i < 9; i++) { const x = -1.26 + i * 0.315, h = 0.3 + z() * 0.34; k.blatt([[x - 0.13, -0.95], [x + 0.13, -0.95], [x + 0.13, -0.95 + h], [x, -0.95 + h + 0.16], [x - 0.13, -0.95 + h]], glatt(BUNT[(i * 3) % 8]!, 0.9), [], 0.018); k.blatt(versetzt(kasten(0.07, 0.09), x, -0.8 + h * 0.4), glueht(WARM, 0.7), [], 0.022); }
  k.zug([[-1.4, -0.42], [-0.9, -0.34], [-0.4, -0.44], [0.1, -0.34], [0.6, -0.44], [1.4, -0.34]], '#7fb7c9', 3.4, 0.026);
}

// ---------------------------------------------------------------- Unter dem Bauch

/** Ein Deckel, in den es tropft: Er ist voll, und niemand hat Zeit, ihn auszuleeren. */
function becher(k: Bastler, x: number, z: number, nr: number): void {
  const farbe = ['#e2694f', '#7fb7c9', '#eab04a', '#9ccb86', '#c78ac0'][nr % 5]!;
  k.stueck(() => k.bei(lage(x, P + 0.012, z), () => {
    k.drehkoerper([[0.075, 0], [0.105, 0.15], [0.115, 0.16], [0.095, 0.155], [0.085, 0.1]], 9, papp(farbe, 1.1));
    k.bei(lage(0, 0.128, 0, 0, -R), () => k.blatt(kreis(0.09, 9), { farbe: '#8fd0e6', licht: [0.08, 0.16] }));
  }));
}
/** Vier Schnüre halten sie, in der Mitte sammelt sich das Wasser. */
function plane(k: Bastler, x: number, z: number, b: number, nr: number): void {
  const y = 2.4, farbe = ['#7d9bb0', '#c98f6a', '#8fa873', '#a98bb0'][nr % 4]!, dreh = (nr % 3 - 1) * 0.12;
  k.stueck(() => k.bei(lage(x, y, z, dreh + Math.PI / 4), () => k.drehkoerper([[b / 2, 0], [b / 2 * 0.62, -0.075], [b / 2 * 0.24, -0.12], [0, -0.125]], 4, { farbe, muster: 'stoff', linie: 1.2 })));
  k.bei(lage(x, y - 0.1, z, dreh, -R), () => k.blatt(kreis(b * 0.17, 8), { farbe: '#8fd0e6', licht: [0.06, 0.14] }));
  for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const q = b * 0.35, c = Math.cos(dreh), s = Math.sin(dreh), dx = i * q, dz = j * q; k.linie([x + dx * c + dz * s, y, z - dx * s + dz * c], [x + dx * 1.15 * c + dz * 1.15 * s, BAUCH.y, z - dx * 1.15 * s + dz * 1.15 * c], 1.4, '#e6d3ae'); }
}
/** Was Käfer waschen: Hemden mit vier Ärmeln, Schals, Socken, immer drei zusammen. */
function waesche(k: Bastler, a: readonly [number, number, number], b: readonly [number, number, number], z: Zufall): void {
  const weit = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(3, Math.round(weit / 0.27)), seil = haengt(a, b, 0.09, n * 2), dreh = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  k.stueck(() => {
    for (let i = 0; i < n * 2; i++) k.linie(seil[i]!, seil[i + 1]!, 1.3, '#e9ddc4');
    for (let i = 0; i < n; i++) {
      const [x, y, zz] = seil[i * 2 + 1]!, farbe = BUNT[Math.floor(z() * 8)]!, stoff = { farbe, muster: 'stoff' as const, linie: 0.9 }, art = Math.floor(z() * 3);
      k.bei(lage(x, y - 0.004, zz, dreh, (z() - 0.5) * 0.25, (z() - 0.5) * 0.1), () => {
        if (art === 0) k.blatt([[-0.05, 0], [-0.13, -0.04], [-0.11, -0.09], [-0.075, -0.07], [-0.12, -0.13], [-0.09, -0.17], [-0.065, -0.14], [-0.07, -0.24], [0.07, -0.24], [0.065, -0.14], [0.09, -0.17], [0.12, -0.13], [0.075, -0.07], [0.11, -0.09], [0.13, -0.04], [0.05, 0]] satisfies P2[], stoff);
        else if (art === 1) { k.blatt([[-0.1, -0.2], [0.1, -0.22], [0.1, 0], [-0.1, 0]], stoff); k.linie([-0.1, -0.15, 0.004], [0.1, -0.165, 0.004], 1.6, '#fdf3e0'); } else for (const s of [-0.07, 0.03]) k.blatt([[s, 0], [s, -0.14], [s + 0.07, -0.18], [s + 0.09, -0.14], [s + 0.045, -0.11], [s + 0.045, 0]], stoff);
      });
    }
  });
}

// ---------------------------------------------------------------- Am Rand

/** Moos in einem Deckel, rund geschnitten wie ein Buchsbaum. */
function topf(k: Bastler, x: number, y: number, z: number, g: number): void {
  k.stueck(() => k.bei(lage(x, y + 0.012, z), () => { k.drehkoerper([[0.07 * g, 0], [0.1 * g, 0.12 * g], [0.11 * g, 0.13 * g], [0.08 * g, 0.12 * g]], 8, MESSING); k.drehkoerper([[0.02 * g, 0.1 * g], [0.02 * g, 0.22 * g]], 5, papp('#7a5636', 0)); for (const [h, r] of [[0.3, 0.13], [0.49, 0.09]] as const) k.bei(lage(0, h * g, 0), () => k.kugel(r * g, 8, { farbe: '#6fae6a', muster: 'flausch', linie: 1 })); }));
}

export function zierde(k: Bastler, z: Zufall, fein: boolean): void {
  LECKS.forEach((l, i) => becher(k, l.nach[0], l.nach[2], i));
  TROPFT.forEach((t, i) => { if (t.faengt === 'becher') becher(k, t.x, t.z, i + 1); else if (t.faengt === 'plane') plane(k, t.x, t.z, 0.95, i); });
  // Quer über die Gassen, von Haus zu Haus und hoch genug, dass man darunter durchläuft.
  waesche(k, [-0.72, 2.32, 2.06], [0.72, 2.36, 2.1], z); waesche(k, [-0.72, 2.3, 4.12], [0.72, 2.34, 4.05], z);
  waesche(k, [2.05, 2.3, 2.97], [2.05, 2.34, 3.63], z); waesche(k, [7.35, 2.26, 3.07], [7.35, 2.3, 3.78], z); waesche(k, [8.98, 2.3, 3.07], [8.98, 2.26, 3.78], z); waesche(k, [7.92, 2.3, 4.2], [8.58, 2.26, 4.24], z);
  // An der Ostwand geht es hoch hinauf: das Mosaik, darunter eine Bank aus einem Dominostein, daneben Zettel.
  const ost = (y: number, zz: number, g: number, bau: () => void): void => k.bei(lage(S.x1 - 0.035, y, zz, -R).scale({ x: g, y: g, z: g } as never), bau);
  ost(1.95, 4.15, 0.62, () => mosaik(k, z)); ost(1.5, 1.35, 0.8, () => plakat(k, 'boot', z)); ost(1.55, 2.72, 0.72, () => plakat(k, 'markt', z));
  k.stueck(() => k.bei(lage(S.x1 - 0.12, P + 0.012, 4.15, -R), () => { k.quader(0.9, 0.19, 0.17, papp('#f2e6cf', 1.2)); k.linie([0, 0.02, 0.09], [0, 0.17, 0.09], 1.4); for (const x of [-0.3, -0.16, 0.16, 0.3]) k.bei(lage(x, 0.09, 0.093), () => k.blatt(kreis(0.026, 6), { farbe: '#4d4668' })); }));
  for (const [x, zz, g] of [[11.24, 3.45, 1], [11.24, 4.85, 1], [2.82, 5.42, 0.9], [4.98, 5.42, 0.9], [-1.62, 5.38, 1]] as const) topf(k, x, P, zz, g);
  // Gleich hinter dem Loch hängt, was man wissen muss.
  k.bei(lage(0.925, G + 1.05, 0.52, -R).scale({ x: 0.82, y: 0.82, z: 0.82 } as never), () => plakat(k, 'keineHand', z)); k.bei(lage(-0.925, G + 1.72, 0.52, R).scale({ x: 0.6, y: 0.6, z: 0.6 } as never), () => plakat(k, 'stein', z));
  if (!fein) return;
  // Der Läufer auf dem Torplatz: ein Zipfel vom Waschlappen.
  k.bei(lage(0, G + 0.012, 0.6, 0, -R), () => {
    k.blatt(kasten(1.0, 0.56), { farbe: '#c2604f', muster: 'stoff', linie: 1.1 }); k.blatt(kasten(0.86, 0.44), { farbe: '#e79a78', muster: 'stoff', linie: 0.8 }, [], 0.01); k.blatt(stern(0.16), { farbe: '#f7d77a', muster: 'stoff', linie: 0.9 }, [], 0.02);
    for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.linie([s * 0.5, -0.25 + i * 0.071, 0.004], [s * 0.57, -0.25 + i * 0.071, 0.004], 1.5, '#fdf3e0');
  });
}

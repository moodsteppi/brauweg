/**
 * Was die großen Wände von Tropfstadt erzählen: Plakate, ein Mosaik der Stadtgeschichte am Torpfeiler, Rohre mit Uhren, erleuchtete Fenster, vor dem Tor ein Waschlappen
 * als Teppich. Alles liegt flach an und ist nirgends dicker als eine Handbreit: Man läuft daran entlang, ohne anzustoßen.
 */
import { GALERIE, PFEILER, PFLASTER as P, STADTRAND as S, TERRASSE, TORHOEHE as G, UNTERBAU } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Zufall } from '../formen';
import { BUNT, glatt, glueht, KUPFER, papp, R, STAHL, STEINLICHT, WARM } from './bau';
import { stern } from './fundstueck';
import { tropfen } from './grund';
import { fensterchen } from './markt';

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
      case 'markt': k.blatt(kasten(0.52, 0.2).map(([x, y]): P2 => [x, y + 0.2]), papp('#e2694f', 1), [], 0.012); for (const x of [-0.13, 0.13]) k.blatt(versetzt(kasten(0.13, 0.2), x, 0.2), papp('#fbf0d8', 0), [], 0.014); k.blatt(versetzt(kasten(0.46, 0.14), 0, -0.22), papp('#c79a66', 1), [], 0.012); for (const [i, x] of [-0.14, 0, 0.14].entries()) k.blatt(versetzt(kreis(0.06, 7), x, -0.09), papp(BUNT[i * 2]!, 0.8), [], 0.014); break;
      case 'tropfen': k.blatt(tropfen(0.27), papp('#7fb7c9', 1.1), [], 0.012); for (const s of [-1, 1]) k.blatt(versetzt(kreis(0.026, 6), s * 0.07, -0.05), { farbe: '#2d2a32' }, [], 0.016); k.bogen(0, -0.08, 0.06, '#2d2a32', 1.5, -2.7, -0.44, 5); break;
    }
    for (const s of [-1, 1]) k.blatt(versetzt(kreis(0.025, 5), s * 0.29, 0.42), papp('#eab95c', 0.5), [], 0.012);
  });
}
/** Ein Rohr mit Ventil und Uhr, flach an der Wand: `h` hoch, unten ein Knie. */
function rohr(k: Bastler, h: number, farbe = KUPFER): void {
  k.stueck(() => { k.schlauch([[0, 0.02, 0.09], [0, h, 0.09]], 0.075, 6, farbe); for (const y of [0.4, h * 0.5, h - 0.35]) k.bei(lage(0, y, 0.09), () => k.drehkoerper([[0.1, -0.04], [0.1, 0.04]], 6, STAHL)); });
  k.bei(lage(0, h * 0.62, 0.18), () => { k.blatt(kreis(0.15, 10), papp('#fdf3e0', 1.2)); k.linie([0, 0, 0.01], [0.07, 0.08, 0.01], 2.4, '#c8483a'); k.bogen(0, 0, 0.11, '#4d4668', 1, 0.4, 2.8, 6); });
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

export function zierde(k: Bastler, z: Zufall, fein: boolean): void {
  const nord = (x: number, y: number, zz: number, bau: () => void): void => k.bei(lage(x, y, zz - 0.02, Math.PI), bau), ost = (x: number, y: number, zz: number, bau: () => void): void => k.bei(lage(x + 0.02, y, zz, R), bau), west = (x: number, y: number, zz: number, bau: () => void): void => k.bei(lage(x - 0.02, y, zz, -R), bau), sued = (x: number, y: number, zz: number, bau: () => void): void => k.bei(lage(x, y, zz + 0.02), bau);
  // Der Torpfeiler: zur Ladenstraße das Mosaik mit einer Lampe darüber, an den Seiten Rohre und Zettel.
  nord(0, 2.15, PFEILER.z0, () => mosaik(k, z));
  nord(0, 3.72, PFEILER.z0, () => { k.brett(0.9, 0.1, 0.26, papp('#4d4668', 1)); k.blatt([[-0.4, -0.05], [0.4, -0.05], [0.4, 0.02], [-0.4, 0.02]], glueht(WARM, 1.1), [], 0.2); k.bei(lage(0, -0.5, 0.05), () => k.fleck(FLECK.schein, 1.3, 1, WARM, 0, 0.22)); });
  ost(PFEILER.x1, 1.5, -0.95, () => plakat(k, 'keineHand', z)); ost(PFEILER.x1, 1.62, -0.2, () => plakat(k, 'markt', z)); ost(PFEILER.x1, P, -1.28, () => rohr(k, 4.1));
  west(PFEILER.x0, 1.6, -0.45, () => plakat(k, 'stein', z)); west(PFEILER.x0, P, -1.22, () => rohr(k, 4.1, papp('#8fb3b8')));
  // Der Block unter der Galerie: Fenster über den Läden, an der Stirnseite Plakate.
  for (const x of [-8.1, -6.25, -4.3]) nord(x, 3.2, UNTERBAU.z0, () => fensterchen(k, 0.24, x === -6.25 ? STEINLICHT : WARM, 0.02));
  for (const x of [-7.8, -4.7]) sued(x, 2.9, UNTERBAU.z1, () => fensterchen(k, 0.25, WARM, 0.02));
  ost(UNTERBAU.x1, 1.5, -0.2, () => plakat(k, 'boot', z)); ost(UNTERBAU.x1, 1.55, 0.72, () => plakat(k, 'keineHand', z)); ost(UNTERBAU.x1, 3.1, 0.6, () => fensterchen(k, 0.27, WARM, 0.02)); ost(UNTERBAU.x1, P, 1.65, () => rohr(k, 4.1));
  // Die Stirn der Terrasse und die leeren Ecken der Höhle.
  west(TERRASSE.x0, 1.2, 6.5, () => plakat(k, 'tropfen', z)); west(TERRASSE.x0, 1.35, 7.6, () => fensterchen(k, 0.28, WARM, 0.02));
  ost(S.x0, 1.6, -5.9, () => plakat(k, 'markt', z)); ost(S.x0, P, -6.7, () => rohr(k, 5.2)); ost(S.x0, 1.5, -2.6, () => plakat(k, 'keineHand', z)); ost(S.x0, 2.9, -2, () => fensterchen(k, 0.3, WARM, 0.02)); ost(S.x0, 1.5, 3.6, () => plakat(k, 'stein', z)); ost(S.x0, 2.8, 4.4, () => fensterchen(k, 0.26, '#ff9ed2', 0.02));
  west(S.x1, 1.6, -7.6, () => plakat(k, 'boot', z)); west(S.x1, 2.7, -2.6, () => fensterchen(k, 0.32, WARM, 0.02)); west(S.x1, 1.5, 3.1, () => plakat(k, 'tropfen', z)); west(S.x1, P, 2.55, () => rohr(k, 5));
  ost(S.x0, G + 1.5, 1.95, () => plakat(k, 'boot', z));
  if (!fein) return;
  // Vor dem Tor ein Waschlappen mit Fransen, auf der Galerie ein Pflaster als Läufer.
  k.bei(lage(0.9, G + 0.012, 1.25, R, -R), () => {
    k.blatt(kasten(1.5, 2.5), { farbe: '#c2604f', muster: 'stoff', linie: 1.2 }); k.blatt(kasten(1.24, 2.2), { farbe: '#e79a78', muster: 'stoff', linie: 0.9 }, [], 0.003); k.blatt(kasten(1.04, 1.96), { farbe: '#c2604f', muster: 'stoff' }, [], 0.005);
    k.blatt(stern(0.4), { farbe: '#f7d77a', muster: 'stoff', linie: 1 }, [], 0.008); for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.linie([-0.7 + i * 0.127, s * 1.25, 0.004], [-0.7 + i * 0.127, s * 1.36, 0.004], 1.8, '#fdf3e0');
  });
  k.bei(lage((GALERIE.x0 + GALERIE.x1) / 2 - 0.4, G + 0.006, 1.95, 0, -R), () => { k.blatt([[-1.7, -0.36], [1.7, -0.36], [1.92, -0.2], [1.92, 0.2], [1.7, 0.36], [-1.7, 0.36], [-1.92, 0.2], [-1.92, -0.2]], { farbe: '#eec39a', muster: 'stoff', linie: 1.2 }); k.blatt(kasten(1, 0.72), { farbe: '#fbeedd', muster: 'karo', linie: 0.8 }, [], 0.004); });
}

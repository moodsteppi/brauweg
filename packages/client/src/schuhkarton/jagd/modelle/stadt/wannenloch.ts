/**
 * Tropfstadt von außen: Unten in der gefliesten Wannenfront fehlt eine Fliese. Sie lehnt daneben, aus dem Loch fällt warmes Licht, und wer genau hinsieht, findet das
 * Wappen der Stadt. Sitzt dort, wo der Kern den Eingang hat (STADTEINGANG), und wird mit dem Zimmer gebaut, in dem er liegt.
 */
import { STADTEINGANG as E, stadtDavor } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { amBoden, FLECK, lage, wuerfel, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { abteilBei, kreis, type Haus } from '../formen';
import { glatt, papp, WARM } from './bau';
import { tropfen } from './grund';

const FUGE = glatt('#a9b9c2', 0), FLIESE = glatt('#69b3b3', 1.1);
/** Es liegt flach auf der Front, die dort eine Lücke hat (wannenbau.ts). */
function loch(k: Bastler): void {
  const z = wuerfel(77), b = E.b / 2, h = E.h;
  // Nach hinten wird es heller: Dort unten brennt Licht, und davor zeichnen sich schon die ersten Dächer ab.
  k.blatt([[-b, 0], [b, 0], [b, h], [-b, h]], { farbe: '#33263f', linie: 1.4 }, [], 0.055);
  const bogen = (g: number): P2[] => { const w = b * g, o = h * (0.2 + 0.74 * g) - w; return [[-w, 0], [w, 0], ...Array.from({ length: 9 }, (_, i): P2 => [Math.cos((i / 8) * Math.PI) * w, o + Math.sin((i / 8) * Math.PI) * w])]; };
  for (const [g, farbe, licht, vor] of [[0.88, '#5b3f58', 0.2, 0.06], [0.72, '#a8623f', 0.45, 0.065], [0.55, '#ffc163', 0.8, 0.07]] as const) k.blatt(bogen(g), { farbe, licht: [licht * 0.6, licht] }, [], vor);
  k.blatt([[-0.35, 0], [0.35, 0], [0.35, 0.3], [0.27, 0.3], [0.27, 0.46], [0.19, 0.6], [0.11, 0.46], [0.11, 0.26], [0.02, 0.26], [0.02, 0.4], [-0.07, 0.4], [-0.07, 0.52], [-0.1, 0.52], [-0.1, 0.62], [-0.18, 0.62], [-0.18, 0.52], [-0.21, 0.52], [-0.21, 0.22], [-0.35, 0.22]], { farbe: '#6b3a4c', linie: 0.8 }, [], 0.074);
  for (const [x, y] of [[-0.14, 0.42], [0.19, 0.4], [0.19, 0.2], [-0.14, 0.2], [-0.03, 0.14]] as const) k.blatt([[x - 0.028, y], [x + 0.028, y], [x + 0.028, y + 0.07], [x - 0.028, y + 0.07]], { farbe: WARM, licht: [0.6, 1] }, [], 0.078);
  k.zug([[-0.34, 0.92], [-0.17, 0.82], [0, 0.79], [0.17, 0.82], [0.34, 0.92]], '#3a2438', 1.2, 0.078); for (const [i, [x, y]] of ([[-0.22, 0.85], [-0.08, 0.8], [0.08, 0.8], [0.22, 0.85]] as const).entries()) k.blatt([[x - 0.045, y], [x + 0.045, y], [x, y - 0.1]], { farbe: ['#d9483f', '#3f8f84', '#7a3358', '#4d6fae'][i]!, licht: [0.2, 0.3] }, [], 0.08);
  // Ringsum steht noch Mörtel und hier und da eine Ecke der alten Fliese.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y = (i / 5) * h, d = 0.03 + z() * 0.07; k.blatt([[s * b, y], [s * (b - d), y + 0.1], [s * (b - d * 0.6), y + 0.24], [s * b, y + 0.32]], glatt('#cbbfae', 0.8), [], 0.08); }
  k.blatt([[-b, h], [-b, h - 0.34], [-b + 0.12, h - 0.2], [-b + 0.3, h - 0.06], [-b + 0.52, h]], FLIESE, [], 0.085); k.blatt([[b, h], [b - 0.3, h], [b - 0.1, h - 0.12], [b, h - 0.26]], FLIESE, [], 0.085);
  // Zwei Leuchtdioden als Laternen und dazwischen das Wappen.
  for (const s of [-1, 1]) k.bei(lage(s * (b + 0.16), h + 0.06, 0.12), () => { k.linie([0, 0.02, 0], [0, 0.18, -0.05], 2, '#3a3350'); k.drehkoerper([[0.09, 0], [0.085, 0.03], [0, 0.07]], 7, papp('#7a3358', 0.8)); k.bei(lage(0, -0.07, 0), () => k.kugel(0.06, 6, { farbe: WARM, linie: 0.8, licht: [0.5, 1] }, 0.09)); });
  k.bei(lage(0, h + 0.2, 0.09), () => { k.blatt(kreis(0.17, 11), papp('#3f3a5c', 1.2)); k.blatt(tropfen(0.12), { farbe: '#9be7ff', linie: 0.8, licht: [0.3, 0.8] }, [], 0.012); });
  // Die Fliese, die fehlt, lehnt flach daneben, auf der Seite ohne Ranke. Auch sie glänzt noch an der Ecke.
  k.stueck(() => k.bei(lage(-b - 0.95, 0, 0.2, 0, -0.07, -0.03), () => { k.platte([[-0.61, 0], [0.61, 0], [0.61, 1.54], [-0.32, 1.5], [-0.61, 1.1]], 0.07, FLIESE, FUGE, glatt('#e9dcc2', 1)); k.zug([[0.28, 1.4], [0.47, 1.4], [0.47, 1.18]], '#d9f0ee', 3, 0.074); }));
}
/** Die Wanne steht auch vor dem Alien in voller Höhe, darum hängt das Loch an `fest` und nicht an `loch`, das für es niedrig wird. */
export function wannenloch(h: Haus): void {
  const a = abteilBei(h, stadtDavor.x, stadtDavor.z), { k } = a, dreh = Math.atan2(E.nx, E.nz);
  k.an(a.fest, () => k.bei(lage(E.x, 0, E.z, dreh), () => loch(k)));
  k.an(a.boden, () => k.bei(amBoden(E.x, 0.045, E.z, dreh), () => {
    k.fleck(FLECK.schein, 1.5, 1.9, '#ffb45e', 0.2, 0.55);
    // Winzige Fußspuren, immer zwei nebeneinander.
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.blatt(kreis(0.035, 5).map(([x, y]): P2 => [x + Math.sin(i * 0.7) * 0.18 + s * 0.07, y * 1.5 - 0.4 - i * 0.22 - (s > 0 ? 0.08 : 0)]), { farbe: '#8a6a5a' }, [], 0.004);
  }));
}

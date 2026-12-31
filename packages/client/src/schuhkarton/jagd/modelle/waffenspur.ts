/**
 * Was eine Waffe des Alien am Ausgang zurücklässt, wenn sie ihn zugemacht hat: Platten, Eis, Nägel, Schaum. Es klebt dort, bis er wieder aufgeht. So sieht jeder, der
 * davorsteht, warum er zu ist und dass er schon einmal offen war.
 *
 * Davor hängen wieder Balken und Schlösser: Was klebt, muss also links, rechts oder darüber hervorschauen. Gezeichnet wird vor dem Ausgang, die Mitte im Ursprung und
 * z zum Betrachter, an derselben Stelle, an der sonst das Klebeband über Kreuz sitzt (ausgaenge.ts). Am gegrabenen Gang fehlt es: Der ist danach ohnehin ein Haufen Erde.
 *
 * Alle Spuren stehen von Anfang an im Haus und werden nur eingeblendet. Deshalb haben sie wenige Ecken.
 */
import type { WaffenArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { kasten, kreis } from './formen';

const R = Math.PI / 2, papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie }), glueht = (farbe: string, linie = 1): Anstrich => ({ farbe, linie, licht: [0.5, 0.8] });
/** Ein Drehkörper, der zum Betrachter hin steht. */
const nachVorn = (k: Bastler, x: number, y: number, z: number, profil: readonly P2[], ecken: number, a: Anstrich): void => k.bei(lage(x, y, z, 0, R), () => k.drehkoerper(profil, ecken, a));

/** Die krumme Naht auf dem Blech. */
const NAHT = Array.from({ length: 23 }, (_, i): P2 => [-0.95 + i * 0.0864, 0.09 * Math.sin(i * 1.15)]);

const SPUR: Partial<Record<WaffenArt, (k: Bastler) => void>> = {
  /** Drei Bleche nebeneinander, jedes ein wenig schief. */
  magnet(k) {
    for (const [i, [x, y, w]] of ([[-0.68, 0.02, 0.13], [0.7, -0.02, -0.1], [0, 0.03, 0.03]] as const).entries()) k.bei(lage(x, y, i * 0.05, 0, 0, w), () => {
      k.platte(kasten(0.86, 0.56), 0.03, papp(['#aebcbf', '#c3cfd2', '#9db0b6'][i]!), papp('#8d9da1'), papp('#8d9da1'));
      for (const [u, v] of [[-0.35, 0.2], [0.35, 0.2], [-0.35, -0.2], [0.35, -0.2]] as const) k.bei(lage(u, v, 0.044), () => k.blatt(kreis(0.035, 6), papp('#5f6d71', 0.7)));
    });
  },
  /** Die Scheibe ist zugefroren, und am Rand hängen Zapfen. */
  frost(k) {
    const zacken = (b: number, h: number, n: number): P2[] => Array.from({ length: n }, (_, i): P2 => { const w = (i / n) * 2 * Math.PI, r = i % 2 ? 0.8 : 1; return [Math.cos(w) * b * r, Math.sin(w) * h * r]; });
    k.blatt(zacken(1.02, 0.66, 22), { farbe: '#cdeef8', muster: 'papier', linie: 1.3, licht: [0.3, 0.4] });
    k.bei(lage(-0.1, 0.04, 0.02), () => k.blatt(zacken(0.66, 0.4, 16), { farbe: '#eefaff', licht: [0.3, 0.4] }));
    for (const w of [0, 1, 2]) k.zug([[Math.cos(w * 1.05) * 0.34, Math.sin(w * 1.05) * 0.34], [-Math.cos(w * 1.05) * 0.34, -Math.sin(w * 1.05) * 0.34]], '#8fcfe4', 5, 0.034);
    for (const [x, l] of [[-0.7, 0.34], [-0.28, 0.24], [0.2, 0.4], [0.66, 0.28]] as const) k.bei(lage(x, 0.62, 0.05, 0, 0, Math.PI), () => k.drehkoerper([[0.07, 0], [0.05, l * 0.5], [0, l]], 6, { farbe: '#dff5fc', linie: 0.9, licht: [0.3, 0.4] }));
  },
  /** Vier Nägel, die noch glühen. */
  nagler(k) {
    for (const x of [-0.68, 0.68]) for (const y of [-0.32, 0.32]) nachVorn(k, x, y, -0.06, [[0.07, 0], [0.07, 0.1], [0.17, 0.11], [0.15, 0.17], [0, 0.19]], 7, glueht('#ffb03a', 1.2));
  },
  /** Ein Blech, mit einer krummen Naht festgeschweißt. */
  schweiss(k) {
    k.platte(kasten(2.1, 0.5), 0.04, papp('#9fb0b5'), papp('#7f9096'), papp('#7f9096'));
    k.zug(NAHT, '#5b4a3d', 11, 0.055);
    k.zug(NAHT, '#ffc46b', 5, 0.068);
  },
  /** Fest gewordener Schaum quillt aus dem Loch. */
  schaum(k) {
    for (const [x, y, z, r] of [[-0.62, -0.42, 0, 0.32], [0.5, -0.4, 0.02, 0.34], [-0.44, 0.06, 0.02, 0.34], [0.2, 0.02, 0.08, 0.36], [0.72, 0.12, 0, 0.25], [-0.14, 0.42, 0, 0.27]] as const) k.bei(lage(x, y, z), () => k.kugel(r, 7, { farbe: '#fff7fb', linie: 1.2, licht: [0.1, 0.2] }));
  },
  /** Zwei Leuchtfäden über Kreuz. */
  netz(k) {
    for (const s of [-1, 1]) {
      k.schlauch([[-1.02, -0.8 * s, 0.05], [0, 0, 0.09 + s * 0.04], [1.02, 0.8 * s, 0.05]], 0.032, 5, glueht('#9dffb8', 0.8));
      for (const e of [-1, 1]) nachVorn(k, e * 1.02, e * 0.8 * s, 0, [[0.1, 0], [0.08, 0.1], [0, 0.12]], 8, papp('#e0a93a', 1));
    }
  },
  /** Ein Korken, so dick wie das Rohr. */
  pfropfen(k) {
    nachVorn(k, 0, 0.08, -0.12, [[0.36, 0], [0.43, 0.14], [0.41, 0.18], [0, 0.18]], 14, { farbe: FARBE.senf, muster: 'pappe', linie: 1.4 });
    for (const [x, y] of [[-0.24, 0.3], [0.05, 0.4], [0.3, 0.22], [0.34, -0.06], [-0.34, 0]] as const) k.bei(lage(x, y, 0.072), () => k.blatt(kreis(0.03, 6), { farbe: '#a8762e' }));
  },
  /** Drei Pömpel halten den Deckel zu. */
  harpune(k) {
    for (const [x, y, w] of [[-0.86, -0.1, 0.12], [0.88, 0.02, -0.1], [0.1, -0.86, 0.04]] as const) k.bei(lage(x, y, -0.02, w, R), () => {
      k.drehkoerper([[0.27, 0], [0.28, 0.04], [0.22, 0.15], [0.09, 0.24], [0, 0.24]], 9, papp('#f0bf3a', 1.4));
      k.bei(lage(0, 0.22, 0), () => k.drehkoerper([[0.05, 0], [0.05, 0.62], [0, 0.65]], 5, { farbe: '#e2b777', muster: 'dielen', linie: 1.1 }));
    });
  },
};
/** Ob an diesem Ausgang etwas zurückbleibt, und was. */
export const spurVon = (art: WaffenArt | undefined): ((k: Bastler) => void) | null => (art && SPUR[art]) ?? null;

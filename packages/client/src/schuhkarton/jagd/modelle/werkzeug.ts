/**
 * Die neun Werkzeuge, mit denen ein Ausgang aufgeht. Jedes ist flach gebaut, etwa 1,3 m lang und nur an seinem Umriss zu erkennen: So
 * liest man es auf dem Boden, auf der Tafel am Ausgang und von oben gleich gut.
 *
 * Was herumliegt, dreht sich schräg über einem Ring in der Farbe seines Ausgangs (`dinge.ts` zeichnet es mit); wo es liegt, sagt die Sicht.
 */
import type { WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { kreis } from './formen';

export const WERKZEUGE: readonly WerkzeugArt[] = ['schraubenzieher', 'brechstange', 'bolzenschneider', 'saege', 'spitzhacke', 'greifhaken', 'poempel', 'schaufel', 'klobuerste', 'nuss', 'laserzelle', 'kurbel'];

const stahl: Anstrich = { farbe: '#b9c6ca', muster: 'stift', linie: 1.3 }, holz: Anstrich = { farbe: '#d9a86c', muster: 'dielen', linie: 1.3 }, rot: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.3 }, blau: Anstrich = { farbe: '#3f7f9c', muster: 'stift', linie: 1.3 };
const scheibe = (k: Bastler, um: readonly P2[], dick: number, a: Anstrich, loecher: readonly (readonly P2[])[] = []): void => k.bei(lage(0, 0, -dick / 2), () => k.platte(um, dick, a, a, a, loecher));

/** Liegt längs auf x, die Mitte im Ursprung, die flache Seite nach z. */
const FORM: Record<WerkzeugArt, (k: Bastler) => void> = {
  schraubenzieher(k) {
    scheibe(k, [[-0.68, -0.12], [-0.6, -0.17], [-0.18, -0.17], [-0.08, -0.08], [-0.08, 0.08], [-0.18, 0.17], [-0.6, 0.17], [-0.68, 0.12]], 0.24, rot);
    k.zug([[-0.6, 0.06], [-0.2, 0.06]], FARBE.creme, 3, 0.13);
    scheibe(k, [[-0.08, -0.05], [0.48, -0.05], [0.54, -0.1], [0.68, -0.07], [0.68, 0.07], [0.54, 0.1], [0.48, 0.05], [-0.08, 0.05]], 0.1, stahl);
  },
  brechstange(k) {
    k.schlauch([[0.68, -0.02, 0], [0.5, -0.1, 0], [-0.42, -0.1, 0], [-0.6, -0.04, 0], [-0.66, 0.12, 0], [-0.54, 0.26, 0], [-0.36, 0.24, 0]], 0.075, 6, blau);
    scheibe(k, [[0.6, -0.13], [0.78, -0.02], [0.78, 0.05], [0.58, -0.01]], 0.16, stahl);
    scheibe(k, [[-0.4, 0.17], [-0.2, 0.14], [-0.2, 0.2], [-0.4, 0.31]], 0.16, stahl);
  },
  bolzenschneider(k) {
    for (const s of [-1, 1]) {
      scheibe(k, [[0.16, s * 0.03], [-0.66, s * 0.3], [-0.7, s * 0.19], [0.1, s * -0.05]] as P2[], 0.12, rot);
      scheibe(k, [[0.08, s * 0.02], [0.3, s * 0.17], [0.5, s * 0.17], [0.7, s * 0.02], [0.46, s * 0.04], [0.3, 0]], 0.14, stahl);
    }
    k.bei(lage(0.16, 0, 0.09), () => k.blatt(kreis(0.06, 8), { farbe: FARBE.senf, linie: 1 }));
  },
  saege(k) {
    const zaehne = Array.from({ length: 9 }, (_, i): P2[] => [[0.72 - i * 0.12, -0.09 - i * 0.012], [0.66 - i * 0.12, -0.17 - i * 0.012]]).flat();
    scheibe(k, [[-0.36, 0.2], [0.72, 0.06], ...zaehne, [-0.36, -0.2]], 0.05, stahl);
    scheibe(k, [[-0.72, -0.2], [-0.32, -0.24], [-0.26, 0], [-0.32, 0.24], [-0.6, 0.26], [-0.74, 0.12]], 0.14, holz, [[[-0.6, -0.08], [-0.44, -0.1], [-0.42, 0.1], [-0.58, 0.12]]]);
  },
  spitzhacke(k) {
    scheibe(k, [[-0.7, -0.06], [0.52, -0.06], [0.52, 0.06], [-0.7, 0.06]], 0.13, holz);
    scheibe(k, [[0.2, 0.62], [0.42, 0.34], [0.5, 0], [0.42, -0.34], [0.2, -0.62], [0.52, -0.38], [0.66, -0.12], [0.66, 0.12], [0.52, 0.38]], 0.16, stahl);
  },
  greifhaken(k) {
    for (const s of [-1, 0, 1]) k.schlauch([[0.02, 0, 0], [0.5, s * 0.06, 0], [0.62, s * 0.24, s ? 0 : 0.18], [0.5, s * 0.38, s ? 0 : 0.32], [0.34, s * 0.4, s ? 0 : 0.34]], 0.055, 5, stahl);
    k.bei(lage(0.03, 0, 0), () => k.schlauch(kreis(0.1, 8).concat([[0.1, 0]]).map(([x, y]): [number, number, number] => [x, y, 0]), 0.035, 4, stahl));
    // Das Seil, aufgerollt.
    for (const [r, z] of [[0.3, 0], [0.24, 0.05], [0.18, 0]] as const) k.bei(lage(-0.38, 0, z), () => k.schlauch(kreis(r, 12).concat([[r, 0]]).map(([x, y]): [number, number, number] => [x, y, 0]), 0.05, 4, { farbe: '#e8c98a', muster: 'stift', linie: 0.9 }));
  },
  poempel(k) {
    k.bei(lage(-0.7, 0, 0, 0, 0, -Math.PI / 2), () => k.drehkoerper([[0, 0], [0.07, 0.01], [0.07, 1.05], [0, 1.05]], 7, holz));
    k.bei(lage(0.68, 0, 0, 0, 0, Math.PI / 2), () => k.drehkoerper([[0.27, 0], [0.31, 0.03], [0.29, 0.1], [0.25, 0.24], [0.12, 0.33], [0.1, 0.42], [0, 0.42]], 10, rot));
  },
  schaufel(k) {
    scheibe(k, [[-0.46, -0.05], [0.2, -0.05], [0.2, 0.05], [-0.46, 0.05]], 0.11, holz);
    scheibe(k, [[-0.74, -0.2], [-0.6, -0.22], [-0.44, -0.08], [-0.44, 0.08], [-0.6, 0.22], [-0.74, 0.2]], 0.12, holz, [[[-0.66, -0.12], [-0.58, -0.12], [-0.51, 0], [-0.58, 0.12], [-0.66, 0.12]]]);
    scheibe(k, [[0.12, -0.08], [0.2, -0.24], [0.52, -0.25], [0.66, -0.17], [0.78, 0], [0.66, 0.17], [0.52, 0.25], [0.2, 0.24], [0.12, 0.08]], 0.07, stahl);
    k.zug([[0.24, 0], [0.62, 0]], '#8fa0a6', 3, 0.04);
  },
  klobuerste(k) {
    const stiel: Anstrich = { farbe: '#4f9ea3', muster: 'stift', linie: 1.3 }, borste: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.3 };
    scheibe(k, [[-0.68, -0.07], [-0.5, -0.09], [0.16, -0.05], [0.16, 0.05], [-0.5, 0.09], [-0.68, 0.07]], 0.12, stiel, [kreis(0.03, 6).map(([x, y]): P2 => [x - 0.6, y])]);
    // Struppig: Jede zweite Borste steht weiter ab.
    scheibe(k, Array.from({ length: 26 }, (_, i): P2 => { const w = (i / 26) * 2 * Math.PI, r = i % 2 ? 0.34 : 0.25; return [0.44 + Math.cos(w) * r * 1.05, Math.sin(w) * r]; }), 0.3, borste);
    scheibe(k, kreis(0.13, 9).map(([x, y]): P2 => [x + 0.44, y]), 0.34, stiel);
  },
  // Einfache Formen, bis die Werkzeuge aus dem Wildgarten ihr eigenes Bild haben.
  nuss(k) {
    scheibe(k, kreis(0.36, 12).map(([x, y]): P2 => [x * 0.9, y * 1.1]), 0.4, holz);
    scheibe(k, [[-0.4, 0.08], [0.4, 0.08], [0.3, 0.4], [0, 0.5], [-0.3, 0.4]], 0.48, rot);
  },
  laserzelle(k) {
    scheibe(k, [[-0.5, -0.24], [0.5, -0.24], [0.5, 0.24], [-0.5, 0.24]], 0.4, blau);
    for (const s of [-1, 1]) scheibe(k, [[s * 0.5, -0.12], [s * 0.64, -0.12], [s * 0.64, 0.12], [s * 0.5, 0.12]], 0.3, stahl);
  },
  kurbel(k) {
    scheibe(k, [[-0.56, -0.06], [0.44, -0.06], [0.44, 0.06], [-0.56, 0.06]], 0.12, stahl);
    scheibe(k, [[0.36, 0], [0.5, 0], [0.5, 0.42], [0.36, 0.42]], 0.2, holz); scheibe(k, kreis(0.16, 9).map(([x, y]): P2 => [x - 0.56, y]), 0.2, stahl);
  },
};
export const werkzeugform = (k: Bastler, art: WerkzeugArt): void => FORM[art](k);

/** Der Ring auf dem Boden darunter. Bei `y` = 0 liegt er knapp über den Dielen. */
export function fundring(k: Bastler, farbe: string): void {
  k.bei(amBoden(0, 0.045, 0), () => {
    k.blatt(kreis(1.1, 22), { farbe, muster: 'papier', linie: 1.6, licht: [0.35, 0.55] }, [kreis(0.7, 20)]);
    for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI; k.zug([[Math.cos(w) * 1.2, Math.sin(w) * 1.2], [Math.cos(w) * 1.46, Math.sin(w) * 1.46]], farbe, 7, 0); }
  });
}

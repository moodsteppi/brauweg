/**
 * Was vom kleinen Planeten fest dasteht: der Tisch mit seinem dicken Fuß, der Bücherstapel davor als Stufe hinauf, und um die Scheiben ein schmaler Rahmen aus Messing.
 * Die Scheiben selbst und alles dahinter zeichnet fenster.ts. Maße aus dem Kern (PLANETARIUM), dort stehen auch die Hindernisse.
 *
 * Platte, Fassung und Schild hängen am Gelenk `oben`: Das nimmt das Haus für das Alien weg, sonst verstellten sie ihm von oben die Sicht. Für die Tischplatte bekommt es das Glas
 * wie bei jedem anderen Tisch (tischglas.ts).
 */
import { PLANETARIUM, PLANETENSTUFE } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FARBE, FLECK, lage } from '../../../modelle/stil-haus';
import type { Haus } from '../formen';
import { papp } from '../terrarien/bauteile';
import { DREHPUNKT } from './hebel';

/** So dick sind Pfosten und Leisten des Rahmens. */
export const LEISTE = 0.07;
/** So hoch ist die Fassung unter den Scheiben. */
export const SOCKEL = 0.16;

const HOLZ = '#7a4b35', HOLZ_HELL = '#9c6544', MESSING = '#d9b25c';

export function bauePlanetentisch(h: Haus, fein: boolean): void {
  const { k, fest, oben } = h.terrarien, P = PLANETARIUM, unter = P.boden - P.platte, n = fein ? 14 : 10, f = P.fuss;
  // Ein gedrechselter Fuß: unten ein breiter Teller, oben ein Kragen unter der Platte.
  k.an(fest, () => {
    k.bei(lage(P.x, 0, P.z), () => k.drehkoerper([[f, 0], [f, 0.14], [f * 0.62, 0.34], [f * 0.46, 0.8], [f * 0.7, 1.15], [f * 0.46, 1.5], [f * 0.58, unter - 0.2], [f * 0.95, unter]], n, papp(HOLZ, 1.3), 0.5));
    k.bei(amBoden(P.x, 0.035, P.z), () => k.fleck(FLECK.kasten, P.tisch + 0.25, P.tisch + 0.25, FARBE.tinte, 0.28, 0.35));
    // Die Stufe: drei dicke Bücher, jedes ein wenig verdreht.
    const S = PLANETENSTUFE, je = S.hoehe / 3;
    for (const [i, [farbe, dreh]] of ([['#b0455f', 0.03], ['#4f7f8f', -0.025], ['#d9a441', 0.015]] as const).entries()) {
      k.bei(lage(S.x, i * je, S.z, dreh), () => k.stueck(() => {
        k.quader(S.b - 0.08, je - 0.002, S.t - 0.08, papp(farbe, 1.3));
        k.bei(lage(0, 0.05, -(S.t - 0.08) / 2 - 0.004, Math.PI), () => k.blatt([[-S.b / 2 + 0.16, 0], [S.b / 2 - 0.16, 0], [S.b / 2 - 0.16, je - 0.12], [-S.b / 2 + 0.16, je - 0.12]], { farbe: '#fff3d6', muster: 'papier', linie: 0.9 }));
      }));
    }
  });
  k.an(oben, () => k.bei(lage(P.x, 0, P.z), () => {
    k.stueck(() => {
      k.bei(lage(0, unter, 0), () => k.quader(2 * P.tisch, P.platte - 0.004, 2 * P.tisch, { farbe: HOLZ_HELL, muster: 'dielen', linie: 1.4 }));
      // Die Fassung, in der die Scheiben stehen.
      for (const s of [-1, 1]) {
        k.bei(lage(s * (P.glas - LEISTE), P.boden, 0), () => k.quader(2 * LEISTE, SOCKEL, 2 * P.glas, papp(MESSING, 1.2)));
        k.bei(lage(0, P.boden, s * (P.glas - LEISTE)), () => k.quader(2 * P.glas - 4 * LEISTE, SOCKEL - 0.004, 2 * LEISTE, papp(MESSING, 1.2)));
      }
    });
  }));
  // Pfosten und Deckelrahmen sieht auch das Alien: Sie sind so dünn, dass sie ihm nichts verstellen, und ohne sie wüsste es nicht, dass dort ein Kasten steht.
  k.an(fest, () => k.bei(lage(P.x, 0, P.z), () => {
    k.stueck(() => {
      const ab = P.boden + SOCKEL, hoch = P.hoehe - ab;
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.bei(lage(x * (P.glas - LEISTE / 2), ab - 0.02, z * (P.glas - LEISTE / 2)), () => k.quader(LEISTE, hoch + 0.016, LEISTE, papp(MESSING, 1)));
      for (const s of [-1, 1]) {
        k.bei(lage(s * (P.glas - LEISTE / 2), P.hoehe - LEISTE, 0), () => k.quader(LEISTE + 0.006, LEISTE, 2 * P.glas - 2 * LEISTE, papp(MESSING, 1)));
        k.bei(lage(0, P.hoehe - LEISTE, s * (P.glas - LEISTE / 2)), () => k.quader(2 * P.glas - 2 * LEISTE, LEISTE - 0.004, LEISTE + 0.006, papp(MESSING, 1)));
      }
      // Kleine Kugeln auf den Ecken, wie bei einem alten Instrument.
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.bei(lage(x * (P.glas - LEISTE / 2), P.hoehe + 0.05, z * (P.glas - LEISTE / 2)), () => k.kugel(0.07, fein ? 9 : 6, papp(MESSING, 1)));
    });
  }));
  // Der Bock für den Hebel; die Stange darauf bewegt sich und ist ein eigenes Netz (hebel.ts).
  k.an(fest, () => k.bei(lage(P.hebel.x, P.boden, P.hebel.z), () => k.stueck(() => {
    for (const s of [-1, 1]) k.bei(lage(0, 0.02, s * 0.085), () => k.quader(0.16, DREHPUNKT + 0.01, 0.035, papp(MESSING, 1)));
    // Die Backen beginnen im Brett darunter, nicht in derselben Ebene wie seine Unterseite.
    k.quader(0.24, 0.03, 0.22, papp(HOLZ, 1));
  })));
  k.an(oben, () => k.bei(lage(P.x, 0, P.z), () => {
    // Ein Schildchen an der Seite zur Tür.
    k.bei(lage(0, unter + 0.05, -P.tisch - 0.006, Math.PI), () => {
      k.blatt([[-0.55, 0], [0.55, 0], [0.55, 0.2], [-0.55, 0.2]], { farbe: MESSING, muster: 'stift', linie: 1.1 });
      for (const [u, v] of [[-0.4, 0.06], [0.4, 0.14]] as const) k.bei(lage(u, v, 0.006), () => k.blatt([[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]], { farbe: FARBE.tinte, linie: 0 }));
    });
  }));
}

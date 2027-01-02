/**
 * Was vom kleinen Planeten aus Pappe dasteht: die Tischplatte, darunter der Körper der Konsole und der Bücherstapel davor als Stufe hinauf. Knöpfe, Lichter und der silberne Rahmen sind Technik (technik.ts),
 * die Scheiben und alles dahinter zeichnet fenster.ts. Maße aus dem Kern (PLANETARIUM), dort stehen auch die Hindernisse.
 *
 * Die Platte hängt am Gelenk `oben`: Das nimmt das Haus für das Alien weg, sonst verstellte sie ihm von oben die Sicht. Es bekommt dafür das Glas wie bei jedem anderen Tisch (tischglas.ts).
 */
import { KONSOLE } from '@brauweg/schuhkarton-kern/jagd/technik';
import { PLANETARIUM, PLANETENSTUFE } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { amBoden, FARBE, FLECK, lage } from '../../../modelle/stil-haus';
import type { Haus } from '../formen';
import { papp } from '../terrarien/bauteile';

/** So dick sind Pfosten und Leisten des Rahmens. */
export const LEISTE = 0.07;
/** So hoch ist die Fassung unter den Scheiben. */
export const SOCKEL = 0.16;

/** Dunkles Metall: Darauf steht das Silber besser als auf Holz. */
const PLATTE = '#424958';

export function bauePlanetentisch(h: Haus): void {
  const { k, fest, oben } = h.terrarien, P = PLANETARIUM, unter = P.boden - P.platte;
  k.an(fest, () => {
    // Ein Hauch schmaler als das Hindernis: Die Blenden der Technik sitzen außen davor.
    k.bei(lage(KONSOLE.x, 0, KONSOLE.z), () => k.stueck(() => k.quader(2 * KONSOLE.halb - 0.008, KONSOLE.hoehe - 0.04, 2 * KONSOLE.halb - 0.008, { farbe: '#2b2f38', muster: 'stift', gross: 3, linie: 0 })));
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
  k.an(oben, () => k.bei(lage(P.x, unter, P.z), () => k.stueck(() => k.quader(2 * P.tisch, P.platte - 0.004, 2 * P.tisch, { farbe: PLATTE, muster: 'stift', gross: 3, linie: 1.4 }))));
}

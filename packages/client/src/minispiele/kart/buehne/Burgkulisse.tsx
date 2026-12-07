/**
 * Burghof: gemalte Aufsteller zwischen der 3D-Deko und dem Kulissenring.
 *
 * Robin (07.12.): drei Schichten wie im Bergwerk und in der Bucht — nah echtes
 * 3D (Deko.tsx), in der Mitte gemalte Aufsteller, dahinter Ring und Panorama.
 * Die Aufsteller stehen erst ab 45 hinter dem Fahrbahnrand: Näher dran würde
 * man beim Vorbeifahren sehen, dass sie flach sind, und dort steht ohnehin die
 * dichte 3D-Deko. Nach außen enden sie 20 vor dem Ring, sonst stünden sie in
 * dessen gemalten Hügeln.
 */

import { useMemo } from 'react';
import { imWasser, type Strecke } from '../strecke';
import { zufall } from './gemeinsam';
import { type Aufstellung, Aufsteller } from './Aufsteller';
import { BURG_ATLAS } from './atlas';
import { gelaendeVon } from './Gelaende';

/** Teile im Atlas: 0 Eichen, 1 Windmühle, 2 Birken mit Hecke, 3 Kapelle, 4 Turmruine, 5 Tannen mit Heu. */
function teilWaehlen(w: number): number {
  // Bäume tragen die Fläche, Mühle, Kapelle und Ruine sind Landmarken und deshalb selten.
  return w < 0.34 ? 0 : w < 0.56 ? 5 : w < 0.74 ? 2 : w < 0.84 ? 1 : w < 0.93 ? 3 : 4;
}

const HOEHE: readonly [number, number][] = [
  [14, 7], // Eichen
  [16, 4], // Windmühle
  [10, 3], // Birken
  [13, 3], // Kapelle
  [15, 5], // Turmruine
  [14, 5], // Tannen
];

function burgAufsteller(strecke: Strecke, mitte: [number, number], ring: number): Aufstellung[] {
  const g = gelaendeVon(strecke);
  const r = zufall(7331);
  const aus: Aufstellung[] = [];
  const RASTER = 16;
  const aussen = ring - 20;
  for (let x = mitte[0] - aussen; x < mitte[0] + aussen; x += RASTER) {
    for (let z = mitte[1] - aussen; z < mitte[1] + aussen; z += RASTER) {
      const px = x + (r() - 0.5) * RASTER * 0.9;
      const pz = z + (r() - 0.5) * RASTER * 0.9;
      const w = r();
      const spiegel = r() < 0.5;
      const groesse = r();
      if (Math.hypot(px - mitte[0], pz - mitte[1]) > aussen || g.abstand(px, pz) < 45) continue;
      // Nicht ins Wasser und nicht ans Ufer: Ein Aufsteller halb im See zeigte seine Unterkante.
      if (imWasser(strecke, px, pz) || imWasser(strecke, px + 8, pz) || imWasser(strecke, px - 8, pz) || imWasser(strecke, px, pz + 8) || imWasser(strecke, px, pz - 8)) continue;
      // Lücken lassen: Ein voll besetztes Raster liest sich als Muster.
      if (w > 0.62) continue;
      const teil = teilWaehlen(w / 0.62);
      const [grund, streu] = HOEHE[teil]!;
      const hoehe = Math.min(grund + groesse * streu, 30 / BURG_ATLAS[teil]!.seiten);
      // Am Hang den Fuß etwas tiefer, sonst schwebt die bergseitige Ecke.
      const y = Math.min(g.hoehe(px, pz), g.hoehe(px + 4, pz), g.hoehe(px - 4, pz), g.hoehe(px, pz + 4), g.hoehe(px, pz - 4)) - 0.8;
      // Zur nächsten Fahrbahnstelle hin gedreht (siehe `dreh` in Aufsteller.tsx).
      let best = Infinity;
      let dreh = 0;
      for (let i = 0; i < strecke.proben.length; i += 4) {
        const q = strecke.proben[i]!;
        const d = (q.x - px) ** 2 + (q.z - pz) ** 2;
        if (d < best) {
          best = d;
          dreh = Math.atan2(q.x - px, q.z - pz);
        }
      }
      aus.push({ x: px, z: pz, y, teil, hoehe, spiegel, dreh });
    }
  }
  return aus;
}

export function BurgAufsteller({ strecke, mitte, ring }: { strecke: Strecke; mitte: [number, number]; ring: number }): React.JSX.Element {
  const orte = useMemo(() => burgAufsteller(strecke, mitte, ring), [strecke, mitte, ring]);
  return <Aufsteller bild="/kart/burg/kulisse/aufsteller.webp" atlas={BURG_ATLAS} orte={orte} />;
}

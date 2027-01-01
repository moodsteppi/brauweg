/**
 * Das große Aquarium im Terrarienraum, vom Boden bis zur Decke: Man geht hinein und schwimmt darin herum. Wo Wände, Öffnungen, Höhle und Filter sind, steht im Kern (aquarium.ts); hier wird
 * es gebaut und bewegt.
 *
 * Ein eigenes Modell neben dem Haus wie der Wildgarten, gezeichnet nur, wenn man in den Terrarienraum hineinsieht.
 *   stoff.ts   wie Dinge unter Wasser aussehen        luft.ts   Glas, Wasserhäute, Spiegel, Strahlen, Blasen
 *   riff.ts, becken.ts     Gebasteltes, das feststeht         wald.ts   was sich wiegt
 */
import { Group, type Bone } from 'three';

import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Bastler, wuerfel, type Fertig, type Guete, type Stoffsatz } from '../../../modelle/stil-haus';
import { SCHNITT } from '../formen';
import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { spare } from '../terrarien/bauteile';
import { baueFerne, baueRahmen } from './becken';
import { baueAquariumluft } from './luft';
import { baueGrund } from './riff';
import { wassersatz, wasseruniformen } from './stoff';
import { baueWald } from './wald';

export interface Aquariummodell {
  gruppe: Group;
  neu(): void;
  /** `tief`: wie weit die Wände für das Alien unten sind. */
  aktualisieren(dt: number, tief: number): void;
  entsorgen(): void;
}

export function baueAquarium(guete: Guete, haus: Stoffsatz, sanft: boolean): Aquariummodell {
  const fein = guete === 'hoch', gruppe = new Group(), k = new Bastler(), z = wuerfel(4711), u = wasseruniformen(), satz = wassersatz(guete, u);
  gruppe.name = 'aquarium';
  spare(!fein);
  const je = (was: string): Bone => k.gelenk(`aquarium-${was}`), fest = je('fest'), wand = je('wand'), ferne = je('ferne');
  baueRahmen(k, fest, wand, fein);
  baueFerne(k, fest, ferne, fein);
  k.an(fest, () => baueGrund(k, z, fein));
  const luft = baueAquariumluft(u, fein), wald = baueWald(u, satz.uniformen, z, fein), wechsel = new Blickwechsel();
  let da = true, tiefer = 0;
  const teil = new Sichtgruppe((kamera) => {
    if (!wechsel.neu(kamera)) return da;
    da = wechsel.raum('terrarien');
    if (da) netz.siehe(wechsel);
    return da;
  });
  gruppe.add(teil);
  const netz: Fertig = k.fertig(teil.inhalt, guete, fein ? 0.6 : 0.9, satz, [fest, wand, ferne]);
  teil.inhalt.add(wald.netz, luft.netz);
  const stelle = (): void => {
    const auf = 1 - tiefer * tiefer * (3 - 2 * tiefer);
    for (const b of [wand, ferne]) b.matrix.makeScale(1, Math.max(0.001, auf), 1).setPosition(0, SCHNITT * (1 - auf), 0);
    netz.verstecke(tiefer >= 1 ? [wand, ferne] : [], [wand, ferne]);
    u.uTief.value = 1 - auf;
  };
  stelle();
  return {
    gruppe,
    neu() { luft.neu(); },
    aktualisieren(dt, tief) {
      u.uUhr.value = (u.uUhr.value + dt * (sanft ? 0.4 : 1)) % 3600;
      satz.uniformen.uTag.value = haus.uniformen.uTag.value; satz.uniformen.uZeit.value = haus.uniformen.uZeit.value;
      if (tief !== tiefer) { tiefer = tief; stelle(); }
    },
    entsorgen() { netz.entsorgen(); luft.entsorgen(); wald.entsorgen(); satz.entsorgen(); },
  };
}
export type { Punkt3 };

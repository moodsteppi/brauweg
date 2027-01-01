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

import { Bastler, lage, wuerfel, type Fertig, type Guete, type Stoffsatz } from '../../../modelle/stil-haus';
import { SCHNITT } from '../formen';
import { Blickwechsel, Sichtgruppe } from '../raumblick';
import { spare } from '../terrarien/bauteile';
import { baueFerne, baueRahmen } from './becken';
import { Filter, type Filterlaut, type Filterstand } from './filter';
import { baueKorallen } from './korallen';
import { baueAquariumluft } from './luft';
import { baueGrund } from './riff';
import { baueSchmuck, TRUHE, truhendeckel } from './schmuck';
import { kieshoehe } from './mass';
import { wassersatz, wasseruniformen } from './stoff';
import { baueWald } from './wald';

export interface Aquariummodell {
  gruppe: Group;
  neu(): void;
  /** Wie es um die Klappe im Filter steht. */
  filter(stand: Filterstand): void;
  /** Was am Filter eben zu hören war. */
  hole(): Filterlaut[];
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
  k.an(fest, () => { baueGrund(k, z, fein); baueKorallen(k, z, fein); baueSchmuck(k, z, fein); });
  const filter = new Filter(k, fest, je('rad'), je('klappe'), fein), deckel = je('truhe');
  k.an(deckel, () => k.stueck(() => truhendeckel(k, fein)));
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
  /** Die Truhe geht alle paar Sekunden einen Spalt auf, lässt einen Schwall Blasen heraus und klappt wieder zu. */
  let warAuf = false;
  const oeffne = (t: number): void => {
    const p = (t % 9) / 9, auf = p < 0.08 ? p / 0.08 : p < 0.2 ? 1 : p < 0.25 ? 1 - (p - 0.2) / 0.05 : 0, w = -0.95 * auf * auf * (3 - 2 * auf) - 0.06;
    deckel.matrix.copy(lage(TRUHE.x, kieshoehe(TRUHE.x, TRUHE.z) + 0.445, TRUHE.z, TRUHE.dreh)).multiply(lage(0, 0, -0.31, 0, w)); deckel.matrixWorldNeedsUpdate = true;
    if (auf > 0.5 && !warAuf) luft.schub({ x: TRUHE.x, y: kieshoehe(TRUHE.x, TRUHE.z) + 0.6, z: TRUHE.z + 0.1 });
    warAuf = auf > 0.5;
  };
  stelle(); filter.aktualisieren(0); oeffne(0);
  return {
    gruppe,
    neu() { luft.neu(); filter.neu(); },
    filter(stand) { filter.setze(stand); },
    hole: () => filter.hole(),
    aktualisieren(dt, tief) {
      u.uUhr.value = (u.uUhr.value + dt * (sanft ? 0.4 : 1)) % 3600;
      satz.uniformen.uTag.value = haus.uniformen.uTag.value; satz.uniformen.uZeit.value = haus.uniformen.uZeit.value;
      if (da) { filter.aktualisieren(dt); oeffne(u.uUhr.value); }
      if (tief !== tiefer) { tiefer = tief; stelle(); }
    },
    entsorgen() { netz.entsorgen(); luft.entsorgen(); wald.entsorgen(); satz.entsorgen(); },
  };
}
export type { Punkt3 };

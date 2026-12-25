/** Welche Modelle die Fangjagd benutzt, je Modell eine Zeile. Der Typ daneben prüft, ob ein getauschtes noch passt. */
import type { BauwerkArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueAlien, baueJagdgesten, type Alien, type Jagdgesten } from '../../modelle/alien';
import { baueMensch, type Menschauftrag, type Menschfigur } from '../../modelle/mensch';
import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { baueArena, type Arenamodell } from './arena';
import { baueBauwerk, type Bauwerkmodell, type Bauwerkwunsch } from './bauwerke';
import { baueGlas, type Glasmodell } from './glas';
import { baueNachschub, type Nachschubmodell } from './nachschub';
import { baueTeile, type Teilemodell } from './teile';
import { baueTisch } from './tisch';

export type { Alien, Arenamodell, Bauwerkmodell, Glasmodell, Jagdgesten, Menschfigur, Nachschubmodell, Teilemodell };

export const JAGDMODELLE: {
  arena: (a: Bauart) => Arenamodell;
  tisch: (a: Bauart) => Modell;
  nachschub: (a: Bauart) => Nachschubmodell;
  teile: (a: Bauart) => Teilemodell;
  bauwerk: (art: BauwerkArt, a: Bauwerkwunsch) => Bauwerkmodell;
  glas: (a: Bauart) => Glasmodell;
  mensch: (a: Menschauftrag) => Menschfigur;
  alien: (a: Bauart) => Alien;
  gesten: (a: Alien) => Jagdgesten;
} = {
  arena: baueArena,
  tisch: baueTisch,
  nachschub: baueNachschub,
  teile: baueTeile,
  bauwerk: baueBauwerk,
  glas: baueGlas,
  mensch: baueMensch,
  alien: baueAlien,
  gesten: baueJagdgesten,
};

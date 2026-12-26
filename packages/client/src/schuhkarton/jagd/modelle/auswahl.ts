/** Welche Modelle die Fangjagd benutzt, je Modell eine Zeile. Der Typ daneben prüft, ob ein getauschtes noch passt. */
import { baueAlien, baueJagdgesten, type Alien, type Jagdgesten } from '../../modelle/alien';
import { baueMensch, type Menschauftrag, type Menschfigur } from '../../modelle/mensch';
import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { baueGlas, type Glasmodell } from './glas';
import { baueHaus, type Hausmodell } from './haus';
import { baueTisch } from './tisch';

export type { Alien, Glasmodell, Hausmodell, Jagdgesten, Menschfigur };

export const JAGDMODELLE: {
  haus: (a: Bauart) => Hausmodell;
  tisch: (a: Bauart) => Modell;
  glas: (a: Bauart) => Glasmodell;
  mensch: (a: Menschauftrag) => Menschfigur;
  alien: (a: Bauart) => Alien;
  gesten: (a: Alien) => Jagdgesten;
} = {
  haus: baueHaus,
  tisch: baueTisch,
  glas: baueGlas,
  mensch: baueMensch,
  alien: baueAlien,
  gesten: baueJagdgesten,
};

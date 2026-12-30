/** Welche Modelle die Fangjagd benutzt, je Modell eine Zeile. Der Typ daneben prüft, ob ein getauschtes noch passt. */
import { baueAlien, baueJagdgesten, type Alien, type Jagdgesten, type Schweben } from '../../modelle/alien';
import { baueMensch, type Menschauftrag, type Menschfigur } from '../../modelle/mensch';
import type { Bauart } from '../../modelle/schnittstellen';
import { baueDinge, type Dingmodell } from './dinge';
import { baueFlitzer, type Flitzermodell } from './flitzer';
import { baueHaus, type Hausmodell } from './haus';
import { baueRohre, type Rohrmodell } from './rohrbau';
import { baueSpuren, type Spurenmodell } from './spuren';
import { baueTunnel, type Tunnelmodell } from './tunnelbau';
import { baueWirkung, type Wirkungsmodell } from './wirkung';

export type { Alien, Dingmodell, Flitzermodell, Hausmodell, Jagdgesten, Menschfigur, Rohrmodell, Spurenmodell, Tunnelmodell, Wirkungsmodell };

export const JAGDMODELLE: {
  haus: (a: Bauart) => Hausmodell;
  dinge: (a: Bauart) => Dingmodell;
  spuren: () => Spurenmodell;
  mensch: (a: Menschauftrag) => Menschfigur;
  alien: (a: Bauart & { nr?: number }) => Alien;
  gesten: (a: Alien, schweben?: Schweben) => Jagdgesten;
  wirkung: (a: Bauart) => Wirkungsmodell;
  tunnel: (a: Bauart) => Tunnelmodell;
  rohre: () => Rohrmodell;
  flitzer: (a: Bauart) => Flitzermodell;
} = {
  haus: baueHaus,
  dinge: baueDinge,
  spuren: baueSpuren,
  mensch: baueMensch,
  alien: baueAlien,
  gesten: baueJagdgesten,
  wirkung: baueWirkung,
  tunnel: baueTunnel,
  rohre: baueRohre,
  flitzer: baueFlitzer,
};

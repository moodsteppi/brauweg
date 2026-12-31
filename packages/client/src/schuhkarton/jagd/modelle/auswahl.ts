/** Welche Modelle die Fangjagd benutzt, je Modell eine Zeile. Der Typ daneben prüft, ob ein getauschtes noch passt. */
import { baueAlien, baueJagdgesten, type Alien, type Jagdgesten, type Schweben } from '../../modelle/alien';
import { baueMensch, type Menschauftrag, type Menschfigur } from '../../modelle/mensch';
import type { Bauart } from '../../modelle/schnittstellen';
import { baueDinge, type Dingmodell } from './dinge';
import { baueFlitzer, type Flitzermodell } from './flitzer';
import { baueRequisiten, type Requisiten } from './flucht/requisiten';
import { baueHaus, type Hausmodell } from './haus';
import { baueRohre, type Rohrmodell } from './rohrbau';
import { baueSpuren, type Spurenmodell } from './spuren';
import { baueStadt, type Stadtmodell } from './stadt';
import { baueTerrarium, type Terrariummodell } from './terrarium';
import { baueTunnel, type Tunnelmodell } from './tunnelbau';
import { baueWaffen, type Waffenmodell } from './waffen';
import { baueAmeisen, type Ameisenmodell } from './wildgarten/ameisen';
import { baueWirkung, type Wirkungsmodell } from './wirkung';

export type { Alien, Ameisenmodell, Dingmodell, Flitzermodell, Hausmodell, Jagdgesten, Menschfigur, Requisiten, Rohrmodell, Spurenmodell, Stadtmodell, Terrariummodell, Tunnelmodell, Waffenmodell, Wirkungsmodell };

export const JAGDMODELLE: {
  haus: (a: Bauart) => Hausmodell;
  dinge: (a: Bauart) => Dingmodell;
  spuren: () => Spurenmodell;
  mensch: (a: Menschauftrag) => Menschfigur;
  alien: (a: Bauart & { nr?: number }) => Alien;
  gesten: (a: Alien, schweben?: Schweben) => Jagdgesten;
  wirkung: (a: Bauart) => Wirkungsmodell;
  tunnel: (a: Bauart) => Tunnelmodell;
  rohre: (a: Bauart) => Rohrmodell;
  stadt: (a: Bauart) => Stadtmodell;
  flitzer: (a: Bauart) => Flitzermodell;
  requisiten: (a: Bauart) => Requisiten;
  waffen: (a: Bauart) => Waffenmodell;
  terrarium: (a: Bauart) => Terrariummodell;
  ameisen: (a: Bauart) => Ameisenmodell;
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
  stadt: baueStadt,
  flitzer: baueFlitzer,
  requisiten: baueRequisiten,
  waffen: baueWaffen,
  terrarium: baueTerrarium,
  ameisen: baueAmeisen,
};

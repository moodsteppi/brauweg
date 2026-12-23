/**
 * Welche Modelle die Fangjagd benutzt, je Modell eine Zeile. Kommt ein neues dazu, wird hier genau eine getauscht; der Typ
 * daneben prüft, ob es passt. Fehlt eines noch, steht dort `kasten(…)`, ein schlichter Quader.
 */
import type { ComponentType } from 'react';
import { BoxGeometry, Group, Mesh, MeshToonMaterial } from 'three';

import type { Aktion, PflichtSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueAlien, baueJagdgesten, SITZ_ARENA, type Alien, type Jagdgesten } from '../../modelle/alien';
import { baueMensch, type Menschauftrag, type Menschfigur } from '../../modelle/mensch';
import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { baueArena, type Arenamodell } from './arena';
import { baueBauwerk, type BauwerkArt, type Bauwerkmodell, type Bauwerkwunsch } from './bauwerke';
import { baueGlas, type Glasmodell } from './glas';
import { baueNachschub, type Nachschubmodell } from './nachschub';
import { baueTeile, type Teilemodell } from './teile';
import { baueTisch } from './tisch';

export type { Alien, Arenamodell, Bauwerkmodell, Glasmodell, Jagdgesten, Menschfigur, Nachschubmodell, Teilemodell };

/**
 * Was die Minispiele des Alien bekommen (Aufgabe 19). Die Oberfläche legt das Bauteil über die Szene und gibt ihm jede
 * Sicht; darunter hält die Pflichtblende die Arena verborgen, bis wieder ein frisches Bild da ist.
 */
export interface Minispielvorgabe { pflicht: PflichtSicht | null; zeit: number; tu: (a: Extract<Aktion, { art: 'spiel' }>) => void }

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
  /** `null` = noch keines da: Die Fläche bleibt leer. */
  minispiel: ComponentType<Minispielvorgabe> | null;
} = {
  arena: baueArena,
  tisch: baueTisch,
  nachschub: baueNachschub,
  teile: baueTeile,
  bauwerk: baueBauwerk,
  glas: baueGlas,
  mensch: baueMensch,
  alien: (a) => baueAlien({ ...a, sitz: SITZ_ARENA }),
  gesten: baueJagdgesten,
  minispiel: null,
};

/** Platzhalter für ein Modell, das es noch nicht gibt: ein Quader in den Maßen, die der Regelkern kennt. */
export function kasten(b: number, h: number, t: number, farbe = '#cda06c'): Modell & { gruppe: Group } {
  const form = new BoxGeometry(b, h, t).translate(0, h / 2, 0), stoff = new MeshToonMaterial({ color: farbe }), gruppe = new Group();
  gruppe.add(new Mesh(form, stoff));
  return { gruppe, aktualisieren: () => undefined, entsorgen: () => { form.dispose(); stoff.dispose(); } };
}

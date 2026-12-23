/**
 * Der Vertrag zwischen der Szene und den Modellen. Welche Datei ein Modell liefert, steht allein in
 * auswahl.ts.
 *
 * Für alle gilt: 1 Einheit = 1 Hausmeter, y nach oben, Maße aus @brauweg/schuhkarton-kern (haus.ts und
 * werte.ts). `aktualisieren` läuft in jedem Bild mit dt in Sekunden. `entsorgen` gibt Geometrien,
 * Materialien und Texturen frei; aus der Szene nimmt der Aufrufer die Gruppe selbst.
 *
 * Funktionen stehen als Felder und nicht als Methoden hier: Nur dann meldet tsc ein Modell, das zum
 * Beispiel `null` nicht annimmt.
 */
import type { Object3D } from 'three';

import type { AlienStimmung, MenschId, MenschZustand, MoebelArt, MoebelZustand, Punkt3, Wand, Zeichen, Zimmer } from '@brauweg/schuhkarton-kern/typen';

export type Guete = 'hoch' | 'niedrig';
export interface Bauart { guete: Guete }

export interface Modell {
  gruppe: Object3D;
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

/** Ursprung in der linken hinteren Ecke von Zimmer 1, auf Tischhöhe; der Boden innen liegt auf 0,2. */
export interface Hausmodell extends Modell {
  /** So viele Zimmer stehen offen, von links gezählt. Die rechte Außenwand wandert mit. */
  zimmerZeigen: (zimmer: Zimmer) => void;
  /** 0 = steht, 1 = ganz abgehoben. */
  wandHeben: (wand: Wand, anteil: number) => void;
  /** 0 = Nacht, 1 = Tag. */
  tageslicht: (anteil: number) => void;
  /** −1 bis 1, Neigung nach links oder rechts. */
  kippen: (neigung: number) => void;
  /**
   * Freiwillig: aus wessen Augen man zuschaut. Beim Alien soll die Vorderwand den Blick in die Zimmer
   * nicht versperren, von innen und vom Tisch aus soll sie zu sehen sein.
   */
  ansicht?: (rolle: 'alien' | 'mensch') => void;
}

/** Ursprung wie beim Haus, Oberfläche auf Höhe 0. */
export interface Tischmodell extends Modell {
  tageslicht: (anteil: number) => void;
  /** Muss DECKUNG aus dem Kern entsprechen, sonst rennt man gegen Unsichtbares. x und z sind die Mitte. */
  deckung: readonly { x: number; z: number; b: number; t: number; h: number }[];
}

/** Ursprung in der Mitte der Unterkante, ohne Drehung: b entlang x, t entlang z. */
export interface Moebelmodell extends Modell {
  masse: { b: number; t: number; h: number };
  zustand: (name: MoebelZustand) => void;
}
/** Möbel des Kerns und die beiden Fluchtwege, die wie Möbel gebaut sind, im Kern aber keine sind. */
export type Modellart = MoebelArt | 'bodenloch' | 'turmseil';

/** Ursprung zwischen den Füßen, Blick nach +z. */
export interface Menschmodell extends Modell {
  /** `tempo` in Metern je Sekunde, für die Schrittfolge. */
  zustand: (name: MenschZustand, tempo: number) => void;
  /** Hängt das Objekt vor die Figur; `null` lässt es los, die Szene stellt es danach selbst ab. */
  tragen: (objekt: Object3D | null) => void;
  /** `null`, sobald das Zeichen vorbei ist. */
  zeichen: (name: Zeichen | null) => void;
}

/**
 * Sitzt bei großem z hinter dem Haus, Kopf ab etwa z = 9. Alle Punkte kommen in Weltmaßen; die Szene
 * dreht die Gruppe um das Haus, wenn das Alien es dreht.
 */
export interface Alienmodell extends Modell {
  blick: (ziel: Punkt3) => void;
  /** `null` legt die Hand auf den Tisch zurück. griff 0 = offen, 1 = zu. */
  hand: (ziel: Punkt3 | null, griff: number) => void;
  halten: (objekt: Object3D | null) => void;
  stimmung: (name: AlienStimmung) => void;
  lampe: (an: boolean) => void;
  /** Freiwillig: 0 = Nacht, 1 = Tag. Nachts muss es zu erkennen sein, ohne dass die Szene heller wird. */
  tageslicht?: (anteil: number) => void;
}

export type BaueHaus = (a: Bauart) => Hausmodell;
export type BaueTisch = (a: Bauart) => Tischmodell;
export type BaueMoebel = (art: Modellart, a: Bauart) => Moebelmodell;
export type BaueMensch = (a: Bauart & { farbe: MenschId }) => Menschmodell;
export type BaueAlien = (a: Bauart) => Alienmodell;
export type BaueBecher = (a: Bauart) => Modell;

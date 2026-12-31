/** Was der Rahmen (Terrariumspiel.tsx) jeder der drei Aufgaben gibt. */
import type { Knackaufgabe, KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Knackbild, Regung, Sammelzug } from '../knackspiel/knackbuch';
import type { Ort } from '../minispiele/Buehne';
import type { Ruf } from '../oberflaeche/Patzer';

export interface Tisch<A extends Knackaufgabe = Knackaufgabe> {
  /** Wie es genau jetzt steht, samt allem, was der Server noch nicht weiß. */
  bild(): Knackbild<A>;
  zeit(): number;
  /** Zählt ein Zug jetzt? */
  frei(): boolean;
  /** Ein Zug, der sofort hinausgeht. */
  tu(zug: KnackZug): Regung;
  /** Ein Stück Weg, das mit dem nächsten Takt hinausgeht. */
  sammle(zug: Sammelzug): Regung;
  /** So oft ging es hier schon daneben: Ändert sich die Zahl, steht alles wieder am Anfang. */
  fehler(): number;
  /** Wohin Pfeile, Steuerkreuz oder Stick zeigen, Länge höchstens 1. */
  richtung(): Ort & { stick: boolean };
  /** Wie nah man gerade daran ist, dass man es hört, 0 bis 1, und was dann dasteht. In jedem Bild. */
  laut(k: number, ruf: Ruf): void;
}
export interface Aufgabenteil<A extends Knackaufgabe> { aufgabe: A; tisch: Tisch<A> }

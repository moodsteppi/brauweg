/** Aufgaben und Züge der fünf Spiele Kippkasten, Echo, Halbieren, Schatten und Käfer. Über typen.ts gehören sie zu Knackaufgabe und KnackZug. */
import type { Seite, Stelle } from '../typen.js';

/** Eine Lage im Kästchen: in welchem Fach der Schlüssel liegt, und wie viele Vierteldrehungen es schon hinter sich hat, rechtsherum gezählt. */
export interface Kipplage { fach: number; dreh: number }
/**
 * Ein Kästchen, in dem der Schlüssel dorthin fällt, wo gerade unten ist. Die Fächer zählen zeilenweise von oben links, so wie es ungedreht daläge. Wände: `quer` unter
 * diesen Fächern, `hoch` rechts von ihnen. `loch`: Hier geht es hinaus, `nach` nennt die Seite als Zahl der Drehungen, nach denen sie unten ist.
 */
export interface KippAufgabe {
  art: 'kippkasten'; quer: number[]; hoch: number[]; schleim: number[]; loch: { fach: number; nach: number };
  anfang: Kipplage; fach: number; dreh: number;
  /** Hier blieb er zuletzt kleben, bis zur nächsten Drehung. */
  klebt: Kipplage | null;
  /** Er fällt gerade hinaus und ist dann unten. */
  rausUm: number | null; raus: boolean;
}

export type Schritt = 'links' | 'rechts' | 'hoch' | 'runter';
/** Ein Feld von oben, zeilenweise; `boden`: Darauf kann man stehen. Alles andere sind Nummern dieser Felder. */
export interface EchoAufgabe {
  art: 'echo'; boden: boolean[]; anfang: number; platte: number; tuer: number; schluessel: number;
  ort: number;
  /** Der eigene Weg bis zur Platte, mit dem Anfang. Ihn geht danach das Echo. */
  weg: number[];
  /** So viele Schritte ist das Echo schon gegangen; null: Es gibt noch keines. */
  echo: number | null;
  /** Bis dahin läuft die Zeit zurück. */
  spultBis: number; da: boolean;
}

/** Ein Schnitt, wie er gewertet wurde: seine Linie, und wie viel Prozent auf die linke Schale kamen. */
export interface Schnitt { strich: [Stelle, Stelle]; links: number; um: number; gut: boolean }
/** Kleckse, einer nach dem anderen mit einem Strich zu halbieren: jeder ein Vieleck. */
export interface HalbierAufgabe {
  art: 'halbieren'; kleckse: Stelle[][]; geteilt: number; schnitt: Schnitt | null;
  /** Bis dahin liegen die Hälften auf der Waage. */
  ruhtBis: number; offen: boolean;
}

export type Schattending = 'gabel' | 'knopf' | 'loeffel' | 'fingerhut';
/** Dinge vor einer Lampe. `ort`: wo ihr Fuß auf dem Tisch steht; `ziel`: Dort passt ihr Schatten in den Umriss. */
export interface SchattenAufgabe { art: 'schatten'; dinge: { art: Schattending; ort: Stelle; ziel: Stelle }[]; drinSeit: number | null; offen: boolean }

/** Feilen, solange der Käfer schnarcht. Gerechnet wird in festen Schritten seit `seit`, damit Gerät und Server dasselbe herausbekommen: `schritt` ist der letzte, den es schon gibt. */
export interface KaeferAufgabe {
  art: 'kaefer'; seit: number; schritt: number;
  /** Schnarcher und Pause im Wechsel, in Schritten; danach geht es von vorn los. */
  dauern: number[];
  /** Der wievielte Abschnitt läuft (gerade: Er schnarcht), und mit welchem Schritt er endet. */
  abschnitt: number; bis: number;
  feilt: boolean;
  /** So lange ist schon gefeilt, und so lange war es, als dieser Schnarcher anfing. */
  gefeilt: number; davor: number;
}

export type KnackaufgabeMehr = KippAufgabe | EchoAufgabe | HalbierAufgabe | SchattenAufgabe | KaeferAufgabe;
export type KnackZugMehr =
  /** null: nur nachsehen, ob er schon draußen ist. */
  | { spiel: 'kippkasten'; dreh: Seite | null }
  | { spiel: 'echo'; hin: Schritt }
  /** Der Strich von einem Ende zum anderen; geschnitten wird auf der ganzen Geraden. null: nur nachsehen. */
  | { spiel: 'halbieren'; strich: [Stelle, Stelle] | null }
  /** Wie beim Knoten: immer der ganze Ort, nicht das Stück seit eben. */
  | { spiel: 'schatten'; nr: number; ort: Stelle }
  | { spiel: 'kaefer'; feilt: boolean };

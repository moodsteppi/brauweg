/**
 * Die kurzen Spiele der Menschen hinter einem gemeinsamen Vertrag. Der Server stellt die Aufgabe und entscheidet jeden Zug; das Gerät rechnet
 * mit denselben Funktionen voraus und zeigt damit alles sofort (knackbuch.ts im Client).
 *
 * Ein Spiel kennt nur seine Aufgabe. Zugnummer, Sperre nach einem Fehler, Fortschritt am Riegel, Lärm und alle Ereignisse führt knacken.ts für
 * alle gleich. Ein neues Spiel: KnackArt, Aufgabe und Zug in typen.ts, Zahlen in werte.ts (KNACK, KNACKSPIELE), der Zug in protokoll.ts, das
 * Runden in sicht.ts, wie ein Bot es spielt in bots/knacker.ts, und eine Datei hier. Es darf keinem anderen in der Mechanik gleichen, auch
 * nicht denen des Alien (spiele/): Dieselbe Bewegung mit neuem Bild ist kein neues Spiel.
 * Die drei am Terrarium (TERRARIUMSPIELE) kommen nur dort vor. Sie gehen auf Genauigkeit, nicht auf Tempo, und stellen sich nach jedem Fehler selbst an den Anfang.
 */
import type { Knackaufgabe, KnackArt, KnackZug } from '../typen.js';
import { KNACK, KNACKEN } from '../werte.js';
import { GIESSEN } from '../fensterplatz.js';
import { draht } from './draht.js';
import { echo } from './echo.js';
import { giessen } from './giessen.js';
import { halbieren } from './halbieren.js';
import { kaefer } from './kaefer.js';
import { kippkasten } from './kippkasten.js';
import { gloeckchen } from './gloeckchen.js';
import { haken } from './haken.js';
import { knoten } from './knoten.js';
import { kurbeln } from './kurbeln.js';
import { latten } from './latten.js';
import { marken } from './marken.js';
import { merken } from './merken.js';
import { schatten } from './schatten.js';
import { schloss } from './schloss.js';
import { schnitt } from './schnitt.js';
import { trennen } from './trennen.js';
import { tresor } from './tresor.js';
import { welle } from './welle.js';
import { wippe } from './wippe.js';
import { wischen } from './wischen.js';

/** gut: etwas geschafft, das man hört · weiter: angenommen, noch nichts geschafft · falsch: Fehler, es scheppert und sperrt kurz · nichts: ohne Wirkung, auch nicht zu hören · laut: Das Alien kann es hören, aber man spielt weiter. */
export type Knackurteil = 'gut' | 'weiter' | 'falsch' | 'nichts' | 'laut';

export interface Knackspiel<A, Z> {
  /** Eine neue Aufgabe, vollständig: Danach wird nichts mehr gewürfelt, sonst könnte das Gerät nicht vorausrechnen. */
  neu(zufall: () => number, zeit: number): A;
  /** Prüft einen Zug und schreibt ihn in die Aufgabe. `um`: wann der Finger kam, von knacken.ts schon auf das Erlaubte begrenzt. */
  zug(aufgabe: A, zug: Z, um: number): Knackurteil;
  /** Was bis zu dieser Zeit ohne Zug geschieht. Nur, wo etwas von allein weitergeht. */
  schritt?(aufgabe: A, zeit: number): Knackurteil;
  /** Wie viel geschafft ist, 0 bis 1. Zählt auch halb in den Riegel: Zu zweit geht es schneller. */
  anteil(aufgabe: A): number;
}

type Alle = { [S in KnackArt]: Knackspiel<Extract<Knackaufgabe, { art: S }>, Extract<KnackZug, { spiel: S }>> };
const ALLE: Alle = { schloss, wischen, latten, draht, tresor, merken, wippe, trennen, knoten, welle, kippkasten, echo, halbieren, schatten, kaefer, giessen, kurbeln, marken, schnitt, haken, gloeckchen };
/** Die Aufgabe trägt ihr Spiel im Feld `art`; welches es ist, weiß der Übersetzer hier nicht mehr. */
const spielFuer = (art: KnackArt): Knackspiel<Knackaufgabe, KnackZug> => ALLE[art] as unknown as Knackspiel<Knackaufgabe, KnackZug>;

export const neueKnackaufgabe = (art: KnackArt, zufall: () => number, zeit: number): Knackaufgabe => spielFuer(art).neu(zufall, zeit);
/** Ein Zug für ein anderes Spiel ist ein Nachzügler und kein Fehler. */
export const knackZug = (a: Knackaufgabe, zug: KnackZug, um: number): Knackurteil => (a.art === zug.spiel && anteil(a) < 1 ? spielFuer(a.art).zug(a, zug, um) : 'nichts');
export const knackSchritt = (a: Knackaufgabe, zeit: number): Knackurteil => (anteil(a) < 1 ? spielFuer(a.art).schritt?.(a, zeit) ?? 'nichts' : 'nichts');
export const anteil = (a: Knackaufgabe): number => spielFuer(a.art).anteil(a);
/** Wann ein Fehler geschah: mit dem Zug. Nur der Schlüssel fällt der Käfer erwacht und der Topf läuft über auch zwischen zwei Zügen, und Haken und Glöckchen gehen dann auch daneben; wann, steht in der Aufgabe. */
export const fehlerZeit = (a: Knackaufgabe, um: number): number => ('patzerUm' in a ? a.patzerUm : a.art === 'wippe' || a.art === 'kaefer' ? a.seit + a.schritt / KNACK[a.art].jeSekunde - KNACKEN.sperre : a.art === 'giessen' ? a.seit + a.schritt / GIESSEN.jeSekunde - KNACKEN.sperre : um);

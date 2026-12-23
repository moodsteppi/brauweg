/**
 * Was das Alien sehen KANN.
 *
 * Aufgabe: In jedem Takt den scharfen Bereich und die verdeckten Figuren bestimmen. Die eigene Hand über dem
 * Haus verkleinert den scharfen Bereich, nachts gilt der Kegel der Taschenlampe, Vorhang, Schrank und Decke
 * versperren die Sicht. Mit angehobener Wand oder gedrehtem Haus sieht das Alien von der anderen Seite.
 *
 * Liest: alien.blick (folgt schon dem Ziel), hand, waende, drehung, wachBis; welt.moebel.
 * Schreibt: alien.scharfRadius, alien.stimmung, Mensch.verdeckt (für JEDE Figur neu, auch wieder falsch).
 * Hilfen: sichtFrei, umfeldFuer in haus.ts. Zahlen: ALIEN.scharfTag, ALIEN.scharfLampe.
 * Nicht hier: das Weglassen selbst. Was daraus für die Leitung folgt, entscheidet allein sicht.ts.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const alienBlick: RegelteilFabrik = () => ({
  name: 'alien-blick',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});

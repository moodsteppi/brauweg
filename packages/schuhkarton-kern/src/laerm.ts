/**
 * Lärm sammeln und das Alien wecken.
 *
 * Aufgabe: Neue Geräusche dieses Takts in den Pegel rechnen, den Pegel abklingen lassen, nachts bei 1 das
 * Alien wecken: Es ist ALIEN.wachDauer Sekunden wach, mit Taschenlampe und Blick zum lauten Zimmer.
 *
 * Liest: welt.laerm.geraeusche (Einträge mit um === welt.zeit sind neu; runde.ts trägt ein und wirft nach
 *   LAERM.merken Sekunden weg), welt.moebel (laufender Fernseher schluckt Geräusche in seinem Zimmer).
 * Schreibt: welt.laerm.pegel (0 bis 1), welt.alien.wachBis, welt.alien.blickZiel beim Wecken.
 * Meldet: geweckt mit dem Zimmer, nie mit dem Ort. Zahlen: LAERM, ALIEN.wachDauer.
 * Nicht hier: Geräusche erzeugen (jeder Teil selbst über k.geraeusch) und die Lampe zeichnen (Client).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const laerm: RegelteilFabrik = () => ({
  name: 'laerm',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});

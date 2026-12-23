/**
 * Prüfen: ein Möbel anheben und nachsehen.
 *
 * Aufgabe: k.zahlen.pruefungenJeTag Mal am Tag hebt das Alien ein Möbel an. Darunter ein Tunnel: Er ist
 * entdeckt und zu. Darin eine versteckte Figur: Sie kommt zum Vorschein. Nichts gefunden: ein Herz weniger und
 * die Menschen sind beleidigt.
 *
 * Aktion: { art: 'pruefen', moebel }; nur tags, wach, mit freier Hand und Rest an Prüfungen.
 * Auslöser: welt.uhr.frisch bei Phase 'tag' setzt pruefungenHeute zurück; Ablauf von ALIEN.pruefenDauer wertet aus.
 * Schreibt: alien.pruefungenHeute, alien.prueft, Tunnel.entdeckt/zu, Mensch.versteckIn, zustand 'beleidigt'.
 * Meldet: geprueft, tunnelEntdeckt; Herzen über herzAendern(k, -1). Zahlen: ALIEN.pruefenDauer.
 * Nicht hier: die Kiste schütteln (paket.ts).
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const pruefen: RegelteilFabrik = () => ({
  name: 'pruefen',
  start(_k: Kontext): void {},
  schritt(_k: Kontext, _dt: number): void {},
  handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: Kontext): Teilsicht | null { return null; },
});

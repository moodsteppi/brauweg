/**
 * Baustellen: setzen, Teile einlegen, zusammen fertig bauen.
 *
 * NOCH LEER (Aufgabe Bauen). Aufgabe: aus dem Geistbild eine Baustelle machen, Teile annehmen und, sobald alle da sind,
 *   mit gehaltenem Knopf ein Bauwerk daraus werden lassen.
 *
 * Aktionen: { art: 'bauen', bauwerk, ort } setzt eine Baustelle. Der Ort kommt vom Gerät: passt() aus arena.ts muss ihn
 *   mit allen Bauwerken und Baustellen als `belegt` bestätigen, dazu Reichweite und Höchstzahl. { art: 'tun', an: true }
 *   legt ein, was die Baustelle braucht, sonst baut es mit: tutAn = { art: 'baustelle', id }, zustand 'baut'.
 * Schreibt: baustellen, bauwerke (nur anlegen), Mensch.tasche/haende/tutAn/zustand. Wer losläuft, dessen zustand setzt die
 *   Bewegung zurück: Ist er nicht mehr 'baut', gehört tutAn gelöscht.
 * Meldet: baustelle, teilEingelegt, bauwerkFertig. Zahlen: BAUEN, BAUWERK.
 */
import type { Aktion, Kontext, RegelteilFabrik, Teilsicht } from './typen.js';

export const bauen: RegelteilFabrik = () => {
  return {
    name: 'bauen',
    start(_k: Kontext): void {},
    schritt(_k: Kontext, _dt: number): void {},
    handeln(_k: Kontext, _sitz: number, _aktion: Aktion): boolean { return false; },
    sicht(_k: Kontext): Teilsicht | null { return null; },
  };
};

/**
 * Welche Modelle das Spiel benutzt. Ist eines fertig, wird hier genau eine Zeile getauscht, zum Beispiel
 * `import { baueAlien } from './alien';`. Die Typen unten prüfen dabei, ob es zum Vertrag passt.
 */
import { baueAlien } from './alien';
import { baueMoebel } from './moebel';
import { baueHaus, baueMensch, baueTisch } from './platzhalter';
import type { BaueAlien, BaueHaus, BaueMensch, BaueMoebel, BaueTisch } from './schnittstellen';

export const MODELLE: { haus: BaueHaus; tisch: BaueTisch; moebel: BaueMoebel; mensch: BaueMensch; alien: BaueAlien } = {
  haus: baueHaus, tisch: baueTisch, moebel: baueMoebel, mensch: baueMensch, alien: baueAlien,
};

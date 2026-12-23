/**
 * Welche Modelle das Spiel benutzt. Ist eines fertig, wird hier genau eine Zeile getauscht, zum Beispiel
 * `import { baueAlien } from './alien';`. Die Typen unten prüfen dabei, ob es zum Vertrag passt.
 */
import { baueAlien } from './alien';
import { baueBecher } from './becher';
import { baueHaus } from './haus';
import { baueMensch } from './mensch';
import { baueMoebel } from './moebel';
import { baueTisch } from './tisch';
import type { BaueAlien, BaueBecher, BaueHaus, BaueMensch, BaueMoebel, BaueTisch } from './schnittstellen';

export const MODELLE: { haus: BaueHaus; tisch: BaueTisch; moebel: BaueMoebel; mensch: BaueMensch; alien: BaueAlien; becher: BaueBecher } = {
  haus: baueHaus, tisch: baueTisch, moebel: baueMoebel, mensch: baueMensch, alien: baueAlien, becher: baueBecher,
};

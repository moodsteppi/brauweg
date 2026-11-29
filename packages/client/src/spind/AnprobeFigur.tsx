import { Ebene } from '../pinguin';
import { LobbyFigur } from '../startseite/LobbyFigur';
import { FUSS, rasterVon, type Emote, type Figur } from '../startseite/lobby';
import { augenVon } from './skin';

/**
 * Die 3D-Figur mit angezogenem Hut und angezogener Brille (Robin, 29.11.2026:
 * „wenn ich die Brille anklicke, müsste er sich oben ja auch die Brille
 * anziehen“).
 *
 * **Eine Brücke, bis es Hüte und Brillen in 3D gibt.** Gelegt werden die
 * gemalten Ebenen des Kleiderschranks (`pinguin.tsx`, Rahmen 240 × 256) —
 * ausgerichtet an den gemessenen Augen der Figur (`AUGEN` in skin.ts):
 *   Brille: die Augen des Rahmens (120, 80; Abstand 38) auf die der Figur.
 *   Hut:    die Kopfbreite des Rahmens (124) auf das 2,65-Fache des
 *           Augenabstands, die Hutkante (y 74) gut zwei Fünftel des
 *           Augenabstands über die Augen — tief genug, dass er die
 *           eingebaute Mütze des Skins weitgehend deckt.
 * Nur im Stand: Bei einem Emote bewegt sich der Kopf, und eine stehende Ebene
 * schwebte dann daneben — dort zeigt die Figur sich ohne.
 */
export function AnprobeFigur({
  figur,
  emote = 'stand',
  hoehe,
  hut,
  brille,
  onFertig,
}: {
  figur: Figur;
  emote?: Emote;
  /** CSS-Höhe wie bei `LobbyFigur`. */
  hoehe: string;
  hut?: string;
  brille?: string;
  onFertig?: () => void;
}): React.JSX.Element {
  const augen = augenVon(figur);
  const zeigen = emote === 'stand' && (hut || brille);
  // Rahmen 240 × 256 → Zelle 384 × 384: verschieben und skalieren.
  const sBrille = augen.abstand / 38;
  const sHut = (2.65 * augen.abstand) / 124;
  const hutKante = augen.y - 0.42 * augen.abstand;
  return (
    <span
      className="sp-anprobe"
      // So breit wie die Zelle der Bewegung: Tanzen, Jubeln und Schneeball
      // sind 1,2 Zellhöhen breit, die Figur steht mittig darin. In einer
      // quadratischen Hülle rutschte sie um 0,1 Höhe nach rechts (Robin:
      // „nach rechts verzogen“).
      style={{
        height: hoehe,
        aspectRatio: String(rasterVon(emote).weite),
        marginBottom: `calc(${hoehe} * ${(FUSS - 1).toFixed(3)})`,
      }}
    >
      <LobbyFigur figur={figur} emote={emote} hoehe={hoehe} onFertig={onFertig} />
      {zeigen && (
        <svg className="sp-anprobe-ebenen" viewBox="0 0 384 384" aria-hidden="true">
          {brille && (
            <g transform={`translate(${augen.x - 120 * sBrille} ${augen.y - 80 * sBrille}) scale(${sBrille})`}>
              <Ebene itemId={brille} />
            </g>
          )}
          {hut && (
            <g transform={`translate(${augen.x - 120 * sHut} ${hutKante - 74 * sHut}) scale(${sHut})`}>
              <Ebene itemId={hut} />
            </g>
          )}
        </svg>
      )}
    </span>
  );
}

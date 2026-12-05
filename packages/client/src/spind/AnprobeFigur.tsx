import { LobbyFigur } from '../startseite/LobbyFigur';
import { FUSS, rasterVon, type Emote, type Figur } from '../startseite/lobby';
import { teileVon } from './skin';

/**
 * Die Figur im Spind und im Profil — der ganze Skin, so wie er gemalt ist.
 *
 * Bis zum 05.12.2026 legte sie gemalte Hüte und Brillen über die Figur, an
 * den Augen ausgerichtet. Auf den gemalten Skins saß das nie sauber (andere
 * Kopfformen, Robin: „so clean wie vorher kriegen wir es nicht hin“), also
 * gibt es seitdem nur noch ganze Skins und Emotes. Der Grundpinguin trägt
 * Kappe, Brille und Münze immer (`teileVon`).
 */
export function AnprobeFigur({
  figur,
  emote = 'stand',
  hoehe,
  onFertig,
}: {
  figur: Figur;
  emote?: Emote;
  /** CSS-Höhe wie bei `LobbyFigur`. */
  hoehe: string;
  onFertig?: () => void;
}): React.JSX.Element {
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
      <LobbyFigur figur={figur} emote={emote} hoehe={hoehe} onFertig={onFertig} teile={teileVon()} />
    </span>
  );
}

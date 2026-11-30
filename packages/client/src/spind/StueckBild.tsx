import type { Slot } from '../api';
import { StueckAllein } from '../pinguin';
import { TEILE, TEIL_STUECK, teilBildVon } from '../startseite/lobby';

/**
 * Bild eines Stücks für Kachel und Platz: die gemalte Ebene des
 * Kleiderschranks — außer bei Kappe, Brille und Münze des neuen
 * Grundpinguins, die es nur als 3D-Render gibt (`teilBildVon`). Ohne diese
 * Weiche bliebe ihre Kachel leer, weil `StueckAllein` sie nicht kennt.
 */
export function StueckBild({ itemId, slot, groesse }: { itemId: string; slot: Slot; groesse: number }): React.JSX.Element {
  const teil = TEILE.find((t) => TEIL_STUECK[t] === itemId);
  if (teil) return <img className="sp-teilbild" src={teilBildVon(teil)} alt="" style={{ height: `${groesse}rem` }} />;
  return <StueckAllein itemId={itemId} slot={slot} groesse={groesse} />;
}

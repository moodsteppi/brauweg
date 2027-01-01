/**
 * Der Terrarienraum: die Tische, darauf drei Becken mit je einer eigenen Welt, ein Aquarium und der Futtertisch, dazu alles an den Wänden. Wände, Boden und Tür baut zimmer.ts, das große Terrarium
 * der Kreatur biosphaere.ts. Hier steht nur, was sich nie bewegt; Fische, Wasser und Glas kommen aus leben.ts.
 */
import type { Haus, Zufall } from '../formen';
import { baueAquarium } from './aquarium';
import { spare } from './bauteile';
import { baueBecken } from './becken';
import { baueEinrichtung } from './einrichtung';
import { baueTische } from './tische';

export function baueTerrarienraum(h: Haus, z: Zufall, fein: boolean): void {
  spare(!fein);
  baueTische(h, fein);
  baueBecken(h, z, fein);
  baueAquarium(h, z, fein);
  baueEinrichtung(h, z, fein);
}
export { Terrarienleben } from './leben';

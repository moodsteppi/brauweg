/**
 * Alien, Menschen und die Kreatur hinter einer Wand oder im Rücken der Kamera werden nicht gezeichnet. Ihre Netze verformen sich, three weiß deshalb
 * nicht, wo sie sind, und malte sie immer: zusammen ein Viertel von allem, was im Durchgang vom Bad zur Garage zu zeichnen war.
 *
 * Sie steht als Erstes in der Szene. three fragt sie dann vor jedem Bild (`LOD.update`), bevor es bei den Figuren ankommt, und mit der Kamera,
 * die dieses Bild macht: Der Spiegel im Bad sieht andere als man selbst.
 */
import { LOD, Vector3, type Camera, type Object3D } from 'three';

import { Blickfeld } from './modelle/raumblick';

export interface Bewacht {
  netze: readonly Object3D[];
  /** Fragt `sieht` nach Kugeln, die zusammen alles umschließen, und liefert, ob eine davon zu sehen ist. */
  da: (sieht: (ort: Vector3, weit: number) => boolean) => boolean;
}

export class Figurenwache extends LOD {
  /** Beim Vorwärmen soll alles einmal gezeichnet werden, auch was niemand sieht. */
  an = true;
  private readonly feld = new Blickfeld();
  private readonly sieht = (ort: Vector3, weit: number): boolean => this.feld.sieht(ort, weit);
  constructor(private readonly wer: () => Iterable<Bewacht>) { super(); this.name = 'figurenwache'; }
  override update(kamera: Camera): void {
    if (!this.an) return;
    this.feld.setze(kamera);
    for (const { netze, da } of this.wer()) { const zeigen = da(this.sieht); for (const n of netze) n.visible = zeigen; }
  }
}

const ort = new Vector3();
/** Eine Kugel um etwas, das aufrecht steht. */
export const umFuesse = (o: Object3D, hoch: number, weit: number): Bewacht['da'] => (sieht) => sieht(ort.setFromMatrixPosition(o.matrixWorld).setY(ort.y + hoch), weit);
/** Um jedes Gelenk eine: Ein Arm reicht weit vom Körper weg. */
export const umGelenke = (gelenke: readonly Object3D[], weit: number): Bewacht['da'] => (sieht) => gelenke.some((g) => sieht(ort.setFromMatrixPosition(g.matrixWorld), weit));

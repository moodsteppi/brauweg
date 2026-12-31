/**
 * Was die Hand auf den Boden zeichnet: ihr Schatten und die Druckwelle beim
 * Wegpusten.
 *
 * Der Handschatten ist Spielinhalt: Ein Mensch im Haus sieht die Hand selbst oft
 * nicht, weil sie über dem Bildrand schwebt. Den Fleck vor seinen Füßen sieht
 * er. Beim Anlauf wird er kleiner und dunkler, bis er mitten im Fangkreis
 * liegt; wie weit die Hand greift, sagt allein der (`szene.ts`). Der echte
 * Schatten der Sonne taugt dafür nicht: Er liegt schräg daneben und wird beim
 * Näherkommen nicht dunkler.
 *
 * Beide stecken in der Umriss-Geometrie und kosten keinen Zeichenaufruf.
 */
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';

import { FARBE, farbe } from './farben';
import { klemme, mische, setzeKnochen, starr, stufe, type Netzbauer } from './netz';
import type { ZeichenUniformen } from './werkstoffe';

/** Halbmesser und Deckkraft: weit oben und beim Zupacken. */
const SCHATTEN = { weit: 1.9, nah: 0.9, blass: 0.26, dunkel: 0.84 } as const;
/** Der Schatten der Faust: Er beginnt klein und wächst, bis er zeigt, wen es umwirft. */
const FAUST = { klein: 1.1, blass: 0.3, dunkel: 0.62 } as const;
/** Ab dieser Höhe über der Fläche ist er ganz blass, darunter wird er auch ohne Anlauf dunkler. */
const HOCH = 4.4;
const WELLE_DAUER = 0.55;
/** Knapp über der Fläche, sonst flimmert er mit dem Boden. */
const HOEHE = 0.035;

export class Bodenzeichen {
  readonly uniformen: ZeichenUniformen = { uSchatten: { value: 0 }, uWelle: { value: 0 } };
  private readonly schatten: Bone;
  private readonly ring: Bone;
  private readonly wellenort = new Vector3();
  private wellenradius = 2.5;
  private wellenzeit = -1;
  /** Stand des letzten Bildes: Im Anlauf wird der Schatten nur kleiner, auch wenn die Hand noch ausholt. */
  private nah = 0;
  private anlauf = 0;

  constructor(netz: Netzbauer, wurzel: Object3D, fein: boolean) {
    // Fester Kern, kurzer weicher Rand: Man soll sehen, wo er aufhört.
    this.schatten = this.flaeche(netz, wurzel, fein ? 32 : 24, 1, [[1, 0], [0.8, 1]], 1);
    // Druckwelle: kräftige Vorderkante, nach innen auslaufend.
    this.ring = this.flaeche(netz, wurzel, fein ? 44 : 32, 2, [[1, 0], [0.96, 1], [0.86, 0.75], [0.55, 0]]);
    this.schatten.name = 'handschatten';
    this.ring.name = 'druckwelle';
    this.weg(this.schatten);
    this.weg(this.ring);
  }

  private flaeche(netz: Netzbauer, wurzel: Object3D, spalten: number, art: number, zeilen: [number, number][], mitte?: number): Bone {
    const k = netz.neuerKnochen(wurzel);
    netz.teil(
      zeilen.map(([r]) =>
        Array.from({ length: spalten }, (_, j) => {
          const a = (j / spalten) * Math.PI * 2;
          return new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
        }),
      ),
      {
        farbe: () => farbe(FARBE.tinte),
        gewicht: () => starr(k.nummer),
        umriss: 0,
        // Der Umriss zeigt Rückseiten: Von oben gesehen muss es also eine sein.
        aussen: new Vector3(0, -1, 0),
        zeichen: (ring) => [art, zeilen[ring]![1]],
      },
      mitte === undefined ? {} : { ende: new Vector3() },
    );
    return k.knochen;
  }

  private weg(k: Bone): void {
    k.matrix.makeScale(0, 0, 0);
    k.matrixWorldNeedsUpdate = true;
  }

  private lege(k: Bone, x: number, y: number, z: number, r: number): void {
    k.matrix.makeScale(r, 1, r).setPosition(x, y + HOEHE, z);
    k.matrixWorldNeedsUpdate = true;
  }

  welle(ort: Vector3, radius: number): void {
    this.wellenort.copy(ort);
    this.wellenradius = radius;
    this.wellenzeit = 0;
  }

  /**
   * `flaeche` ist die Höhe unter der Hand; null = dort liegt nichts, also kein Schatten. `gefahr`: Eine Faust kommt herunter, und so
   * weit reicht ihre Welle.
   */
  aktualisieren(dt: number, hand: Vector3, ziel: Vector3, flaeche: number | null, anlauf: number, gefahr?: number): void {
    if (flaeche === null) {
      this.uniformen.uSchatten.value = 0;
      this.weg(this.schatten);
    } else if (gefahr !== undefined) {
      this.nah = this.anlauf = 0;
      this.uniformen.uSchatten.value = mische(FAUST.blass, FAUST.dunkel, anlauf);
      this.lege(this.schatten, ziel.x, flaeche, ziel.z, mische(FAUST.klein, gefahr, anlauf));
    } else {
      let nah = Math.max(anlauf, 0.75 * stufe(HOCH, 0.6, hand.y - flaeche));
      if (anlauf > 0 && anlauf >= this.anlauf) nah = Math.max(nah, this.nah);
      this.nah = nah;
      this.anlauf = anlauf;
      this.uniformen.uSchatten.value = mische(SCHATTEN.blass, SCHATTEN.dunkel, nah);
      // Im Anlauf steht er schon am Ziel, auch wenn die Hand noch nachzieht: Er soll die Wahrheit sagen.
      const a = klemme(anlauf * 4, 0, 1);
      this.lege(this.schatten, mische(hand.x, ziel.x, a), flaeche, mische(hand.z, ziel.z, a), mische(SCHATTEN.weit, SCHATTEN.nah, nah));
    }
    if (this.wellenzeit < 0) return;
    this.wellenzeit += dt;
    const t = this.wellenzeit / WELLE_DAUER;
    if (t >= 1) {
      this.wellenzeit = -1;
      this.uniformen.uWelle.value = 0;
      this.weg(this.ring);
      return;
    }
    // Schnell hinaus und am Rand stehen bleiben: Der Rand zeigt, wen es trifft.
    this.uniformen.uWelle.value = 0.9 * (1 - t * t);
    const { x, y, z } = this.wellenort;
    this.lege(this.ring, x, y, z, mische(0.5, this.wellenradius, 1 - (1 - t) ** 3));
  }
}

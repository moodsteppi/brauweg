/**
 * Was die Hand auf den Boden zeichnet: ihr Schatten und die Druckwelle beim
 * Klopfen.
 *
 * Der Handschatten ist Spielinhalt: Ein Mensch auf E0 sieht die Hand selbst oft
 * nicht, weil sie über dem Bildrand schwebt. Den Fleck vor seinen Füßen sieht
 * er. Beim Anlauf wird er kleiner und dunkler, bis er genau den Umkreis zeigt,
 * in dem sie zupackt. Der echte Schatten der Sonne taugt dafür nicht: Er
 * liegt schräg daneben und wird beim Näherkommen nicht dunkler.
 *
 * Beide stecken in der Umriss-Geometrie und kosten keinen Zeichenaufruf.
 */
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';

import { FARBE, farbe } from './farben';
import { klemme, mische, setzeKnochen, starr, stufe, type Netzbauer } from './netz';
import type { ZeichenUniformen } from './werkstoffe';

/** Halbmesser und Deckkraft: weit oben und beim Zupacken. */
const SCHATTEN = { weit: 1.9, nah: 0.62, blass: 0.26, dunkel: 0.84 } as const;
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

  /** `flaeche` ist die Höhe unter der Hand; null = dort liegt nichts, also kein Schatten. */
  aktualisieren(dt: number, hand: Vector3, ziel: Vector3, flaeche: number | null, anlauf: number): void {
    if (flaeche === null) {
      this.uniformen.uSchatten.value = 0;
      this.weg(this.schatten);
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

const KNOPF_LIEGT = 1.6;

/**
 * Der Knopf, der bei einem Fehlgriff aus dem Täschchen fällt: ein starres Teil
 * im Netz des Aliens, also ohne eigenen Aufruf. Was die Menschen aufheben
 * können, legt das Spiel hin; das hier ist nur der Fall dorthin.
 */
export class Fundknopf {
  private readonly knochen: Bone;
  private readonly ort = new Vector3();
  private readonly tempo = new Vector3();
  private readonly dreh = new Quaternion();
  private readonly mass = new Vector3();
  private readonly achse = new Vector3(0.6, 0.2, 0.77).normalize();
  private boden = 0;
  private winkel = 0;
  private zeit = -1;
  private liegt = 0;

  constructor(netz: Netzbauer, wurzel: Object3D) {
    const k = netz.neuerKnochen(wurzel);
    this.knochen = k.knochen;
    this.knochen.name = 'fundknopf';
    netz.kugel(k.nummer, new Vector3(), new Vector3(0.3, 0.09, 0.3), [5, 12], { farbe: () => farbe(FARBE.senf), eigenlicht: 0.3 });
    this.weg();
  }

  private weg(): void {
    this.zeit = -1;
    this.knochen.matrix.makeScale(0, 0, 0);
    this.knochen.matrixWorldNeedsUpdate = true;
  }

  fallen(von: Vector3, boden: number): void {
    this.ort.copy(von);
    this.boden = boden + 0.1;
    this.tempo.set(1.1, 2.4, -0.7);
    this.winkel = 0;
    this.liegt = 0;
    this.zeit = 0;
  }

  aktualisieren(dt: number): void {
    if (this.zeit < 0) return;
    this.zeit += dt;
    this.tempo.y -= 22 * dt;
    this.ort.addScaledVector(this.tempo, dt);
    if (this.ort.y < this.boden) {
      this.ort.y = this.boden;
      // Zwei kleine Hüpfer, dann liegt er flach.
      this.tempo.set(this.tempo.x * 0.4, this.tempo.y < -2.5 ? this.tempo.y * -0.35 : 0, this.tempo.z * 0.4);
    }
    const ruht = this.ort.y === this.boden && this.tempo.y === 0;
    if (ruht) this.liegt += dt;
    else this.winkel += 9 * dt;
    if (this.liegt > KNOPF_LIEGT) return this.weg();
    this.dreh.setFromAxisAngle(this.achse, ruht ? 0 : this.winkel);
    setzeKnochen(this.knochen, this.ort, this.dreh, this.mass.setScalar(Math.max(0.001, stufe(KNOPF_LIEGT, KNOPF_LIEGT - 0.25, this.liegt))));
  }
}

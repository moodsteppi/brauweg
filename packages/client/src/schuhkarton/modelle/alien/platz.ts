/**
 * Was man vom Alien erst sieht, wenn es aufsteht: seine Beine und der Stuhl.
 *
 * Beides steckt im Netz des Aliens und kostet keinen Zeichenaufruf. Der Stuhl steht immer da, auch wenn es
 * darauf sitzt: Tauchte er erst beim Aufstehen auf, wäre „der Platz ist leer“ kein leerer Platz, sondern ein
 * neues Möbel.
 */
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';

import { FARBE, farbe } from './farben';
import { setzeKnochen, starr, type Netzbauer } from './netz';
import type { Pflichtbild } from './pflicht';

/** Zimmerboden: 18 unter der Tischplatte. */
export const ZIMMERBODEN = -18.2;
/** Hüfte, vom Körper aus gesehen, und die Beinlänge, in der das Bein gebaut ist. */
const HUEFTE = { x: 3.4, y: -9.5 } as const;
const BEIN = 10;

export class Beine {
  private readonly knochen: Bone[] = [];
  private readonly v = new Vector3();
  private readonly m = new Vector3();
  private readonly q = new Quaternion();
  private readonly quer = new Vector3(1, 0, 0);

  constructor(netz: Netzbauer, wurzel: Object3D) {
    // Halbmesser von der Hüfte zur Sohle; der Fuß ist nach vorn länger.
    const zeilen = [[0, 2.7], [-0.45, 2.2], [-0.84, 1.75], [-0.9, 2.5], [-1, 2.6]] as const;
    for (let s = 0; s < 2; s++) {
      const k = netz.neuerKnochen(wurzel);
      k.knochen.name = 'bein';
      this.knochen.push(k.knochen);
      netz.teil(
        zeilen.map(([y, r], i) => Array.from({ length: 8 }, (_, j) => {
          const w = (j / 8) * Math.PI * 2, c = Math.cos(w), t = Math.sin(w);
          return new Vector3(c * r, y * BEIN, t * r * (i > 2 && t < 0 ? 1.7 : 1));
        })),
        { farbe: (_p, ring) => farbe(ring > 2 ? FARBE.pflaume : FARBE.pflaumeTief), gewicht: () => starr(k.nummer) },
        { ende: new Vector3(0, -BEIN, 0) },
      );
    }
  }

  /** Das Bein reicht immer von der Hüfte bis zum Boden; beim Gehen hebt sich der Fuß, der nach vorn schwingt. */
  aktualisieren(mitteX: number, z: number, b: Pflichtbild): void {
    this.knochen.forEach((k, i) => {
      const s = i ? 1 : -1;
      const hebt = b.steht * Math.max(0, 1 - Math.abs(b.schritt)) * (b.schritt === 0 ? 0 : 1.6) * (i ? 1 : 0.6);
      const lang = Math.max(3, b.y + HUEFTE.y - ZIMMERBODEN - hebt);
      this.q.setFromAxisAngle(this.quer, s * b.schritt * 0.42 * b.steht);
      setzeKnochen(k, this.v.set(mitteX + s * HUEFTE.x, HUEFTE.y, z), this.q, this.m.set(1, lang / BEIN, 1));
    });
  }
}

/** Mitte der Lehne hinter der Sitzmitte. */
const LEHNE = 7.6;

export class Stuhl {
  private readonly knochen: Bone;
  private readonly v = new Vector3();
  private readonly q = new Quaternion();
  private readonly hoch = new Vector3(0, 1, 0);

  constructor(netz: Netzbauer, wurzel: Object3D) {
    const k = netz.neuerKnochen(wurzel);
    this.knochen = k.knochen;
    this.knochen.name = 'stuhl';
    const teil = (ringe: Vector3[][], ton: string) =>
      netz.teil(ringe, { farbe: () => farbe(ton), gewicht: () => starr(k.nummer) }, { anfang: mitte(ringe[0]!), ende: mitte(ringe.at(-1)!) });
    // Pfosten bis zum Boden, oben rund auslaufend.
    for (const s of [-1, 1]) {
      const zeilen = [[ZIMMERBODEN, 0.8], [10.8, 0.95], [12.4, 1.25], [13.4, 0.7]] as const;
      teil(zeilen.map(([y, r]) => Array.from({ length: 6 }, (_, j) => {
        const w = (j / 6) * Math.PI * 2;
        return new Vector3(s * 8.4 + Math.cos(w) * r, y, LEHNE + Math.sin(w) * r);
      })), FARBE.terrakotta);
    }
    // Drei Sprossen, nach hinten gewölbt; die oberste ist breit, die sieht man auch vom Boden der Arena aus.
    for (const [y, h] of [[9.9, 1.7], [5.4, 1.1], [1.4, 1.1]] as const) {
      teil([-8.2, -4, 0, 4, 8.2].map((x) => {
        const z = LEHNE + 0.9 * (1 - (x / 8.2) ** 2), hh = h * (1 + 0.25 * (1 - (x / 8.2) ** 2));
        return [new Vector3(x, y - h, z - 0.4), new Vector3(x, y - h, z + 0.4), new Vector3(x, y + hh, z + 0.4), new Vector3(x, y + hh, z - 0.4)];
      }), FARBE.senf);
    }
    // Sitzfläche. Von der Arena aus verdeckt sie der Tisch, beim Herumfahren mit der Kamera nicht.
    teil([-8.8, 8.8].map((x) => [new Vector3(x, -15, -6), new Vector3(x, -15, 7), new Vector3(x, -13.6, 7), new Vector3(x, -13.6, -6)]), FARBE.senf);
  }

  /** Er steht auf Rollen: Rutscht das Alien am Tisch zur Seite, fährt er mit. */
  aktualisieren(mitteX: number, z: number, b: Pflichtbild): void {
    this.q.setFromAxisAngle(this.hoch, b.stuhlDreh);
    setzeKnochen(this.knochen, this.v.set(mitteX + b.stuhlX, 0, z + b.stuhlZ), this.q);
  }
}

const mitte = (ring: readonly Vector3[]) => ring.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / ring.length);

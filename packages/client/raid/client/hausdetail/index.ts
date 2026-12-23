// Aufgewertete Häuser (Gebiete in gebiet.ts): hält die Wände der geladenen Kacheln und verteilt sie an die Teile (Türen, Fenster,
// Anbauten). Der Shader-Teil hängt über shader.ts direkt im Fassaden-Material.
import * as THREE from 'three';
import type { Haeuser } from '../../../../raid-kern/src/haeuser.ts';
import { DETAIL_AN, teilAn, imDetail, nahRadius } from './gebiet.ts';
import { waendeAus, oeffnungen, type Wand } from './raster.ts';
import { TEIL_NACHT, type Bauer } from './bauer.ts';
import { Nahfeld } from './nahfeld.ts';
import { tuerenTeil } from './tueren.ts';
import { fensterTeil } from './fensterteile.ts';
import { anbautenTeil } from './anbauten.ts';

export interface Person { x: number; y: number; z: number }
export interface TeilUmfeld {
  haeuser: Haeuser;
  /** Geländehöhe draußen in Datenkoordinaten */
  hoehe: (x: number, y: number) => number;
  /** 0 Tag … 1 Nacht */
  nacht: { value: number };
  handy: boolean;
  /** Zustand der Verstecke: haus → vernagelt? (welt.sperre: -2 = frei) */
  vernagelt: (haus: number) => boolean;
  /** Türgeräusch an der Stelle abspielen */
  tuerKlang: (x: number, y: number, auf: boolean) => void;
}
export interface Teil {
  /** eigene bewegte Objekte (Türblätter); feste Teile gehören in wand() */
  readonly gruppe?: THREE.Object3D;
  /** feste Teile einer Wand in den gemeinsamen Bauer legen (läuft einmal je Wand, wenn sie in die Nähe kommt) */
  wand?(w: Wand, b: Bauer): void;
  /** f = alle Felder der Kachel: darin stecken auch schon gebackene Teile an normalen Häusern (Balkone, Traufgesimse, Rohre) */
  kachelNeu?(name: string, waende: Wand[], f?: Record<string, ArrayLike<number>>): void;
  kachelWeg?(name: string): void;
  /** je Bild; (x, y) = Kamera, personen = alle sichtbaren Spieler und Zombies in der Nähe */
  aktualisieren?(dt: number, x: number, y: number, personen: readonly Person[]): void;
}

export class Hausdetail {
  readonly gruppe = new THREE.Group();
  private teile: Teil[] = [];
  private nahfeld: Nahfeld;
  /** Fassaden-Programm mit Textur und Fenstertiefe; am Handy zu teuer, dort bleiben nur Türen und Anbauten */
  readonly shader: boolean;

  constructor(private u: TeilUmfeld) {
    this.shader = DETAIL_AN && !u.handy;
    this.gruppe.name = 'hausdetail'; TEIL_NACHT.wert = u.nacht;
    for (const t of [teilAn('tueren') && tuerenTeil(u), teilAn('fenster') && fensterTeil(u), teilAn('anbauten') && anbautenTeil(u)])
      if (t) { this.teile.push(t); if (t.gruppe) this.gruppe.add(t.gruppe); }
    const pruef = typeof location !== 'undefined' && new URLSearchParams(location.search).has('detailraster'); // Prüfbild: rote Rahmen um jede Öffnung
    this.nahfeld = new Nahfeld((x, y) => nahRadius(x, y, u.handy), (w, b) => {
      for (const t of this.teile) t.wand?.(w, b);
      if (pruef) for (const o of oeffnungen(w)) for (const [a, c, e, g] of [[-1, 1, 0, 0], [-1, 1, 1, 1], [-1, -1, 0, 1], [1, 1, 0, 1]]) b.quader(w, o.u + a * o.b / 2 - 0.02, o.u + c * o.b / 2 + 0.02, o.v + e * o.h - 0.02, o.v + g * o.h + 0.02, 0, 0.04, o.art === 'fenster' ? [1, 0, 0] : [0, 0, 1]);
    }, !u.handy);
    this.gruppe.add(this.nahfeld.gruppe);
  }

  /** neue Kachel: je Dreieck, ob es zum aufgewerteten Gebiet gehört, und je Ecke die Lage der echten Haustüren in der Wand
   *  (u erste Tür, u zweite Tür, halbe Breite, Höhe; Höhe 0 = keine) */
  kachelNeu(name: string, f: Record<string, ArrayLike<number>>): { dreieck: Int32Array; loch: Float32Array } | null {
    if (!DETAIL_AN) return null;
    const { waende, dreieckWand } = waendeAus(f);
    if (!waende.length) return null;
    const hs = this.u.haeuser;
    for (const w of waende) for (const h of hs.nahe(w.x0 + w.ux * w.L / 2, w.y0 + w.uy * w.L / 2, w.L / 2 + 8)) {
      const t = hs.tuerVon(h), dx = t.x - w.x0, dy = t.y - w.y0, u = dx * w.ux + dy * w.uy;
      if (Math.abs(dx * w.nx + dy * w.ny) > 0.12 || u < -0.1 || u > w.L + 0.1 || Math.abs(t.nx * w.nx + t.ny * w.ny) < 0.98 || Math.abs(hs.boden[h] - w.z0) > 1.5) continue;
      if (!w.tueren.some((q) => q.haus === h)) w.tueren.push({ haus: h, u, hb: t.hb, h: hs.tuerH[h] + hs.boden[h] - w.z0 });
    }
    const loch = new Float32Array((f.wpos.length / 3) * 4);
    for (let d = 0; d < dreieckWand.length; d++) {
      const w = waende[dreieckWand[d]]; if (!w?.tueren.length) continue;
      const [a, b] = w.tueren;
      for (let k = 0; k < 3; k++) loch.set([a.u, (b ?? a).u, a.hb, a.h], f.widx[d * 3 + k] * 4);
    }
    this.nahfeld.kachelNeu(name, waende);
    for (const t of this.teile) t.kachelNeu?.(name, waende, f);
    return { dreieck: dreieckWand, loch };
  }
  kachelWeg(name: string) { this.nahfeld.kachelWeg(name); for (const t of this.teile) t.kachelWeg?.(name); }

  aktualisieren(dt: number, x: number, y: number, personen: readonly Person[]) {
    this.nahfeld.aktualisieren(x, y);
    for (const t of this.teile) t.aktualisieren?.(dt, x, y, personen);
  }
}
export { imDetail };

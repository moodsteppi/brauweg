// Feste Teile an den Wänden, nur in der Nähe der Kamera: 40-m-Felder, höchstens eins gleichzeitig im Bau, je Feld ein Mesh für alle Teile.
import * as THREE from 'three';
import { Bauer, teilMaterial } from './bauer.ts';
import type { Wand } from './raster.ts';

const FELD = 40;
interface Feld { waende: Map<string, Wand[]>; x: number; y: number; radius: number; mesh?: THREE.Mesh; gebaut: boolean }
export class Nahfeld {
  readonly gruppe = new THREE.Group();
  private felder = new Map<string, Feld>();
  constructor(private radius: (x: number, y: number) => number, private baue: (w: Wand, b: Bauer) => void, private schatten: boolean) {
    this.gruppe.name = 'hausdetail-nahfeld';
    // Ein entartetes Dreieck, damit der Ladebildschirm das gemeinsame Material mit übersetzt: Man landet oft weit weg vom Brauweg,
    // und beim ersten Haus in der Nähe stünde das Bild sonst, bis der Übersetzer fertig ist
    const b = new Bauer(); b.viereck([0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], 1, 0);
    const m = new THREE.Mesh(b.geometrie(), teilMaterial());
    m.frustumCulled = false; m.receiveShadow = schatten; this.gruppe.add(m);
  }

  kachelNeu(kachel: string, waende: Wand[]) {
    for (const w of waende) {
      const i = Math.floor((w.x0 + w.ux * w.L / 2) / FELD), j = Math.floor((w.y0 + w.uy * w.L / 2) / FELD), k = `${i},${j}`;
      let f = this.felder.get(k); if (!f) { const x = (i + 0.5) * FELD, y = (j + 0.5) * FELD; this.felder.set(k, f = { waende: new Map(), x, y, radius: this.radius(x, y), gebaut: false }); }
      (f.waende.get(kachel) ?? (f.waende.set(kachel, []), f.waende.get(kachel)!)).push(w);
      this.abbauen(f);
    }
  }
  kachelWeg(kachel: string) {
    for (const [k, f] of this.felder) if (f.waende.delete(kachel)) { this.abbauen(f); if (!f.waende.size) this.felder.delete(k); }
  }
  private abbauen(f: Feld) { if (this.bau?.f === f) this.bau = null; if (f.mesh) { this.gruppe.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh = undefined; } f.gebaut = false; }
  /** angefangenes Feld: je Bild nur so viele Wände, wie in gut 2 ms passen – ein ganzes Feld auf einmal war ein spürbarer Ruckler */
  private bau: { f: Feld; b: Bauer; offen: Wand[] } | null = null;
  aktualisieren(x: number, y: number, frist = 2.2) {
    let best: Feld | null = null, bd = Infinity;
    for (const f of this.felder.values()) {
      const d = Math.max(0, Math.hypot(f.x - x, f.y - y) - FELD * 0.7);
      if (!f.gebaut && d < f.radius && d < bd) { bd = d; best = f; }
      else if (f.gebaut && d > f.radius + 30) this.abbauen(f);
    }
    if (!this.bau) {
      if (!best) return;
      this.bau = { f: best, b: new Bauer(), offen: [...best.waende.values()].flat() };
    }
    const { f, b, offen } = this.bau, bis = performance.now() + frist;
    while (offen.length) { this.baue(offen.pop()!, b); if (performance.now() > bis) break; }
    if (offen.length) return;
    this.bau = null; f.gebaut = true;
    if (b.leer) return;
    f.mesh = new THREE.Mesh(b.geometrie(), teilMaterial());
    f.mesh.castShadow = f.mesh.receiveShadow = this.schatten;
    f.mesh.matrixAutoUpdate = false;
    this.gruppe.add(f.mesh);
  }
}

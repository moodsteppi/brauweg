// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/andere.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Andere Spieler und Bots: Figuren mit Namensschild, 100 ms hinterher geglättet zwischen zwei Ständen.
import * as THREE from 'three';
import type { SpielerZeile, Steckbrief } from '../../../raid-kern/src/protokoll.ts';
import { Figur } from './figur.ts';
import type { Stand } from './netz.ts';

const VERZUG = 110; // ms

function schild(text: string, farbe: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 30px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(text, 128, 32);
  g.fillStyle = farbe; g.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true, fog: false }));
  s.scale.set(1.6, 0.4, 1);
  s.position.y = 2.05;
  return s;
}

interface Anderer { figur: Figur; schild?: THREE.Sprite; steck: Steckbrief }

export class Andere {
  readonly gruppe = new THREE.Group();
  private figuren = new Map<number, Anderer>();
  private verlauf: Stand[] = [];

  constructor(private ichId: () => number, private meinTeam: () => number) {}

  abgleichen(steckbriefe: Map<number, Steckbrief>) {
    for (const [id, a] of this.figuren) if (!steckbriefe.has(id) || id === this.ichId()) {
      this.gruppe.remove(a.figur.wurzel); this.figuren.delete(id);
    }
    for (const [id, s] of steckbriefe) {
      if (id === this.ichId() || this.figuren.has(id)) continue;
      const figur = new Figur(s.skin);
      const a: Anderer = { figur, steck: s };
      if (s.team === this.meinTeam()) { a.schild = schild(s.name, '#7fd3ff'); figur.wurzel.add(a.schild); }
      this.figuren.set(id, a);
      this.gruppe.add(figur.wurzel);
    }
  }

  stand(s: Stand) {
    this.verlauf.push(s);
    if (this.verlauf.length > 30) this.verlauf.shift();
  }

  zeichnen(dt: number) {
    if (this.verlauf.length === 0) return;
    const ziel = performance.now() - VERZUG;
    let a = this.verlauf[0], b = this.verlauf[this.verlauf.length - 1];
    for (let i = 0; i + 1 < this.verlauf.length; i++) {
      if (this.verlauf[i].zeit <= ziel && this.verlauf[i + 1].zeit >= ziel) { a = this.verlauf[i]; b = this.verlauf[i + 1]; break; }
    }
    const t = b.zeit > a.zeit ? Math.min(1, Math.max(0, (ziel - a.zeit) / (b.zeit - a.zeit))) : 1;
    const ia = new Map<number, SpielerZeile>(a.s.map((z) => [z[0], z]));
    for (const zb of b.s) {
      const f = this.figuren.get(zb[0]);
      if (!f) continue;
      const za = ia.get(zb[0]) ?? zb;
      const l = (i: number) => za[i] + (zb[i] - za[i]) * t;
      const vx = l(5), vy = l(6), tempo = Math.hypot(vx, vy);
      const blick = tempo > 0.4 ? Math.atan2(vx, vy) : zb[4];
      const bits = zb[8];
      f.figur.waffe(bits >> 8);
      f.figur.zielen((bits & 2) !== 0);
      f.figur.liegt = (bits & 16) !== 0;
      f.figur.setzen(l(1), l(2), l(3), (bits & 2) !== 0 ? zb[4] : blick, tempo, dt, (bits & 1) === 1);
    }
  }

  /** Figur eines anderen (für Effekte) */
  figur(id: number) { return this.figuren.get(id)?.figur; }

  get anzahl() { return this.figuren.size; }
}

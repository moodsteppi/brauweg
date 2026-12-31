// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/rutschbild.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Rutschen sichtbar und hörbar machen (Tom, 22.12.): Haltung des Pinguins, Staubfahne unter dem Bauch, Schleifen und Fahrtwind.
// Die Bewegung selbst rechnet raid-kern/rutschen.ts.
import * as THREE from 'three';
import { ART, type Schwaden } from './autobild/schwaden.ts';
import { ausgang, knall, ton, tonwerk } from './klang.ts';

/** Bauchlage, Kopf voran; beim Zielen streckt er die Waffe nach vorn. k = Anteil 0–1, vz = Steigen/Fallen im Sprung (0 am Boden) */
export function rutschPose(koerper: THREE.Object3D, hand: THREE.Object3D, k: number, zielt: number, flug: boolean, vz: number, zeit: number) {
  const neigung = flug ? 1.3 - Math.max(-0.3, Math.min(0.4, vz * 0.07)) : 1.4, r = koerper.rotation;
  r.x += (neigung - r.x) * k;
  r.z = r.z * (1 - k) + (flug ? Math.sin(zeit * 3) * 0.05 : Math.sin(zeit * 21) * 0.025) * k;
  koerper.position.y += ((flug ? 0.42 : 0.3 + Math.abs(Math.sin(zeit * 17)) * 0.015) - koerper.position.y) * k;
  // Waffe längs neben den Körper, Lauf leicht nach oben – in der Ruhelage steckte er sonst im Pflaster
  hand.rotation.x += (-0.1 - neigung - hand.rotation.x) * k; hand.rotation.y *= 1 - 0.8 * k; hand.position.z -= 0.16 * k; hand.position.y += 0.12 * k;
  const z = k * zielt; if (z < 0.01) return;
  hand.position.x += (-0.42 - hand.position.x) * z; hand.position.y += (1.14 - hand.position.y) * z; hand.position.z += (0.02 - hand.position.z) * z;
  hand.rotation.x += (0.02 - neigung - hand.rotation.x) * z;
}

export interface RutschLage { x: number; y: number; z: number; vx: number; vy: number; rutsch?: number; amBoden: boolean }
interface Spur { an: boolean; boden: boolean; weg: number; tief: number }
const neu = (): Spur => ({ an: false, boden: true, weg: 0, tief: 0 });

export class Rutschbild {
  private spuren = new Map<number, Spur>();
  /** 0–1: wie sehr sich das Sichtfeld weitet (eigene Figur) */
  schwung = 0;
  /** eigene Landung nach dem Sprung: Stärke 0–1 (haupt.ts rüttelt daran einmal die Kamera) */
  aufprall = 0;
  private schleifen: { g: GainNode; f: BiquadFilterNode; tief: GainNode; wind: GainNode } | null = null;
  constructor(private schwaden: Schwaden | null, private handy: boolean) {}

  /** je Bild und Figur; id < 0 = ich selbst. abstand/seite nur für fremde */
  zeigen(id: number, l: RutschLage, dt: number, abstand = 0, seite = 0) {
    const an = (l.rutsch ?? 0) > 0, s = this.spuren.get(id);
    if (!an && !s?.an) { if (id < 0) this.klingen(0, false, dt); return; }
    const q = s ?? neu(); if (!s) this.spuren.set(id, q);
    const v = Math.hypot(l.vx, l.vy), laut = id < 0 ? 0.55 : 0.5 / (1 + abstand * 0.12);
    if (an && !q.an) { q.boden = true; q.weg = 0; this.wolke(l, v, 5, 0.8); const a = ausgang(laut * 0.8, seite); if (a) { knall(a, 0.2, 1500, 0.9, 0.7); ton(a, 0.12, 150, 70, 'sine', 0.35); } }
    if (an && q.boden && !l.amBoden) { this.wolke(l, v, 7, 1); const a = ausgang(laut * 0.7, seite); if (a) { knall(a, 0.32, 900, 0.7, 0.5); ton(a, 0.22, 170, 330, 'sine', 0.16); } }
    if (!l.amBoden) q.tief = Math.max(q.tief, l.z);
    if (!q.boden && l.amBoden) {
      const hart = Math.min(1, Math.max(0.35, (q.tief - l.z) / 2.4)); q.tief = -1e9;
      this.wolke(l, v, 12, 1 + hart * 0.6); if (id < 0) this.aufprall = hart;
      const a = ausgang(laut * (0.8 + hart * 0.5), seite); if (a) { knall(a, 0.26, 520, 1.4, 0.9); ton(a, 0.18, 105, 48, 'sine', 0.7); }
    }
    q.boden = l.amBoden; q.an = an;
    // Staubfahne: je Meter eine Wolke, schnell dichter
    if (an && l.amBoden) { q.weg += v * dt; const schritt = (this.handy ? 1.1 : 0.42); while (q.weg > schritt) { q.weg -= schritt; this.wolke(l, v, 1, 0.45 + v / 16); } }
    if (id < 0) this.klingen(an ? v : 0, l.amBoden, dt);
    if (!an && id >= 0) this.spuren.delete(id);
  }

  private wolke(l: RutschLage, v: number, n: number, stark: number) {
    const s = this.schwaden; if (!s) return;
    const nx = l.vx / (v || 1), nz = -l.vy / (v || 1);
    for (let i = 0; i < n; i++) {
      const w = (Math.random() - 0.5) * 2, zurueck = 0.3 + Math.random() * 0.5;
      s.dazu(ART.RAUCH, l.x - nx * zurueck - nz * w * 0.4, l.z + 0.12, -l.y - nz * zurueck + nx * w * 0.4, nx * v * 0.22 - nz * w * 1.3, 0.35 + Math.random() * 0.6 * stark, nz * v * 0.22 + nx * w * 1.3,
        0.7 + Math.random() * 0.7, 0.24, 0.75 + 0.8 * stark * Math.random() + v * 0.03, 0.66, 0.59, 0.48, Math.min(0.8, 0.3 * stark + v * 0.022), l.z);
    }
  }

  /** Schleifen über Asphalt (Rauschen, heller mit dem Tempo), tiefes Rumpeln, im Sprung nur Wind */
  private klingen(v: number, boden: boolean, dt: number) {
    const soll = v > 0 ? Math.min(1, Math.max(0.25, (v - 4) / 9)) : 0;
    this.schwung += (soll - this.schwung) * Math.min(1, dt * (soll > this.schwung ? 9 : 4));
    if (!this.schleifen) {
      if (!v) return; const t = tonwerk(); if (!t) return; const c = t.ctx;
      const quelle = c.createBufferSource(); quelle.buffer = t.rauschen; quelle.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; const g = c.createGain(); g.gain.value = 0;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; const tief = c.createGain(); tief.gain.value = 0;
      const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 520; hp.Q.value = 0.5; const wind = c.createGain(); wind.gain.value = 0;
      quelle.connect(f).connect(g).connect(t.haupt); quelle.connect(lp).connect(tief).connect(t.haupt); quelle.connect(hp).connect(wind).connect(t.haupt); quelle.start();
      this.schleifen = { g, f, tief, wind };
    }
    const c = tonwerk()?.ctx; if (!c) return; const s = this.schleifen, t = c.currentTime, kratz = 0.75 + Math.random() * 0.5;
    s.g.gain.setTargetAtTime(boden && v > 0 ? (0.05 + 0.012 * v) * kratz : 0, t, 0.035); s.f.frequency.setTargetAtTime(700 + v * 130, t, 0.06);
    s.tief.gain.setTargetAtTime(boden && v > 0 ? (0.16 + 0.03 * v) * kratz : 0, t, 0.04); s.wind.gain.setTargetAtTime(v > 0 ? Math.max(0, v - 5) * (boden ? 0.008 : 0.02) : 0, t, 0.12);
  }
}

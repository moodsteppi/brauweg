/**
 * Der Ring auf dem Boden, wo die Hand gleich zupackt. Er liegt über den Möbeln (ohne Tiefenprüfung), damit ihn
 * auch sieht, wer hinter dem Sofa steht. Innen füllt er sich mit dem Anlauf; ist er voll, greift sie.
 */
import { HAUS } from '@brauweg/schuhkarton-kern/haus';
import type { Sicht } from '@brauweg/schuhkarton-kern/typen';
import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';

import { FARBE } from '../farben';
import { anlaufAus } from '../warnung';

const RADIUS = 0.95;

export class Hinweise {
  readonly gruppe = new Group();
  private readonly rand = new RingGeometry(RADIUS - 0.13, RADIUS, 40).rotateX(-Math.PI / 2);
  private readonly saum = new RingGeometry(RADIUS - 0.19, RADIUS + 0.06, 40).rotateX(-Math.PI / 2);
  private readonly kreis = new CircleGeometry(RADIUS - 0.13, 32).rotateX(-Math.PI / 2);
  private readonly rot = new MeshBasicMaterial({ color: FARBE.terrakotta, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
  private readonly tinte = new MeshBasicMaterial({ color: FARBE.creme, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  private readonly voll = new MeshBasicMaterial({ color: FARBE.terrakotta, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false });
  private readonly fuellung = new Mesh(this.kreis, this.voll);
  private zeit = 0;

  constructor() {
    const saum = new Mesh(this.saum, this.tinte), rand = new Mesh(this.rand, this.rot);
    [saum, this.fuellung, rand].forEach((m, i) => { m.renderOrder = 10 + i; });
    this.gruppe.name = 'hinweise';
    this.gruppe.add(saum, this.fuellung, rand);
    this.gruppe.visible = false;
  }

  stelle(s: Sicht, dt: number): void {
    const a = s.blind ? null : anlaufAus(s);
    this.gruppe.visible = a !== null;
    if (!a) { this.zeit = 0; return; }
    this.zeit += dt;
    // Zieht sich zusammen wie eine Hand, die sich schließt.
    const weite = 1.35 - 0.35 * a.anteil + Math.sin(this.zeit * 22) * 0.03;
    this.gruppe.position.set(a.x, HAUS.boden + 0.03, a.z);
    this.gruppe.scale.set(weite, 1, weite);
    this.fuellung.scale.setScalar(Math.max(0.05, a.anteil));
  }

  entsorgen(): void {
    for (const g of [this.rand, this.saum, this.kreis]) g.dispose();
    for (const m of [this.rot, this.tinte, this.voll]) m.dispose();
  }
}

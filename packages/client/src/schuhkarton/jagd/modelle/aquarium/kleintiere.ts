/** Kleinkram: ein Einsiedlerkrebs, der in einer Glühbirne wohnt, und eine Schnecke, die an der Scheibe entlangputzt. Die Röhrenaale im Kies stehen bei den Pflanzen (wald.ts). */
import type { Bone } from 'three';

import { BECKEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';

import { lage, type Bastler } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { GLIMMT, LEUCHTET, papp } from '../terrarien/bauteile';
import { kieshoehe, klemme, R } from './mass';

export class Kleintiere {
  private readonly krebs: Bone; private readonly beine: readonly [Bone, Bone]; private readonly schnecke: Bone;
  constructor(k: Bastler, fein: boolean) {
    const neu = (name: string, bau: () => void): Bone => { const g = k.gelenk(`klein-${name}`); k.an(g, () => k.stueck(bau)); return g; }, rot = papp('#e8785a', 1.2), glas = papp('#fff3b0', 1.3, LEUCHTET);
    // Er schaut nach +z; die Birne trägt er schräg auf dem Rücken, und sie brennt noch.
    this.krebs = neu('krebs', () => {
      k.bei(lage(0, 0.13, 0.05), () => k.kugel(0.13, fein ? 8 : 6, rot, 0.09)); k.bei(lage(0, 0.2, -0.05, 0, -0.9), () => { k.drehkoerper([[0.05, -0.02], [0.07, 0.04], [0.16, 0.18], [0.175, 0.3], [0.12, 0.42], [0, 0.46]], fein ? 10 : 7, glas, -1); k.drehkoerper([[0, -0.12], [0.05, -0.1], [0.075, -0.06], [0.075, 0.05]], fein ? 8 : 6, papp('#8f9db0', 1.1)); });
      for (const s of [1, -1]) { k.linie([s * 0.05, 0.19, 0.12], [s * 0.07, 0.31, 0.17], 2.4, '#b04f38'); k.bei(lage(s * 0.07, 0.33, 0.175), () => { k.kugel(0.035, 6, papp('#fffdf4', 0.9)); k.bei(lage(0, 0, 0.034), () => k.blatt(kreis(0.018, 6), { farbe: '#241d33' })); }); k.schlauch([[s * 0.1, 0.12, 0.1], [s * 0.2, 0.13, 0.19], [s * 0.16, 0.14, 0.27]], 0.025, 5, rot); k.bei(lage(s * 0.15, 0.14, 0.31, s * -0.3), () => { k.kugel(0.06, 6, rot, 0.045); }); }
    });
    const beine = (s: number): void => { for (let i = 0; i < 3; i++) { const z = 0.08 - i * 0.07; k.linie([s * 0.08, 0.1, z], [s * 0.2, 0.14, z - 0.01], 2.8, '#b04f38'); k.linie([s * 0.2, 0.14, z - 0.01], [s * 0.25, 0.0, z - 0.02], 2.4, '#b04f38'); } };
    this.beine = [neu('beine-l', () => beine(1)), neu('beine-r', () => beine(-1))];
    // Sie klebt innen an der Nordscheibe: gebaut in der Ebene, nach +x kriechend, mit dem Haus nach innen (+z).
    this.schnecke = neu('schnecke', () => {
      k.schlauch([[-0.3, 0, 0.03], [0, 0, 0.05], [0.26, 0, 0.05], [0.37, 0, 0.1]], (t) => 0.05 + 0.03 * Math.sin(t * Math.PI), 6, papp('#ffd9b8', 1.2, GLIMMT)); k.bei(lage(-0.05, 0.02, 0.17), () => { k.kugel(0.18, fein ? 9 : 6, papp('#8f6fd8', 1.3, GLIMMT)); for (const r of [0.06, 0.11]) k.bei(lage(0, 0, 0.183 - r * 0.35), () => k.bogen(0, 0, r, '#ffe0f6', 2, 0.4, 5.4, fein ? 8 : 5)); });
      for (const s of [-1, 1]) { k.schlauch([[0.34, s * 0.03, 0.11], [0.46, s * 0.07, 0.2]], 0.013, 4, papp('#ffd9b8', 0.9)); k.bei(lage(0.47, s * 0.075, 0.21), () => k.kugel(0.026, 5, papp('#241d33', 0))); }
    });
  }
  *gelenke(): Generator<Bone> { yield this.krebs; yield* this.beine; yield this.schnecke; }
  stelle(t: number): void {
    // Der Krebs läuft ein Stück, bleibt stehen, sieht sich um und läuft zurück: von der Flaschenpost zu den Ruinen.
    const p = (t / 46) % 2, hin = p < 1, s = hin ? p : 2 - p, stufe = Math.floor(s * 5), q = s * 5 - stufe, geht = klemme(q / 0.55), u = (stufe + geht * geht * (3 - 2 * geht)) / 5, laeuft = geht < 1 ? 1 : 0, x = 54.6 + u * 6.6, z = 61.05 + 0.25 * Math.sin(u * 5) - 0.75 * Math.sin(u * Math.PI), umher = laeuft ? 0 : 0.5 * Math.sin((q - 0.55) * 14);
    const m = lage(x, kieshoehe(x, z) + 0.01 + laeuft * 0.012 * Math.abs(Math.sin(t * 13)), z, (hin ? R : -R) + umher + 0.1 * Math.sin(t * 2)); this.krebs.matrix.copy(m);
    for (const [i, b] of this.beine.entries()) b.matrix.copy(m).multiply(lage(0, 0, 0, (i ? 1 : -1) * 0.22 * laeuft * Math.sin(t * 13 + i * 2)));
    const w = t * 0.008 * 2 * Math.PI, sx = 54.0 + 2.1 * Math.cos(w), sy = 3.4 + 1.1 * Math.sin(w * 2);
    this.schnecke.matrix.copy(lage(sx, sy, BECKEN.z0 + BECKEN.glas / 2 + 0.02)).multiply(lage(0, 0, 0, 0, 0, Math.atan2(2.2 * Math.cos(w * 2), -2.1 * Math.sin(w))));
    for (const g of this.gelenke()) g.matrixWorldNeedsUpdate = true;
  }
}

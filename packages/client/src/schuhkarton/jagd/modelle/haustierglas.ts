/**
 * Die Einmachgläser auf dem Couchtisch: Wen das Alien behält, der landet für den Rest der Runde in seinem, für alle zu sehen. Er fällt von oben hinein, dann kommt der
 * Deckel, dreht sich fest, und Luftlöcher hat er auch. Ein Glas steht erst da, wenn jemand darin sitzt. Nur im Bild: Für den Kern ist, wer raus ist, nicht mehr im Haus.
 *
 * Die Figur stellt figuren.ts hinein; wo und wann, rechnet glaslage.ts. Boden, Stroh und Deckel sind aus Papier wie alles andere; das Glas selbst scheint durch und
 * zeigt nur seinen Rand und zwei Lichtstreifen. Alle zusammen sind EIN Zeichenaufruf.
 */
import { DoubleSide, DynamicDrawUsage, InstancedMesh, LatheGeometry, Matrix4, ShaderMaterial, Vector2, type Bone } from 'three';

import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE, lage, type Anstrich, type Saeule } from '../../modelle/stil-haus';
import { kreis, type Haus } from './formen';
import { GLAS, glaslage, GLASPLATZ, GLASZEITEN, TISCH } from './glaslage';

const HALS = 0.56, FERTIG = 9, IDS = [0, 1, 2, 3, 4] as const;
const DECKEL = ['#d8743f', '#3f8fb0', '#7a9a3c', '#5c63a8', '#d9a532'] as const;

export class Haustierglaeser {
  /** Das Durchsichtige an allen zusammen. */
  readonly netz: InstancedMesh;
  private readonly liste: { id: MenschId; boden: Bone; deckel: Bone; da: boolean; seit: number }[];
  private readonly m = new Matrix4();
  private neuigkeit = false;

  constructor({ wohnzimmer: { k } }: Haus, ecken = 20) {
    const { radius: r, hoch: h, boden } = GLAS, rand: Anstrich = { farbe: '#a9cfd6', linie: 1.4 }, stroh: Anstrich = { farbe: '#dcb45c', muster: 'flausch', linie: 1 };
    this.liste = IDS.map((id) => {
      const fuss = k.gelenk(`glas-${id}`), deckel = k.gelenk(`glasdeckel-${id}`), blech: Anstrich = { farbe: DECKEL[id], linie: 1.5 };
      k.an(fuss, () => {
        k.drehkoerper([[0, 0], [r - 0.03, 0], [r + 0.03, 0.05], [r, boden], [0, boden]], ecken, rand);
        // Ein Nest wie für einen Hamster, und ein Zweig, damit es nicht so kahl ist.
        k.bei(lage(0, boden, 0), () => k.polster(kreis(r * 0.86, 11), [[1, 0], [0.9, 0.07], [0.05, 0.05]], stroh));
        k.bei(lage(-r * 0.28, boden + 0.04, -r * 0.42, 0, 0, 0.08), () => {
          k.schlauch([[0, 0, 0], [0.03, 0.45, 0], [-0.04, 0.95, 0.02], [0.02, 1.3, 0]], 0.028, 5, { farbe: '#8a6136', linie: 0.9 });
          for (const [y, s] of [[0.55, 1], [0.85, -1], [1.12, 1]] as const) k.bei(lage(0, y, 0.01, 0, 0, s * 0.9), () => k.platte([[0, 0], [0.11, 0.09], [0.13, 0.22], [0, 0.36], [-0.1, 0.2], [-0.08, 0.07]], 0.02, { farbe: FARBE.laub, linie: 1 }, { farbe: FARBE.laub, linie: 1 }, { farbe: FARBE.laubTief }));
        });
        // Das Schild mit der Pfote hängt am Hals.
        k.bei(lage(0, boden + h - 0.52, r + 0.02, 0, -0.06), () => {
          k.brett(0.44, 0.34, 0.04, { farbe: FARBE.creme, muster: 'papier', linie: 1.2 });
          for (const [a, b, g] of [[0, 0.1, 0.075], [-0.1, 0.2, 0.038], [-0.035, 0.24, 0.038], [0.035, 0.24, 0.038], [0.1, 0.2, 0.038]] as const) k.bei(lage(a, b, 0.028), () => k.blatt(kreis(g, 8), { farbe: FARBE.tinte, linie: 0 }));
        });
      });
      k.an(deckel, () => {
        k.drehkoerper([[0, 0.2], [HALS + 0.03, 0.2], [HALS + 0.1, 0.16], [HALS + 0.1, 0], [HALS + 0.02, 0], [HALS + 0.02, 0.1], [0, 0.12]], ecken, blech);
        // Gestanzte Luftlöcher; an der Rille sieht man, wie er sich dreht.
        for (const [a, b] of [[0, 0], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]] as const) k.bei(lage(a, 0.207, b, 0, -Math.PI / 2), () => k.blatt(kreis(0.05, 8), { farbe: FARBE.tinte, linie: 0 }));
        for (let i = 0; i < 10; i++) k.bei(lage(0, 0.03, 0, (i / 10) * 2 * Math.PI), () => k.bei(lage(0, 0, HALS + 0.11), () => k.quader(0.05, 0.11, 0.03, { farbe: i ? DECKEL[id] : FARBE.creme, linie: 0.8 })));
      });
      return { id, boden: fuss, deckel, da: false, seit: FERTIG };
    });

    const profil = [[r, boden], [r + 0.02, 0.4], [r + 0.02, 1.52], [r - 0.03, 1.74], [HALS + 0.02, 1.92], [HALS, 1.98], [HALS, boden + h]].map(([x, y]) => new Vector2(x, y));
    this.netz = new InstancedMesh(new LatheGeometry(profil, ecken), new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vNormale; varying vec3 vBlick; varying float vHoch;
        void main() {
          vec4 ort = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormale = normalMatrix * mat3(instanceMatrix) * normal; vBlick = -ort.xyz; vHoch = position.y;
          gl_Position = projectionMatrix * ort;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vNormale; varying vec3 vBlick; varying float vHoch;
        void main() {
          vec3 n = normalize(vNormale), b = normalize(vBlick);
          float vorn = dot(n, b), rand = 1.0 - abs(vorn);
          // Ganz außen die Tintenlinie, davor wird es zum Rand hin milchig: So liest man die runde Form.
          float tinte = smoothstep(0.9, 0.94, rand), milch = smoothstep(0.45, 0.9, rand);
          // Zwei Lichtstreifen auf der Seite, die herschaut.
          float streif = vorn > 0.0 && vHoch > 0.42 && vHoch < 1.5 ? step(0.5, -n.x) * step(-n.x, 0.64) + step(0.7, -n.x) * step(-n.x, 0.75) : 0.0;
          vec3 farbe = mix(mix(vec3(0.62, 0.84, 0.88), vec3(1.0), streif), vec3(0.026, 0.023, 0.032), tinte);
          gl_FragColor = vec4(farbe, max(max(0.1 + 0.3 * milch, streif * 0.62), tinte * 0.9));
          #include <colorspace_fragment>
        }`,
    }), IDS.length);
    this.netz.name = 'haustierglas';
    this.netz.instanceMatrix.setUsage(DynamicDrawUsage);
    this.netz.frustumCulled = false;
    // Nach allem anderen Durchsichtigen auf dem Tisch, sonst läge die Platte des Alien darüber.
    this.netz.renderOrder = 2;
    this.stelle();
  }

  /** `sofort`: Die Runde läuft schon, und man kommt erst dazu; dann ist der Deckel längst drauf. */
  setze(raus: readonly MenschId[], sofort = false): void {
    for (const g of this.liste) {
      const da = raus.includes(g.id);
      if (da !== g.da) { Object.assign(g, { da, seit: sofort ? FERTIG : 0 }); this.neuigkeit = true; }
    }
  }
  neu(): void { this.setze([]); }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { id, boden, deckel } of this.liste) for (const b of [boden, deckel]) yield [b, { x: GLASPLATZ[id].x, z: GLASPLATZ[id].z, weit: 1, oben: TISCH.y + 5 }]; }
  *verborgen(): Generator<Bone> { for (const { boden, deckel, da } of this.liste) if (!da) { yield boden; yield deckel; } }

  private stelle(): void {
    let n = 0;
    for (const g of this.liste) {
      const { x, z } = GLASPLATZ[g.id], l = glaslage(g.seit);
      g.boden.matrix.copy(lage(x, TISCH.y, z, 0, l.wackelt * 0.6, l.wackelt));
      // Der Deckel wackelt erst mit, wenn er darauf sitzt.
      g.deckel.matrix.copy(g.seit < GLASZEITEN.deckelDrauf ? lage(x, TISCH.y, z) : g.boden.matrix).multiply(lage(0, GLAS.boden + GLAS.hoch - 0.06 + l.deckel, 0, l.dreh));
      if (g.da) this.netz.setMatrixAt(n++, this.m.copy(g.boden.matrix));
    }
    this.netz.count = n;
    this.netz.visible = n > 0;
    this.netz.instanceMatrix.needsUpdate = true;
  }
  /** Liefert, ob eines dazukam oder wegfiel. */
  aktualisieren(dt: number): boolean {
    const { neuigkeit } = this;
    this.neuigkeit = false;
    let laeuft = neuigkeit;
    for (const g of this.liste) if (g.da && g.seit < FERTIG) { g.seit = Math.min(FERTIG, g.seit + dt); laeuft = true; }
    if (laeuft) this.stelle();
    return neuigkeit;
  }
  entsorgen(): void { this.netz.geometry.dispose(); (this.netz.material as ShaderMaterial).dispose(); this.netz.dispose(); }
}

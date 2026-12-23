/**
 * Schlafblasen und Herzen: zwei Zeichenaufrufe, und auch die nur, solange
 * etwas in der Luft ist.
 */
import {
  ExtrudeGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Vector3,
  type Object3D,
} from 'three';

import { farbe } from './farben';

const LEBEN = 3.6;

class Schwarm {
  private readonly alter: Float32Array;
  private readonly start: Vector3[];
  private takt = 0;
  private naechste = 0;
  private readonly v = new Vector3();
  private readonly m = new Vector3();
  private readonly q = new Quaternion();
  private readonly lage = new Matrix4();
  private readonly hoch = new Vector3(0, 0, 1);

  constructor(
    readonly netz: InstancedMesh,
    private readonly zahl: number,
    private readonly groesse: number,
    /** Erster Platz ist reserviert (Blase an der Nase). */
    private readonly fest: boolean,
  ) {
    this.alter = new Float32Array(zahl).fill(-1);
    this.start = Array.from({ length: zahl }, () => new Vector3());
    netz.frustumCulled = false;
    netz.visible = false;
  }

  aktualisieren(dt: number, an: boolean, quelle: Vector3, nase: number): void {
    const erste = this.fest ? 1 : 0;
    this.takt -= dt;
    if (an && this.takt <= 0) {
      this.takt = LEBEN / (this.zahl - erste);
      const i = erste + (this.naechste++ % (this.zahl - erste));
      this.alter[i] = 0;
      this.start[i]!.copy(quelle);
    }
    let lebt = false;
    for (let i = 0; i < this.zahl; i++) {
      let g = 0;
      if (this.fest && i === 0) {
        g = an ? nase * this.groesse * 1.5 : 0;
        this.v.copy(quelle);
        this.v.y += g * 0.5;
        this.v.z -= g * 0.8;
      } else if (this.alter[i]! >= 0) {
        const t = (this.alter[i]! += dt) / LEBEN;
        if (t >= 1) this.alter[i] = -1;
        else {
          // Wächst schnell, steigt schlängelnd und platzt am Ende.
          g = this.groesse * (0.6 + 0.4 * Math.sin(i * 2.1)) * Math.min(1, t * 5) * (t > 0.94 ? 1 + (t - 0.94) * 5 : 1);
          this.v.copy(this.start[i]!);
          this.v.x += Math.sin(t * 7 + i * 1.7) * (0.35 + t * 0.7);
          this.v.y += t * 5.2;
          this.v.z -= 0.4 + t * 0.6;
        }
      }
      if (g > 0.001) lebt = true;
      this.q.setFromAxisAngle(this.hoch, Math.sin(this.alter[i]! * 3 + i) * 0.25);
      this.lage.compose(this.v, this.q, this.m.setScalar(Math.max(0.0001, g)));
      this.netz.setMatrixAt(i, this.lage);
    }
    this.netz.visible = lebt;
    if (lebt) this.netz.instanceMatrix.needsUpdate = true;
  }
}

function herzform(): ExtrudeGeometry {
  const s = new Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-0.35, -0.5, -1.05, -0.15, -1.0, 0.42);
  s.bezierCurveTo(-0.95, 0.95, -0.25, 1.0, 0, 0.45);
  s.bezierCurveTo(0.25, 1.0, 0.95, 0.95, 1.0, 0.42);
  s.bezierCurveTo(1.05, -0.15, 0.35, -0.5, 0, -0.9);
  return new ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSize: 0.1,
    bevelThickness: 0.1,
    bevelSegments: 1,
    curveSegments: 7,
  });
}

export class Blasen {
  private readonly blasen: Schwarm;
  private readonly herzen: Schwarm;

  constructor(wurzel: Object3D, fein: boolean) {
    const zahl = fein ? 7 : 5;
    const stoff = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec3 vN; varying vec3 vBlick;
        void main() {
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal); vBlick = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      // Heller Rand, fast leere Mitte, ein Glanzpunkt oben links.
      fragmentShader: `
        varying vec3 vN; varying vec3 vBlick;
        void main() {
          vec3 n = normalize(vN);
          float rand = 1.0 - max(0.0, dot(n, normalize(vBlick)));
          float glanz = smoothstep(0.93, 0.97, dot(n, normalize(vec3(-0.45, 0.6, 0.65))));
          float a = 0.14 + 0.6 * smoothstep(0.45, 0.85, rand) + glanz * 0.8;
          gl_FragColor = vec4(mix(vec3(0.55, 0.76, 0.84), vec3(0.97, 0.95, 0.88), max(glanz, 1.0 - rand)), min(1.0, a));
        }`,
    });
    const b = new InstancedMesh(new SphereGeometry(1, fein ? 20 : 12, fein ? 14 : 9), stoff, zahl);
    b.name = 'schlafblasen';
    b.renderOrder = 6;
    this.blasen = new Schwarm(b, zahl, 0.42, true);
    const h = new InstancedMesh(herzform(), new MeshBasicMaterial({ color: farbe('#d4565f') }), zahl);
    h.name = 'herzen';
    this.herzen = new Schwarm(h, zahl, 0.36, false);
    wurzel.add(b, h);
  }

  aktualisieren(dt: number, schlaf: boolean, verliebt: boolean, nase: Vector3, scheitel: Vector3, atem: number): void {
    this.blasen.aktualisieren(dt, schlaf, nase, 0.35 + 0.65 * atem);
    this.herzen.aktualisieren(dt, verliebt, scheitel, 0);
  }

  entsorgen(): void {
    for (const { netz } of [this.blasen, this.herzen]) {
      netz.geometry.dispose();
      (netz.material as MeshBasicMaterial | ShaderMaterial).dispose();
      netz.dispose();
      netz.removeFromParent();
    }
  }
}

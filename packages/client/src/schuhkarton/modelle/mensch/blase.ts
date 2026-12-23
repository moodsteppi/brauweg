/**
 * Kleine Sprechblase aus Flächen, ohne Text und ohne Bilddatei. Sie dreht sich im Vertexprogramm zur
 * Kamera und wird aus der Ferne größer, damit man das Zeichen auch von oben am Handy erkennt.
 *
 * Alle Teile eines Zeichens sind ein Netz; was später kommt, liegt oben (kein Tiefenschreiben).
 */
import {
  BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Path, Shape, ShapeGeometry, Sphere, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { farbton } from './netz';
import type { Zeichenname } from './zeichen';

const F = { tinte: '#2d2a32', creme: '#fbf7ec', terrakotta: '#c2604f', senf: '#dba63c', gruen: '#6f9c62', blau: '#5f97a8', pflaume: '#7a3358' };
type P = readonly [number, number];

/** Sammelt Flächen; Maße in Blasenmaß: Die Blase ist etwa 2 breit, ihre Mitte liegt bei (0, 0). */
class Malbrett {
  private readonly teile: BufferGeometry[] = [];
  /** 1 = dreht sich mit der Blickrichtung der Figur (Pfeil bei „dort“). */
  dreht = 0;

  flaeche(farbe: string, form: Shape): this {
    const g = new ShapeGeometry(form, 10), n = g.getAttribute('position').count, c = farbton(farbe);
    const farben = new Float32Array(n * 3), dreht = new Float32Array(n).fill(this.dreht);
    for (let i = 0; i < n; i++) farben.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new BufferAttribute(farben, 3));
    g.setAttribute('aDreht', new BufferAttribute(dreht, 1));
    this.teile.push(g);
    return this;
  }
  vieleck(farbe: string, ...p: P[]): this { return this.flaeche(farbe, new Shape(p.map(([x, y]) => new Vector2(x, y)))); }
  kreis(farbe: string, x: number, y: number, r: number, ry = r): this {
    return this.flaeche(farbe, new Shape().absellipse(x, y, r, ry, 0, Math.PI * 2, false, 0) as Shape);
  }
  ring(farbe: string, x: number, y: number, aussen: number, innen: number, von = 0, bis = Math.PI * 2): this {
    const s = new Shape();
    if (bis - von >= Math.PI * 2 - 1e-6) {
      s.absarc(x, y, aussen, 0, Math.PI * 2, false);
      s.holes.push(new Path().absarc(x, y, innen, 0, Math.PI * 2, true) as Path);
    } else {
      s.absarc(x, y, aussen, von, bis, false);
      s.absarc(x, y, innen, bis, von, true);
    }
    return this.flaeche(farbe, s);
  }
  /** Dicker Strich mit runden Enden. */
  strich(farbe: string, breite: number, ...p: P[]): this {
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i]!, p[i + 1]!], w = Math.atan2(b[1] - a[1], b[0] - a[0]), r = breite / 2, s = new Shape();
      s.absarc(a[0], a[1], r, w + Math.PI / 2, w + Math.PI * 1.5, false);
      s.absarc(b[0], b[1], r, w - Math.PI / 2, w + Math.PI / 2, false);
      this.flaeche(farbe, s);
    }
    return this;
  }
  fertig(): BufferGeometry {
    const g = mergeGeometries(this.teile);
    for (const t of this.teile) t.dispose();
    // Alle Größen passieren im Vertexprogramm, eine berechnete Hülle wäre falsch.
    g.boundingSphere = new Sphere(new Vector3(), 3);
    return g;
  }
}

function blasenform(plus: number): Shape {
  const b = 1 + plus, h = 0.86 + plus, r = 0.5 + plus, s = new Shape();
  s.moveTo(-b + r, h).lineTo(b - r, h).quadraticCurveTo(b, h, b, h - r).lineTo(b, -h + r).quadraticCurveTo(b, -h, b - r, -h);
  s.lineTo(0.02 + plus * 0.4, -h).lineTo(-0.62 - plus * 1.1, -h - 0.42 - plus * 1.6).lineTo(-0.42 - plus * 0.6, -h);
  s.quadraticCurveTo(-b, -h, -b, -h + r).lineTo(-b, h - r).quadraticCurveTo(-b, h, -b + r, h);
  return s;
}

const SYMBOLE: Record<Zeichenname, (m: Malbrett) => void> = {
  /** Pfeil auf einen Platz am Boden: hierher. */
  komm: (m) => m.kreis(F.blau, 0, -0.5, 0.56, 0.2).kreis(F.creme, 0, -0.5, 0.36, 0.11).strich(F.tinte, 0.24, [0, 0.62], [0, 0.05]).vieleck(F.tinte, [-0.36, 0.08], [0.36, 0.08], [0, -0.42]),
  /** Flache Hand. */
  warte: (m) => {
    for (const [x, o] of [[-0.27, 0.42], [-0.09, 0.56], [0.09, 0.56], [0.27, 0.4]] as const) m.strich(F.terrakotta, 0.165, [x, -0.1], [x, o]);
    m.strich(F.terrakotta, 0.17, [-0.2, -0.32], [-0.5, 0.02]).kreis(F.terrakotta, 0, -0.26, 0.36, 0.34);
  },
  /** Lautsprecher, durchgestrichen. */
  leise: (m) => m.vieleck(F.tinte, [-0.58, -0.2], [-0.32, -0.2], [0.04, -0.5], [0.04, 0.5], [-0.32, 0.2], [-0.58, 0.2])
    .ring(F.tinte, 0.04, 0, 0.36, 0.25, -0.8, 0.8).ring(F.tinte, 0.04, 0, 0.6, 0.49, -0.8, 0.8)
    .strich(F.creme, 0.3, [-0.5, -0.52], [0.52, 0.52]).strich(F.terrakotta, 0.16, [-0.5, -0.52], [0.52, 0.52]),
  /** Rettungsring. */
  hilf: (m) => {
    m.ring(F.tinte, 0, 0, 0.68, 0.22).ring(F.creme, 0, 0, 0.62, 0.28);
    for (let i = 0; i < 4; i++) m.ring(F.terrakotta, 0, 0, 0.62, 0.28, i * (Math.PI / 2) + 0.4, i * (Math.PI / 2) + 1.17);
  },
  /** Pfeil in die Richtung, in die die Figur zeigt. */
  dort: (m) => { m.dreht = 1; m.strich(F.senf, 0.28, [-0.52, 0], [0.12, 0]).vieleck(F.senf, [0.02, -0.46], [0.66, 0], [0.02, 0.46]); m.dreht = 0; },
  ja: (m) => m.strich(F.gruen, 0.27, [-0.48, -0.02], [-0.14, -0.38], [0.52, 0.4]),
  nein: (m) => m.strich(F.terrakotta, 0.27, [-0.4, -0.4], [0.4, 0.4]).strich(F.terrakotta, 0.27, [-0.4, 0.4], [0.4, -0.4]),
  /** Megafon mit Schallstrichen. */
  ablenken: (m) => m.strich(F.tinte, 0.16, [-0.3, -0.12], [-0.2, -0.5]).vieleck(F.pflaume, [-0.62, -0.14], [-0.62, 0.16], [-0.3, 0.18], [0.16, 0.5], [0.16, -0.44], [-0.3, -0.16])
    .strich(F.senf, 0.13, [0.36, 0.34], [0.6, 0.52]).strich(F.senf, 0.13, [0.4, 0.03], [0.7, 0.03]).strich(F.senf, 0.13, [0.36, -0.28], [0.6, -0.46]),
  /** Schaufel. */
  graben: (m) => m.strich(F.tinte, 0.13, [0.5, 0.52], [-0.08, -0.06]).strich(F.tinte, 0.13, [0.32, 0.62], [0.6, 0.34])
    .vieleck(F.blau, [0.1, -0.1], [-0.14, 0.14], [-0.5, -0.12], [-0.6, -0.58], [-0.14, -0.48]),
  /** Kiste mit Pfeil daran. */
  anpacken: (m) => m.vieleck(F.senf, [-0.66, -0.4], [0.02, -0.4], [0.02, 0.28], [-0.66, 0.28]).strich(F.tinte, 0.08, [-0.66, -0.06], [0.02, -0.06])
    .strich(F.tinte, 0.17, [0.18, -0.06], [0.42, -0.06]).vieleck(F.tinte, [0.4, 0.22], [0.4, -0.34], [0.74, -0.06]),
  danke: (m) => {
    const s = new Shape();
    s.moveTo(0, -0.56).bezierCurveTo(-0.9, 0.02, -0.56, 0.66, 0, 0.26).bezierCurveTo(0.56, 0.66, 0.9, 0.02, 0, -0.56);
    m.flaeche(F.terrakotta, s);
  },
};

export class Blase {
  readonly netz: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly formen = new Map<Zeichenname, BufferGeometry>();
  private readonly gross = { value: 0 };
  private readonly dreh = { value: 0 };

  constructor() {
    const stoff = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
    stoff.onBeforeCompile = (s) => {
      s.uniforms.uGross = this.gross;
      s.uniforms.uDreh = this.dreh;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aDreht;\nuniform float uGross;\nuniform float uDreh;')
        .replace('#include <project_vertex>', `
          vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float w = uDreh * aDreht;
          vec2 p = mat2(cos(w), sin(w), -sin(w), cos(w)) * position.xy;
          // Aus der Ferne größer. Bezugspunkt ist die Spitze, damit die Blase am Kopf bleibt.
          float mass = uGross * clamp(-mvPosition.z * 0.03, 0.12, 0.46);
          mvPosition.xy += (p + vec2(0.62, 1.3)) * mass;
          // Etwas zur Kamera hin, sonst steckt sie im eigenen Haar.
          mvPosition.xyz *= 1.0 - min(0.35, 0.3 / max(0.5, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;`);
    };
    stoff.customProgramCacheKey = () => 'schuhkarton-mensch-blase';
    this.netz = new Mesh(new BufferGeometry(), stoff);
    this.netz.name = 'zeichen';
    this.netz.visible = false;
    this.netz.renderOrder = 20;
    const vorn = new Vector3(), hier = new Vector3();
    this.netz.onBeforeRender = (_r, _s, kamera) => {
      // Wohin die Figur schaut, als Winkel auf dem Bildschirm.
      hier.setFromMatrixPosition(this.netz.matrixWorld).applyMatrix4(kamera.matrixWorldInverse);
      vorn.set(0, 0, 1).applyMatrix4(this.netz.matrixWorld).applyMatrix4(kamera.matrixWorldInverse).sub(hier);
      // Zeigt sie fast genau von der Kamera weg, zählt „weg“ als oben.
      this.dreh.value = Math.atan2(vorn.y - vorn.z * 0.35, vorn.x);
    };
  }

  zeige(name: Zeichenname): void {
    let g = this.formen.get(name);
    if (!g) {
      const m = new Malbrett().flaeche(F.tinte, blasenform(0.1)).flaeche(F.creme, blasenform(0));
      SYMBOLE[name](m);
      this.formen.set(name, (g = m.fertig()));
    }
    this.netz.geometry = g;
  }

  /** 0 = weg, 1 = ganz da. */
  groesse(g: number): void { this.gross.value = g; this.netz.visible = g > 0.01; }

  entsorgen(): void {
    for (const g of this.formen.values()) g.dispose();
    this.netz.material.dispose();
  }
}

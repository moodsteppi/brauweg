/**
 * Der Spiegel über dem Waschbecken. Er spiegelt wirklich: Wer sich die Zähne ansieht, sieht das Alien hinter sich zur Tür hereinkommen.
 *
 * Gezeichnet wird das Zimmer noch einmal vom Auge hinter der Wand aus, und zwar genau durch den Ausschnitt des Glases. So ist kein Bildpunkt verschenkt, und
 * ein kleines Bild reicht. Das geschieht nur, wenn man davorsteht und hineinschauen kann, und auch dann nicht in jedem Bild. Bei niedriger Güte und für das
 * Alien, das von oben schaut, bleibt ein ruhiges Glas mit ein paar Lichtstreifen.
 */
import { BufferAttribute, BufferGeometry, Color, DataTexture, Frustum, HalfFloatType, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Sphere, SRGBColorSpace, Vector3, WebGLRenderTarget, type Object3D, type Scene, type WebGLRenderer } from 'three';

import { SPIEGEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

/** So groß ist das Bild, so weit weg darf die Kamera sein, und so oft in der Sekunde entsteht es neu. */
export const GLAS = { breit: 256, weit: 15, jeSekunde: 24 } as const;
const { x: X, z0, z1, y0, y1 } = SPIEGEL, HOCH = Math.round((GLAS.breit * (y1 - y0)) / (z1 - z0));
/** Wer noch schräger hineinschaut, sieht nur noch den Rahmen. */
const FLACH = 0.35;

/** Das ruhige Glas: oben heller als unten, mit zwei schrägen Streifen. */
function ersatz(): DataTexture {
  const n = 32, d = new Uint8Array(n * n * 4), hell = new Color('#dff1f4'), tief = new Color('#9fc6d2'), c = new Color();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const s = x + y * 0.8, streif = (s > 22 && s < 29) || (s > 32 && s < 34.5) ? 0.55 : 0;
    c.copy(tief).lerp(hell, Math.min(1, (y / n) * 0.8 + streif)).convertLinearToSRGB();
    d.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * n + x) * 4);
  }
  const t = new DataTexture(d, n, n);
  Object.assign(t, { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearFilter, needsUpdate: true });
  return t;
}

/** Stellt `k` hinter die Wand, spiegelbildlich zu `auge`, mit dem Glas als Fenster. */
export function hinterGlas(k: PerspectiveCamera, auge: { x: number; y: number; z: number }): void {
  const d = auge.x - X;
  k.position.set(X - d, auge.y, auge.z);
  // Sie schaut nach +x; rechts ist für sie +z.
  k.rotation.set(0, -Math.PI / 2, 0);
  k.updateMatrixWorld(true);
  k.near = d; k.far = d + 60;
  k.projectionMatrix.makePerspective(z0 - auge.z, z1 - auge.z, y1 - auge.y, y0 - auge.y, k.near, k.far, k.coordinateSystem);
  k.projectionMatrixInverse.copy(k.projectionMatrix).invert();
}

export class Spiegelglas {
  readonly netz: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly ruhig = ersatz();
  private bild: WebGLRenderTarget | null = null;
  private readonly kamera = new PerspectiveCamera();
  private readonly blick = new Frustum();
  private readonly m = new Matrix4();
  private readonly kugel = new Sphere(new Vector3(X, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(z1 - z0, y1 - y0) / 2);
  private zuletzt = -Infinity;

  constructor() {
    // Die Ecken sind gerundet wie die Öffnung im Rahmen. Der Ort auf dem Glas ist zugleich der Ort im Bild.
    const r = 0.3, ort: number[] = [X, (y0 + y1) / 2, (z0 + z1) / 2], uv: number[] = [0.5, 0.5], index: number[] = [];
    for (const [z, y, ab] of [[z0 + r, y0 + r, Math.PI], [z1 - r, y0 + r, 1.5 * Math.PI], [z1 - r, y1 - r, 0], [z0 + r, y1 - r, 0.5 * Math.PI]] as const) for (let i = 0; i <= 3; i++) {
      const w = ab + (i / 3) * (Math.PI / 2), a = z + Math.cos(w) * r, b = y + Math.sin(w) * r;
      ort.push(X, b, a); uv.push((a - z0) / (z1 - z0), (b - y0) / (y1 - y0));
    }
    // Von vorn gesehen (von +x) liegt +z links: So herum zeigt die Fläche ins Zimmer.
    for (let i = 1; i <= 16; i++) index.push(0, (i % 16) + 1, i);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(index);
    this.netz = new Mesh(g, new MeshBasicMaterial({ map: this.ruhig }));
    this.netz.name = 'spiegel';
  }

  /** Von oben, wo die Wände abgeschnitten sind, hängt er nicht da. */
  zeige(da: boolean): void { this.netz.visible = da; }

  /** Sieht diese Kamera hinein? */
  lohnt(kamera: PerspectiveCamera): boolean {
    const { x, y, z } = kamera.position, { center } = this.kugel, weit = Math.hypot(x - X, y - center.y, z - center.z);
    if (!this.netz.visible || weit > GLAS.weit || x - X < FLACH || (x - X) / weit < 0.12) return false;
    return this.blick.setFromProjectionMatrix(this.m.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse)).intersectsSphere(this.kugel);
  }

  /**
   * Je Bild, vor dem Haus. `dabei`: Nur das ist im Spiegel zu sehen; alles andere in `szene` und im Haus bleibt für dieses Bild weg. `zeichne` zeichnet mit der
   * gegebenen Kamera, was die Szene sonst noch dafür umstellen muss.
   */
  spiegle(flaeche: WebGLRenderer, szene: Scene, haus: Object3D, dabei: ReadonlySet<Object3D>, kamera: PerspectiveCamera, uhr: number, zeichne: (k: PerspectiveCamera, b: number, h: number) => void): void {
    // Von weit weg stünde darin sonst noch, wer längst weitergelaufen ist.
    if (!this.lohnt(kamera)) { this.netz.material.map = this.ruhig; return; }
    if (uhr - this.zuletzt < 1 / GLAS.jeSekunde && uhr >= this.zuletzt) return;
    this.zuletzt = uhr;
    const bild = (this.bild ??= new WebGLRenderTarget(GLAS.breit, HOCH, { type: HalfFloatType, samples: 2 }));
    hinterGlas(this.kamera, kamera.position);
    const weg: Object3D[] = [this.netz], verstecke = (o: Object3D): void => { if (o.visible && !dabei.has(o) && !('isLight' in o)) weg.push(o); };
    for (const o of szene.children) if (o !== haus) verstecke(o);
    for (const o of haus.children) verstecke(o);
    for (const o of weg) o.visible = false;
    const schatten = flaeche.shadowMap.autoUpdate, vorher = flaeche.getRenderTarget();
    flaeche.shadowMap.autoUpdate = false;
    flaeche.setRenderTarget(bild);
    try { zeichne(this.kamera, GLAS.breit, HOCH); } finally {
      flaeche.setRenderTarget(vorher);
      flaeche.shadowMap.autoUpdate = schatten;
      for (const o of weg) o.visible = true;
    }
    this.netz.material.map = bild.texture;
  }
  /** Die Zeichenfläche wechselt (andere Güte) oder geht: Ihr Bild gilt anderswo nicht. */
  vergiss(): void { this.bild?.dispose(); this.bild = null; this.netz.material.map = this.ruhig; this.zuletzt = -Infinity; }
  entsorgen(): void { this.vergiss(); this.ruhig.dispose(); this.netz.geometry.dispose(); this.netz.material.dispose(); }
}

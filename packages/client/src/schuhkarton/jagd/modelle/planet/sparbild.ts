/**
 * Am alten Handy während der Inkursion: Die Scheiben werden erst klein in ein eigenes Bild gerechnet und dann vergrößert gezeigt. Das teure Programm läuft so nur für
 * knapp ein Drittel der Bildpunkte; der feine Rahmen und alles ringsum bleiben scharf. Gezeichnet wird dafür nur das eine Netz der Scheiben, nicht die Szene.
 */
import { LinearFilter, Mesh, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type BufferGeometry, type Camera, type WebGLRenderer } from 'three';

import { ECKEN } from './shader';

/** So viel der Kantenlänge wird gerechnet. */
export const MASS = 0.55;

export class Sparbild {
  /** Zeigt das kleine Bild auf den Scheiben. */
  readonly anzeige: ShaderMaterial;
  private readonly ziel = new WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly szene = new Scene();
  private readonly flaeche = new Vector4();

  constructor(geometrie: BufferGeometry, teuer: ShaderMaterial) {
    const netz = new Mesh(geometrie, teuer);
    netz.frustumCulled = false;
    this.szene.add(netz);
    this.anzeige = new ShaderMaterial({
      uniforms: { tBild: { value: this.ziel.texture }, uEcke: { value: new Vector2() }, uGroesse: { value: new Vector2(1, 1) } },
      vertexShader: ECKEN,
      fragmentShader: /* glsl */ `uniform sampler2D tBild; uniform vec2 uEcke; uniform vec2 uGroesse;
        void main() { gl_FragColor = vec4(texture2D(tBild, (gl_FragCoord.xy - uEcke) / uGroesse).rgb, 1.0); }`,
    });
  }

  /** Vor dem Zeichnen der Scheiben zu rufen. */
  rechne(maler: WebGLRenderer, kamera: Camera): void {
    const vorher = maler.getRenderTarget(), schatten = maler.shadowMap.autoUpdate;
    maler.getCurrentViewport(this.flaeche);
    const b = Math.max(2, Math.round(this.flaeche.z * MASS)), h = Math.max(2, Math.round(this.flaeche.w * MASS));
    if (this.ziel.width !== b || this.ziel.height !== h) this.ziel.setSize(b, h);
    (this.anzeige.uniforms.uEcke!.value as Vector2).set(this.flaeche.x, this.flaeche.y);
    (this.anzeige.uniforms.uGroesse!.value as Vector2).set(this.flaeche.z, this.flaeche.w);
    maler.shadowMap.autoUpdate = false;
    maler.setRenderTarget(this.ziel);
    maler.render(this.szene, kamera);
    maler.setRenderTarget(vorher);
    maler.shadowMap.autoUpdate = schatten;
  }

  entsorgen(): void {
    this.ziel.dispose();
    this.anzeige.dispose();
  }
}

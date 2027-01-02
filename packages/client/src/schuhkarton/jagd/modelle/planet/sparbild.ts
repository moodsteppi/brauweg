/**
 * Am alten Handy: Die Scheiben werden erst klein in ein eigenes Bild gerechnet und dann vergrößert gezeigt. Das teure Programm läuft so nur für einen Teil der Bildpunkte; der feine Rahmen und alles ringsum
 * bleiben scharf. Je mehr vom Bild der Kasten füllt, desto gröber wird gerechnet: Ganz nah davor und im Film kostet er damit nicht mehr als vom Tischrand aus. Gezeichnet wird dafür nur das eine Netz der
 * Scheiben, nicht die Szene.
 */
import { LinearFilter, Mesh, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type BufferGeometry, type Camera, type Vector3, type WebGLRenderer } from 'three';

import { ECKEN } from './shader';

/** So viel der Kantenlänge wird gerechnet, in Stufen; und so viele Bildpunkte darf das Programm höchstens bekommen. Das für die Inkursion ist das teurere: Dort ist schon die feinste Stufe gröber. */
export const STUFEN = [0.7, 0.6, 0.5, 0.4] as const, HOECHSTENS = { heil: 90_000, bruch: 50_000 } as const;

/** `breit`, `hoch`: das ganze Bild in Bildpunkten. `anteil`: So viel seiner Höhe nimmt ein Meter in der Entfernung des Kastens ein. `seite`: so viele Meter hat der Kasten über Eck. */
export function stufeFuer(breit: number, hoch: number, anteil: number, seite: number, was: keyof typeof HOECHSTENS): number {
  const kante = seite * anteil * hoch, punkte = Math.min(kante, breit) * Math.min(kante, hoch);
  return STUFEN.find((s, i) => (was === 'heil' || i > 0) && punkte * s * s <= HOECHSTENS[was]) ?? STUFEN.at(-1)!;
}

export class Sparbild {
  /**
   * Zeigt das kleine Bild auf den Scheiben: je einer für die heile Erde und für die Inkursion, mit denselben Werten. Der freie Blick (freiblick.ts) hängt sich an den Stoff, den das Netz beim Aufbau trägt, und
   * schneidet darin das Loch zur eigenen Figur und macht es für das Alien dunkel. In der Inkursion soll beides nicht sein: Mit nur einem Stoff klaffte mitten im Film das Loch.
   */
  readonly anzeige: Readonly<Record<keyof typeof HOECHSTENS, ShaderMaterial>>;
  private readonly ziel = new WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
  private readonly szene = new Scene();
  private readonly netz: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly flaeche = new Vector4();

  constructor(geometrie: BufferGeometry, teuer: ShaderMaterial, private readonly mitte: Vector3, private readonly seite: number) {
    this.netz = new Mesh(geometrie, teuer);
    this.netz.frustumCulled = false;
    this.szene.add(this.netz);
    const werte = { tBild: { value: this.ziel.texture }, uEcke: { value: new Vector2() }, uGroesse: { value: new Vector2(1, 1) } }, stoff = (): ShaderMaterial => new ShaderMaterial({
      uniforms: werte,
      vertexShader: ECKEN,
      fragmentShader: /* glsl */ `uniform sampler2D tBild; uniform vec2 uEcke; uniform vec2 uGroesse;
        void main() { gl_FragColor = vec4(texture2D(tBild, (gl_FragCoord.xy - uEcke) / uGroesse).rgb, 1.0); }`,
    });
    this.anzeige = { heil: stoff(), bruch: stoff() };
  }

  /** Vor dem Zeichnen der Scheiben zu rufen. */
  rechne(maler: WebGLRenderer, kamera: Camera, teuer: ShaderMaterial, was: keyof typeof HOECHSTENS): void {
    const vorher = maler.getRenderTarget(), schatten = maler.shadowMap.autoUpdate, zaehlt = maler.info.autoReset, { ziel, flaeche } = this;
    maler.getCurrentViewport(flaeche);
    // Angelegt ist es für die feinste Stufe, genommen wird davon eine Ecke: Neu anlegen in der Bewegung stockte.
    const b = Math.max(2, Math.ceil(flaeche.z * STUFEN[0])), h = Math.max(2, Math.ceil(flaeche.w * STUFEN[0]));
    if (ziel.width !== b || ziel.height !== h) ziel.setSize(b, h);
    const s = stufeFuer(flaeche.z, flaeche.w, kamera.projectionMatrix.elements[5]! / 2 / Math.max(0.5, kamera.position.distanceTo(this.mitte)), this.seite, was), w = Math.floor(flaeche.z * s), t = Math.floor(flaeche.w * s);
    ziel.viewport.set(0, 0, w, t); ziel.scissor.set(0, 0, w, t); ziel.scissorTest = true;
    (this.anzeige.heil.uniforms.uEcke!.value as Vector2).set(flaeche.x, flaeche.y);
    (this.anzeige.heil.uniforms.uGroesse!.value as Vector2).set((flaeche.z * b) / w, (flaeche.w * h) / t);
    this.netz.material = teuer;
    maler.shadowMap.autoUpdate = false;
    // Sonst finge die Zählung der Aufrufe mitten im Bild von vorn an.
    maler.info.autoReset = false;
    maler.setRenderTarget(ziel);
    maler.render(this.szene, kamera);
    maler.setRenderTarget(vorher);
    maler.shadowMap.autoUpdate = schatten;
    maler.info.autoReset = zaehlt;
  }

  /** Übersetzt diese Stoffe für das kleine Bild, ohne zu zeichnen und ohne darauf zu warten. Für die Leinwand übersetzt wären es andere Programme. */
  uebersetze(maler: WebGLRenderer, kamera: Camera, stoffe: readonly ShaderMaterial[]): void {
    const vorher = maler.getRenderTarget();
    maler.setRenderTarget(this.ziel);
    for (const m of stoffe) { this.netz.material = m; maler.compile(this.szene, kamera); }
    maler.setRenderTarget(vorher);
  }

  entsorgen(): void {
    this.ziel.dispose();
    this.anzeige.heil.dispose(); this.anzeige.bruch.dispose();
  }
}

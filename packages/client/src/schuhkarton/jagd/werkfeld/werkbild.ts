/**
 * Bringt ein Werkfeld über das Bild des Hauses. Auf dem Flug werden beide gezeichnet, mit derselben Kamera und derselben Tiefe: Was davorsteht, verdeckt es noch.
 * Ist die Kamera da und bewegt sich im Haus nichts mehr (pflichtblende.ts), hält die Grafikkarte das Haus als Bild fest, und jedes weitere Bild besteht nur noch
 * daraus und aus dem Werkfeld. Ein schwaches Handy hat so alle Kraft für das Spiel.
 *
 * Dazwischen liegt ein dunkler Rand, der sich um das Feld schließt: Das Licht geht dorthin, wo man arbeitet.
 */
import { BufferGeometry, Float32BufferAttribute, FramebufferTexture, Matrix4, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector2, type Bone, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';

import { DURCHGAENGE, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';

import { losOrt } from '../modelle/klappern';
import { RAUM } from '../modelle/zimmer';
import { istAmTerrarium, type Werkart } from './lage';
import type { Werkfeld } from './werkfeld';

/** Dieses eine Möbel, das lose auf der Küchenzeile steht. */
const steht = (art: 'topf' | 'kessel'): ((b: Bone) => boolean) => { const m = MOEBEL.find((e) => e.art === art)!; return (b) => { const o = losOrt(b); return o?.x === m.x && o.z === m.z; }; };
/** Die Deckel der zwei Tonnen an der Küchenwand. Im Spiel tauschen die Tonnen die Seite; ein Einwurf dahinter in der falschen Farbe führte in die Irre. */
const tonnendeckel = (b: Bone): boolean => { const o = losOrt(b); return !!o && Math.abs(o.z - RAUM.kueche.z0) < 0.5 && o.x > 42 && o.x < 45.6 && o.y < 4; };
const KLO_NR = DURCHGAENGE.find((d) => d.art === 'toilette')!.nr;
/** Bewegliche Teile vom Haus, an deren Stelle das Werkfeld steht: das kleine Regal mit den Tellern, der blaue Kessel, der Suppentopf, das zerschossene Stück Rohr, die Deckel der Tonnen, der Knopf am Fernseher und was über sein Bild fliegt. */
const ERSETZT: Partial<Record<Werkart, (b: Bone) => boolean>> = {
  teller: (b) => /^sabotage-(regal|teller-)/.test(b.name),
  rohr: (b) => b.name.startsWith('sabotage-rohrstueck'),
  fernseher: (b) => /^sabotage-fernseher-(knopf|ufo|strahl)/.test(b.name),
  kessel: steht('kessel'), suppe: steht('topf'), muell: tonnendeckel,
  // Der Deckel steht offen am Spülkasten; im Spiel klappt ein eigener.
  harpune: (b) => b.name === `teil-${KLO_NR}-0`,
};
const WEG = new Matrix4().makeScale(0, 0, 0);

const ECKE = 'varying vec2 vOrt; void main() { vOrt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** So lange braucht das Licht (Sekunden), und so dunkel wird es am Rand. */
const BLENDE = 0.3, DUNKEL = 0.6;
/** Am Terrarium nur ein Hauch: Wer dort arbeitet, muss die Hand kommen sehen. */
const DAEMMER = 0.2;

export class Werkbild {
  /** Zeichnet das Haus ohne die Teile, an deren Stelle das Werkfeld steht. Danach ist alles wieder, wie es war. */
  ohneErsetztes(haus: Object3D, zeichne: () => void): void {
    const f = this.feld && ERSETZT[this.feld.spiel], weg: [Bone, Matrix4][] = [];
    if (f) haus.traverse((o) => { if ((o as Bone).isBone && f(o as Bone)) { weg.push([o as Bone, o.matrix.clone()]); o.matrix.copy(WEG); o.matrixWorldNeedsUpdate = true; } });
    zeichne();
    for (const [b, m] of weg) { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; }
  }
  feld: Werkfeld | null = null;
  private bild: FramebufferTexture | null = null;
  private fest = false;
  private dunkel = 0;
  private readonly alles = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  private readonly szene = new Scene();
  private readonly auge = new OrthographicCamera();
  /** Die Werte im Bild sind schon fertige Bildschirmfarben, also nichts mehr umrechnen. */
  private readonly haus = new ShaderMaterial({ uniforms: { uBild: { value: null } }, vertexShader: ECKE, fragmentShader: 'uniform sampler2D uBild; varying vec2 vOrt; void main() { gl_FragColor = vec4(texture2D(uBild, vOrt * 0.5 + 0.5).rgb, 1.0); }', depthTest: false, depthWrite: false });
  private readonly rand = new ShaderMaterial({ uniforms: { uDunkel: { value: 0 } }, vertexShader: ECKE, fragmentShader: 'uniform float uDunkel; varying vec2 vOrt; void main() { gl_FragColor = vec4(0.08, 0.07, 0.12, uDunkel * mix(0.5, 1.0, smoothstep(0.35, 1.25, length(vOrt)))); }', depthTest: false, depthWrite: false, transparent: true });
  private readonly netze = [this.haus, this.rand].map((m, i) => { const n = new Mesh(this.alles, m); n.frustumCulled = false; n.renderOrder = i; this.szene.add(n); return n; });

  /** Das Haus ist gerade gezeichnet worden; jetzt kommt das Feld darüber. `da`: Die Kamera steht davor. */
  dazu(r: WebGLRenderer, kamera: PerspectiveCamera, dt: number, da: boolean): void {
    this.fest = false;
    this.lege(r, kamera, dt, da, false);
  }
  /** Das Haus steht still. Gibt es noch kein Bild davon, macht `zeichneHaus` eines. */
  allein(r: WebGLRenderer, kamera: PerspectiveCamera, dt: number, zeichneHaus: () => void): void {
    if (!this.feld) return;
    if (!this.fest) { zeichneHaus(); this.halteFest(r); }
    this.lege(r, kamera, dt, true, true);
  }
  private halteFest(r: WebGLRenderer): void {
    const g = r.getDrawingBufferSize(new Vector2());
    if (this.bild?.image.width !== g.x || this.bild.image.height !== g.y) { this.bild?.dispose(); this.bild = new FramebufferTexture(g.x, g.y); }
    r.copyFramebufferToTexture(this.bild);
    this.haus.uniforms.uBild!.value = this.bild;
    this.fest = true;
  }
  private lege(r: WebGLRenderer, kamera: PerspectiveCamera, dt: number, da: boolean, ausBild: boolean): void {
    this.dunkel = Math.min(this.feld && istAmTerrarium(this.feld.spiel) ? DAEMMER : DUNKEL, Math.max(0, this.dunkel + ((da && this.feld ? 1 : -1) * dt * DUNKEL) / BLENDE));
    if (!this.feld && this.dunkel === 0) return;
    const auto = r.autoClear;
    r.autoClear = false;
    this.rand.uniforms.uDunkel!.value = this.dunkel;
    this.netze[0]!.visible = ausBild; this.netze[1]!.visible = this.dunkel > 0;
    if (ausBild || this.dunkel > 0) r.render(this.szene, this.auge);
    // Steht man davor, gehört alles davor dem Feld: Ein Stuhlbein im Weg ließe sich nicht wegräumen.
    // Am Terrarium nicht: Dort steht nichts davor, und die Hand, die von oben kommt, muss man sehen.
    if (da && !(this.feld && istAmTerrarium(this.feld.spiel))) r.clearDepth();
    if (this.feld) r.render(this.feld.szene, kamera);
    r.autoClear = auto;
  }
  entsorgen(): void { this.bild?.dispose(); this.haus.dispose(); this.rand.dispose(); this.alles.dispose(); }
}

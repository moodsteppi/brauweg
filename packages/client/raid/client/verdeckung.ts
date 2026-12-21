// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/verdeckung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Umgebungsverdeckung (GTAO) als Nachbearbeitung – nur PC-Stufe: dunkelt Ecken, Mauerfüße, Fugen zwischen Häusern
// und Kontaktstellen von Möbeln/Figuren ab. Kostet einen zweiten Szenendurchlauf (Normalen), daher nie auf dem Handy.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class Verdeckung {
  private composer: EffectComposer;
  /** Zwischenbild der Szene (linear) – Vorab-Übersetzen muss hierhin zielen, sonst andere Programme */
  readonly ziel: THREE.WebGLRenderTarget;
  readonly ao: GTAOPass;
  constructor(renderer: THREE.WebGLRenderer, private szene: THREE.Scene, kamera: THREE.PerspectiveCamera) {
    const g = renderer.getDrawingBufferSize(new THREE.Vector2());
    const ziel = new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, samples: 4 });
    this.ziel = ziel;
    this.composer = new EffectComposer(renderer, ziel);
    this.composer.addPass(new RenderPass(szene, kamera));
    this.ao = new GTAOPass(szene, kamera, g.x, g.y);
    // Maßstab Stadt: Radius 1,6 m reicht für Mauerfuß und Hausecken, ohne ganze Gassen zu verdunkeln
    this.ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 2.0, thickness: 1.2, scale: 1.0, samples: 16 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    this.ao.blendIntensity = 0.6;
    // Durchsichtiges ohne Tiefe (Mündungsblitz, Rauch, Leuchtspur, Blutflecken, Glas) nicht in den Normalen-/Tiefendurchlauf:
    // sonst stand z. B. die Rauchwolke vor der Waffe als feste Fläche in der Tiefe und dunkelte ein großes Viereck dahinter ab
    const ao = this.ao as unknown as { _overrideVisibility(): void; _visibilityCache: THREE.Object3D[] };
    ao._overrideVisibility = () => {
      szene.traverse((o) => {
        if (!o.visible) return;
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        // alphaTest (Laub, Reisig, Schilder): der Normalendurchlauf kennt keine Ausschnitte und zeichnete volle Vierecke – blaue Flecken um Baumkronen
        const ohneTiefe = m && !Array.isArray(m) && ((m.transparent && !m.depthWrite) || m.alphaTest > 0);
        if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite || ohneTiefe) { o.visible = false; ao._visibilityCache.push(o); }
      });
    };
    this.composer.addPass(this.ao);
    this.composer.addPass(new OutputPass());
  }
  /** 21.12.: der Composer merkt sich das Pixelverhältnis vom Anfang – die dynamische Auflösung wirkte mit Verdeckung deshalb gar nicht */
  groesse(b: number, h: number) { (this.composer as unknown as { _pixelRatio: number })._pixelRatio = this.composer.renderer.getPixelRatio(); this.composer.setSize(b, h); }
  // Zählung (renderer.info) je Bild statt je Durchgang, damit die Lastprobe alle Durchgänge sieht
  // 20.12. (`notizen/renderzahl.cjs`: zwei Szenendurchläufe je Bild = zweimal scene.updateMatrixWorld über ~2.500 Knoten, je 0,9 ms):
  // Lagen einmal vorher rechnen, in den beiden Durchläufen nicht noch einmal
  zeichnen() {
    const i = this.composer.renderer.info; i.autoReset = false; i.reset();
    const sz = this.szene; sz.updateMatrixWorld(); sz.matrixWorldAutoUpdate = false;
    // 21.12.: Schattenkarte nur im ersten Durchlauf – der Normalendurchlauf zeichnete sie jedes Bild ein zweites Mal
    const sm = this.composer.renderer.shadowMap, auto = sm.autoUpdate;
    if (auto) { sm.autoUpdate = false; sm.needsUpdate = true; }
    try { this.composer.render(); } finally { sz.matrixWorldAutoUpdate = true; sm.autoUpdate = auto; }
  }
}

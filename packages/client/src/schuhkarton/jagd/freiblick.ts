/**
 * Blendet aus, was zwischen Kamera und eigener Figur steht: Plattformen, Stützen, Dächer. Die Arena ist EIN Netz, einzelne
 * Plattformen lassen sich darin nicht verstecken. Deshalb entscheidet jeder Bildpunkt selbst, ob er im Weg liegt: Ein
 * Kegel von der Kamera zur Figur bleibt frei, sein Rand löst sich in Punkte auf statt in Glas (das bräuchte Sortieren).
 *
 * Der Ort eines Bildpunkts kommt aus `gl_FragCoord`, nicht aus einem eigenen Varying: So passt derselbe Zusatz vor
 * jeden Stoff, auch vor die mit Gelenken, ohne dessen Eckenrechnung zu kennen.
 */
import { Vector3, Vector4, type Material, type Object3D, type PerspectiveCamera } from 'three';

const KOPF = /* glsl */ `
uniform vec4 uFreiFigur; // Figur aus Sicht der Kamera, w = an
uniform vec4 uFreiBild;  // Bildgröße in Punkten, halbe Öffnung waagerecht und senkrecht
uniform vec4 uFreiOben;  // Himmelsrichtung aus Sicht der Kamera, w = Höhe, unter der nichts verschwindet (ab Kamera)
void freierBlick() {
  if (uFreiFigur.w < 0.5) return;
  float tief = 1.0 / gl_FragCoord.w;
  vec3 p = vec3((gl_FragCoord.xy / uFreiBild.xy * 2.0 - 1.0) * uFreiBild.zw * tief, -tief);
  float t = dot(p, uFreiFigur.xyz) / dot(uFreiFigur.xyz, uFreiFigur.xyz);
  if (t > 0.9 || dot(p, uFreiOben.xyz) < uFreiOben.w) return;
  float weite = mix(0.35, 0.85, clamp(t, 0.0, 1.0));
  float rand = length(p - uFreiFigur.xyz * t) / weite + smoothstep(0.78, 0.9, t);
  float korn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (rand < 0.72 + 0.28 * korn) discard;
}
`;

/** Für den Test einzeln: Zusatz vor `main`, Aufruf als Erstes darin. */
export const mitFreiblick = (fragment: string): string => fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${KOPF}${m}\n  freierBlick();`);

export class Freiblick {
  private readonly u = { uFreiFigur: { value: new Vector4(0, 0, -1, 0) }, uFreiBild: { value: new Vector4(1, 1, 1, 1) }, uFreiOben: { value: new Vector4(0, 1, 0, 0) } };
  private readonly schon = new WeakSet<Material>();
  private readonly v = new Vector3();

  /** Alle Stoffe unter `wurzel`. Vor dem ersten Zeichnen rufen, sonst steht das Programm schon ohne den Zusatz. */
  anwenden(wurzel: Object3D): void {
    wurzel.traverse((o) => {
      const m = (o as { material?: Material | Material[] }).material;
      for (const s of Array.isArray(m) ? m : m ? [m] : []) this.stoff(s);
    });
  }

  private stoff(m: Material): void {
    if (this.schon.has(m)) return;
    this.schon.add(m);
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      vorher.call(m, s, r);
      Object.assign(s.uniforms, this.u);
      s.fragmentShader = mitFreiblick(s.fragmentShader);
    };
    // Ohne eigenen Schlüssel nähme three das Programm desselben Stoffs aus einer Szene ohne Freiblick.
    m.customProgramCacheKey = () => `${schluessel.call(m)}|frei`;
    m.needsUpdate = true;
  }

  /** Je Bild, nachdem die Kamera steht. `fuss` ist der Ort der Füße, `null` schaltet ab. */
  stelle(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number } | null, breite: number, hoehe: number): void {
    const f = this.u.uFreiFigur.value;
    if (!fuss) { f.w = 0; return; }
    kamera.updateMatrixWorld();
    this.v.set(fuss.x, fuss.y + 0.6, fuss.z).applyMatrix4(kamera.matrixWorldInverse);
    f.set(this.v.x, this.v.y, this.v.z, 1);
    const h = Math.tan((kamera.fov * Math.PI) / 360);
    this.u.uFreiBild.value.set(breite, hoehe, h * kamera.aspect, h);
    this.v.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse);
    // Der Boden unter den Füßen bleibt. Schaut die Kamera von unten herauf, zählt ihre eigene Höhe.
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, Math.min(fuss.y + 0.06 - kamera.position.y, -0.3));
  }
}

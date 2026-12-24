/**
 * Blendet aus, was zwischen Kamera und eigener Figur steht: Plattformen, Stützen, Dächer. Die Arena ist EIN Netz, einzelne
 * Plattformen lassen sich darin nicht verstecken. Deshalb entscheidet jeder Bildpunkt selbst, ob er im Weg liegt: Ein
 * Kegel von der Kamera zur Figur bleibt frei, sein Rand löst sich in Punkte auf statt in Glas (das bräuchte Sortieren).
 *
 * Der Ort eines Bildpunkts kommt aus `gl_FragCoord`, nicht aus einem eigenen Varying: So passt derselbe Zusatz vor
 * jeden Stoff, auch vor die mit Gelenken, ohne dessen Eckenrechnung zu kennen.
 */
import { Vector2, Vector3, Vector4, type Material, type Object3D, type PerspectiveCamera } from 'three';

const KOPF = /* glsl */ `
uniform vec4 uFreiFigur; // Figur aus Sicht der Kamera, w = so viel davor bleibt stehen; 0 = aus
uniform vec4 uFreiBild;  // Bildgröße in Punkten, halbe Öffnung waagerecht und senkrecht
uniform vec4 uFreiOben;  // Himmelsrichtung aus Sicht der Kamera, w = Höhe, unter der nichts verschwindet (ab Kamera)
uniform vec2 uFreiNah;   // Tiefe, bis zu der nichts steht, und ab der alles steht
uniform vec4 uFreiHand;  // Hand aus Sicht der Kamera, w = weiter weg von ihr steht nichts; 0 = aus
void freierBlick() {
  float tief = 1.0 / gl_FragCoord.w;
  float korn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (tief < mix(uFreiNah.x, uFreiNah.y, korn)) discard;
  if (uFreiFigur.w + uFreiHand.w <= 0.0) return;
  vec3 p = vec3((gl_FragCoord.xy / uFreiBild.xy * 2.0 - 1.0) * uFreiBild.zw * tief, -tief);
  if (uFreiHand.w > 0.0 && length(p - uFreiHand.xyz) > uFreiHand.w * (1.0 + 0.15 * korn)) discard;
  if (uFreiFigur.w <= 0.0) return;
  float weg = length(uFreiFigur.xyz), t = dot(p, uFreiFigur.xyz) / (weg * weg);
  // Knapp vor der Figur ist Schluss, sonst löste sich auf, woran sie lehnt. Von weit oben zählt der Abstand, nicht der Anteil.
  float bis = max(0.9, 1.0 - uFreiFigur.w / weg);
  if (t > bis || dot(p, uFreiOben.xyz) < uFreiOben.w) return;
  float weite = mix(0.35, 0.85, clamp(t, 0.0, 1.0));
  float rand = length(p - uFreiFigur.xyz * t) / weite + smoothstep(2.2 * bis - 1.2, bis, t);
  if (rand < 0.72 + 0.28 * korn) discard;
}
`;

/** So hoch über der Fläche liegt die Mitte der Hand, und so weit um sie herum sieht das Alien etwas von sich (m). */
const HANDMITTE = 4.5, ARM = 6.5;
/** Dasselbe, solange sie nur schwebt: Hand und Ärmelrand, mehr nicht. Am Handy lag sonst ein Drittel des Felds unter dem Arm. */
const ARM_RUHT = 3.2;

/** Für den Test einzeln: Zusatz vor `main`, Aufruf als Erstes darin. */
/**
 * Ein zweites Mal ändert nichts. Der Stoff der Bauvorschau ruft beim Übersetzen den Bastelstoff auf, von dem er
 * abstammt, und der trägt den Freiblick schon. Stünde er doppelt darin, bräche das Programm ab und die Vorschau bliebe
 * unsichtbar.
 */
export const mitFreiblick = (fragment: string): string => fragment.includes('freierBlick();') ? fragment : fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${KOPF}${m}\n  freierBlick();`);

export class Freiblick {
  private readonly u = { uFreiFigur: { value: new Vector4(0, 0, -1, 0) }, uFreiBild: { value: new Vector4(1, 1, 1, 1) }, uFreiOben: { value: new Vector4(0, 1, 0, 0) }, uFreiNah: { value: new Vector2(0, 0) }, uFreiHand: { value: new Vector4(0, 0, 0, 0) } };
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

  /**
   * Löst auf, was der Kamera näher ist als das, worauf sie schaut: Der eigene Arm des Alien reicht von hinten über sie
   * hinweg und läge sonst quer über der halben Arena. `ziel` ist die Stelle unter der Hand; Finger und
   * Handrücken bleiben stehen, dahinter löst sich der Arm auf. Liegt die Hand vorn und hoch, reicht die Tiefe allein
   * nicht: Dann stünde der eigene Kopf mitten in der Übersicht. Deshalb verschwindet auch, was seitlich weit weg ist.
   * `ruhe` von 0 bis 1: wie weit sich der Arm bis auf die Hand zurückgezogen hat, weil sie gerade nichts tut.
   * `alles`: Es geschieht mehr als an dieser Hand, die Druckwelle beim Klopfen oder die zweite Hand am anderen Ende.
   */
  naehe(kamera: PerspectiveCamera, ziel: { x: number; y: number; z: number }, alles = false, ruhe = 0): void {
    kamera.updateMatrixWorld();
    const p = this.v.set(ziel.x, ziel.y, ziel.z).applyMatrix4(kamera.matrixWorldInverse), tief = -p.z;
    this.u.uFreiNah.value.set(tief - 9, tief - 8.4);
    p.set(ziel.x, ziel.y + HANDMITTE, ziel.z).applyMatrix4(kamera.matrixWorldInverse);
    this.u.uFreiHand.value.set(p.x, p.y, p.z, alles ? 0 : ARM + (ARM_RUHT - ARM) * ruhe);
  }

  /** Je Bild, nachdem die Kamera steht. `fuss` ist der Ort der Füße, `null` schaltet ab. `schwebt`: Es gibt keinen Boden, der stehen bleiben müsste. */
  stelle(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number } | null, breite: number, hoehe: number, schwebt = false): void {
    const f = this.u.uFreiFigur.value, h = Math.tan((kamera.fov * Math.PI) / 360);
    this.u.uFreiBild.value.set(breite, hoehe, h * kamera.aspect, h);
    if (!fuss) { f.w = 0; return; }
    kamera.updateMatrixWorld();
    this.v.set(fuss.x, fuss.y + 0.6, fuss.z).applyMatrix4(kamera.matrixWorldInverse);
    // Die Finger liegen an der Figur an; von ihnen darf nichts davor stehen bleiben.
    f.set(this.v.x, this.v.y, this.v.z, schwebt ? 0.01 : 0.36);
    this.v.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse);
    // Der Boden unter den Füßen bleibt. Schaut die Kamera von unten herauf, zählt ihre eigene Höhe.
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, schwebt ? -1e4 : Math.min(fuss.y + 0.06 - kamera.position.y, -0.3));
  }
}

/**
 * Blendet aus, was zwischen Kamera und eigener Figur steht: Plattformen, Stützen, Dächer. Die Arena ist EIN Netz, einzelne
 * Plattformen lassen sich darin nicht verstecken. Deshalb entscheidet jeder Bildpunkt selbst, ob er im Weg liegt: Ein
 * Kegel von der Kamera zur Figur bleibt frei, sein Rand löst sich in Punkte auf statt in Glas (das bräuchte Sortieren).
 *
 * Der Ort eines Bildpunkts kommt aus `gl_FragCoord`, nicht aus einem eigenen Varying: So passt derselbe Zusatz vor
 * jeden Stoff, auch vor die mit Gelenken, ohne dessen Eckenrechnung zu kennen.
 */
import { Vector2, Vector3, Vector4, type Material, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';

import { INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';

const KOPF = /* glsl */ `
uniform vec4 uFreiFigur; // Figur aus Sicht der Kamera, w = so viel davor bleibt stehen; 0 = aus
uniform vec4 uFreiBild;  // Bildgröße in Punkten, halbe Öffnung waagerecht und senkrecht
uniform vec4 uFreiOben;  // Himmelsrichtung aus Sicht der Kamera, w = Höhe, unter der nichts verschwindet (ab Kamera)
uniform vec2 uFreiNah;   // Tiefe, bis zu der nichts steht, und ab der alles steht
uniform vec4 uFreiHand;  // Hand aus Sicht der Kamera, w = weiter weg von ihr steht nichts; 0 = aus
uniform vec4 uFreiX;     // Achse +x der Arena aus Sicht der Kamera, w = x der Kamera
uniform vec4 uFreiZ;     // dasselbe für +z
void freierBlick() {
  ZEICHEN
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
  // Die Wände des Kartons bleiben ganz: Streift der Kegel sie von innen, sähe man hinaus.
  float x = dot(p, uFreiX.xyz) + uFreiX.w, z = dot(p, uFreiZ.xyz) + uFreiZ.w;
  if (x < WAND_X0 || x > WAND_X1 || z < WAND_Z0) return;
  float weite = mix(0.35, 0.85, clamp(t, 0.0, 1.0));
  float rand = length(p - uFreiFigur.xyz * t) / weite + smoothstep(2.2 * bis - 1.2, bis, t);
  if (rand < 0.72 + 0.28 * korn) discard;
}
`.replace('WAND_X0', (INNEN.x0 + 0.12).toFixed(2)).replace('WAND_X1', (INNEN.x1 - 0.12).toFixed(2)).replace('WAND_Z0', (INNEN.z0 + 0.12).toFixed(2));
const innen = (p: { x: number; z: number }): boolean => p.x >= INNEN.x0 && p.x <= INNEN.x1 && p.z >= INNEN.z0;

/** So hoch über der Fläche liegt die Mitte der Hand, und so weit um sie herum sieht das Alien etwas von sich (m). */
const HANDMITTE = 4.5, ARM = 6.5;
/** Dasselbe, solange sie nur schwebt: Hand und Ärmelrand, mehr nicht. Am Handy lag sonst ein Drittel des Felds unter dem Arm. */
const ARM_RUHT = 3.2;

/**
 * Handschatten und Druckwelle stecken im selben Netz wie der Arm (`alien/zeichen.ts`) und haben als Einziges darin weniger als
 * volle Deckung. Für das Alien ist der Schatten die einzige Zielmarke. Er liegt auf der Fläche, viereinhalb Meter unter der
 * Hand, und verschwände sonst mit dem ruhenden Arm. Gefragt wird, ob der Arm überhaupt gekürzt wird, nach Tiefe oder nach Abstand:
 * In sehr flachen Fenstern steht die Kamera so nah am Sims, dass nur noch der Abstand kürzt. Solange ein Mensch spielt (beides 0),
 * gibt es dafür keinen Grund.
 */
const ZEICHEN = 'if ((uFreiNah.y > 0.0 || uFreiHand.w > 0.0) && vDeckung < 0.95) return;';

/** Für den Test einzeln: Zusatz vor `main`, Aufruf als Erstes darin. */
/**
 * Ein zweites Mal ändert nichts. Der Stoff der Bauvorschau ruft beim Übersetzen den Bastelstoff auf, von dem er
 * abstammt, und der trägt den Freiblick schon. Stünde er doppelt darin, bräche das Programm ab und die Vorschau bliebe
 * unsichtbar.
 */
export const mitFreiblick = (fragment: string): string => fragment.includes('freierBlick();') ? fragment : fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${KOPF.replace('ZEICHEN', fragment.includes('varying float vDeckung') ? ZEICHEN : '')}${m}\n  freierBlick();`);

type Werte = Record<string, { value: Vector2 | Vector4 }>;
/**
 * Der Bastelstoff gehört beiden Szenen, solange die Güte wechselt. Jede hat ihre eigene Zeichenfläche, und die sagt beim
 * Übersetzen, wessen Werte gelten. Hängte die neue ihre einfach hinten an, übersetzte die alte den Stoff noch einmal und
 * zeichnete bis zum Tausch mit fremden Werten.
 */
const JE_STOFF = new WeakMap<Material, WeakMap<object, Werte>>();
/** Ohne Zeichenfläche, nur im Test. */
const OHNE = {};

export class Freiblick {
  constructor(private readonly flaeche: WebGLRenderer | null = null) {}
  private readonly u = { uFreiFigur: { value: new Vector4(0, 0, -1, 0) }, uFreiBild: { value: new Vector4(1, 1, 1, 1) }, uFreiOben: { value: new Vector4(0, 1, 0, 0) }, uFreiNah: { value: new Vector2(0, 0) }, uFreiHand: { value: new Vector4(0, 0, 0, 0) }, uFreiX: { value: new Vector4(0, 0, 0, 1) }, uFreiZ: { value: new Vector4(0, 0, 0, 1) } };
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
    const da = JE_STOFF.get(m), werte = da ?? new WeakMap<object, Werte>();
    werte.set(this.flaeche ?? OHNE, this.u);
    if (da) return;
    JE_STOFF.set(m, werte);
    const vorher = m.onBeforeCompile, schluessel = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      vorher.call(m, s, r);
      Object.assign(s.uniforms, werte.get(r ?? OHNE));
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

  /** Nimmt `naehe` zurück: Von hier an steht wieder alles. */
  ganz(): void { this.u.uFreiNah.value.set(0, 0); this.u.uFreiHand.value.w = 0; }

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
    // Sie steht dann genau 0,3 m (`LUFT` in kamera.ts) über ihm: Eine Grenze bei 0,3 überließ ihn der Rundung, und er zerfiel in Punkte.
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, schwebt ? -1e4 : Math.min(fuss.y + 0.06 - kamera.position.y, -0.22));
    // Sind beide im Karton, steht nie eine Wand zwischen ihnen. Von draußen muss der Blick durch sie hindurch; dann zählt die feste Stelle in der Mitte.
    const drin = innen(kamera.position) && innen(fuss), mitte = (INNEN.x0 + INNEN.x1) / 2;
    this.v.set(1, 0, 0).transformDirection(kamera.matrixWorldInverse).multiplyScalar(+drin);
    this.u.uFreiX.value.set(this.v.x, this.v.y, this.v.z, drin ? kamera.position.x : mitte);
    this.v.set(0, 0, 1).transformDirection(kamera.matrixWorldInverse).multiplyScalar(+drin);
    this.u.uFreiZ.value.set(this.v.x, this.v.y, this.v.z, drin ? kamera.position.z : mitte);
  }
}

/**
 * Entscheidet je Bildpunkt, was von Haus, Gläsern und Arm zu sehen ist. Das Haus ist EIN Netz, einzelne Wände oder Tische lassen sich
 * darin nicht verstecken. Drei Dinge:
 *
 *  - Beim Menschen bleibt ein Kegel von der Kamera zur eigenen Figur frei: Tischplatten, Fußboden über dem Kriechgang, Möbel.
 *  - Steht die Kamera in einem anderen Raum als die Figur, fallen die Wände davor ganz weg. Ein Kegel reichte dafür nicht: Man sähe
 *    durch ein Loch in eine Tapete.
 *  - Beim Alien sind die Räume dunkel, in denen seine Hand nicht ist. Das ist keine Zierde: Was dort geschieht, schickt der Server
 *    nicht, und ein heller leerer Raum sähe aus, als wäre niemand darin.
 *
 * Ränder lösen sich in Punkte auf statt in Glas (das bräuchte Sortieren). Der Ort eines Bildpunkts kommt aus `gl_FragCoord`, nicht aus
 * einem eigenen Varying: So passt derselbe Zusatz vor jeden Stoff, auch vor die mit Gelenken, ohne dessen Eckenrechnung zu kennen.
 */
import { Vector2, Vector3, Vector4, type Material, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';

import { INNEN, klemme, LINIE, raumBei, RAUMNAMEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Punkt, Raum } from '@brauweg/schuhkarton-kern/jagd/typen';

/** Bis hier bleibt eine weggefallene Wand als Kante stehen: Man sieht noch, wo sie ist. */
const FUSSLEISTE = 0.2;
/** Halbe Wanddicke samt Tapete und Bildern. Möbel stehen weiter weg. */
const NEBEN = 0.26;
const zahl = (n: number): string => n.toFixed(2);

const KOPF = /* glsl */ `
uniform vec4 uFreiFigur; // Figur aus Sicht der Kamera, w = so viel davor bleibt stehen; 0 = aus
uniform vec4 uFreiBild;  // Bildgröße in Punkten, halbe Öffnung waagerecht und senkrecht
uniform vec4 uFreiOben;  // Himmelsrichtung aus Sicht der Kamera, w = Höhe, unter der nichts verschwindet (ab Kamera)
uniform vec2 uFreiNah;   // Tiefe, bis zu der nichts steht, und ab der alles steht
uniform vec4 uFreiHand;  // Hand aus Sicht der Kamera, w = weiter weg von ihr steht nichts; 0 = aus
uniform vec4 uFreiX;     // Achse +x des Hauses aus Sicht der Kamera, w = x der Kamera
uniform vec4 uFreiZ;     // dasselbe für +z
uniform vec2 uFreiWand;  // wie weit die Wände vor der Figur weg sind (0 bis 1), und die Höhe des Fußbodens ab Kamera
uniform float uFreiRaum[5]; // Helligkeit je Raum, Reihenfolge wie RAUMNAMEN
uniform float uFreiDunkel;  // 0 = alle Räume hell
vec3 freiPunkt() {
  float tief = 1.0 / gl_FragCoord.w;
  return vec3((gl_FragCoord.xy / uFreiBild.xy * 2.0 - 1.0) * uFreiBild.zw * tief, -tief);
}
void freierBlick() {
  ZEICHEN
  float tief = 1.0 / gl_FragCoord.w;
  float korn = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (tief < mix(uFreiNah.x, uFreiNah.y, korn)) discard;
  if (uFreiFigur.w + uFreiHand.w <= 0.0) return;
  vec3 p = freiPunkt();
  if (uFreiHand.w > 0.0 && length(p - uFreiHand.xyz) > uFreiHand.w * (1.0 + 0.15 * korn)) discard;
  if (uFreiFigur.w <= 0.0) return;
  float weg = length(uFreiFigur.xyz), t = dot(p, uFreiFigur.xyz) / (weg * weg), hoch = dot(p, uFreiOben.xyz);
  // Knapp vor der Figur ist Schluss, sonst löste sich auf, woran sie lehnt. Von weit oben zählt der Abstand, nicht der Anteil.
  float bis = max(0.9, 1.0 - uFreiFigur.w / weg);
  if (t > bis) return;
  if (uFreiWand.x > 0.0 && hoch > uFreiWand.y + LEISTE) {
    float x = dot(p, uFreiX.xyz) + uFreiX.w, z = dot(p, uFreiZ.xyz) + uFreiZ.w;
    bool wand = abs(x - L1) < NEBEN || abs(x - L2) < NEBEN || (abs(z - LQ) < NEBEN && (x < L1 || x > L2)) || x < X0 || x > X1 || z < Z0 || z > Z1;
    if (wand && korn < uFreiWand.x * smoothstep(bis, bis - 0.1, t)) discard;
  }
  if (hoch < uFreiOben.w) return;
  float weite = mix(0.35, 0.85, clamp(t, 0.0, 1.0));
  float rand = length(p - uFreiFigur.xyz * t) / weite + smoothstep(2.2 * bis - 1.2, bis, t);
  if (rand < 0.72 + 0.28 * korn) discard;
}
void freiesLicht() {
  if (uFreiDunkel <= 0.0) return;
  vec3 p = freiPunkt();
  float x = dot(p, uFreiX.xyz) + uFreiX.w, z = dot(p, uFreiZ.xyz) + uFreiZ.w;
  if (x < X0 - AUSSEN || x > X1 + AUSSEN || z < Z0 - AUSSEN || z > Z1 + AUSSEN) return;
  float hell = x < L1 ? (z < LQ ? uFreiRaum[RAUM_KINDER] : uFreiRaum[RAUM_START]) : x < L2 ? uFreiRaum[RAUM_FLUR] : (z < LQ ? uFreiRaum[RAUM_KUECHE] : uFreiRaum[RAUM_WOHN]);
  gl_FragColor.rgb *= mix(vec3(1.0), mix(vec3(0.3, 0.33, 0.46), vec3(1.0), hell), uFreiDunkel);
}
`.replace(/RAUM_([A-Z]+)/g, (_, n: string) => String(RAUMNAMEN.indexOf(n.toLowerCase() as Raum)))
  .replace(/\bL1\b/g, zahl(LINIE.x1)).replace(/\bL2\b/g, zahl(LINIE.x2)).replace(/\bLQ\b/g, zahl(LINIE.z))
  .replace(/\bX0\b/g, zahl(INNEN.x0)).replace(/\bX1\b/g, zahl(INNEN.x1)).replace(/\bZ0\b/g, zahl(INNEN.z0)).replace(/\bZ1\b/g, zahl(INNEN.z1))
  .replace(/\bNEBEN\b/g, zahl(NEBEN)).replace(/\bLEISTE\b/g, zahl(FUSSLEISTE)).replace(/\bAUSSEN\b/g, '0.41');

/** So hoch über der Fläche liegt die Mitte der Hand, und so weit um sie herum sieht das Alien etwas von sich (m). */
const HANDMITTE = 4.5, ARM = 6.5;
/** Dasselbe, solange sie nur schwebt: Hand und Ärmelrand, mehr nicht. Am Handy lag sonst ein Drittel des Felds unter dem Arm. */
const ARM_RUHT = 3.2;

/**
 * Handschatten und Druckwelle stecken im selben Netz wie der Arm (`alien/zeichen.ts`) und haben als Einziges darin weniger als
 * volle Deckung. Für das Alien ist der Schatten die einzige Zielmarke. Er liegt auf der Fläche, viereinhalb Meter unter der
 * Hand, und verschwände sonst mit dem ruhenden Arm. Gefragt wird, ob der Arm überhaupt gekürzt wird, nach Tiefe oder nach Abstand.
 * Solange ein Mensch spielt (beides 0), gibt es dafür keinen Grund.
 */
const ZEICHEN = 'if ((uFreiNah.y > 0.0 || uFreiHand.w > 0.0) && vDeckung < 0.95) return;';

/** Für den Test einzeln: Aus dem `main` des Stoffs wird ein Teil, davor steht der freie Blick, dahinter das Licht. Ein zweites Mal ändert nichts. */
export function mitFreiblick(fragment: string): string {
  if (fragment.includes('freierBlick();')) return fragment;
  const kopf = KOPF.replace('ZEICHEN', fragment.includes('varying float vDeckung') ? ZEICHEN : '');
  return `${fragment.replace(/void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/, (m) => `${kopf}${m.replace('main', 'freiHaupt')}`)}\nvoid main() {\n  freierBlick();\n  freiHaupt();\n  freiesLicht();\n}\n`;
}

type Werte = Record<string, { value: Vector2 | Vector4 | number | number[] }>;
/**
 * Der Stoff der Modelle gehört beiden Szenen, solange die Güte wechselt. Jede hat ihre eigene Zeichenfläche, und die sagt beim
 * Übersetzen, wessen Werte gelten. Hängte die neue ihre einfach hinten an, übersetzte die alte den Stoff noch einmal und
 * zeichnete bis zum Tausch mit fremden Werten.
 */
const JE_STOFF = new WeakMap<Material, WeakMap<object, Werte>>();
/** Ohne Zeichenfläche, nur im Test. */
const OHNE = {};

/** Je Sekunde: wie schnell Wände verschwinden und wiederkommen, und wie schnell das Licht in einem Raum an- und ausgeht. */
const WAND_RATE = 14, LICHT_RATE = 7;
/** So weit vor der Wand fängt sie an zu verschwinden, sonst führe die Kamera hindurch, solange sie noch da ist. */
const WANDNAEHE = 0.7;

/** Steht zwischen den beiden eine Wand? Räume sind Rechtecke: Wer im selben ist, sieht sich. */
export function wandZwischen(kamera: Punkt, figur: Punkt): boolean {
  const r = raumBei(figur.x, figur.z), drin = r !== null && [-1, 1].every((s) => raumBei(kamera.x + s * WANDNAEHE, kamera.z) === r && raumBei(kamera.x, kamera.z + s * WANDNAEHE) === r);
  if (r !== null) return !drin;
  // Im Garten stört nur, was vom Haus aus davor liegt.
  return raumBei(kamera.x, kamera.z) !== null;
}

export class Freiblick {
  constructor(private readonly flaeche: WebGLRenderer | null = null) {}
  private readonly u = {
    uFreiFigur: { value: new Vector4(0, 0, -1, 0) }, uFreiBild: { value: new Vector4(1, 1, 1, 1) }, uFreiOben: { value: new Vector4(0, 1, 0, 0) },
    uFreiNah: { value: new Vector2(0, 0) }, uFreiHand: { value: new Vector4(0, 0, 0, 0) }, uFreiX: { value: new Vector4(0, 0, 0, 1) }, uFreiZ: { value: new Vector4(0, 0, 0, 1) },
    uFreiWand: { value: new Vector2(0, 0) }, uFreiRaum: { value: RAUMNAMEN.map(() => 1) }, uFreiDunkel: { value: 0 },
  };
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
   * hinweg und läge sonst quer über dem halben Haus. `ziel` ist die Stelle unter der Hand; Finger und
   * Handrücken bleiben stehen, dahinter löst sich der Arm auf. Liegt die Hand vorn und hoch, reicht die Tiefe allein
   * nicht: Dann stünde der eigene Kopf mitten in der Übersicht. Deshalb verschwindet auch, was seitlich weit weg ist.
   * `ruhe` von 0 bis 1: wie weit sich der Arm bis auf die Hand zurückgezogen hat, weil sie gerade nichts tut.
   * `alles`: Es geschieht mehr als an dieser Hand, etwa die Druckwelle beim Klopfen.
   */
  naehe(kamera: PerspectiveCamera, ziel: { x: number; y: number; z: number }, alles = false, ruhe = 0): void {
    kamera.updateMatrixWorld();
    const p = this.v.set(ziel.x, ziel.y, ziel.z).applyMatrix4(kamera.matrixWorldInverse), tief = -p.z;
    this.u.uFreiNah.value.set(tief - 9, tief - 8.4);
    p.set(ziel.x, ziel.y + HANDMITTE, ziel.z).applyMatrix4(kamera.matrixWorldInverse);
    this.u.uFreiHand.value.set(p.x, p.y, p.z, alles ? 0 : ARM + (ARM_RUHT - ARM) * ruhe);
  }

  /** Für Menschen: Schwebt die Hand dicht vor der Kamera, verdeckte ein einziger Finger das halbe Bild. Erst ab der Mitte zur Figur steht sie da. */
  vorDerKamera(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number }): void {
    const weit = kamera.position.distanceTo(this.v.set(fuss.x, fuss.y + 0.6, fuss.z));
    this.u.uFreiNah.value.set(weit * 0.45, weit * 0.62);
    this.u.uFreiHand.value.w = 0;
  }

  /** Hell ist nur `raum`, bei 'garten' also keiner; `null` macht alle hell (nach dem Ende, für Zuschauer). `dt` = 0 stellt sofort um. */
  licht(raum: Raum | 'garten' | null, dt: number): void {
    const f = dt > 0 ? 1 - Math.exp(-LICHT_RATE * dt) : 1, u = this.u;
    RAUMNAMEN.forEach((r, i) => { const l = u.uFreiRaum.value; l[i]! += ((raum === null || r === raum ? 1 : 0) - l[i]!) * f; });
    u.uFreiDunkel.value = u.uFreiRaum.value.every((h) => h > 0.999) ? 0 : 1;
  }

  /**
   * Je Bild, nachdem die Kamera steht. `fuss` ist der Ort der Füße, `null` schaltet ab. `schwebt`: Es gibt keinen Boden, der stehen
   * bleiben müsste. `dt` = 0 stellt die Wände sofort.
   */
  stelle(kamera: PerspectiveCamera, fuss: { x: number; y: number; z: number } | null, breite: number, hoehe: number, schwebt = false, dt = 0): void {
    const f = this.u.uFreiFigur.value, h = Math.tan((kamera.fov * Math.PI) / 360), o = kamera.position;
    this.u.uFreiBild.value.set(breite, hoehe, h * kamera.aspect, h);
    kamera.updateMatrixWorld();
    this.v.set(1, 0, 0).transformDirection(kamera.matrixWorldInverse);
    this.u.uFreiX.value.set(this.v.x, this.v.y, this.v.z, o.x);
    this.v.set(0, 0, 1).transformDirection(kamera.matrixWorldInverse);
    this.u.uFreiZ.value.set(this.v.x, this.v.y, this.v.z, o.z);
    if (!fuss) { f.w = 0; return; }
    this.v.set(fuss.x, fuss.y + 0.6, fuss.z).applyMatrix4(kamera.matrixWorldInverse);
    // Die Finger liegen an der Figur an; von ihnen darf nichts davor stehen bleiben.
    f.set(this.v.x, this.v.y, this.v.z, schwebt ? 0.01 : 0.36);
    this.v.set(0, 1, 0).transformDirection(kamera.matrixWorldInverse);
    // Der Boden unter den Füßen bleibt. Schaut die Kamera von unten herauf, zählt ihre eigene Höhe.
    this.u.uFreiOben.value.set(this.v.x, this.v.y, this.v.z, schwebt ? -1e4 : Math.min(fuss.y + 0.06 - o.y, -0.3));
    const w = this.u.uFreiWand.value, ziel = !schwebt && wandZwischen(o, fuss) ? 1 : 0;
    w.x = klemme(dt > 0 ? w.x + (ziel - w.x) * (1 - Math.exp(-WAND_RATE * dt)) : ziel, 0, 1);
    if (w.x < 0.004) w.x = 0; else if (w.x > 0.99) w.x = 1;
    w.y = -o.y;
  }
}

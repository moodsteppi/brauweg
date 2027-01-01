/**
 * Alles Grüne im Wildgarten, das sich bewegt: Halme, Farnwedel, Blätter an Hecke, Efeu und Krone, Blüten und was unter Wasser schwingt. Jedes Blatt ist ein Streifen Papier
 * oder ein Viereck, aus dem der Stoff seine Form schneidet; Tuscherand und Adern malt er gleich mit. Gebogen wird auf der Grafikkarte: vom Wind, von der Strömung, und
 * jeder, der hindurchläuft, schiebt es zur Seite. Wer still darin steht, um den bleibt es ruhig.
 *
 * Es sind wenige Netze, nach Orten geteilt: Was nicht im Bild ist, kostet nichts.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshToonMaterial, type Vector3 } from 'three';

import type { Guete } from '../../../modelle/stil-haus';
import { MASS_GLSL, FUESSE, zahl, type Gartenuniformen } from './stoff';

export type P3 = readonly [number, number, number];
/** Was der Stoff aus einem Blatt schneidet. `halm`: nichts. `buschel`: drei Blätter auf einmal, für alles, was aus der Ferne dicht sein soll. */
export const FORM = { halm: 0, blatt: 1, wedel: 2, bluete: 3, efeu: 4, buschel: 5, rose: 6 } as const;
/** Was damit geschieht: an der Luft, unter Wasser, an der Hecke (für das Alien niedrig), in der Krone (für es weg), am Wasser schwimmend. */
export const ART = { luft: 0, wasser: 1, hecke: 2, krone: 3, schwimmt: 4 } as const;
export interface Halm { hoch: number; breit: number; farbe: string; /** So weit neigt sich die Spitze hinaus, in Metern. */ aus?: number; form?: number; teile?: number; art?: number; /** Um die eigene Achse, sonst schaut die Breitseite nach außen. */ dreh?: number; /** Ton am Fuß. */ fuss?: number; steif?: number }

/** Weiter weg (m) als so genügt von einem Stück ein Teil seiner Blätter: Einzelne sieht man dort nicht mehr. Welche das sind, ist in jedem Bild gleich. */
const FERN = 9, ANTEIL = { hoch: 0.55, niedrig: 0.42 } as const;
/** So groß sind die Stücke, in die das Netz zerfällt. */
const FELD = 21;
interface Haufen { ort: number[]; normale: number[]; ton: number[]; blatt: number[]; wurzel: number[]; index: number[] }
const farben = new Map<string, Color>();
const alsFarbe = (hex: string): Color => { let c = farben.get(hex); if (!c) farben.set(hex, (c = new Color(hex))); return c; };

export class Laubnetz {
  private readonly haufen = new Map<string, Haufen>();
  private nr = 0;
  private bei(x: number, z: number): Haufen {
    const k = `${Math.floor((x + 17) / FELD)},${Math.floor((z - 46) / FELD)}`;
    let h = this.haufen.get(k);
    if (!h) this.haufen.set(k, (h = { ort: [], normale: [], ton: [], blatt: [], wurzel: [], index: [] }));
    return h;
  }
  get dreiecke(): number { let s = 0; for (const h of this.haufen.values()) s += h.index.length / 3; return s; }

  /** Ein Streifen, der bei `fuss` wächst und sich zur Seite `w` hin neigt (0 ist +z). */
  halm([x, y, z]: P3, w: number, { hoch, breit, farbe, aus = 0, form = FORM.halm, teile = 2, art = ART.luft, dreh = 0, fuss = 0.55, steif = 1 }: Halm): void {
    const h = this.bei(x, z), c = alsFarbe(farbe), s = Math.sin(w), k = Math.cos(w), qx = Math.cos(w + dreh) * breit, qz = -Math.sin(w + dreh) * breit, ab = h.ort.length / 3, phase = (this.nr++ * 0.618) % 1;
    for (let i = 0; i <= teile; i++) {
      const t = i / teile, neigt = aus * t * t, hoehe = hoch * (t - 0.12 * Math.min(1, aus / hoch) * t * t), schmal = form === FORM.halm ? (t < 0.5 ? 0.8 + 0.4 * t : 1 - (t - 0.5) * 1.7) : 1, hell = fuss + (1.06 - fuss) * Math.min(1, t * 1.4);
      for (const l of [-1, 1]) {
        h.ort.push(x + s * neigt + qx * schmal * l, y + hoehe, z + k * neigt + qz * schmal * l);
        h.normale.push(s * 0.35, 0.94, k * 0.35);
        h.ton.push(c.r * hell, c.g * hell, c.b * hell);
        h.blatt.push(l, t, t * t * steif, form);
        h.wurzel.push(x, z, phase, art);
      }
      if (i) { const n = ab + (i - 1) * 2; h.index.push(n, n + 1, n + 3, n, n + 3, n + 2); }
    }
  }
  /** Ein Viereck: Stiel bei `ort`, Spitze in Richtung `hin`, die Breite in Richtung `quer`. `biegt`: so sehr macht es Wind und Füße mit. */
  blatt([x, y, z]: P3, hin: P3, quer: P3, farbe: string, form: number, biegt = 0.35, art: number = ART.luft, wurzel: readonly [number, number] = [x, z], hell = 1): void {
    const h = this.bei(x, z), c = alsFarbe(farbe), ab = h.ort.length / 3, phase = (this.nr++ * 0.618) % 1, n = [hin[1] * quer[2] - hin[2] * quer[1], hin[2] * quer[0] - hin[0] * quer[2], hin[0] * quer[1] - hin[1] * quer[0]], l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1, um = n[1]! < 0 ? -1 : 1;
    for (const [q, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
      h.ort.push(x + quer[0] * q + hin[0] * t, y + quer[1] * q + hin[1] * t, z + quer[2] * q + hin[2] * t);
      // Halb nach oben gebogen: Sonst wäre jedes zweite Blatt schwarz.
      h.normale.push(((n[0]! / l) * um) * 0.6, 0.55 + 0.45 * Math.abs(n[1]! / l), ((n[2]! / l) * um) * 0.6);
      const f = hell * (0.86 + 0.2 * t); h.ton.push(c.r * f, c.g * f, c.b * f);
      h.blatt.push(q, t, biegt * (0.55 + 0.45 * t), form);
      h.wurzel.push(wurzel[0], wurzel[1], phase, art);
    }
    h.index.push(ab, ab + 1, ab + 2, ab, ab + 2, ab + 3);
  }
  /** Eine Blüte: ein Viereck um seine Mitte, das nach `nach` schaut. */
  bluete([x, y, z]: P3, nach: P3, r: number, farbe: string, biegt = 0.4, art: number = ART.luft, form: number = FORM.bluete, wurzel?: readonly [number, number]): void {
    const l = Math.hypot(...nach), n = nach.map((v) => v / l) as [number, number, number], a: P3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], q: [number, number, number] = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]], ql = Math.hypot(...q), quer: P3 = [(q[0] / ql) * r, (q[1] / ql) * r, (q[2] / ql) * r];
    const o: P3 = [(n[1] * quer[2] - n[2] * quer[1]), (n[2] * quer[0] - n[0] * quer[2]), (n[0] * quer[1] - n[1] * quer[0])];
    this.blatt([x - o[0], y - o[1], z - o[2]], [o[0] * 2, o[1] * 2, o[2] * 2], quer, farbe, form, biegt, art, wurzel ?? [x, z]);
  }

  fertig(u: Gartenuniformen, guete: Guete): { gruppe: Group; netze: Mesh[]; /** Von hier wird geschaut. */ schaue(auge: Vector3): void; entsorgen(): void } {
    const gruppe = new Group(), stoff = laubstoff(u), netze: Mesh[] = [], nah: number[] = [], ANT = ANTEIL[guete];
    gruppe.name = 'laubwerk';
    for (const h of this.haufen.values()) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(h.ort, 3)); g.setAttribute('normal', new Float32BufferAttribute(h.normale, 3)); g.setAttribute('color', new Float32BufferAttribute(h.ton, 3));
      g.setAttribute('aBlatt', new Float32BufferAttribute(h.blatt, 4)); g.setAttribute('aWurzel', new Float32BufferAttribute(h.wurzel, 4));
      // Vorn stehen die Blätter, die auch von weitem da sind. `phase` würfelt sie aus, je Blatt eine.
      const vorn: number[] = [], hinten: number[] = [];
      for (let i = 0; i < h.index.length; i += 3) (h.wurzel[h.index[i]! * 4 + 2]! < ANT ? vorn : hinten).push(h.index[i]!, h.index[i + 1]!, h.index[i + 2]!);
      nah.push(vorn.length); g.setIndex([...vorn, ...hinten]);
      g.computeBoundingSphere();
      g.boundingSphere!.radius += 1;
      const n = new Mesh(g, stoff);
      n.name = 'laub'; n.receiveShadow = true; n.raycast = () => {};
      netze.push(n);
    }
    gruppe.add(...netze);
    return { gruppe, netze, schaue(auge) { netze.forEach((n, i) => { const b = n.geometry.boundingSphere!; n.geometry.setDrawRange(0, auge.distanceTo(b.center) - b.radius > FERN ? nah[i]! : Infinity); }); }, entsorgen() { for (const n of netze) n.geometry.dispose(); stoff.dispose(); } };
  }
}

/** Schneidet die Form aus dem Viereck und sagt, wo Tusche hingehört: x ist die Ader, y der Rand, z ein zweiter Ton. */
const FORMEN = /* glsl */ `
float tinteRand = 0.0; float tinteAder = 0.0; float innen = 0.0;
// Ein spitzes Blatt vom Stiel bei 0 bis zur Spitze bei 1; q ist quer, 1 am breitesten.
float blattform(vec2 p) { float l = clamp(p.y, 0.0, 1.0); return 2.05 * pow(l, 0.62) * pow(1.0 - l, 0.85) - abs(p.x); }
void schneide() {
  vec2 p = vHalmort.xy; float f = floor(vHalmort.z + 0.5);
  float px = max(fwidth(p.x), 0.6 * fwidth(p.y));
  if (f < 0.5) { tinteRand = smoothstep(1.0 - max(0.2, 1.4 * px), 1.0, abs(p.x)); return; }
  if (f < 1.5) { float d = blattform(p); if (d < 0.0) discard; tinteRand = smoothstep(max(0.1, 1.5 * px), 0.0, d); tinteAder = smoothstep(0.05 + px, 0.02, abs(p.x)) * step(p.y, 0.86) + 0.6 * smoothstep(0.12, 0.05, abs(fract(p.y * 4.5 - abs(p.x) * 0.9) - 0.5)); return; }
  if (f < 2.5) {
    // Der Wedel: links und rechts der Rippe schmale Fiedern, zur Spitze hin kürzer.
    float n = 17.0, l = p.y * n + abs(p.x) * 0.55, z = fract(l) - 0.5, lang = 1.05 * smoothstep(0.0, 0.16, p.y) * (1.0 - 0.94 * p.y * p.y), breit = 0.44 * (1.0 - 0.75 * abs(p.x) / max(lang, 0.01));
    float fieder = min(breit - abs(z), (lang - abs(p.x)) * 1.4), rippe = 0.055 - abs(p.x), d = max(fieder, rippe * 5.0); if (d < 0.0) discard;
    float pz = max(px, fwidth(l)); tinteRand = smoothstep(max(0.1, 1.2 * pz), 0.0, d) * smoothstep(0.6, 0.25, pz); tinteAder = smoothstep(0.07, 0.03, abs(p.x)); innen = step(0.0, p.x); return;
  }
  vec2 m = vec2(p.x, p.y * 2.0 - 1.0); float r = length(m), a = atan(m.y, m.x), pr = fwidth(r);
  if (f < 3.5) { float w = 0.8 + 0.2 * abs(cos(a * 2.5 + 0.785)) - 0.12 * smoothstep(0.35, 0.0, abs(cos(a * 2.5 + 0.785))); if (r > w) discard; tinteRand = smoothstep(max(0.12, 1.5 * pr), 0.0, w - r); tinteAder = 0.6 * smoothstep(0.14, 0.05, abs(cos(a * 2.5 + 0.785))) * step(0.3, r); innen = smoothstep(0.3 + pr, 0.3 - pr, r); return; }
  if (f < 4.5) { // Efeu: fünf Zacken um den Stiel.
    vec2 e = vec2(p.x, p.y * 2.0 - 0.75); float re = length(e), ae = atan(e.x, e.y), w = 0.62 + 0.3 * pow(abs(cos(ae * 2.5)), 1.5) - 0.34 * smoothstep(2.2, 3.1, abs(ae)); if (re > w) discard; tinteRand = smoothstep(max(0.12, 1.5 * pr), 0.0, w - re); tinteAder = 0.8 * smoothstep(0.985, 0.998, abs(cos(ae * 2.5))) * step(re, 0.72) * smoothstep(0.3, 0.1, pr); return; }
  if (f < 5.5) { // Drei Blätter, aufgefächert.
    float best = -1.0; vec2 q0 = p; for (int i = 0; i < 3; i++) { float w = (float(i) - 1.0) * 0.85, c = cos(w), s = sin(w); vec2 q = vec2(p.x * 0.5, p.y); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); q = vec2(q.x * 3.6, q.y * (i == 1 ? 1.0 : 1.22)); float d = q.y > 0.0 && q.y < 1.0 ? blattform(q) : -1.0; if (d > 0.0) { best = d; q0 = q; innen = i == 1 ? 1.0 : 0.0; } }
    if (best < 0.0) discard; tinteRand = smoothstep(max(0.14, 3.0 * px), 0.0, best) * smoothstep(0.32, 0.12, px); tinteAder = 0.8 * smoothstep(0.1, 0.03, abs(q0.x)) * smoothstep(0.2, 0.06, px); return; }
  // Ein Seerosenblatt: rund mit einem Schlitz.
  float w = 0.96 - 0.9 * smoothstep(0.28, 0.1, abs(a - 0.6)); if (r > w) discard; tinteRand = smoothstep(max(0.07, 1.5 * pr), 0.0, w - r); tinteAder = 0.55 * smoothstep(0.97, 0.995, cos(a * 9.0)) * step(0.12, r) * step(r, 0.82); innen = smoothstep(0.8, 0.84, r);
}`;

function laubstoff(u: Gartenuniformen): MeshToonMaterial {
  const stoff = new MeshToonMaterial({ vertexColors: true, side: DoubleSide });
  stoff.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    // Wie das hohe Gras (gras.ts) heißt der Wert `vHalm…`: Daran erkennt freiblick.ts, dass es nicht wie ein Arm durchscheint.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uFuesse[${FUESSE}];\nuniform float uUhr, uWind, uDamm, uTief;\nattribute vec4 aBlatt;\nattribute vec4 aWurzel;\nvarying vec3 vHalmort;\nvarying float vHalmart;\n${MASS_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vHalmort = vec3(aBlatt.x, aBlatt.y, aBlatt.w); vHalmart = aWurzel.w;
        vec2 wurzel = aWurzel.xy; float phase = aWurzel.z * 6.283, k = aBlatt.z, art = aWurzel.w;
        if (art > 0.5 && art < 1.5) {
          // Unter Wasser läuft eine Welle den Stängel hinauf.
          float w = uUhr * 1.5 + phase - aBlatt.y * 2.4; transformed.xz += k * vec2(sin(w) * 0.16, cos(w * 0.8) * 0.12);
        } else if (art > 3.5) {
          transformed.y += 0.012 * sin(uUhr * 1.2 + phase) + pegelgleich(wurzel);
          transformed.xz += 0.05 * vec2(sin(uUhr * 0.5 + phase), cos(uUhr * 0.43 + phase));
        } else {
          // Böen ziehen über den Garten, dazwischen zittert jedes Blatt für sich.
          float boe = 0.55 + 0.45 * sin(uUhr * 0.55 - (wurzel.x * 0.6 + wurzel.y) * 0.16);
          vec2 biegt = uWind * boe * 0.13 * vec2(sin(uUhr * 1.25 + wurzel.x * 0.5 + phase * 0.4), cos(uUhr * 1.05 + wurzel.y * 0.6 + phase * 0.4)) + uWind * boe * 0.07 * vec2(1.0, 0.4);
          for (int i = 0; i < ${FUESSE}; i++) {
            vec4 f = uFuesse[i]; if (f.w <= 0.0) continue;
            vec2 d = wurzel - f.xy; float weit = length(d);
            biegt += d / max(weit, 0.08) * (1.0 - smoothstep(0.3, 1.15, weit)) * 0.7;
            biegt += (1.0 - smoothstep(0.6, 2.0, weit)) * f.z * 0.26 * vec2(sin(uUhr * 21.0 + phase), cos(uUhr * 17.0 + phase));
          }
          transformed += vec3(biegt.x, -0.42 * dot(biegt, biegt), biegt.y) * k;
          transformed.y += uWind * 0.02 * aBlatt.y * step(0.5, aBlatt.w) * sin(uUhr * (3.0 + aWurzel.z * 2.0) + phase * 3.0);
          if (art > 1.5 && art < 2.5) transformed.y *= mix(1.0, ${zahl(0.24)}, uTief);
          if (art > 2.5 && uTief > 0.5) transformed = vec3(wurzel.x, -60.0, wurzel.y);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHalmort;\nvarying float vHalmart;\n${FORMEN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        schneide();
        float form = floor(vHalmort.z + 0.5);
        if (form > 2.5 && form < 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.5, 0.05), innen);
        else diffuseColor.rgb *= 1.0 + (form > 5.5 ? -0.22 : 0.12) * innen;
        diffuseColor.rgb *= 1.0 - 0.32 * tinteAder;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.075, 0.04), 0.82 * tinteRand);
        if (vHalmart > 0.5 && vHalmart < 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.34, 0.38), 0.35);`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;');
  };
  stoff.customProgramCacheKey = () => 'schuhkarton-laubwerk';
  return stoff;
}

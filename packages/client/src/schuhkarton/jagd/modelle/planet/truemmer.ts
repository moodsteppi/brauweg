/**
 * Die Trümmer nach dem Stoß, als echte Körper: kantige dunkle Brocken (ein Netz, viele Male) und darum Funken, Körner und violette Staubschleier (Punkte). Zusammen zwei
 * Aufrufe. Alles rechnet die Grafikkarte aus `u`, rückwärts sammelt es sich also wieder ein.
 *
 * Sie stehen in denselben Maßen wie das Bild in den Scheiben (inkursion-shader.ts): Ein Ort dort liegt hier um den Faktor Abstand/gedachter Abstand verkleinert um die
 * Kastenmitte, so passt beides aufeinander, und was weit fliegt, kommt aus dem Kasten heraus. Was noch innen ist, bekommt die Tiefe der Scheibe davor, sonst verdeckte
 * das Glas es; Figuren und Möbel vor dem Kasten verdecken es weiter.
 */
import { AdditiveBlending, BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points, BufferGeometry, ShaderMaterial, Vector3 } from 'three';

import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { ACHSE, BERUEHRUNG } from './inkursion';

const P = PLANETARIUM;

/** So viele je Güte; ein Brocken hat 20 Dreiecke. */
export const ANZAHL = { hoch: { brocken: 150, korn: 2400 }, niedrig: { brocken: 90, korn: 900 } } as const;

const GEMEINSAM = /* glsl */ `
  uniform vec3 uMitte; uniform float uU; uniform float uFunk; uniform vec2 uHalb;
  const vec3 ACHSE = vec3(${ACHSE.map((x) => x.toFixed(4)).join(', ')});
  const vec3 QUER = vec3(${(-ACHSE[1]).toFixed(4)}, ${ACHSE[0].toFixed(4)}, 0.0);

  /** Wo ein Stück gerade ist, in den Maßen der beiden Erden. t: wie weit es schon ist. */
  vec3 bahn(vec4 los, vec4 mehr, out float t) {
    float ab = ${BERUEHRUNG.toFixed(3)} + 0.16 * mehr.x * mehr.x;
    t = clamp((uU - ab) / (1.0 - ab), 0.0, 1.0);
    float w = los.x * 6.2832 + uFunk * 0.04 * (0.5 + mehr.y);
    // Aus dem Ring, in dem sich beide schneiden; viele treiben entlang der Naht, manche auf das Auge zu.
    vec3 raus = normalize(QUER * cos(w) * 1.5 + vec3(0.0, 0.0, sin(w) * (mehr.z > 0.8 ? 1.5 : 0.7)) + ACHSE * (los.y - 0.5) * 0.9);
    return raus * (3.1 + (1.0 - sqrt(1.0 - t)) * (0.6 + 8.5 * los.z * los.z)) + ACHSE * (los.w - 0.5) * 1.6;
  }

  /** In die Welt: dieselbe Lage zum Auge wie im Bild der Scheiben. */
  vec3 inDieWelt(vec3 p, out float mass) {
    vec3 weg = cameraPosition - uMitte;
    float echt = length(weg);
    vec3 hinten = weg / echt, oben = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 rechts = normalize(cross(oben, hinten)), hoch = cross(hinten, rechts);
    mass = echt / max(29.0, 8.5 * echt);
    return uMitte + (rechts * p.x + hoch * p.y + hinten * p.z) * mass;
  }

  /** Was im Kasten liegt, bekommt die Tiefe der Scheibe davor. */
  vec4 vorDasGlas(vec3 welt) {
    vec4 ort = projectionMatrix * viewMatrix * vec4(welt, 1.0);
    vec3 halb = vec3(uHalb.x, uHalb.y, uHalb.x);
    if (any(greaterThan(abs(welt - uMitte), halb))) return ort;
    vec3 d = welt - cameraPosition;
    vec3 t1 = (uMitte - halb - cameraPosition) / d, t2 = (uMitte + halb - cameraPosition) / d;
    vec3 k = min(t1, t2);
    float t = max(max(k.x, k.y), k.z);
    if (t <= 0.0 || t >= 1.0) return ort;
    vec4 vorn = projectionMatrix * viewMatrix * vec4(cameraPosition + d * t * 0.997, 1.0);
    // Ein Hauch der eigenen Tiefe bleibt, damit sich die Brocken untereinander richtig verdecken.
    ort.z = (vorn.z / vorn.w - 0.00003 * (1.0 - t)) * ort.w;
    return ort;
  }`;

const zufall = (i: number, was: number): number => { const s = Math.sin(i * 91.7 + was * 47.3) * 15731.743; return s - Math.floor(s); };
const vierer = (n: number, ab: number): Float32Array => Float32Array.from({ length: 4 * n }, (_, i) => zufall(Math.floor(i / 4), ab + (i % 4)));

export class Truemmer {
  readonly netze: readonly [Mesh<InstancedBufferGeometry, ShaderMaterial>, Points<BufferGeometry, ShaderMaterial>];

  /** `werte`: die Werte der Scheiben, daraus `uMitte`, `uU`, `uFunk` und `uHalb`. */
  constructor(fein: boolean, werte: ShaderMaterial['uniforms']) {
    const n = ANZAHL[fein ? 'hoch' : 'niedrig'], uniforms = { uMitte: werte.uMitte!, uU: werte.uU!, uFunk: werte.uFunk!, uHalb: werte.uHalb! };

    const stein = new IcosahedronGeometry(1, 0), g = new InstancedBufferGeometry();
    // Zerbeult, damit keiner rund aussieht.
    const ort = stein.getAttribute('position'), v = new Vector3();
    for (let i = 0; i < ort.count; i++) { v.fromBufferAttribute(ort, i); const s = 0.55 + 0.75 * zufall(Math.round(v.x * 7 + v.y * 31 + v.z * 113), 5); ort.setXYZ(i, v.x * s, v.y * s, v.z * s); }
    g.setAttribute('position', ort);
    g.setAttribute('aLos', new InstancedBufferAttribute(vierer(n.brocken, 1), 4));
    g.setAttribute('aMehr', new InstancedBufferAttribute(vierer(n.brocken, 9), 4));
    g.instanceCount = n.brocken;
    const brocken = new Mesh(g, new ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `attribute vec4 aLos; attribute vec4 aMehr; varying vec3 vWelt; varying vec3 vMitte; varying float vHeiss;
        ${GEMEINSAM}
        void main() {
          float t, mass;
          vec3 p = bahn(aLos, aMehr, t);
          // Taumeln um eine eigene Achse.
          vec3 a = normalize(aMehr.xyz - 0.5);
          float w = t * (3.0 + 7.0 * aMehr.w) + uFunk * 0.5 * (aMehr.y - 0.5);
          vec3 q = position * vec3(1.0, 0.7 + 0.6 * aMehr.y, 0.8);
          q = q * cos(w) + cross(a, q) * sin(w) + a * dot(a, q) * (1.0 - cos(w));
          float gross = (0.08 + 0.55 * pow(aMehr.w, 4.0)) * smoothstep(0.0, 0.15, t);
          vec3 mitte = inDieWelt(p, mass);
          vWelt = mitte + q * gross * mass; vMitte = inDieWelt(vec3(0.0), mass);
          vHeiss = exp(-max(length(p) - 3.5, 0.0) / 3.0);
          gl_Position = vorDasGlas(vWelt);
        }`,
      fragmentShader: /* glsl */ `varying vec3 vWelt; varying vec3 vMitte; varying float vHeiss;
        void main() {
          vec3 n = normalize(cross(dFdx(vWelt), dFdy(vWelt)));
          // Schwarz und kantig, von der Naht her rot angestrahlt, von hinten ein kühler Rand.
          float innen = max(dot(n, normalize(vMitte - vWelt)), 0.0);
          float flach = 1.0 - abs(dot(n, normalize(cameraPosition - vWelt)));
          vec3 c = vec3(0.035, 0.024, 0.026) + vec3(1.35, 0.33, 0.03) * innen * innen * vHeiss + vec3(0.16, 0.15, 0.3) * pow(flach, 3.0);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    brocken.name = 'planetenbrocken';

    const k = new BufferGeometry();
    k.setAttribute('position', new BufferAttribute(new Float32Array(3 * n.korn), 3));
    k.setAttribute('aLos', new BufferAttribute(vierer(n.korn, 21), 4));
    k.setAttribute('aMehr', new BufferAttribute(vierer(n.korn, 33), 4));
    const korn = new Points(k, new ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: /* glsl */ `attribute vec4 aLos; attribute vec4 aMehr; varying vec4 vFarbe; varying float vWeich;
        ${GEMEINSAM}
        void main() {
          float t, mass;
          vec3 p = bahn(aLos, aMehr, t);
          p += (vec3(aMehr.w, aMehr.y, aMehr.z) - 0.5) * (0.6 + 2.6 * t);
          vec3 welt = inDieWelt(p, mass);
          gl_Position = vorDasGlas(welt);
          float glut = exp(-max(length(p) - 3.5, 0.0) / 2.5);
          // Wenige große violette Schleier, sonst feine Körner, jedes für sich beleuchtet.
          bool schleier = aMehr.x > 0.965;
          vWeich = schleier ? 1.0 : 0.0;
          vFarbe = schleier ? vec4(0.34, 0.16, 0.5, 0.11 * smoothstep(0.1, 0.5, t))
            : vec4(mix(vec3(0.42, 0.3, 0.34), vec3(1.45, 0.45, 0.06), glut * aMehr.y) * (0.35 + aMehr.y), smoothstep(0.0, 0.1, t) * 0.9);
          float gross = schleier ? 2.2 : 0.018 + 0.07 * pow(aLos.w, 3.0);
          gl_PointSize = clamp(gross * mass * projectionMatrix[1][1] * 850.0 / max(0.1, -(viewMatrix * vec4(welt, 1.0)).z), 1.0, 220.0);
        }`,
      fragmentShader: /* glsl */ `varying vec4 vFarbe; varying float vWeich;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = vWeich > 0.5 ? exp(-d * d * 3.5) * (1.0 - smoothstep(0.8, 1.0, d)) : 1.0 - smoothstep(0.6, 1.0, d);
          gl_FragColor = vec4(vFarbe.rgb, vFarbe.a * a);
        }`,
    }));
    korn.name = 'planetenkorn';
    brocken.frustumCulled = korn.frustumCulled = false;
    brocken.raycast = korn.raycast = () => {};
    this.netze = [brocken, korn];
    this.stelle(0);
  }
  /** Zu sehen erst ab dem Stoß. */
  stelle(u: number): void { for (const n of this.netze) n.visible = u > BERUEHRUNG; }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); n.material.dispose(); } }
}

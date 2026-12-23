// Luft: Staub und Asche schweben um die Kamera, ab und zu treibt ein Blatt oder ein Stück Papier vorbei. Ein Aufruf, alle Bewegung im
// Eckpunktprogramm; die Teilchen wohnen in einem Kasten, der mit der Kamera wandert und an den Rändern umläuft.
// Im selben Aufruf (Budget: höchstens zwei zusätzliche, hier keiner): der Schein der Szenenlampen (Hof ums Glas, Fleck am Boden) und
// ferne dünne Rauchsäulen über der Stadt. Die Säulen stehen fest an einigen Herden und verschwinden, wenn man näher als ~250 m kommt:
// dort gibt es keine Feuerstelle, die zu ihnen passt, und von nahem sähe man, dass sie ein flaches Band sind.
import * as THREE from 'three';
import { HERDE } from '../umwelt/befall.ts';
import type { UmweltKontext } from '../umwelt/typen.ts';
import { LICHT } from './stapel.ts';

/** Sorten: 0 Staub, 1 Blatt, 2 Papier, 3 Asche, 4 Lampenhof, 5 Lichtfleck, 6 Rauchsäule */
const ANZAHL = { pc: [230, 26, 12, 90, 8, 8, 5], handy: [48, 12, 3, 20, 4, 4, 5] };
/** Herde, über denen eine Säule steht (Süden, Osten, Innenstadt-Rand, Norden) */
const FEUER = [4, 7, 9, 14, 17];
export class Luft {
  readonly netz: THREE.Mesh;
  private uni = { uMenge: { value: 0 }, uTreib: { value: 0 }, uBoden: { value: 0 }, uAsche: { value: 0 }, uFeuer: { value: FEUER.map((i, n) => new THREE.Vector4(HERDE[i][0], 0, -HERDE[i][1], n * 0.37 + 0.1)) } };
  private feuerDa = FEUER.map(() => false); private takt = 0;
  constructor(bild: THREE.Texture, handy: boolean, private k?: Pick<UmweltKontext, 'klasse' | 'hoehe'>) {
    const an = handy ? ANZAHL.handy : ANZAHL.pc, n = an.reduce((a, b) => a + b, 0), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, 1, 8); // Teilung für die geneigte Säule
    g.setIndex(q.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k]);
    let s = 4711; const z = () => ((s = (s * 16807) % 2147483647) / 2147483647), keim = new Float32Array(n * 4), sorte = new Float32Array(n * 2);
    let i = 0; an.forEach((c, st) => { for (let j = 0; j < c; j++, i++) { keim.set([z(), z(), z(), z()], i * 4); sorte.set([st, st === 0 || st === 3 ? (j + 0.5) / c : st >= 4 ? j : z()], i * 2); } });
    g.setAttribute('keim', new THREE.InstancedBufferAttribute(keim, 4)); g.setAttribute('sorte', new THREE.InstancedBufferAttribute(sorte, 2)); g.instanceCount = n;
    const m = new THREE.MeshLambertMaterial({ map: bild, transparent: true, depthWrite: false, side: THREE.DoubleSide, premultipliedAlpha: true }); // Licht addiert (a = 0), alles andere deckt
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni, { uZeit: LICHT.zeit, uKam: LICHT.kamera, uHell: LICHT.hell, uNacht: LICHT.nacht, uLampen: LICHT.lampen, uLampenBoden: LICHT.lampenBoden });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 keim; attribute vec2 sorte; uniform float uZeit, uMenge, uTreib, uBoden, uAsche, uNacht; uniform vec3 uKam; uniform vec4 uLampen[8], uFeuer[5]; uniform float uLampenBoden[8]; varying vec3 vTeil, vGlow; varying vec2 vF;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);') // alles gleich zur Sonne: Staub hat keine Seite
        .replace('#include <begin_vertex>', `vec3 transformed; vGlow = vec3(0.0); {
  float t = uZeit, k = keim.w * 6.28; vec3 o; float gr, da;
  if (sorte.x < 0.5) { // Staub: Kasten von 14 m um die Kamera
    vec3 w = keim.xyz * 14.0 + vec3(t * (0.16 + 0.1 * keim.w) + 0.3 * sin(t * 0.31 + k), 0.12 * sin(t * 0.43 + k * 2.0) - t * 0.05 * keim.w, t * 0.09 + 0.25 * sin(t * 0.27 + k * 1.7));
    o = mod(w - uKam, 14.0) - 7.0; da = smoothstep(7.0, 5.0, length(o)) * smoothstep(0.5, 1.3, length(o)) * step(sorte.y, uMenge); gr = 0.006 + 0.011 * keim.w * keim.w;
    vec4 mv = viewMatrix * vec4(o + uKam, 1.0); mv.xy += position.xy * gr; transformed = (inverse(viewMatrix) * mv).xyz; vTeil = vec3(0.0, da * 0.75, keim.y);
  } else if (sorte.x < 2.5) { // Blatt und Papier: treiben taumelnd über dem Boden
    float bs = 0.6 + 0.4 * sin(t * 0.23 + k), v = sorte.x > 1.5 ? 0.55 : 0.8; vec2 h = keim.xy * 26.0 + vec2(t * v + bs * 1.5 * sin(t * 0.5 + k), t * 0.45 * v + bs * sin(t * 0.37 + k * 3.0));
    h = mod(h - uKam.xz, 26.0) - 13.0; float hoch = 6.0 * (1.0 - fract(keim.z + t * (0.045 + 0.04 * keim.w))); hoch = max(0.05, hoch - 0.6) * (0.75 + 0.25 * sin(t * 0.8 + k));
    o = vec3(h.x + uKam.x, uBoden + hoch, h.y + uKam.z); da = smoothstep(13.0, 10.0, length(h)) * smoothstep(1.0, 2.2, distance(o, uKam)) * step(sorte.y, uTreib);
    float a = t * (1.6 + keim.w) + k, b = sin(t * 1.3 + k * 2.0) * 1.2; vec3 p = vec3(position.xy * (sorte.x > 1.5 ? vec2(0.15, 0.21) : vec2(0.085 + 0.04 * keim.w)), 0.0); p.z = -(p.x * p.x + p.y * p.y) * 5.0;
    p.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.yz; p.xy = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.xy; p.xz = mat2(cos(k), sin(k), -sin(k), cos(k)) * p.xz; transformed = o + p * step(0.01, da); vTeil = vec3(sorte.x, da, keim.w);
    vF = (keim.w < 0.5 ? vec2(897.0, 257.0) : vec2(897.0, 1.0)) / vec2(2048.0, 1024.0) + uv * vec2(254.0) / vec2(2048.0, 1024.0);
  } else if (sorte.x < 3.5) { // Asche: graue Flocken, fallen langsam und drehen sich, Kasten von 20 m
    vec3 w = keim.xyz * 20.0 + vec3(t * (0.3 + 0.2 * keim.w) + 0.4 * sin(t * 0.29 + k), -t * (0.22 + 0.18 * keim.w) + 0.15 * sin(t * 0.9 + k * 2.0), t * 0.14 + 0.3 * sin(t * 0.33 + k));
    o = mod(w - uKam, 20.0) - 10.0; da = smoothstep(10.0, 7.0, length(o)) * smoothstep(0.6, 1.5, length(o)) * step(sorte.y, uAsche); gr = 0.016 + 0.02 * keim.w;
    float a = t * (2.0 + 2.0 * keim.w) + k; vec4 mv = viewMatrix * vec4(o + uKam, 1.0); mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * vec2(gr, gr * (0.3 + 0.7 * abs(sin(t * 1.7 + k)))));
    transformed = (inverse(viewMatrix) * mv).xyz; vTeil = vec3(3.0, da * 0.85, keim.y);
  } else if (sorte.x < 5.5) { // Schein der Szenenlampen: Hof ums Glas, Fleck am Boden
    int i = int(sorte.y + 0.5); vec4 L = uLampen[i]; float art = L.w, fl = 0.85 + 0.15 * sin(t * 13.0 + keim.x * 20.0) * sin(t * 7.7 + keim.y * 9.0);
    float blink = art > 2.5 ? step(0.55, fract(t * 0.9)) : 1.0, st = step(0.5, art) * blink * (art > 2.5 ? 0.15 + uNacht : uNacht);
    vec3 farbe = art < 1.5 ? vec3(1.0, 0.66, 0.32) : art < 2.5 ? vec3(1.0, 0.58, 0.24) * fl : vec3(1.0, 0.45, 0.08);
    if (sorte.x < 4.5) { gr = art < 1.5 ? 0.8 : art < 2.5 ? 0.36 : 0.7; vec4 mv = viewMatrix * vec4(L.xyz, 1.0); mv.z += 0.2; mv.xy += position.xy * gr;
      // aus der Nähe ausblenden: direkt davor füllte der Hof das ganze Bild und brannte weiß aus, auch durch eine Hauswand hindurch (Probe 23.12.)
      transformed = (inverse(viewMatrix) * mv).xyz; vGlow = farbe * st * (art > 1.5 && art < 2.5 ? 0.7 : 0.8) * smoothstep(2.0, 5.0, -mv.z); }
    else { gr = art < 1.5 ? 5.5 : art < 2.5 ? 1.8 : 4.5; transformed = vec3(L.x + position.x * gr, uLampenBoden[i] + 0.06, L.z - position.y * gr); vGlow = farbe * st * (art > 1.5 && art < 2.5 ? 0.7 : 0.55); }
    transformed *= step(0.001, st); vTeil = vec3(sorte.x, 1.0, 0.0);
  } else { // Rauchsäule: senkrechtes Band, dreht sich um die Hochachse zur Kamera, oben breit und vom Wind geneigt
    vec4 F = uFeuer[int(sorte.y + 0.5)]; float v = position.y + 0.5, u = position.x, breite = mix(6.0, 42.0, pow(v, 0.8));
    vec3 achse = vec3(24.0 * v * v + 5.0 * sin(t * 0.05 + F.w * 7.0) * v, v * 135.0 - 12.0, -11.0 * v * v), m = F.xyz + achse, zu = uKam - m; zu.y = 0.0;
    vec3 seit = normalize(vec3(zu.z, 0.0, -zu.x) + vec3(1e-4, 0.0, 0.0)); transformed = m + seit * u * breite;
    float d = length(uKam.xz - F.xz); da = smoothstep(220.0, 380.0, d) * (1.0 - smoothstep(1500.0, 1900.0, d)); vTeil = vec3(6.0, da, F.w); vF = vec2(u, v); transformed *= step(0.001, da);
  } }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHell, uNacht, uZeit; varying vec3 vTeil, vGlow; varying vec2 vF;')
        .replace('#include <map_fragment>', `{ vec4 b = texture2D(map, vF); vec2 q = vMapUv - 0.5; float zeile = step(0.5, fract(vMapUv.y * 13.0)) * step(abs(q.x), 0.38) * step(abs(q.y), 0.42);
  vec4 staub = vec4(mix(vec3(0.95, 0.87, 0.68), vec3(0.5, 0.49, 0.47), step(0.72, vTeil.z)), smoothstep(0.5, 0.12, length(q))), papier = vec4(vec3(0.74, 0.71, 0.63) * (1.0 - 0.4 * zeile), 1.0);
  b = vec4(b.rgb * mix(vec3(0.95), vec3(1.5, 0.95, 0.5), step(0.35, vTeil.z)), b.a);
  if (vTeil.x < 0.5) diffuseColor = staub; else if (vTeil.x < 1.5) diffuseColor = b; else if (vTeil.x < 2.5) diffuseColor = papier;
  else if (vTeil.x < 3.5) diffuseColor = vec4(mix(vec3(0.36, 0.35, 0.34), vec3(0.62, 0.6, 0.57), vTeil.z), smoothstep(0.5, 0.2, length(q)));
  else if (vTeil.x < 5.5) diffuseColor = vec4(0.0, 0.0, 0.0, 1.0);
  else { float y = vF.y, t = uZeit, rand = smoothstep(0.5, 0.12, abs(vF.x + 0.07 * sin(y * 11.0 - t * 0.25 + vTeil.z * 9.0)));
    float wolke = 0.55 + 0.25 * sin(y * 14.0 - t * 0.35 + vF.x * 4.0 + vTeil.z * 5.0) + 0.2 * sin(y * 31.0 - t * 0.6 - vF.x * 7.0);
    diffuseColor = vec4(mix(vec3(0.3, 0.28, 0.26), vec3(0.56, 0.54, 0.51), y), rand * wolke * smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.5, 1.0, y)) * 0.42); }
  diffuseColor.a *= vTeil.y; if (diffuseColor.a < 0.01) discard; }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uHell;\nif (vTeil.x > 5.5) totalEmissiveRadiance += vec3(1.0, 0.42, 0.12) * uNacht * smoothstep(0.22, 0.0, vF.y) * 1.2; // Glut am Fuß der Säule')
        // Lampenschein addiert (a = 0) und verblasst im Nebel ins Dunkle statt in die Nebelfarbe; alles andere wie vorher, nur vormultipliziert
        .replace('#include <premultiplied_alpha_fragment>', `#ifdef USE_FOG
  float nebel = fogFactor;
#else
  float nebel = 0.0;
#endif
  if (vTeil.x > 3.5 && vTeil.x < 5.5) { float r = length(vMapUv - 0.5) * 2.0, f = vTeil.x < 4.5 ? exp(-r * r * 5.0) * max(0.0, 1.0 - r) : pow(max(0.0, 1.0 - r), 2.0); gl_FragColor = vec4(vGlow * f * (1.0 - nebel), 0.0); }
  else gl_FragColor.rgb *= gl_FragColor.a;`);
    };
    m.customProgramCacheKey = () => 'apo-luft3'; this.netz = new THREE.Mesh(g, m); this.netz.frustumCulled = false; this.netz.receiveShadow = true; this.netz.renderOrder = 3;
  }
  /** befall 0…1 am Ort; drinnen treiben keine Blätter und fällt keine Asche */
  setzen(dt: number, befall: number, draussen: boolean, boden: number) {
    const k = Math.min(1, dt * 0.8), u = this.uni; u.uMenge.value += (0.3 + 0.7 * befall - u.uMenge.value) * k; u.uTreib.value += ((draussen ? 0.1 + 0.8 * befall : 0) - u.uTreib.value) * (draussen ? k : 1); u.uBoden.value += (boden - u.uBoden.value) * Math.min(1, dt * 2);
    u.uAsche.value += ((draussen ? 0.2 + 0.6 * befall : 0) - u.uAsche.value) * (draussen ? k : 1);
    // Fuß der Säulen: der Boden ist erst bekannt, wenn seine Kachel geladen ist; bis dahin die eigene Bodenhöhe
    if (this.k && (this.takt -= dt) <= 0) { this.takt = 2; FEUER.forEach((h, i) => { if (this.feuerDa[i]) return; const f = u.uFeuer.value[i], [x, y] = HERDE[h]; if (this.k!.klasse(x, y) >= 0) { f.y = this.k!.hoehe(x, y); this.feuerDa[i] = true; } else f.y = boden; }); }
  }
}

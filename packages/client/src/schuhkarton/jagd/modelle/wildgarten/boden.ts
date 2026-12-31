/**
 * Der Boden des Wildgartens: Wiese mit Blumen, Trampelpfade, das Kiesufer und das Flussbett, alles ein Netz. Gemalt wird auf der Grafikkarte nach der Karte aus feld.ts, mit
 * demselben Buntstift wie der Rest (Muster aus stil-haus.ts). Unter der Krone tanzen Lichtflecken.
 */
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshToonMaterial, type DataArrayTexture } from 'three';

import { HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { musterbild, type Guete } from '../../../modelle/stil-haus';
import { FLAECHE } from './feld';
import { senke, uferabstand, WIESE } from './fluss';
import { FELD_GLSL, RAUSCH_GLSL, ton, zahl, type Gartenuniformen } from './stoff';

/** Kantenlänge eines Felds, und in so viele wird es geteilt, wo der Boden nicht eben ist. */
const SCHRITT = 1.8, TEILE = 4;
const linien = (...ecken: number[]): number[] => ecken.slice(1).flatMap((b, i) => { const a = ecken[i]!, n = Math.max(1, Math.round((b - a) / SCHRITT)); return Array.from({ length: n }, (_, j) => a + ((b - a) * j) / n); }).concat(ecken.at(-1)!);

function form(): BufferGeometry {
  const F = FLAECHE, xs = linien(F.x0, F.hausX, F.x1), zs = linien(F.z0, F.hausZ, F.z1), ort: number[] = [], normale: number[] = [], index: number[] = [], nr = new Map<string, number>();
  const hoehe = (x: number, z: number): number => WIESE - senke(uferabstand(x, z));
  const ecke = (x: number, z: number): number => {
    const k = `${x.toFixed(4)},${z.toFixed(4)}`, da = nr.get(k);
    if (da !== undefined) return da;
    const e = 0.12, dx = hoehe(x - e, z) - hoehe(x + e, z), dz = hoehe(x, z - e) - hoehe(x, z + e), l = Math.hypot(dx, 2 * e, dz);
    ort.push(x, hoehe(x, z), z); normale.push(dx / l, (2 * e) / l, dz / l);
    nr.set(k, ort.length / 3 - 1);
    return ort.length / 3 - 1;
  };
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const [x0, x1, z0, z1] = [xs[i]!, xs[i + 1]!, zs[j]!, zs[j + 1]!];
    if (x0 >= F.hausX - 1e-6 && z1 <= F.hausZ + 1e-6) continue;
    const n = uferabstand((x0 + x1) / 2, (z0 + z1) / 2) < 1.6 ? TEILE : 1;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const u0 = x0 + ((x1 - x0) * a) / n, u1 = x0 + ((x1 - x0) * (a + 1)) / n, v0 = z0 + ((z1 - z0) * b) / n, v1 = z0 + ((z1 - z0) * (b + 1)) / n, [p, q, r, s] = [ecke(u0, v0), ecke(u1, v0), ecke(u1, v1), ecke(u0, v1)];
      // Die Diagonale so, dass sie abwechselt: Sonst bekäme die Böschung auf einer Seite Zacken.
      if ((a + b) % 2) index.push(p, s, q, q, s, r); else index.push(p, s, r, p, r, q);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3)); g.setAttribute('normal', new Float32BufferAttribute(normale, 3)); g.setIndex(index);
  return g;
}

const MALT = /* glsl */ `
vec3 kiesel(vec2 p, float gross, vec3 grund, float viele) {
  vec2 q = p / gross, z = floor(q), f = fract(q);
  float w = w2(z + 3.7);
  if (w > viele) return grund;
  vec2 m = 0.5 + (w22(z) - 0.5) * 0.36, d = f - m;
  float a = w2(z + 9.1) * 6.28, c = cos(a), s = sin(a), r = 0.2 + 0.15 * w2(z + 5.5), l = length(vec2(d.x * c + d.y * s, (d.y * c - d.x * s) * 1.35)), fw = fwidth(l);
  if (fw > 0.24) return grund;
  vec3 st = mix(${ton('#c9c3b2')}, ${ton('#8f979a')}, w2(z + 1.3)); st = mix(st, ${ton('#c79a78')}, step(0.82, w2(z + 7.9)));
  st *= 0.86 + 0.3 * smoothstep(0.12, -0.12, d.y + d.x * 0.5);
  vec3 o = mix(grund, grund * 0.72, smoothstep(r + 0.14, r, length(d - vec2(0.03, 0.06))));
  o = mix(o, st, smoothstep(r + fw, r - fw, l));
  return mix(o, vec3(0.03, 0.026, 0.035), 0.8 * smoothstep(fw + 0.03, 0.01, abs(l - r)) * smoothstep(0.24, 0.1, fw));
}
vec4 blume(vec2 p, float gross, float dicht, float saat) {
  vec2 q = p / gross, z = floor(q);
  if (w2(z + saat) > dicht) return vec4(0.0);
  vec2 d = fract(q) - 0.5 - (w22(z + saat) - 0.5) * 0.5;
  float r = length(d), fw = fwidth(r); if (fw > 0.2) return vec4(0.0);
  float a = atan(d.y, d.x) + w2(z) * 6.0, blatt = 0.17 + 0.055 * cos(a * 5.0), art = w2(z * 1.7 + saat);
  vec3 f = art < 0.5 ? ${ton('#fffaf0')} : art < 0.75 ? ${ton('#ffd75e')} : art < 0.9 ? ${ton('#e9a3b4')} : ${ton('#a99be0')};
  f = mix(f, art < 0.75 && art > 0.5 ? ${ton('#e79a2f')} : ${ton('#f2b632')}, smoothstep(0.075 + fw, 0.075, r));
  f = mix(f, ${ton('#3a3f35')}, 0.65 * smoothstep(0.02 + fw, 0.0, abs(r - blatt)));
  return vec4(f, smoothstep(blatt + fw, blatt - fw, r));
}
vec3 male(vec2 p) {
  float imBaum = distance(p, vec2(${zahl(RIESENBAUM.x)}, ${zahl(RIESENBAUM.z)}));
  if (uHarz > 0.5 && imBaum < ${zahl(HARZBODEN.r)}) discard;
  vec4 k = feld(p);
  float grob = rausch(p * 0.23), mittel = rausch(p * 0.9), fein = rausch(p * 3.4), u = k.r + (mittel - 0.5) * 0.34 + (fein - 0.5) * 0.14, weg = k.g + (mittel - 0.5) * 0.5 + (fein - 0.5) * 0.22;
  float stift = texture(uMuster, vec3(p.x / 6.0, p.y / 6.0, 4.0)).r, stift2 = texture(uMuster, vec3(p.y / 1.9, p.x / 1.9, 4.0)).r, px = max(fwidth(p.x), fwidth(p.y));
  // Die Wiese: große Flecken in drei Tönen, jeder mit einem weichen Buntstiftrand.
  vec3 c = mix(${ton('#9bc673')}, ${ton('#b4d57c')}, smoothstep(0.52, 0.6, grob + (fein - 0.5) * 0.1));
  c = mix(c, ${ton('#7fb468')}, smoothstep(0.42, 0.35, grob + (fein - 0.5) * 0.12));
  c = mix(c, ${ton('#8a9a55')}, 0.75 * smoothstep(0.35, 0.8, k.a) * smoothstep(0.35, 0.6, mittel));
  c = mix(c, ${ton('#78a659')}, 0.8 * smoothstep(1.25, 0.6, u));
  c *= 0.82 + 0.2 * stift + 0.06 * stift2;
  // Kleine Halme: je Kästchen ein Strich, wie mit der Feder hingesetzt.
  { vec2 q = p / 0.52, z = floor(q), d = fract(q) - vec2(0.3 + 0.4 * w2(z), 0.25); float fw = px / 0.52; if (w2(z + 4.4) < 0.5 && fw < 0.16) { float h = 0.18 + 0.3 * w2(z + 2.2), t = clamp(d.y / h, 0.0, 1.0), dx = min(abs(d.x - t * t * 0.13), abs(d.x + t * t * 0.1 + 0.02)); c = mix(c, c * 0.62, (1.0 - smoothstep(0.012, 0.02 + fw, dx)) * step(0.0, d.y) * step(d.y, h) * smoothstep(0.16, 0.06, fw)); } }
  float nass = smoothstep(0.16, 0.05, u), wegda = smoothstep(0.62, 0.54, weg) * smoothstep(-0.1, 0.35, k.r), kies = smoothstep(0.5 + px, 0.5 - px, u);
  { vec4 b = blume(p, 0.62, 0.3 * smoothstep(0.5, 0.75, rausch(p * 0.31 + 40.0)) + 0.03, 0.0); c = mix(c, b.rgb, b.a * (1.0 - max(wegda, kies))); }
  { vec3 e = mix(${ton('#d8bd86')}, ${ton('#c5a570')}, smoothstep(0.4, 0.65, mittel)) * (0.86 + 0.16 * stift2); e = kiesel(p, 0.42, e, 0.32); e = mix(e, ${ton('#8fb765')} * (0.85 + 0.15 * stift2), smoothstep(0.6, 0.66, rausch(p * 1.7 + 9.0)) * smoothstep(0.1, 0.45, weg));
    c = mix(c, e, wegda); float s = abs(weg - 0.58); c = mix(c, c * 0.6, smoothstep(0.05, 0.02, s) * smoothstep(0.42, 0.55, fein) * smoothstep(-0.1, 0.35, k.r) * smoothstep(0.09, 0.03, px)); }
  // Das Ufer: Kies, zum Wasser hin nass, dann das Bett.
  { vec3 e = mix(${ton('#e2cd9c')}, ${ton('#b89f72')}, nass) * (0.86 + 0.16 * stift2); e = kiesel(p + 3.1, 0.34, e, 0.62); e = kiesel(p, 0.66, e, 0.2);
    float t = smoothstep(-0.12, -1.15, k.r); vec3 g = mix(${ton('#c2b283')}, ${ton('#5f9389')}, t); g = mix(g, ${ton('#4f8a62')}, smoothstep(0.55, 0.62, rausch(p * 0.8 + 21.0)) * smoothstep(-0.35, -0.7, k.r)); g *= 0.84 + 0.18 * stift2; g = kiesel(p, 0.52, g, 0.55); g = kiesel(p + 7.7, 1.05, g, 0.24);
    e = mix(e, g, smoothstep(0.02, -0.12, u)); c = mix(c, e, kies);
    c = mix(c, vec3(0.05, 0.075, 0.045), 0.72 * smoothstep(0.022 + px, 0.006, abs(u - 0.5)) * smoothstep(0.3, 0.42, fein) * smoothstep(0.14, 0.05, px)); }
  // Dunkel wird es nicht schwarz, sondern kühler.
  c *= mix(vec3(1.0), vec3(0.5, 0.6, 0.56), k.b);
  float schein = rausch(p * 0.75 + vec2(sin(uUhr * 0.35) * 0.16, cos(uUhr * 0.29) * 0.16) * uWind + 5.0) * 0.62 + rausch(p * 1.9 - vec2(sin(uUhr * 0.6), cos(uUhr * 0.5)) * 0.12 * uWind) * 0.38;
  float licht = smoothstep(0.53, 0.58, schein);
  c *= mix(vec3(1.0), mix(vec3(0.66, 0.74, 0.72), vec3(1.16, 1.1, 0.88), licht), k.a * 0.92);
  // Drinnen im Baum: festgetretenes Holzmehl, von unten warm.
  if (imBaum < ${zahl(RIESENBAUM.hohl + 0.3)}) c = mix(${ton('#f0a94a')}, ${ton('#8a5a34')}, smoothstep(0.2, 2.2, imBaum + (fein - 0.5) * 0.5)) * (0.8 + 0.2 * stift2);
  return c;
}`;

export function baueBoden(u: Gartenuniformen, guete: Guete): { netz: Mesh; entsorgen(): void } {
  const muster: DataArrayTexture = musterbild.hole(guete), stoff = new MeshToonMaterial();
  stoff.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uMuster: { value: muster } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWo = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform highp sampler2DArray uMuster;\nuniform float uUhr;\nuniform float uWind;\nuniform float uHarz;\nvarying vec2 vWo;\n${FELD_GLSL}\n${RAUSCH_GLSL}\n${MALT}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = male(vWo);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.06;');
  };
  stoff.customProgramCacheKey = () => 'schuhkarton-wildboden';
  stoff.userData.bleibtFest = true;
  const netz = new Mesh(form(), stoff);
  netz.name = 'wildboden';
  netz.receiveShadow = true;
  netz.raycast = () => {};
  return { netz, entsorgen() { netz.geometry.dispose(); stoff.dispose(); musterbild.gibZurueck(guete); } };
}

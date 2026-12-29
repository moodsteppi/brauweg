/**
 * Unter dem Haus: Wer hinunterklettert, sieht die Erde aufgeschnitten wie in einem Ameisenkasten und darin sein Tunnelnetz, sonst nichts.
 * Das Haus darüber ist dann weg (`szene.ts`): Unten ist man sicher, aber blind.
 *
 * Boden, Wände und Schnittfläche sind EIN Netz mit einem eigenen Stoff. Ob ein Bildpunkt Tunnel oder Erde ist, rechnet er aus dem
 * Abstand zu den Strecken im Kern: So gehen Kreuzungen und Biegungen ohne Naht ineinander über, und Bild und Regel haben dieselbe Form.
 * Aus jedem Loch fällt Licht. Hängt die Hand des Alien darüber, wird es rot; daran sieht man von unten, wo man besser nicht hinausklettert.
 */
import { AdditiveBlending, BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector2, Vector4 } from 'three';

import { TIEFE, TUNNELNETZE, tunnelBei } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN, MENSCH, TUNNELWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Bauart } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, lage, Stoffsatz, wuerfel, type Anstrich } from '../../modelle/stil-haus';
import { kreis, NETZFARBEN } from './formen';

/** So weit steht die Erdwand von der Mitte weg: so weit wie jemand laufen kann, seine Schultern und eine Handbreit. */
const WEIT = TUNNELWERTE.halb + MENSCH.radius + 0.12;
/** Hier ist die Erde abgeschnitten. Höher, und die vordere Wand verdeckte die Figur. */
export const SCHNITTHOEHE = -1.05;
const STRECKEN = Math.max(...TUNNELNETZE.map((n) => n.strecken.length)), LOCHZAHL = Math.max(...TUNNELNETZE.map((n) => n.loecher.length));
/** So nah (waagerecht, m) muss die Hand über einem Loch hängen, damit sein Licht warnt. */
export const LAUERT = 4.5;

export interface Tunnelbild {
  netz: number; figur: Punkt; zeit: number;
  /** Wo die Hand des Alien ist; null, solange es weg ist. */
  hand: Punkt | null;
  /** Die Schallwelle, solange sie läuft: Mitte und wie weit sie schon ist. */
  welle: (Punkt & { weite: number }) | null;
}
export interface Tunnelmodell { gruppe: Group; stelle(b: Tunnelbild | null): void; aktualisieren(dt: number): void; entsorgen(): void }

/** In dieser Reihenfolge zählen die Strecken ihre Enden. Zuletzt, wo man aus dem Schuhkarton herunterfällt. */
const punkte = (n: (typeof TUNNELNETZE)[number]): Punkt[] => [...n.loecher, ...n.dazwischen, ...(n.karton ?? [])];
function form(nr: number): BufferGeometry {
  const n = TUNNELNETZE[nr]!, alle = punkte(n), ort: number[] = [], art: number[] = [], index: number[] = [];
  const viereck = (e: readonly (readonly [number, number, number])[], a: number): void => { const i = ort.length / 3; for (const p of e) { ort.push(...p); art.push(a); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const flach = (x0: number, x1: number, z0: number, z1: number, y: number, a: number): void => viereck([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], a);
  const xs = alle.map((p) => p.x), zs = alle.map((p) => p.z);
  flach(-90, 160, -90, 140, SCHNITTHOEHE, 0);
  flach(Math.min(...xs) - 2, Math.max(...xs) + 2, Math.min(...zs) - 2, Math.max(...zs) + 2, -TIEFE - 0.02, 1);
  for (const [i, j] of n.strecken) {
    const a = alle[i]!, b = alle[j]!, l = Math.hypot(b.x - a.x, b.z - a.z), nx = (-(b.z - a.z) / l) * WEIT, nz = ((b.x - a.x) / l) * WEIT;
    for (const s of [1, -1]) viereck([[a.x + s * nx, -TIEFE - 0.02, a.z + s * nz], [b.x + s * nx, -TIEFE - 0.02, b.z + s * nz], [b.x + s * nx, SCHNITTHOEHE, b.z + s * nz], [a.x + s * nx, SCHNITTHOEHE, a.z + s * nz]], 2);
  }
  // Um jedes Ende und jede Biegung ein runder Kessel; was davon in einem Tunnel stünde, lässt der Stoff weg.
  for (const p of alle) for (let i = 0; i < 20; i++) {
    const [u, v] = [i, i + 1].map((w) => [p.x + Math.cos((w / 20) * 2 * Math.PI) * WEIT, p.z + Math.sin((w / 20) * 2 * Math.PI) * WEIT] as const);
    viereck([[u![0], -TIEFE - 0.02, u![1]], [v![0], -TIEFE - 0.02, v![1]], [v![0], SCHNITTHOEHE, v![1]], [u![0], SCHNITTHOEHE, u![1]]], 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aArt', new Float32BufferAttribute(art, 1));
  g.setIndex(index);
  return g;
}

const ERDE = /* glsl */ `
uniform vec4 uStrecken[${STRECKEN}]; uniform vec4 uLoch[${LOCHZAHL}]; uniform vec2 uFigur; uniform vec3 uFarbe; uniform vec4 uWelle; uniform float uZeit;
varying vec3 vOrt; varying float vArt;
float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float korn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + 1.0), f.x), f.y); }
float mitte(vec2 p) {
  float d = 1e3;
  for (int i = 0; i < ${STRECKEN}; i++) { vec2 a = uStrecken[i].xy, r = uStrecken[i].zw - a; d = min(d, length(p - a - r * clamp(dot(p - a, r) / max(dot(r, r), 1e-4), 0.0, 1.0))); }
  return d;
}
void main() {
  vec2 p = vOrt.xz;
  float d = mitte(p), k = fwidth(d) + 1e-4, hell = 0.0;
  vec3 farbe;
  if (vArt < 0.5) {
    if (d < ${WEIT.toFixed(3)}) discard;
    // Aufgeschnittene Erde: Schichten, Steine, und am Rand des Grabens eine helle Kante.
    float n = korn(p * 0.7) * 0.6 + korn(p * 2.3) * 0.4, rand = d - ${WEIT.toFixed(3)};
    farbe = mix(vec3(0.075, 0.045, 0.036), vec3(0.115, 0.07, 0.052), step(0.5, n));
    vec2 zelle = floor(p / 1.9), im = fract(p / 1.9) - 0.5 - (vec2(wuerfel(zelle), wuerfel(zelle + 9.0)) - 0.5) * 0.6;
    float stein = length(im) - 0.05 - 0.09 * wuerfel(zelle + 3.0);
    if (wuerfel(zelle + 5.0) > 0.55 && rand > 0.5) farbe = mix(farbe, stein < -0.02 ? vec3(0.24, 0.2, 0.17) : vec3(0.02), 1.0 - smoothstep(0.0, 0.012, stein));
    farbe = mix(vec3(0.33, 0.2, 0.13), farbe, smoothstep(0.2, 0.24, rand));
    farbe = mix(vec3(0.02, 0.015, 0.02), farbe, smoothstep(0.05, 0.05 + k, rand));
    hell = 0.55;
  } else if (vArt < 1.5) {
    if (d > ${(WEIT + 0.06).toFixed(3)}) discard;
    // Der Boden, in der Mitte hell getreten.
    farbe = mix(vec3(0.42, 0.27, 0.17), vec3(0.27, 0.165, 0.105), smoothstep(0.25, 0.6, d + (korn(p * 3.0) - 0.5) * 0.3));
    if (korn(p * 6.5) > 0.83) farbe *= 0.72;
    farbe *= 1.0 - 0.45 * smoothstep(0.7, ${WEIT.toFixed(3)}, d);
    hell = 0.62;
  } else {
    if (d < ${(WEIT - 0.03).toFixed(3)}) discard;
    // Die Wand: Erdschichten, und obenan ein Streifen in der Farbe des Netzes.
    float y = vOrt.y + ${TIEFE.toFixed(2)}, h = ${(SCHNITTHOEHE + TIEFE).toFixed(3)}, l = p.x * 0.9 + p.y * 1.1;
    farbe = mix(vec3(0.2, 0.12, 0.08), vec3(0.27, 0.165, 0.11), step(0.5, fract(y * 2.4 + korn(vec2(l, y * 2.0)) * 0.5)));
    if (y > h - 0.2) farbe = uFarbe;
    if (abs(y - h + 0.2) < 0.02) farbe = vec3(0.02, 0.015, 0.02);
    hell = 0.5 + 0.3 * y / h;
  }
  // Man trägt selbst etwas Licht mit sich, und aus jedem Loch fällt welches.
  hell += 0.62 * (1.0 - smoothstep(1.0, 7.5, length(p - uFigur)));
  vec3 licht = vec3(hell);
  for (int i = 0; i < ${LOCHZAHL}; i++) { if (uLoch[i].w < 0.5) continue; float a = 1.0 - smoothstep(0.4, 3.6, length(p - uLoch[i].xy)); licht += a * a * mix(vec3(0.95, 0.8, 0.5), vec3(1.5, 0.12, 0.06), uLoch[i].z); }
  farbe *= licht;
  // Horcht das Alien, läuft das Beben als Ring durch die Erde.
  if (uWelle.w > 0.0) {
    float f = uWelle.z - length(p - uWelle.xy) + (korn(p * 2.0) - 0.5) * 0.7;
    float ring = step(0.0, f) * step(f, 0.9) + 0.6 * step(1.7, f) * step(f, 2.2) + 0.35 * step(3.0, f) * step(f, 3.3);
    farbe = mix(farbe, vec3(0.78, 0.42, 0.06), ring * uWelle.w);
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}`;

export function baueTunnel({ guete }: Bauart): Tunnelmodell {
  const gruppe = new Group(), fein = guete === 'hoch', z = wuerfel(23), satz = new Stoffsatz(guete);
  gruppe.name = 'tunnel';
  gruppe.visible = false;
  const u = {
    uStrecken: { value: Array.from({ length: STRECKEN }, () => new Vector4()) }, uLoch: { value: Array.from({ length: LOCHZAHL }, () => new Vector4()) },
    uFigur: { value: new Vector2() }, uFarbe: { value: new Color() }, uWelle: { value: new Vector4() }, uZeit: { value: 0 },
  };
  const erde = new ShaderMaterial({ side: DoubleSide, uniforms: u, vertexShader: 'attribute float aArt; varying vec3 vOrt; varying float vArt;\nvoid main() { vOrt = position; vArt = aArt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: ERDE });
  const schein = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: { uRot: { value: 0 }, uZeit: u.uZeit },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vB;\nvoid main() { vUv = uv; vN = normalMatrix * normal; vec4 o = modelViewMatrix * vec4(position, 1.0); vB = -o.xyz; gl_Position = projectionMatrix * o; }',
    fragmentShader: /* glsl */ `
      uniform float uRot; uniform float uZeit; varying vec2 vUv; varying vec3 vN; varying vec3 vB;
      void main() {
        // Zum Rand hin wird der Strahl dünn, sonst sähe er aus wie ein Rohr.
        float dicht = pow(abs(dot(normalize(vN), normalize(vB))), 1.6) * (0.16 + 0.2 * vUv.y) * (1.0 + uRot * 0.6 * sin(uZeit * 9.0));
        gl_FragColor = vec4(mix(vec3(1.0, 0.82, 0.5), vec3(1.0, 0.1, 0.05), uRot), dicht);
        #include <colorspace_fragment>
      }`,
  });
  const kegel = new CylinderGeometry(0.62, 0.95, TIEFE + 1.4, fein ? 24 : 14, 1, true);

  const netze = TUNNELNETZE.map((n, nr) => {
    const teil = new Group(), geometrie = form(nr), alle = punkte(n), k = new Bastler(), b = k.gelenk('fest');
    const netz = new Mesh(geometrie, erde);
    netz.frustumCulled = false;
    teil.add(netz);
    const strahlen = n.loecher.map((l) => {
      const m = new Mesh(kegel, schein.clone());
      m.material.uniforms.uZeit = u.uZeit;
      m.position.set(l.x, (1.4 - TIEFE) / 2, l.z);
      m.renderOrder = 4;
      teil.add(m);
      return m;
    });
    const holz: Anstrich = { farbe: '#a87b4e', muster: 'dielen', linie: 1.1 }, frei = (x: number, zz: number, r: number): boolean => tunnelBei(x, zz).daneben > r;
    k.an(b, () => {
      for (const l of n.loecher) {
        // Die Leiter steht an der Wand, die am weitesten von jedem Tunnel weg ist.
        const w = Array.from({ length: 16 }, (_, i) => (i / 16) * 2 * Math.PI).reduce((a, c) => { const weit = (e: number): number => tunnelBei(l.x + Math.sin(e) * 1.6, l.z + Math.cos(e) * 1.6).daneben + 0.05 * Math.cos(e + Math.PI); return weit(c) > weit(a) ? c : a; });
        k.bei(lage(l.x + Math.sin(w) * 0.8, -TIEFE, l.z + Math.cos(w) * 0.8, w, 0.06), () => {
          for (const s of [-1, 1]) k.bei(lage(s * 0.34, 0, 0), () => k.quader(0.1, TIEFE + 0.3, 0.1, { ...holz, farbe: NETZFARBEN[nr]! }));
          for (let y = 0.3; y < TIEFE; y += 0.42) k.bei(lage(0, y, 0), () => k.quader(0.68, 0.08, 0.07, holz));
        });
      }
      // Unter dem Schuhkarton liegt Seidenpapier. Hinauf führt hier nichts, also steht auch keine Leiter da und es fällt kein Licht herein.
      for (const c of n.karton ?? []) for (const [dx, dz, g, dreh, farbe] of [[-0.3, 0.2, 0.5, 0.4, '#f1e6cd'], [0.35, -0.1, 0.42, 1.9, '#f6eedb'], [0.05, 0.45, 0.34, 2.8, '#dcb684']] as const) k.bei(amBoden(c.x + dx, -TIEFE + 0.02 + dreh * 0.004, c.z + dz, dreh), () => k.blatt([[-g, -g * 0.6], [g * 0.1, -g * 0.8], [g, -g * 0.3], [g * 0.7, g * 0.6], [-g * 0.6, g * 0.7]], { farbe, muster: 'papier', linie: 0.9 }));
      for (const [i, j] of n.strecken) {
        const p = alle[i]!, q = alle[j]!, l = Math.hypot(q.x - p.x, q.z - p.z), dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
        for (let t = 2.2; t < l - 1.2; t += 3.4) for (const s of [-1, 1]) {
          const x = p.x + dx * t - dz * s * (WEIT - 0.08), zz = p.z + dz * t + dx * s * (WEIT - 0.08);
          if (frei(x, zz, WEIT - 0.12)) k.bei(lage(x, -TIEFE, zz, Math.atan2(-dz, dx)), () => k.quader(0.2, TIEFE + SCHNITTHOEHE + 0.05, 0.2, holz));
        }
        for (let t = 1; t < l; t += fein ? 1.7 : 3) {
          const s = z() < 0.5 ? -1 : 1, x = p.x + dx * t - dz * s * (WEIT - 0.2), zz = p.z + dz * t + dx * s * (WEIT - 0.2);
          if (!frei(x, zz, WEIT - 0.25)) continue;
          // Steinchen, und ab und zu leuchtet ein Pilz.
          if (z() < 0.3) k.bei(lage(x, -TIEFE, zz), () => { k.drehkoerper([[0.05, 0], [0.04, 0.2]], 5, { farbe: FARBE.creme, linie: 0.8 }); k.bei(lage(0, 0.18, 0), () => k.drehkoerper([[0.17, 0], [0.12, 0.1], [0, 0.15]], 7, { farbe: '#8fd6c4', linie: 1, licht: [0.7, 0.8] })); });
          else k.bei(amBoden(x, -TIEFE + 0.02, zz, z() * 6), () => k.blatt(kreis(0.1 + z() * 0.08, 6), { farbe: '#b59a80', linie: 0.8 }));
        }
      }
    });
    const bau = k.fertig(teil, guete, 0, satz);
    teil.visible = false;
    gruppe.add(teil);
    return { n, teil, geometrie, strahlen, bau };
  });
  let da = -1;
  return {
    gruppe,
    stelle(b) {
      gruppe.visible = b !== null;
      if (!b) return;
      const { n, strahlen } = netze[b.netz]!, alle = punkte(n);
      if (da !== b.netz) {
        netze.forEach((e, i) => { e.teil.visible = i === b.netz; });
        da = b.netz;
        u.uStrecken.value.forEach((w, i) => { const [p, q] = (n.strecken[i] ?? n.strecken[0]!).map((e) => alle[e]!) as [Punkt, Punkt]; w.set(p.x, p.z, q.x, q.z); });
        u.uFarbe.value.set(NETZFARBEN[b.netz]!);
      }
      u.uLoch.value.forEach((w, i) => {
        const l = n.loecher[i], rot = l && b.hand && Math.hypot(b.hand.x - l.x, b.hand.z - l.z) < LAUERT ? 1 : 0;
        w.set(l?.x ?? 0, l?.z ?? 0, l ? w.z + (rot - w.z) * 0.15 : 0, l ? 1 : 0);
        if (l) strahlen[i]!.material.uniforms.uRot!.value = w.z;
      });
      u.uFigur.value.set(b.figur.x, b.figur.z);
      if (b.welle) u.uWelle.value.set(b.welle.x, b.welle.z, b.welle.weite, 1 - 0.4 * Math.min(1, b.welle.weite / HORCHEN.weite)); else u.uWelle.value.w = 0;
    },
    aktualisieren(dt) { u.uZeit.value += dt; satz.uniformen.uZeit.value += dt; },
    entsorgen() {
      for (const e of netze) { e.geometrie.dispose(); e.bau.entsorgen(); for (const s of e.strahlen) s.material.dispose(); }
      kegel.dispose(); erde.dispose(); schein.dispose(); satz.entsorgen();
    },
  };
}

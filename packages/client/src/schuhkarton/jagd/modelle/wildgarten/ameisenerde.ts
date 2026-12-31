/**
 * Die Erde der Ameisenstadt, aufgeschnitten wie in einem Ameisenkasten: Böden der Kammern und Gänge, Wände, Schnittkanten, dazu die Höhle ringsum und der Harzstrom.
 * Aus dem Grundriss (ameisengrund.ts) wird ein Umriss gezogen (Marching Squares); was innen liegt, ist Boden, was außen liegt, Erde, dazwischen steht die Wand.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, type Group, type Material } from 'three';

import { boden, erde, grabung, HOEHLE, hohl, imStrom, KAMMERN, STROM, type Ortname } from './ameisengrund';
import { LICHT_GLSL, SCHLUSS, type Ameisenuniformen } from './ameisenstoff';

/** Jede Kammer hat ihre Farbe am Boden: So sieht man von oben auf einen Blick, wo etwas anderes anfängt. */
const TOENE: Readonly<Record<Ortname, string>> = { platz: '#f0dcae', reaktor: '#ffc878', pilz: '#c3a0ea', thron: '#e8a8d0', brut: '#ffb796', werkstatt: '#97b4e0', muell: '#b4c46e', wiese: '#a6d08a', tor: '#e0907c', west: '#9fd0cf', ost: '#9fd0cf' };
const SAND = new Color('#d8b48a'), farben = Object.fromEntries(Object.entries(TOENE).map(([n, f]) => [n, new Color(f)])) as Record<Ortname, Color>;
const KANTE = new Color('#e79c5e'), WAND_OBEN = new Color('#b9674a'), WAND_UNTEN = new Color('#5a2f4a'), ERDE = new Color('#5b3a5c'), ERDE_TIEF = new Color('#3a2547');
const PAPIER = 0, STIFT = 4;

class Netz {
  ort: number[] = []; norm: number[] = []; farbe: number[] = []; uv: number[] = []; muster: number[] = []; licht: number[] = []; index: number[] = [];
  ecke(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: Color, u: number, v: number, muster: number, amBoden = 0): number {
    this.ort.push(x, y, z); this.norm.push(nx, ny, nz); this.farbe.push(c.r, c.g, c.b); this.uv.push(u, v); this.muster.push(muster); this.licht.push(amBoden, 0);
    return this.ort.length / 3 - 1;
  }
  geometrie(): BufferGeometry {
    const g = new BufferGeometry();
    for (const [n, w, l] of [['position', this.ort, 3], ['normal', this.norm, 3], ['color', this.farbe, 3], ['uv', this.uv, 2], ['aMuster', this.muster, 1], ['aLicht', this.licht, 2]] as const) g.setAttribute(n, new Float32BufferAttribute(w, l));
    g.setIndex(this.index);
    return g;
  }
}

const c = new Color();
function bodenfarbe(x: number, z: number): Color {
  let nah = Infinity, best: Ortname = 'platz';
  for (const k of KAMMERN) { const d = Math.hypot(x - k.x, z - k.z) - k.r; if (d < nah) { nah = d; best = k.name; } }
  // In der Kammer ihre Farbe, im Gang verläuft sie in Sand.
  c.copy(farben[best]).lerp(SAND, Math.max(0, Math.min(1, nah / 0.35 + 0.25)));
  // An der Wand entlang dunkler, in der Mitte ausgetreten und hell.
  const rand = Math.max(0, Math.min(1, -hohl(x, z) / 0.22));
  return c.multiplyScalar(0.7 + 0.3 * rand);
}
const farbeErde = (x: number, z: number, rand: number): Color => c.copy(ERDE).lerp(ERDE_TIEF, Math.min(1, Math.hypot(x, z) / 5.2)).lerp(KANTE, 0.35 * Math.max(0, 1 - rand / 0.14));

/** So breit ist die helle Schnittkante oben an jeder Wand, und so viel tritt der Fuß der Wand hervor. */
const FASE = 0.055;

export interface Erdnetze { netze: Mesh[]; entsorgen(): void }
export function baueErde(eltern: Group, u: Ameisenuniformen, stoffe: { grund: Material; linien: Material }, fein: boolean): Erdnetze {
  const n = new Netz(), w = fein ? 0.13 : 0.17, r = HOEHLE.r + 0.35, je = Math.ceil((2 * r) / w), linie: number[] = [];
  const d = new Float32Array((je + 1) ** 2), px = (i: number): number => -r + i * w;
  for (let k = 0; k <= je; k++) for (let i = 0; i <= je; i++) d[k * (je + 1) + i] = hohl(px(i), px(k));
  const innen = new Map<string, number>(), aussen = new Map<string, number>();
  const punkt = (x: number, z: number, drin: boolean): number => {
    const s = `${x.toFixed(4)},${z.toFixed(4)}`, m = drin ? innen : aussen, da = m.get(s);
    if (da !== undefined) return da;
    const y = drin ? (imStrom(x, z) < 0 && grabung(x, z) > -0.02 ? STROM.spiegel - 0.16 : imStrom(x, z) < 0 ? STROM.spiegel - 0.16 : boden(x, z)) : erde(x, z), e = 0.06, hoehe = drin ? boden : erde;
    const nx = -(hoehe(x + e, z) - hoehe(x - e, z)) / (2 * e), nz = -(hoehe(x, z + e) - hoehe(x, z - e)) / (2 * e), l = Math.hypot(nx, 1, nz);
    const nr = drin ? n.ecke(x, y, z, nx / l, 1 / l, nz / l, bodenfarbe(x, z), x * 2.6, z * 2.6, STIFT, -1) : n.ecke(x, y, z, nx / l, 1 / l, nz / l, farbeErde(x, z, hohl(x, z)), x * 2.2, z * 2.2, STIFT);
    m.set(s, nr);
    return nr;
  };
  const strecken: (readonly [number, number, number, number])[] = [];
  for (let k = 0; k < je; k++) for (let i = 0; i < je; i++) {
    const ecken = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]] as const, wert = ecken.map(([a, b]) => d[b * (je + 1) + a]!);
    if (ecken.every(([a, b]) => Math.hypot(px(a), px(b)) > r)) continue;
    for (const drin of [true, false]) {
      const viel: [number, number][] = [], schnitt: [number, number][] = [];
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4, a = wert[e]!, b = wert[f]!, [x0, z0] = [px(ecken[e]![0]), px(ecken[e]![1])], [x1, z1] = [px(ecken[f]![0]), px(ecken[f]![1])];
        if (a < 0 === drin) viel.push([x0, z0]);
        if (a < 0 !== b < 0) { const t = a / (a - b), q: [number, number] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]; viel.push(q); schnitt.push(q); }
      }
      if (viel.length < 3) continue;
      const nr = viel.map(([x, z]) => punkt(x, z, drin));
      for (let e = 1; e < nr.length - 1; e++) n.index.push(nr[0]!, nr[e + 1]!, nr[e]!);
      if (drin && schnitt.length >= 2) for (let e = 0; e + 1 < schnitt.length; e += 2) strecken.push([...schnitt[e]!, ...schnitt[e + 1]!]);
    }
  }
  // Die Wände. Ihre Richtung kommt aus dem Gefälle des Umrisses, so sind sie glatt und nicht aus Brettern.
  const hin = (x: number, z: number): readonly [number, number] => { const e = 0.03, a = hohl(x + e, z) - hohl(x - e, z), b = hohl(x, z + e) - hohl(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  for (const [ax, az, bx, bz] of strecken) {
    const reihen = [[ax, az], [bx, bz]].map(([x, z]) => {
      const [gx, gz] = hin(x!, z!), oben = erde(x!, z!), unten = (imStrom(x!, z!) < 0.02 ? STROM.spiegel - 0.2 : boden(x!, z!)) - 0.02, h = Math.max(0.08, oben - unten), u2 = (x! - z!) * 1.6;
      // Oben eine helle Schnittkante, darunter geht es ins Dunkle; Schichten wie in echter Erde.
      return { gx, gz, x: x!, z: z!, oben, zeilen: ([[0, WAND_UNTEN], [0.3, WAND_UNTEN], [0.62, WAND_OBEN], [1 - FASE / h, WAND_OBEN]] as const).map(([t, f]) => n.ecke(x! - gx * 0.02 * (1 - t), unten + h * t, z! - gz * 0.02 * (1 - t), -gx * 0.96, 0.28, -gz * 0.96, f, u2, t * h * 2, STIFT)), kante: [n.ecke(x!, oben - FASE, z!, -gx * 0.7, 0.7, -gz * 0.7, KANTE, u2, 0, PAPIER), n.ecke(x! + gx * 0.05, erde(x! + gx * 0.05, z! + gz * 0.05) + 0.012, z! + gz * 0.05, -gx * 0.2, 0.98, -gz * 0.2, KANTE, u2, 0.1, PAPIER)] };
    });
    const [a, b] = reihen as [(typeof reihen)[0], (typeof reihen)[0]];
    const band = (p: readonly number[], q: readonly number[]): void => { for (let e = 0; e + 1 < p.length; e++) n.index.push(p[e]!, q[e]!, q[e + 1]!, p[e]!, q[e + 1]!, p[e + 1]!); };
    band(a.zeilen, b.zeilen); band(a.kante, b.kante);
    linie.push(a.x + a.gx * 0.055, a.oben + 0.016, a.z + a.gz * 0.055, b.x + b.gx * 0.055, b.oben + 0.016, b.z + b.gz * 0.055);
  }
  // Die Höhle ringsum: Von der Erde steigt die Wand auf und wölbt sich über die Stadt bis an den Rand des Harzes.
  const rund = fein ? 48 : 32, profil = [[HOEHLE.r + 0.1, -3.4], [HOEHLE.r, -2], [HOEHLE.r - 0.05, -1.4], [HOEHLE.r - 0.5, -0.85], [HOEHLE.r - 1.4, -0.5], [3, HOEHLE.decke], [2.15, HOEHLE.decke + 0.12]] as const;
  const ringe = profil.map(([rad, y], j) => Array.from({ length: rund + 1 }, (_, i) => {
    const a = (i / rund) * 2 * Math.PI, wellt = j > 5 ? 0 : 0.14 * Math.sin(a * 7 + j * 1.7) + 0.09 * Math.sin(a * 13 - j), q = rad + wellt, f = c.copy(ERDE_TIEF).lerp(ERDE, 0.25 + 0.35 * Math.max(0, Math.sin(a * 11 + j * 2.1)));
    return n.ecke(Math.cos(a) * q, y, Math.sin(a) * q, -Math.cos(a) * 0.8, j > 3 ? -0.6 : 0.2, -Math.sin(a) * 0.8, f, a * 3, y, PAPIER);
  }));
  for (let j = 0; j + 1 < ringe.length; j++) for (let i = 0; i < rund; i++) n.index.push(ringe[j]![i]!, ringe[j + 1]![i]!, ringe[j + 1]![i + 1]!, ringe[j]![i]!, ringe[j + 1]![i + 1]!, ringe[j]![i + 1]!);
  const erdnetz = new Mesh(n.geometrie(), stoffe.grund);
  erdnetz.name = 'ameisen-erde';

  // Der Strom: ein Band mit Naht in der Mitte, die Strömung rechnet der Stoff.
  const s = { ort: [] as number[], feld: [] as number[], index: [] as number[] }, teile = 44, zug = STROM.zug;
  const laengen = zug.slice(1).map((p, i) => Math.hypot(p[0] - zug[i]![0], p[1] - zug[i]![1])), ganz = laengen.reduce((a, b) => a + b, 0);
  for (let i = 0; i <= teile; i++) {
    let rest = (i / teile) * ganz, e = 0; while (e < laengen.length - 1 && rest > laengen[e]!) rest -= laengen[e++]!;
    const p = zug[e]!, q = zug[e + 1]!, t = rest / laengen[e]!, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, dx = (q[0] - p[0]) / laengen[e]!, dz = (q[1] - p[1]) / laengen[e]!;
    for (const seite of [-1, 0, 1]) { s.ort.push(x - dz * seite * (STROM.r + 0.12), STROM.spiegel, z + dx * seite * (STROM.r + 0.12)); s.feld.push((i / teile) * ganz, seite); }
    if (i) for (const o of [0, 1]) { const b = i * 3 + o, a = b - 3; s.index.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  const sg = new BufferGeometry(); sg.setAttribute('position', new Float32BufferAttribute(s.ort, 3)); sg.setAttribute('uv', new Float32BufferAttribute(s.feld, 2)); sg.setIndex(s.index);
  const strom = new Mesh(sg, new ShaderMaterial({
    uniforms: { ...u }, side: 2,
    vertexShader: /* glsl */ `varying vec2 vFeld; varying vec3 vOrt; void main() { vFeld = uv; vOrt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${LICHT_GLSL}
      varying vec2 vFeld; varying vec3 vOrt;
      float welle(vec2 p) { return sin(p.x * 5.0 + sin(p.y * 3.1 + p.x * 1.7) * 1.4) * 0.5 + sin(p.x * 9.0 - p.y * 6.0) * 0.3; }
      void main() {
        // Schlieren aus drei Tönen wie mit dem Pinsel, darauf Blasen.
        float quer = vFeld.y;
        // Überall dasselbe Tempo: Liefe die Mitte schneller, zöge es die Schlieren mit der Zeit zu Streifen.
        vec2 p = vec2(vFeld.x + 0.3 * quer * quer - uZeit * 0.26, quer);
        float s = welle(p * vec2(1.0, 1.6)) + 0.5 * welle(p * vec2(2.3, 2.1) + 4.0);
        vec3 farbe = mix(vec3(0.86, 0.3, 0.04), vec3(1.0, 0.56, 0.1), smoothstep(-0.35, -0.2, s));
        farbe = mix(farbe, vec3(1.0, 0.82, 0.34), smoothstep(0.42, 0.54, s));
        vec2 z = vec2(p.x * 3.2, quer * 1.6), i = floor(z), f = fract(z) - 0.5; float w = fract(sin(dot(i, vec2(41.3, 289.1))) * 43758.5);
        float r = 0.1 + 0.16 * w, a = length(f - (vec2(w, fract(w * 7.0)) - 0.5) * 0.4);
        if (w > 0.62) farbe = mix(farbe, vec3(1.0, 0.95, 0.66), smoothstep(0.03, 0.0, abs(a - r)) * 0.85);
        farbe *= 1.0 - 0.45 * smoothstep(0.55, 0.95, abs(quer));
        gl_FragColor = vec4(dunst(farbe * (0.98 + 0.06 * sin(uZeit * 1.7 + vFeld.x)), vOrt), 1.0);${SCHLUSS}
      }`,
  }));
  strom.name = 'ameisen-strom';

  // Tusche auf jeder Schnittkante.
  const lg = new BufferGeometry(), lo: number[] = [], le: number[] = [], ls: number[] = [], lf: number[] = [], li: number[] = [];
  for (let i = 0; i < linie.length; i += 6) {
    const a = linie.slice(i, i + 3), b = linie.slice(i + 3, i + 6), q = lo.length / 3;
    for (const [v, z, seite] of [[a, b, 1], [a, b, -1], [b, a, 1], [b, a, -1]] as const) { lo.push(...v); le.push(...z); ls.push(seite, 1.25); lf.push(0.03, 0.02, 0.05); }
    li.push(q + 1, q + 2, q + 3, q + 1, q + 3, q);
  }
  for (const [name, werte, l] of [['position', lo, 3], ['aEnde', le, 3], ['aSeite', ls, 2], ['color', lf, 3]] as const) lg.setAttribute(name, new Float32BufferAttribute(werte, l));
  lg.setIndex(li);
  const kanten = new Mesh(lg, stoffe.linien); kanten.name = 'linien'; kanten.renderOrder = 1;
  const netze = [erdnetz, strom, kanten];
  for (const m of netze) { m.frustumCulled = false; eltern.add(m); }
  return { netze, entsorgen() { erdnetz.geometry.dispose(); sg.dispose(); (strom.material as Material).dispose(); lg.dispose(); } };
}

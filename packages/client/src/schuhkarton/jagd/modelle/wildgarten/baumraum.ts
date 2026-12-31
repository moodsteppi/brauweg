/**
 * Der hohle Riesenbaum von innen: Wände aus Holz mit den Fraßgängen der Käfer, leuchtendes Harz, das herunterläuft, Zapfen an der Decke. Und der Boden, ein klares Stück
 * Harz: Darunter liegt die Ameisenstadt. Örtlich wie sie (ameisengrund.ts), das Loch zeigt nach +z.
 *
 * Die Wand schaut nur nach innen. Steht die Kamera draußen, ist sie von hinten nicht da, und man sieht in den Raum wie in ein Puppenhaus.
 */
import { BufferGeometry, CircleGeometry, FrontSide, Float32BufferAttribute, Mesh, ShaderMaterial, Vector4, Color, type Group, type Material } from 'three';

import { BAUMLOCH, HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { Bastler, FLECK, lage, wuerfel, type Anstrich, type Fertig, type Guete, type P2 } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { LICHT_GLSL, SCHLUSS, type Ameisenstoffe, type Ameisenuniformen } from './ameisenstoff';

const R = Math.PI / 2, H = RIESENBAUM.hohl, DECKE = RIESENBAUM.decke, AUSSEN = RIESENBAUM.r;
/** Rand des Harzes: nicht rund wie ein Bullauge, sondern wie ausgelaufen. */
const harzrand = (w: number): number => HARZBODEN.r - 0.06 + 0.035 * Math.sin(w * 5 + 1) + 0.025 * Math.sin(w * 9);
/** So hoch ist das Loch an dieser Stelle; 0 daneben. */
const lochhoehe = (x: number): number => { const t = Math.abs(x) / (BAUMLOCH.b / 2); return t >= 1 ? 0 : BAUMLOCH.h * (0.62 + 0.38 * Math.sqrt(1 - t * t)); };
/** Die Wand: gewellt wie gewachsenes Holz. */
const wand = (w: number, y: number): number => H - 0.03 + 0.05 * Math.sin(w * 7 + y * 1.3) + 0.035 * Math.sin(w * 17 - y * 2.1) + 0.03 * Math.sin(y * 4 + w * 3);

export interface Baumraum { gruppe: Mesh[]; /** Jemand ist hier aufgekommen: Ein Ring läuft durchs Harz. */ stoss(x: number, z: number, zeit: number): void; stoffe: ShaderMaterial; entsorgen(): void }
export function baueBaumraum(eltern: Group, u: Ameisenuniformen, stoffe: Ameisenstoffe, guete: Guete): Baumraum {
  const fein = guete === 'hoch', z = wuerfel(8181);
  // ------------------------------------------------------------ Wand, Durchgang, Bodenring, Decke
  const o: number[] = [], n: number[] = [], f: number[] = [], uv: number[] = [], m: number[] = [], l: number[] = [], idx: number[] = [], c = new Color(), HOLZ1 = new Color('#c98a55'), HOLZ2 = new Color('#8f5638'), KERN = new Color('#e8b878'), NACHT = new Color('#5a3340');
  const ecke = (x: number, y: number, q: number, nx: number, ny: number, nz: number, farbe: Color, a: number, b: number): number => { o.push(x, y, q); n.push(nx, ny, nz); f.push(farbe.r, farbe.g, farbe.b); uv.push(a, b); m.push(1); l.push(0, 0); return o.length / 3 - 1; };
  const viereck = (a: number, b: number, d: number, e: number): void => { idx.push(a, b, d, a, d, e); };
  const maserung = (w: number, y: number): Color => { const s = Math.sin(w * 23 + Math.sin(y * 1.7 + w * 4) * 1.6), t = Math.sin(w * 9 + y * 0.8); return c.copy(HOLZ1).lerp(s > 0.35 ? KERN : HOLZ2, s > 0.35 ? 0.4 : 0.35 + 0.25 * t).lerp(NACHT, Math.max(0, (y - 1.6) / 2.4)); };
  const je = fein ? 72 : 48, reihen = fein ? 12 : 8, halb = Math.asin(BAUMLOCH.b / 2 / H);
  // Die Spalten liegen am Loch genau auf seinen Kanten, sonst fransten sie aus.
  const winkel = [...Array.from({ length: 13 }, (_, i) => -halb + (i / 12) * 2 * halb), ...Array.from({ length: je }, (_, i) => halb + ((i + 1) / je) * (2 * Math.PI - 2 * halb))];
  const spalten = winkel.map((w, i) => { const imLoch = i > 0 && i < 12, ab = imLoch ? Math.max(0, lochhoehe(Math.sin(w) * H * 0.9999)) : 0; return Array.from({ length: reihen + 1 }, (_, j) => { const y = ab + (DECKE - ab) * (j / reihen), r = wand(w, y), e = 0.02, dr = (wand(w + e, y) - wand(w - e, y)) / (2 * e), s = Math.sin(w), k = Math.cos(w); return ecke(s * r, y, k * r, -s + (k * dr) / r, 0.06, -k - (s * dr) / r, maserung(w, y), y * 0.8, w * 2); }); });
  for (let i = 0; i + 1 < spalten.length; i++) for (let j = 0; j < reihen; j++) viereck(spalten[i]![j]!, spalten[i]![j + 1]!, spalten[i + 1]![j + 1]!, spalten[i + 1]![j]!);
  // Der Durchgang durch den Stamm.
  const bogen = winkel.slice(0, 13).map((w, i): P2 => { const x = Math.sin(w) * H; return [x, i === 0 || i === 12 ? 0 : lochhoehe(x * 0.9999)]; });
  const innen = bogen.map(([x, y]) => { const w = Math.asin(x / H), r = wand(w, y); return ecke(Math.sin(w) * r, y, Math.cos(w) * r, -Math.sign(x) * 0.8, -0.5, 0, c.copy(KERN).lerp(HOLZ2, 0.3), 0, x + y); }), aussen = bogen.map(([x, y]) => ecke(x * 1.18, y * 1.06, Math.sqrt(AUSSEN * AUSSEN - x * x), -Math.sign(x) * 0.8, -0.5, 0, c.copy(HOLZ2), 1.1, x + y));
  for (let i = 0; i < 12; i++) /* Auch der Durchgang nur von innen: Sonst läge er vor der Figur, sobald die Kamera noch draußen ist. */ viereck(innen[i]!, innen[i + 1]!, aussen[i + 1]!, aussen[i]!);
  // Der Bodenring: ausgetretenes Holz, innen läuft es rund ins Harz hinunter.
  const rund = fein ? 64 : 44, ringe = [[0, -0.09, 0.4], [0.012, -0.01, 0.6], [0.05, 0.022, 0.95], [0.14, 0.03, 1]].map(([dr, y, ny]) => Array.from({ length: rund + 1 }, (_, i) => { const w = (i / rund) * 2 * Math.PI, r = harzrand(w) + dr!; return ecke(Math.sin(w) * r, y!, Math.cos(w) * r, -Math.sin(w) * (1 - ny!), ny!, -Math.cos(w) * (1 - ny!), y! < 0 ? c.set('#7a4524') : maserung(w * 2, 0).lerp(KERN, 0.35), r, w * 2); }));
  ringe.push(Array.from({ length: rund + 1 }, (_, i) => { const w = (i / rund) * 2 * Math.PI, vorn = Math.abs(w > Math.PI ? w - 2 * Math.PI : w) < halb, r = vorn ? H + 0.02 : H + 0.12; return ecke(Math.sin(w) * r, 0.03, Math.cos(w) * r, 0, 1, 0, maserung(w * 2, 0), r, w * 2); }));
  for (let j = 0; j + 1 < ringe.length; j++) for (let i = 0; i < rund; i++) viereck(ringe[j]![i]!, ringe[j + 1]![i]!, ringe[j + 1]![i + 1]!, ringe[j]![i + 1]!);
  // Die Schwelle im Durchgang.
  { const e = [[-0.72, H - 0.12, 0], [0.72, H - 0.12, 0], [0.84, AUSSEN - 0.02, 1], [-0.84, AUSSEN - 0.02, 1]].map(([x, q]) => ecke(x!, 0.026, q!, 0, 1, 0, c.copy(HOLZ1).lerp(HOLZ2, 0.4), q!, x!)); viereck(e[0]!, e[3]!, e[2]!, e[1]!); }
  // Die Decke wölbt sich nach oben ins Dunkle.
  const deckel = [[1, 0], [0.72, 0.28], [0.4, 0.5], [0.12, 0.6]].map(([g, y]) => Array.from({ length: rund + 1 }, (_, i) => { const w = (i / rund) * 2 * Math.PI, r = wand(w, DECKE) * g!; return ecke(Math.sin(w) * r, DECKE + y!, Math.cos(w) * r, -Math.sin(w) * 0.4, -0.9, -Math.cos(w) * 0.4, c.copy(NACHT).lerp(HOLZ2, 0.4 * g!), r, w * 2); }));
  for (let j = 0; j + 1 < deckel.length; j++) for (let i = 0; i < rund; i++) viereck(deckel[j]![i]!, deckel[j + 1]![i]!, deckel[j + 1]![i + 1]!, deckel[j]![i + 1]!);
  const g = new BufferGeometry(); for (const [name, w, k] of [['position', o, 3], ['normal', n, 3], ['color', f, 3], ['uv', uv, 2], ['aMuster', m, 1], ['aLicht', l, 2]] as const) g.setAttribute(name, new Float32BufferAttribute(w, k)); g.setIndex(idx);
  const einseitig = (stoffe.satz.stoffe[0] as ShaderMaterial).clone(); einseitig.uniforms = (stoffe.satz.stoffe[0] as ShaderMaterial).uniforms; einseitig.side = FrontSide;
  const holz = new Mesh(g, einseitig as Material); holz.name = 'baumraum';

  // ------------------------------------------------------------ Was an der Wand ist
  const k = new Bastler(), papp = (farbe: string, linie = 0.9): Anstrich => ({ farbe, muster: 'stift', linie, gross: 0.5 }), glut = (farbe: string, kraft: number, linie = 1): Anstrich => ({ farbe, linie, licht: [kraft, 0], linienfarbe: '#8a4a14' });
  const ander = (w: number, y: number, bau: () => void, vor = 0): void => { const r = wand(w, y) - vor; k.bei(lage(Math.sin(w) * r, y, Math.cos(w) * r, w + Math.PI), bau); };
  // Fraßgänge: ein Muttergang, davon gehen seitlich die Larvengänge ab, jeder etwas länger als der davor.
  const gaenge = (w: number, y: number, hoch: number, dreh: number): void => {
    const p = (a: number, b: number): readonly [number, number, number] => { const x = a * Math.cos(dreh) - b * Math.sin(dreh), h = a * Math.sin(dreh) + b * Math.cos(dreh), ww = w + x / H, r = wand(ww, y + h) - 0.012; return [Math.sin(ww) * r, y + h, Math.cos(ww) * r]; };
    const zug = (l2: readonly P2[], breit: number, farbe: string): void => { for (let i = 0; i + 1 < l2.length; i++) k.linie(p(...l2[i]!), p(...l2[i + 1]!), breit, farbe); };
    const mitte = (b: number): number => 0.05 * Math.sin(b * 5 + w);
    zug(Array.from({ length: 9 }, (_, i): P2 => { const b = -hoch / 2 + (i / 8) * hoch; return [mitte(b), b]; }), 5.5, '#7f4a30');
    const zahl = Math.round(hoch / 0.062);
    for (let i = 0; i < zahl; i++) for (const s of [-1, 1]) {
      const t = (i + 0.5) / zahl, b = -hoch / 2 + t * hoch, lang = (0.08 + 0.24 * Math.sin(t * Math.PI)) * (0.85 + z() * 0.3), biegt = (t - 0.5) * 0.62, l2 = [0, 0.4, 0.75, 1].map((q): P2 => [mitte(b) + s * lang * q, b + biegt * lang * 1.6 * q * q]);
      zug(l2.slice(0, 3), 1.5, '#8f5638'); zug(l2.slice(2), 2.6, '#7f4a30');
    }
  };
  gaenge(1.2, 1.35, 1.0, 0.25); gaenge(-1.4, 1.45, 1.15, -0.2); gaenge(2.5, 1.35, 1.1, -0.35); gaenge(-2.45, 1.1, 0.85, 0.5); if (fein) { gaenge(3.1, 2.35, 0.7, 1.3); gaenge(0.72, 2.4, 0.55, 0.7); }
  // Harz läuft aus Rissen und leuchtet: eine Nase, die nach unten dicker wird, mit einem Tropfen.
  for (const [w, y, lang, dick] of [[0.85, 1.9, 0.9, 0.1], [1.75, 2.5, 1.5, 0.13], [-0.95, 2.1, 1.1, 0.11], [-1.9, 2.3, 1.2, 0.14], [2.85, 1.75, 1.1, 0.12], [-2.75, 2.55, 0.8, 0.1], [2.1, 1.0, 0.6, 0.085]] as const) {
    const pkt = Array.from({ length: 7 }, (_, i): readonly [number, number, number] => { const t = i / 6, ww = w + 0.03 * Math.sin(t * 5 + w), r = wand(ww, y - t * lang) - 0.01 - dick * 0.35 * t; return [Math.sin(ww) * r, y - t * lang, Math.cos(ww) * r]; });
    k.stueck(() => { k.schlauch(pkt, (t) => dick * (0.28 + 0.72 * t) * (t > 0.94 ? 0.8 : 1), fein ? 8 : 6, glut('#ff9416', 0.36)); const e = pkt[6]!; k.bei(lage(e[0], e[1] + dick * 0.2, e[2]), () => k.kugel(dick * 1.12, fein ? 9 : 7, glut('#ffa526', 0.42))); });
    const e = pkt[4]!; k.bei(lage(e[0] * 0.95, e[1], e[2] * 0.95, w + Math.PI), () => k.fleck(FLECK.schein, dick * 6, lang * 0.8, '#ff9a2e', 0.34, 0));
    ander(w, y - lang * 0.7, () => k.blatt([[-0.018, 0], [0, -0.09], [0.018, 0], [0, 0.07]], { farbe: '#fff2c8', licht: [0.7, 0] }), dick * 1.35);
  }
  // Zapfen an der Decke, dazwischen Wurzelfäden.
  for (let i = 0; i < (fein ? 13 : 8); i++) { const w = z() * 6.283, d = 1.35 + z() * 0.55, h = 0.2 + z() * 0.35; k.bei(lage(Math.sin(w) * d, DECKE + 0.1 + (1 - d / H) * 0.35, Math.cos(w) * d), () => { if (i % 3 === 2) k.schlauch([[0, 0.1, 0], [0.04, -h * 0.5, 0.02], [-0.02, -h * 1.1, 0]], (t) => 0.03 * (1 - t) + 0.006, 5, papp('#8a5a3c')); else k.drehkoerper([[0, -h], [0.05, -h * 0.7], [0.09, -0.02], [0.13, 0.12]], 7, glut('#ff8a14', 0.34)); }); }
  // Baumpilze, winzige Türen der Ameisen mit Licht dahinter und eine Leiter aus Splittern.
  for (const [w, y, g2] of [[1.45, 0.62, 0.2], [1.55, 0.95, 0.15], [-1.55, 0.5, 0.18], [-2.2, 1.95, 0.16], [2.6, 0.42, 0.17]] as const) ander(w, y, () => k.stueck(() => k.bei(lage(0, 0, -0.02), () => { k.drehkoerper([[g2 * 0.5, -g2 * 0.35], [g2, 0], [g2 * 0.9, g2 * 0.16], [0, g2 * 0.24]], fein ? 11 : 8, papp('#e8785a')); k.drehkoerper([[g2 * 1.01, -0.004], [g2 * 1.02, g2 * 0.05], [g2 * 0.96, g2 * 0.1]], fein ? 11 : 8, papp('#fff0d2', 0)); })));
  for (const [w, y, farbe] of [[2.0, 0.3, '#7ff3e0'], [-2.05, 0.95, '#ffd35a'], [3.0, 0.75, '#ff9ad6'], [-1.15, 0.32, '#7ff3e0'], [2.25, 1.75, '#ffd35a']] as const) ander(w, y, () => {
    const tuer: P2[] = [[-0.07, 0], [0.07, 0], [0.07, 0.11], [0.045, 0.155], [0, 0.17], [-0.045, 0.155], [-0.07, 0.11]];
    k.blatt(tuer.map(([a, b]): P2 => [a * 1.28, b * 1.12]), papp('#7a4a30')); k.blatt(tuer, { farbe, linie: 0.8, licht: [0.75, 0] }, [], 0.012); k.zug([[-0.07, 0.08], [0.07, 0.08]], '#5a2e22', 1.6, 0.02); k.zug([[0, 0], [0, 0.17]], '#5a2e22', 1.6, 0.02);
    k.bei(lage(0, 0.1, 0.05), () => k.fleck(FLECK.schein, 0.28, 0.28, farbe, 0.5, 0)); k.bei(lage(0, -0.02, 0.05), () => k.quader(0.24, 0.02, 0.1, papp('#c98f58')));
  }, 0.045);
  // Die Kante des Lochs, mit Tusche nachgezogen.
  for (let i = 0; i < 12; i++) { const [a, b] = [bogen[i]!, bogen[i + 1]!].map(([x, y]) => { const w = Math.asin(x / H), r = wand(w, y) - 0.012; return [Math.sin(w) * r, y, Math.cos(w) * r] as const; }); k.linie(a!, b!, 2.2); }
  for (let i = 0; i < rund; i++) { const [a, b] = [i, i + 1].map((j) => { const w = (j / rund) * 2 * Math.PI, r = harzrand(w) + 0.045; return [Math.sin(w) * r, 0.03, Math.cos(w) * r] as const; }); k.linie(a!, b!, 1.6, '#5a2e22'); }
  const schmuck: Fertig = k.fertig(eltern, guete, fein ? 0 : 0.85, stoffe.satz);
  schmuck.netze[2]!.renderOrder = 2;

  // ------------------------------------------------------------ Das Harz
  const stoesse = Array.from({ length: 3 }, () => new Vector4(0, 0, -99, 0)); let naechster = 0;
  const harz = new ShaderMaterial({
    uniforms: { ...u, uStoss: { value: stoesse } }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vOrt; void main() { vOrt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `${LICHT_GLSL}
      uniform vec4 uStoss[3]; varying vec3 vOrt;
      float w1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float rausch(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(w1(i), w1(i + vec2(1.0, 0.0)), f.x), mix(w1(i + vec2(0.0, 1.0)), w1(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main() {
        vec3 zu = normalize(uAuge - vOrt); float r = length(vOrt.xz), kipp = 1.0 - zu.y, flach = pow(kipp, 3.0);
        // Zum Rand hin dicker und dunkler, in der Mitte fast klar: Dort schaut man hindurch.
        float rand = smoothstep(1.25, 1.98, r); vec3 farbe = mix(vec3(1.0, 0.72, 0.3), vec3(0.78, 0.36, 0.06), rand); float deckt = 0.03 + 0.32 * rand * rand + 0.2 * flach;
        // Schlieren, wie erstarrter Honig.
        float s = rausch(vOrt.xz * 1.6 + rausch(vOrt.xz * 2.3) * 1.5); deckt += 0.05 * smoothstep(0.56, 0.6, s) * (0.3 + rand);
        // Bläschen, die etwas tiefer stecken: Sie verschieben sich gegen die Oberfläche.
        for (int e = 0; e < 2; e++) { vec2 p = (vOrt.xz - zu.xz / max(0.25, zu.y) * (0.12 + 0.16 * float(e))) * (3.2 + 1.7 * float(e)), z = floor(p), f = fract(p) - 0.5; float w = w1(z + float(e) * 17.0); if (w > 0.72) { float g = 0.05 + 0.13 * w1(z + 3.0), a = length(f - (vec2(w1(z + 1.0), w1(z + 2.0)) - 0.5) * 0.6); float ring = smoothstep(0.028, 0.0, abs(a - g)); farbe = mix(farbe, vec3(1.0, 0.94, 0.74), ring); deckt = max(deckt, ring * 0.5); float punkt = smoothstep(g * 0.3, g * 0.2, length(f - (vec2(w1(z + 1.0), w1(z + 2.0)) - 0.5) * 0.6 - vec2(-g, -g) * 0.42)); deckt = max(deckt, punkt * 0.7); farbe = mix(farbe, vec3(1.0), punkt); } }
        // Der Glanz obenauf: zwei schräge Streifen, die mit dem Blick wandern, und nur am Rand.
        float b = dot(vOrt.xz - zu.xz * 1.1, normalize(vec2(0.8, 0.45))), strich = step(0.86, b) * step(b, 0.98) + step(1.04, b) * step(b, 1.08) + step(-1.32, b) * step(b, -1.24); strich *= smoothstep(1.95, 1.8, r) * smoothstep(0.55, 1.1, r);
        farbe = mix(farbe, vec3(1.0, 0.97, 0.88), strich); deckt = max(deckt, strich * 0.3);
        // Wo jemand aufkommt, läuft ein Ring hinaus.
        for (int i = 0; i < 3; i++) { float t = uZeit - uStoss[i].z; if (t > 0.0 && t < 1.4) { float d = distance(vOrt.xz, uStoss[i].xy), k = smoothstep(0.12, 0.0, abs(d - t * 2.6)) * (1.0 - t / 1.4); farbe = mix(farbe, vec3(1.0, 0.98, 0.85), k); deckt = max(deckt, k * 0.75); } }
        gl_FragColor = vec4(farbe, min(0.95, deckt));${SCHLUSS}
      }`,
  });
  const scheibe = new Mesh(new CircleGeometry(HARZBODEN.r + 0.08, 48).rotateX(-R), harz); /* Über dem Deckel, sonst verdeckte er es. */ scheibe.position.y = 0.008; scheibe.name = 'harzboden'; scheibe.frustumCulled = false; scheibe.renderOrder = -4; scheibe.raycast = () => {};
  holz.renderOrder = 0; holz.frustumCulled = false; holz.raycast = () => {};
  eltern.add(holz, scheibe);
  return {
    gruppe: [holz, scheibe, ...schmuck.netze], stoffe: harz,
    stoss(x, q, zeit) { stoesse[naechster++ % 3]!.set(x, q, zeit, 1); },
    entsorgen() { g.dispose(); einseitig.dispose(); schmuck.entsorgen(); scheibe.geometry.dispose(); harz.dispose(); },
  };
}

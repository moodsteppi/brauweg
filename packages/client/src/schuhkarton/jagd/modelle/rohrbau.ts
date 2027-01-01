/**
 * In den Rohren (rohre.ts im Kern): Wer hineinläuft, sieht das Haus aufgeschnitten wie auf einem Bauplan, dunkle Zimmer, Mauern aus Ziegeln, und darin das
 * Blechrohr, in dem er steckt, oben offen, mit Nähten, Nieten und einem farbigen Rand. So sieht man die Figur, jede Abzweigung und in welcher Wand man ist.
 *
 * Alles ist EIN Netz mit einem eigenen Stoff. Jede Strecke bringt ihre ganze Rinne mit; was davon im Inneren einer anderen stünde, lässt der Stoff weg: So gehen
 * Kreuzungen und Biegungen ohne Naht ineinander über. Durch jede Öffnung fällt Licht. Lauert die Hand des Alien davor, wird es rot, wie in den Tunneln.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial, Vector2, Vector4 } from 'three';

import { imSchrank, INNEN, MAUERN, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAENDE, GARAGE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHRE, ROHRLOECHER, STOPFEN } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt, Rechteck } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN, MENSCH, ROHRWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { ABFALL, rohrtiefe } from '../ebene';
import type { Guete } from '../../modelle/schnittstellen';
import { ROHRFARBE } from './formen';
import { baueAufstieg } from './rohraufstieg';
import { baueStopfen } from './rohrstopfen';
import { LAUERT, type Tunnelbild } from './tunnelbau';

/** So weit ist das Blech von der Mitte weg: so weit wie jemand laufen kann, seine Schultern und eine Handbreit. */
export const ROHRWEITE = ROHRWERTE.halb + MENSCH.radius + 0.1;
/** Hier ist das Rohr aufgeschnitten. Höher, und die vordere Wand verdeckte die Figur. */
export const ROHRSCHNITT = ROHRWEITE + 0.1;
/** Der Querschnitt: rund, aber unten flach genug, dass niemand sichtbar im Blech versinkt. Abstand von der Mitte und Höhe. */
const QUERSCHNITT: readonly (readonly [number, number])[] = [...[0, 0.38, 0.62, 0.8, 0.92, 0.985, 1].map((a) => [a * ROHRWEITE, ROHRWEITE * (1 - Math.cbrt(1 - a ** 3))] as const), [ROHRWEITE, ROHRSCHNITT]];
/** So weit reicht der helle Fleck Zimmerboden vor einer Öffnung. */
const VORPLATZ = 1.15;

export type Rohrbild = Omit<Tunnelbild, 'netz'> & { /** 0 bis 1: Solange man eben erst hineinläuft, ist es noch nicht ganz da. */ da: number; /** Wo die Kamera steht. */ auge?: Punkt };
export interface Rohrmodell { gruppe: Group; stelle(b: Rohrbild | null): void; entsorgen(): void }

/** Was ein Stück ist: Zimmer und Garten im Schnitt, Rohr, Stich zu einer Öffnung (mit Pfeilen am Boden), Ziegel, Holz und der Boden vor einer Öffnung. */
const ART = { grund: 0, rohr: 1, stich: 2, ziegel: 3, holz: 4, davor: 5 } as const;

/** Das Blech geht auch dort weiter, wo niemand durchkommt; was darin steckt, baut rohrstopfen.ts. Die Stiche zu den Öffnungen stehen wie im Kern ganz hinten. */
const BLECHE = [...STOPFEN.map(({ x, z }) => ({ a: { x: x - ROHRWERTE.stopfen, z }, b: { x: x + ROHRWERTE.stopfen, z } })), ...ROHRE];

function form(): BufferGeometry {
  const ort: number[] = [], normale: number[] = [], art: number[] = [], lauf: number[] = [], index: number[] = [];
  /** `quer`: Abstand von der eigenen Mitte. `laengs`: So weit ist es vom Anfang der Strecke, −1 in einem Kessel. `bogen`: am Querschnitt entlang gemessen, für die Nieten. */
  interface Ecke { p: readonly [number, number, number]; n: readonly [number, number, number]; quer: number; laengs: number; bogen: number }
  const viereck = (e: readonly Ecke[], a: number): void => { const i = ort.length / 3; for (const { p, n, quer, laengs, bogen } of e) { ort.push(...p); normale.push(...n); art.push(a); lauf.push(quer, laengs, bogen); } index.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const flach = (x0: number, x1: number, z0: number, z1: number, y: number, a: number): void => viereck(([[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as const).map(([x, z]) => ({ p: [x, y, z], n: [0, 1, 0], quer: 0, laengs: 0, bogen: 0 })), a);
  const kasten = ({ x, z, b, t }: Rechteck, a: number, hoch: number): void => flach(x - b / 2, x + b / 2, z - t / 2, z + t / 2, ROHRSCHNITT + hoch, a);

  flach(-90, 160, -90, 140, ROHRSCHNITT, ART.grund);
  for (const w of [...AUSSENWAENDE, ...MAUERN]) kasten(w, ART.ziegel, 0.004);
  for (const m of MOEBEL) if (imSchrank(m) || m.art === 'schuhregal' || m.art === 'riesenzeile') kasten(m, ART.holz, 0.006);
  // Vor der Öffnung in der Garage liegt der Boden tiefer.
  for (const l of ROHRLOECHER) flach(l.x - 3, l.x + 3, l.z - 3, l.z + 3, -0.03 - rohrtiefe(l), ART.davor);

  // Je Punkt des Querschnitts: wohin das Blech dort schaut und wie weit er am Bogen entlang von der Mitte liegt.
  const neigung = QUERSCHNITT.map((_, i) => { const [a, b] = [QUERSCHNITT[Math.max(0, i - 1)]!, QUERSCHNITT[Math.min(QUERSCHNITT.length - 1, i + 1)]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return i === 0 ? [0, 1] as const : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as const; });
  const bogen = QUERSCHNITT.map((_, i) => QUERSCHNITT.slice(1, i + 1).reduce((s, q, j) => s + Math.hypot(q[0] - QUERSCHNITT[j]![0], q[1] - QUERSCHNITT[j]![1]), 0));
  // `hoch`: eine Spur Abstand, denn in der Mitte einer Kreuzung liegen mehrere Rinnen fast auf derselben Höhe, und sonst flimmerten sie dort.
  // Fällt es ab, bleibt der Rand oben: Dort ist die Mauer aufgeschnitten.
  const ecke = (m: Punkt, rx: number, rz: number, i: number, laengs: number, seite: number, hoch = 0): Ecke => { const [d, y] = QUERSCHNITT[i]!, [nd, ny] = neigung[i]!; return { p: [m.x + rx * d, y + hoch - (i + 1 < QUERSCHNITT.length ? rohrtiefe(m) : 0), m.z + rz * d], n: [rx * nd, ny, rz * nd], quer: d, laengs, bogen: bogen[i]! * seite }; };
  BLECHE.forEach(({ a, b }, nr) => {
    const l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, stich = nr >= BLECHE.length - ROHRLOECHER.length;
    const hoch = stich ? 0.006 : 0, weg = [{ p: a, l: 0 }, ...(rohrtiefe(b) > 0 ? [{ p: { x: ABFALL, z: b.z }, l: ABFALL - a.x }] : []), { p: b, l }];
    for (const [j, n] of weg.slice(1).entries()) {
      const v = weg[j]!;
      for (const s of [1, -1]) for (let i = 0; i + 1 < QUERSCHNITT.length; i++) viereck([ecke(v.p, s * nx, s * nz, i, v.l, s, hoch), ecke(n.p, s * nx, s * nz, i, n.l, s, hoch), ecke(n.p, s * nx, s * nz, i + 1, n.l, s, hoch), ecke(v.p, s * nx, s * nz, i + 1, v.l, s, hoch)], stich ? ART.stich : ART.rohr);
    }
  });
  // Um jede Ecke und Abzweigung ein runder Kessel. An einer Öffnung ist keiner: Dort geht es hinaus.
  const enden = ROHRE.flatMap((r) => [r.a, r.b]).filter((p, i, alle) => alle.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.01) === i && !ROHRLOECHER.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.01));
  for (const p of enden) for (let i = 0; i < 24; i++) {
    const [u, v] = [i, i + 1].map((w) => [Math.cos((w / 24) * 2 * Math.PI), Math.sin((w / 24) * 2 * Math.PI)] as const) as [readonly [number, number], readonly [number, number]];
    for (let j = 0; j + 1 < QUERSCHNITT.length; j++) viereck([ecke(p, ...u, j, -1, 1, -0.006), ecke(p, ...v, j, -1, 1, -0.006), ecke(p, ...v, j + 1, -1, 1, -0.006), ecke(p, ...u, j + 1, -1, 1, -0.006)], ART.rohr);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normale, 3));
  g.setAttribute('aArt', new Float32BufferAttribute(art, 1));
  g.setAttribute('aLauf', new Float32BufferAttribute(lauf, 3));
  g.setIndex(index);
  return g;
}

const BLECH = /* glsl */ `
uniform vec4 uStrecken[${BLECHE.length}]; uniform vec4 uLoch[${ROHRLOECHER.length}]; uniform vec2 uHin[${ROHRLOECHER.length}]; uniform vec2 uFigur; uniform vec3 uFarbe; uniform vec4 uWelle; uniform float uDa;
varying vec3 vOrt; varying vec3 vN; varying vec3 vLauf; varying float vArt;
float wuerfel(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float korn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wuerfel(i), wuerfel(i + vec2(1.0, 0.0)), f.x), mix(wuerfel(i + vec2(0.0, 1.0)), wuerfel(i + 1.0), f.x), f.y); }
float mitte(vec2 p) {
  float d = 1e3;
  for (int i = 0; i < ${BLECHE.length}; i++) { vec2 a = uStrecken[i].xy, r = uStrecken[i].zw - a; d = min(d, length(p - a - r * clamp(dot(p - a, r) / max(dot(r, r), 1e-4), 0.0, 1.0))); }
  return d;
}
/** Wie weit es bis zum hellen Fleck vor der nächsten Öffnung ist; unter 0 steht man darin. */
float davor(vec2 p) {
  float d = 1e3;
  for (int i = 0; i < ${ROHRLOECHER.length}; i++) { vec2 r = p - uLoch[i].xy; float vorn = dot(r, uHin[i]); d = min(d, max(length(r) - ${VORPLATZ.toFixed(2)}, -vorn)); }
  return d;
}
void main() {
  if (uDa < 1.0 && wuerfel(floor(gl_FragCoord.xy)) > uDa) discard;
  vec2 p = vOrt.xz;
  float d = mitte(p), hell = 0.0;
  vec3 farbe;
  if (vArt > 4.5) {
    // Der Zimmerboden vor einer Öffnung: Dielen im Licht.
    float w = 1e3;
    for (int i = 0; i < ${ROHRLOECHER.length}; i++) w = min(w, length(p - uLoch[i].xy));
    farbe = mix(vec3(0.5, 0.33, 0.19), vec3(0.42, 0.27, 0.15), step(0.5, wuerfel(vec2(floor(p.y / 0.42), 3.0))));
    if (fract(p.y / 0.42) < 0.06) farbe *= 0.4;
    farbe *= 1.0 - smoothstep(1.0, 2.6, w);
    hell = 0.8;
  } else if (vArt < 0.5 || vArt > 2.5) {
    float rand = d - ${ROHRWEITE.toFixed(3)}, k = fwidth(d) + 1e-4;
    if (rand < 0.0 || davor(p) < 0.0) discard;
    if (vArt < 0.5) {
      // Dunkle Zimmer, die Dielen ahnt man nur; draußen Rasen.
      bool drin = ${[INNEN, GARAGE, BAD, HEIZRAUM, TERRARIENRAUM].map((r) => `(p.x > ${r.x0.toFixed(1)} && p.x < ${r.x1.toFixed(1)} && p.y > ${r.z0.toFixed(1)} && p.y < ${r.z1.toFixed(1)})`).join(' || ')};
      farbe = drin ? vec3(0.07, 0.055, 0.075) * (fract(p.y / 0.8) < 0.05 ? 0.6 : 1.0) : mix(vec3(0.028, 0.05, 0.036), vec3(0.036, 0.064, 0.045), step(0.5, korn(p * 1.7)));
    } else if (vArt < 3.5) {
      // Ziegel im Schnitt, jede zweite Reihe versetzt.
      vec2 z = vec2(p.x / 0.62, p.y / 0.3); z.x += 0.5 * mod(floor(z.y), 2.0);
      vec2 f = abs(fract(z) - 0.5);
      farbe = mix(vec3(0.27, 0.105, 0.075), vec3(0.35, 0.15, 0.1), wuerfel(floor(z)));
      if (f.x > 0.455 || f.y > 0.42) farbe = vec3(0.3, 0.26, 0.22);
    } else farbe = mix(vec3(0.3, 0.17, 0.08), vec3(0.24, 0.13, 0.06), step(0.5, fract((p.x + p.y) * 1.3 + korn(p * 2.0) * 0.5)));
    // Der Rand vom Blech: hell, in der Farbe der Rohre, und außen ein Tuschestrich.
    farbe = mix(vec3(0.015), farbe, smoothstep(0.13, 0.13 + k, rand));
    farbe = mix(uFarbe, farbe, smoothstep(0.095, 0.095 + k, rand));
    farbe = mix(vec3(0.72, 0.78, 0.8), farbe, smoothstep(0.03, 0.03 + k, rand));
    hell = rand < 0.13 ? 0.85 : 0.6;
  } else {
    // Was im Inneren einer anderen Strecke stünde, fehlt: Dort geht es weiter.
    if (d < vLauf.x - 0.02) discard;
    vec3 n = normalize(vN);
    // Ein heller Streifen läuft auf dem Boden mit, einer an der Seite: So liest man es als rundes Blech.
    float glanz = pow(max(dot(n, normalize(vec3(-0.35, 0.9, 0.25))), 0.0), 3.0) + 0.5 * pow(max(dot(n, normalize(vec3(0.6, 0.45, 0.65))), 0.0), 10.0);
    farbe = vec3(0.17, 0.215, 0.245) + vec3(0.25, 0.28, 0.29) * glanz;
    if (vLauf.y >= 0.0) {
      // Bahn an Bahn, dazwischen eine Naht mit Nieten zu beiden Seiten.
      float t = vLauf.y / 1.5, von = (fract(t + 0.5) - 0.5) * 1.5;
      farbe *= 0.94 + 0.12 * wuerfel(vec2(floor(t + 0.5), 7.0));
      if (vLauf.y > 0.5) {
        if (abs(von) < 0.055) farbe *= 1.28;
        if (abs(abs(von) - 0.055) < 0.012) farbe *= 0.3;
        vec2 niete = vec2(abs(von) - 0.15, (fract(vLauf.z / 0.24) - 0.5) * 0.24);
        float r = length(niete);
        if (r < 0.034) farbe = r < 0.022 ? farbe * 1.6 : farbe * 0.35;
      }
      // In den Stichen zeigen Pfeile hinaus.
      if (vArt > 1.5 && abs(vLauf.z) < 0.27 && fract((vLauf.y + abs(vLauf.z) * 0.9) / 0.75) < 0.2) farbe = mix(farbe, uFarbe * 1.25, 0.85);
    }
    if (korn(p * 5.0) > 0.86) farbe *= 0.86;
    float y = vOrt.y;
    if (y > ${(ROHRSCHNITT - 0.13).toFixed(3)}) farbe = uFarbe * 0.8;
    if (abs(y - ${(ROHRSCHNITT - 0.13).toFixed(3)}) < 0.014) farbe = vec3(0.015);
    hell = 0.62;
  }
  // Man trägt selbst etwas Licht mit sich, und durch jede Öffnung fällt welches.
  hell += 0.5 * (1.0 - smoothstep(1.0, 7.5, length(p - uFigur)));
  vec3 licht = vec3(hell);
  for (int i = 0; i < ${ROHRLOECHER.length}; i++) { float a = 1.0 - smoothstep(0.3, 3.4, length(p - uLoch[i].xy)); licht += a * a * mix(vec3(1.0, 0.82, 0.5), vec3(1.6, 0.1, 0.05), uLoch[i].z); }
  farbe *= licht;
  // Horcht das Alien, läuft das Dröhnen als Ring durch Blech und Mauern.
  if (uWelle.w > 0.0) {
    float f = uWelle.z - length(p - uWelle.xy);
    float ring = step(0.0, f) * step(f, 0.9) + 0.6 * step(1.7, f) * step(f, 2.2) + 0.35 * step(3.0, f) * step(f, 3.3);
    farbe = mix(farbe, vec3(0.86, 0.5, 0.08), ring * uWelle.w * (vArt > 0.5 && vArt < 2.5 ? 1.0 : 0.6));
  }
  gl_FragColor = vec4(farbe, 1.0);
  #include <colorspace_fragment>
}`;

export function baueRohre({ guete }: { guete: Guete }): Rohrmodell {
  const gruppe = new Group(), geometrie = form(), stopfen = baueStopfen(guete), aufstieg = baueAufstieg(guete);
  gruppe.name = 'rohre';
  gruppe.visible = false;
  const u = {
    uStrecken: { value: BLECHE.map(({ a, b }) => new Vector4(a.x, a.z, b.x, b.z)) }, uLoch: { value: ROHRLOECHER.map((l) => new Vector4(l.x, l.z, 0, 1)) }, uHin: { value: ROHRLOECHER.map((l) => new Vector2(l.nx, l.nz)) },
    uFigur: { value: new Vector2() }, uFarbe: { value: new Color(ROHRFARBE) }, uWelle: { value: new Vector4() }, uDa: { value: 1 },
  };
  const blech = new ShaderMaterial({
    side: DoubleSide, uniforms: u, fragmentShader: BLECH,
    vertexShader: 'attribute float aArt; attribute vec3 aLauf; varying vec3 vOrt; varying vec3 vN; varying vec3 vLauf; varying float vArt;\nvoid main() { vOrt = position; vN = normal; vLauf = aLauf; vArt = aArt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  });
  const netz = new Mesh(geometrie, blech);
  netz.frustumCulled = false;
  gruppe.add(netz, stopfen.gruppe, aufstieg.gruppe);
  return {
    gruppe,
    stelle(b) {
      gruppe.visible = b !== null && b.da > 0;
      if (!b) return;
      u.uDa.value = b.da;
      // Das Blech löst sich in Punkte auf, der Kram darin kann das nicht: Er ist erst da, wenn das Rohr es fast ganz ist.
      stopfen.gruppe.visible = aufstieg.gruppe.visible = b.da > 0.6;
      stopfen.stelle(b.zeit);
      if (b.auge) aufstieg.stelle(b.auge);
      ROHRLOECHER.forEach((l, i) => { const w = u.uLoch.value[i]!, rot = b.hand && Math.hypot(b.hand.x - l.x, b.hand.z - l.z) < LAUERT ? 1 : 0; w.z += (rot - w.z) * 0.15; });
      u.uFigur.value.set(b.figur.x, b.figur.z);
      if (b.welle) u.uWelle.value.set(b.welle.x, b.welle.z, b.welle.weite, 1 - 0.4 * Math.min(1, b.welle.weite / HORCHEN.weite)); else u.uWelle.value.w = 0;
    },
    entsorgen() { geometrie.dispose(); blech.dispose(); stopfen.entsorgen(); aufstieg.entsorgen(); },
  };
}

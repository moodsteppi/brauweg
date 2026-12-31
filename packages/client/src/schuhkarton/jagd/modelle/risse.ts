/**
 * Was der Faustschlag im Boden hinterlässt: eine Delle mit dunkler Mitte, hochstehenden Splittern und Rissen. Sie bleibt die ganze Runde.
 *
 * Alle zusammen sind EIN Zeichenaufruf. Jede Delle ist dieselbe Form, aber gedreht, gespiegelt und verbeult; die Splitter haben die
 * Farbe des Bodens, aus dem sie kommen. Sie liegt höher als alles, was auf den Boden gemalt ist, auch die Spuren: Sie ist ja jünger.
 */
import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';

import { aufFleck, imKarton, klemme, LACHEN, MOEBEL, raumBei, SCHNEE, type Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';
import { aufTeppich } from '@brauweg/schuhkarton-kern/jagd/badmoebel';
import type { Krater } from '@brauweg/schuhkarton-kern/jagd/typen';

import { bildhoehe } from '../ebene';
import { FARBE, lage, wuerfel } from '../../modelle/stil-haus';
import { SPURFARBEN, TEPPICH } from './formen';
import { anRampe } from './gangbogen';

export interface Rissmodell { netz: InstancedMesh; stelle: (liste: readonly Krater[], zeit: number) => void; entsorgen: () => void }

/** So viele zeigt das Haus zugleich, sonst fallen die ältesten weg: Das Alien schlägt höchstens alle paar Sekunden zu. */
export const HOECHSTENS_KRATER = 64;
/** Halbmesser der Delle und der längsten Risse. */
export const DELLE = 0.95, RISSWEITE = 2.3;
/** So hoch steht der höchste Splitter. */
const SPLITTER = 0.3;
const WACHSEN = 0.15;

/** Ton je Ecke: 0 Tinte, 1 dunkle Mitte, 2 der Boden selbst, 3 seine frische, helle Bruchkante. */
function form(fein: boolean): BufferGeometry {
  const ort: number[] = [], ton: number[] = [], index: number[] = [], z = wuerfel(77);
  const ecke = (x: number, y: number, zz: number, t: number): number => { ort.push(x, y, zz); ton.push(t); return ton.length - 1; };
  const flach = (punkte: readonly (readonly [number, number, number])[], t: number): void => {
    const nr = punkte.map(([x, y, zz]) => ecke(x, y, zz, t));
    for (let i = 1; i + 1 < nr.length; i++) index.push(nr[0]!, nr[i + 1]!, nr[i]!);
  };
  const auf = (w: number, r: number, y: number): readonly [number, number, number] => [Math.cos(w) * r, y, Math.sin(w) * r];
  const stern = (n: number, innen: number, aussen: number, y: number, t: number): void => {
    const mitte = ecke(0, y, 0, t), ring = Array.from({ length: 2 * n }, (_, i) => { const [a, b, c] = auf((i / n) * Math.PI, (i % 2 ? innen : aussen) * (0.88 + z() * 0.24), y); return ecke(a, b, c, t); });
    ring.forEach((e, i) => index.push(mitte, ring[(i + 1) % ring.length]!, e));
  };
  const n = fein ? 9 : 7;
  // Risse zuerst, sie liegen zuunterst: vom Rand der Delle nach außen, im Zickzack und immer dünner.
  for (let i = 0; i < n; i++) {
    let w = ((i + z() * 0.5) / n) * 2 * Math.PI, r = DELLE * 0.6, breit = 0.11 + z() * 0.05;
    const weit = RISSWEITE * (i % 2 ? 0.66 + z() * 0.12 : 0.88 + z() * 0.12), teile = fein ? 5 : 3, schritt = (weit - r) / teile;
    for (let j = 0; j < teile; j++) {
      const w2 = w + (z() - 0.5) * 0.44, r2 = r + schritt, b2 = j === teile - 1 ? 0 : breit * 0.72, q = (a: number, rr: number, s: number): readonly [number, number, number] => [Math.cos(a) * rr - Math.sin(a) * s, 0, Math.sin(a) * rr + Math.cos(a) * s];
      flach([q(w, r, -breit / 2), q(w, r, breit / 2), q(w2, r2, b2 / 2), ...(b2 > 0 ? [q(w2, r2, -b2 / 2)] : [])], 0);
      // Ein Seitenast.
      if (fein && j === 1) flach([q(w2, r2, -0.03), q(w2, r2, 0.03), q(w2 + (z() < 0.5 ? 0.4 : -0.4), r2 + 0.4, 0)], 0);
      w = w2; r = r2; breit = b2;
    }
  }
  stern(n, DELLE * 0.74, DELLE * 1.06, 0.004, 0);
  stern(n, DELLE * 0.66, DELLE * 0.94, 0.012, 2);
  stern(n, DELLE * 0.42, DELLE * 0.7, 0.02, 1);
  stern(n, DELLE * 0.2, DELLE * 0.4, 0.028, 0);
  // Splitter rundum: innen hochgebogen, außen noch fest. Unter jedem ein etwas größeres Stück Tinte als Umriss.
  for (let i = 0; i < n + 1; i++) {
    const w = ((i + 0.5 * z()) / (n + 1)) * 2 * Math.PI, b = 0.2 + z() * 0.13, hoch = SPLITTER * (0.5 + z() * 0.5), r0 = DELLE * (0.5 + z() * 0.12), r1 = DELLE * (1.02 + z() * 0.12), schief = (z() - 0.5) * 0.24;
    const q = (r: number, s: number, y: number): readonly [number, number, number] => [Math.cos(w) * r - Math.sin(w) * s, y, Math.sin(w) * r + Math.cos(w) * s];
    const rand = 0.035;
    flach([q(r1 + rand, -b - rand, 0.026), q(r1 + rand, b + rand, 0.026), q(r0 - rand + schief, b * 0.7 + rand, hoch - 0.012), q(r0 - rand - schief, -b * 0.6 - rand, hoch - 0.012)], 0);
    flach([q(r1, -b, 0.034), q(r1, b, 0.034), q(r0 + schief, b * 0.7, hoch), q(r0 - schief, -b * 0.6, hoch)], 2);
    // Die Bruchkante ist hell: So sieht man, dass es frisch gebrochen ist.
    const m = 0.82;
    flach([q(r1 + (r0 + schief - r1) * m, b * (1 - 0.3 * m), 0.034 + (hoch - 0.034) * m + 0.006), q(r0 + schief, b * 0.7, hoch + 0.006), q(r0 - schief, -b * 0.6, hoch + 0.006), q(r1 + (r0 - schief - r1) * m, -b * (1 - 0.4 * m), 0.034 + (hoch - 0.034) * m + 0.006)], 3);
  }
  // Krümel, die weggeflogen sind.
  for (let i = 0; i < (fein ? 9 : 4); i++) {
    const w = z() * 6.28, r = DELLE * (1.2 + z() * 0.9), g = 0.06 + z() * 0.08, dreh = z() * 6.28;
    const eck = (a: number, rr: number, y: number): readonly [number, number, number] => [Math.cos(w) * r + Math.cos(dreh + a) * rr, y, Math.sin(w) * r + Math.sin(dreh + a) * rr];
    flach([eck(0, g + 0.03, 0.006), eck(2.2, g + 0.03, 0.006), eck(3.9, g * 0.8 + 0.03, 0.006)], 0);
    flach([eck(0, g, 0.05), eck(2.2, g, 0.014), eck(3.9, g * 0.8, 0.014)], 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aTon', new Float32BufferAttribute(ton, 1));
  g.setIndex(index);
  return g;
}

/** Farbe des Bodens an dieser Stelle. */
function boden({ x, y, z }: Krater, m: Moebel | null): string {
  if (m) return m.art === 'riesensofa' || m.art === 'armlehne' || m.art === 'sofalehne' ? '#a9557a' : m.art === 'riesenbett' ? '#e3b558' : FARBE.holz;
  if (y > 0.05) return FARBE.holz;
  if (SCHNEE.some((f) => aufFleck(f, x, z))) return '#eef6fa';
  const lache = LACHEN.find((f) => aufFleck(f, x, z));
  if (lache) return SPURFARBEN[lache.farbe as 1 | 2 | 3];
  if (imKarton({ x, y, z })) return '#cda06c';
  switch (raumBei(x, z)) {
    case 'kueche': return '#dce7de';
    case 'schlafzimmer': return '#bba9cb';
    case 'flur': return '#e2dac8';
    case 'garage': return '#a7a2b0';
    case 'wildgarten': return '#7da05a';
    case 'badezimmer': return aufTeppich({ x, y: 0, z }) ? '#f3c9d2' : '#8ccbc4';
    default: return x > TEPPICH.x0 && x < TEPPICH.x1 && z > TEPPICH.z0 && z < TEPPICH.z1 ? '#6f9caa' : '#d6a97e';
  }
}
/** Auf einem Möbel darf sie nicht über dessen Rand hinausreichen. */
function groesse(k: Krater, m: Moebel | null): number {
  if (!m) return 1;
  const rand = m.rund ? m.b / 2 - Math.hypot(k.x - m.x, k.z - m.z) : Math.min(m.b / 2 - Math.abs(k.x - m.x), m.t / 2 - Math.abs(k.z - m.z));
  return klemme(rand / RISSWEITE, 0.2, 1);
}

export function baueRisse(fein: boolean): Rissmodell {
  const geometrie = form(fein), art = new InstancedBufferAttribute(new Float32Array(HOECHSTENS_KRATER * 3), 3);
  geometrie.setAttribute('aArt', art);
  const stoff = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { uJetzt: { value: 0 } },
    vertexShader: /* glsl */ `
      #include <common>
      attribute float aTon;
      attribute vec3 aArt; // Zeitpunkt, Beule, Größe
      uniform float uJetzt;
      varying vec3 vFarbe;
      void main() {
        float t = clamp((uJetzt - aArt.x) / ${WACHSEN.toFixed(2)}, 0.0, 1.0), auf = 1.0 - (1.0 - t) * (1.0 - t);
        float w = atan(position.z, position.x), beule = 1.0 + 0.13 * sin(w * 3.0 + aArt.y) + 0.08 * sin(w * 5.0 - aArt.y * 2.0);
        vec3 p = vec3(position.xz * beule * mix(0.25, 1.0, auf) * aArt.z, position.y * auf * mix(aArt.z, 1.0, 0.4)).xzy;
        // Licht von schräg vorn, in Stufen wie überall: Splitter, die ihm zugewandt sind, sind heller.
        float hell = 0.86 + 0.14 * step(0.0, sin(w + aArt.y + instanceMatrix[0][2] * 2.0));
        vFarbe = aTon < 0.5 ? TINTE : aTon < 1.5 ? instanceColor * 0.32 : aTon < 2.5 ? instanceColor * hell : mix(instanceColor, vec3(1.0), 0.45);
        vec4 q = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        q.xyz *= 1.0 - min(0.1, 0.004 / max(0.05, -q.z) + 0.0003);
        gl_Position = projectionMatrix * q;
      }`.replace('TINTE', (() => { const c = new Color(FARBE.tinte); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; })()),
    fragmentShader: /* glsl */ `
      varying vec3 vFarbe;
      void main() {
        gl_FragColor = vec4(vFarbe, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const netz = new InstancedMesh(geometrie, stoff, HOECHSTENS_KRATER), m = new Matrix4(), c = new Color();
  netz.name = 'risse';
  netz.count = 0;
  netz.frustumCulled = false;
  netz.raycast = () => {};
  netz.instanceMatrix.setUsage(DynamicDrawUsage);
  netz.setColorAt(0, c);
  let vorher = '';
  return {
    netz,
    stelle(liste, zeit) {
      stoff.uniforms.uJetzt!.value = zeit;
      const da = liste.slice(-HOECHSTENS_KRATER), jetzt = da.map((k) => `${k.um}:${k.x}`).join();
      netz.visible = da.length > 0;
      if (jetzt === vorher) return;
      vorher = jetzt;
      da.forEach((k, i) => {
        // Alles aus dem Ort, damit sie auf jedem Gerät und in jedem Bild gleich aussieht.
        const z = wuerfel(Math.round(k.x * 97 + k.z * 1013 + k.um * 10)), moebel = k.y > 0.05 ? MOEBEL.find((f) => Math.abs(f.y - k.y) < 0.05 && Math.abs(f.x - k.x) <= f.b / 2 && Math.abs(f.z - k.z) <= f.t / 2) ?? null : null;
        netz.setMatrixAt(i, anRampe(m.copy(lage(k.x, bildhoehe(k) + 0.052, k.z, z() * 2 * Math.PI)), k));
        art.setXYZ(i, k.um, z() * 6.28, groesse(k, moebel) * (0.9 + z() * 0.2));
        netz.setColorAt(i, c.set(boden(k, moebel)));
      });
      netz.count = da.length;
      netz.instanceMatrix.needsUpdate = netz.instanceColor!.needsUpdate = art.needsUpdate = true;
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); netz.dispose(); },
  };
}

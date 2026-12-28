/**
 * Die Schallwelle des Alien: Ringe, die von seiner Hand über den Boden durchs ganze Haus laufen. Erst kommen drei kleine, die niemanden
 * finden, dann die eine große. Beide sind gleich schnell: So sieht jeder, gleich wo er steht, erst dreimal etwas Flaches unter seinen Füßen
 * durchlaufen und weiß dann, was kommt. Die große steht wie eine Wand im Raum. Von oben sind alle nur Kreise.
 *
 * Ein Zeichenaufruf, und nur, solange sie laufen. Wie weit sie sind, sagt der Kern (wellenweite), damit Bild und Regel nie auseinanderlaufen.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';

import type { Welle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../modelle/stil-haus';

export interface Wellenmodell { netz: Mesh; stelle(w: Welle | null, zeit: number): void; entsorgen(): void }

/** So viele kleine laufen voraus, gleichmäßig über den Anlauf verteilt. */
export const VORWELLEN = 3;
/** Wann Welle `nr` loslief: 0 bis 2 die kleinen, 3 die große. Zu jeder klopft die Hand einmal. */
export const wellenstart = (w: Welle, nr: number): number => w.seit - (HORCHEN.anlauf * (VORWELLEN - nr)) / VORWELLEN;
/** So hoch steht die Wand (Meter), und so breit ist der Streifen dahinter am Boden: bei der großen, und dieser Anteil davon bei den kleinen. */
const HOCH = 2.6, BREIT = 6, KLEIN = [0.22, 0.29, 0.36] as const;
const ECKEN = 144;

/** Je Welle und Ecke drei Punkte: hinten am Boden, vorn am Boden, vorn oben. `aLage`: x = Meter hinter der Front, y = Höhe 0 bis 1, z = welche Welle, w = Winkel; er läuft durch, damit der Kamm keine Naht hat. */
function form(): BufferGeometry {
  const ort: number[] = [], lage: number[] = [], index: number[] = [];
  for (let nr = 0; nr <= VORWELLEN; nr++) for (let i = 0; i <= ECKEN; i++) {
    const w = (i / ECKEN) * 2 * Math.PI, x = Math.cos(w), z = Math.sin(w), n = ort.length / 3;
    for (const [zurueck, hoch] of [[BREIT, 0], [0, 0], [0, 1]] as const) { ort.push(x, 0, z); lage.push(zurueck, hoch, nr, w); }
    if (i < ECKEN) index.push(n, n + 1, n + 3, n + 1, n + 4, n + 3, n + 1, n + 2, n + 4, n + 2, n + 5, n + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aLage', new Float32BufferAttribute(lage, 4));
  g.setIndex(index);
  return g;
}

export function baueWelle(): Wellenmodell {
  const geometrie = form(), weite = { value: new Float32Array(VORWELLEN + 1) }, uhr = { value: 0 };
  const stoff = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uWeite: weite, uZeit: uhr, uFarbe: { value: new Color(FARBE.senf) }, uRot: { value: new Color('#e2572f') }, uHell: { value: new Color(FARBE.creme) }, uTinte: { value: new Color(FARBE.tinte) } },
    vertexShader: /* glsl */ `
      attribute vec4 aLage; uniform float uWeite[${VORWELLEN + 1}]; varying vec4 vLage; varying float vWinkel;
      void main() {
        int nr = int(aLage.z + 0.5);
        float weit = nr == 0 ? uWeite[0] : nr == 1 ? uWeite[1] : nr == 2 ? uWeite[2] : uWeite[3], gross = nr == 0 ? ${KLEIN[0]} : nr == 1 ? ${KLEIN[1]} : nr == 2 ? ${KLEIN[2]} : 1.0;
        float r = max(0.0, weit - aLage.x * mix(gross, 1.0, 0.35));
        vWinkel = aLage.w;
        float hoch = aLage.y * ${HOCH.toFixed(1)} * gross;
        vLage = vec4((weit - r) / mix(gross, 1.0, 0.35), aLage.y, gross, weit);
        gl_Position = weit > 0.05 && weit < ${HORCHEN.weite.toFixed(1)} ? projectionMatrix * modelViewMatrix * vec4(position.x * r, 0.07 + hoch, position.z * r, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFarbe; uniform vec3 uRot; uniform vec3 uHell; uniform vec3 uTinte; uniform float uZeit; varying vec4 vLage; varying float vWinkel;
      void main() {
        // Drei Streifen, jeder schmaler und blasser als der davor: So sieht man, wohin sie läuft.
        float nr = floor(vLage.x / 1.9), im = fract(vLage.x / 1.9) * 1.9, breit = 1.15 - nr * 0.33, gross = step(0.5, vLage.z);
        float streif = step(im, breit) * (1.0 - nr * 0.3), rand = step(breit - 0.14, im) + step(im, 0.14);
        vec3 farbton = mix(uFarbe, uRot, gross), farbe = mix(farbton, uTinte, clamp(rand, 0.0, 1.0) * 0.85);
        float dicht = streif;
        if (vLage.y > 0.001) {
          // Der Kamm wogt und zittert: Das ist ein Beben und keine Glasscheibe. Unten satt, oben hell, zuoberst ein Strich aus Tinte.
          float kamm = 0.8 + 0.11 * sin(vWinkel * 37.0 + uZeit * 9.0) + 0.07 * sin(vWinkel * 83.0 - uZeit * 17.0), hoch = vLage.y / kamm;
          if (hoch > 1.0) discard;
          farbe = mix(farbton, uHell, hoch * hoch * 0.8);
          dicht = 0.8 * (1.0 - hoch) * (1.0 - hoch) + 0.3 * step(0.86, hoch) + 0.12;
          float strich = step(0.955, hoch); farbe = mix(farbe, uTinte, strich * 0.9); dicht = max(dicht, strich * 0.9);
        }
        // Am anderen Ende des Hauses ist sie nur noch gut halb so kräftig, die kleinen sind es von Anfang an.
        dicht *= mix(0.8, 0.95, gross) * (1.0 - 0.45 * min(1.0, vLage.w / ${HORCHEN.weite.toFixed(1)}));
        if (dicht < 0.01) discard;
        gl_FragColor = vec4(farbe, dicht);
        #include <colorspace_fragment>
      }`,
  });
  const netz = new Mesh(geometrie, stoff);
  netz.name = 'welle';
  netz.frustumCulled = false;
  netz.renderOrder = 5;
  netz.visible = false;
  return {
    netz,
    stelle(w, zeit) {
      for (let nr = 0; nr <= VORWELLEN; nr++) weite.value[nr] = w ? Math.max(0, zeit - wellenstart(w, nr)) * HORCHEN.tempo : 0;
      uhr.value = zeit % 1000;
      netz.visible = weite.value.some((r) => r > 0.05 && r < HORCHEN.weite);
      if (w) netz.position.set(w.x, 0, w.z);
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); },
  };
}

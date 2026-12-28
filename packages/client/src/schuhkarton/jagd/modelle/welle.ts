/**
 * Die Schallwelle des Alien: ein Ring, der von seiner Hand über den Boden durchs ganze Haus läuft. Wer am Boden steht, sieht sie als
 * niedrige Wand auf sich zukommen und weiß, wann er stillhalten muss; von oben ist sie ein Kreis. Ein Zeichenaufruf, und nur, solange
 * sie läuft. Wie weit sie ist, sagt der Kern (wellenweite), damit Bild und Regel nie auseinanderlaufen.
 */
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial } from 'three';

import { wellenweite } from '@brauweg/schuhkarton-kern/jagd/horchen';
import type { Welle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../modelle/stil-haus';

export interface Wellenmodell { netz: Mesh; stelle(w: Welle | null, zeit: number): void; entsorgen(): void }

/** So hoch steht die Wand (Meter), und so breit ist der Streifen dahinter am Boden. */
const HOCH = 1.7, BREIT = 5;
const ECKEN = 160;

/** Je Ecke drei Punkte: hinten am Boden, vorn am Boden, vorn oben. `aLage`: x = Meter hinter der Front, y = Höhe 0 bis 1. */
function form(): BufferGeometry {
  const ort: number[] = [], lage: number[] = [], index: number[] = [];
  for (let i = 0; i <= ECKEN; i++) {
    const w = (i / ECKEN) * 2 * Math.PI, x = Math.cos(w), z = Math.sin(w), n = i * 3;
    for (const [zurueck, hoch] of [[BREIT, 0], [0, 0], [0, 1]] as const) { ort.push(x, 0, z); lage.push(zurueck, hoch); }
    if (i < ECKEN) index.push(n, n + 1, n + 3, n + 1, n + 4, n + 3, n + 1, n + 2, n + 4, n + 2, n + 5, n + 4);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(ort, 3));
  g.setAttribute('aLage', new Float32BufferAttribute(lage, 2));
  g.setIndex(index);
  return g;
}

export function baueWelle(): Wellenmodell {
  const geometrie = form(), weite = { value: 0 }, deckung = { value: 0 };
  const stoff = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uWeite: weite, uDeckung: deckung, uFarbe: { value: new Color(FARBE.senf) }, uHell: { value: new Color(FARBE.creme) }, uTinte: { value: new Color(FARBE.tinte) } },
    vertexShader: /* glsl */ `
      attribute vec2 aLage; uniform float uWeite; varying vec2 vLage;
      void main() {
        float r = max(0.0, uWeite - aLage.x);
        vLage = vec2(uWeite - r, aLage.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * r, 0.07 + aLage.y * ${HOCH.toFixed(1)}, position.z * r, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDeckung; uniform vec3 uFarbe; uniform vec3 uHell; uniform vec3 uTinte; varying vec2 vLage;
      void main() {
        // Drei Streifen, jeder schmaler und blasser als der davor: So sieht man, wohin sie läuft.
        float nr = floor(vLage.x / 1.7), im = fract(vLage.x / 1.7) * 1.7, breit = 0.95 - nr * 0.27;
        float streif = step(im, breit) * (1.0 - nr * 0.3), rand = step(breit - 0.13, im) + step(im, 0.13);
        vec3 farbe = mix(uFarbe, uTinte, clamp(rand, 0.0, 1.0) * 0.85);
        float dicht = streif;
        if (vLage.y > 0.001) { farbe = mix(uFarbe, uHell, vLage.y); dicht = 0.75 * (1.0 - vLage.y) + 0.5 * step(0.86, vLage.y) * step(vLage.y, 0.95); }
        if (dicht * uDeckung < 0.01) discard;
        gl_FragColor = vec4(farbe, dicht * uDeckung);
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
      weite.value = w ? wellenweite(w, zeit) : 0;
      // Am anderen Ende des Hauses ist sie nur noch halb so kräftig.
      deckung.value = w ? 0.9 * (1 - 0.5 * Math.min(1, weite.value / HORCHEN.weite)) : 0;
      netz.visible = weite.value > 0.05 && weite.value < HORCHEN.weite;
      if (w) netz.position.set(w.x, 0, w.z);
    },
    entsorgen() { geometrie.dispose(); stoff.dispose(); },
  };
}

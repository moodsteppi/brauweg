/**
 * Die beiden Werkstoffe des Aliens: flache Zeichentrickfarbe und Umrisslinie.
 * Beide lesen dieselbe Geometrie (`netz.ts`).
 */
import {
  BackSide,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  MeshBasicMaterial,
  MeshToonMaterial,
  RedFormat,
} from 'three';

import { FARBE, farbe } from './farben';

export interface AlienUniformen {
  uStimmung: { value: Color };
  uEigenlicht: { value: number };
}

/** Deckkraft von Handschatten und Druckwelle (`zeichen.ts`). */
export interface ZeichenUniformen {
  uSchatten: { value: number };
  uWelle: { value: number };
}

/**
 * Zwei Farbstufen mit schmalem weichem Übergang. Eine harte Stufe flimmert an
 * der großen runden Stirn, wenn sich der Kopf langsam dreht.
 */
export function stufenVerlauf(): DataTexture {
  const n = 64;
  const daten = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    const t = Math.min(1, Math.max(0, (x - 0.5) / 0.07));
    daten[i] = Math.round(255 * (0.42 + 0.58 * t * t * (3 - 2 * t)));
  }
  const bild = new DataTexture(daten, n, 1, RedFormat);
  bild.magFilter = LinearFilter;
  bild.minFilter = LinearFilter;
  bild.needsUpdate = true;
  return bild;
}

export function baueFarbstoff(verlauf: DataTexture, uniformen: AlienUniformen): MeshToonMaterial {
  // Beidseitig: Schneidet die Nahebene den Arm an, sieht man innen seine Farbe und nicht die schwarze Umrisshülle.
  const m = new MeshToonMaterial({ vertexColors: true, gradientMap: verlauf, side: DoubleSide, shadowSide: BackSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformen);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLicht;\nvarying vec2 vLicht;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLicht = aLicht;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vLicht;\nuniform vec3 uStimmung;\nuniform float uEigenlicht;',
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uStimmung, vLicht.y);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLicht.x * uEigenlicht;',
      );
  };
  m.customProgramCacheKey = () => 'schuhkarton-alien-farbe';
  return m;
}

/**
 * Umrisslinie als leicht aufgeblasene Rückseite. Die Breite wächst mit dem
 * Abstand, damit die Linie von oben aus der Alien-Sicht genauso dünn bleibt
 * wie von unten aus der Menschensicht; nach oben und unten begrenzt, damit
 * sie weder verschwindet noch zum Balken wird.
 *
 * Mit `zeichen` malt derselbe Aufruf auch Handschatten und Druckwelle. Er läuft
 * dann als durchscheinender Werkstoff; die Linien selbst bleiben deckend.
 */
export function baueUmrissstoff(zeichen?: ZeichenUniformen): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: farbe(FARBE.tinte), side: BackSide, transparent: zeichen !== undefined });
  m.onBeforeCompile = (s) => {
    if (zeichen) {
      Object.assign(s.uniforms, zeichen);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute vec2 aZeichen;\nuniform float uSchatten;\nuniform float uWelle;\nvarying float vDeckung;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvDeckung = aZeichen.x < 0.5 ? 1.0 : aZeichen.y * (aZeichen.x < 1.5 ? uSchatten : uWelle);',
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vDeckung;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vDeckung;');
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aUmriss;')
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
        {
          float weite = -(modelViewMatrix * vec4(transformed, 1.0)).z;
          transformed += normalize(objectNormal) * aUmriss * clamp(weite * 0.0032, 0.02, 0.09);
        }`,
      );
  };
  m.customProgramCacheKey = () => (zeichen ? 'schuhkarton-alien-umriss-zeichen' : 'schuhkarton-alien-umriss');
  return m;
}

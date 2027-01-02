/** Flache Zeichentrickfarbe und dünne Umrisslinie. Beide lesen dieselbe Geometrie (netz.ts). */
import { BackSide, DataTexture, DoubleSide, LinearFilter, MeshBasicMaterial, MeshToonMaterial, RedFormat } from 'three';

import { farbton } from './netz';

/** Zwei Stufen mit schmalem weichem Übergang; eine harte Kante flimmert an runden Körpern in Bewegung. */
function stufenverlauf(): DataTexture {
  const n = 64, daten = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (i / (n - 1) - 0.5) / 0.07));
    daten[i] = Math.round(255 * (0.45 + 0.55 * t * t * (3 - 2 * t)));
  }
  const bild = new DataTexture(daten, n, 1, RedFormat);
  bild.magFilter = LinearFilter;
  bild.minFilter = LinearFilter;
  bild.needsUpdate = true;
  return bild;
}

export interface Werkstoffe {
  farbe: MeshToonMaterial;
  umriss: MeshBasicMaterial;
  /** Leuchten von 0 bis 1, für „unangreifbar“. */
  leuchte: (kraft: number) => void;
  /** Unter Strom, 0 bis 1: Sie leuchtet lila, und ihr Umriss wird zu lauter Stacheln. */
  strome: (kraft: number) => void;
  /** Dicker heller Umriss, der durch alles hindurch zu sehen ist: Diese Figur hätte das Alien gleich. */
  umrande: (an: boolean) => void;
  entsorgen: () => void;
}

export function baueWerkstoffe(): Werkstoffe {
  const verlauf = stufenverlauf();
  const farbe = new MeshToonMaterial({ vertexColors: true, gradientMap: verlauf, side: DoubleSide, shadowSide: BackSide });
  const umriss = new MeshBasicMaterial({ color: farbton('#2d2a32'), side: BackSide });
  // Aufgeblasene Rückseite. Die Breite wächst mit dem Abstand, damit die Linie von oben (Alien) so dünn
  // bleibt wie aus der Nähe; begrenzt, damit sie dünne Arme aus der Ferne nicht schwarz färbt.
  const uDick = { value: 1 }, uStrom = { value: 0 };
  umriss.onBeforeCompile = (s) => {
    s.uniforms.uDick = uDick;
    s.uniforms.uStrom = uStrom;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aUmriss;\nuniform float uDick;\nuniform float uStrom;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        {
          float hoehe = transformed.y;
          float weite = -(modelViewMatrix * vec4(transformed, 1.0)).z;
          transformed += normalize(objectNormal) * aUmriss * clamp(weite * 0.0024, 0.006, 0.024) * uDick;
          // Jede dritte Ecke ein Stachel, in jedem Augenblick ein anderer: So steht das Fell zu Berge, ohne dass ein Haar mehr gebaut wäre.
          if (uStrom > 0.0) { float w = fract(sin(dot(floor(position * 41.0), vec3(12.9898, 78.233, 37.719)) + floor(uStrom * 40.0)) * 43758.5453); transformed += normalize(objectNormal) * (0.012 + 0.075 * step(0.62, w) * w) * min(1.0, uStrom) * step(0.001, aUmriss); }
          // Unter den Sohlen läge die Linie im Boden und die Schuhe wären unten offen.
          transformed.y = max(transformed.y, min(hoehe, 0.004));
        }`);
  };
  umriss.customProgramCacheKey = () => 'schuhkarton-mensch-umriss';
  const lila = farbton('#d65cff');
  const tinte = farbton('#2d2a32'), hell = farbton('#fff3c4'), gold = farbton('#ffb700');
  let umrandet = false;
  // Aufhellen statt Verschwinden: So bleibt die Figur auch im Blinken zu erkennen.
  const leuchte = (kraft: number): void => {
    farbe.emissive.copy(hell).multiplyScalar(kraft * 0.2);
    umriss.color.copy(tinte).lerp(gold, umrandet ? 1 : kraft);
  };
  const umrande = (an: boolean): void => {
    umrandet = an;
    umriss.color.copy(an ? gold : tinte);
    umriss.depthTest = !an;
    uDick.value = an ? 3.4 : 1;
  };
  const strome = (kraft: number): void => {
    uStrom.value = kraft;
    farbe.emissive.copy(lila).multiplyScalar(kraft * 0.6);
    umriss.color.copy(umrandet ? gold : tinte).lerp(lila, kraft);
  };
  return { farbe, umriss, leuchte, strome, umrande, entsorgen() { farbe.dispose(); umriss.dispose(); verlauf.dispose(); } };
}

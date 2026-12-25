/**
 * Farbstoff für Marmeladenglas und Folie: klar in der Fläche, dunkel am Rand. Dazu der Stoff für alles Feste daran.
 */
import { DoubleSide, MeshBasicMaterial, MeshToonMaterial, type MeshDepthMaterial } from 'three';

import { gibStoffe, nimmStoffe } from '../../modelle/werkbank/stoff';

/** Derselbe Zeichentrickstrich wie am Alien, aber ein eigenes Stück: Die Szene hängt ihm das Licht des Raums an, und das soll dort bleiben. */
function ableiten(): MeshToonMaterial {
  const vorlage = nimmStoffe().farbe;
  const m = new MeshToonMaterial({ vertexColors: true, gradientMap: vorlage.gradientMap, side: vorlage.side, shadowSide: vorlage.shadowSide });
  m.onBeforeCompile = (s, r) => vorlage.onBeforeCompile(s, r);
  m.customProgramCacheKey = () => 'schuhkarton-glasrand';
  return m;
}

export interface Randstoff { farbe: MeshToonMaterial; schatten: MeshDepthMaterial }
let da: Randstoff | null = null;
let nutzer = 0;
export function nimmRandstoff(): Randstoff {
  if (nutzer++ === 0) da = { farbe: ableiten(), schatten: nimmStoffe().schatten };
  return da!;
}
export function gibRandstoff(): void {
  if (--nutzer > 0 || !da) return;
  da.farbe.dispose();
  da = null;
  // Zweimal genommen (Vorlage und Schatten), zweimal zurück.
  gibStoffe();
  gibStoffe();
}

/**
 * Glas ohne Spiegelung und ohne zweiten Bilddurchgang: Von vorn fast unsichtbar, zum Rand hin dichter, ganz außen
 * ein dunkler Strich. So bleibt die Figur dahinter klar, und der Umriss passt zu den übrigen. Aufgemalte
 * Glanzlichter haben im Merkmal `aLinie.y` einen Wert und bleiben deckend.
 */
export function baueGlasstoff(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLinie;\nvarying float vGlanz;\nvarying vec3 vRichtung;\nvarying vec3 vSchau;')
      // MeshBasicMaterial kennt ohne Umgebungsbild keine Normalen; hier werden sie samt Knochen selbst gerechnet.
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 richtung = normal;
        #ifdef USE_SKINNING
          richtung = mat3(bindMatrixInverse) * mat3(skinWeight.x * getBoneMatrix(skinIndex.x) + skinWeight.y * getBoneMatrix(skinIndex.y)) * mat3(bindMatrix) * normal;
        #endif
        vRichtung = normalMatrix * richtung;
        vSchau = -mvPosition.xyz;
        vGlanz = aLinie.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlanz;\nvarying vec3 vRichtung;\nvarying vec3 vSchau;')
      .replace('#include <opaque_fragment>', `
        float flach = 1.0 - abs(dot(normalize(vRichtung), normalize(vSchau)));
        float rand = smoothstep(0.72, 0.9, flach);
        diffuseColor.a = vGlanz > 0.0 ? vGlanz : 0.07 + 0.2 * flach * flach + 0.6 * rand;
        if (vGlanz <= 0.0) outgoingLight = mix(outgoingLight, vec3(0.1, 0.16, 0.2), rand * 0.85);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'schuhkarton-glas';
  return m;
}

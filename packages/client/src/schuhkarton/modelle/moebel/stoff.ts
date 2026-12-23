/**
 * Der eine Werkstoff aller Möbel: flache Zeichentrickfarbe, Umrisslinie und
 * Eigenlicht (Lampenschirm, Bildschirm) in einem Durchgang. Alle Möbel aller
 * Arten benutzen dasselbe Exemplar; freigegeben wird es mit dem letzten Möbel.
 */
import { BackSide, DataTexture, DoubleSide, LinearFilter, MeshDepthMaterial, MeshToonMaterial, RedFormat } from 'three';

export interface Stoffe {
  farbe: MeshToonMaterial;
  /** Für die Schattenkarte: ohne die Hülle der Umrisslinie, die sonst eigene Schattenstreifen wirft. */
  schatten: MeshDepthMaterial;
}

/** Zwei Farbstufen mit schmalem weichem Übergang — wie beim Alien, damit beides aus einer Hand wirkt. */
function stufenVerlauf(): DataTexture {
  const n = 64, daten = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (i / (n - 1) - 0.5) / 0.07));
    daten[i] = Math.round(255 * (0.42 + 0.58 * t * t * (3 - 2 * t)));
  }
  const bild = new DataTexture(daten, n, 1, RedFormat);
  bild.magFilter = bild.minFilter = LinearFilter;
  bild.needsUpdate = true;
  return bild;
}

function baue(): Stoffe {
  // Beidseitig, damit ein von der Nahebene angeschnittenes Möbel innen seine Farbe zeigt. Die Umrisshülle liegt mit
  // gewendeten Flächen in derselben Geometrie und bleibt einseitig, sonst verdeckte sie das ganze Möbel.
  const f = new MeshToonMaterial({ vertexColors: true, gradientMap: stufenVerlauf(), side: DoubleSide, shadowSide: BackSide });
  f.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLinie;\nvarying vec2 vLinie;')
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vLinie = aLinie;
        if (aLinie.x > 0.0) {
          // Die Breite wächst mit dem Abstand: gleich dünn von oben wie von nahem, aber nie ein Balken.
          float weite = -(modelViewMatrix * vec4(transformed, 1.0)).z;
          transformed += normalize(objectNormal) * aLinie.x * clamp(weite * 0.0019, 0.006, 0.032);
        }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLinie;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vLinie.x > 0.0 && !gl_FrontFacing) discard;')
      .replace('#include <opaque_fragment>', `outgoingLight = vLinie.x > 0.0 ? diffuseColor.rgb * 0.8 : outgoingLight + diffuseColor.rgb * vLinie.y;
        #include <opaque_fragment>`);
  };
  f.customProgramCacheKey = () => 'schuhkarton-moebel';
  const d = new MeshDepthMaterial();
  d.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aLinie;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (aLinie.x > 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
  };
  d.customProgramCacheKey = () => 'schuhkarton-moebel-schatten';
  return { farbe: f, schatten: d };
}

let da: Stoffe | null = null;
let nutzer = 0;
export function nimmStoffe(): Stoffe {
  nutzer++;
  return (da ??= baue());
}
export function gibStoffe(): void {
  if (--nutzer > 0 || !da) return;
  da.farbe.gradientMap?.dispose();
  da.farbe.dispose();
  da.schatten.dispose();
  da = null;
}

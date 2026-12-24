/**
 * Farbstoffe für alles, was gebastelt wird: Teile, Bauwerke, Gläser. Der Zeichentrickstrich kommt vom
 * Werkbankstoff, damit beides wie aus einer Hand aussieht. Dazu kommen hier nur drei Dinge, die er nicht kann:
 *
 *   bastelstoff   viele gleiche Stücke in einem Aufruf (InstancedMesh), mit richtig dicker Umrisslinie
 *   geist         durchscheinende Fassung für Geistbild und fehlende Teile
 *   glas          Marmeladenglas und Folie: klar in der Fläche, dunkel am Rand
 */
import { Color, DoubleSide, MeshBasicMaterial, MeshToonMaterial, type MeshDepthMaterial } from 'three';

import { FARBE } from '../../../modelle/werkbank/farben';
import { gibStoffe, nimmStoffe } from '../../../modelle/werkbank/stoff';

/** Der Werkbankstoff misst die Strichdicke am Abstand der Ecke. In einem InstancedMesh ist das ohne die Lage des Stücks der Abstand zum Arenarand. */
const ABSTAND = 'float weite = -(modelViewMatrix * vec4(transformed, 1.0)).z;';
const ABSTAND_JE_STUECK = `vec4 platz = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            platz = instanceMatrix * platz;
          #endif
          float weite = -(modelViewMatrix * platz).z;`;

function ableiten(): MeshToonMaterial {
  const vorlage = nimmStoffe().farbe;
  const m = new MeshToonMaterial({ vertexColors: true, gradientMap: vorlage.gradientMap, side: vorlage.side, shadowSide: vorlage.shadowSide });
  m.onBeforeCompile = (s, r) => {
    vorlage.onBeforeCompile(s, r);
    s.vertexShader = s.vertexShader.replace(ABSTAND, ABSTAND_JE_STUECK);
  };
  m.customProgramCacheKey = () => 'schuhkarton-bastel';
  return m;
}

export interface Bastelstoff { farbe: MeshToonMaterial; schatten: MeshDepthMaterial }
let da: Bastelstoff | null = null;
let nutzer = 0;
export function nimmBastelstoff(): Bastelstoff {
  if (nutzer++ === 0) da = { farbe: ableiten(), schatten: nimmStoffe().schatten };
  return da!;
}
export function gibBastelstoff(): void {
  if (--nutzer > 0 || !da) return;
  da.farbe.dispose();
  da = null;
  // Zweimal genommen (Vorlage und Schatten), zweimal zurück.
  gibStoffe();
  gibStoffe();
}

export type Geistart = 'passt' | 'passt_nicht' | 'fehlt';
/**
 * „Passt nicht“ trägt zusätzlich Schrägstreifen: Rot gegen Grün allein sehen acht von hundert Männern nicht.
 * „Fehlt“ behält die Farbe des Teils, damit man erkennt, WAS noch fehlt.
 */
const GEISTER: Record<Geistart, { ton: string; strich: string; faerbung: number; deckung: number; streifen: number }> = {
  passt: { ton: '#8fe08a', strich: '#1f5a2a', faerbung: 0.78, deckung: 0.6, streifen: 0 },
  passt_nicht: { ton: '#f0705c', strich: '#6f150f', faerbung: 0.86, deckung: 0.66, streifen: 1 },
  fehlt: { ton: FARBE.creme, strich: '#6d6470', faerbung: 0.3, deckung: 0.4, streifen: 0 },
};

export interface Geist {
  stoff: MeshToonMaterial;
  art: (name: Geistart) => void;
  /** 0 bis 1: wie stark er gerade aufleuchtet. */
  puls: (anteil: number) => void;
  entsorgen: () => void;
}

/**
 * Ein eigenes Exemplar je Bauwerk, denn jedes pulst für sich. Das Programm auf der Grafikkarte teilen sich alle.
 *
 * `forceSinglePass`: Durchsichtiges mit zwei Seiten zeichnet three sonst doppelt, erst hinten, dann vorn. Das kostet
 * einen Aufruf und löscht die Umrisslinie, weil sie an der Vorderseite hängt.
 */
export function baueGeist(): Geist {
  const grund = nimmBastelstoff().farbe;
  const u = { uTon: { value: new Color() }, uStrich: { value: new Color() }, uGeist: { value: [0, 0, 0, 0] } };
  const m = new MeshToonMaterial({ vertexColors: true, gradientMap: grund.gradientMap, side: DoubleSide, transparent: true, forceSinglePass: true });
  m.onBeforeCompile = (s, r) => {
    grund.onBeforeCompile(s, r);
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTon;\nuniform vec3 uStrich;\nuniform vec4 uGeist;')
      .replace('#include <opaque_fragment>', `
        // x Färbung, y Deckung, z Streifen, w Puls
        float hell = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
        outgoingLight = mix(outgoingLight, uTon * (0.8 + 0.8 * hell), uGeist.x);
        float quer = step(0.5, fract((gl_FragCoord.x + gl_FragCoord.y) / 16.0));
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.93, 0.86), uGeist.z * quer * 0.8);
        outgoingLight += uGeist.w * 0.22;
        diffuseColor.a = uGeist.y + uGeist.w * 0.16;
        if (vLinie.x > 0.0) { outgoingLight = uStrich; diffuseColor.a = min(1.0, uGeist.y + 0.3); }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'schuhkarton-geist';
  let jetzt: Geistart | null = null;
  const art = (name: Geistart): void => {
    if (name === jetzt) return;
    jetzt = name;
    const g = GEISTER[name];
    u.uTon.value.set(g.ton);
    u.uStrich.value.set(g.strich);
    u.uGeist.value = [g.faerbung, g.deckung, g.streifen, u.uGeist.value[3]!];
  };
  art('fehlt');
  return {
    stoff: m,
    art,
    puls: (anteil) => { u.uGeist.value[3] = anteil; },
    entsorgen: () => { m.dispose(); gibBastelstoff(); },
  };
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

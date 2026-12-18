/**
 * BroLegends, Bühne: Himmel, Dunst und Licht (Tom, 18.12.2026: „die Map muss noch viel besser werden").
 *
 * - **Panorama:** Eisberge unter dem Polarlicht (`bilder/karte/panorama.webp`), rund um die Kamera gelegt. Das
 *   Bild deckt 180° — gespiegelt wiederholt schließt es rundum an sich selbst an, die beiden Spiegelachsen liegen
 *   seitlich (±x), wohin keine Kamera schaut. Nach oben läuft es in eine Himmelsfarbe aus, nach unten in den Dunst.
 * - **Dunst:** Nebel und Hintergrund haben die Farbe des Dunstbands unten im Panorama. Alles Ferne — Meer,
 *   Eisberge, Gebirge — versinkt darin, statt wie früher in hellem Meerblau.
 * - **Licht:** kühles Himmelslicht von oben, noch kühler von unten (das macht die Schatten blau), dazu ein warmes
 *   Hauptlicht von der Seite. Von der Seite, nicht von vorn: Beide Teams schauen aus entgegengesetzter Richtung
 *   auf die Karte und sollen dieselbe Zeichnung an Felsen und Figuren sehen. Die gemalten Schlagschatten im
 *   Kartenbild fallen dazu passend nach −x (`kern/kartenbild.ts`, `SCHATTEN_X`).
 *
 * Die Spielkamera schaut steil nach unten (ihr oberer Bildrand liegt rund 26° unter dem Horizont): Im Spiel sieht
 * man vom Panorama selbst nichts, nur seine Farben. Zu sehen ist es aus flachen Kameras, etwa im Schaukasten
 * (`fall=turm`). Darum ist die Kugel unten offen — im Spiel kostet sie keine Bildpunkte.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, type Mesh, MeshBasicMaterial } from 'three';

import { useKartenbild } from './kartenbilder';

/** Die Farbe des Dunstbands unten im Panorama (`werkzeug/brolegends-kartenbilder.py` druckt sie). */
export const DUNST = '#13274a';
/** Das Meer bei Nacht: etwas heller und blauer als der Dunst, damit die Scholle nicht im Nichts schwimmt. */
export const MEER = '#1a4478';

/** Ab hier beginnt der Dunst, hier ist er dicht (m von der Kamera). Die Spielkamera sieht bis etwa 70 m. */
const DUNST_NAH = 62;
const DUNST_FERN = 210;

/** Das Panorama reicht von so weit unter dem Horizont bis so weit darüber (Bogenmaß); der Horizont liegt im Dunst. */
const UNTEN = -0.38;
const OBEN = 0.96;

/**
 * Wo im Panorama eine Blickrichtung liegt, als GLSL: rundum der Winkel (das Bild spiegelt sich bei ±x), nach oben
 * die Höhe über dem Horizont. Der Himmel benutzt es und das Meer für sein Spiegelbild (`Kulisse.tsx`).
 */
export const PANORAMA_GLSL = /* glsl */ `
vec2 imPanorama( float rundum, float hoehe ) {
  return vec2( rundum / PI + 0.5, clamp( ( hoehe - ( ${UNTEN.toFixed(3)} ) ) / ${(OBEN - UNTEN).toFixed(3)}, 0.0, 1.0 ) );
}
`;

export function Himmel({ nebel = true }: { nebel?: boolean }): React.JSX.Element {
  const bild = useKartenbild('panorama', 'rundblick');
  const kugel = useRef<Mesh>(null);
  const material = useMemo(() => {
    const m = new MeshBasicMaterial({ color: bild ? '#ffffff' : DUNST, map: bild ?? null, side: BackSide, depthTest: false, depthWrite: false, fog: false });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRichtung;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRichtung = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRichtung;\n${PANORAMA_GLSL}`).replace(
        '#include <map_fragment>',
        /* glsl */ `
        #ifdef USE_MAP
          // Richtung statt Netzkoordinate: Die Kugel ist nur die Leinwand, das Bild hängt an der Blickrichtung.
          vec3 richtung = normalize( vRichtung );
          diffuseColor *= texture2D( map, imPanorama( atan( richtung.x, richtung.z ), asin( clamp( richtung.y, -1.0, 1.0 ) ) ) );
        #endif
        `,
      );
    };
    return m;
  }, [bild]);
  useEffect(() => () => material.dispose(), [material]);
  // Die Kugel wandert mit der Kamera: Der Himmel ist unendlich weit weg.
  useFrame(({ camera }) => kugel.current?.position.copy(camera.position));
  return (
    <>
      <color attach="background" args={[DUNST]} />
      {nebel ? <fog attach="fog" args={[DUNST, DUNST_NAH, DUNST_FERN]} /> : null}
      <mesh ref={kugel} material={material} renderOrder={-1000} frustumCulled={false}>
        {/* Nur der Teil über −30°: Tiefer schaut die Spielkamera, dort verdecken Boden und Meer ohnehin alles. */}
        <sphereGeometry args={[200, 48, 20, 0, Math.PI * 2, 0, (Math.PI * 2) / 3]} />
      </mesh>
    </>
  );
}

export function Licht(): React.JSX.Element {
  return (
    <>
      <hemisphereLight args={['#dce9ff', '#6c8ec4', 1.6]} />
      <directionalLight position={[30, 32, -6]} intensity={1.9} color="#ffe9c9" />
    </>
  );
}

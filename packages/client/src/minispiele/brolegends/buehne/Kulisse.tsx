/**
 * BroLegends, Bühne: die Kulisse (Tom, 08.12.2026: „die Map muss cool aussehen — Animationen, Hintergrund, mehr
 * Details"). Nichts hier rechnet mit: Es ist Schmuck um das Spiel herum.
 *
 * - **Meer** mit wandernden Schaumkronen, treibenden Eisschollen und Eisbergen rund um die Arena.
 * - **Felsen und das Gebirge** ringsum kommen aus dem Fels-Bausatz des Kartrennens (Bergwerk,
 *   `/kart/berg/modelle/`, die leichten `_fern`-Fassungen) — Tom, 08.12.2026: „das bitte mit etablieren".
 * - **Tannen** wiegen sich, **Eiskristalle** im Dschungel pulsieren.
 * - **Laternen** säumen die Lanes und flackern, **Wimpel** und **Brunnen** stehen an den Stützpunkten.
 *   Seit der neuen Karte (14.12.2026) folgt alles, was an den Lanes steht, ihrem Schwung (`kern/karte.ts`).
 * - **Schnee** fällt um die Kamera herum.
 *
 * Eine Winterwelt (Tom, 18.12.2026: „die Map muss noch viel besser werden"): Die Felsen tragen statt ihres
 * moosigen Sandsteins den Eisfels aus `bilder/karte/eisfels.webp` (im Raum aufgelegt, mit Schnee auf allem, was
 * nach oben zeigt), die Tannen Schnee auf den Zweigen, das hohe Gras Reif. Fässer und Kisten — Dorf, nicht
 * Gletscher — sind Eiskristallen gewichen, die roten Banner des Kartrennens eigenen Wimpeln in Teamfarbe. Das
 * Meer ist das der Polarnacht (`Himmel.tsx`).
 *
 * Alles in Instanznetzen: Die ganze Kulisse kostet rund dreißig Zeichenaufrufe, egal wie viel herumsteht.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, Box3, BufferAttribute, CanvasTexture, Color, ConeGeometry, DataTexture, DoubleSide, type Group, type InstancedMesh, type Material, type Mesh, type MeshBasicMaterial, MeshLambertMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, type Texture, Vector3 } from 'three';

import { BRUNNEN, BUESCHE, HALB_X, HALB_Z, HINDERNISSE, LAGER, LANE_X, NEXUS, TUERME, biege, laneX } from '../kern/karte';
import { TEAMFARBE } from '../zielhilfe';
import { useGlb } from './Einheiten';
import { MEER, PANORAMA_GLSL } from './Himmel';
import { useKartenbild } from './kartenbilder';

const stelle = new Object3D();
const mass = new Vector3();

/** Fester „Zufall“ — die Kulisse steht bei jedem Start gleich. */
function rausch(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------------------
// Meer, Schollen, Eisberge
// ---------------------------------------------------------------------------

function schaumBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.lineCap = 'round';
  for (let i = 0; i < 46; i += 1) {
    const x = rausch(i, 1) * 256;
    const y = rausch(i, 2) * 256;
    const l = 14 + rausch(i, 3) * 36;
    g.strokeStyle = `rgba(255,255,255,${0.18 + rausch(i, 4) * 0.4})`;
    g.lineWidth = 1.5 + rausch(i, 5) * 2.5;
    // Jede Krone dreimal, um die Kanten versetzt: So schließt das Bild nahtlos an sich selbst an.
    for (const dx of [-256, 0, 256]) {
      g.beginPath();
      g.moveTo(x + dx - l / 2, y);
      g.quadraticCurveTo(x + dx, y - 5 - rausch(i, 6) * 6, x + dx + l / 2, y);
      g.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(14, 18);
  return t;
}

const SCHOLLEN = 26;
const BERGE = 16;

/**
 * Das Wasser spiegelt das Polarlicht. Die Spielkamera schaut so steil nach unten, dass sie den Himmel nie sieht —
 * im Meer taucht sein Leuchten trotzdem auf: Je Bildpunkt wird der Blick an der Wasserfläche nach oben geklappt
 * und im Panorama nachgeschlagen (ein Texturzugriff). Nicht streng nach der Optik: Die Höhe ist gestaucht und
 * angehoben, damit jeder Blick der Spielkamera (26° bis 86° nach unten) ins Lichtband trifft und nicht in die
 * Berge darunter, und nur was heller ist als der Nachthimmel, kommt dazu. Kleine Wellen verbiegen das Bild.
 */
function meerMaterial(himmel: Texture | null, zeit: { value: number }): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: MEER });
  if (!himmel) return m;
  m.onBeforeCompile = (s) => {
    s.uniforms.uHimmel = { value: himmel };
    s.uniforms.uZeit = zeit;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMeerOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMeerOrt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uHimmel;\nuniform float uZeit;\nvarying vec3 vMeerOrt;\n${PANORAMA_GLSL}`).replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      #include <emissivemap_fragment>
      vec3 blick = normalize( vMeerOrt - cameraPosition );
      vec2 welle = vec2( sin( vMeerOrt.x * 0.31 + vMeerOrt.z * 0.17 + uZeit * 0.7 ), sin( vMeerOrt.z * 0.43 - vMeerOrt.x * 0.13 + uZeit * 0.9 ) );
      vec3 spiegel = texture2D( uHimmel, imPanorama( atan( blick.x, blick.z ) + welle.x * 0.035, 0.107 + asin( clamp( -blick.y, 0.0, 1.0 ) ) * 0.43 + welle.y * 0.03 ) ).rgb;
      totalEmissiveRadiance += max( spiegel - vec3( 0.03, 0.07, 0.16 ), 0.0 ) * 0.6;
      `,
    );
  };
  return m;
}

function Meer(): React.JSX.Element {
  const himmel = useKartenbild('panorama', 'rundblick');
  const zeit = useRef({ value: 0 });
  const wasser = useMemo(() => meerMaterial(himmel ?? null, zeit.current), [himmel]);
  useEffect(() => () => wasser.dispose(), [wasser]);
  const schaum = useMemo(schaumBild, []);
  const schaum2 = useMemo(() => {
    const t = schaum.clone();
    t.repeat.set(9, 12);
    return t;
  }, [schaum]);
  useEffect(
    () => () => {
      schaum.dispose();
      schaum2.dispose();
    },
    [schaum, schaum2],
  );
  const schollen = useRef<InstancedMesh>(null);
  const berge = useRef<InstancedMesh>(null);
  const kappen = useRef<InstancedMesh>(null);
  const daten = useMemo(
    () =>
      Array.from({ length: SCHOLLEN }, (_, i) => {
        // Rund um die Arena verteilt, nie darauf.
        const w = (i / SCHOLLEN) * Math.PI * 2 + rausch(i, 7) * 0.2;
        const weit = 1.12 + rausch(i, 8) * 0.5;
        return { x: Math.cos(w) * (HALB_X + 9) * weit, z: Math.sin(w) * (HALB_Z + 9) * weit, r: 1.6 + rausch(i, 9) * 3.2, dreh: rausch(i, 10) * 6, takt: 0.4 + rausch(i, 11) * 0.5 };
      }),
    [],
  );
  useEffect(() => {
    const b = berge.current;
    const k = kappen.current;
    if (!b || !k) return;
    for (let i = 0; i < BERGE; i += 1) {
      const w = (i / BERGE) * Math.PI * 2 + rausch(i, 12) * 0.25;
      const x = Math.cos(w) * (HALB_X + 26 + rausch(i, 13) * 22);
      const z = Math.sin(w) * (HALB_Z + 22 + rausch(i, 14) * 20);
      const hoch = 7 + rausch(i, 15) * 13;
      const breit = 5 + rausch(i, 16) * 7;
      stelle.position.set(x, hoch * 0.42, z);
      stelle.rotation.set(0, rausch(i, 17) * 6, (rausch(i, 18) - 0.5) * 0.25);
      stelle.scale.set(breit, hoch, breit * (0.7 + rausch(i, 19) * 0.5));
      stelle.updateMatrix();
      b.setMatrixAt(i, stelle.matrix);
      stelle.position.y = hoch * 0.78;
      stelle.scale.multiplyScalar(0.5);
      stelle.updateMatrix();
      k.setMatrixAt(i, stelle.matrix);
    }
    b.instanceMatrix.needsUpdate = true;
    k.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    zeit.current.value = t;
    schaum.offset.set(t * 0.012, t * 0.02);
    schaum2.offset.set(-t * 0.009, t * 0.013);
    const m = schollen.current;
    if (!m) return;
    daten.forEach((d, i) => {
      // Schollen treiben langsam im Kreis und schaukeln.
      stelle.position.set(d.x + Math.sin(t * 0.1 * d.takt + i) * 2.5, -0.02 + Math.sin(t * d.takt + i * 2) * 0.07, d.z + Math.cos(t * 0.08 * d.takt + i) * 2.5);
      stelle.rotation.set(Math.sin(t * d.takt + i) * 0.03, d.dreh + t * 0.03 * d.takt, Math.cos(t * d.takt * 0.8 + i) * 0.03);
      stelle.scale.set(d.r, 0.35, d.r * 0.8);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.3} material={wasser}>
        <planeGeometry args={[520, 620]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.24}>
        <planeGeometry args={[520, 620]} />
        <meshBasicMaterial map={schaum} color="#bfe4ff" transparent opacity={0.42} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.2}>
        <planeGeometry args={[520, 620]} />
        <meshBasicMaterial map={schaum2} color="#bfe4ff" transparent opacity={0.26} depthWrite={false} />
      </mesh>
      <instancedMesh ref={schollen} args={[undefined, undefined, SCHOLLEN]} frustumCulled={false}>
        <cylinderGeometry args={[1, 0.86, 1, 7]} />
        <meshStandardMaterial color="#eef8ff" flatShading roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={berge} args={[undefined, undefined, BERGE]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#a8d8ee" flatShading roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={kappen} args={[undefined, undefined, BERGE]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#ffffff" flatShading roughness={0.7} />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------------------
// Wald: Tannen, Felsen mit Schneehaube, Schneewehen, Kristalle
// ---------------------------------------------------------------------------

/** Tannen stehen auf den Hindernissen und als Saum am Rand der Scholle. */
const BAEUME = [
  // Auf jedem dritten Felsen eine Tanne: Der Dschungel soll Wald sein, aber die Felswände sollen zu sehen bleiben.
  ...HINDERNISSE.flatMap((h, i) => (i % 3 === 0 ? [{ x: h.x + Math.cos(i * 1.7) * h.r * 0.3, z: h.z + Math.sin(i * 1.7) * h.r * 0.3, gross: 3.4 + ((i * 7) % 5) * 0.4, dreh: i * 1.7 }] : [])),
  ...Array.from({ length: 44 }, (_, i) => {
    const seite = i % 2 === 0 ? -1 : 1;
    return { x: seite * (HALB_X + 1.4 + rausch(i, 21) * 1.6), z: -HALB_Z + (i / 44) * HALB_Z * 2 + rausch(i, 22) * 2, gross: 2.6 + rausch(i, 23) * 2.2, dreh: rausch(i, 24) * 6 };
  }),
];

const WEHEN = 60;
const KRISTALLE = [
  ...LAGER.flatMap((l, i) =>
    Array.from({ length: l.typ === 'drache' ? 7 : 3 }, (_, j) => {
      const w = (j / (l.typ === 'drache' ? 7 : 3)) * Math.PI * 2 + i;
      const d = l.typ === 'drache' ? 6.6 : 4.2;
      return { x: l.x + Math.cos(w) * d, z: l.z + Math.sin(w) * d, gross: (l.typ === 'drache' ? 1.5 : 0.9) + rausch(i * 9 + j, 25) * 0.6, lila: l.typ === 'drache' };
    }),
  ),
  ...Array.from({ length: 14 }, (_, i) => ({ ...biege((rausch(i, 26) - 0.5) * 20, (rausch(i, 27) - 0.5) * 70), gross: 0.5 + rausch(i, 28) * 0.5, lila: false })),
  // Neben jedem Turm, außen an der Lane, wächst ein kleines Kristallnest — dort standen früher Fässer und Kisten
  // aus dem Dorf des Kartrennens. Wo die Lane bis ans Ufer schwingt, bleibt es auf der Scholle.
  ...TUERME.flatMap((t, i) => {
    const aussen = t.lane === 0 ? -1 : 1;
    const x = Math.max(-HALB_X - 1.6, Math.min(HALB_X + 1.6, t.x + aussen * 4.5));
    const z = t.z + (t.team === 0 ? -1 : 1) * 2.4;
    return [0, 1, 2].map((j) => ({ x: x + Math.cos(i + j * 2.1) * 0.55, z: z + Math.sin(i + j * 2.1) * 0.55, gross: 0.45 + rausch(i * 3 + j, 29) * 0.45, lila: false }));
  }),
];

/**
 * Eine Tanne im Winter: das Grün kühler, und auf allem, was nach oben zeigt, liegt Schnee. Die Schneegrenze folgt
 * der Helligkeit der Nadeln, damit sie ausfranst statt wie ein Farbband um den Baum zu laufen.
 */
function mitSchnee(vorlage: Material): Material {
  const m = vorlage.clone();
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vOben;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvOben = objectNormal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vOben;').replace(
      '#include <map_fragment>',
      /* glsl */ `
      #include <map_fragment>
      float nadeln = dot( diffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
      float schneeAuf = smoothstep( 0.2, 0.62, vOben + ( nadeln - 0.16 ) * 0.9 );
      diffuseColor.rgb = mix( diffuseColor.rgb * vec3( 0.62, 0.86, 0.92 ), vec3( 0.88, 0.93, 1.0 ), schneeAuf * 0.9 );
      `,
    );
  };
  return m;
}

function Wald(): React.JSX.Element {
  const tanne = useGlb('/kart/modelle/tanne.glb');
  const netze = useMemo(() => {
    const r: { geometrie: Mesh['geometry']; material: Material }[] = [];
    tanne?.traverse((o) => {
      const netz = o as Mesh;
      if (netz.isMesh) r.push({ geometrie: netz.geometry, material: mitSchnee(netz.material as Material) });
    });
    return r;
  }, [tanne]);
  useEffect(
    () => () => {
      for (const n of netze) n.material.dispose();
    },
    [netze],
  );
  const baumNetze = useRef<(InstancedMesh | null)[]>([]);
  const wehen = useRef<InstancedMesh>(null);
  const kristalle = useRef<InstancedMesh>(null);
  const kristalleLila = useRef<InstancedMesh>(null);
  useEffect(() => {
    const w = wehen.current;
    if (w) {
      for (let i = 0; i < WEHEN; i += 1) {
        // Wehen liegen am Rand und zwischen Lane und Dschungel — nie auf dem Pflaster. Wo die Lane bis an den Rand
        // schwingt, rückt die Wehe hinter das Ufer.
        const amRand = i % 3 !== 0;
        const seite = i % 2 === 0 ? -1 : 1;
        const z = (rausch(i, 32) - 0.5) * 2 * (HALB_Z - 8);
        const r = 0.9 + rausch(i, 33) * 1.4;
        let x = amRand ? seite * (HALB_X - 1.5 - rausch(i, 31) * 2.2) : biege(seite * (LANE_X - 5.2 - rausch(i, 31) * 1.2), z).x;
        const lane = laneX(seite === -1 ? 0 : 1, z);
        if (amRand && Math.abs(x - lane) < 5 + r) x = lane + seite * (5 + r * 1.5);
        stelle.position.set(x, 0, z);
        stelle.rotation.set(0, rausch(i, 34) * 6, 0);
        stelle.scale.set(r * 1.5, r * 0.32, r);
        stelle.updateMatrix();
        w.setMatrixAt(i, stelle.matrix);
      }
      w.instanceMatrix.needsUpdate = true;
    }
  }, []);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    // Tannen wiegen sich im Wind: eine Welle, die über die Karte läuft.
    for (const m of baumNetze.current) {
      if (!m) continue;
      BAEUME.forEach((b, i) => {
        const wind = Math.sin(t * 1.3 + b.x * 0.25 + b.z * 0.12);
        stelle.position.set(b.x, 0, b.z);
        stelle.rotation.set(wind * 0.035, b.dreh, Math.cos(t * 1.1 + b.z * 0.2) * 0.03);
        stelle.scale.setScalar(b.gross);
        stelle.updateMatrix();
        m.setMatrixAt(i, stelle.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    for (const [netz, lila] of [
      [kristalle.current, false],
      [kristalleLila.current, true],
    ] as const) {
      if (!netz) continue;
      let n = 0;
      KRISTALLE.forEach((k, i) => {
        if (k.lila !== lila) return;
        // Kristalle schweben nicht, sie stecken im Boden — sie atmen nur und drehen sich kaum merklich.
        stelle.position.set(k.x, k.gross * 0.8, k.z);
        stelle.rotation.set(0.25 * Math.sin(i), i + t * 0.15, 0.2 * Math.cos(i * 2));
        stelle.scale.set(k.gross * 0.42, k.gross * (1.15 + Math.sin(t * 1.6 + i) * 0.08), k.gross * 0.42);
        stelle.updateMatrix();
        netz.setMatrixAt(n, stelle.matrix);
        n += 1;
      });
      netz.count = n;
      netz.instanceMatrix.needsUpdate = true;
      (netz.material as MeshBasicMaterial).opacity = 0.78 + Math.sin(t * 1.6) * 0.14;
    }
  });
  return (
    <>
      <instancedMesh ref={wehen} args={[undefined, undefined, WEHEN]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={kristalle} args={[undefined, undefined, KRISTALLE.length]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#8fe6ff" transparent opacity={0.85} />
      </instancedMesh>
      <instancedMesh ref={kristalleLila} args={[undefined, undefined, KRISTALLE.length]} frustumCulled={false}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#b58cff" transparent opacity={0.85} />
      </instancedMesh>
      {netze.map((n, i) => (
        <instancedMesh
          key={i}
          ref={(m) => {
            baumNetze.current[i] = m;
          }}
          args={[n.geometrie, n.material, BAEUME.length]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Fels-Bausatz des Kartrennens: Felsen im Dschungel, Büsche, Gebirge
// ---------------------------------------------------------------------------

interface Stueck {
  x: number;
  z: number;
  /** Größe je Achse; die Modelle des Bausatzes sind 1 hoch und stehen auf dem Boden. */
  sx: number;
  sy: number;
  sz: number;
  dreh: number;
}

/**
 * Eisfels: Die Modelle des Bausatzes tragen moosigen Sandstein — hier bekommen sie stattdessen das Bild
 * `eisfels.webp`, im Raum aufgelegt (von drei Seiten, nach der Richtung der Fläche gemischt). So braucht es keine
 * eigene Abwicklung je Modell, und die Maserung läuft über Nachbarfelsen hinweg weiter. Was nach oben zeigt, trägt
 * Schnee; die Schneegrenze folgt der Helligkeit des Steins. `kachel` ist die Kantenlänge des Bilds in Metern.
 */
function eisfels(bild: Texture, kachel: number, ton: string): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color: ton });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFels = { value: bild };
    s.uniforms.uMass = { value: 1 / kachel };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFelsOrt;\nvarying vec3 vFelsN;').replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      // Ort und Richtung in der Welt, auch für Instanzen (die sind ungleich gestreckt: Richtung wie in three).
      vec4 felsOrt = vec4( transformed, 1.0 );
      vec3 felsN = objectNormal;
      #ifdef USE_INSTANCING
        felsOrt = instanceMatrix * felsOrt;
        mat3 felsM = mat3( instanceMatrix );
        felsN /= vec3( dot( felsM[ 0 ], felsM[ 0 ] ), dot( felsM[ 1 ], felsM[ 1 ] ), dot( felsM[ 2 ], felsM[ 2 ] ) );
        felsN = felsM * felsN;
      #endif
      vFelsOrt = ( modelMatrix * felsOrt ).xyz;
      vFelsN = normalize( mat3( modelMatrix ) * felsN );
      `,
    );
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFels;\nuniform float uMass;\nvarying vec3 vFelsOrt;\nvarying vec3 vFelsN;').replace(
      '#include <map_fragment>',
      /* glsl */ `
      vec3 felsN = normalize( vFelsN );
      vec3 anteil = pow( abs( felsN ), vec3( 4.0 ) );
      anteil /= anteil.x + anteil.y + anteil.z;
      vec3 felsP = vFelsOrt * uMass;
      vec3 fels = texture2D( uFels, felsP.zy ).rgb * anteil.x + texture2D( uFels, felsP.xz ).rgb * anteil.y + texture2D( uFels, felsP.xy ).rgb * anteil.z;
      float schneeAuf = smoothstep( 0.5, 0.78, felsN.y + ( dot( fels, vec3( 0.333 ) ) - 0.3 ) * 0.7 );
      diffuseColor.rgb *= mix( fels, vec3( 0.84, 0.90, 0.98 ), schneeAuf * 0.94 );
      `,
    );
  };
  return m;
}

/** Ein Modell des Bausatzes viele Male: ein Zeichenaufruf, egal wie oft. Das Material kommt von außen (Eisfels). */
function Bausatz({ url, stuecke, material }: { url: string; stuecke: readonly Stueck[]; material: Material }): React.JSX.Element | null {
  const vorlage = useGlb(url);
  const teil = useMemo(() => {
    let netz: Mesh | null = null;
    vorlage?.traverse((o) => {
      if (!netz && (o as Mesh).isMesh) netz = o as Mesh;
    });
    if (!netz) return null;
    return { geometrie: (netz as Mesh).geometry, material };
  }, [vorlage, material]);
  const netz = useRef<InstancedMesh>(null);
  useEffect(() => {
    const m = netz.current;
    if (!m) return;
    stuecke.forEach((p, i) => {
      stelle.position.set(p.x, 0, p.z);
      stelle.rotation.set(0, p.dreh, 0);
      stelle.scale.set(p.sx, p.sy, p.sz);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [stuecke, teil]);
  if (!teil) return null;
  return <instancedMesh ref={netz} args={[teil.geometrie, teil.material, stuecke.length]} frustumCulled={false} />;
}

/** Die Felsen des Dschungels, reihum aus drei Formen: Gruppe, Kuppe und — an jedem fünften — eine Nadel obendrauf. */
const FELS_GRUPPEN: Stueck[] = [];
const FELS_KUPPEN: Stueck[] = [];
const FELS_NADELN: Stueck[] = [];
HINDERNISSE.forEach((h, i) => {
  const dreh = rausch(i, 61) * 6.3;
  const hoch = h.r * (1.5 + rausch(i, 62) * 0.8);
  // Etwas breiter als der Kreis, damit die Reihen wie eine Wand schließen.
  const breit = (h.r * 2.25) / 1.6;
  (i % 2 === 0 ? FELS_GRUPPEN : FELS_KUPPEN).push({ x: h.x, z: h.z, sx: breit, sy: hoch, sz: breit * 1.15, dreh });
  if (i % 5 === 1) FELS_NADELN.push({ x: h.x + (rausch(i, 63) - 0.5) * 0.8, z: h.z + (rausch(i, 64) - 0.5) * 0.8, sx: h.r * 2.2, sy: hoch * 2.1, sz: h.r * 2.2, dreh });
});

/**
 * Büsche sind hohes Gras (Tom, 08.12.2026: „grasiger, sehr hohes Gras — dass man erkennt, dass man da reingehen
 * kann"): viele einzelne Halme, die sich im Wind wiegen, dicht in der Mitte und zum Rand hin lichter.
 */
const HALME = BUESCHE.flatMap((b, i) =>
  Array.from({ length: Math.round(b.r * b.r * 26) }, (_, j) => {
    const k = i * 1000 + j;
    // Wurzel aus dem Zufall: gleichmäßig über die Kreisfläche statt gehäuft in der Mitte.
    const d = Math.sqrt(rausch(k, 81)) * b.r * 0.98;
    const w = rausch(k, 82) * Math.PI * 2;
    return { x: b.x + Math.cos(w) * d, z: b.z + Math.sin(w) * d, hoch: (1.5 + rausch(k, 83) * 0.9) * (1 - (d / b.r) * 0.25), dick: 0.75 + rausch(k, 84) * 0.7, neig: (rausch(k, 85) - 0.5) * 0.35, dreh: rausch(k, 86) * 6.3, farbe: Math.floor(rausch(k, 87) * 4) };
  }),
);
/** Bereiftes Gras: kühles Graugrün statt Sommerwiese; die Spitze jedes Halms ist weiß vom Reif (`halm`). */
const HALMFARBEN = ['#8fc4b8', '#a9d6cb', '#7ab3a8', '#cfe9e5'].map((f) => new Color(f));

function Gras(): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  // Ein Halm: ein schmaler Kegel, der auf dem Boden steht (der Fuß liegt im Ursprung).
  const halm = useMemo(() => {
    const g = new ConeGeometry(0.11, 1, 4, 2, false).translate(0, 0.5, 0);
    // Unten dunkler (der Halm steht im eigenen Schatten), oben über die Halmfarbe hinaus aufgehellt: Reif.
    const ort = g.getAttribute('position');
    const farbe = new Float32Array(ort.count * 3);
    for (let i = 0; i < ort.count; i += 1) {
      const y = ort.getY(i);
      const hell = 0.62 + y * 0.45 + Math.max(0, y - 0.4) * 1.5;
      farbe.set([hell, hell, hell * 1.04], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(farbe, 3));
    return g;
  }, []);
  useEffect(() => () => halm.dispose(), [halm]);
  useEffect(() => {
    const m = netz.current;
    if (!m) return;
    HALME.forEach((h, i) => m.setColorAt(i, HALMFARBEN[h.farbe]!));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);
  useFrame((s) => {
    const m = netz.current;
    if (!m) return;
    const t = s.clock.elapsedTime;
    HALME.forEach((h, i) => {
      // Eine Windwelle läuft über das Gras; jeder Halm neigt sich um seinen Fuß.
      const wind = Math.sin(t * 1.9 + h.x * 0.7 + h.z * 0.45) * 0.16 + Math.sin(t * 3.3 + i) * 0.04;
      stelle.position.set(h.x, 0, h.z);
      stelle.rotation.set(h.neig + wind, h.dreh, h.neig * 0.6 + wind * 0.7);
      stelle.scale.set(h.dick, h.hoch, h.dick);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={netz} args={[halm, undefined, HALME.length]} frustumCulled={false}>
      <meshLambertMaterial vertexColors />
    </instancedMesh>
  );
}

/** Das Gebirge: Felswände links und rechts der Scholle und hinter den Stützpunkten, dahinter höhere Zacken. */
const GEBIRGE_BREIT: Stueck[] = [];
const GEBIRGE_HOCH: Stueck[] = [];
for (let i = 0; i < 20; i += 1) {
  const z = -HALB_Z - 6 + (i / 19) * (HALB_Z * 2 + 12);
  for (const seite of [-1, 1]) {
    const k = i * 2 + (seite + 1) / 2;
    GEBIRGE_BREIT.push({ x: seite * (HALB_X + 9.5 + rausch(k, 71) * 2), z: z + rausch(k, 72) * 2, sx: 5.2 + rausch(k, 73) * 1.6, sy: 9 + rausch(k, 74) * 5, sz: 6 + rausch(k, 75) * 2, dreh: seite * Math.PI * 0.5 + (rausch(k, 76) - 0.5) * 0.4 });
    if (i % 2 === 0) GEBIRGE_HOCH.push({ x: seite * (HALB_X + 17 + rausch(k, 77) * 5), z: z + 3, sx: 12, sy: 22 + rausch(k, 78) * 12, sz: 12, dreh: rausch(k, 79) * 6 });
  }
}
for (let i = 0; i < 8; i += 1) {
  const x = -HALB_X - 4 + (i / 7) * (HALB_X * 2 + 8);
  for (const seite of [-1, 1]) {
    const k = 100 + i * 2 + (seite + 1) / 2;
    GEBIRGE_BREIT.push({ x, z: seite * (HALB_Z + 11 + rausch(k, 71) * 2), sx: 5.4, sy: 10 + rausch(k, 74) * 5, sz: 6, dreh: (rausch(k, 76) - 0.5) * 0.4 });
    if (i % 2 === 0) GEBIRGE_HOCH.push({ x: x + 3, z: seite * (HALB_Z + 19 + rausch(k, 77) * 4), sx: 12, sy: 24 + rausch(k, 78) * 12, sz: 12, dreh: rausch(k, 79) * 6 });
  }
}

function Felsen(): React.JSX.Element {
  const bild = useKartenbild('eisfels', 'kachel');
  // Bis das Bild da ist (oder wenn es fehlt), steht seine mittlere Farbe da: grau-blauer Fels mit Schneehaube.
  const fleck = useMemo(() => {
    const t = new DataTexture(new Uint8Array([138, 154, 168, 255]), 1, 1);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, []);
  useEffect(() => () => fleck.dispose(), [fleck]);
  // Drei Materialien, ein Shader: die Felsen im Feld (Kachel 7 m, volle Helligkeit — sie sind Hindernisse und
  // sollen auffallen), die Wände am Rand und dahinter die hohen Zacken. Rand und Zacken sind größer gekachelt und
  // gedämpft: Sie rahmen das Feld und sollen ihm nicht die Schau stehlen.
  const material = useMemo(() => ({ nah: eisfels(bild ?? fleck, 7, '#ffffff'), rand: eisfels(bild ?? fleck, 11, '#c4d2ec'), fern: eisfels(bild ?? fleck, 19, '#b9c9e6') }), [bild, fleck]);
  useEffect(
    () => () => {
      material.nah.dispose();
      material.rand.dispose();
      material.fern.dispose();
    },
    [material],
  );
  return (
    <>
      <Bausatz url="/kart/berg/modelle/felsgruppe_fern.glb" stuecke={FELS_GRUPPEN} material={material.nah} />
      <Bausatz url="/kart/berg/modelle/felskuppe_fern.glb" stuecke={FELS_KUPPEN} material={material.nah} />
      <Bausatz url="/kart/berg/modelle/felsnadel_fern.glb" stuecke={FELS_NADELN} material={material.nah} />
      <Bausatz url="/kart/berg/modelle/felswand_breit_fern.glb" stuecke={GEBIRGE_BREIT} material={material.rand} />
      <Bausatz url="/kart/berg/modelle/felswand_hoch_fern.glb" stuecke={GEBIRGE_HOCH} material={material.fern} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Stützpunkte: Laternen und Brunnen aus dem Kartrennen, dazu gezeichnete Wimpel
// ---------------------------------------------------------------------------

interface Platz {
  x: number;
  z: number;
  dreh: number;
}

/** Ein GLB an mehreren Plätzen, auf eine feste Höhe gebracht und auf den Boden gestellt — egal wie es gebaut ist. */
function Modelle({ url, hoehe, plaetze }: { url: string; hoehe: number; plaetze: readonly Platz[] }): React.JSX.Element | null {
  const vorlage = useGlb(url);
  const stuecke = useMemo(() => {
    if (!vorlage) return null;
    const kasten = new Box3().setFromObject(vorlage);
    kasten.getSize(mass);
    const f = hoehe / Math.max(0.001, mass.y);
    return plaetze.map((p) => {
      const o = vorlage.clone(true);
      o.scale.multiplyScalar(f);
      o.position.set(p.x, -kasten.min.y * f, p.z);
      o.rotation.y = p.dreh;
      return o;
    });
  }, [vorlage, hoehe, plaetze]);
  if (!stuecke) return null;
  return (
    <>
      {stuecke.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </>
  );
}

/**
 * Laternen am äußeren Rand jeder Lane, in festen Abständen — innen stehen die Felsen des Dschungels. Sie stehen
 * quer zur Lane 4,6 m neben ihrer Mitte, auch wo sie schräg läuft; wo ein Busch oder eine Felsnase im Weg ist,
 * rücken sie ein Stück die Lane entlang.
 */
const LATERNEN: readonly Platz[] = [0, 1].flatMap((lane) =>
  [-41, -27, -8, 8, 27, 41].map((z0) => {
    const seite = lane === 0 ? -1 : 1;
    for (const dz of [0, 3, -3, 6, -6]) {
      const z = z0 + dz;
      const wx = laneX(lane, z + 1) - laneX(lane, z - 1);
      const l = Math.hypot(wx, 2);
      // Die Normale, die nach außen zeigt (weg vom Dschungel).
      const nx = (2 / l) * seite;
      const nz = (-wx / l) * seite;
      const x = laneX(lane, z) + nx * 4.6;
      const zz = z + nz * 4.6;
      const frei = [...BUESCHE, ...HINDERNISSE].every((h) => Math.hypot(h.x - x, h.z - zz) > h.r + 0.8);
      if (frei || dz === -6) return { x, z: zz, dreh: 0 };
    }
    return { x: 0, z: 0, dreh: 0 };
  }),
);
const BANNER: readonly (Platz & { team: 0 | 1 })[] = NEXUS.flatMap((n, team) => [-1, 1].map((sx) => ({ x: n.x + sx * 7.5, z: n.z + (team === 0 ? -1 : 1) * 3.5, dreh: team === 0 ? 0 : Math.PI, team: team as 0 | 1 })));
const BRUNNEN_PLAETZE: readonly Platz[] = BRUNNEN.map((b) => ({ x: b.x, z: b.z, dreh: 0 }));
/** Maße eines Wimpels (m): Mast, Querholz oben, Tuch darunter. */
const MAST = 4.6;
const TUCH_BREIT = 1.5;
const TUCH_LANG = 2.3;

/**
 * Wimpel an den Stützpunkten, in Teamfarbe — gezeichnet statt geladen: Das Banner des Kartrennens war für beide
 * Teams rot. Ein Mast mit Querholz, daran ein Tuch mit Schwalbenschwanz, das im Wind schwingt, obenauf Schnee.
 * Drei Zeichenaufrufe für alle vier.
 */
function Wimpel(): React.JSX.Element {
  const holz = useRef<InstancedMesh>(null);
  const quer = useRef<InstancedMesh>(null);
  const tuch = useRef<InstancedMesh>(null);
  const tuchForm = useMemo(() => {
    // Ein Gitter, oben am Querholz aufgehängt (der Ursprung liegt an der Oberkante); unten ein Schwalbenschwanz.
    const g = new PlaneGeometry(TUCH_BREIT, TUCH_LANG, 4, 6).translate(0, -TUCH_LANG / 2, 0);
    const ort = g.getAttribute('position');
    const farbe = new Float32Array(ort.count * 3);
    for (let i = 0; i < ort.count; i += 1) {
      const x = ort.getX(i);
      const y = ort.getY(i);
      // Die unterste Reihe zur Mitte hin hochziehen: der Einschnitt.
      if (y < -TUCH_LANG + 0.01) ort.setY(i, y + (1 - Math.abs(x) / (TUCH_BREIT / 2)) * 0.6);
      // Ein heller Streifen quer über das Tuch und ein dunklerer Saum oben: etwas Zeichnung in der Teamfarbe.
      const streifen = Math.abs(y + TUCH_LANG * 0.42) < 0.24 ? 1.55 : 1;
      const hell = (y > -0.3 ? 0.72 : 1) * streifen;
      farbe.set([hell, hell, hell], i * 3);
    }
    g.setAttribute('color', new BufferAttribute(farbe, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => tuchForm.dispose(), [tuchForm]);
  useEffect(() => {
    const h = holz.current;
    const q = quer.current;
    const t = tuch.current;
    if (!h || !q || !t) return;
    BANNER.forEach((b, i) => {
      stelle.rotation.set(0, b.dreh, 0);
      stelle.scale.setScalar(1);
      stelle.position.set(b.x, MAST / 2, b.z);
      stelle.updateMatrix();
      h.setMatrixAt(i, stelle.matrix);
      stelle.position.set(b.x, MAST - 0.25, b.z);
      stelle.updateMatrix();
      q.setMatrixAt(i, stelle.matrix);
      t.setColorAt(i, new Color(TEAMFARBE[b.team]));
    });
    h.instanceMatrix.needsUpdate = true;
    q.instanceMatrix.needsUpdate = true;
    if (t.instanceColor) t.instanceColor.needsUpdate = true;
  }, []);
  useFrame((s) => {
    const t = tuch.current;
    if (!t) return;
    const zeit = s.clock.elapsedTime;
    BANNER.forEach((b, i) => {
      // Das Tuch hängt am Querholz und schwingt um dessen Achse, jedes in seinem eigenen Takt.
      stelle.position.set(b.x, MAST - 0.32, b.z);
      stelle.rotation.set(0.1 + Math.sin(zeit * 1.5 + i * 1.9) * 0.13, b.dreh, 0, 'YXZ');
      stelle.scale.setScalar(1);
      stelle.updateMatrix();
      t.setMatrixAt(i, stelle.matrix);
    });
    stelle.rotation.order = 'XYZ';
    t.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={holz} args={[undefined, undefined, BANNER.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.09, 0.13, MAST, 6]} />
        <meshLambertMaterial color="#5a4636" />
      </instancedMesh>
      {/* Das Querholz trägt eine Schneehaube: ein heller Balken, oben weiß — aus der Kamera sieht man fast nur sie. */}
      <instancedMesh ref={quer} args={[undefined, undefined, BANNER.length]} frustumCulled={false}>
        <boxGeometry args={[TUCH_BREIT + 0.3, 0.16, 0.2]} />
        <meshLambertMaterial color="#eef5ff" />
      </instancedMesh>
      <instancedMesh ref={tuch} args={[tuchForm, undefined, BANNER.length]} frustumCulled={false}>
        <meshLambertMaterial vertexColors side={DoubleSide} />
      </instancedMesh>
    </>
  );
}

function Stuetzpunkte(): React.JSX.Element {
  const lichter = useRef<InstancedMesh>(null);
  const ringe = useRef<(Mesh | null)[]>([]);
  const strahlen = useRef<(Mesh | null)[]>([]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const m = lichter.current;
    if (m) {
      LATERNEN.forEach((l, i) => {
        // Flackern: zwei überlagerte Takte je Laterne.
        const hell = 0.85 + Math.sin(t * 9 + i * 2.3) * 0.1 + Math.sin(t * 23 + i) * 0.06;
        stelle.position.set(l.x, 2.25, l.z);
        stelle.rotation.set(0, 0, 0);
        stelle.scale.setScalar(0.5 * hell);
        stelle.updateMatrix();
        m.setMatrixAt(i, stelle.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    ringe.current.forEach((r, i) => {
      if (!r) return;
      // Der Brunnen schickt Ringe nach außen: Hier heilt man, hier hat der Laden offen.
      const phase = (t * 0.45 + (i % 2) * 0.5) % 1;
      r.scale.setScalar(1.2 + phase * 4.6);
      (r.material as MeshBasicMaterial).opacity = (1 - phase) * 0.6;
    });
    strahlen.current.forEach((r, i) => {
      if (!r) return;
      r.rotation.y = t * 0.6 + i;
      (r.material as MeshBasicMaterial).opacity = 0.2 + Math.sin(t * 2 + i) * 0.07;
    });
  });
  return (
    <>
      <Modelle url="/kart/modelle/laterne.glb" hoehe={2.8} plaetze={LATERNEN} />
      <Wimpel />
      <Modelle url="/kart/modelle/brunnen.glb" hoehe={2.4} plaetze={BRUNNEN_PLAETZE} />
      <instancedMesh ref={lichter} args={[undefined, undefined, LATERNEN.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#ffd27a" transparent opacity={0.6} blending={AdditiveBlending} depthWrite={false} />
      </instancedMesh>
      {BRUNNEN.flatMap((b, team) =>
        [0, 1].map((k) => (
          <mesh
            key={`${team}-${k}`}
            rotation-x={-Math.PI / 2}
            position={[b.x, 0.07 + k * 0.01, b.z]}
            ref={(m) => {
              ringe.current[team * 2 + k] = m;
            }}
          >
            <ringGeometry args={[0.92, 1, 40]} />
            <meshBasicMaterial color={TEAMFARBE[team as 0 | 1]} transparent opacity={0.5} depthWrite={false} />
          </mesh>
        )),
      )}
      {BRUNNEN.map((b, team) => (
        <mesh
          key={team}
          position={[b.x, 4.2, b.z]}
          ref={(m) => {
            strahlen.current[team] = m;
          }}
        >
          <cylinderGeometry args={[0.5, 1.5, 8.4, 10, 1, true]} />
          <meshBasicMaterial color={TEAMFARBE[team as 0 | 1]} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} side={2} />
        </mesh>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Schneefall
// ---------------------------------------------------------------------------

const FLOCKEN = 90;

/** Schnee fällt in einem Kasten um den Blickpunkt der Kamera; wer unten ankommt, beginnt oben neu. */
function Schneefall(): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const kamera = useThree((s) => s.camera);
  const flocken = useMemo(() => Array.from({ length: FLOCKEN }, (_, i) => ({ x: (rausch(i, 41) - 0.5) * 44, z: (rausch(i, 42) - 0.5) * 56, start: rausch(i, 43) * 14, tempo: 2.2 + rausch(i, 44) * 2, gross: 0.07 + rausch(i, 45) * 0.08 })), []);
  const gruppe = useRef<Group>(null);
  useFrame((s) => {
    const m = netz.current;
    const g = gruppe.current;
    if (!m || !g) return;
    const t = s.clock.elapsedTime;
    // Der Kasten wandert mit der Kamera: Seine Mitte ist der Punkt am Boden, auf den sie schaut.
    kamera.getWorldDirection(mass);
    const weit = mass.y < -0.05 ? kamera.position.y / -mass.y : 0;
    g.position.set(kamera.position.x + mass.x * weit, 0, kamera.position.z + mass.z * weit);
    flocken.forEach((f, i) => {
      const y = 14 - ((f.start + t * f.tempo) % 14);
      stelle.position.set(f.x + Math.sin(t * 0.8 + i) * 0.8, y, f.z + Math.cos(t * 0.6 + i * 2) * 0.5);
      stelle.rotation.set(0, 0, 0);
      stelle.scale.setScalar(f.gross);
      stelle.updateMatrix();
      m.setMatrixAt(i, stelle.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={gruppe}>
      <instancedMesh ref={netz} args={[undefined, undefined, FLOCKEN]} frustumCulled={false} renderOrder={4}>
        <icosahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.85} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

export function Kulisse(): React.JSX.Element {
  return (
    <>
      <Meer />
      <Wald />
      <Felsen />
      <Gras />
      <Stuetzpunkte />
      <Schneefall />
    </>
  );
}

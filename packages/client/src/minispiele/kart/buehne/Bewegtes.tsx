/**
 * Was sich auf der Strecke bewegt, ohne ein Kart zu sein: Item-Würfel,
 * Fallgitter, rollende Fässer und der Heuwagen. Der Stand kommt allein aus
 * der Rennuhr (`hindernisStand`) — die Bühne rechnet nichts selbst.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, type BufferAttribute, type BufferGeometry, BoxGeometry, Color, ConeGeometry, DoubleSide, type Group, type Mesh, MeshStandardMaterial, type Points } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { Stoff, useGemalt, useKacheln, useModelle } from '../../golf/neu/stoffe';
import { PARKMASS, fassStapel, hindernisStand } from '../hindernisse';
import type { Rennen } from '../rennen';
import type { Hindernis } from '../strecke';
import { KURS } from './gemeinsam';
import { istWolke } from './wolke';
import { Kuh } from './Weide';

/** Eine Eisblume mit Seitenästen, zentriert auf (0, 0), Armlänge `r`. */
export function eisblume(g: CanvasRenderingContext2D, r: number, breite: number): void {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let k = 0; k < 6; k += 1) {
    g.rotate(Math.PI / 3);
    g.lineWidth = breite;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    // Zwei Paar Seitenäste, das innere länger — wie die Flocke im Konzeptbild.
    for (const [bei, lang] of [
      [0.42, 0.34],
      [0.7, 0.24],
    ] as const) {
      g.moveTo(0, -r * bei);
      g.lineTo(-r * lang * 0.8, -r * (bei + lang * 0.75));
      g.moveTo(0, -r * bei);
      g.lineTo(r * lang * 0.8, -r * (bei + lang * 0.75));
    }
    g.stroke();
    // Eine kleine Raute an der Spitze.
    g.lineWidth = breite * 0.7;
    g.beginPath();
    g.moveTo(0, -r * 0.9);
    g.lineTo(-r * 0.08, -r);
    g.lineTo(0, -r * 1.1);
    g.lineTo(r * 0.08, -r);
    g.closePath();
    g.stroke();
  }
  g.restore();
}

/**
 * Der Item-Würfel als leuchtender Eiskristall wie im Konzeptbild (Robin,
 * 06.12.: „die Power-ups sehen auch noch nicht so gut aus"). Vorher war es
 * eine glatte, halb durchsichtige Kiste mit einer Strichflocke.
 *
 * - Jede Seite trägt ein gemaltes Bild: hellblauer Verlauf, weiße
 *   Kristallkante mit Glimmen, Facettenlinie, Lichtstreif und in der Mitte
 *   die Eisblume. Dieselbe Leinwand ist Farbe und Leuchten, so strahlt der
 *   Würfel auch im Schatten des Tunnels.
 * - Innen glüht ein blauer Kern (additiv), unter dem Würfel liegt ein
 *   Lichtfleck auf der Fahrbahn, und um ihn kreisen ein paar Glitzerfunken.
 * - Er pulsiert sanft; alle Würfel teilen sich Stoffe und Bilder (CLAUDE.md
 *   „Context Lost": nichts je Instanz klonen).
 */
export function Wuerfel({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const gruppen = useRef<(Group | null)[]>([]);
  const flecken = useRef<(Mesh | null)[]>([]);
  const funken = useRef<Points>(null);
  const seite = useGemalt(256, 256, (g) => {
    const v = g.createRadialGradient(128, 128, 10, 128, 128, 180);
    v.addColorStop(0, 'rgba(110,190,255,0.55)');
    v.addColorStop(0.6, 'rgba(45,140,245,0.75)');
    v.addColorStop(1, 'rgba(20,95,230,0.9)');
    g.fillStyle = v;
    g.fillRect(0, 0, 256, 256);
    // Kristallkante: weiß mit blauem Glimmen nach innen.
    g.shadowColor = '#7fd0ff';
    g.shadowBlur = 18;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 14;
    g.strokeRect(9, 9, 238, 238);
    g.shadowBlur = 0;
    // Facette: eine zweite, feine Linie etwas weiter innen.
    g.strokeStyle = 'rgba(200,240,255,0.8)';
    g.lineWidth = 3;
    g.strokeRect(30, 30, 196, 196);
    g.beginPath();
    for (const [a, b, c, d] of [
      [9, 9, 30, 30],
      [247, 9, 226, 30],
      [9, 247, 30, 226],
      [247, 247, 226, 226],
    ] as const) {
      g.moveTo(a, b);
      g.lineTo(c, d);
    }
    g.stroke();
    // Lichtstreif oben links.
    const s = g.createLinearGradient(30, 30, 140, 140);
    s.addColorStop(0, 'rgba(255,255,255,0.55)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.beginPath();
    g.moveTo(30, 30);
    g.lineTo(120, 30);
    g.lineTo(30, 120);
    g.closePath();
    g.fill();
    // Die Eisblume.
    g.translate(128, 128);
    g.shadowColor = '#2f8cff';
    g.shadowBlur = 14;
    g.strokeStyle = '#ffffff';
    eisblume(g, 72, 9);
  });
  const glut = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 1, 32, 32, 31);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  const stoff = useMemo(
    () =>
      new MeshStandardMaterial({
        map: seite,
        emissiveMap: seite,
        emissive: new Color('#ffffff'),
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.92,
        roughness: 0.08,
        metalness: 0.15,
        depthWrite: false,
        // Beide Seiten: Durch die vordere Wand sieht man die hinteren Kanten — das macht das Eis aus.
        side: DoubleSide,
      }),
    [seite],
  );
  useEffect(() => () => stoff.dispose(), [stoff]);
  const anzahl = rennen.current.wuerfel.length;
  // Glitzer: je Würfel FUNKEN Punkte in einem einzigen Punktehaufen (ein Zeichenaufruf).
  const funkenOrte = useMemo(() => new Float32Array(anzahl * FUNKEN * 3), [anzahl]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    stoff.emissiveIntensity = 0.45 + Math.sin(t * 3.1) * 0.12;
    rennen.current.wuerfel.forEach((w, i) => {
      const g = gruppen.current[i];
      // Nach dem Einsammeln wächst er wieder heran.
      const da = w.weg <= 0 ? 1 : w.weg < 0.5 ? (0.5 - w.weg) / 0.5 : 0;
      const y = w.y + 0.15 + Math.sin(t * 2.2 + i) * 0.18;
      if (g) {
        g.visible = da > 0.01;
        g.scale.setScalar(Math.max(0.01, da));
        g.position.set(w.x, y, w.z);
        g.rotation.set(0.35, t * 1.1 + i, 0.2);
      }
      const f = flecken.current[i];
      if (f) {
        f.visible = da > 0.01;
        f.position.set(w.x, w.y - 1.05, w.z);
        f.scale.setScalar(Math.max(0.01, da) * (2.6 + Math.sin(t * 3.1) * 0.15));
      }
      for (let k = 0; k < FUNKEN; k += 1) {
        // Jeder Funke kreist auf seiner eigenen Bahn und Höhe; weg ist er, solange der Würfel fehlt.
        const w2 = t * (0.9 + k * 0.23) + k * 2.1 + i;
        const r = 1.05 + (k % 2) * 0.25;
        const j = (i * FUNKEN + k) * 3;
        funkenOrte[j] = w.x + Math.cos(w2) * r * da;
        funkenOrte[j + 1] = y + Math.sin(t * 1.7 + k * 1.3) * 0.6 * da - (da > 0.01 ? 0 : 999);
        funkenOrte[j + 2] = w.z + Math.sin(w2) * r * da;
      }
    });
    const geo = funken.current?.geometry;
    if (geo) (geo.getAttribute('position') as BufferAttribute).needsUpdate = true;
  });
  return (
    <group>
      {Array.from({ length: anzahl }, (_, i) => (
        <group key={i}>
          <group
            ref={(g) => {
              gruppen.current[i] = g;
            }}
          >
            <mesh material={stoff}>
              <boxGeometry args={[1.45, 1.45, 1.45]} />
            </mesh>
            {/* Der glühende Kern. */}
            <sprite scale={[1.9, 1.9, 1]}>
              <spriteMaterial map={glut} color="#2f7fff" transparent blending={AdditiveBlending} depthWrite={false} opacity={0.5} />
            </sprite>
          </group>
          {/* Lichtfleck auf der Fahrbahn. */}
          <mesh
            ref={(m) => {
              flecken.current[i] = m;
            }}
            rotation-x={-Math.PI / 2}
          >
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={glut} color="#4aa8ff" transparent opacity={0.55} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <points ref={funken} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[funkenOrte, 3]} />
        </bufferGeometry>
        <pointsMaterial map={glut} color="#e8f8ff" size={0.32} transparent blending={AdditiveBlending} depthWrite={false} />
      </points>
    </group>
  );
}

/** Glitzerfunken je Würfel. */
const FUNKEN = 4;

/** Höhe, um die das Fallgitter hochgezogen ist (knapp unter der Tunneldecke). */
const GITTER_HUB = 4.3;
const GITTER_HOCH = 4.4;
/** Deckenhöhe der Steintunnel (Strassenbau, TUNNEL_HOCH): Dort beginnt der Torbau über dem Gitter. */
const TUNNEL_DECKE = 5.2;

/** Ein Eisengitter quer zur Fahrbahn, das zittert, fällt, unten bleibt und wieder hochgeht. */
function Fallgitter({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const r = rennen.current.strecke;
  const breit = h.halb + 0.4;
  // Ein Gitter aus 25–50 Stäben, Riegeln und Spitzen: als Einzelteile je ein Zeichenaufruf (G6),
  // darum zu EINER Geometrie verschmolzen. Bewegt wird ohnehin nur die Gruppe als Ganzes.
  const geo = useMemo(() => {
    const n = Math.max(3, Math.round(breit / 0.55));
    const teile: BufferGeometry[] = [];
    for (let i = 0; i <= n; i += 1) {
      const z = -breit / 2 + (i * breit) / n;
      teile.push(new BoxGeometry(0.16, GITTER_HOCH, 0.16).translate(0, GITTER_HOCH / 2, z));
      // Spitzen unten: Man soll sehen, dass das Ding wehtut.
      teile.push(new ConeGeometry(0.12, 0.35, 6).rotateX(Math.PI).translate(0, -0.15, z));
    }
    for (const y of [0.5, 1.6, 2.7, 3.8]) teile.push(new BoxGeometry(0.2, 0.14, breit).translate(0, y, 0));
    const ganz = mergeGeometries(teile.map((t) => (t.index ? t.toNonIndexed() : t)));
    teile.forEach((t) => t.dispose());
    return ganz;
  }, [breit]);
  useEffect(() => () => geo?.dispose(), [geo]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    const zittern = st.warnung > 0 ? Math.sin(rennen.current.zeit * 80) * 0.06 * (0.3 + st.warnung) : 0;
    g.position.set(st.x, st.y + (1 - st.wert) * GITTER_HUB + zittern, st.z);
    g.rotation.y = -st.rich;
  });
  // Torbau: Hochgezogen ragte das Gitter 3,5 über das Tunneldach hinaus und stand dort als dünne eigene Wand
  // mit Lücke — „ins Schloss integrieren“ (Robin, 07.12.2026). Ein gemauerter Block über der Einfahrt nimmt es auf.
  const ruhe = useMemo(() => hindernisStand(h, r, 0), [h, r]);
  const kacheln = useKacheln(KURS, ['mauer']);
  const wolke = istWolke(r);
  const unten = TUNNEL_DECKE - 0.15;
  const oben = GITTER_HUB + GITTER_HOCH + 0.5;
  return (
    <>
      <group ref={ref}>
        {geo && (
          <mesh geometry={geo}>
            <meshStandardMaterial color="#3a3a40" metalness={0.6} roughness={0.5} />
          </mesh>
        )}
      </group>
      <group position={[ruhe.x, ruhe.y, ruhe.z]} rotation-y={-ruhe.rich}>
        <mesh position={[0, (unten + oben) / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.2, oben - unten, breit + 1.1]} />
          <Stoff kachel={kacheln.mauer} rau={0.95} ton={wolke ? '#f6d3bd' : '#f2bd8c'} />
        </mesh>
        {/* Zinnen auf dem Torbau */}
        {[-0.3, 0.3].map((z) => (
          <mesh key={z} position={[0, oben + 0.45, z * (breit + 0.4)]} castShadow>
            <boxGeometry args={[2.4, 0.9, 0.8]} />
            <Stoff kachel={kacheln.mauer} rau={0.95} ton={wolke ? '#f6d3bd' : '#f2bd8c'} />
          </mesh>
        ))}
      </group>
    </>
  );
}

/**
 * Ein Holzfass, das quer liegend den Hang hinabrollt. Es kommt aus einem Stapel
 * am Bahnrand und zerbricht unten am Rand — früher tauchte es mitten auf
 * der Bahn aus dem Nichts auf und traf, wer gerade dort fuhr (Robin, 07.12.2026).
 */
function Fass({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const rolle = useRef<Group>(null);
  const r = rennen.current.strecke;
  const stapel = useMemo(() => fassStapel(h, r), [h, r]);
  const wuensche = useMemo(() => [{ modell: 'faesser' }], []);
  const { modelle } = useModelle(wuensche, '/kart');
  const stapelmodell = useMemo(() => modelle.faesser?.clone() ?? null, [modelle.faesser]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    const gross = st.gross ?? 1;
    g.visible = gross > 0.02;
    g.scale.setScalar(Math.max(0.02, gross));
    g.position.set(st.x, st.y, st.z);
    g.rotation.y = -st.rich;
    // Es rollt gegen die Fahrtrichtung: um die Querachse rückwärts.
    if (rolle.current) rolle.current.rotation.z = st.wert;
  });
  const fass = (
    <group ref={ref}>
      <group ref={rolle}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.72, 0.72, 1.5, 16]} />
          <meshStandardMaterial color="#9a6232" roughness={0.8} />
        </mesh>
        {[-0.5, 0.5].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <torusGeometry args={[0.73, 0.05, 6, 20]} />
            <meshStandardMaterial color="#4a4a4a" metalness={0.6} roughness={0.5} />
          </mesh>
        ))}
        {/* Ein heller Streifen, damit man das Rollen sieht. */}
        <mesh position={[0.68, 0, 0]}>
          <boxGeometry args={[0.1, 0.25, 1.52]} />
          <meshStandardMaterial color="#d9b27a" roughness={0.8} />
        </mesh>
      </group>
    </group>
  );
  return (
    <>
      {fass}
      <group position={[stapel.x, stapel.y, stapel.z]} rotation-y={-stapel.rich}>
        {stapelmodell ? (
          <primitive object={stapelmodell} scale={2.4} />
        ) : (
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[1.2, 1.4, 1.6, 12]} />
            <meshStandardMaterial color="#9a6232" roughness={0.8} />
          </mesh>
        )}
      </group>
    </>
  );
}

function Heuwagen({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const r = rennen.current.strecke;
  const wuensche = useMemo(() => [{ modell: 'heuwagen' }], []);
  const { modelle } = useModelle(wuensche, '');
  const eigen = useMemo(() => modelle.heuwagen?.clone() ?? null, [modelle.heuwagen]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const st = hindernisStand(h, r, Math.max(0, rennen.current.zeit));
    g.position.set(st.x, st.y, st.z);
    g.rotation.y = -st.rich;
  });
  return (
    <group ref={ref}>
      {eigen ? (
        <primitive object={eigen} scale={2.4} rotation-y={Math.PI / 2} />
      ) : (
        <mesh position={[0, 1.1, 0]}>
          <boxGeometry args={[2.6, 1.6, 4.8]} />
          <meshStandardMaterial color="#d9b44a" roughness={1} />
        </mesh>
      )}
    </group>
  );
}

/**
 * Ein stehendes Hindernis am Rand (parkender Heuwagen, Kistenstapel, Karren). Steht still, darum
 * genügt eine feste Lage — kein useFrame. Heuwagen aus dem Golfordner, Kisten und Karren aus `/kart`.
 */
function Parkt({ h, rennen }: { h: Hindernis; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const r = rennen.current.strecke;
  const modell = h.plan.modell ?? 'heuwagen';
  const st = useMemo(() => hindernisStand(h, r, 0), [h, r]);
  const wuensche = useMemo(() => [{ modell }], [modell]);
  const { modelle } = useModelle(wuensche, modell === 'heuwagen' ? '' : '/kart');
  const m = PARKMASS[modell];
  // Eine Sperre: das Modell nebeneinander quer zur Fahrt, gleichmäßig über ihre Breite verteilt (lokal z = quer).
  const stuecke = useMemo(() => {
    // Dicht an dicht (leicht überlappend): Mit Lücken sah die Sperre durchlässig aus, obwohl sie es nicht ist.
    const n = Math.max(1, Math.ceil(st.quer / (m.quer * 0.8)));
    return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -st.quer + m.quer + (i * (2 * st.quer - 2 * m.quer)) / (n - 1)));
  }, [st.quer, m.quer]);
  const kopien = useMemo(() => stuecke.map(() => modelle[modell]?.clone() ?? null), [stuecke, modelle, modell]);
  return (
    <group position={[st.x, st.y, st.z]} rotation-y={-st.rich}>
      {stuecke.map((z, i) => {
        const eigen = kopien[i];
        // Leicht versetzt und verdreht, damit eine Fassreihe nicht wie aus dem Lineal aussieht.
        const ruck = ((i * 37) % 5) / 10 - 0.2;
        return eigen ? (
          // Ohne Drehung stünde der Heuwagen quer (der fahrende kreuzt so, siehe oben): um 90° gedreht steht er längs.
          <primitive key={i} object={eigen} scale={m.mass} position={[ruck, 0, z]} rotation-y={Math.PI / 2 + ruck} />
        ) : (
          <mesh key={i} position={[0, 0.9, z]}>
            <boxGeometry args={[m.laengs * 2, 1.8, m.quer * 2]} />
            <meshStandardMaterial color="#b98a4a" roughness={1} />
          </mesh>
        );
      })}
    </group>
  );
}

export function Hindernisse({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const liste = rennen.current.strecke.hindernisse;
  return (
    <group>
      {liste.map((h, i) =>
        h.plan.art === 'fallgitter' ? (
          <Fallgitter key={i} h={h} rennen={rennen} />
        ) : h.plan.art === 'fass' ? (
          <Fass key={i} h={h} rennen={rennen} />
        ) : h.plan.art === 'kuh' ? (
          <Kuh key={i} h={h} rennen={rennen} />
        ) : h.plan.art === 'parkt' ? (
          <Parkt key={i} h={h} rennen={rennen} />
        ) : (
          <Heuwagen key={i} h={h} rennen={rennen} />
        ),
      )}
    </group>
  );
}

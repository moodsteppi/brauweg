/**
 * Die Zonen einer Bahn in der 3D-Bühne — alle neun Arten.
 *
 * Vorlage ist die alte Draufsicht (`zeichnen.ts`): Was man dort erkennt, muss
 * man hier auch erkennen, nur eben als Ding im Raum statt als Zeichen auf dem
 * Boden.
 *
 *  - **Sand, Eis, Wasser:** Flächen, die dem Gelände folgen. Das Wasser
 *    bewegt sich und ist leicht durchsichtig, das Eis glänzt.
 *  - **Beschleuniger:** ein Band mit Pfeilen, die in Schubrichtung laufen.
 *  - **Sprungfeld:** ein Brett mit goldenen Rahmen und Pfeilen.
 *  - **Portal:** ein leuchtender Ring in der Farbe seines Paars.
 *  - **Bumper:** ein Prellpilz, der bei jedem Treffer federt.
 *  - **Strudel:** ein drehender Wirbel.
 *  - **Drehkreuz:** ein Balken auf einer Achse. Sein Winkel kommt aus dem
 *    TAKT der Physik (`drehkreuzGrad`), nicht aus der Wanduhr — der Balken ist
 *    eine Wand, und ein Bild, das ihn woanders zeigt, als er steht, lässt
 *    jeden Abpraller falsch aussehen.
 *
 * **Die Bühne rechnet nichts davon nach.** Wo ein Bumper federt, sagen die
 * Effektereignisse der Physik; wo der Ball landet, sagt der Zustand.
 *
 * Jede Zone baut ihre Geometrie einmal und entsorgt sie beim Abbau; im
 * laufenden Bild wird nichts angelegt.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  RepeatWrapping,
  type Texture,
} from 'three';

import type { Karte, Zone, ZoneBeschleuniger, ZoneBumper, ZoneDrehkreuz, ZonePortal, ZoneSprungfeld, ZoneStrudel } from '../karte';
import { istKreis } from '../karte';
import { flaecheKreis, flaecheRechteck } from './gelaende';
import type { Buehnenquelle } from './quelle';
import { type Kachel, type Kacheln, Messing, Stoff, useGemalt, weltUV } from './stoffe';
import { bodenAn, drehkreuzGrad } from './zustandslese';

/** So hoch liegt eine Zonenfläche über dem Boden — genug gegen Flimmern, zu wenig, um es zu sehen. */
const HUB = 0.012;
const HILF = new Object3D();
const FARBE = new Color();

/** Eine Farbe, dunkler oder heller gezogen. */
function getoent(farbe: string, faktor: number): string {
  return `#${FARBE.set(farbe).multiplyScalar(faktor).getHexString()}`;
}

/** Eine Zone mit Fläche: alles außer dem Drehkreuz. */
type Flaechenzone = Exclude<Zone, ZoneDrehkreuz>;

/** Fläche einer Zone (Kreis oder Rechteck), um `mehr` nach außen gewachsen. */
function useFlaeche(karte: Pick<Karte, 'breite' | 'hoehe' | 'hoehen'>, zone: Flaechenzone, mehr: number, hub: number, jeEinheit: number): BufferGeometry {
  const geo = useMemo(() => {
    if (istKreis(zone)) return flaecheKreis(karte, zone.x, zone.y, zone.r + mehr, hub, jeEinheit);
    return flaecheRechteck(karte, zone.x - mehr, zone.y - mehr, zone.w + mehr * 2, zone.h + mehr * 2, hub, jeEinheit);
  }, [karte, zone, mehr, hub, jeEinheit]);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

/* --------------------------------------------------------------------------
 * Sand, Eis, Wasser
 * ----------------------------------------------------------------------- */

function Sand({ karte, zone, kachel }: { karte: Karte; zone: Flaechenzone; kachel: Kachel }): React.JSX.Element {
  const saum = useFlaeche(karte, zone, 0.12, HUB / 2, 0);
  const flaeche = useFlaeche(karte, zone, 0, HUB, 1 / 3);
  return (
    <group>
      <mesh geometry={saum} receiveShadow>
        <meshStandardMaterial color={getoent(kachel.farbe, 0.78)} roughness={1} />
      </mesh>
      <mesh geometry={flaeche} receiveShadow>
        <Stoff kachel={kachel} rau={1} />
      </mesh>
    </group>
  );
}

function Eis({ karte, zone, kachel, gemalt }: { karte: Karte; zone: Flaechenzone; kachel: Kachel; gemalt: Texture }): React.JSX.Element {
  const saum = useFlaeche(karte, zone, 0.14, HUB / 2, 0);
  const flaeche = useFlaeche(karte, zone, 0, HUB, 1 / 3);
  return (
    <group>
      {/* Ein Kranz aus Reif um das Eis. */}
      <mesh geometry={saum} receiveShadow>
        <meshStandardMaterial color="#f4fbff" roughness={0.9} />
      </mesh>
      {/* Glatt und mit etwas Metall: So fängt die Fläche das Sonnenlicht als hellen Fleck, der beim Drehen wandert. */}
      <mesh geometry={flaeche} receiveShadow>
        {kachel.bild ? (
          <Stoff kachel={kachel} rau={0.14} metall={0.18} />
        ) : (
          <meshStandardMaterial map={gemalt} color={kachel.farbe} roughness={0.14} metalness={0.18} />
        )}
      </mesh>
    </group>
  );
}

function Wasser({
  karte,
  zone,
  kachel,
  zweite,
}: {
  karte: Karte;
  zone: Flaechenzone;
  kachel: Kachel;
  /** Dasselbe Bild ein zweites Mal, gegenläufig bewegt (eine Textur für alle Wasserflächen). */
  zweite: Texture | null;
}): React.JSX.Element {
  const ufer = useFlaeche(karte, zone, 0.16, HUB / 2, 0);
  const grund = useFlaeche(karte, zone, 0, HUB, 0);
  /* Wasser steht waagerecht, auch wenn der Boden darunter eine Mulde ist:
     Der Spiegel liegt auf der Höhe des tiefsten Punkts am Ufer, und die
     Mulde darunter füllt sich. Auf ebenem Boden ist das der Boden selbst. */
  const eben = useMemo(() => ({ breite: karte.breite, hoehe: karte.hoehe }), [karte.breite, karte.hoehe]);
  const flaeche = useFlaeche(eben, zone, 0, HUB * 2.4, 1 / 3);
  const glanz = useFlaeche(eben, zone, 0, HUB * 3.4, 1 / 4.3);
  const ringe = useRef<(Mesh | null)[]>([]);
  const mx = istKreis(zone) ? zone.x : zone.x + zone.w / 2;
  const mz = istKreis(zone) ? zone.y : zone.y + zone.h / 2;
  const gross = istKreis(zone) ? zone.r : Math.min(zone.w, zone.h) / 2;
  const spiegel = useMemo(() => {
    let tief = Infinity;
    for (let i = 0; i < 32; i += 1) {
      const w = (i / 32) * Math.PI * 2;
      // Am Rechteck läuft die Probe auf der Ellipse durch die Kantenmitten — für den tiefsten Uferpunkt genau genug.
      const rx = istKreis(zone) ? zone.r : zone.w / 2;
      const rz = istKreis(zone) ? zone.r : zone.h / 2;
      tief = Math.min(tief, bodenAn(karte, mx + Math.cos(w) * rx, mz + Math.sin(w) * rz));
    }
    return Number.isFinite(tief) ? tief : 0;
  }, [karte, zone, mx, mz]);
  const hoch = spiegel + HUB * 4.4;
  // Wellenringe: drei Ringe, versetzt, die von innen nach außen laufen und dabei verblassen.
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < 3; i += 1) {
      const ring = ringe.current[i];
      if (!ring) continue;
      const p = (t * 0.32 + i / 3) % 1;
      const s = 0.15 + p * gross * 0.95;
      ring.scale.set(s, s, s);
      (ring.material as MeshBasicMaterial).opacity = 0.42 * (1 - p);
    }
  });
  return (
    <group>
      <mesh geometry={ufer} receiveShadow>
        <meshStandardMaterial color={getoent(kachel.farbe, 0.6)} roughness={1} />
      </mesh>
      {/* Dunkler Grund unter der durchscheinenden Fläche: So hat das Wasser Tiefe. */}
      <mesh geometry={grund}>
        <meshStandardMaterial color={getoent(kachel.farbe, 0.45)} roughness={1} />
      </mesh>
      <mesh geometry={flaeche} position-y={spiegel} receiveShadow>
        <Stoff kachel={kachel} rau={0.25} metall={0.1} durchsicht={0.84} />
      </mesh>
      {zweite && (
        <mesh geometry={glanz} position-y={spiegel}>
          <meshBasicMaterial map={zweite} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            ringe.current[i] = m;
          }}
          position={[mx, hoch, mz]}
          rotation-x={-Math.PI / 2}
        >
          <ringGeometry args={[0.92, 1, 40]} />
          <meshBasicMaterial color="#e6f6ff" transparent opacity={0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Pfeile: Beschleuniger und Sprungfeld
 * ----------------------------------------------------------------------- */

/** Ein Pfeilwinkel, flach auf dem Boden, Spitze nach +X. */
function pfeilGeometrie(): BufferGeometry {
  const orte = new Float32Array([
    // linker Arm
    0.32, 0, 0, 0.1, 0, 0, -0.52, 0, 0.42, -0.3, 0, 0.42,
    // rechter Arm
    0.32, 0, 0, -0.3, 0, -0.42, -0.52, 0, -0.42, 0.1, 0, 0,
  ]);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(orte, 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(8 * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  // Beide Arme so gedreht, dass ihre Oberseite nach oben schaut.
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  return geo;
}

function Beschleuniger({ karte, zone }: { karte: Karte; zone: ZoneBeschleuniger }): React.JSX.Element {
  const rahmen = useFlaeche(karte, zone, 0.08, HUB / 2, 0);
  const band = useFlaeche(karte, zone, 0, HUB, 0);
  const pfeil = useMemo(pfeilGeometrie, []);
  useEffect(() => () => pfeil.dispose(), [pfeil]);
  const pfeile = useRef<InstancedMesh>(null);
  const laengs = Math.abs(zone.rx) > Math.abs(zone.ry);
  const laenge = laengs ? zone.w : zone.h;
  const quer = laengs ? zone.h : zone.w;
  const spuren = Math.max(1, Math.round(quer / 1.25));
  const jeSpur = Math.ceil(laenge / 1.1) + 1;
  const anzahl = spuren * jeSpur;
  const mx = zone.x + zone.w / 2;
  const my = zone.y + zone.h / 2;
  // Die Pfeile laufen in Schubrichtung und kommen hinten wieder: wie ein Förderband.
  useFrame(({ clock }) => {
    const netz = pfeile.current;
    if (!netz) return;
    const umlauf = jeSpur * 1.1;
    const versatz = (clock.elapsedTime * 2.2) % umlauf;
    const dreh = -Math.atan2(zone.ry, zone.rx);
    let nr = 0;
    for (let s = 0; s < spuren; s += 1) {
      const seite = (s + 0.5) / spuren - 0.5;
      for (let i = 0; i < jeSpur; i += 1) {
        const d = (i * 1.1 + versatz) % umlauf;
        // An beiden Enden wachsen und schwinden die Pfeile, statt hart zu erscheinen.
        const rand = Math.min(d, laenge - d);
        const gross = rand <= 0 ? 0 : Math.min(1, rand / 0.55);
        const x = mx + zone.rx * (d - laenge / 2) - zone.ry * seite * quer;
        const z = my + zone.ry * (d - laenge / 2) + zone.rx * seite * quer;
        HILF.position.set(x, bodenAn(karte, x, z) + HUB * 3, z);
        HILF.rotation.set(0, dreh, 0);
        HILF.scale.setScalar(gross * Math.min(1, quer / spuren / 1.05));
        HILF.updateMatrix();
        netz.setMatrixAt(nr, HILF.matrix);
        nr += 1;
      }
    }
    netz.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <mesh geometry={rahmen} receiveShadow>
        <meshStandardMaterial color="#d9c27a" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh geometry={band} receiveShadow>
        <meshStandardMaterial color="#124a22" roughness={0.7} />
      </mesh>
      <instancedMesh ref={pfeile} args={[pfeil, undefined, anzahl]} key={anzahl} frustumCulled={false}>
        <meshBasicMaterial color="#eaffc4" transparent opacity={0.9} toneMapped={false} side={DoubleSide} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

function Sprungfeld({
  karte,
  zone,
  stoss,
  nr,
}: {
  karte: Karte;
  zone: ZoneSprungfeld;
  stoss: React.MutableRefObject<Float32Array>;
  nr: number;
}): React.JSX.Element {
  // Das Brett mit drei goldenen Rahmen — wie in der Draufsicht, nur gemalt.
  const bild = useGemalt(128, 128, (g) => {
    g.fillStyle = '#5c4a38';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#3d3024';
    g.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      g.beginPath();
      g.moveTo(0, i * 32);
      g.lineTo(128, i * 32);
      g.stroke();
    }
    g.strokeStyle = '#e2b25a';
    for (let i = 1; i <= 3; i += 1) {
      const f = i * 15;
      g.lineWidth = 5;
      g.strokeRect(f, f, 128 - 2 * f, 128 - 2 * f);
    }
  });
  const brett = useFlaeche(karte, zone, 0, HUB * 2, 0);
  const rand = useFlaeche(karte, zone, 0.07, HUB, 0);
  const pfeil = useMemo(pfeilGeometrie, []);
  useEffect(() => () => pfeil.dispose(), [pfeil]);
  const pfeile = useRef<(Mesh | null)[]>([]);
  const mx = zone.x + zone.w / 2;
  const my = zone.y + zone.h / 2;
  const hoch = bodenAn(karte, mx, my);
  const dreh = -Math.atan2(zone.ry, zone.rx);
  const mass = Math.min(1.15, Math.min(zone.w, zone.h) / 1.3);
  useFrame(({ clock }, delta) => {
    // Nach einem Sprung schnellen die Pfeile hoch und fallen zurück.
    stoss.current[nr] = Math.max(0, stoss.current[nr] - delta * 2.6);
    const schub = stoss.current[nr];
    for (let i = 0; i < 2; i += 1) {
      const m = pfeile.current[i];
      if (!m) continue;
      const puls = (clock.elapsedTime * 1.6 + i * 0.5) % 1;
      m.position.set(mx + zone.rx * (puls - 0.5) * 0.7, hoch + HUB * 3.5 + puls * 0.22 + schub * 0.7, my + zone.ry * (puls - 0.5) * 0.7);
      (m.material as MeshBasicMaterial).opacity = (1 - puls) * 0.95;
    }
  });
  return (
    <group>
      <mesh geometry={rand} receiveShadow>
        <meshStandardMaterial color="#2c2118" roughness={0.9} />
      </mesh>
      <mesh geometry={brett} receiveShadow>
        <meshStandardMaterial map={bild} roughness={0.75} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            pfeile.current[i] = m;
          }}
          geometry={pfeil}
          rotation-y={dreh}
          scale={mass}
        >
          <meshBasicMaterial color="#ffe08a" transparent opacity={0.9} toneMapped={false} side={DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Portal, Strudel
 * ----------------------------------------------------------------------- */

/** Farbe je Portalpaar; die ersten beiden sind die der Draufsicht. */
export const PAARFARBEN: readonly string[] = ['#b98cff', '#5ce1e6', '#ffb347', '#7dff8a'];

function Portal({
  karte,
  zone,
  schein,
  saeule,
  stoss,
  nr,
}: {
  karte: Karte;
  zone: ZonePortal;
  schein: Texture;
  saeule: Texture;
  stoss: React.MutableRefObject<Float32Array>;
  nr: number;
}): React.JSX.Element {
  const farbe = PAARFARBEN[Math.abs(zone.paar) % PAARFARBEN.length];
  const aussen = useRef<Group>(null);
  const innen = useRef<Group>(null);
  const licht = useRef<Mesh>(null);
  const hoch = bodenAn(karte, zone.x, zone.y);
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    stoss.current[nr] = Math.max(0, stoss.current[nr] - delta * 2.2);
    const schub = stoss.current[nr];
    // Zwei gegenläufige Ringe, wie in der Draufsicht.
    if (aussen.current) aussen.current.rotation.y = t * 1.6;
    if (innen.current) innen.current.rotation.y = -t * 1.1;
    if (licht.current) {
      const s = 1 + Math.sin(t * 2.4 + nr) * 0.06 + schub * 0.5;
      licht.current.scale.set(s, 1 + schub * 0.8, s);
      (licht.current.material as MeshBasicMaterial).opacity = 0.34 + schub * 0.5;
    }
  });
  const boegen = [0, 1, 2, 3, 4];
  return (
    <group position={[zone.x, hoch, zone.y]}>
      {/* Dunkle Scheibe: Hier geht es hinein. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, HUB, 0]}>
        <circleGeometry args={[zone.r * 0.97, 36]} />
        <meshBasicMaterial color="#0c0718" />
      </mesh>
      {/* Schein auf dem Boden, weit über den Rand hinaus. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, HUB * 1.5, 0]}>
        <planeGeometry args={[zone.r * 3.6, zone.r * 3.6]} />
        <meshBasicMaterial map={schein} color={farbe} transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* Der feste Ring. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} castShadow>
        <torusGeometry args={[zone.r, 0.075, 10, 40]} />
        <meshStandardMaterial color={farbe} emissive={farbe} emissiveIntensity={1.4} roughness={0.3} toneMapped={false} />
      </mesh>
      <group ref={aussen} position={[0, 0.2, 0]}>
        {boegen.map((b) => (
          <mesh key={b} rotation-x={-Math.PI / 2} rotation-z={(b * Math.PI * 2) / 5}>
            <torusGeometry args={[zone.r * 0.92, 0.04, 6, 10, 0.7]} />
            <meshBasicMaterial color={farbe} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={innen} position={[0, 0.34, 0]}>
        {boegen.map((b) => (
          <mesh key={b} rotation-x={-Math.PI / 2} rotation-z={(b * Math.PI * 2) / 5}>
            <torusGeometry args={[zone.r * 0.62, 0.035, 6, 10, 0.7]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Lichtsäule: unten hell, nach oben verlöschend. */}
      <mesh ref={licht} position={[0, 0.85, 0]}>
        <cylinderGeometry args={[zone.r * 0.86, zone.r * 0.86, 1.7, 28, 1, true]} />
        <meshBasicMaterial map={saeule} color={farbe} transparent opacity={0.34} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Strudel({ karte, zone, wirbel }: { karte: Karte; zone: ZoneStrudel; wirbel: Texture }): React.JSX.Element {
  const aussen = useRef<Mesh>(null);
  const innen = useRef<Mesh>(null);
  const hoch = bodenAn(karte, zone.x, zone.y);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (aussen.current) aussen.current.rotation.z = -t * 1.5;
    if (innen.current) innen.current.rotation.z = -t * 3.1;
  });
  return (
    <group position={[zone.x, hoch, zone.y]}>
      <mesh ref={aussen} rotation-x={-Math.PI / 2} position={[0, HUB * 1.5, 0]}>
        <circleGeometry args={[zone.r, 40]} />
        <meshBasicMaterial map={wirbel} transparent depthWrite={false} />
      </mesh>
      {/* Die Mitte dreht schneller: Der Sog wird zur Mitte hin stärker. */}
      <mesh ref={innen} rotation-x={-Math.PI / 2} position={[0, HUB * 2.5, 0]}>
        <circleGeometry args={[zone.r * 0.5, 32]} />
        <meshBasicMaterial map={wirbel} transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, HUB * 3.5, 0]}>
        <circleGeometry args={[Math.min(0.24, zone.r * 0.2), 20]} />
        <meshBasicMaterial color="#060b16" />
      </mesh>
      {/* Wirft der Strudel wieder aus, zeigt ein heller Ring, wo. */}
      {zone.ziel && (
        <mesh rotation-x={-Math.PI / 2} position={[zone.ziel.x - zone.x, bodenAn(karte, zone.ziel.x, zone.ziel.y) - hoch + HUB * 2, zone.ziel.y - zone.y]}>
          <ringGeometry args={[0.34, 0.46, 28]} />
          <meshBasicMaterial color="#a8d4ff" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Bumper, Drehkreuz
 * ----------------------------------------------------------------------- */

function Bumper({
  karte,
  zone,
  stoss,
  nr,
}: {
  karte: Karte;
  zone: ZoneBumper;
  stoss: React.MutableRefObject<Float32Array>;
  nr: number;
}): React.JSX.Element {
  const leib = useRef<Group>(null);
  const flamme = useRef<Group>(null);
  const hoch = bodenAn(karte, zone.x, zone.y);
  const r = zone.r;
  useFrame(({ clock }, delta) => {
    // Federn: Der Stoß klingt ab und schwingt dabei zweimal nach.
    stoss.current[nr] = Math.max(0, stoss.current[nr] - delta * 3.2);
    const s = stoss.current[nr];
    if (flamme.current) {
      const t = clock.elapsedTime + nr * 1.3;
      flamme.current.scale.set(1, 1 + 0.16 * Math.sin(t * 11) + 0.08 * Math.sin(t * 19), 1);
    }
    if (!leib.current) return;
    const feder = s > 0 ? Math.sin((1 - s) * Math.PI * 4) * s * 0.16 + s * 0.14 : 0;
    leib.current.scale.set(1 + feder, 1 - feder * 0.6, 1 + feder);
  });
  if (karte.kurs === 'weihnachtsmarkt') {
    // Auf dem Weihnachtsmarkt ist der Bumper eine Adventskerze (15.12.2026):
    // derselbe Halbmesser, an dem der Ball abprallt, nur rot und mit Flamme.
    return (
      <group position={[zone.x, hoch, zone.y]}>
        <group ref={leib}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[r, r, 0.9, 28]} />
            <meshStandardMaterial color="#c8282e" roughness={0.45} emissive="#4a0806" emissiveIntensity={0.4} />
          </mesh>
          {/* Goldenes Band auf Ballhöhe. */}
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[r * 1.015, r * 1.015, 0.1, 28]} />
            <Messing />
          </mesh>
          <mesh position={[0, 0.91, 0]}>
            <cylinderGeometry args={[r * 0.9, r, 0.04, 28]} />
            <meshStandardMaterial color="#e8b0a8" roughness={0.6} />
          </mesh>
          <group ref={flamme} position={[0, 0.95, 0]}>
            <mesh position={[0, 0.16, 0]}>
              <coneGeometry args={[r * 0.18, r * 0.55, 10]} />
              <meshBasicMaterial color="#ffd27a" toneMapped={false} />
            </mesh>
            <mesh position={[0, 0.16, 0]}>
              <sphereGeometry args={[r * 0.5, 12, 8]} />
              <meshBasicMaterial color="#ffa040" transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        </group>
      </group>
    );
  }
  return (
    <group position={[zone.x, hoch, zone.y]}>
      {/* Der Fuß bleibt stehen, der Leib federt. Der Leib hat genau den Halbmesser, an dem der Ball abprallt. */}
      <mesh position={[0, 0.05, 0]} receiveShadow>
        <cylinderGeometry args={[r * 1.08, r * 1.12, 0.1, 28]} />
        <meshStandardMaterial color="#5a3a1c" roughness={0.7} />
      </mesh>
      <group ref={leib}>
        <mesh position={[0, 0.32, 0]} castShadow>
          <cylinderGeometry args={[r, r, 0.46, 28]} />
          <meshStandardMaterial color="#f0a63c" roughness={0.35} emissive="#7a3d08" emissiveIntensity={0.35} />
        </mesh>
        {/* Weißer Gürtel auf Ballhöhe. */}
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[r * 1.012, r * 1.012, 0.12, 28]} />
          <meshStandardMaterial color="#fff6e0" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.55, 0]} scale={[1, 0.5, 1]} castShadow>
          <sphereGeometry args={[r * 0.98, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#ffd36b" roughness={0.3} emissive="#8a5a10" emissiveIntensity={0.4} />
        </mesh>
        <mesh position={[0, 0.55 + r * 0.49, 0]}>
          <sphereGeometry args={[Math.min(0.14, r * 0.22), 12, 8]} />
          <Messing />
        </mesh>
      </group>
    </group>
  );
}

/**
 * Stehen auf dem Weihnachtsmarkt drei oder mehr Bumper (Kerzen) im Kreis,
 * legt die Bühne einen Tannenring darunter: Dann ist es ein Adventskranz
 * (Bahn 2, „Der Adventsplatz", 15.12.2026). Reine Rechnung, damit sie
 * geprüft werden kann; die Physik kennt den Ring nicht, er liegt flach.
 */
export function adventskranz(karte: Pick<Karte, 'kurs' | 'zonen'>): { x: number; y: number; r: number } | null {
  if (karte.kurs !== 'weihnachtsmarkt') return null;
  const kerzen = karte.zonen.filter((z): z is ZoneBumper => z.art === 'bumper');
  if (kerzen.length < 3) return null;
  const x = kerzen.reduce((a, z) => a + z.x, 0) / kerzen.length;
  const y = kerzen.reduce((a, z) => a + z.y, 0) / kerzen.length;
  const abstaende = kerzen.map((z) => Math.hypot(z.x - x, z.y - y));
  const r = abstaende.reduce((a, b) => a + b, 0) / abstaende.length;
  if (r < 1 || abstaende.some((d) => Math.abs(d - r) > 0.15)) return null;
  return { x, y, r };
}

function Tannenring({ karte, kranz }: { karte: Karte; kranz: { x: number; y: number; r: number } }): React.JSX.Element {
  const hoch = bodenAn(karte, kranz.x, kranz.y);
  const beeren = Array.from({ length: 16 }, (_, i) => {
    const w = (i / 16) * Math.PI * 2 + 0.2;
    const d = kranz.r + (i % 2 === 0 ? 0.18 : -0.18);
    return [Math.cos(w) * d, Math.sin(w) * d] as const;
  });
  return (
    <group position={[kranz.x, hoch, kranz.y]}>
      {/* Flach gedrückt: Der Ball rollt darüber, ohne dass es nach Wand aussieht. */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.3]} receiveShadow>
        <torusGeometry args={[kranz.r, 0.38, 10, 48]} />
        <meshStandardMaterial color="#2a6234" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.3]}>
        <torusGeometry args={[kranz.r, 0.22, 8, 48]} />
        <meshStandardMaterial color="#3f8a46" roughness={0.9} />
      </mesh>
      {beeren.map(([bx, bz], i) => (
        <mesh key={i} position={[bx, 0.13, bz]}>
          <sphereGeometry args={[0.08, 8, 6]} />
          <meshStandardMaterial color={i % 4 === 3 ? '#f2c230' : '#c8282e'} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Drehkreuz({ karte, zone, quelle, kachel }: { karte: Karte; zone: ZoneDrehkreuz; quelle: Buehnenquelle; kachel: Kachel }): React.JSX.Element {
  const balken = useRef<Group>(null);
  const geo = useMemo(() => weltUV(new BoxGeometry(zone.laenge, 0.3, 0.36), 1 / 2), [zone.laenge]);
  useEffect(() => () => geo.dispose(), [geo]);
  const hoch = bodenAn(karte, zone.x, zone.y);
  useFrame(() => {
    if (!balken.current) return;
    /* Der Winkel kommt aus dem Takt der Physik. Der Balken liegt längs der
       lokalen X-Achse; eine Drehung um +Y dreht X nach −Z, die Bahn dreht
       (bei y nach unten) nach +Z — daher das Minus. */
    const grad = drehkreuzGrad(quelle.zustand(), zone, quelle.anteil?.() ?? 1);
    balken.current.rotation.y = (-grad * Math.PI) / 180;
  });
  return (
    <group position={[zone.x, hoch, zone.y]}>
      {/* Die Achse: ein gemauerter Stumpf mit Messingkappe. */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.3, 0.44, 16]} />
        <meshStandardMaterial color="#9a938a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.16, 14, 10]} />
        <Messing />
      </mesh>
      <group ref={balken}>
        <mesh geometry={geo} position={[0, 0.3, 0]} castShadow receiveShadow>
          <Stoff kachel={kachel} rau={0.7} />
        </mesh>
        {/* Messingkappen an beiden Enden: Daran sieht man, wie weit der Balken reicht. */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[(s * zone.laenge) / 2, 0.3, 0]} castShadow>
            <boxGeometry args={[0.14, 0.36, 0.42]} />
            <Messing />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Alle Zonen einer Bahn
 * ----------------------------------------------------------------------- */

export function Zonen({ karte, kacheln, quelle }: { karte: Karte; kacheln: Kacheln; quelle: Buehnenquelle }): React.JSX.Element {
  /* Der Stoß je Zone (Bumper federt, Portal blitzt, Sprungfeld schnellt):
     1 beim Ereignis, klingt in der Zone selbst ab. Ein Feld für alle. */
  const stoss = useRef(new Float32Array(Math.max(1, karte.zonen.length)));
  useLayoutEffect(() => {
    stoss.current = new Float32Array(Math.max(1, karte.zonen.length));
  }, [karte]);

  /* Gemaltes Eis, solange die Kachel fehlt: feine Risse und ein paar
     Luftblasen. Die Farbe kommt vom Material, das Bild ist nur Zeichnung. */
  const eisbild = useGemalt(256, 256, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    let saat = 7;
    const zufall = (): number => {
      saat = (saat * 16807) % 2147483647;
      return saat / 2147483647;
    };
    g.strokeStyle = 'rgba(120,170,205,0.55)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 16; i += 1) {
      let x = zufall() * 256;
      let y = zufall() * 256;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 4; k += 1) {
        x += (zufall() - 0.5) * 90;
        y += (zufall() - 0.5) * 90;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(160,200,230,0.5)';
    for (let i = 0; i < 40; i += 1) {
      g.beginPath();
      g.arc(zufall() * 256, zufall() * 256, 0.8 + zufall() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
  });
  eisbild.wrapS = RepeatWrapping;
  eisbild.wrapT = RepeatWrapping;

  // Der Wirbel des Strudels: dunkel zur Mitte, drei helle Arme.
  const wirbel = useGemalt(256, 256, (g) => {
    const v = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    v.addColorStop(0, 'rgba(10,18,36,0.92)');
    v.addColorStop(0.7, 'rgba(30,60,104,0.55)');
    v.addColorStop(1, 'rgba(40,70,110,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (let arm = 0; arm < 3; arm += 1) {
      g.beginPath();
      for (let i = 0; i <= 40; i += 1) {
        const f = i / 40;
        const w = (arm * Math.PI * 2) / 3 + f * 4.6;
        const r = 122 * f;
        const x = 128 + Math.cos(w) * r;
        const y = 128 + Math.sin(w) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = 'rgba(175,215,255,0.75)';
      g.lineWidth = 7;
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 2;
      g.stroke();
    }
  });
  // Weicher Schein für das Portal: ein Ring aus Licht.
  const schein = useGemalt(128, 128, (g) => {
    const v = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.42, 'rgba(255,255,255,0.75)');
    v.addColorStop(0.62, 'rgba(255,255,255,0.3)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 128, 128);
  });
  // Die Lichtsäule: unten hell, oben nichts.
  const saeule = useGemalt(4, 64, (g) => {
    const v = g.createLinearGradient(0, 64, 0, 0);
    v.addColorStop(0, 'rgba(255,255,255,1)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 4, 64);
  });

  /* Das Wasser bewegt sich: Die EINE Wasserkachel wandert langsam, eine
     zweite Lage desselben Bildes läuft schräg dagegen. Das ist ein zweites
     Texturobjekt für alle Wasserflächen zusammen (es teilt sich das Bild mit
     dem ersten), nicht eines je Fläche. */
  const wasserbild = kacheln.wasser.bild;
  const zweite = useMemo(() => {
    if (!wasserbild) return null;
    const t = wasserbild.clone();
    t.needsUpdate = true;
    return t;
  }, [wasserbild]);
  useEffect(() => () => zweite?.dispose(), [zweite]);
  const hatWasser = karte.zonen.some((z) => z.art === 'wasser');

  useFrame(({ clock }) => {
    if (hatWasser && wasserbild) {
      const t = clock.elapsedTime;
      wasserbild.offset.set((t * 0.018) % 1, (t * 0.011) % 1);
      zweite?.offset.set((-t * 0.027) % 1, (t * 0.02) % 1);
    }
    // Treffer der Physik den Zonen zuordnen: die nächste ihrer Art federt.
    const effekte = quelle.effekte;
    for (let e = 0; e < effekte.length; e += 1) {
      const ef = effekte[e];
      if (ef.art !== 'bumper' && ef.art !== 'sprung' && ef.art !== 'portal') continue;
      const art = ef.art === 'bumper' ? 'bumper' : ef.art === 'sprung' ? 'sprungfeld' : 'portal';
      let beste = -1;
      let nah = Infinity;
      for (let i = 0; i < karte.zonen.length; i += 1) {
        const zone = karte.zonen[i];
        if (zone.art !== art) continue;
        const zx = zone.art === 'sprungfeld' ? zone.x + zone.w / 2 : zone.x;
        const zy = zone.art === 'sprungfeld' ? zone.y + zone.h / 2 : zone.y;
        const d = (zx - ef.x) * (zx - ef.x) + (zy - ef.y) * (zy - ef.y);
        if (d < nah) {
          nah = d;
          beste = i;
        }
        // Beim Portal blitzt auch der Ausgang.
        if (ef.art === 'portal' && zone.art === 'portal') {
          const dz = (zone.x - ef.zielX) * (zone.x - ef.zielX) + (zone.y - ef.zielY) * (zone.y - ef.zielY);
          if (dz < 0.25 && i < stoss.current.length) stoss.current[i] = 1;
        }
      }
      if (beste >= 0 && beste < stoss.current.length) stoss.current[beste] = 1;
    }
  });

  const kranz = useMemo(() => adventskranz(karte), [karte]);
  return (
    <group>
      {kranz && <Tannenring karte={karte} kranz={kranz} />}
      {karte.zonen.map((zone, i) => {
        switch (zone.art) {
          case 'sand':
            return <Sand key={i} karte={karte} zone={zone} kachel={kacheln.sand} />;
          case 'eis':
            return <Eis key={i} karte={karte} zone={zone} kachel={kacheln.eis} gemalt={eisbild} />;
          case 'wasser':
            return <Wasser key={i} karte={karte} zone={zone} kachel={kacheln.wasser} zweite={zweite} />;
          case 'beschleuniger':
            return <Beschleuniger key={i} karte={karte} zone={zone} />;
          case 'sprungfeld':
            return <Sprungfeld key={i} karte={karte} zone={zone} stoss={stoss} nr={i} />;
          case 'portal':
            return <Portal key={i} karte={karte} zone={zone} schein={schein} saeule={saeule} stoss={stoss} nr={i} />;
          case 'strudel':
            return <Strudel key={i} karte={karte} zone={zone} wirbel={wirbel} />;
          case 'bumper':
            return <Bumper key={i} karte={karte} zone={zone} stoss={stoss} nr={i} />;
          case 'drehkreuz':
            return <Drehkreuz key={i} karte={karte} zone={zone} quelle={quelle} kachel={kacheln.bande} />;
          default:
            return null;
        }
      })}
    </group>
  );
}

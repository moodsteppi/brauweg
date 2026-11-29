/**
 * Was in der 3D-Bühne aufblitzt, schwebt und fällt: Kisten, die Wirkung der
 * Fähigkeiten, das Wetter der Loch-Effekte, Funken und Konfetti.
 *
 * **Alles hier ist Bild, nichts ist Regel.** Ob eine Kiste da ist, was ein
 * Ball hält und welcher Effekt am Loch gilt, liest die Bühne aus dem Zustand
 * (zustandslese.ts); wann es funkt, sagen die Effektereignisse der Physik
 * (`quelle.effekte`). Ein Rückspulen am Tisch kann ein Ereignis doppelt
 * liefern — dann fliegen ein paar Funken zu viel, mehr nicht.
 *
 * **Ohne Bilddateien:** Alles ist gemalt oder aus Grundkörpern, es kann also
 * nichts fehlen.
 *
 * **Leistung:** Vielfaches steht als `InstancedMesh` da (Funken, Blätter,
 * Regen, Schweif), jede Schar ein Zeichenaufruf. Im laufenden Bild wird
 * nichts angelegt — alle Zahlen liegen in festen Feldern.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BoxGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry,
} from 'three';

import type { Karte } from '../karte';
import { BALL_R, type Ball, type Partiezustand } from '../physik';
import type { Zielwissen } from './Buehne';
import type { Buehnenquelle } from './quelle';
import { useGemalt } from './stoffe';
import {
  type Zielkreis,
  bodenAn,
  bombeAn,
  kisteDa,
  kistenort,
  kistenzahl,
  lochEffekt,
  scharf,
  windAn,
  wirkung,
  zielkreis,
} from './zustandslese';

const HILF = new Object3D();
const FARBE = new Color();
const ORT: [number, number] = [0, 0];
const WIND: [number, number, number] = [0, 0, 0];

/** Leuchtfarbe je Fähigkeit — dieselbe Zuordnung wie in der Draufsicht (`PU_FARBE`), dazu die neuen. */
export const FAEHIGKEITSFARBE: Readonly<Record<string, string>> = {
  turbo: '#ffb13d',
  magnet: '#ff5d6c',
  geist: '#d9c8ff',
  schild: '#5ce1e6',
  bombe: '#ff8a3d',
  klebefeld: '#c9e265',
  tausch: '#7db7ff',
  eisblock: '#a8e4ff',
};

function farbeVon(art: string | null | undefined): string {
  return (art !== null && art !== undefined && FAEHIGKEITSFARBE[art]) || '#ffffff';
}

/* --------------------------------------------------------------------------
 * Kisten
 * ----------------------------------------------------------------------- */

/** Mehr Kisten zeigt die Bühne nicht; eine Bahn hat zwei bis drei, der alte Fun-Modus würfelt bis vier Felder. */
const KISTEN_MAX = 8;

/**
 * Die Kisten der Bahn: Sie schweben, drehen sich und fehlen, sobald jemand
 * sie eingesammelt hat — und wachsen wieder heran, wenn sie zurückkommen.
 */
export function Kisten({ karte, quelle }: { karte: Karte; quelle: Buehnenquelle }): React.JSX.Element {
  // Eine Kiste aus Latten mit Messingrahmen und einem leuchtenden Fragezeichen: auf jeder Seite dasselbe Bild.
  const bild = useGemalt(128, 128, (g) => {
    g.fillStyle = '#9a6a35';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#6f4a22';
    g.lineWidth = 3;
    for (let i = 1; i < 4; i += 1) {
      g.beginPath();
      g.moveTo(0, i * 32);
      g.lineTo(128, i * 32);
      g.stroke();
    }
    g.strokeStyle = '#e2b25a';
    g.lineWidth = 12;
    g.strokeRect(6, 6, 116, 116);
    g.fillStyle = '#f6d98a';
    for (const [x, y] of [
      [12, 12],
      [116, 12],
      [12, 116],
      [116, 116],
    ]) {
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.font = '900 84px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#5a3a12';
    g.strokeText('?', 64, 70);
    g.fillStyle = '#fff3c4';
    g.fillText('?', 64, 70);
  });
  const schein = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    v.addColorStop(0, 'rgba(255,236,170,0.9)');
    v.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  const teile = useMemo(() => {
    const kiste = new BoxGeometry(0.62, 0.62, 0.62);
    const stoff = new MeshStandardMaterial({ map: bild, roughness: 0.6, emissive: new Color('#7a5210'), emissiveIntensity: 0.55 });
    const fleck = new PlaneGeometry(1.7, 1.7);
    const fleckStoff = new MeshBasicMaterial({ map: schein, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
    return { kiste, stoff, fleck, fleckStoff };
  }, [bild, schein]);
  useEffect(
    () => () => {
      teile.kiste.dispose();
      teile.stoff.dispose();
      teile.fleck.dispose();
      teile.fleckStoff.dispose();
    },
    [teile],
  );
  const gruppen = useRef<(Group | null)[]>([]);
  const kisten = useRef<(Mesh | null)[]>([]);
  /** Wie weit jede Kiste gerade „da" ist, 0 bis 1 — sie wächst und schrumpft weich. */
  const da = useRef(new Float32Array(KISTEN_MAX));

  useFrame(({ clock }, delta) => {
    const z = quelle.zustand();
    const anzahl = Math.min(KISTEN_MAX, kistenzahl(z, karte));
    const t = clock.elapsedTime;
    const schwerelos = lochEffekt(z) === 'schwerelos';
    for (let i = 0; i < KISTEN_MAX; i += 1) {
      const gruppe = gruppen.current[i];
      const kiste = kisten.current[i];
      if (!gruppe || !kiste) continue;
      const soll = i < anzahl && kisteDa(z, karte, i) ? 1 : 0;
      const ist = da.current[i] + Math.sign(soll - da.current[i]) * Math.min(Math.abs(soll - da.current[i]), delta * 4.5);
      da.current[i] = ist;
      gruppe.visible = i < anzahl && ist > 0.01;
      if (!gruppe.visible) continue;
      kistenort(z, karte, i, ORT);
      gruppe.position.set(ORT[0], bodenAn(karte, ORT[0], ORT[1]), ORT[1]);
      // Schweben und drehen; ohne Schwerkraft schwebt sie höher und träger.
      kiste.position.y = 0.62 + Math.sin(t * (schwerelos ? 1.1 : 2.1) + i * 1.9) * (schwerelos ? 0.2 : 0.09) + (schwerelos ? 0.25 : 0);
      kiste.rotation.set(0.18, t * 1.1 + i, 0.12);
      // Beim Zurückkommen federt sie kurz über ihre Größe hinaus.
      const mass = ist < 1 ? ist * (1 + 0.25 * Math.sin(ist * Math.PI)) : 1;
      kiste.scale.setScalar(mass);
    }
  });

  return (
    <group>
      {Array.from({ length: KISTEN_MAX }, (_, i) => (
        <group
          key={i}
          ref={(g) => {
            gruppen.current[i] = g;
          }}
          visible={false}
        >
          <mesh geometry={teile.fleck} material={teile.fleckStoff} rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} />
          <mesh
            ref={(m) => {
              kisten.current[i] = m;
            }}
            geometry={teile.kiste}
            material={teile.stoff}
            castShadow
          />
        </group>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Funken, Konfetti, Ringstöße
 * ----------------------------------------------------------------------- */

const FUNKEN = 180;
const RINGE = 8;
const KONFETTI = ['#ff5d6c', '#ffd84a', '#5ce1e6', '#7dff8a', '#ffffff', '#c58bff'];

/**
 * Funken, Spritzer und Konfetti aus den Effektereignissen der Physik, dazu
 * Ringe, die sich am Boden ausbreiten (Wasser, Bumper, Bombe, Portal).
 */
export function Funkenflug({ karte, quelle, farben }: { karte: Karte; quelle: Buehnenquelle; farben: readonly string[] }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const ringe = useRef<(Mesh | null)[]>([]);
  const blatt = useMemo(() => new PlaneGeometry(1, 1), []);
  const ringGeo = useMemo(() => new RingGeometry(0.86, 1, 40), []);
  useEffect(
    () => () => {
      blatt.dispose();
      ringGeo.dispose();
    },
    [blatt, ringGeo],
  );
  const feld = useMemo(
    () => ({
      ort: new Float32Array(FUNKEN * 3),
      tempo: new Float32Array(FUNKEN * 3),
      rest: new Float32Array(FUNKEN),
      ganz: new Float32Array(FUNKEN),
      gross: new Float32Array(FUNKEN),
      dreh: new Float32Array(FUNKEN),
      // 1 = Konfetti: fällt langsam und taumelt.
      art: new Uint8Array(FUNKEN),
      naechster: 0,
      ringRest: new Float32Array(RINGE),
      ringGanz: new Float32Array(RINGE),
      ringWeite: new Float32Array(RINGE),
      naechsterRing: 0,
    }),
    [],
  );

  useLayoutEffect(() => {
    const n = netz.current;
    if (!n) return;
    HILF.position.set(0, -50, 0);
    HILF.scale.setScalar(0);
    HILF.updateMatrix();
    for (let i = 0; i < FUNKEN; i += 1) {
      n.setMatrixAt(i, HILF.matrix);
      n.setColorAt(i, FARBE.set('#ffffff'));
    }
    n.instanceMatrix.needsUpdate = true;
    if (n.instanceColor) n.instanceColor.needsUpdate = true;
  }, []);

  const funke = (x: number, y: number, z: number, farbe: string, dauer: number, tempo: number, hoch: number, konfetti: boolean): void => {
    const n = netz.current;
    if (!n) return;
    const i = feld.naechster;
    feld.naechster = (i + 1) % FUNKEN;
    const w = Math.random() * Math.PI * 2;
    const v = tempo * (0.35 + Math.random() * 0.8);
    feld.ort[i * 3] = x;
    feld.ort[i * 3 + 1] = y;
    feld.ort[i * 3 + 2] = z;
    feld.tempo[i * 3] = Math.cos(w) * v;
    feld.tempo[i * 3 + 1] = hoch * (0.55 + Math.random() * 0.7);
    feld.tempo[i * 3 + 2] = Math.sin(w) * v;
    feld.rest[i] = dauer;
    feld.ganz[i] = dauer;
    feld.gross[i] = konfetti ? 0.13 + Math.random() * 0.09 : 0.07 + Math.random() * 0.07;
    feld.dreh[i] = Math.random() * 6.28;
    feld.art[i] = konfetti ? 1 : 0;
    n.setColorAt(i, FARBE.set(farbe));
    if (n.instanceColor) n.instanceColor.needsUpdate = true;
  };
  const ring = (x: number, y: number, z: number, farbe: string, dauer: number, weite: number): void => {
    const i = feld.naechsterRing;
    feld.naechsterRing = (i + 1) % RINGE;
    const m = ringe.current[i];
    if (!m) return;
    feld.ringRest[i] = dauer;
    feld.ringGanz[i] = dauer;
    feld.ringWeite[i] = weite;
    m.position.set(x, y, z);
    (m.material as MeshBasicMaterial).color.set(farbe);
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const effekte = quelle.effekte;
    for (let k = 0; k < effekte.length; k += 1) {
      const e = effekte[k] as {
        art: string;
        sitz?: number;
        x?: number;
        y?: number;
        zielX?: number;
        zielY?: number;
        staerke?: number;
        powerup?: string;
        stoer?: string;
        faehigkeit?: string;
      };
      if (typeof e.x !== 'number' || typeof e.y !== 'number') continue;
      const x = e.x;
      const z = e.y;
      const y = bodenAn(karte, x, z) + BALL_R;
      const eigen = farben[e.sitz ?? -1] ?? '#ffffff';
      switch (e.art) {
        case 'wandtreffer': {
          const n = (e.staerke ?? 0) > 12 ? 6 : 3;
          for (let i = 0; i < n; i += 1) funke(x, y, z, '#fff6d0', 0.3, 3.2, 1.6, false);
          break;
        }
        case 'balltreffer':
          for (let i = 0; i < 5; i += 1) funke(x, y, z, eigen, 0.34, 3.6, 2, false);
          break;
        case 'bumper':
          ring(x, y - BALL_R + 0.05, z, '#ffd166', 0.36, 1.7);
          for (let i = 0; i < 8; i += 1) funke(x, y + 0.1, z, '#ffe08a', 0.4, 5, 2.4, false);
          break;
        case 'wasser':
          ring(x, y - BALL_R + 0.06, z, '#dff3ff', 0.6, 1.9);
          for (let i = 0; i < 12; i += 1) funke(x, y - 0.1, z, '#cfeaff', 0.55, 2.4, 4.6, false);
          break;
        case 'eingelocht':
          // Der einzige Effekt, der lange steht: Konfetti schießt aus dem Loch und rieselt herunter.
          ring(x, y - BALL_R + 0.05, z, eigen, 0.8, 2.6);
          for (let i = 0; i < 54; i += 1) funke(x, y + 0.2, z, i % 3 === 0 ? eigen : KONFETTI[i % KONFETTI.length], 1.9 + Math.random() * 0.8, 2.6, 7.5, true);
          break;
        case 'portal':
          ring(x, y - BALL_R + 0.05, z, '#c9a7ff', 0.42, 1.5);
          if (typeof e.zielX === 'number' && typeof e.zielY === 'number') {
            ring(e.zielX, bodenAn(karte, e.zielX, e.zielY) + 0.05, e.zielY, '#c9a7ff', 0.42, 1.5);
            for (let i = 0; i < 6; i += 1) funke(e.zielX, bodenAn(karte, e.zielX, e.zielY) + BALL_R, e.zielY, '#e6d6ff', 0.4, 2.6, 2.6, false);
          }
          break;
        case 'sprung':
          for (let i = 0; i < 7; i += 1) funke(x, y, z, '#ffffff', 0.34, 3.4, 3, false);
          break;
        case 'bombe':
          ring(x, y - BALL_R + 0.06, z, FAEHIGKEITSFARBE.bombe, 0.55, 3.6);
          ring(x, y - BALL_R + 0.08, z, '#fff1c4', 0.35, 2.2);
          for (let i = 0; i < 26; i += 1) funke(x, y, z, i % 2 === 0 ? FAEHIGKEITSFARBE.bombe : '#ffe08a', 0.6, 8, 5, false);
          break;
        case 'tausch':
          ring(x, y - BALL_R + 0.05, z, FAEHIGKEITSFARBE.tausch, 0.45, 1.6);
          if (typeof e.zielX === 'number' && typeof e.zielY === 'number') ring(e.zielX, bodenAn(karte, e.zielX, e.zielY) + 0.05, e.zielY, FAEHIGKEITSFARBE.tausch, 0.45, 1.6);
          break;
        case 'landung': {
          // Der Ball setzt nach einem Flug auf: Staub, je härter, desto mehr.
          const wucht = e.staerke ?? 0;
          ring(x, y - BALL_R + 0.04, z, '#f4ead0', 0.3, 0.8 + Math.min(1.3, wucht / 9));
          const n = Math.min(10, 3 + Math.round(wucht / 2.5));
          for (let i = 0; i < n; i += 1) funke(x, y - BALL_R + 0.08, z, '#e8dcc0', 0.32, 2.4, 1.3, false);
          break;
        }
        case 'eingefroren':
          ring(x, y - BALL_R + 0.05, z, FAEHIGKEITSFARBE.eisblock, 0.5, 1.6);
          for (let i = 0; i < 10; i += 1) funke(x, y + 0.3, z, i % 2 === 0 ? '#e6f7ff' : FAEHIGKEITSFARBE.eisblock, 0.5, 2.4, 2.2, false);
          break;
        case 'aufgetaut':
          // Das Eis bricht: Splitter fliegen in alle Richtungen.
          ring(x, y - BALL_R + 0.05, z, '#e6f7ff', 0.4, 1.8);
          for (let i = 0; i < 18; i += 1) funke(x, y + 0.1, z, i % 2 === 0 ? '#e6f7ff' : FAEHIGKEITSFARBE.eisblock, 0.6, 4.4, 4, false);
          break;
        case 'kisteWieder':
          ring(x, y - BALL_R + 0.05, z, '#ffe9a8', 0.45, 1.3);
          break;
        case 'lochstart':
        case 'lochende':
          break;
        default: {
          /* Kiste eingesammelt, Fähigkeit eingesetzt, Schild wehrt ab, alter
             Störschlag — und alles, was die Physik noch dazulernt: ein Ring
             in der Farbe der Fähigkeit, ein paar Funken. Ein Ereignis, das
             die Bühne nicht kennt, bleibt so nicht unsichtbar. */
          const farbe = farbeVon(e.faehigkeit ?? e.powerup ?? e.stoer ?? (e.art === 'schild' ? 'schild' : null));
          ring(x, y - BALL_R + 0.05, z, farbe, 0.42, 1.5);
          for (let i = 0; i < 8; i += 1) funke(x, y + 0.2, z, farbe, 0.42, 3.4, 3.2, false);
        }
      }
    }

    const n = netz.current;
    if (n) {
      let lebt = false;
      for (let i = 0; i < FUNKEN; i += 1) {
        if (feld.rest[i] <= 0) continue;
        lebt = true;
        feld.rest[i] -= dt;
        const konfetti = feld.art[i] === 1;
        // Konfetti fällt gebremst wie Papier, Funken fallen wie Steinchen.
        feld.tempo[i * 3 + 1] -= (konfetti ? 7 : 12) * dt;
        if (konfetti) {
          const bremse = 1 - Math.min(1, dt * 1.6);
          feld.tempo[i * 3] *= bremse;
          feld.tempo[i * 3 + 2] *= bremse;
          if (feld.tempo[i * 3 + 1] < -1.6) feld.tempo[i * 3 + 1] = -1.6;
        }
        feld.ort[i * 3] += feld.tempo[i * 3] * dt;
        feld.ort[i * 3 + 1] += feld.tempo[i * 3 + 1] * dt;
        feld.ort[i * 3 + 2] += feld.tempo[i * 3 + 2] * dt;
        const leben = Math.max(0, feld.rest[i] / feld.ganz[i]);
        feld.dreh[i] += dt * (konfetti ? 9 : 4);
        HILF.position.set(feld.ort[i * 3], feld.ort[i * 3 + 1], feld.ort[i * 3 + 2]);
        HILF.rotation.set(feld.dreh[i], feld.dreh[i] * 0.7, feld.dreh[i] * 1.3);
        // Zum Ende hin schrumpfen statt verblassen: Jedes Teil hat dieselbe Deckkraft, nur seine Größe ist sein eigen.
        HILF.scale.setScalar(feld.rest[i] > 0 ? feld.gross[i] * Math.min(1, leben * 3) : 0);
        HILF.updateMatrix();
        n.setMatrixAt(i, HILF.matrix);
      }
      if (lebt) n.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < RINGE; i += 1) {
      const m = ringe.current[i];
      if (!m) continue;
      if (feld.ringRest[i] <= 0) {
        m.visible = false;
        continue;
      }
      feld.ringRest[i] -= dt;
      const p = 1 - Math.max(0, feld.ringRest[i] / feld.ringGanz[i]);
      m.visible = true;
      const s = 0.2 + p * feld.ringWeite[i];
      m.scale.set(s, s, s);
      (m.material as MeshBasicMaterial).opacity = 0.85 * (1 - p);
    }
  });

  return (
    <group>
      <instancedMesh ref={netz} args={[blatt, undefined, FUNKEN]} frustumCulled={false}>
        <meshBasicMaterial side={DoubleSide} toneMapped={false} />
      </instancedMesh>
      {Array.from({ length: RINGE }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            ringe.current[i] = m;
          }}
          geometry={ringGeo}
          rotation-x={-Math.PI / 2}
          visible={false}
        >
          <meshBasicMaterial transparent opacity={0} depthWrite={false} toneMapped={false} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Wirkung am Ball: Turbo-Schweif und Magnetlinie
 * ----------------------------------------------------------------------- */

const SCHWEIF = 10;
const MAGNET = 8;
const JE_BALL = SCHWEIF + MAGNET;

/**
 * Was am Ball gerade zu sehen ist: der Turbo-Schweif (nur solange der Ball
 * rollt) und die Magnetperlen (auch schon, wenn der Magnet nur scharf
 * geschaltet ist).
 */
export function zauberAm(b: Ball | undefined): { turbo: boolean; magnet: boolean } {
  if (b === undefined || !b.dabei || b.eingelocht) return { turbo: false, magnet: false };
  const was = wirkung(b);
  return { turbo: was === 'turbo' && !b.ruht, magnet: was === 'magnet' || scharf(b) === 'magnet' };
}

/** Zeigt irgendein Ball gerade Schweif oder Perlen? Sonst braucht `Ballzauber` weder Upload noch Zeichenaufruf. */
export function zaubertJemand(z: Pick<Partiezustand, 'baelle'>, sitze: number): boolean {
  for (let s = 0; s < sitze; s += 1) {
    const { turbo, magnet } = zauberAm(z.baelle[s]);
    if (turbo || magnet) return true;
  }
  return false;
}

/**
 * Der Schweif hinter einem Turbo-Ball und die Perlenschnur vom Loch zum
 * Magnet-Ball. Was die Bälle selbst verändert (Geist, Schild, Eisblock,
 * Größe), steht bei den Bällen in `Buehne.tsx`.
 *
 * **Ohne Wirkung ruht die Schar:** Bis zum 29.11.2026 schrieb sie in jedem
 * Bild alle Matrizen (144 bei acht Sitzen), lud sie hoch und zeichnete rund
 * 20 000 Dreiecke auf Größe null — auch, wenn niemand eine Fähigkeit hatte,
 * also fast immer. Jetzt ist sie dann unsichtbar (kein Zeichenaufruf), und
 * nur der Ringspeicher des Schweifs läuft weiter, damit ein Turbo-Schweif
 * nicht mit alten Orten anfängt.
 */
export function Ballzauber({ karte, quelle, sitze }: { karte: Karte; quelle: Buehnenquelle; sitze: number }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const kugel = useMemo(() => new SphereGeometry(1, 10, 8), []);
  useEffect(() => () => kugel.dispose(), [kugel]);
  const anzahl = Math.max(1, sitze) * JE_BALL;
  /** Die letzten Orte jedes Balls, als Ringspeicher. */
  const spur = useMemo(() => ({ ort: new Float32Array(Math.max(1, sitze) * SCHWEIF * 3), kopf: new Uint8Array(Math.max(1, sitze)), zeit: 0 }), [sitze]);

  useLayoutEffect(() => {
    const n = netz.current;
    if (!n) return;
    HILF.position.set(0, -50, 0);
    HILF.scale.setScalar(0);
    HILF.updateMatrix();
    for (let i = 0; i < anzahl; i += 1) {
      n.setMatrixAt(i, HILF.matrix);
      n.setColorAt(i, FARBE.set(i % JE_BALL < SCHWEIF ? FAEHIGKEITSFARBE.turbo : FAEHIGKEITSFARBE.magnet));
    }
    n.instanceMatrix.needsUpdate = true;
    if (n.instanceColor) n.instanceColor.needsUpdate = true;
  }, [anzahl]);

  useFrame(({ clock }, delta) => {
    const n = netz.current;
    if (!n) return;
    const z = quelle.zustand();
    const t = clock.elapsedTime;
    spur.zeit += delta;
    // Alle 30 ms einen Ort merken: So ist der Schweif bei jeder Bildrate gleich lang.
    const merke = spur.zeit >= 0.03;
    if (merke) spur.zeit = 0;
    const aktiv = zaubertJemand(z, sitze);
    n.visible = aktiv;
    if (!aktiv) {
      // Nur den Schweif-Speicher weiterführen (als „kein Turbo"): Matrizen und Upload spart sich die ruhende Schar.
      if (merke) {
        for (let s = 0; s < sitze; s += 1) {
          const kopf = (spur.kopf[s] + 1) % SCHWEIF;
          spur.kopf[s] = kopf;
          spur.ort[(s * SCHWEIF + kopf) * 3 + 1] = -50;
        }
      }
      return;
    }
    const lx = karte.loch[0];
    const lz = karte.loch[1];
    const ly = bodenAn(karte, lx, lz) + 0.15;
    for (let s = 0; s < sitze; s += 1) {
      const { turbo, magnet } = zauberAm(z.baelle[s]);
      quelle.ort(s, ORT);
      const bx = ORT[0];
      const bz = ORT[1];
      const by = quelle.hoch(s) + BALL_R;
      if (merke) {
        const kopf = (spur.kopf[s] + 1) % SCHWEIF;
        spur.kopf[s] = kopf;
        const p = (s * SCHWEIF + kopf) * 3;
        spur.ort[p] = bx;
        spur.ort[p + 1] = turbo ? by : -50;
        spur.ort[p + 2] = bz;
      }
      for (let i = 0; i < SCHWEIF; i += 1) {
        // Vom jüngsten Ort zum ältesten immer kleiner.
        const p = (s * SCHWEIF + ((spur.kopf[s] - i + SCHWEIF) % SCHWEIF)) * 3;
        HILF.position.set(spur.ort[p], spur.ort[p + 1], spur.ort[p + 2]);
        HILF.scale.setScalar(turbo ? BALL_R * 0.95 * (1 - i / SCHWEIF) : 0);
        HILF.updateMatrix();
        n.setMatrixAt(s * JE_BALL + i, HILF.matrix);
      }
      // Magnet: Perlen wandern vom Ball zum Loch — auch schon, wenn er nur scharf geschaltet ist.
      for (let i = 0; i < MAGNET; i += 1) {
        const f = (i / MAGNET + t * 0.7) % 1;
        HILF.position.set(bx + (lx - bx) * f, by + (ly - by) * f + Math.sin(f * Math.PI) * 0.35, bz + (lz - bz) * f);
        HILF.scale.setScalar(magnet ? 0.03 + Math.sin(f * Math.PI) * 0.07 : 0);
        HILF.updateMatrix();
        n.setMatrixAt(s * JE_BALL + SCHWEIF + i, HILF.matrix);
      }
    }
    n.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={netz} args={[kugel, undefined, anzahl]} key={anzahl} frustumCulled={false} visible={false}>
      <meshBasicMaterial transparent opacity={0.8} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

/* --------------------------------------------------------------------------
 * Die abgelegte Bombe
 * ----------------------------------------------------------------------- */

/** Eine Bombe, die gleich zündet: eine schwarze Kugel mit glimmender Lunte. Die Druckwelle macht `Funkenflug`. */
export function Bombe({ karte, quelle }: { karte: Karte; quelle: Buehnenquelle }): React.JSX.Element {
  const gruppe = useRef<Group>(null);
  const lunte = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const g = gruppe.current;
    if (!g) return;
    const liegt = bombeAn(quelle.zustand(), ORT);
    g.visible = liegt;
    if (!liegt) return;
    g.position.set(ORT[0], bodenAn(karte, ORT[0], ORT[1]), ORT[1]);
    const puls = 1 + Math.sin(clock.elapsedTime * 18) * 0.08;
    g.scale.setScalar(puls);
    if (lunte.current) lunte.current.scale.setScalar(0.8 + Math.random() * 0.6);
  });
  return (
    <group ref={gruppe} visible={false}>
      <mesh position={[0, 0.34, 0]} castShadow>
        <sphereGeometry args={[0.34, 20, 14]} />
        <meshStandardMaterial color="#22252b" roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.07, 0.09, 0.1, 10]} />
        <meshStandardMaterial color="#8a8d93" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh ref={lunte} position={[0.05, 0.84, 0]}>
        <sphereGeometry args={[0.09, 8, 6]} />
        <meshBasicMaterial color="#ffcf5a" toneMapped={false} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Zielkreis einer gezielten Fähigkeit
 * ----------------------------------------------------------------------- */

const KREIS: Zielkreis = { x: 0, y: 0, r: 1, art: 'bombe' };

/**
 * Wo die Bombe (an alten Bahnen auch das Klebefeld) beim Loslassen
 * landet: ein Kreis am Boden, so groß wie ihr Umkreis. Steht, solange der
 * Finger beim Zielen der Fähigkeit aufliegt — die Schlagvorschau ist dann
 * aus (Buehne.tsx), denn geschlagen wird ja nicht.
 *
 * Ohne Tiefenprüfung gezeichnet: Der Kreis ist eben und liegt auf der
 * Bodenhöhe seiner Mitte; an einem Hang oder hinter einer Mauer verschwände
 * er sonst halb im Gelände — und gerade dort will man sehen, wen er trifft.
 */
export function Faehigkeitsziel({
  karte,
  quelle,
  sitz,
  ziel,
}: {
  karte: Karte;
  quelle: Buehnenquelle;
  sitz: number;
  ziel: React.MutableRefObject<Zielwissen>;
}): React.JSX.Element {
  const gruppe = useRef<Group>(null);
  const flaeche = useRef<MeshBasicMaterial>(null);
  const rand = useRef<MeshBasicMaterial>(null);
  const gefaerbt = useRef('');
  const formen = useMemo(() => ({ scheibe: new CircleGeometry(1, 48), ring: new RingGeometry(0.93, 1, 64) }), []);
  useEffect(
    () => () => {
      formen.scheibe.dispose();
      formen.ring.dispose();
    },
    [formen],
  );

  useFrame(({ clock }) => {
    const g = gruppe.current;
    if (!g) return;
    const wissen = ziel.current;
    const an = wissen.zieht && zielkreis(quelle.zustand(), karte, sitz, wissen.zieltFaehigkeit, wissen.winkel, wissen.kraft, KREIS);
    g.visible = an;
    if (!an) return;
    g.position.set(KREIS.x, bodenAn(karte, KREIS.x, KREIS.y) + 0.04, KREIS.y);
    g.scale.setScalar(KREIS.r);
    if (gefaerbt.current !== KREIS.art) {
      gefaerbt.current = KREIS.art;
      flaeche.current?.color.set(farbeVon(KREIS.art));
      rand.current?.color.set(farbeVon(KREIS.art));
    }
    if (flaeche.current) flaeche.current.opacity = 0.2 + Math.sin(clock.elapsedTime * 6) * 0.06;
  });

  return (
    <group ref={gruppe} visible={false}>
      <mesh geometry={formen.scheibe} rotation-x={-Math.PI / 2} renderOrder={6}>
        <meshBasicMaterial ref={flaeche} transparent opacity={0.2} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={formen.ring} rotation-x={-Math.PI / 2} renderOrder={7}>
        <meshBasicMaterial ref={rand} transparent opacity={0.9} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Wetter: die Loch-Effekte des Fun-Modus
 * ----------------------------------------------------------------------- */

const LUFT = 240;

/**
 * Was am Loch in der Luft liegt:
 *  - **Wind:** Blätter treiben in Windrichtung, je stärker, desto schneller.
 *  - **Regen:** Fäden fallen.
 *  - **Zeitlupe:** goldener Staub steht fast still in der Luft.
 *  - **Schwerelos:** helle Punkte steigen langsam auf.
 *
 * Riesen- und Miniball zeigt der Ball selbst (seine Größe kommt aus der
 * Physik); die Gummiwände ändern nur, wie er abprallt.
 *
 * Eine Schar für alles: Welche Teile wie groß sind und wie sie sich bewegen,
 * entscheidet die Art; liegt nichts in der Luft, wird nichts gezeichnet.
 */
export function Wetter({ karte, quelle }: { karte: Karte; quelle: Buehnenquelle }): React.JSX.Element {
  const netz = useRef<InstancedMesh>(null);
  const blatt = useMemo(() => new PlaneGeometry(1, 1), []);
  useEffect(() => () => blatt.dispose(), [blatt]);
  // Feste Zufallslagen je Teil in einem Einheitswürfel; die Art deutet sie.
  const lage = useMemo(() => {
    const feld = new Float32Array(LUFT * 4);
    let saat = 4242;
    for (let i = 0; i < feld.length; i += 1) {
      saat = (saat * 16807) % 2147483647;
      feld[i] = saat / 2147483647;
    }
    return feld;
  }, []);
  const gefaerbt = useRef('');

  useFrame(({ clock, camera }) => {
    const n = netz.current;
    if (!n) return;
    const z = quelle.zustand();
    const effekt = lochEffekt(z);
    windAn(z, karte, WIND);
    const art = effekt === 'regen' ? 'regen' : effekt === 'zeitlupe' ? 'zeitlupe' : effekt === 'schwerelos' ? 'schwerelos' : WIND[2] > 0 ? 'wind' : '';
    if (art === '') {
      n.count = 0;
      return;
    }
    const anzahl = art === 'regen' ? LUFT : art === 'wind' ? 80 : 110;
    n.count = anzahl;
    if (gefaerbt.current !== art) {
      gefaerbt.current = art;
      const palette =
        art === 'wind'
          ? ['#7dbb4a', '#a6cf5a', '#e0a53a', '#c9772e', '#8fc45a']
          : art === 'regen'
            ? ['#cfe6ff', '#e6f3ff']
            : art === 'zeitlupe'
              ? ['#ffe08a', '#fff3c4', '#ffd166']
              : ['#e6f6ff', '#c9e6ff', '#ffffff'];
      for (let i = 0; i < LUFT; i += 1) n.setColorAt(i, FARBE.set(palette[i % palette.length]));
      if (n.instanceColor) n.instanceColor.needsUpdate = true;
    }
    const t = clock.elapsedTime;
    const rand = 5;
    const breit = karte.breite + rand * 2;
    const tief = karte.hoehe + rand * 2;
    for (let i = 0; i < anzahl; i += 1) {
      const a = lage[i * 4];
      const b = lage[i * 4 + 1];
      const c = lage[i * 4 + 2];
      const d = lage[i * 4 + 3];
      let x = a * breit;
      let y = 0.4 + b * 4.6;
      let zz = c * tief;
      if (art === 'wind') {
        // Mit dem Wind über den Platz und am anderen Ende wieder herein.
        const tempo = 2.2 + WIND[2] * 6 + d * 1.5;
        x = (((x + WIND[0] * tempo * t) % breit) + breit) % breit;
        zz = (((zz + WIND[1] * tempo * t) % tief) + tief) % tief;
        y = 0.5 + b * 3.4 + Math.sin(t * (1.2 + d) + i) * 0.35;
        HILF.rotation.set(t * (2 + d * 2) + i, t * 1.3 + i * 0.7, Math.sin(t * 2 + i) * 1.2);
        HILF.scale.set(0.26, 0.14, 1);
      } else if (art === 'regen') {
        const hoch = 9;
        y = hoch - ((b * hoch + t * (13 + d * 4)) % hoch);
        // Die Fäden schauen zur Kamera, sonst sieht man die Hälfte von der Kante.
        HILF.rotation.set(0, Math.atan2(camera.position.x - (x - rand), camera.position.z - (zz - rand)), 0.08);
        HILF.scale.set(0.022, 0.5 + d * 0.3, 1);
      } else if (art === 'zeitlupe') {
        x += Math.sin(t * 0.25 + i) * 0.5;
        y = 0.4 + b * 3.6 + Math.sin(t * 0.4 + i * 1.7) * 0.25;
        HILF.quaternion.copy(camera.quaternion);
        HILF.scale.setScalar(0.05 + d * 0.06);
      } else {
        const hoch = 6;
        y = 0.2 + ((b * hoch + t * (0.35 + d * 0.5)) % hoch);
        x += Math.sin(t * 0.6 + i) * 0.3;
        HILF.quaternion.copy(camera.quaternion);
        HILF.scale.setScalar(0.06 + d * 0.07);
      }
      HILF.position.set(x - rand, y, zz - rand);
      HILF.updateMatrix();
      n.setMatrixAt(i, HILF.matrix);
    }
    n.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={netz} args={[blatt, undefined, LUFT]} frustumCulled={false}>
      <meshBasicMaterial side={DoubleSide} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

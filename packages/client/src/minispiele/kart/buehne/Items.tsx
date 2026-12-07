/**
 * Die Items auf der Bühne (Schnitt 4): Schneebälle, Ölflecken,
 * Quallenbomben, Regenwolken — und was an den Karts hängt: kreisende Bälle,
 * der Eisring als Schild und der Wirbel der Sturmflosse.
 *
 * Es gibt je Art einen festen Vorrat an Körpern, die jedes Bild auf die
 * Geschosse des Rennens gelegt werden; was übrig ist, bleibt unsichtbar.
 * So entsteht im Rennen nichts neu (CLAUDE.md „Context Lost").
 */

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, type Group, type Mesh } from 'three';

import { useGemalt } from '../../golf/neu/stoffe';
import { type Geschossart, kreiselOrte } from '../items';
import type { Rennen } from '../rennen';

const VORRAT: Record<Geschossart, number> = { schneeball: 14, oel: 10, qualle: 6, wolke: 4 };
const KARTS = 8;

function Schneeball(): React.JSX.Element {
  return (
    <mesh>
      <sphereGeometry args={[0.5, 16, 12]} />
      <meshStandardMaterial color="#fbfdff" roughness={0.65} emissive="#cfe6ff" emissiveIntensity={0.25} />
    </mesh>
  );
}

function Oelfleck({ bild }: { bild: ReturnType<typeof useGemalt> }): React.JSX.Element {
  return (
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[3.6, 3.6]} />
      <meshStandardMaterial map={bild} transparent depthWrite={false} roughness={0.15} metalness={0.4} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** Quallenbombe: rosa Glocke mit Fangarmen; `blitz` ist die Wolke beim Platzen. */
function Qualle({ blitz }: { blitz: (m: Mesh | null) => void }): React.JSX.Element {
  return (
    <group>
      <mesh position={[0, 0.5, 0]} scale={[1, 0.8, 1]}>
        <sphereGeometry args={[0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#ff8fc8" emissive="#ff4fa3" emissiveIntensity={0.45} transparent opacity={0.85} roughness={0.3} side={DoubleSide} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((n) => {
        const w = (n / 6) * Math.PI * 2;
        return (
          <mesh key={n} position={[Math.cos(w) * 0.5, 0.05, Math.sin(w) * 0.5]}>
            <cylinderGeometry args={[0.06, 0.03, 0.9, 5]} />
            <meshStandardMaterial color="#ffb8dd" emissive="#ff6fb6" emissiveIntensity={0.3} />
          </mesh>
        );
      })}
      <mesh ref={blitz} visible={false}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshBasicMaterial color="#ff7fc4" transparent opacity={0.5} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Regenwolke: drei graue Ballen, darunter fallende Tropfen, sobald sie über jemandem sitzt. */
function Wolke({ regen }: { regen: (g: Group | null) => void }): React.JSX.Element {
  return (
    <group>
      {[
        [0, 0, 0, 1.3],
        [1.1, -0.2, 0.2, 1],
        [-1.1, -0.15, -0.1, 1.05],
        [0.2, 0.5, 0, 0.9],
      ].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x!, y!, z!]}>
          <sphereGeometry args={[r!, 14, 10]} />
          <meshStandardMaterial color="#8d97a6" roughness={1} />
        </mesh>
      ))}
      <group ref={regen} visible={false}>
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={i} position={[((i * 37) % 21) / 10 - 1, -1.5, ((i * 53) % 17) / 10 - 0.8]}>
            <cylinderGeometry args={[0.035, 0.035, 0.7, 4]} />
            <meshBasicMaterial color="#9fd3ff" transparent opacity={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Items({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const koerper = useRef<Record<Geschossart, (Group | null)[]>>({ schneeball: [], oel: [], qualle: [], wolke: [] });
  const blitze = useRef<(Mesh | null)[]>([]);
  const regen = useRef<(Group | null)[]>([]);
  const kreisel = useRef<(Mesh | null)[]>([]);
  const schilde = useRef<(Mesh | null)[]>([]);
  const wirbel = useRef<(Group | null)[]>([]);
  const oel = useGemalt(128, 128, (g) => {
    // Ein unregelmäßiger, glänzender Fleck: mehrere Kreise, in der Mitte ein Regenbogenschimmer.
    g.fillStyle = 'rgba(20,16,24,0.92)';
    for (const [x, y, r] of [
      [64, 64, 40],
      [40, 52, 22],
      [88, 74, 26],
      [70, 96, 18],
      [50, 84, 16],
    ] as const) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    const v = g.createLinearGradient(40, 40, 90, 90);
    v.addColorStop(0, 'rgba(120,80,255,0.35)');
    v.addColorStop(0.5, 'rgba(60,220,200,0.3)');
    v.addColorStop(1, 'rgba(255,200,60,0.3)');
    g.fillStyle = v;
    g.beginPath();
    g.ellipse(60, 58, 22, 12, -0.5, 0, Math.PI * 2);
    g.fill();
  });

  useFrame(({ clock }) => {
    const r = rennen.current;
    const t = clock.elapsedTime;
    const benutzt: Record<Geschossart, number> = { schneeball: 0, oel: 0, qualle: 0, wolke: 0 };
    for (const g of r.geschosse) {
      const n = benutzt[g.art]++;
      const k = koerper.current[g.art][n];
      if (!k) continue;
      k.visible = true;
      k.position.set(g.x, g.y, g.z);
      if (g.art === 'qualle') {
        const blitz = blitze.current[n];
        const liegt = g.bogen && g.alter >= 0.8;
        // Liegend wackelt sie, kurz vor dem Ende schneller: Man soll sehen, dass sie gleich hochgeht.
        const tempo = g.leben < 2 ? 14 : 6;
        k.scale.set(1 + (liegt ? Math.sin(t * tempo) * 0.08 : 0), 1 - (liegt ? Math.sin(t * tempo) * 0.08 : 0), 1);
        k.children.forEach((c) => {
          if (c !== blitz) c.visible = g.platzt <= 0;
        });
        if (blitz) {
          blitz.visible = g.platzt > 0;
          blitz.scale.setScalar(4.2 * (1 - g.platzt / 0.45) + 0.5);
        }
      } else if (g.art === 'wolke') {
        const rg = regen.current[n];
        if (rg) {
          rg.visible = g.regnet;
          rg.position.y = -1.5 - ((t * 3) % 1) * 1.6;
        }
      }
    }
    (Object.keys(benutzt) as Geschossart[]).forEach((art) => {
      koerper.current[art].forEach((k, i) => {
        if (k && i >= benutzt[art]) k.visible = false;
      });
    });

    // An den Karts: kreisende Bälle, Eisring, Sturmwirbel.
    let ball = 0;
    r.fahrer.forEach((f, i) => {
      const k = f.kart;
      for (const o of kreiselOrte(f, r.zeit)) {
        const m = kreisel.current[ball++];
        if (!m) continue;
        m.visible = true;
        m.position.set(o.x, o.y, o.z);
      }
      const s = schilde.current[i];
      if (s) {
        s.visible = f.schild > 0;
        s.position.set(k.x, k.y + 0.8, k.z);
        // Kurz vor dem Ablaufen flackert er.
        const flackern = f.schild < 1.5 ? Math.sin(t * 30) > 0 : true;
        s.visible = f.schild > 0 && flackern;
        s.rotation.y = t * 1.5;
      }
      const w = wirbel.current[i];
      if (w) {
        w.visible = f.sturm > 0;
        w.position.set(k.x, k.y + 0.4, k.z);
        w.rotation.y = t * 9;
      }
    });
    for (let n = ball; n < kreisel.current.length; n += 1) {
      const m = kreisel.current[n];
      if (m) m.visible = false;
    }
  });

  return (
    <group>
      {Array.from({ length: VORRAT.schneeball }, (_, i) => (
        <group key={`s${i}`} ref={(g) => void (koerper.current.schneeball[i] = g)} visible={false}>
          <Schneeball />
        </group>
      ))}
      {Array.from({ length: VORRAT.oel }, (_, i) => (
        <group key={`o${i}`} ref={(g) => void (koerper.current.oel[i] = g)} visible={false}>
          <Oelfleck bild={oel} />
        </group>
      ))}
      {Array.from({ length: VORRAT.qualle }, (_, i) => (
        <group key={`q${i}`} ref={(g) => void (koerper.current.qualle[i] = g)} visible={false}>
          <Qualle blitz={(m) => void (blitze.current[i] = m)} />
        </group>
      ))}
      {Array.from({ length: VORRAT.wolke }, (_, i) => (
        <group key={`w${i}`} ref={(g) => void (koerper.current.wolke[i] = g)} visible={false}>
          <Wolke regen={(g) => void (regen.current[i] = g)} />
        </group>
      ))}
      {Array.from({ length: KARTS * 3 }, (_, i) => (
        <mesh key={`k${i}`} ref={(m) => void (kreisel.current[i] = m)} visible={false}>
          <sphereGeometry args={[0.45, 14, 10]} />
          <meshStandardMaterial color="#fbfdff" roughness={0.65} emissive="#cfe6ff" emissiveIntensity={0.3} />
        </mesh>
      ))}
      {Array.from({ length: KARTS }, (_, i) => (
        <mesh key={`e${i}`} ref={(m) => void (schilde.current[i] = m)} visible={false}>
          <icosahedronGeometry args={[1.9, 1]} />
          <meshStandardMaterial color="#d9f4ff" emissive="#62d0ff" emissiveIntensity={1.1} transparent opacity={0.32} roughness={0.05} metalness={0.2} flatShading depthWrite={false} />
        </mesh>
      ))}
      {Array.from({ length: KARTS }, (_, i) => (
        <group key={`f${i}`} ref={(g) => void (wirbel.current[i] = g)} visible={false}>
          {[0, 1, 2].map((n) => (
            <mesh key={n} rotation={[Math.PI / 2, 0, (n * Math.PI * 2) / 3]} position={[0, n * 0.35, 0]}>
              <torusGeometry args={[1.7 + n * 0.2, 0.09, 6, 24, Math.PI * 1.2]} />
              <meshBasicMaterial color="#7fe0ff" transparent opacity={0.75} blending={AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

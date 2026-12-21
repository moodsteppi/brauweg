/**
 * Die Items auf der Bühne (Schnitt 4): Schneebälle, Ölflecken,
 * Quallenbomben, Regenwolken, Möwen (Möwen-Klau) — und was an den Karts
 * hängt: kreisende Bälle, der Eisring als Schild, der Wirbel der
 * Sturmflosse, die Eisspur des Bauchrutschers und die Sprungfeder.
 *
 * Es gibt je Art einen festen Vorrat an Körpern, die jedes Bild auf die
 * Geschosse des Rennens gelegt werden; was übrig ist, bleibt unsichtbar.
 * So entsteht im Rennen nichts neu (CLAUDE.md „Context Lost").
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, type Group, type Mesh, type Object3D, SRGBColorSpace, type Texture, TextureLoader } from 'three';

import { useGemalt, useModelle } from '../../golf/neu/stoffe';
import { type Geschossart, kreiselOrte } from '../items';
import type { Rennen } from '../rennen';

const VORRAT: Record<Geschossart, number> = { schneeball: 14, oel: 10, qualle: 6, wolke: 4, moewe: 4 };
const KARTS = 8;

/*
 * Die 3D-Modelle (Tripo, auf Höhe 1 genormt, Fuß bei y = 0, Gesicht nach +Z).
 * Robin (07.12.): „sieht aus wie WhatsApp-Emotes … haben auch noch kein 3D".
 * Bis eine Datei da ist — oder wenn sie fehlt —, steht der alte Körper aus
 * Grundformen, damit nie ein Loch im Rennen klafft.
 */
const MODELLE = [{ modell: 'schneeball' }, { modell: 'qualle' }, { modell: 'regenwolke' }, { modell: 'eisring' }, { modell: 'moewe' }, { modell: 'feder' }] as const;

/** Eine eigene Kopie je Vorratsplatz: Ein Object3D kann nur einen Elternteil haben. Geometrie und Stoff teilen sich alle Kopien. */
function Modell({ quelle, skala, y, children }: { quelle: Object3D | undefined; skala: number; y: number; children: React.ReactNode }): React.JSX.Element {
  const eigen = useMemo(() => quelle?.clone() ?? null, [quelle]);
  return eigen ? <primitive object={eigen} scale={skala} position-y={y} /> : <>{children}</>;
}

function Schneeball({ quelle, skala = 1.05 }: { quelle: Object3D | undefined; skala?: number }): React.JSX.Element {
  return (
    <Modell quelle={quelle} skala={skala} y={-skala / 2}>
      <mesh scale={skala / 1.05}>
        <sphereGeometry args={[0.5, 16, 12]} />
        <meshStandardMaterial color="#fbfdff" roughness={0.65} emissive="#cfe6ff" emissiveIntensity={0.25} />
      </mesh>
    </Modell>
  );
}

function Oelfleck({ bild }: { bild: Texture | null }): React.JSX.Element {
  return (
    <mesh rotation-x={-Math.PI / 2}>
      <planeGeometry args={[3.6, 3.6]} />
      <meshStandardMaterial map={bild} transparent depthWrite={false} roughness={0.15} metalness={0.4} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** Quallenbombe: Körper und Platzwolke getrennt, damit beim Platzen nur der Körper verschwindet. */
function Qualle({ quelle, koerper, blitz }: { quelle: Object3D | undefined; koerper: (g: Group | null) => void; blitz: (m: Mesh | null) => void }): React.JSX.Element {
  return (
    <group>
      <group ref={koerper}>
        <Modell quelle={quelle} skala={2} y={-0.4}>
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
        </Modell>
      </group>
      <mesh ref={blitz} visible={false}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshBasicMaterial color="#ff7fc4" transparent opacity={0.5} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Regenwolke: der Körper (Modell mit eigenen Tropfen), darunter fallender Regen, sobald sie über jemandem sitzt. */
function Wolke({ quelle, regen }: { quelle: Object3D | undefined; regen: (g: Group | null) => void }): React.JSX.Element {
  return (
    <group>
      {/* Der Wolkenbauch sitzt im Modell auf 70 % der Höhe — dort lag vorher die Mitte der Ballen. */}
      <Modell quelle={quelle} skala={3.2} y={-2.2}>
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
      </Modell>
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

/** Eisring: Kristallkrone am Boden um das Kart, darüber eine schwache Blase — die Krone sagt „Eis", die Blase „Schild". */
function Eisring({ quelle }: { quelle: Object3D | undefined }): React.JSX.Element {
  return (
    <group>
      <Modell quelle={quelle} skala={1.6} y={-0.9}>
        {null}
      </Modell>
      <mesh>
        <icosahedronGeometry args={[1.9, 1]} />
        <meshStandardMaterial
          color="#d9f4ff"
          emissive="#62d0ff"
          emissiveIntensity={1.1}
          transparent
          opacity={quelle ? 0.16 : 0.32}
          roughness={0.05}
          metalness={0.2}
          flatShading
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

/** Möwen-Klau: die Möwe mit dem Päckchen in den Krallen (Tripo, 09.12.2026); ohne Datei ein Körper aus Grundformen. */
function Moewe({ quelle }: { quelle: Object3D | undefined }): React.JSX.Element {
  return (
    <Modell quelle={quelle} skala={2.4} y={-1.2}>
      <mesh scale={[0.5, 0.45, 0.9]}>
        <sphereGeometry args={[1, 14, 10]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.7} />
      </mesh>
      {[-1, 1].map((seite) => (
        <mesh key={seite} position={[seite * 1.1, 0.15, 0]} rotation={[0, 0, seite * 0.25]} scale={[1.2, 0.08, 0.45]}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#9aa1ab" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 0.05, 0.95]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.14, 0.45, 8]} />
        <meshStandardMaterial color="#f39a1e" />
      </mesh>
    </Modell>
  );
}

/** Sprungfeder: kurz unter dem Kart, gestreckt im Absprung. */
function Feder({ quelle }: { quelle: Object3D | undefined }): React.JSX.Element {
  return (
    <Modell quelle={quelle} skala={1.4} y={0}>
      <mesh position={[0, 0.6, 0]}>
        <torusKnotGeometry args={[0.35, 0.08, 48, 6, 1, 6]} />
        <meshStandardMaterial color="#d8302a" metalness={0.4} roughness={0.3} />
      </mesh>
    </Modell>
  );
}

export function Items({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const koerper = useRef<Record<Geschossart, (Group | null)[]>>({ schneeball: [], oel: [], qualle: [], wolke: [], moewe: [] });
  const quallen = useRef<(Group | null)[]>([]);
  const blitze = useRef<(Mesh | null)[]>([]);
  const regen = useRef<(Group | null)[]>([]);
  const kreisel = useRef<(Group | null)[]>([]);
  const schilde = useRef<(Group | null)[]>([]);
  const wirbel = useRef<(Group | null)[]>([]);
  const spuren = useRef<(Group | null)[]>([]);
  const federn = useRef<(Group | null)[]>([]);
  const { modelle } = useModelle(MODELLE, '/kart/items');
  // Gemalte Pfütze von oben; bis sie geladen ist (oder wenn sie fehlt), der gezeichnete Fleck.
  // TextureLoader im Effekt statt useTexture: In der Leinwand darf nichts anhalten (CLAUDE.md).
  const [pfuetze, setPfuetze] = useState<Texture | null>(null);
  useEffect(() => {
    let weg = false;
    let geladen: Texture | null = null;
    new TextureLoader().load('/kart/items/oel-boden.webp', (t) => {
      t.colorSpace = SRGBColorSpace;
      geladen = t;
      if (weg) t.dispose();
      else setPfuetze(t);
    });
    return () => {
      weg = true;
      geladen?.dispose();
    };
  }, []);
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

  useFrame(({ clock, camera }) => {
    const r = rennen.current;
    const t = clock.elapsedTime;
    const benutzt: Record<Geschossart, number> = { schneeball: 0, oel: 0, qualle: 0, wolke: 0, moewe: 0 };
    for (const g of r.geschosse) {
      const n = benutzt[g.art]++;
      const k = koerper.current[g.art][n];
      if (!k) continue;
      k.visible = true;
      k.position.set(g.x, g.y, g.z);
      // Qualle und Wolke haben ein Gesicht: Sie schauen immer zur Kamera, sonst sieht man nur Hinterköpfe.
      const zurKamera = Math.atan2(camera.position.x - g.x, camera.position.z - g.z);
      if (g.art === 'schneeball') {
        // Der Ball rollt in der Luft — ein stehender Klumpen sähe aus wie ein Standbild.
        k.rotation.set(t * 9 + n, t * 3, 0);
      } else if (g.art === 'qualle') {
        const blitz = blitze.current[n];
        const liegt = g.bogen && g.alter >= 0.8;
        // Liegend wackelt sie, kurz vor dem Ende schneller: Man soll sehen, dass sie gleich hochgeht.
        const tempo = g.leben < 2 ? 14 : 6;
        k.scale.set(1 + (liegt ? Math.sin(t * tempo) * 0.08 : 0), 1 - (liegt ? Math.sin(t * tempo) * 0.08 : 0), 1);
        k.rotation.set(liegt ? 0 : Math.sin(t * 10) * 0.25, zurKamera, 0);
        // Nur der Körper verschwindet beim Platzen; früher hing die Platzwolke mit am selben Schalter und blieb unsichtbar.
        const leib = quallen.current[n];
        if (leib) leib.visible = g.platzt <= 0;
        if (blitz) {
          blitz.visible = g.platzt > 0;
          blitz.scale.setScalar(4.2 * (1 - g.platzt / 0.45) + 0.5);
        }
      } else if (g.art === 'moewe') {
        // Das Modell schaut nach +Z; die Flugrichtung liegt in x/z als Winkel `rich`. Dazu Flügelschlag-Schaukeln.
        k.rotation.set(0, Math.PI / 2 - g.rich, Math.sin(t * 14 + n) * 0.22);
        k.position.y += Math.sin(t * 14 + n) * 0.15;
      } else if (g.art === 'wolke') {
        k.rotation.y = zurKamera;
        // Sie schwebt leicht — und zittert grimmig, solange sie über jemandem regnet.
        k.position.y += Math.sin(t * 2 + n) * 0.18;
        if (g.regnet) k.position.x += Math.sin(t * 40) * 0.05;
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
        m.rotation.set(t * 7 + ball, t * 2, 0);
      }
      const s = schilde.current[i];
      if (s) {
        s.visible = f.schild > 0;
        s.position.set(k.x, k.y + 0.8, k.z);
        // Kurz vor dem Ablaufen flackert er.
        const flackern = f.schild < 1.5 ? Math.sin(t * 30) > 0 : true;
        s.visible = f.schild > 0 && flackern;
        s.rotation.y = t * 1.5;
        s.scale.setScalar(1 + Math.sin(t * 5) * 0.03);
      }
      const w = wirbel.current[i];
      if (w) {
        w.visible = f.sturm > 0;
        w.position.set(k.x, k.y + 0.4, k.z);
        w.rotation.y = t * 9;
      }
      // Bauchrutscher: eine glitzernde Eisspur hinter dem Kart, flackernd, damit sie nach Tempo aussieht.
      const sp = spuren.current[i];
      if (sp) {
        sp.visible = f.rutsch > 0;
        if (sp.visible) {
          sp.position.set(k.x, k.boden + 0.06, k.z);
          sp.rotation.y = Math.PI / 2 - k.fahrt;
          sp.scale.set(1, 1, 0.85 + Math.sin(t * 40) * 0.15);
        }
      }
      // Sprungfeder: steht unter dem Kart und streckt sich im Absprung (federBild läuft von 0,5 auf 0).
      const fe = federn.current[i];
      if (fe) {
        fe.visible = f.federBild > 0;
        if (fe.visible) {
          const p = 1 - f.federBild / 0.5;
          fe.position.set(k.x, k.boden, k.z);
          fe.scale.set(1, 0.5 + Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5) * 1.3, 1);
          fe.rotation.y = -k.fahrt;
        }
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
          <Schneeball quelle={modelle.schneeball} />
        </group>
      ))}
      {Array.from({ length: VORRAT.oel }, (_, i) => (
        <group key={`o${i}`} ref={(g) => void (koerper.current.oel[i] = g)} visible={false}>
          <Oelfleck bild={pfuetze ?? oel} />
        </group>
      ))}
      {Array.from({ length: VORRAT.qualle }, (_, i) => (
        <group key={`q${i}`} ref={(g) => void (koerper.current.qualle[i] = g)} visible={false}>
          <Qualle quelle={modelle.qualle} koerper={(g) => void (quallen.current[i] = g)} blitz={(m) => void (blitze.current[i] = m)} />
        </group>
      ))}
      {Array.from({ length: VORRAT.moewe }, (_, i) => (
        <group key={`m${i}`} ref={(g) => void (koerper.current.moewe[i] = g)} visible={false}>
          <Moewe quelle={modelle.moewe} />
        </group>
      ))}
      {Array.from({ length: KARTS }, (_, i) => (
        <group key={`sp${i}`} ref={(g) => void (spuren.current[i] = g)} visible={false}>
          {[-0.7, 0, 0.7].map((x, n) => (
            <mesh key={n} rotation-x={-Math.PI / 2} position={[x, 0, -3.2 - n * 0.4]}>
              <planeGeometry args={[0.35, 5 - n]} />
              <meshBasicMaterial color={n === 1 ? '#cdf3ff' : '#6fcfff'} transparent opacity={0.5} blending={AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {Array.from({ length: KARTS }, (_, i) => (
        <group key={`fe${i}`} ref={(g) => void (federn.current[i] = g)} visible={false}>
          <Feder quelle={modelle.feder} />
        </group>
      ))}
      {Array.from({ length: VORRAT.wolke }, (_, i) => (
        <group key={`w${i}`} ref={(g) => void (koerper.current.wolke[i] = g)} visible={false}>
          <Wolke quelle={modelle.regenwolke} regen={(g) => void (regen.current[i] = g)} />
        </group>
      ))}
      {Array.from({ length: KARTS * 3 }, (_, i) => (
        <group key={`k${i}`} ref={(g) => void (kreisel.current[i] = g)} visible={false}>
          <Schneeball quelle={modelle.schneeball} skala={0.95} />
        </group>
      ))}
      {Array.from({ length: KARTS }, (_, i) => (
        <group key={`e${i}`} ref={(g) => void (schilde.current[i] = g)} visible={false}>
          <Eisring quelle={modelle.eisring} />
        </group>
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

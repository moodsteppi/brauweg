/**
 * BroLegends: die 3D-Bühne (Tom, 08.12.2026).
 *
 * Hochkant von schräg oben, die eigene Basis immer unten: Für Team 1 steht
 * die Kamera auf der anderen Seite. Die Bühne liest die Welt nur — gerechnet
 * wird im Kern (`kern/welt.ts`), gezielt im Bildschirm (`Spielbild.tsx`).
 */

import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { NeutralToneMapping, Vector3 } from 'three';

import { HALB_X } from './kern/karte';
import type { Welt } from './kern/welt';
import { Balken, Bauten, Monsterschar, Pinguine } from './buehne/Einheiten';
import { Begleiter } from './buehne/Begleiter';
import { Vasallen } from './buehne/Vasallen';
import { Grund } from './buehne/Grund';
import { Himmel, Licht } from './buehne/Himmel';
import { Kulisse } from './buehne/Kulisse';
import { Nebel, Wachposten } from './buehne/Sicht';
import { setzeZuschauer } from './buehne/sichtbar';
import { Ansagen } from './buehne/Ansagen';
import { Funken } from './buehne/Funken';
import { bebenJetzt } from './buehne/vorrat';
import { Ereignisse, Felder, Geschosse, Kombomarken, Mauern, Seelenstrahlen, Zielzeichen } from './buehne/Wirkungen';
import { Zauber } from './buehne/Zauber';
import { Zustandsschilder } from './buehne/Zustandsschilder';
import type { Mausbefehl, Zielhilfe } from './zielhilfe';

type WeltRef = React.RefObject<Welt>;

const blick = new Vector3();
const ort = new Vector3();
/** So weit folgt die Kamera dem Pinguin zur Seite (m): bis 6 m vor den Rand des Felds. Bis zum 18.12.2026 waren es 19 von 25 m. */
const KAMERA_X = HALB_X - 6;

/** Die Kamera folgt dem eigenen Pinguin, weich, und schaut ein Stück voraus in Richtung Gegner. */
function Kamera({ welt, ich }: { welt: WeltRef; ich: number }): null {
  const kamera = useThree((s) => s.camera);
  const groesse = useThree((s) => s.size);
  const erst = useRef(true);
  const dom = useThree((s) => s.gl.domElement);
  // Mausrad (Rechner): näher heran oder weiter weg. 1 ist die gewohnte Entfernung.
  const zoom = useRef(1);
  const zoomJetzt = useRef(1);
  useEffect(() => {
    const rad = (e: WheelEvent): void => {
      e.preventDefault();
      zoom.current = Math.max(0.6, Math.min(1.2, zoom.current * Math.exp(e.deltaY * 0.0012)));
    };
    dom.addEventListener('wheel', rad, { passive: false });
    return () => dom.removeEventListener('wheel', rad);
  }, [dom]);
  useFrame((_, dt) => {
    const h = welt.current.helden[ich]!;
    const vor = h.team === 0 ? 1 : -1;
    // Im Querformat (Rechner) näher heran: Dort ist das Bild breit genug.
    const hochkant = groesse.height > groesse.width;
    zoomJetzt.current += (zoom.current - zoomJetzt.current) * Math.min(1, dt * 10);
    const hoch = (hochkant ? 30 : 22) * zoomJetzt.current;
    const zurueck = (hochkant ? 15 : 13) * zoomJetzt.current;
    // Seitlich folgt sie nur bis kurz vor den Rand: Wer im Außendschungel am Ufer steht, soll nicht das halbe Bild voll Meer haben.
    const x = Math.max(-KAMERA_X, Math.min(KAMERA_X, h.x));
    ort.set(x, hoch, h.z - vor * zurueck);
    blick.set(x, 0, h.z + vor * (hochkant ? 5 : 2));
    if (erst.current) {
      kamera.position.copy(ort);
      erst.current = false;
    } else kamera.position.lerp(ort, Math.min(1, dt * 6));
    kamera.up.set(0, 1, 0);
    kamera.lookAt(blick.x + (kamera.position.x - ort.x), 0, blick.z + (kamera.position.z - ort.z));
    // Beben (Riesenbrocken, Lawine): Die Kamera zittert kurz; das Nachführen zieht sie von selbst zurück.
    const beben = bebenJetzt(dt);
    if (beben > 0) {
      kamera.position.x += (Math.random() - 0.5) * beben;
      kamera.position.y += (Math.random() - 0.5) * beben;
    }
  });
  return null;
}

/**
 * Wo der Mauszeiger auf den Boden trifft — in jedem Bild neu gerechnet, denn die Kamera fährt mit dem Pinguin
 * mit, auch wenn die Maus still liegt. Der Bildschirm zielt damit (Q, E, R) und lenkt bei gehaltener rechter Taste.
 */
function Mauszeiger({ maus }: { maus: React.RefObject<Mausbefehl> }): null {
  const strahl = useThree((s) => s.raycaster);
  const kamera = useThree((s) => s.camera);
  const zeiger = useThree((s) => s.pointer);
  const dom = useThree((s) => s.gl.domElement);
  useEffect(() => {
    const bewegt = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse') maus.current.da = true;
    };
    dom.addEventListener('pointermove', bewegt);
    return () => dom.removeEventListener('pointermove', bewegt);
  }, [dom, maus]);
  useFrame(() => {
    const m = maus.current;
    if (!m.da) return;
    strahl.setFromCamera(zeiger, kamera);
    const r = strahl.ray;
    if (r.direction.y > -1e-4) return;
    const t = -r.origin.y / r.direction.y;
    m.mx = r.origin.x + r.direction.x * t;
    m.mz = r.origin.z + r.direction.z * t;
  }, -2);
  return null;
}

/** Meldet einmal, sobald das erste Bild gezeichnet ist — vorher bleibt „Bereit“ gesperrt. */
function Geladen({ onGeladen }: { onGeladen?: () => void }): null {
  const gemeldet = useRef(false);
  useFrame(() => {
    if (gemeldet.current) return;
    gemeldet.current = true;
    onGeladen?.();
  });
  return null;
}

export function Buehne({
  welt,
  ich,
  zielhilfe,
  maus,
  onBoden,
  onGeladen,
}: {
  welt: WeltRef;
  ich: number;
  zielhilfe: React.RefObject<Zielhilfe>;
  maus: React.RefObject<Mausbefehl>;
  onBoden: (x: number, z: number, taste: number, maus: boolean) => void;
  onGeladen?: () => void;
}): React.JSX.Element {
  // Für wen gezeichnet wird: Gegner außer Sicht bleiben unsichtbar (buehne/sichtbar.ts).
  setzeZuschauer(ich % 2);
  return (
    <Canvas
      // Ohne Schatten und mit dpr höchstens 1,5: Die Bühne soll auf dem Handy 60 Bilder halten (wie Kart, G6).
      dpr={[1, 1.5]}
      camera={{ fov: 60, near: 0.5, far: 300, position: [0, 30, -60] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
    >
      {/* Himmel, Dunst und Licht: Polarnacht über dem Eis (buehne/Himmel.tsx). Der Boden mischt gekachelte Bilder
          nach dem Kartenbild und trägt Runensiegel und Basisplatten (buehne/Grund.tsx). */}
      <Himmel />
      <Licht />
      <Kamera welt={welt} ich={ich} />
      <Mauszeiger maus={maus} />
      <Grund onBoden={onBoden} />
      <Kulisse />
      <Bauten welt={welt} />
      <Vasallen welt={welt} />
      <Begleiter welt={welt} />
      <Monsterschar welt={welt} />
      <Pinguine welt={welt} ich={ich} />
      <Felder welt={welt} />
      <Nebel welt={welt} />
      <Mauern welt={welt} />
      <Seelenstrahlen welt={welt} />
      <Wachposten welt={welt} />
      <Kombomarken welt={welt} />
      <Geschosse welt={welt} />
      <Zielzeichen welt={welt} ich={ich} zielhilfe={zielhilfe} maus={maus} />
      <Ereignisse welt={welt} ich={ich} />
      <Ansagen welt={welt} />
      <Zauber welt={welt} ich={ich} />
      <Funken welt={welt} />
      <Balken welt={welt} ich={ich} />
      <Zustandsschilder welt={welt} />
      <Geladen onGeladen={onGeladen} />
    </Canvas>
  );
}

/**
 * Die 3D-Bühne des Pinguin-Kartrennens (Strecke 2.0, 06.12.2026).
 *
 * **Golf-Welten wiederverwenden** (Robin, 06.12.2026: Strecken in den
 * Golf-Welten): Kacheln, Panorama, Licht und Modelle kommen aus
 * `golf/neu/kurse3d.ts` und `stoffe.tsx`. Neu gebaut ist, was es dort nicht
 * gibt — die Teile stehen unter `buehne/`:
 *
 * - `Strassenbau` — Fahrbahn je Belag, Tunnel, Wehrgang, Brücken, Wasser,
 *   Startbogen, Turbofelder, Schanzen, Aufwind
 * - `Deko` — Stroh, Häuserzeile, Burgmauer, Türme, Bäume (als Scharen)
 * - `Weide`, `Festschmuck`, `Rand` — Kuhweide, Wimpel und Fahnen, Blumenbüsche und Feldzaun
 * - `Bewegtes` — Item-Würfel, Fallgitter, Fässer, Heuwagen
 * - `Items` — Schneebälle, Ölflecken, Quallen, Wolken, Schild, Wirbel
 * - `Karts` — Karts, Fahrer, Funken, Gleitschirm, Rettungsmöwe
 * - `Kamera` — Kamera und fester Takt (1/60 s, höchstens sechs Nachholschritte)
 *
 * **Eine Leinwand, Scharen statt Kopien** (CLAUDE.md, „Context Lost").
 */

import { useEffect, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping } from 'three';

import { Hindernisse, Wuerfel } from './buehne/Bewegtes';
import { Deko } from './buehne/Deko';
import { Festschmuck } from './buehne/Festschmuck';
import { Glanzlicht, LOOK } from './buehne/Glanzlicht';
import { type Anzeigestand, KURS, type Steuerung } from './buehne/gemeinsam';
import { Himmel, Wolken } from './buehne/Himmel';
import { Items } from './buehne/Items';
import { Rand } from './buehne/Rand';
import { Kamera, Takt } from './buehne/Kamera';
import { Karts, useFigur } from './buehne/Karts';
import { Strassenbau } from './buehne/Strassenbau';
import { WeideDeko } from './buehne/Weide';
import { KartKlang } from './klang';
import type { Rennen } from './rennen';

export type { Anzeigestand, Steuerung };

/** Hängt den Kartklang an das Bild: liest das Rennen, spielt Änderungen, räumt beim Verlassen auf. */
function Klang({ rennen, laeuft }: { rennen: React.RefObject<Rennen>; laeuft: boolean }): null {
  const wache = useMemo(() => new KartKlang(), []);
  useEffect(() => {
    const sicht = (): void => wache.pause(document.hidden);
    document.addEventListener('visibilitychange', sicht);
    return () => {
      document.removeEventListener('visibilitychange', sicht);
      wache.beenden();
    };
  }, [wache]);
  useFrame(() => wache.takt(rennen.current, laeuft));
  return null;
}

/**
 * Goldeneres Licht als beim Golf-Burghof (Vergleich mit dem Konzeptbild,
 * 06.12.2026): Dort liegt warmes Nachmittagslicht auf Stein und Wiese, bei
 * uns wirkte alles kühl-mittäglich. Nur die Farben, die Stärken bleiben die
 * des Kurses — Golf behält sein Licht.
 */
const WARM = { sonne: '#ffd9a0', umgebung: '#fff0d8', halbkugel: '#ffe9c8' } as const;

export function KartBuehne({
  rennen,
  steuerung,
  onStand,
  laeuft,
}: {
  rennen: React.RefObject<Rennen>;
  steuerung: React.RefObject<Steuerung>;
  onStand: (s: Anzeigestand) => void;
  laeuft: boolean;
}): React.JSX.Element {
  const strecke = rennen.current.strecke;
  const figur = useFigur();
  const mitte = useMemo<[number, number]>(() => {
    let x = 0;
    let z = 0;
    for (const p of strecke.proben) {
      x += p.x;
      z += p.z;
    }
    return [x / strecke.proben.length, z / strecke.proben.length];
  }, [strecke]);
  const licht = KURS.licht;
  return (
    <Canvas
      shadows={LOOK ? 'soft' : false}
      dpr={[1, 1.75]}
      camera={{ fov: 70, near: 0.3, far: 1000, position: [0, 5, 10] }}
      gl={{ antialias: true, powerPreference: 'high-performance', ...(LOOK ? { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.92 } : {}) }}
    >
      <color attach="background" args={[licht.himmelOben]} />
      <fog attach="fog" args={[LOOK ? '#e9c9a0' : licht.dunst, LOOK ? 110 : 90, 420]} />
      {LOOK ? (
        <Glanzlicht rennen={rennen} />
      ) : (
        <>
          <hemisphereLight args={[WARM.halbkugel, licht.halbkugel.unten, licht.halbkugel.staerke + 0.25]} />
          <ambientLight color={WARM.umgebung} intensity={licht.umgebung.staerke} />
          <directionalLight color={WARM.sonne} intensity={licht.sonne.staerke + 0.2} position={licht.sonne.von as [number, number, number]} />
        </>
      )}
      <Himmel mitte={mitte} />
      <Wolken mitte={mitte} />
      <Strassenbau strecke={strecke} />
      <Deko strecke={strecke} />
      <WeideDeko strecke={strecke} />
      <Festschmuck strecke={strecke} />
      <Rand strecke={strecke} />
      <Wuerfel rennen={rennen} />
      <Hindernisse rennen={rennen} />
      <Items rennen={rennen} />
      <Karts rennen={rennen} figur={figur} />
      <Kamera rennen={rennen} laeuft={laeuft} />
      <Takt rennen={rennen} steuerung={steuerung} onStand={onStand} laeuft={laeuft} />
      {/* Nach dem Takt, damit der Klang den frisch gerechneten Stand liest. */}
      <Klang rennen={rennen} laeuft={laeuft} />
    </Canvas>
  );
}

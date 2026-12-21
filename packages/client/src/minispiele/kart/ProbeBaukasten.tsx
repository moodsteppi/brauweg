/**
 * Prüfseite des Kart-Baukastens: `/probe/kart-baukasten` (Robin, 09.12.2026:
 * „alle Szenarien durchbauen mit den Skins“).
 *
 * Zeigt jede Karosserie mit jedem Reifensatz in einem Raster, gefahren vom
 * gewählten Skin, mit offenem Gleiter. So sieht man auf einem Bild, ob ein Rad
 * in der Luft hängt, ein Kopf durchs Lenkrad ragt oder ein Gleiter im Fahrer
 * steckt — für jede Kombination, nicht nur für die, die man gerade wählt.
 *
 *   ?skin=kuh        Fahrer (Standard: basis); ?skin=alle zeigt je Zeile einen anderen
 *   ?gleiter=moewe   alle mit diesem Gleiter (Standard: je Spalte ein anderer)
 *   ?seite           Kamera genau von der Seite (Bodenkontakt der Räder)
 *   ?zu              Gleiter zu (Sitz und Lenkrad unverdeckt)
 *   ?zeile=2         nur eine Karosserie, dafür groß (0 = Holzflitzer)
 *   ?bild=goldfisch  ein einzelnes Teil vor durchsichtigem Grund (Vorlage der Teile-Bilder für Shop und Wahl)
 *   ?dreh=3          Karts um die Hochachse drehen (Bogenmaß; 3 ≈ von hinten wie im Rennen)
 *   ?skins           Spalten sind die Skins statt der Reifen (Karosserie × Skin, Standardreifen)
 */

import { Canvas } from '@react-three/fiber';
import { useMemo } from 'react';
import { NeutralToneMapping } from 'three';

import { STANDARD_WAHL, type Teil, TEILGRUPPEN, type Teilwahl, teileDer, teilMit } from './baukasten';

const teilVon = (id: string): Teil | undefined => TEILGRUPPEN.map((g) => teilMit(g, id)).find((t) => t !== undefined);
import { FAHRER_SKINS, Gleiter, KartStand, useFigur, useKartVorlage } from './buehne/Karts';
import { teilDatei, useTeilvorlagen } from './buehne/bausatz';

const PARAM = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const ZEILE = PARAM.get('zeile');
const KARTS = ZEILE === null ? teileDer('kart') : teileDer('kart').filter((_, i) => i === Number(ZEILE));
const REIFEN = teileDer('reifen');
/** `?skins`: je Spalte ein Skin — der Sitz hängt an Karosserie und Figur, nicht an Reifen oder Gleiter. */
const SKIN_SPALTEN = PARAM.has('skins');
const SPALTEN = SKIN_SPALTEN ? FAHRER_SKINS.length : REIFEN.length;
const GLEITER = teileDer('gleiter');
const ABSTAND_X = 4.4;
const ABSTAND_Z = 5.2;

function wahlAn(zeile: number, spalte: number): Teilwahl {
  const g = PARAM.get('gleiter');
  if (SKIN_SPALTEN) return { kart: KARTS[zeile]!.id, reifen: 'standard', gleiter: g ?? 'schirm' };
  return { kart: KARTS[zeile]!.id, reifen: REIFEN[spalte]!.id, gleiter: g ?? GLEITER[spalte % GLEITER.length]!.id };
}

function skinAn(zeile: number, spalte: number): string {
  if (SKIN_SPALTEN) return FAHRER_SKINS[spalte]!;
  const s = PARAM.get('skin') ?? 'basis';
  // Bei einer einzelnen Zeile wechselt der Skin je Spalte, sonst je Zeile.
  return s === 'alle' ? FAHRER_SKINS[(ZEILE === null ? zeile : spalte + Number(ZEILE)) % FAHRER_SKINS.length]! : s;
}

function Raster(): React.JSX.Element {
  const figur = useFigur();
  const spalten = Array.from({ length: SPALTEN }, (_, i) => i);
  const wahlen = KARTS.flatMap((_, z) => spalten.map((s) => wahlAn(z, s)));
  const vorlagen = useTeilvorlagen(wahlen);
  const seite = PARAM.has('seite');
  return (
    <>
      {KARTS.map((_, z) =>
        spalten.map((s) => (
          <group key={`${z}-${s}`} position={[(s - (SPALTEN - 1) / 2) * ABSTAND_X, 0, (z - (KARTS.length - 1) / 2) * ABSTAND_Z]}>
            <KartStand wahl={wahlAn(z, s)} skin={skinAn(z, s)} figur={figur} vorlagen={vorlagen} gleiterAuf={!PARAM.has('zu')} richtung={seite ? 0 : Number(PARAM.get('dreh') ?? -0.6)} />
            {/* Bodenlinie: Hier müssen alle Räder aufsetzen. */}
            <mesh position={[0, -0.01, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[3.6, 3]} />
              <meshStandardMaterial color="#c9b99a" />
            </mesh>
          </group>
        )),
      )}
    </>
  );
}

const BILD = PARAM.get('bild');

/** Ein Teil allein: Karosserie mit Standardrädern, ein Rad, ein Gleiter. */
function TeilBild({ id }: { id: string }): React.JSX.Element | null {
  const teil = teilVon(id);
  const wahl: Teilwahl = teil ? { ...STANDARD_WAHL, [teil.gruppe]: id } : STANDARD_WAHL;
  const vorlagen = useTeilvorlagen([wahl]);
  const holz = useKartVorlage();
  const datei = teilDatei(id);
  const rad = useMemo(() => {
    if (teil?.gruppe !== 'reifen') return null;
    const v = datei ? vorlagen.get(datei) : holz?.getObjectByName('rad_hr');
    if (!v) return null;
    const k = v.clone(true);
    k.position.set(0, 0, 0);
    return k;
  }, [teil, datei, vorlagen, holz]);
  if (!teil) return null;
  if (teil.gruppe === 'kart') return <KartStand wahl={wahl} skin="basis" figur={null} vorlagen={vorlagen} richtung={-0.65} ohneFahrer />;
  if (teil.gruppe === 'gleiter')
    return (
      <group position={[0, -2.3, 0]} rotation-y={Math.PI - 0.5}>
        <Gleiter id={id} farbe="#3d9a4a" vorlagen={vorlagen} />
      </group>
    );
  // Rad: Felge (+z) schräg zur Kamera; Messingräder haben Radius 0,474 statt 1.
  return rad ? <primitive object={rad} scale={datei ? 1 : 1 / 0.474} rotation-y={0.6} position={[0, 0, 0]} /> : null;
}

export function ProbeBaukasten(): React.JSX.Element {
  if (BILD) {
    const gruppe = teilVon(BILD)?.gruppe;
    const kamera = gruppe === 'kart' ? { fov: 30, position: [3.6, 3.2, 6] as [number, number, number] } : gruppe === 'reifen' ? { fov: 30, position: [0, 1.2, 5.2] as [number, number, number] } : { fov: 30, position: [3, 7.5, 7.5] as [number, number, number] };
    return (
      <div style={{ position: 'fixed', left: 0, top: 0, width: 512, height: 512, background: '#8fb6d9' }}>
        <Canvas
          dpr={1}
          gl={{ antialias: true, toneMapping: NeutralToneMapping, preserveDrawingBuffer: true, alpha: true }}
          camera={{ ...kamera, near: 0.1, far: 100 }}
          onCreated={({ camera, gl }) => {
            gl.setClearColor(0x000000, 0);
            camera.lookAt(0, gruppe === 'kart' ? 0.6 : 0, 0);
          }}
        >
          <hemisphereLight args={['#ffffff', '#8a7a5a', 1.3]} />
          <directionalLight position={[6, 10, 8]} intensity={2.4} />
          <TeilBild id={BILD} />
        </Canvas>
      </div>
    );
  }
  const seite = PARAM.has('seite');
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#8fb6d9' }}>
      <Canvas
        dpr={[1, 2]}
        // preserveDrawingBuffer: damit sich das Bild als PNG abgreifen lässt (Prüfbilder für Robin).
        gl={{ antialias: true, toneMapping: NeutralToneMapping, preserveDrawingBuffer: true }}
        camera={
          seite
            ? { fov: 30, position: [0, 1.2, ZEILE === null ? 62 : 34], near: 1, far: 300 }
            : ZEILE === null
              ? { fov: 32, position: [26, 30, 40], near: 1, far: 300 }
              : { fov: 30, position: [8, 9, 22], near: 1, far: 300 }
        }
        onCreated={({ camera }) => {
          camera.lookAt(0, seite ? 1.2 : ZEILE === null ? 0 : 1.2, 0);
          // Ohne diesen Anstoß bleibt die Leinwand beim ersten Öffnen 300 × 150 groß (CLAUDE.md, WebGL-Leinwand).
          window.dispatchEvent(new Event('resize'));
        }}
      >
        <color attach="background" args={['#8fb6d9']} />
        <hemisphereLight args={['#ffffff', '#8a7a5a', 1.2]} />
        <directionalLight position={[10, 20, 12]} intensity={2.2} />
        <Raster />
      </Canvas>
      <p style={{ position: 'absolute', left: 12, top: 8, margin: 0, font: '600 14px system-ui', color: '#14202c' }}>
        Zeilen: {KARTS.map((k) => k.name).join(' · ')} — Spalten: {SKIN_SPALTEN ? FAHRER_SKINS.join(' · ') : REIFEN.map((r) => r.name).join(' · ')}
      </p>
    </div>
  );
}

export default ProbeBaukasten;

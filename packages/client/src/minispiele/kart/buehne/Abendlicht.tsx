/**
 * Licht für den Abend (Versuch `?abend`, siehe `abend.ts`): Was im Clip die Gasse lebendig machte, waren
 * Lichtquellen, die man sieht — eine warme Lampe gegen kaltes Blau, Nebel, in dem das Licht steht, und
 * Glühen. Echte Volumenberechnung schafft kein Handy, deshalb die üblichen Spieltricks:
 *
 * - **Laternen:** ein leuchtender Punkt am Glas (Bloom macht den Hof darum), ein durchscheinender
 *   Lichtkegel nach unten (das ist der „Nebel, in dem man das Licht sieht“) und ein additiver
 *   Lichtfleck auf der Fahrbahn. Alles zusammen drei Zeichenaufrufe für alle Laternen.
 * - **Echte Punktlichter** nur wenige (Stufe), und sie wandern zu den Laternen am eigenen Kart: Dort
 *   sieht man, wie das Kart durch den Lichtschein fährt. Achtzig echte Lichter kostete jeden Bildpunkt.
 * - **Fenster:** Die Tripo-Häuser haben ihre Fenster schon warm-gelb gemalt. Am Abend leuchtet, was in
 *   der Farbtextur hell, gesättigt und gelb ist — ohne neue Modelle.
 * - **Nachtfärbung:** Gemaltes (Kulissenring, Aufsteller, Wolken) ist unbeleuchtet und bliebe
 *   mittagshell; es wird einmal mit einer Dämmerfarbe multipliziert.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  SpriteMaterial,
  Vector3,
} from 'three';

import type { Scharteil } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { lageAuf, type Strecke } from '../strecke';
import { QUALITAET } from './qualitaet';

/** Laternenglas im Modell `laterne.glb` (Höhe 1): am Arm 0,2 vor dem Mast, auf halber Höhe (vermessen 07.12.). */
const GLAS = { vor: 0.2, hoch: 0.5 };
const WARM = new Color('#ffb45c');

/** Weicher runder Verlauf als Textur, für Glühpunkt und Lichtfleck. */
function rundVerlauf(innen: number): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(innen, 'rgba(255,255,255,0.55)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(c);
}

/** Senkrechter Verlauf für den Lichtkegel: oben am Glas hell, zum Boden hin aus. */
function kegelVerlauf(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 128);
  // ConeGeometry: v = 1 oben (Spitze), 0 unten. Im Bild ist oben y = 0.
  v.addColorStop(0, 'rgba(255,255,255,0.0)');
  v.addColorStop(0.08, 'rgba(255,255,255,1)');
  v.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 4, 128);
  return new CanvasTexture(c);
}

interface Lampe {
  /** Glas */
  x: number;
  y: number;
  z: number;
  /** Fahrbahnhöhe darunter */
  boden: number;
  /** Mitte des Lichtflecks: vom Glas weiter zur Fahrbahn hin — die Laterne steht hinter der Bande. */
  fx: number;
  fz: number;
}

function lampenAus(teile: readonly Scharteil[], strecke: Strecke): Lampe[] {
  return teile.map((t) => {
    // Wie Kachelschar: Drehung um die Hochachse um `dreh` Grad; der Arm zeigt im Modell nach +x.
    const w = (t.dreh * Math.PI) / 180;
    const vor = GLAS.vor * t.mass;
    const x = t.x + Math.cos(w) * vor;
    const z = t.y - Math.sin(w) * vor;
    const l = lageAuf(strecke, x, z);
    const fx = x + Math.cos(w) * 2.2;
    const fz = z - Math.sin(w) * 2.2;
    return { x, y: (t.boden ?? 0) + GLAS.hoch * t.mass, z, boden: Math.abs(l.quer) < l.halb + 6 ? l.y : (t.boden ?? 0), fx, fz };
  });
}

export function Laternenlicht({ teile, strecke, rennen }: { teile: readonly Scharteil[]; strecke: Strecke; rennen: React.RefObject<Rennen> }): React.JSX.Element | null {
  const lampen = useMemo(() => lampenAus(teile, strecke), [teile, strecke]);
  const teile3 = useMemo(() => {
    const punkt = rundVerlauf(0.25);
    const fleck = rundVerlauf(0.45);
    const kegel = kegelVerlauf();
    // Leuchtpunkte: Farbe über 1, damit der Bloom (Schwelle < 1) sie aufnimmt.
    const pos = new Float32Array(lampen.length * 3);
    lampen.forEach((l, i) => pos.set([l.x, l.y, l.z], i * 3));
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(pos, 3));
    const pm = new PointsMaterial({ map: punkt, color: WARM.clone().multiplyScalar(3.2), size: 1.8, sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
    pm.userData.leuchtet = true;
    const punkte = new Points(pg, pm);
    punkte.frustumCulled = false;

    const M = new Matrix4();
    const Q = new Quaternion();
    const S = new Vector3();
    const P = new Vector3();
    // Lichtkegel: Spitze am Glas, Fuß auf der Fahrbahn.
    const kg = new ConeGeometry(1, 1, 18, 1, true);
    const km = new MeshBasicMaterial({ map: kegel, color: WARM.clone().multiplyScalar(0.45), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true });
    km.userData.leuchtet = true;
    const kegelNetz = new InstancedMesh(kg, km, lampen.length);
    // Lichtfleck: flach auf der Fahrbahn, leicht angehoben, damit er nicht mit dem Belag flimmert.
    const fg = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const fm = new MeshBasicMaterial({ map: fleck, color: WARM.clone().multiplyScalar(0.8), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -2 });
    fm.userData.leuchtet = true;
    const fleckNetz = new InstancedMesh(fg, fm, lampen.length);
    const weg = new Matrix4().makeScale(0, 0, 0);
    lampen.forEach((l, i) => {
      // Neben erhöhter Fahrbahn steht ein hoher Mast vom Boden; sein Glas hängt dann unter der Fahrbahn.
      // Kegel und Fleck gäbe es dort nur im Gelände darunter — also weglassen, der Glühpunkt bleibt.
      if (l.y - l.boden < 0.8) {
        kegelNetz.setMatrixAt(i, weg);
        fleckNetz.setMatrixAt(i, weg);
        return;
      }
      const hoch = l.y - l.boden;
      const rad = Math.min(2.6, hoch * 0.9);
      P.set(l.x, l.boden + hoch / 2, l.z);
      S.set(rad, hoch, rad);
      kegelNetz.setMatrixAt(i, M.compose(P, Q, S));
      // Der Fleck reicht über die Bande bis weit in die Fahrbahn: Dort fährt man hindurch.
      P.set(l.fx, l.boden + 0.06, l.fz);
      S.set(11, 1, 11);
      fleckNetz.setMatrixAt(i, M.compose(P, Q, S));
    });
    for (const n of [kegelNetz, fleckNetz]) {
      n.instanceMatrix.needsUpdate = true;
      n.computeBoundingSphere();
      n.renderOrder = 2;
    }
    return { punkte, kegelNetz, fleckNetz, weg: [punkt, fleck, kegel, pg, pm, kg, km, fg, fm] };
  }, [lampen]);
  useEffect(() => () => teile3.weg.forEach((d) => d.dispose()), [teile3]);

  // Wenige echte Punktlichter, die den Laternen am eigenen Kart folgen.
  const anzahl = QUALITAET.stufe === 'ultra' ? 6 : QUALITAET.stufe === 'hoch' ? 4 : QUALITAET.stufe === 'mittel' ? 2 : 0;
  const lichter = useMemo(() => Array.from({ length: anzahl }, () => new PointLight(WARM, 0, 18, 2)), [anzahl]);
  const naechste = useRef<number[]>([]);
  useFrame(() => {
    if (lichter.length === 0 || lampen.length === 0) return;
    const r = rennen.current;
    const k = r.fahrer[r.ich]?.kart;
    if (!k) return;
    const d = lampen.map((l, i) => [(l.x - k.x) ** 2 + (l.z - k.z) ** 2, i] as const).sort((a, b) => a[0] - b[0]);
    naechste.current = d.slice(0, lichter.length).map((e) => e[1]);
    lichter.forEach((p, n) => {
      const e = d[n];
      if (!e) return;
      const l = lampen[e[1]]!;
      // Nicht ins Glas selbst: Mast, Bäume und Heu direkt daneben glühten sonst weiß (1/Abstand²). Etwas
      // höher und zur Fahrbahn hin beleuchtet es das, was man sieht — Fahrbahn und vorbeifahrende Karts.
      p.position.set((l.x + l.fx) / 2, l.y + 1.2, (l.z + l.fz) / 2);
      // Zur Reichweite hin ausblenden: Wechselt ein Licht die Laterne, ist es dort schon fast dunkel.
      const ab = Math.sqrt(e[0]);
      p.intensity = 26 * Math.max(0, 1 - Math.max(0, ab - 20) / 18);
    });
  });

  if (lampen.length === 0) return null;
  return (
    <group>
      <primitive object={teile3.punkte} />
      <primitive object={teile3.kegelNetz} />
      <primitive object={teile3.fleckNetz} />
      {lichter.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </group>
  );
}

/** Modelle, deren gemalte Fenster am Abend leuchten (Burghof). */
const MIT_FENSTERN = /^(haus_|taverne|baeckerei|gildehaus|turm|kapelle|muehle|eckhaus|marktstand|stand)/;

/**
 * Fenster: Hell, gesättigt und gelb-orange in der Farbtextur heißt hier „erleuchtetes Fenster“ — so hat
 * Tripo sie gemalt. Mauern und Dächer sind dunkler oder weniger gesättigt und bleiben, wie sie sind.
 */
function fensterLeuchten(m: MeshStandardMaterial): void {
  if (m.userData.fenster || !m.map) return;
  m.userData.fenster = true;
  m.customProgramCacheKey = () => 'abendfenster';
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 f = texture2D( map, vMapUv ).rgb;
        float hell = max(f.r, max(f.g, f.b));
        float satt = (hell - min(f.r, min(f.g, f.b))) / max(hell, 1e-3);
        float gelb = smoothstep(0.42, 0.62, f.g / max(f.r, 1e-3)) * (1.0 - smoothstep(0.3, 0.55, f.b / max(f.r, 1e-3)));
        float fenster = smoothstep(0.8, 0.95, hell) * smoothstep(0.45, 0.65, satt) * gelb;
        totalEmissiveRadiance += f * vec3(1.6, 1.15, 0.7) * fenster;
      }`,
    );
  };
  m.needsUpdate = true;
}

/**
 * Nachtfärbung und Fenster: läuft wie `SchattenAn` ein paar Mal in den ersten Sekunden, weil Modelle
 * nachladen. Jedes Material wird nur einmal angefasst (Kennzeichen in `userData`).
 */
export function Abenddaemmer({ nacht }: { nacht: string }): null {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const farbe = new Color(nacht);
    const lauf = (): void =>
      scene.traverse((o: Object3D) => {
        const m0 = (o as Mesh).material;
        const liste = Array.isArray(m0) ? m0 : m0 ? [m0] : [];
        for (const m of liste) {
          if (m.userData.leuchtet || m.userData.nacht) continue;
          if (m instanceof MeshStandardMaterial) {
            if (MIT_FENSTERN.test(o.name)) fensterLeuchten(m);
            continue;
          }
          // Additives (Funken, Schub, Glühen) bleibt hell; Gemaltes wird abgedunkelt.
          if ((m instanceof MeshBasicMaterial || m instanceof SpriteMaterial) && m.blending !== AdditiveBlending) {
            m.color.multiply(farbe);
            m.userData.nacht = true;
          }
        }
      });
    const t = [100, 600, 2500, 6000, 12000].map((ms) => setTimeout(lauf, ms));
    return () => t.forEach(clearTimeout);
  }, [scene, nacht]);
  return null;
}

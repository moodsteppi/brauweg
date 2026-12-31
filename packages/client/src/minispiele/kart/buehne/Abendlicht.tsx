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
  SpotLight,
  SpriteMaterial,
  Vector3,
} from 'three';

import type { Scharteil } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { lageAuf, type Strecke } from '../strecke';
import { type Anzeigeort, anzeigeOrt } from './Karts';
import { MASS } from './abend';
import { QUALITAET } from './qualitaet';

/** Laternenglas im Modell `laterne.glb` (Höhe 1): am Arm 0,2 vor dem Mast, auf halber Höhe (vermessen 07.12.). */
const GLAS = { vor: 0.2, hoch: 0.5 };
const WARM = new Color('#ffb45c');

/** Weicher runder Verlauf als Textur, für Glühpunkt und Lichtfleck (auch die Lichterketten der Marktwelt). */
export function rundVerlauf(innen: number): CanvasTexture {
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

/**
 * `hell` dimmt alles, was eine Laterne abgibt — Glühpunkt, Kegel, Fleck und die echten Punktlichter. Der
 * Weihnachtsmarkt nimmt 0,5: Dort stehen die Laternen in den Gassen 1,5 m neben der Bande, alle 16 m auf beiden
 * Seiten, und unter seinem starken Bloom blendeten sie auf Dauer (Robin, 12.12.2026). Der Burghof bei Nacht
 * bleibt bei 1 — dort sind sie die einzige Lichtquelle.
 */
export function Laternenlicht({ teile, strecke, rennen, hell = 1 }: { teile: readonly Scharteil[]; strecke: Strecke; rennen: React.RefObject<Rennen>; hell?: number }): React.JSX.Element | null {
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
    const pm = new PointsMaterial({ map: punkt, color: WARM.clone().multiplyScalar(3.2 * hell), size: 1.8 * (0.6 + 0.4 * hell), sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
    pm.userData.leuchtet = true;
    const punkte = new Points(pg, pm);
    punkte.frustumCulled = false;

    const M = new Matrix4();
    const Q = new Quaternion();
    const S = new Vector3();
    const P = new Vector3();
    // Lichtkegel: Spitze am Glas, Fuß auf der Fahrbahn.
    const kg = new ConeGeometry(1, 1, 18, 1, true);
    const km = new MeshBasicMaterial({ map: kegel, color: WARM.clone().multiplyScalar(0.45 * hell), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true });
    km.userData.leuchtet = true;
    const kegelNetz = new InstancedMesh(kg, km, lampen.length);
    // Lichtfleck: flach auf der Fahrbahn, leicht angehoben, damit er nicht mit dem Belag flimmert.
    const fg = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const fm = new MeshBasicMaterial({ map: fleck, color: WARM.clone().multiplyScalar(0.8 * hell), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -2 });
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
  }, [lampen, hell]);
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
      p.intensity = 26 * hell * Math.max(0, 1 - Math.max(0, ab - 20) / 18);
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
// Weihnachtsmarkt (09.12.2026): Rathaus, Kirche, Tor, Buden, Kerzen, Sterne und Lichterketten leuchten ebenso.
const MIT_FENSTERN = /^(haus_|taverne|baeckerei|gildehaus|turm|kapelle|muehle|eckhaus|marktstand|stand|rathaus|kirche|stadttor|karussell|krippe|weihnachtsbaum|kerze|stern|lichterkette|schwibbogen|iglu|fischerhuette|festzelt|holzturm|starttor)/;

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

/** Scheinwerfer im Kart (kart.glb, vorn = +x): Stoßstange bei x 1,28, Lampen links/rechts auf 0,5. */
const LAMPE = { vor: 1.3, hoch: 0.75, seite: 0.5 };
const KALT = new Color('#fff1d6');
/** Wie weit vor dem Kart der Lichtfleck liegt und wie groß er ist (Breite × Länge). */
const FLECK = { vor: 10, breit: 6, lang: 14 };
const BALKEN = { lang: 9, radius: 2.3, neigung: 0.1 };

/**
 * Scheinwerfer für alle Karts, nur nachts: zwei Glühpunkte an der Front (Bloom macht den Hof), ein
 * schwacher Lichtbalken nach vorn und ein Lichtfleck auf der Fahrbahn — wie die Laternen drei
 * Zeichenaufrufe für alle Karts. Dazu ein echtes Spotlicht nur am eigenen Kart (ab Stufe mittel): Erst
 * das macht Hauswände und Banden sichtbar hell, wenn man auf sie zufährt. Für alle Karts wäre es zu teuer.
 */
export function Scheinwerfer({ rennen }: { rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const zahl = rennen.current.fahrer.length;
  const teile3 = useMemo(() => {
    const punkt = rundVerlauf(0.2);
    const fleck = rundVerlauf(0.35);
    const kegel = kegelVerlauf();
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(new Float32Array(zahl * 2 * 3), 3));
    const pm = new PointsMaterial({ map: punkt, color: KALT.clone().multiplyScalar(3), size: 0.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, fog: false });
    const punkte = new Points(pg, pm);
    punkte.frustumCulled = false;
    // Balken: Kegel mit der Spitze an der Front. ConeGeometry steht längs +y mit der Spitze oben; gedreht so,
    // dass die Spitze am Ursprung liegt und der Kegel nach +x aufgeht.
    const kg = new ConeGeometry(BALKEN.radius, BALKEN.lang, 16, 1, true).translate(0, -BALKEN.lang / 2, 0).rotateZ(Math.PI / 2);
    // Etwas flacher als rund: Scheinwerfer leuchten breit und nicht in den Himmel.
    kg.scale(1, 0.55, 1);
    const km = new MeshBasicMaterial({ map: kegel, color: KALT.clone().multiplyScalar(0.3), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true });
    const balken = new InstancedMesh(kg, km, zahl);
    balken.frustumCulled = false;
    const fg = new PlaneGeometry(FLECK.lang, FLECK.breit).rotateX(-Math.PI / 2);
    const fm = new MeshBasicMaterial({ map: fleck, color: KALT.clone().multiplyScalar(1.6), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -2 });
    const flecken = new InstancedMesh(fg, fm, zahl);
    flecken.frustumCulled = false;
    return { punkte, balken, flecken, weg: [punkt, fleck, kegel, pg, pm, kg, km, fg, fm] };
  }, [zahl]);
  useEffect(() => () => teile3.weg.forEach((d) => d.dispose()), [teile3]);

  const spot = useMemo(() => {
    if (QUALITAET.stufe === 'niedrig') return null;
    const s = new SpotLight(KALT, 0, 40, 0.5, 0.6, 1);
    return s;
  }, []);
  const ort = useMemo<Anzeigeort>(() => ({ x: 0, y: 0, z: 0, rich: 0, rettung: -1 }), []);
  // Je Kart die letzte Probe unter dem Fleck: Die Suche fängt dort an statt bei der ganzen Strecke.
  const hinweise = useMemo<number[]>(() => [], []);
  useFrame(() => {
    const r = rennen.current;
    const pos = teile3.punkte.geometry.getAttribute('position') as BufferAttribute;
    r.fahrer.forEach((f, i) => {
      const k = f.kart;
      anzeigeOrt(k, ort);
      const vx = Math.cos(ort.rich);
      const vz = Math.sin(ort.rich);
      // Rechte Seite des Karts (vorn +x, Drehung −rich um y): (−sin, cos).
      const fx = ort.x + vx * LAMPE.vor * MASS;
      const fz = ort.z + vz * LAMPE.vor * MASS;
      const y = ort.y + LAMPE.hoch * MASS;
      const sx = LAMPE.seite * MASS;
      pos.setXYZ(i * 2, fx - vz * sx, y, fz + vx * sx);
      pos.setXYZ(i * 2 + 1, fx + vz * sx, y, fz - vx * sx);
      Q.setFromAxisAngle(OBEN, -ort.rich);
      // Leicht nach unten, damit der Balken vorn auf der Fahrbahn ausläuft.
      Q2.setFromAxisAngle(VORNE_Z, -BALKEN.neigung);
      Q.multiply(Q2);
      P.set(fx, y - 0.1, fz);
      teile3.balken.setMatrixAt(i, ort.rettung >= 0 ? WEG : M.compose(P, Q, EINS));
      // Fleck nur am Boden: In der Luft läge er wie ein Teppich unter dem springenden Kart.
      const ueber = ort.y - k.boden;
      if (ort.rettung >= 0 || ueber > 0.6) teile3.flecken.setMatrixAt(i, WEG);
      else {
        // Fahrbahnhöhe dort, wo der Fleck liegt — nicht die unter dem Kart: Vor einer ansteigenden Brücke lag er
        // sonst unter der Fahrbahn und war weg. Fällt sie vorn ab (Kuppe), bleibt er auf Kart-Höhe in der Luft
        // stehen, und das sähe man; dann lieber aus.
        const px = ort.x + vx * FLECK.vor;
        const pz = ort.z + vz * FLECK.vor;
        const l = lageAuf(r.strecke, px, pz, hinweise[i] ?? -1, k.boden);
        hinweise[i] = l.index;
        Q.setFromAxisAngle(OBEN, -ort.rich);
        P.set(px, Math.max(l.y, k.boden - 1.5) + 0.08, pz);
        teile3.flecken.setMatrixAt(i, M.compose(P, Q, EINS));
      }
      if (spot && i === r.ich) {
        spot.position.set(fx, y + 1.2, fz);
        spot.target.position.set(ort.x + vx * 12, k.boden, ort.z + vz * 12);
        spot.intensity = ort.rettung >= 0 ? 0 : 60;
      }
    });
    pos.needsUpdate = true;
    teile3.balken.instanceMatrix.needsUpdate = true;
    teile3.flecken.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={teile3.punkte} />
      <primitive object={teile3.balken} />
      <primitive object={teile3.flecken} />
      {spot && (
        <>
          <primitive object={spot} />
          <primitive object={spot.target} />
        </>
      )}
    </group>
  );
}

const OBEN = new Vector3(0, 1, 0);
const VORNE_Z = new Vector3(0, 0, 1);
const EINS = new Vector3(1, 1, 1);
const P = new Vector3();
const Q = new Quaternion();
const Q2 = new Quaternion();
const M = new Matrix4();
const WEG = new Matrix4().makeScale(0, 0, 0);

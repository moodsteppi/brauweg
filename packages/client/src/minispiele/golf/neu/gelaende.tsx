/**
 * Das Gelände der 3D-Bühne: der Boden der Bahn mit seiner Höhe, die Wände an
 * Stufen, und der Rand (Bande, Deckleiste, Sockel, Nieten, Eckpfosten), der
 * dem Gelände folgt.
 *
 * Gerechnet wird in `gelaendenetz.ts` (reine Zahlen, geprüft); hier wird
 * daraus Geometrie. Die Höhe kommt immer aus `bodenhoehe` — die Bühne
 * zeichnet den Boden dort, wo die Physik ihn sieht.
 *
 * Eine flache Bahn sieht aus wie in der abgenommenen Stilprobe: ein Viereck
 * mit derselben Kachellage, vier gerade Banden.
 *
 * Dazu die Helfer, mit denen andere Bauteile etwas AUF das Gelände legen
 * (`flaecheRechteck`, `flaecheKreis`): Sand, Wasser und die übrigen Zonen
 * liegen als eigene, dem Boden nachgeformte Flächen einen Hauch darüber —
 * an Plateau- und Rampenkanten geteilt wie der Boden selbst.
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, type InstancedMesh, Object3D } from 'three';

import { hatHoehe } from '../hoehe';
import type { Karte } from '../karte';
import { RAND_HOCH } from '../physik';
import { type Gelaendenetz, type Randstueck, type Streifenlage, type Streifenstueck, aufsGelaende, randhoehe, streifennetz } from './gelaendenetz';
import { type Kacheln, Messing, Stoff, netzGeometrie } from './stoffe';

/** Höhe und Dicke der Holzbande am Rand. Die Höhe ist die, die der Kern für den Rand nennt (`RAND_HOCH`). */
export const BANDE_H = RAND_HOCH;
export const BANDE_T = 0.5;
/** Höhe der Deckleiste auf der Bande. */
const DECKEL_H = 0.08;

type Hoehenkarte = Pick<Karte, 'breite' | 'hoehe' | 'hoehen'>;

/* --------------------------------------------------------------------------
 * Flächen auf dem Gelände
 * ----------------------------------------------------------------------- */

/**
 * Macht aus einem flachen Netz (Ecken `[x0, z0, …]` in Bahnkoordinaten) die
 * Fläche: auf flacher Bahn einfach um `hub` angehoben, sonst über
 * `aufsGelaende` dem Boden nachgeformt und an jeder Geländekante geteilt —
 * sonst überbrückte ein Dreieck eine Plateaukante schräg und schwebte auf
 * der tiefen Seite.
 */
function fertigeFlaeche(karte: Hoehenkarte, punkte: number[], index: number[], hub: number, uvVon: (x: number, z: number) => [number, number]): BufferGeometry {
  if (hatHoehe(karte)) return netzGeometrie(aufsGelaende(karte, punkte, index, hub, uvVon));
  const anzahl = punkte.length / 2;
  const orte = new Float32Array(anzahl * 3);
  const normalen = new Float32Array(anzahl * 3);
  const uv = new Float32Array(anzahl * 2);
  for (let i = 0; i < anzahl; i += 1) {
    const x = punkte[i * 2];
    const z = punkte[i * 2 + 1];
    orte[i * 3] = x;
    orte[i * 3 + 1] = hub;
    orte[i * 3 + 2] = z;
    normalen[i * 3 + 1] = 1;
    const [u, v] = uvVon(x, z);
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(orte, 3));
  geo.setAttribute('normal', new BufferAttribute(normalen, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

/**
 * Ein Rechteck in Bahnkoordinaten, dem Boden nachgeformt und um `hub`
 * angehoben. `jeEinheit` > 0 kachelt nach Weltmaß (von der Mitte aus); 0
 * spannt das Bild einmal über die ganze Fläche (u längs x, v nach Norden).
 */
export function flaecheRechteck(karte: Hoehenkarte, x: number, y: number, w: number, h: number, hub: number, jeEinheit: number): BufferGeometry {
  const flach = !hatHoehe(karte);
  const nx = flach ? 1 : Math.max(1, Math.ceil(w / 0.5));
  const ny = flach ? 1 : Math.max(1, Math.ceil(h / 0.5));
  const punkte: number[] = [];
  const index: number[] = [];
  const mx = x + w / 2;
  const my = y + h / 2;
  for (let j = 0; j <= ny; j += 1) {
    for (let i = 0; i <= nx; i += 1) punkte.push(x + (w * i) / nx, y + (h * j) / ny);
  }
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const a = j * (nx + 1) + i;
      const b = a + nx + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const uvVon = (px: number, pz: number): [number, number] =>
    jeEinheit > 0 ? [(px - mx) * jeEinheit, (my - pz) * jeEinheit] : [(px - x) / Math.max(1e-9, w), 1 - (pz - y) / Math.max(1e-9, h)];
  return fertigeFlaeche(karte, punkte, index, hub, uvVon);
}

/**
 * Eine Kreisscheibe (oder ein Ring, wenn `innen` > 0) in Bahnkoordinaten, dem
 * Boden nachgeformt. `jeEinheit` wie bei `flaecheRechteck`; bei 0 liegt das
 * Bild einmal über dem umschriebenen Quadrat.
 */
export function flaecheKreis(karte: Hoehenkarte, cx: number, cy: number, r: number, hub: number, jeEinheit: number, innen = 0, ecken = 44): BufferGeometry {
  const flach = !hatHoehe(karte);
  const ringe = flach ? 1 : Math.max(1, Math.ceil((r - innen) / 0.5));
  const punkte: number[] = [];
  const index: number[] = [];
  const mitMitte = innen <= 0;
  if (mitMitte) punkte.push(cx, cy);
  const erster = mitMitte ? 1 : 0;
  const anfang = mitMitte ? 1 : 0;
  for (let k = anfang; k <= ringe; k += 1) {
    const radius = innen + ((r - innen) * k) / ringe;
    for (let e = 0; e < ecken; e += 1) {
      const w = (e / ecken) * Math.PI * 2;
      punkte.push(cx + Math.cos(w) * radius, cy + Math.sin(w) * radius);
    }
  }
  const ring = (k: number, e: number): number => erster + k * ecken + (e % ecken);
  if (mitMitte) for (let e = 0; e < ecken; e += 1) index.push(0, ring(0, e + 1), ring(0, e));
  const zeilen = mitMitte ? ringe - 1 : ringe;
  for (let k = 0; k < zeilen; k += 1) {
    for (let e = 0; e < ecken; e += 1) {
      const a = ring(k, e);
      const b = ring(k, e + 1);
      const c = ring(k + 1, e);
      const d = ring(k + 1, e + 1);
      index.push(a, d, c, a, b, d);
    }
  }
  const uvVon = (px: number, pz: number): [number, number] =>
    jeEinheit > 0 ? [(px - cx) * jeEinheit, (cy - pz) * jeEinheit] : [0.5 + (px - cx) / (2 * r), 0.5 - (pz - cy) / (2 * r)];
  return fertigeFlaeche(karte, punkte, index, hub, uvVon);
}

/* --------------------------------------------------------------------------
 * Der Rand
 * ----------------------------------------------------------------------- */

interface Kante {
  profil: Randstueck[];
  lage: Streifenlage;
  /** So weit ragt die Bande über die Bahnecke hinaus (Nord und Süd decken die Ecken). */
  ueber: number;
  lang: number;
  laengs: boolean;
}

function kantenVon(karte: Hoehenkarte, netz: Gelaendenetz): Kante[] {
  const b = karte.breite;
  const h = karte.hoehe;
  return [
    { profil: netz.rand.n, lage: { ax: 0, az: 0, rx: 1, rz: 0, qx: 0, qz: 1, q0: -BANDE_T, q1: 0, mitte: b / 2 }, ueber: BANDE_T, lang: b, laengs: false },
    { profil: netz.rand.s, lage: { ax: 0, az: h, rx: 1, rz: 0, qx: 0, qz: 1, q0: 0, q1: BANDE_T, mitte: b / 2 }, ueber: BANDE_T, lang: b, laengs: false },
    { profil: netz.rand.w, lage: { ax: 0, az: 0, rx: 0, rz: 1, qx: 1, qz: 0, q0: -BANDE_T, q1: 0, mitte: h / 2 }, ueber: 0, lang: h, laengs: true },
    { profil: netz.rand.o, lage: { ax: b, az: 0, rx: 0, rz: 1, qx: 1, qz: 0, q0: 0, q1: BANDE_T, mitte: h / 2 }, ueber: 0, lang: h, laengs: true },
  ];
}

/** Das Höhenprofil einer Kante samt Überstand an beiden Enden. */
function mitUeberstand(k: Kante): Randstueck[] {
  if (k.ueber <= 0 || k.profil.length === 0) return k.profil;
  const erster = k.profil[0];
  const letzter = k.profil[k.profil.length - 1];
  const eben = (s: Randstueck): boolean => Math.abs(s.hBis - s.hVon) < 1e-4;
  const profil = k.profil.map((s) => ({ ...s }));
  // Auf ebenem Grund wird das Endstück einfach länger — so bleibt die Bande der flachen Bahn EIN Balken.
  if (eben(erster)) profil[0].von = -k.ueber;
  else profil.unshift({ von: -k.ueber, bis: 0, hVon: erster.hVon, hBis: erster.hVon });
  if (eben(letzter)) profil[profil.length - 1].bis = k.lang + k.ueber;
  else profil.push({ von: k.lang, bis: k.lang + k.ueber, hVon: letzter.hBis, hBis: letzter.hBis });
  return profil;
}

/** Unterkante der Holzbande: der Boden, aber nie unter dem Platz ringsum. */
function fuss(h: number): number {
  return h > 0 ? h : 0;
}

function baueRand(karte: Hoehenkarte, netz: Gelaendenetz): {
  bande: BufferGeometry[];
  deckel: BufferGeometry[];
  sockel: BufferGeometry[];
  nieten: [number, number, number][];
  ecken: { x: number; z: number; h: number }[];
} {
  const bande: BufferGeometry[] = [];
  const deckel: BufferGeometry[] = [];
  const sockel: BufferGeometry[] = [];
  const nieten: [number, number, number][] = [];
  for (const k of kantenVon(karte, netz)) {
    const profil = mitUeberstand(k);
    const bandenstuecke: Streifenstueck[] = profil.map((s) => ({
      von: s.von,
      bis: s.bis,
      untenVon: fuss(s.hVon),
      untenBis: fuss(s.hBis),
      obenVon: fuss(s.hVon) + BANDE_H,
      obenBis: fuss(s.hBis) + BANDE_H,
    }));
    bande.push(netzGeometrie(streifennetz(bandenstuecke, k.lage, 1 / 2)));
    // Deckleiste: etwas breiter und länger als die Bande, wie ein Handlauf.
    const deckelstuecke: Streifenstueck[] = bandenstuecke.map((s, i) => ({
      von: i === 0 ? s.von - 0.03 : s.von,
      bis: i === bandenstuecke.length - 1 ? s.bis + 0.03 : s.bis,
      untenVon: s.obenVon,
      untenBis: s.obenBis,
      obenVon: s.obenVon + DECKEL_H,
      obenBis: s.obenBis + DECKEL_H,
    }));
    deckel.push(netzGeometrie(streifennetz(deckelstuecke, { ...k.lage, q0: k.lage.q0 - 0.07, q1: k.lage.q1 + 0.07, obenQuer: k.laengs }, 1 / 1.2)));
    /* Sockel aus Mauerwerk: wo der Boden an der Kante über dem Platz liegt,
       trägt er die Bande; wo er darunter liegt (Mulde, Senke), ist er die
       Wand der Grube. */
    const sockelstuecke: Streifenstueck[] = profil
      .filter((s) => Math.abs(s.hVon) > 0.02 || Math.abs(s.hBis) > 0.02)
      .map((s) => ({
        von: s.von,
        bis: s.bis,
        untenVon: Math.min(s.hVon, 0) - 0.05,
        untenBis: Math.min(s.hBis, 0) - 0.05,
        obenVon: fuss(s.hVon),
        obenBis: fuss(s.hBis),
      }));
    if (sockelstuecke.length > 0) sockel.push(netzGeometrie(streifennetz(sockelstuecke, k.lage, 1 / 2)));

    // Messingnieten in gleichem Abstand, auf der Deckleiste.
    const ganz = k.lang + k.ueber * 2;
    const anzahl = Math.max(1, Math.round(ganz / 2.4));
    const qm = (k.lage.q0 + k.lage.q1) / 2;
    for (let i = 0; i < anzahl; i += 1) {
      const lage = -k.ueber + (i + 0.5) * (ganz / anzahl);
      const y = fuss(randhoehe(k.profil, Math.min(k.lang, Math.max(0, lage)))) + BANDE_H + 0.09;
      nieten.push([k.lage.ax + k.lage.rx * lage + k.lage.qx * qm, y, k.lage.az + k.lage.rz * lage + k.lage.qz * qm]);
    }
  }
  const { n, s } = netz.rand;
  const ecken = [
    { x: -BANDE_T / 2, z: -BANDE_T / 2, h: n[0]?.hVon ?? 0 },
    { x: karte.breite + BANDE_T / 2, z: -BANDE_T / 2, h: n[n.length - 1]?.hBis ?? 0 },
    { x: -BANDE_T / 2, z: karte.hoehe + BANDE_T / 2, h: s[0]?.hVon ?? 0 },
    { x: karte.breite + BANDE_T / 2, z: karte.hoehe + BANDE_T / 2, h: s[s.length - 1]?.hBis ?? 0 },
  ];
  return { bande, deckel, sockel, nieten, ecken };
}

/* --------------------------------------------------------------------------
 * Das Bauteil
 * ----------------------------------------------------------------------- */

export function Gelaende({
  karte,
  netz,
  kacheln,
  deckleiste,
}: {
  karte: Hoehenkarte;
  netz: Gelaendenetz;
  kacheln: Kacheln;
  /** Ton und Ersatzfarbe der Deckleiste (kurse3d.ts). */
  deckleiste: { ton: string; farbe: string };
}): React.JSX.Element {
  const geo = useMemo(() => {
    const rand = baueRand(karte, netz);
    return {
      boden: netzGeometrie(netz.boden),
      waende: netz.waende.index.length > 0 ? netzGeometrie(netz.waende) : null,
      ...rand,
    };
  }, [karte, netz]);
  useEffect(
    () => () => {
      geo.boden.dispose();
      geo.waende?.dispose();
      for (const g of [...geo.bande, ...geo.deckel, ...geo.sockel]) g.dispose();
    },
    [geo],
  );

  const nieten = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const netzNieten = nieten.current;
    if (!netzNieten) return;
    const hilf = new Object3D();
    geo.nieten.forEach((ort, i) => {
      hilf.position.set(ort[0], ort[1], ort[2]);
      hilf.updateMatrix();
      netzNieten.setMatrixAt(i, hilf.matrix);
    });
    netzNieten.instanceMatrix.needsUpdate = true;
  }, [geo]);

  return (
    <group>
      <mesh geometry={geo.boden} receiveShadow>
        <Stoff kachel={kacheln.bahn} rau={1} />
      </mesh>
      {/* Wände an Stufen: Mauerwerk, wie die Stützmauer eines Plateaus. */}
      {geo.waende && (
        <mesh geometry={geo.waende} castShadow receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={1} />
        </mesh>
      )}

      {geo.sockel.map((g, i) => (
        <mesh key={`s${i}`} geometry={g} castShadow receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={1} />
        </mesh>
      ))}
      {geo.bande.map((g, i) => (
        <mesh key={`b${i}`} geometry={g} castShadow receiveShadow>
          <Stoff kachel={kacheln.bande} rau={0.8} />
        </mesh>
      ))}
      {/* Deckleiste: etwas breiter und heller, wie ein Handlauf. */}
      {geo.deckel.map((g, i) => (
        <mesh key={`d${i}`} geometry={g} castShadow receiveShadow>
          <Stoff kachel={kacheln.bande} farbe={deckleiste.farbe} rau={0.7} ton={deckleiste.ton} />
        </mesh>
      ))}
      <instancedMesh ref={nieten} args={[undefined, undefined, geo.nieten.length]} key={geo.nieten.length} frustumCulled={false}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <Messing />
      </instancedMesh>

      {geo.ecken.map((e, i) => (
        <group key={i} position={[e.x, fuss(e.h), e.z]}>
          {/* Steht die Ecke auf erhöhtem Grund oder an einer Grube, trägt sie ein gemauerter Fuß. */}
          {Math.abs(e.h) > 0.02 && (
            <mesh position={[0, -Math.abs(e.h) / 2 - 0.02, 0]} castShadow>
              <cylinderGeometry args={[0.44, 0.46, Math.abs(e.h) + 0.06, 14]} />
              <Stoff kachel={kacheln.mauer} rau={1} />
            </mesh>
          )}
          <mesh position={[0, BANDE_H / 2 + 0.1, 0]} castShadow>
            <cylinderGeometry args={[0.38, 0.42, BANDE_H + 0.2, 14]} />
            <meshStandardMaterial color="#6f4522" roughness={0.8} />
          </mesh>
          <mesh position={[0, BANDE_H + 0.27, 0]}>
            <sphereGeometry args={[0.2, 14, 10]} />
            <Messing />
          </mesh>
        </group>
      ))}
    </group>
  );
}

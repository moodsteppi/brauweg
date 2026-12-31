/**
 * Die Welt der Wolkeninsel (Robin, 06.12.2026, Planblatt „Wolkeninsel“).
 *
 * Statt Wiese und Panorama: ein Wolkenmeer tief unten, schwebende Inseln
 * unter jedem Fahrbahnstück, hohe Häuser direkt an der Inselkante (nur die
 * Fassade zählt), Gärten, eine Ruine und als Ziel die riesige Wolkenburg,
 * die man vom Start an sieht und in die man am Ende hineinfährt — durch das
 * Torhaus in die Thronhalle, dann den Turm hinauf.
 *
 * Alle Modelle sind für diese Strecke neu erzeugt (Tripo, `public/kart/wolke/modelle`)
 * und stehen wie am Burghof als Kachelscharen (G6): Eine Schar je Modell und
 * Kachel, ferne Kacheln fallen weg.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, type Group, type Mesh, type MeshBasicMaterial, type Object3D, PlaneGeometry, RepeatWrapping, Vector3 } from 'three';

import { type Scharteil, Stoff, useGemalt, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, lageAuf, ortAufWeg } from '../strecke';
import { freiVonStrecke, KURS, zufall } from './gemeinsam';
import { band, type Linie, reihe, wand } from './geometrie';
import { HD_WOLKE, hdWuensche, ohneHd } from './hd';
import { Kachelschar } from './Kachelschar';
import { QUALITAET } from './qualitaet';
import { umfeldVon } from './wolke';
import { type Aufstellung, Aufsteller } from './Aufsteller';
import { WOLKE_ATLAS } from './atlas';

/** Wo das Wolkenmeer liegt: tief genug, dass die Inselkiele darüber enden, hoch genug für den Sturz (abgrund −30). */
const MEER = -26;
/** Burghof-Insel: Mitte und Halbmesser, damit Torhaus, Thronhalle und die ganze Turm-Wendel darauf stehen. */
const BURGHOF = { x: 180, z: -386, r: 78 };
/**
 * Rasenhöhe des Burghofs. Bis zum 07.12.2026 lag sie bei 5,84 — knapp unter der Fahrbahn (6) in der Mitte. In
 * der Thronhalle hängt die Fahrbahn aber zur Kurve hin auf 5,5 ab, und der Rasen schaute durch den Boden
 * („gegenüber vom Thron eine grüne Grasfläche“, Robin). Etwas tiefer ergibt am Hof eine niedrige Bordkante.
 */
const HOF_OBEN = 5.4;
/** Wolkenburg: hinter dem Turm, so groß, dass man sie vom Marktplatz aus über die Dächer sieht. */
const WOLKENBURG = { x: 205, z: -505, boden: -38, hoch: 140 };

const MODELLE = [
  'haus_breit',
  'haus_schmal',
  'haus_laden',
  'eckhaus',
  'haus_turm',
  'brueckenhaus',
  'marktstand',
  'wimpelmast',
  'laterne',
  'urne',
  'kanone',
  'terrasse',
  'heckenbogen',
  'muehle',
  'brunnen',
  'ruinensaeule',
  'ruinenbogen',
  'ruinenwand',
  'ruinentor',
  'ritter',
  'torhaus',
  'burgmauer',
  'burgturm',
  'saeule',
  'banner',
  'kronleuchter',
  'thron',
  'wolkenburg',
  'insel_baum',
  'insel_haus',
  'insel_platte',
  'luftschiff',
] as const;
type Modell = (typeof MODELLE)[number];
// Leichte Fassungen ab 140 Abstand (Kachelschar). Die Terrassen säumen die Gärten dicht an dicht und
// waren mit ~360k Dreiecken der größte Posten (Messung 06.12. abends); die Ferninseln sieht man nur von weit.
const FERN: readonly Modell[] = ['haus_breit', 'haus_schmal', 'haus_laden', 'eckhaus', 'haus_turm', 'terrasse', 'insel_baum', 'insel_platte'];
/** Werfen keinen Schatten: niedrige Balustraden und Kleinkram — der Schattendurchgang zeichnet sonst alles ein zweites Mal. */
const OHNE_SCHATTEN: ReadonlySet<Modell> = new Set(['wolkenburg', 'insel_baum', 'insel_haus', 'insel_platte', 'terrasse', 'urne', 'laterne', 'wimpelmast']);
const WUENSCHE = [...hdWuensche(MODELLE, HD_WOLKE), ...FERN.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Was man aus jeder Entfernung sehen soll: die Burg, der Turm, die fernen Inseln. */
const IMMER: ReadonlySet<Modell> = new Set(['wolkenburg', 'burgturm', 'insel_baum', 'insel_haus', 'insel_platte', 'muehle', 'torhaus']);

interface Fuss {
  breite: number;
  tiefe: number;
}
const HUELLE = new Box3();
const GROESSE = new Vector3();
function miss(m: Object3D): Fuss {
  HUELLE.setFromObject(m).getSize(GROESSE);
  return { breite: GROESSE.x / GROESSE.y, tiefe: GROESSE.z / GROESSE.y };
}

/** Drehung (Grad) für ein Modell mit Front bei +Z, damit die Front in Richtung (dx, dz) zeigt. */
const zu = (dx: number, dz: number): number => (Math.atan2(dx, dz) * 180) / Math.PI;

/** Weiches, wiederholbares Rauschen entlang einer Größe (Inselränder sollen nicht glatt sein). */
const welle = (t: number, saat: number): number => Math.sin(t * 0.21 + saat) * 0.55 + Math.sin(t * 0.53 + saat * 2.3) * 0.3 + Math.sin(t * 1.37 + saat * 0.7) * 0.15;

/* --------------------------------------------------------------------------
 * Inselkörper
 * ------------------------------------------------------------------------ */

/** Abschnitte, unter denen eine Insel liegt. Brücken, Regenbogen, Kanone und Gleitflug schweben frei. */
const AUF_INSEL = new Set(['platz', 'stadt', 'garten', 'tunnel', 'ruine', 'burg']);
/** Wie weit die Insel über die Fahrbahnkante hinausreicht — in der Stadt so weit, dass die Häuser darauf stehen. */
function inselRand(art: string): number {
  switch (art) {
    case 'stadt':
      return 11;
    case 'platz':
      return 7;
    case 'garten':
      return 6.5;
    case 'ruine':
      return 6;
    case 'burg':
      return 7;
    default:
      return 4.5;
  }
}

interface Inselprofil {
  q: Abtastung;
  /** Halbe Breite der Insel. */
  w: number;
  /** Tiefe des Kiels unter der Oberkante. */
  t: number;
  oben: number;
}

/** Zusammenhängende Inselstücke entlang der Strecke (ringförmig: das Stück über den Start hinweg bleibt eines). */
function inselLaeufe(strecke: Strecke): Inselprofil[][] {
  const p = strecke.proben;
  const n = p.length;
  const roh = p.map((q) => (AUF_INSEL.has(q.art) ? q.halb + inselRand(q.art) : 0));
  // Geglättet über ±12 Abtastungen (~6 Einheiten): Sonst springt die Inselkante an jedem Abschnittswechsel.
  const w = roh.map((_, i) => {
    let s = 0;
    let k = 0;
    for (let d = -12; d <= 12; d += 1) {
      const v = roh[(i + d + n) % n]!;
      if (v > 0) {
        s += v;
        k += 1;
      }
    }
    return k > 0 ? s / k : 0;
  });
  const drin = (i: number) => roh[(i + n) % n]! > 0;
  // Anfang suchen, der nicht mitten in einem Lauf liegt.
  let start = 0;
  while (start < n && drin(start)) start += 1;
  if (start === n) start = 0;
  const laeufe: Inselprofil[][] = [];
  let lauf: Inselprofil[] = [];
  for (let k = 0; k <= n; k += 1) {
    const i = (start + k) % n;
    if (k < n && drin(i)) {
      const q = p[i]!;
      const breite = w[i]! * (1 + 0.07 * welle(q.s, 1.7));
      lauf.push({ q, w: breite, t: 7 + breite * 0.85 + 2.5 * welle(q.s, 4.1), oben: q.y - Math.abs(q.neigung) * breite - 0.06 });
    } else if (lauf.length > 1) {
      laeufe.push(lauf);
      lauf = [];
    } else lauf = [];
  }
  return laeufe;
}

/** Querschnitt eines Inselkiels: oben flach, zur Mitte hin spitz zulaufend wie ein Felsbrocken. */
const PROFIL: readonly [number, number][] = [
  [-1, 0],
  [-1, -0.08],
  [-0.82, -0.32],
  [-0.48, -0.72],
  [0, -1],
  [0.48, -0.72],
  [0.82, -0.32],
  [1, -0.08],
  [1, 0],
];

/** Kante oben (Gras oder heller Stein) und Fels, der nach unten dunkler wird — als Punktfarbe, mal dem Felsbild. */
const GRASKANTE = new Color('#86c25a');
const STEINKANTE = new Color('#efe6d6');
const HELL = new Color('#ffffff');
const DUNKEL = new Color('#8a7470');
const FARBE = new Color();
function felsfarbe(kante: boolean, gras: boolean, tiefe: number, farbe: number[]): void {
  if (kante) FARBE.copy(gras ? GRASKANTE : STEINKANTE);
  else FARBE.copy(HELL).lerp(DUNKEL, Math.min(1, tiefe));
  farbe.push(FARBE.r, FARBE.g, FARBE.b);
}
const GRASINSEL = new Set(['garten', 'ruine']);

/** Heckenbogen: lichte Weite zwischen den Kübeln als Anteil der Modellbreite (gemessen: |x| ≥ 0,2 von 0,55). */
const BOGEN_OFFEN = 0.36;
/**
 * Ruinentor: lichte Weite zwischen den Pfeilern als Anteil der Modellbreite. Gemessen in Blender knapp über dem
 * Boden, wo Efeu und Sockelsteine am weitesten hineinragen: 0,47 der Höhe bei 1,37 Breite.
 */
const TOR_OFFEN = 0.345;
/** In die Breite gezogen, sonst wäre der Bogen für 10 m Fahrbahn 23 m hoch; mehr sähe gedrückt aus. */
const TOR_BREIT = 1.4;
/** Abstand der Ruinentore im Gang: dicht genug, dass es ein Gang ist, weit genug, dass man zwischen ihnen hinaussieht. */
const TOR_ABSTAND = 9;

function kielGeometrie(laeufe: readonly Inselprofil[][]): BufferGeometry {
  const ort: number[] = [];
  const uv: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  const punkt = (pr: Inselprofil, k: number): [number, number, number] => {
    const [fq, fy] = PROFIL[k]!;
    // Die oberen zwei Punkte bleiben an der Kante (dort liegt die Oberfläche auf); darunter wird es zerklüftet.
    const zack = k === 0 || k === PROFIL.length - 1 ? 1 : 1 + 0.12 * welle(pr.q.s * 1.3 + k * 5, k);
    const quer = fq * pr.w * zack;
    const dy = k === 1 || k === PROFIL.length - 2 ? -1.4 : fy * pr.t;
    return [pr.q.x - pr.q.tz * quer, pr.oben + dy, pr.q.z + pr.q.tx * quer];
  };
  for (const lauf of laeufe) {
    const basis = ort.length / 3;
    const m = PROFIL.length;
    lauf.forEach((pr, i) => {
      let umfang = 0;
      let vorher: [number, number, number] | null = null;
      for (let k = 0; k < m; k += 1) {
        const p = punkt(pr, k);
        if (vorher) umfang += Math.hypot(p[0] - vorher[0], p[1] - vorher[1], p[2] - vorher[2]);
        vorher = p;
        ort.push(...p);
        uv.push(pr.q.s / 7, umfang / 7);
        felsfarbe(k <= 1 || k >= m - 2, GRASINSEL.has(pr.q.art), -PROFIL[k]![1], farbe);
      }
      if (i === 0) return;
      const a = basis + (i - 1) * m;
      const b = basis + i * m;
      for (let k = 0; k < m - 1; k += 1) index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1);
    });
    // Deckel an beiden Enden: Fächer um die Mitte des Querschnitts.
    for (const [nr, vorn] of [
      [0, false],
      [lauf.length - 1, true],
    ] as const) {
      const ring = basis + nr * m;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let k = 0; k < m; k += 1) {
        cx += ort[(ring + k) * 3]!;
        cy += ort[(ring + k) * 3 + 1]!;
        cz += ort[(ring + k) * 3 + 2]!;
      }
      const c = ort.length / 3;
      ort.push(cx / m, cy / m, cz / m);
      uv.push(0.5, 0.5);
      felsfarbe(false, false, 0.5, farbe);
      for (let k = 0; k < m; k += 1) {
        const k2 = (k + 1) % m;
        if (vorn) index.push(c, ring + k2, ring + k);
        else index.push(c, ring + k, ring + k2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Ein runder Inselbrocken (Plätze, Gärten, Burghof): unregelmäßiger Rand, Kiel nach unten, flache Oberseite. */
function kegelGeometrie(teile: readonly { x: number; z: number; r: number; oben: number; saat: number; gras: boolean }[]): { fels: BufferGeometry; deckel: BufferGeometry } {
  const ort: number[] = [];
  const uv: number[] = [];
  const farbe: number[] = [];
  const index: number[] = [];
  const dOrt: number[] = [];
  const dUv: number[] = [];
  const dIndex: number[] = [];
  const RINGE: readonly [number, number][] = [
    [1, 0],
    [1, -1.4],
    [0.86, -0.3],
    [0.6, -0.62],
    [0.28, -0.88],
    [0.04, -1],
  ];
  const N = 36;
  for (const k of teile) {
    const basis = ort.length / 3;
    const tief = k.r * 0.95;
    for (let j = 0; j <= N; j += 1) {
      const w = (j / N) * Math.PI * 2;
      const zack = 1 + 0.13 * Math.sin(3 * w + k.saat) + 0.07 * Math.sin(7 * w + k.saat * 2.1);
      RINGE.forEach(([fr, fy], i) => {
        const rr = k.r * fr * zack * (i > 1 ? 1 + 0.06 * Math.sin(11 * w + i) : 1);
        const y = i === 1 ? k.oben + fy : k.oben + fy * tief;
        ort.push(k.x + Math.cos(w) * rr, y, k.z + Math.sin(w) * rr);
        uv.push((j / N) * ((k.r * 2 * Math.PI) / 7), (i * tief) / 7 / RINGE.length);
        felsfarbe(i <= 1, k.gras, -fy, farbe);
      });
    }
    const m = RINGE.length;
    for (let j = 0; j < N; j += 1) {
      for (let i = 0; i < m - 1; i += 1) {
        const a = basis + j * m + i;
        const b = basis + (j + 1) * m + i;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    // Deckel: Fächer auf der Oberkante, Bildkoordinaten in Welteinheiten (passt zur Kachel daneben).
    const dBasis = dOrt.length / 3;
    dOrt.push(k.x, k.oben, k.z);
    dUv.push(k.x / 7, k.z / 7);
    for (let j = 0; j <= N; j += 1) {
      const w = (j / N) * Math.PI * 2;
      const zack = 1 + 0.13 * Math.sin(3 * w + k.saat) + 0.07 * Math.sin(7 * w + k.saat * 2.1);
      const x = k.x + Math.cos(w) * k.r * zack;
      const z = k.z + Math.sin(w) * k.r * zack;
      dOrt.push(x, k.oben, z);
      dUv.push(x / 7, z / 7);
    }
    for (let j = 0; j < N; j += 1) dIndex.push(dBasis, dBasis + j + 2, dBasis + j + 1);
  }
  const mach = (o: number[], u: number[], ix: number[], f?: number[]) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(o), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(u), 2));
    if (f) g.setAttribute('color', new BufferAttribute(new Float32Array(f), 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  };
  return { fels: mach(ort, uv, index, farbe), deckel: mach(dOrt, dUv, dIndex) };
}

/** Wo runde Inselbrocken liegen: unter Plätzen, auf den Gartenterrassen, unter der Ruine — und der große Burghof. */
function kegelPlan(strecke: Strecke): { x: number; z: number; r: number; oben: number; saat: number; gras: boolean }[] {
  const out: { x: number; z: number; r: number; oben: number; saat: number; gras: boolean }[] = [];
  // Die Oberkante liegt unter der tiefsten Fahrbahn im Umkreis: Sonst stieße die Insel durch die Straße.
  const unterStrasse = (x: number, z: number, r: number): number => {
    let tiefste = Infinity;
    for (const q of strecke.proben) {
      if ((q.x - x) ** 2 + (q.z - z) ** 2 > (r + q.halb + 2) ** 2) continue;
      tiefste = Math.min(tiefste, q.y - Math.abs(q.neigung) * q.halb);
    }
    return (Number.isFinite(tiefste) ? tiefste : 0) - 0.08;
  };
  const bei = (s: number, quer: number, r: number, gras: boolean) => {
    const o = ortAufWeg(strecke, s, quer);
    out.push({ x: o.x, z: o.z, r, oben: unterStrasse(o.x, o.z, r), saat: s * 0.37, gras });
  };
  const L = strecke.laenge;
  bei(18, 0, 30, false);
  bei(L - 20, 4, 24, false);
  bei(L - 120, -14, 18, false);
  bei(130, 16, 16, false);
  bei(236, 0, 20, false);
  bei(392, 10, 22, true);
  bei(452, -12, 18, true);
  bei(560, 12, 24, true);
  bei(812, 6, 18, true);
  bei(898, -6, 20, true);
  // Rasen statt Stein: Die Fahrbahn bekommt ihren Steinrand ohnehin (Inseln, Oberseiten-Bänder), der Hof wirkt grün belebter.
  out.push({ x: BURGHOF.x, z: BURGHOF.z, r: BURGHOF.r, oben: HOF_OBEN, saat: 9.1, gras: true });
  return out;
}

/** Gemalter Fels: waagerechte Schichten in Ocker und Rotbraun mit dunklen Fugen, wie die Inseln der Tripo-Modelle. */
function useFelsbild() {
  const bild = useGemalt(256, 256, (g) => {
    const r = zufall(808);
    const toene = ['#d49a5c', '#c4834e', '#b3714a', '#d8a868', '#a8654a', '#c99060'];
    let y = 0;
    while (y < 256) {
      const h = 14 + r() * 26;
      g.fillStyle = toene[Math.floor(r() * toene.length)]!;
      g.fillRect(0, y, 256, h);
      // Brocken innerhalb der Schicht: senkrechte Fugen in unregelmäßigem Abstand.
      g.strokeStyle = 'rgba(70,40,30,0.45)';
      g.lineWidth = 2;
      for (let x = r() * 30; x < 256; x += 22 + r() * 40) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 8, y + h);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,35,28,0.55)';
      g.fillRect(0, y + h - 2, 256, 2);
      g.fillStyle = 'rgba(255,230,190,0.25)';
      g.fillRect(0, y, 256, 2);
      y += h;
    }
  });
  useEffect(() => {
    bild.wrapS = RepeatWrapping;
    bild.wrapT = RepeatWrapping;
    bild.needsUpdate = true;
  }, [bild]);
  return bild;
}

function Inseln({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland', 'sand', 'platz', 'mauer']);
  const fels = useFelsbild();
  const haupt: Linie = useMemo(() => ({ proben: strecke.proben, ring: true, laenge: strecke.laenge }), [strecke]);
  const laeufe = useMemo(() => inselLaeufe(strecke), [strecke]);
  const kiel = useMemo(() => kielGeometrie(laeufe), [laeufe]);
  const kegel = useMemo(() => kegelPlan(strecke), [strecke]);
  const brocken = useMemo(() => ({ gras: kegelGeometrie(kegel.filter((k) => k.gras)), stein: kegelGeometrie(kegel.filter((k) => !k.gras)) }), [kegel]);
  // Oberseite neben der Fahrbahn bis zur Inselkante: in der Stadt Pflaster, im Garten und in der Ruine Wiese, an der Burg Stein.
  const oben = useMemo(() => {
    const w = new Map<Abtastung, number>();
    for (const lauf of laeufe) for (const pr of lauf) w.set(pr.q, pr.w);
    const mach = (arten: ReadonlySet<string>) =>
      [-1, 1].map((s) =>
        band(haupt, {
          von: (q) => s * (q.halb - 0.05),
          bis: (q) => s * (w.get(q) ?? q.halb),
          heben: -0.05,
          nimm: (q) => arten.has(q.art) && w.has(q),
          uvQuer: 6,
          uvLaengs: 6,
        }),
      );
    return { pflaster: mach(new Set(['platz', 'stadt'])), gras: mach(new Set(['garten', 'ruine'])), stein: mach(new Set(['burg', 'tunnel'])) };
  }, [haupt, laeufe]);
  useEffect(
    () => () => {
      kiel.dispose();
      [brocken.gras, brocken.stein].forEach((b) => [b.fels, b.deckel].forEach((g) => g.dispose()));
      Object.values(oben)
        .flat()
        .forEach((g) => g.dispose());
    },
    [kiel, brocken, oben],
  );
  return (
    <group>
      {[kiel, brocken.gras.fels, brocken.stein.fels].map((g, i) => (
        <mesh key={`f${i}`} geometry={g} receiveShadow castShadow>
          {/* Beidseitig: Die Querschnitte sind von Hand gebaut; so zeigt jede Fläche ihr Licht richtig. */}
          <meshStandardMaterial map={fels} vertexColors roughness={1} side={DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={brocken.gras.deckel} receiveShadow>
        <Stoff kachel={kacheln.umland} rau={1} ton="#9fd27a" />
      </mesh>
      <mesh geometry={brocken.stein.deckel} receiveShadow>
        <Stoff kachel={kacheln.platz} rau={0.95} ton="#efe6d8" />
      </mesh>
      {oben.pflaster.map((g, i) => (
        <mesh key={`p${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.platz} rau={0.95} ton="#e9e0d2" />
        </mesh>
      ))}
      {oben.gras.map((g, i) => (
        <mesh key={`g${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.umland} rau={1} ton="#9fd27a" />
        </mesh>
      ))}
      {oben.stein.map((g, i) => (
        <mesh key={`s${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton="#ddd2bf" />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Wolkenmeer
 * ------------------------------------------------------------------------ */

function Wolkenmeer({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const bild = useGemalt(256, 256, (g) => {
    g.fillStyle = '#eef4fb';
    g.fillRect(0, 0, 256, 256);
    const r = zufall(31);
    // Weiche Ballen, über die Kanten gespiegelt: Die Kachel wiederholt sich ohne Naht.
    for (let i = 0; i < 70; i += 1) {
      const x = r() * 256;
      const y = r() * 256;
      const rad = 14 + r() * 40;
      const hell = r() < 0.5;
      for (const dx of [-256, 0, 256]) {
        for (const dy of [-256, 0, 256]) {
          const v = g.createRadialGradient(x + dx, y + dy, rad * 0.1, x + dx, y + dy, rad);
          v.addColorStop(0, hell ? 'rgba(255,255,255,0.9)' : 'rgba(196,212,232,0.55)');
          v.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = v;
          g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
        }
      }
    }
  });
  useEffect(() => {
    bild.wrapS = RepeatWrapping;
    bild.wrapT = RepeatWrapping;
    bild.repeat.set(14, 14);
    bild.needsUpdate = true;
  }, [bild]);
  const geo = useMemo(() => new PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), []);
  useEffect(() => () => geo.dispose(), [geo]);
  // Das Meer zieht langsam: Stillstehende Wolken sehen aus wie ein Teppich.
  useFrame((_, dt) => {
    bild.offset.x += dt * 0.0018;
    bild.offset.y += dt * 0.0007;
  });
  return (
    <mesh geometry={geo} position={[mitte[0], MEER, mitte[1]]} receiveShadow>
      {/* Kaum Eigenleuchten: Hell genug ist es von der Sonne; mehr, und das Glühen (Bloom) machte alles milchig. */}
      <meshStandardMaterial map={bild} color="#c6d5e7" emissive="#dfe9f6" emissiveIntensity={0.06} roughness={1} />
    </mesh>
  );
}

/* --------------------------------------------------------------------------
 * Thronhalle
 * ------------------------------------------------------------------------ */

// Der Heckengang hatte bis zum 07.12.2026 eigene Laubwände links und rechts. Die Heckenbögen mit ihren Kübeln
// bilden den Gang aber schon allein, und die Wände dahinter sahen nur wie eine hohe grüne Mauer aus („wozu
// überhaupt diese Heckenwand, da ist doch Buschbogen und Kübel“, Robin). Ohne sie sieht man zwischen den Bögen
// auf Mühle und Burg.

/**
 * Anfang des Torgangs: der Tunnel unmittelbar vor der Thronhalle. Bis zum 07.12.2026 suchte die Aufstellung einen
 * Tunnel mit Umfeld „burg“ — seit die Zugbrücke ihr eigenes Umfeld hat, zählt der Torgang zu „bruecke“, und das
 * Torhaus fehlte ganz: Man fuhr in einen grauen Kasten mit Gitter, das oben als dünne Wand herausragte (Robin).
 */
export function torAnfang(strecke: Strecke): Abtastung | null {
  const p = strecke.proben;
  const i = p.findIndex((q) => q.art === 'burg');
  if (i <= 0) return null;
  let k = i - 1;
  if (p[k]!.art !== 'tunnel') return null;
  while (k > 0 && p[k - 1]!.art === 'tunnel') k -= 1;
  return p[k]!;
}

/**
 * Stirnwand am Ende der Thronhalle mit einem Tor, so breit wie die Fahrbahn. Bis zum 08.12.2026 hörten Wände, Decke
 * und Dach dort einfach auf: Man sah aus der Halle auf Himmel und Stadt, und von der Wendel aus standen die
 * Hallenwände als dünne Scheiben da („wände fehlen“, Robin). Drei Flächen: links und rechts vom Tor, darüber der Sturz.
 */
function stirnwand(strecke: Strecke): BufferGeometry[] {
  let ende: Abtastung | null = null;
  for (const q of strecke.proben) if (q.art === 'burg') ende = q;
  if (!ende) return [];
  const e = ende;
  // Linie quer über die Fahrbahn, von links nach rechts; ihr „quer“ zeigt dann längs der Strecke.
  const aussen = e.halb + 3.1;
  const tor = e.halb + 0.7;
  const punkt = (quer: number, s: number): Abtastung => ({ ...e, x: e.x - e.tz * quer, z: e.z + e.tx * quer, tx: -e.tz, tz: e.tx, s, neigung: 0 });
  const stueck = (von: number, bis: number, unten: number) =>
    wand(
      { proben: [punkt(von, 0), punkt(bis, bis - von)], ring: false, laenge: bis - von },
      { quer: () => 0, unten: () => e.y + unten, oben: () => e.y + 12.6, nimm: () => true, uvLaengs: 4, uvHoch: 4 },
    );
  return [stueck(-aussen, -tor, -0.5), stueck(tor, aussen, -0.5), stueck(-tor, tor, 8.6)];
}

function Bauten({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland', 'bande', 'mauer']);
  const haupt: Linie = useMemo(() => ({ proben: strecke.proben, ring: true, laenge: strecke.laenge }), [strecke]);
  const geos = useMemo(() => {
    const halle = (q: Abtastung) => q.art === 'burg';
    const torgang = torAnfang(strecke);
    return {
      // Thronhalle: hohe Wände, eine Holzdecke, ein roter Läufer.
      wand: [-1, 1].map((s) => wand(haupt, { quer: (q) => s * (q.halb + 2.4), unten: (q) => q.y - 0.1, oben: (q) => q.y + 12, nimm: halle, uvLaengs: 4, uvHoch: 4, nachInnen: true })),
      wandAussen: [-1, 1].map((s) => wand(haupt, { quer: (q) => s * (q.halb + 3), unten: (q) => q.y - 0.5, oben: (q) => q.y + 12.6, nimm: halle, uvLaengs: 4, uvHoch: 4 })),
      decke: [band(haupt, { von: (q) => q.halb + 3.1, bis: (q) => -(q.halb + 3.1), heben: 12, nimm: halle, uvQuer: 3, uvLaengs: 3 })],
      dach: [band(haupt, { von: (q) => -(q.halb + 3.1), bis: (q) => q.halb + 3.1, heben: 12.6, nimm: halle, uvQuer: 4, uvLaengs: 4 })],
      // Steinboden bis an die Wände, knapp über Fahrbahn und Grasstreifen (unter dem Läufer): Dort schaute Rasen durch —
      // „gegenüber vom Thron eine grüne Grasfläche, gehört da nicht hin“ (Robin, 07.12.2026).
      boden: [band(haupt, { von: (q) => -(q.halb + 2.5), bis: (q) => q.halb + 2.5, heben: 0.035, nimm: halle, uvQuer: 4, uvLaengs: 4 })],
      laeufer: [band(haupt, { von: () => -2.2, bis: () => 2.2, heben: 0.06, nimm: (q) => halle(q) || (q.art === 'tunnel' && torgang !== null && q.s >= torgang.s), uvQuer: 4, uvLaengs: 4 })],
      stirn: stirnwand(strecke),
    };
  }, [haupt, strecke]);
  useEffect(
    () => () =>
      Object.values(geos)
        .flat()
        .forEach((g) => g.dispose()),
    [geos],
  );
  return (
    <group>
      {geos.stirn.map((g, i) => (
        <mesh key={`st${i}`} geometry={g} receiveShadow castShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton="#efe3cf" beidseitig />
        </mesh>
      ))}
      {[...geos.wand, ...geos.wandAussen].map((g, i) => (
        <mesh key={`w${i}`} geometry={g} receiveShadow castShadow>
          <Stoff kachel={kacheln.mauer} rau={0.95} ton="#efe3cf" />
        </mesh>
      ))}
      {/* Blauer Schiefer wie die Turmdächer der Burg: Vom Gleitflug aus war das Dach eine graue Fläche. */}
      {geos.dach.map((g, i) => (
        <mesh key={`dd${i}`} geometry={g} receiveShadow castShadow>
          <Stoff kachel={kacheln.mauer} rau={0.8} ton="#5a74b8" />
        </mesh>
      ))}
      {geos.decke.map((g, i) => (
        <mesh key={`d${i}`} geometry={g}>
          <Stoff kachel={kacheln.bande} rau={0.85} ton="#9a6a40" beidseitig />
        </mesh>
      ))}
      {geos.boden.map((g, i) => (
        <mesh key={`bo${i}`} geometry={g} receiveShadow>
          <Stoff kachel={kacheln.mauer} rau={0.9} ton="#e9d9c4" />
        </mesh>
      ))}
      {geos.laeufer.map((g, i) => (
        <mesh key={`l${i}`} geometry={g} receiveShadow>
          <meshStandardMaterial color="#a8232f" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Aufstellung der Modelle
 * ------------------------------------------------------------------------ */

/**
 * Lose Platten unter dem Sockel, als Anteil der Modellhöhe. Beim Eckhaus liegen Bretter flach am Boden und reichen
 * 4 % tiefer als der Sockel. Der Fuß stand auf den Brettern, Haus und blauer Turm schwebten knapp eine Einheit
 * darüber (Robin, W1/W6, 07.12.2026). Um diesen Anteil versenkt, verschwinden die Bretter im Pflaster.
 */
const SOCKEL: Partial<Record<Modell, number>> = { eckhaus: 0.04 };

type Leicht = `${(typeof FERN)[number]}_fern`;
/** Je Modell die Teile; `<name>_fern` steht für Teile, die gleich die leichte Fassung zeigen. */
type Plan = Partial<Record<Modell | Leicht, Scharteil[]>>;

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>): Plan {
  const plan: Plan = {};
  const r = zufall(612);
  const da = (m: Modell) => fuss[m] !== undefined;
  const setze = (m: Modell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(SOCKEL[m] ? { ...t, boden: (t.boden ?? 0) - SOCKEL[m] * t.mass } : t);
  };
  /** Gleich die leichte Fassung: für Kleines, das man nur von oben und im Vorbeifahren sieht (Beete im Burghof). */
  const setzeLeicht = (m: (typeof FERN)[number], t: Scharteil) => {
    if (da(m)) (plan[`${m}_fern`] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const L = strecke.laenge;
  const umfeld = umfeldVon(strecke);
  /** Front zur Fahrbahn: Steht etwas auf Seite `seite`, schaut es nach −seite·n. */
  const zurStrasse = (o: { tx: number; tz: number }, seite: number) => zu(seite * o.tz, -seite * o.tx);
  const laengs = (o: { tx: number; tz: number }) => zu(o.tx, o.tz);

  /* Himmelsstadt: hohe Häuser Wand an Wand direkt an der Kante — nur die Fassade zählt. */
  const HAEUSER: readonly { m: Modell; hoch: [number, number]; gewicht: number }[] = [
    { m: 'haus_breit', hoch: [15, 19], gewicht: 3 },
    { m: 'haus_schmal', hoch: [16, 21], gewicht: 3 },
    { m: 'haus_laden', hoch: [13, 16], gewicht: 2 },
    { m: 'eckhaus', hoch: [15, 18], gewicht: 2 },
    { m: 'haus_turm', hoch: [22, 28], gewicht: 1 },
  ];
  const summe = HAEUSER.filter((h) => da(h.m)).reduce((a, h) => a + h.gewicht, 0);
  const waehle = () => {
    let x = r() * summe;
    for (const h of HAEUSER) {
      if (!da(h.m)) continue;
      x -= h.gewicht;
      if (x <= 0) return h;
    }
    return null;
  };
  for (const seite of [-1, 1]) {
    let vorher: Modell | null = null;
    for (let s = 0; s < L; ) {
      const q0 = abtastungBei(strecke, s);
      if (q0.art !== 'stadt') {
        s += 1;
        continue;
      }
      let h = waehle();
      for (let i = 0; i < 3 && h && h.m === vorher; i += 1) h = waehle();
      if (!h) break;
      const f = fuss[h.m]!;
      const m = h.hoch[0] + r() * (h.hoch[1] - h.hoch[0]);
      const breite = f.breite * m;
      const mitte = s + breite / 2;
      const q = abtastungBei(strecke, mitte);
      const vorn = q.halb + 1.25;
      const o = ortAufWeg(strecke, mitte, seite * (vorn + (f.tiefe * m) / 2));
      if (q.art === 'stadt' && freiVonStrecke(strecke, o.x, o.z, vorn - 0.2) && frei(o.x, o.z, breite * 0.4)) {
        merke(o.x, o.z, breite * 0.4);
        setze(h.m, { x: o.x, y: o.z, boden: q.y - 0.2, mass: m, dreh: zurStrasse(o, seite) });
        vorher = h.m;
      }
      s += breite + 0.05;
    }
  }
  // Zwei Brückenhäuser überspannen die Gassen: Torbögen, unter denen man hindurchfährt.
  if (da('brueckenhaus')) {
    for (const s of [150, L - 100]) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'stadt') continue;
      const o = ortAufWeg(strecke, s, 0);
      // Die Durchfahrt ist gut die Hälfte der Breite: so groß, dass sie Fahrbahn und Gehsteig überspannt.
      const m = (2 * q.halb + 3.5) / (0.55 * fuss.brueckenhaus!.breite);
      setze('brueckenhaus', { x: o.x, y: o.z, boden: q.y - 0.2, mass: m, dreh: laengs(o) });
    }
  }

  /* Plätze: Marktstände und Wimpelmasten hinter der Bande, Urnen und Laternen dazwischen. */
  for (let s = 4; s < L; s += 9) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'platz') continue;
    for (const seite of [-1, 1]) {
      const wahl: Modell = Math.round(s / 9) % 3 === 0 ? 'wimpelmast' : Math.round(s / 9) % 3 === 1 ? 'marktstand' : 'urne';
      const quer = q.halb + 4.5 + (wahl === 'marktstand' ? 2.2 : 0.9);
      const o = ortAufWeg(strecke, s, seite * quer);
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 4.4) || !frei(o.x, o.z, 1.6)) continue;
      merke(o.x, o.z, 1.6);
      const m = wahl === 'wimpelmast' ? 7.5 : wahl === 'marktstand' ? 3.6 : 2.2;
      setze(wahl, { x: o.x, y: o.z, boden: q.y - 0.05, mass: m, dreh: zurStrasse(o, seite) });
    }
  }
  /* Laternen an der Burgbrücke, abwechselnd links und rechts gleich hinter dem Geländer. */
  for (let s = 0, n = 0; s < L; s += 14, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'bruecke' || q.y < 3) continue;
    const seite = n % 2 === 0 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 0.75));
    setze('laterne', { x: o.x, y: o.z, boden: q.y - 0.9, mass: 4.4, dreh: zurStrasse(o, seite) });
  }

  /* Kanonen: zwei Stück links und rechts der Abschussstelle, beide zielen zu den Gärten.
     Eine auf der Fahrbahn war schöner gedacht, aber die Kamera steckte beim Abschuss im Rohr. */
  for (const kn of strecke.kanonen) {
    const q = abtastungBei(strecke, kn.s);
    for (const seite of [-1, 1]) {
      // Hinter der Platzbande (halb + 4,5), sonst führe man durch die Lafette.
      const o = ortAufWeg(strecke, kn.s - 5, seite * (q.halb + 6));
      // Das Modell hat die Mündung hinten (−Z, erste Probe): darum um 180° gedreht.
      setze('kanone', { x: o.x, y: o.z, boden: o.y - 0.1, mass: 6.5, dreh: laengs(o) + 180 + seite * 6 });
    }
  }

  /* Hängende Gärten: Balustraden mit Blumen als Rand, Urnen, Mühle und Brunnen, der Heckengang aus Bögen. */
  for (let s = 0; s < L; ) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'garten' || !da('terrasse')) {
      s += 1;
      continue;
    }
    const m = 3.1;
    const breite = fuss.terrasse!.breite * m;
    for (const seite of [-1, 1]) {
      const o = ortAufWeg(strecke, s + breite / 2, seite * (q.halb + 1.7 + (fuss.terrasse!.tiefe * m) / 2));
      if (freiVonStrecke(strecke, o.x, o.z, q.halb + 1.5)) setze('terrasse', { x: o.x, y: o.z, boden: q.y - 0.1, mass: m, dreh: zurStrasse(o, seite) });
    }
    s += breite + (r() < 0.25 ? 3.2 : 0.1);
  }
  for (let s = 0; s < L; s += 6.5) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'tunnel' || umfeld(q) !== 'garten' || !da('heckenbogen')) continue;
    const o = ortAufWeg(strecke, s, 0);
    const m = (2 * q.halb + 3.4) / fuss.heckenbogen!.breite;
    // Die Kübel des Modells reichen innen bis 36 % der halben Breite: So skaliert standen sie fast 3 tief
    // auf der Fahrbahn, und die Kamera fuhr im Rundgang (07.12.) sekundenlang durch Laub und Topf.
    // Nur in die Breite ziehen, bis die Öffnung die Fahrbahn freigibt; Höhe und Tiefe bleiben.
    const breit = (2 * (q.halb + 0.4)) / BOGEN_OFFEN / (m * fuss.heckenbogen!.breite);
    // 0,5 tief: Der Belag fällt zum Rand hin ab, und die Kübel standen außen mit einem Lichtspalt darunter
    // („schweben alle“, Robin, 08.12.2026).
    setze('heckenbogen', { x: o.x, y: o.z, boden: q.y - 0.5, mass: m, dreh: laengs(o), breit: Math.max(1, breit), lang: 1 });
  }
  // Ruinengang (09.12.2026): Bis dahin stand im Tunnel der Ruine ein grauer Steinkasten aus Hochwänden und einer
  // Decke quer darüber — genau die Kastentunnel, die Robin am 07.12. nicht mehr wollte („integrierte Portale“).
  // Jetzt tragen efeubewachsene Torbögen (Tripo) den Gang, wie die Heckenbögen im Garten.
  for (let s = 0; s < L; s += TOR_ABSTAND) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'tunnel' || umfeld(q) !== 'ruine' || !da('ruinentor')) continue;
    const o = ortAufWeg(strecke, s, 0);
    // So groß, dass die Öffnung die Fahrbahn samt Rand freigibt; die Pfeiler stehen außerhalb. Halb so tief wie
    // geliefert: Volle Tiefe wären fast 10 m Pfeiler längs der Fahrbahn, und die Tore liefen ineinander.
    const m = (2 * (q.halb + 0.3)) / (TOR_OFFEN * fuss.ruinentor!.breite * TOR_BREIT);
    setze('ruinentor', { x: o.x, y: o.z, boden: q.y - 0.4, mass: m, dreh: laengs(o), breit: TOR_BREIT, lang: 0.55 });
  }
  const garten = (s: number, quer: number, modell: Modell, m: number) => {
    const o = ortAufWeg(strecke, s, quer);
    const q = abtastungBei(strecke, s);
    if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 2) || !frei(o.x, o.z, m * 0.4)) return;
    merke(o.x, o.z, m * 0.4);
    setze(modell, { x: o.x, y: o.z, boden: q.y - 0.1, mass: m, dreh: zurStrasse(o, Math.sign(quer)) });
  };
  garten(400, 19, 'muehle', 16);
  garten(565, 20, 'muehle', 14);
  garten(450, -16, 'brunnen', 5.5);
  garten(250, -13, 'brunnen', 5);
  for (const s of [360, 420, 480, 540, 590]) garten(s, (Math.round(s / 60) % 2 === 0 ? 1 : -1) * 12, 'urne', 2.4);

  /* Ruine: Säulenstümpfe, Bögen und Mauerreste, ein Ritter-Pinguin hält Wache. */
  for (let s = 0, n = 0; s < L; s += 6.5, n += 1) {
    const q = abtastungBei(strecke, s);
    // Auch neben dem Ruinengang: Zwischen den Toren sieht man hinaus, und dort soll Ruine stehen, nicht Leere.
    if (q.art !== 'ruine' && !(q.art === 'tunnel' && umfeld(q) === 'ruine')) continue;
    for (const seite of [-1, 1]) {
      const wahl: Modell = (n + (seite > 0 ? 1 : 0)) % 4 === 0 ? 'ruinenwand' : (n + (seite > 0 ? 1 : 0)) % 4 === 2 ? 'ruinenbogen' : 'ruinensaeule';
      const m = wahl === 'ruinensaeule' ? 6 + r() * 3 : wahl === 'ruinenbogen' ? 9 : 7.5;
      const tiefe = (fuss[wahl]?.tiefe ?? 0.5) * m;
      const o = ortAufWeg(strecke, s, seite * (q.halb + 2.9 + tiefe / 2));
      if (!freiVonStrecke(strecke, o.x, o.z, q.halb + 2.6) || !frei(o.x, o.z, 1.8)) continue;
      merke(o.x, o.z, 1.8);
      setze(wahl, { x: o.x, y: o.z, boden: q.y - 0.15, mass: m, dreh: zurStrasse(o, seite) + (r() - 0.5) * 12 });
    }
  }
  for (const [s, seite] of [
    [790, 1],
    [905, -1],
    [1008, 1],
    [1008, -1],
  ] as const) {
    const q = abtastungBei(strecke, s);
    const o = ortAufWeg(strecke, s, seite * (q.halb + 3.2));
    setze('ritter', { x: o.x, y: o.z, boden: q.y - 0.1, mass: 5.5, dreh: zurStrasse(o, seite) });
  }

  /* Die Burg: Torhaus über der Einfahrt, Mauern links und rechts, Türme an den Ecken. */
  const tor = torAnfang(strecke);
  if (tor && da('torhaus')) {
    const m = (2 * tor.halb + 4) / (0.62 * fuss.torhaus!.breite);
    const zurueck = zu(-tor.tx, -tor.tz);
    // 1,9 tiefer: Zugbrücke und Bohlenboden im Tor lagen sonst bis 1,8 über der Fahrbahn, und das Kart fuhr in
    // ihnen statt auf ihnen („hat keine Hitbox“, Robin, 08.12.2026). Das Torhaus steht dafür tiefer im Boden, was
    // man am Sockel nicht sieht.
    setze('torhaus', { x: tor.x, y: tor.z, boden: tor.y - 2.05, mass: m, dreh: zurueck });
    const breit = fuss.torhaus!.breite * m;
    if (da('burgmauer')) {
      const mm = 11;
      const stueck = fuss.burgmauer!.breite * mm;
      for (const seite of [-1, 1]) {
        for (let k = 0; k < 3; k += 1) {
          const quer = seite * (breit / 2 + stueck * (k + 0.5) - 0.6);
          setze('burgmauer', { x: tor.x - tor.tz * quer, y: tor.z + tor.tx * quer, boden: tor.y - 0.3, mass: mm, dreh: zurueck });
        }
        const ecke = seite * (breit / 2 + stueck * 3 + 1.5);
        setze('burgturm', { x: tor.x - tor.tz * ecke, y: tor.z + tor.tx * ecke, boden: tor.y - 0.3, mass: 19, dreh: zurueck });
      }
    }
  }
  // Thronhalle: Säulen vor den Wänden, Banner, Kronleuchter über der Mitte, der Thron am Ende.
  for (let s = 0, n = 0; s < L; s += 7, n += 1) {
    const q = abtastungBei(strecke, s);
    if (q.art !== 'burg') continue;
    for (const seite of [-1, 1]) {
      // Die Säule ist 0,42 ihrer Höhe breit: bei 10 hoch ein Sockel von gut 2 Halbmesser. Sie steht so weit
      // außen, dass der Sockel vor der Fahrbahn endet — bei halb + 1,75 und 11,8 hoch ragte er 0,75 hinein
      // und füllte am Handy das halbe Bild (Robin, 07.12.2026).
      const o = ortAufWeg(strecke, s, seite * (q.halb + 2.4));
      setze('saeule', { x: o.x, y: o.z, boden: q.y - 0.05, mass: 10, dreh: zurStrasse(o, seite) });
      const b = ortAufWeg(strecke, s + 3.5, seite * (q.halb + 2.6));
      setze('banner', { x: b.x, y: b.z, boden: q.y + 4.2, mass: 5.5, dreh: zurStrasse(b, seite) });
    }
    if (n % 2 === 0) {
      const o = ortAufWeg(strecke, s + 3.5, 0);
      setze('kronleuchter', { x: o.x, y: o.z, boden: q.y + 7.6, mass: 4.2, dreh: laengs(o) });
    }
  }
  {
    const halle = strecke.proben.filter((q) => q.art === 'burg');
    const ende = halle[halle.length - 1];
    if (ende) {
      const quer = ende.halb + 1.2;
      // Auf der Außenseite der Kurve, die in den Turm führt — dort schaut man beim Einlenken hin.
      const o = ortAufWeg(strecke, ende.s - 6, -quer);
      setze('thron', { x: o.x, y: o.z, boden: ende.y - 0.05, mass: 6.5, dreh: zurStrasse(o, -1) });
    }
  }
  // Der Turm in der Mitte der Wendel: Die Straße schraubt sich um ihn hinauf.
  {
    const wendel = strecke.proben.filter((q) => q.art === 'mauer');
    if (wendel.length > 0 && da('burgturm')) {
      let x = 0;
      let z = 0;
      const unten = wendel.filter((q) => q.y < 18);
      for (const q of unten) {
        x += q.x;
        z += q.z;
      }
      x /= unten.length;
      z /= unten.length;
      let innen = Infinity;
      // 2,5 Luft zur Fahrbahn: Mit 0,8 klebte der Turm samt Blumen und Erkern an der Straße und füllte am
      // Handy das rechte Drittel, sobald die Kamera um ihn herumfuhr (Robin, 07.12.2026).
      for (const q of unten) innen = Math.min(innen, Math.hypot(q.x - x, q.z - z) - q.halb - 2.5);
      const m = Math.min(62, (2 * innen) / fuss.burgturm!.breite);
      setze('burgturm', { x, y: z, boden: HOF_OBEN, mass: m, dreh: 20 });
    }
  }
  // Ringmauer um die Burginsel: Erst sie macht aus dem Felsen einen Burghof. Wo die Straße
  // hindurchführt (Zugbrücke, Burgbrücke, Turm), bleibt eine Lücke.
  if (da('burgmauer') && da('burgturm')) {
    const mm = 8;
    const stueck = fuss.burgmauer!.breite * mm;
    const rand = BURGHOF.r * 0.9;
    const schritte = Math.floor((2 * Math.PI * rand) / stueck);
    for (let i = 0; i < schritte; i += 1) {
      const w = (i / schritte) * Math.PI * 2;
      const x = BURGHOF.x + Math.cos(w) * rand;
      const z = BURGHOF.z + Math.sin(w) * rand;
      const l = lageAuf(strecke, x, z);
      if (Math.abs(l.quer) < l.halb + stueck * 0.6) continue;
      // Front nach außen: Man sieht die Mauer vom Gleitflug und von der Burgbrücke aus.
      setze('burgmauer', { x, y: z, boden: 5.6, mass: mm, dreh: zu(Math.cos(w), Math.sin(w)) });
      const tx = BURGHOF.x + Math.cos(w) * (rand + 1);
      const tz = BURGHOF.z + Math.sin(w) * (rand + 1);
      // Der Eckturm ist 15 hoch und endet damit genau auf Höhe des Wehrgangs (22). Stand er neben dem
      // Wehrgang, schob sich seine Krone samt Blumen als rosa Klotz ins Bild (Robin, 07.12.2026) —
      // deshalb mit seinem halben Durchmesser und 3 Luft Abstand zur Fahrbahn.
      const lt = lageAuf(strecke, tx, tz);
      const turmFrei = Math.abs(lt.quer) > lt.halb + (fuss.burgturm!.breite * 15) / 2 + 3;
      if (i % 4 === 0 && turmFrei && frei(x, z, 3)) {
        merke(x, z, 3);
        setze('burgturm', { x: tx, y: tz, boden: 5.6, mass: 15, dreh: zu(Math.cos(w), Math.sin(w)) });
      }
    }
  }
  /* Burghof innen: Vom Gleitflug aus sah man eine leere Steinfläche (Probe 06.12. abends). Jetzt
     Rasen mit Häusern an der Mauer, einem Brunnen, Ständen, Beeten und Wimpeln dazwischen. */
  {
    const B = HOF_OBEN;
    const zurMitte = (x: number, z: number) => zu(BURGHOF.x - x, BURGHOF.z - z);
    // Neben der Fahrbahn bleibt Luft: Thronhalle und Wehrgang stehen bis halb + 3, dazu der Sturzraum.
    const abseits = (x: number, z: number, rand: number) => {
      const l = lageAuf(strecke, x, z);
      return Math.abs(l.quer) > l.halb + rand && freiVonStrecke(strecke, x, z, l.halb + rand);
    };
    const KLEIN = (['haus_breit', 'haus_schmal', 'haus_laden', 'eckhaus'] as const).filter(da);
    for (let w = 0.1; KLEIN.length > 0 && w < Math.PI * 2; ) {
      const m = KLEIN[Math.floor(r() * KLEIN.length)]!;
      const hoch = 10 + r() * 4;
      const f = fuss[m]!;
      const breite = f.breite * hoch;
      const rr = BURGHOF.r * 0.9 - 1.5 - (f.tiefe * hoch) / 2;
      const x = BURGHOF.x + Math.cos(w) * rr;
      const z = BURGHOF.z + Math.sin(w) * rr;
      if (abseits(x, z, breite * 0.5 + 3) && frei(x, z, breite * 0.45)) {
        merke(x, z, breite * 0.45);
        // Volle Fassung: Aus dem Hof heraus fährt man nah an ihnen vorbei, die leichte wirkte dort zerknittert.
        setze(m, { x, y: z, boden: B - 0.1, mass: hoch, dreh: zurMitte(x, z) });
      }
      w += (breite + 0.4) / rr;
    }
    // Der Brunnen steht möglichst mittig: der erste freie Platz, von der Hofmitte nach außen gesucht.
    if (da('brunnen')) {
      suche: for (let d = 0; d < BURGHOF.r * 0.6; d += 4) {
        for (let k = 0; k < 12; k += 1) {
          const x = BURGHOF.x + Math.cos((k / 12) * Math.PI * 2) * d;
          const z = BURGHOF.z + Math.sin((k / 12) * Math.PI * 2) * d;
          if (abseits(x, z, 7) && frei(x, z, 5)) {
            merke(x, z, 6);
            setze('brunnen', { x, y: z, boden: B - 0.05, mass: 4.5, dreh: r() * 360 });
            break suche;
          }
        }
      }
    }
    const DEKO: readonly { m: Modell; mass: number; rad: number; gewicht: number }[] = [
      { m: 'marktstand', mass: 3.4, rad: 2.6, gewicht: 3 },
      { m: 'terrasse', mass: 2.6, rad: 2.4, gewicht: 3 },
      { m: 'wimpelmast', mass: 7, rad: 1.2, gewicht: 2 },
      { m: 'urne', mass: 1.8, rad: 1, gewicht: 2 },
      { m: 'laterne', mass: 4.4, rad: 0.9, gewicht: 2 },
      { m: 'ritter', mass: 5.5, rad: 1.4, gewicht: 1 },
    ];
    const da2 = DEKO.filter((d) => da(d.m));
    const summe2 = da2.reduce((a, d) => a + d.gewicht, 0);
    // Raster 9: Bei 7 stand der Hof voll, und nahe der Burg kam das Bild über 1 Mio. Dreiecke.
    for (let gx = -BURGHOF.r; gx <= BURGHOF.r; gx += 9) {
      for (let gz = -BURGHOF.r; gz <= BURGHOF.r; gz += 9) {
        const x = BURGHOF.x + gx + (r() - 0.5) * 4;
        const z = BURGHOF.z + gz + (r() - 0.5) * 4;
        if (Math.hypot(x - BURGHOF.x, z - BURGHOF.z) > BURGHOF.r * 0.68 || r() < 0.2) continue;
        let k = r() * summe2;
        const d = da2.find((e) => (k -= e.gewicht) <= 0);
        if (!d || !abseits(x, z, 3 + d.rad) || !frei(x, z, d.rad)) continue;
        merke(x, z, d.rad);
        // Stände und Statuen schauen zum Brunnen in der Mitte, der Rest steht, wie er fällt.
        const dreh = d.m === 'marktstand' || d.m === 'ritter' ? zurMitte(x, z) : r() * 360;
        // Die Beete gleich leicht: Mit vollen Terrassen kostete der Hof ~300k Dreiecke (Messung 06.12.).
        if (d.m === 'terrasse') setzeLeicht('terrasse', { x, y: z, boden: B - 0.05, mass: d.mass, dreh });
        else setze(d.m, { x, y: z, boden: B - 0.05, mass: d.mass, dreh });
      }
    }
  }
  setze('wolkenburg', { x: WOLKENBURG.x, y: WOLKENBURG.z, boden: WOLKENBURG.boden, mass: WOLKENBURG.hoch, dreh: 180 });

  /* Ferne Inseln rundherum, damit der Horizont nicht leer ist (Robin: „offene Inseln mit Horizont“). */
  const mx = strecke.proben.reduce((a, q) => a + q.x, 0) / strecke.proben.length;
  const mz = strecke.proben.reduce((a, q) => a + q.z, 0) / strecke.proben.length;
  const FERNE: readonly Modell[] = ['insel_baum', 'insel_haus', 'insel_platte'];
  for (let i = 0, versuch = 0; i < 22 && versuch < 200; versuch += 1) {
    const w = r() * Math.PI * 2;
    const d = 150 + r() * 260;
    const x = mx + Math.cos(w) * d;
    const z = mz + Math.sin(w) * d;
    const l = lageAuf(strecke, x, z);
    if (Math.abs(l.quer) < 45 || !frei(x, z, 30)) continue;
    // Nicht vor die Wolkenburg: Sie soll von allen Seiten frei stehen.
    if ((x - WOLKENBURG.x) ** 2 + (z - WOLKENBURG.z) ** 2 < 110 ** 2) continue;
    merke(x, z, 30);
    const m = FERNE[i % 3]!;
    const hoch = m === 'insel_platte' ? 4 + r() * 3 : 22 + r() * 22;
    setze(m, { x, y: z, boden: -14 + r() * 50, mass: hoch, dreh: r() * 360 });
    i += 1;
  }
  return plan;
}

/**
 * Rauch beim Abschuss: Eine weiße Wolke quillt aus der Mündung und verweht in
 * der ersten Viertel des Flugs. Ohne sie verschwindet das Kart einfach in der
 * Kanone und taucht in der Luft wieder auf.
 */
function Kanonenrauch({ strecke, rennen }: { strecke: Strecke; rennen: React.RefObject<Rennen> }): React.JSX.Element | null {
  const wolken = useRef<(Mesh | null)[]>([]);
  // Je Kanone drei Wolken: über der Abschussstelle und an beiden Mündungen (Aufstellung: kn.s − 5, quer ±(halb + 6)).
  const muendung = useMemo(
    () =>
      strecke.kanonen.map((kn) => {
        const halb = abtastungBei(strecke, kn.s).halb;
        return [ortAufWeg(strecke, kn.s + 4, 0), ortAufWeg(strecke, kn.s - 1, -(halb + 6)), ortAufWeg(strecke, kn.s - 1, halb + 6)].map((o) => ({ x: o.x, y: o.y + 4.5, z: o.z }));
      }),
    [strecke],
  );
  const bild = useGemalt(64, 64, (g) => {
    const v = g.createRadialGradient(32, 32, 4, 32, 32, 31);
    v.addColorStop(0, 'rgba(255,255,255,0.95)');
    v.addColorStop(0.6, 'rgba(240,240,240,0.6)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(0, 0, 64, 64);
  });
  useFrame(() => {
    strecke.kanonen.forEach((_, nr) => {
      // Der jüngste Abschuss zählt: Fliegen zwei kurz hintereinander, quillt die Wolke neu auf.
      let t = Infinity;
      let flieger: { x: number; y: number; z: number } | null = null;
      for (const f of rennen.current.fahrer) {
        if (f.kart.kanoneNr === nr && f.kart.kanone >= 0 && f.kart.kanone < t) {
          t = f.kart.kanone;
          flieger = f.kart;
        }
      }
      const a = t / 0.45;
      // Die große Wolke zieht dem Kart hinterher (zwischen Mündung und Kart): An der Mündung allein
      // lag sie schon unter dem Bildrand, sobald die Kamera mit dem Kart abhob.
      const mitte = wolken.current[nr * 3];
      const start = muendung[nr]?.[0];
      if (mitte && start && flieger) mitte.position.set(start.x + (flieger.x - start.x) * 0.7, start.y + (flieger.y - 1 - start.y) * 0.7, start.z + (flieger.z - start.z) * 0.7);
      for (let k = 0; k < 3; k += 1) {
        const m = wolken.current[nr * 3 + k];
        if (!m) continue;
        m.visible = a < 1;
        if (!m.visible) continue;
        m.scale.setScalar((k === 0 ? 4 : 2.5) + a * (k === 0 ? 18 : 10));
        (m.material as MeshBasicMaterial).opacity = 0.9 * (1 - a);
      }
    });
  });
  if (muendung.length === 0) return null;
  return (
    <group>
      {muendung.flat().map((o, i) => (
        <sprite
          key={i}
          ref={(m) => {
            wolken.current[i] = m as unknown as Mesh | null;
          }}
          position={[o.x, o.y, o.z]}
          visible={false}
        >
          <spriteMaterial map={bild} transparent depthWrite={false} opacity={0} />
        </sprite>
      ))}
    </group>
  );
}

/** Drei Luftschiffe ziehen langsame Kreise um die Strecke. */
function Luftschiffe({ modell, mitte }: { modell: Object3D | undefined; mitte: [number, number] }): React.JSX.Element | null {
  const gruppe = useRef<Group>(null);
  const schiffe = useMemo(() => {
    if (!modell) return [];
    return [
      { r: 260, h: 58, v: 0.022, w: 0.4, m: 20 },
      { r: 330, h: 44, v: -0.016, w: 2.6, m: 24 },
      { r: 210, h: 78, v: 0.028, w: 4.4, m: 16 },
    ].map((s) => ({ ...s, o: modell.clone() }));
  }, [modell]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (const s of schiffe) {
      const w = s.w + t * s.v;
      s.o.position.set(mitte[0] + Math.cos(w) * s.r, s.h + Math.sin(t * 0.4 + s.w) * 1.5, mitte[1] + Math.sin(w) * s.r);
      // Die Nase (+Z) zeigt entlang der Kreisbahn.
      const dx = -Math.sin(w) * Math.sign(s.v);
      const dz = Math.cos(w) * Math.sign(s.v);
      s.o.rotation.set(0, Math.atan2(dx, dz), 0);
      s.o.scale.setScalar(s.m);
    }
  });
  if (schiffe.length === 0) return null;
  return (
    <group ref={gruppe}>
      {schiffe.map((s, i) => (
        <primitive key={i} object={s.o} />
      ))}
    </group>
  );
}

/**
 * Gemalte Aufsteller (Robin, 07.12.: drei Schichten wie in den anderen Welten). Zwei Sorten:
 * Wolkenbänke stehen auf dem Wolkenmeer zwischen den Inseln — das flache Meer bekommt so
 * Ballen, die beim Fahren gegeneinander wandern. Und die fernen Steinplatten (insel_platte)
 * waren leere Tische in der Luft; jetzt steht auf jeder ein Blütenhain, eine Mühle, ein
 * Zypressengarten, ein Tempel oder ein Wasserfall. Alles mindestens 40 neben der Fahrbahn,
 * damit man an keinem nah genug vorbeifährt, um zu sehen, dass er flach ist.
 */
function wolkenAufsteller(strecke: Strecke, mitte: [number, number], plan: Plan, fuss: Partial<Record<Modell, Fuss>>): Aufstellung[] {
  const r = zufall(9090);
  const aus: Aufstellung[] = [];
  const breite = fuss.insel_platte?.breite ?? 0;
  for (const t of plan.insel_platte ?? []) {
    if (!breite) break;
    const teil = Math.floor(r() * 5);
    // Höchstens 70 % der Plattenbreite, sonst ragt das Bild seitlich über die Kante in die Luft.
    const hoehe = Math.min(10 + r() * 8, (t.mass * breite * 0.7) / WOLKE_ATLAS[teil]!.seiten);
    // Die Steinfläche der Platte liegt bei 0,64 ihrer Höhe, darüber stehen nur die Blumenbüsche. Mit „Höhe − 0,4“
    // stand das Bild auf den Büschen, und der Tempel schwebte über der Platte (Robin, 08.12.2026: „schwebt“).
    aus.push({ x: t.x, z: t.y, y: (t.boden ?? 0) + t.mass * 0.62, teil, hoehe, spiegel: r() < 0.5 });
  }
  for (let i = 0, versuch = 0; i < 30 && versuch < 400; versuch += 1) {
    const w = r() * Math.PI * 2;
    const d = 60 + r() * 300;
    const x = mitte[0] + Math.cos(w) * d;
    const z = mitte[1] + Math.sin(w) * d;
    const hoehe = 12 + r() * 12;
    const spiegel = r() < 0.5;
    if (!freiVonStrecke(strecke, x, z, 40) || (x - WOLKENBURG.x) ** 2 + (z - WOLKENBURG.z) ** 2 < 90 ** 2) continue;
    if (aus.some((a) => (a.x - x) ** 2 + (a.z - z) ** 2 < 40 ** 2)) continue;
    // Fuß knapp unter dem Meer: Die flache Unterkante der gemalten Wolke verschwindet darin.
    aus.push({ x, z, y: MEER - 1.5, teil: 5, hoehe, spiegel });
    i += 1;
  }
  return aus;
}

export function Wolkenwelt({ strecke, mitte, rennen }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const geladen = useModelle(WUENSCHE, '/kart/wolke');
  const modelle = useMemo(() => ({ fertig: geladen.fertig, modelle: ohneHd(geladen.modelle) }), [geladen.fertig, geladen.modelle]);
  const fuss = useMemo(() => {
    if (!modelle.fertig) return null;
    const out: Partial<Record<Modell, Fuss>> = {};
    for (const m of MODELLE) {
      const o = modelle.modelle[m];
      if (o) out[m] = miss(o);
    }
    return out;
  }, [modelle.fertig, modelle.modelle]);
  const plan = useMemo(() => (fuss ? aufstellung(strecke, fuss) : null), [strecke, fuss]);
  const aufsteller = useMemo(() => (plan && fuss ? wolkenAufsteller(strecke, mitte, plan, fuss) : []), [strecke, mitte, plan, fuss]);
  return (
    <group>
      <Wolkenmeer mitte={mitte} />
      <Inseln strecke={strecke} />
      <Bauten strecke={strecke} />
      {plan &&
        (Object.entries(plan) as [Modell | Leicht, Scharteil[]][]).map(([name, teile]) => {
          const modell = modelle.modelle[name];
          if (!modell || teile.length === 0) return null;
          const grund = name.replace(/_fern$/, '') as Modell;
          const sicht = IMMER.has(grund) ? 2000 : QUALITAET.sicht;
          return <Kachelschar key={name} name={name} modell={modell} fern={modelle.modelle[`${name}_fern`]} teile={teile} sicht={sicht} schatten={QUALITAET.alleSchatten ? grund !== 'wolkenburg' : !OHNE_SCHATTEN.has(grund)} />;
        })}
      <Aufsteller bild="/kart/wolke/kulisse/aufsteller.webp" atlas={WOLKE_ATLAS} orte={aufsteller} />
      <Luftschiffe modell={modelle.modelle.luftschiff} mitte={mitte} />
      <Kanonenrauch strecke={strecke} rennen={rennen} />
    </group>
  );
}


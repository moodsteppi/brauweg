/**
 * Die Welt des Eisberg-Gletschers (Kartrennen, Cup 3, 09.12.2026; Bauplan docs/KART-EISBERG.md): die Heimat der
 * Pinguine in der Polardämmerung.
 *
 * Wie Hof, Bucht, Bergwerk und Markt ersetzt sie Deko, Weide, Festschmuck und Rand (`eigeneWelt`):
 * - **Höhenfeld** (`eisbodenVon`): Schelfeis am Ufer, im Norden und innerhalb der Runde der Gletscher, rundum hoch,
 *   im Süden das offene Meer. An der Fahrbahn eben, über der Höhle geschlossenes Eis (ein Deckel schließt das Loch
 *   wie beim Stollen im Bergwerk), unter den Brücken der Plateaustraße zwei tiefe Spalten mit senkrechten Wänden.
 * - **Fahrbahn**: Schneepiste und Eisrutsche zeichnet diese Welt selbst (Kacheln der Golf-Eiswelt), gesäumt von einem
 *   Schneewall bzw. den hohen, blauen Eiswänden der Rutsche.
 * - **Meer und Schollen**: Unter der Schollenbrücke treiben flache Schollen, weiter draußen Eisschollen mit Robben,
 *   Walrossen und Pinguinen, rundum Eisberge bis an den Horizont.
 * - **Kristallhöhle**: ein Gewölbe aus Eis um den Tunnel, Eiszapfen, leuchtende Kristalle; drinnen dimmt
 *   `Hoehlenlicht` Sonne und Himmel, damit die Kristalle leuchten.
 * - **Polarlicht** (`Polarlicht`, in Buehne.tsx über dem Panorama): wehende Vorhänge aus Licht, im Shader bewegt.
 * - **Aufstellung**: Iglu-Dorf mit Pinguin-Fans am Start, Eiswände Wand an Wand an jeder Bergseite des Gletschers
 *   („Häuserschlucht-Maßstab“: kein leeres Weiß), Schneewehen und Eisnadeln auf der Talseite, Tannen unten.
 */

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  AdditiveBlending,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  type InstancedMesh,
  type Light,
  Matrix4,
  type Object3D,
  OctahedronGeometry,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  type Texture,
  Vector3,
} from 'three';

import { kursVon } from '../../golf/neu/kurse3d';
import { type Scharteil, useKacheln, useModelle } from '../../golf/neu/stoffe';
import type { Rennen } from '../rennen';
import { type Abtastung, type Strecke, abtastungBei, hatFahrbahn, ortAufWeg } from '../strecke';
import { BUCHT, EIS_WASSER, LAGUNE, PLATEAU, SPALTEN } from '../strecken';
import { Laternenlicht } from './Abendlicht';
import { fussAmHang } from './Aufsteller';
import { zufall } from './gemeinsam';
import { band, hoeheBei, type Linie } from './geometrie';
import { HD_BURGHOF, hdWuensche, ohneHd } from './hd';
import { naechsteAller } from './Hofwelt';
import { Kachelschar } from './Kachelschar';
import { QUALITAET } from './qualitaet';
import { type Fuss, fbm, glatt, innenTest, miss, zu } from './welthelfer';

/** Kacheln der Golf-Eiswelt: festgefahrener Schnee (`bahn`), blankes Eis, Schneefeld (`umland`), Wasser. */
const EIS_KURS = kursVon('eisberg');

/** Lichte Höhe der Kristallhöhle über der Fahrbahn. */
const HOEHLE_HOCH = 11;
/** So tief liegt der Grund der Gletscherspalten unter dem Plateau. */
const SPALTE_TIEF = 30;
/** Halbe Breite einer Spalte an der Oberkante. */
const SPALTE_HALB = 9;

/* --------------------------------------------------------------------------
 * Hilfen
 * ------------------------------------------------------------------------ */

function imVieleck(p: readonly { x: number; z: number }[], x: number, z: number): boolean {
  let drin = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
    const a = p[i]!;
    const b = p[j]!;
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) drin = !drin;
  }
  return drin;
}

/** Wie weit (x, z) in einer Spalte liegt: 1 an der Mittellinie, 0 außerhalb. Mit Rauschen an der Kante. */
function inSpalte(x: number, z: number): number {
  let best = 0;
  for (const s of SPALTEN) {
    const l = Math.hypot(s.tx, s.tz);
    const tx = s.tx / l;
    const tz = s.tz / l;
    const laengs = (x - s.x) * tx + (z - s.z) * tz;
    const quer = Math.abs((x - s.x) * -tz + (z - s.z) * tx);
    const halbLang = (s.lang * 1.6) / 2;
    if (Math.abs(laengs) > halbLang) continue;
    // Zu den Enden hin läuft die Spalte spitz aus; die Kante ist ausgefranst.
    const enden = 1 - (laengs / halbLang) ** 4;
    const halb = SPALTE_HALB * enden + (fbm(x / 9 + 3, z / 9) - 0.5) * 3;
    if (quer < halb) best = Math.max(best, 1 - quer / Math.max(0.1, halb));
  }
  return best;
}

/* --------------------------------------------------------------------------
 * Höhenfeld
 * ------------------------------------------------------------------------ */

export interface Eisboden {
  hoehe(x: number, z: number): number;
  /** Steigung (Höhe je Einheit) an der nächsten Gitterecke. */
  steil(x: number, z: number): number;
  geo: BufferGeometry;
  deckel: BufferGeometry;
}

const LAGER = new WeakMap<Strecke, Eisboden>();

/**
 * Das Höhenfeld des Gletschers. Je Gitterpunkt die nächste Fahrbahn (Gleitflug zählt nicht — darunter liegt die
 * Lagune):
 * - an der Fahrbahn eben auf Fahrbahnhöhe, weiter weg das natürliche Gelände;
 * - über der Höhle geschlossenes Eis, mindestens Gewölbe + 3; die Gitterpunkte direkt darüber fallen weg (`loch`),
 *   der Deckel schließt sie (ein Höhenfeld kann keinen Überhang);
 * - in Bucht, Lagune und im Süden das Meer (Grund −8), in den Spalten ein tiefer Graben mit senkrechten Wänden.
 * Ein Hangbegrenzer wie im Bergwerk macht aus Stufen 40°-Hänge — außer an Spalten und Höhlendach.
 */
export function eisbodenVon(strecke: Strecke): Eisboden {
  const da = LAGER.get(strecke);
  if (da) return da;
  const naechste = naechsteAller(strecke, (q) => hatFahrbahn(q.art));
  const innen = innenTest(strecke);
  const ZELLE = 4;
  let tx0 = Infinity;
  let tx1 = -Infinity;
  let tz0 = Infinity;
  let tz1 = -Infinity;
  for (const q of strecke.proben) {
    tx0 = Math.min(tx0, q.x);
    tx1 = Math.max(tx1, q.x);
    tz0 = Math.min(tz0, q.z);
    tz1 = Math.max(tz1, q.z);
  }
  const RAND = 230;
  const x0 = Math.floor((tx0 - RAND) / ZELLE) * ZELLE;
  const z0 = Math.floor((tz0 - RAND) / ZELLE) * ZELLE;
  const nx = Math.ceil((tx1 + RAND - x0) / ZELLE) + 1;
  const nz = Math.ceil((tz1 + RAND - z0) / ZELLE) + 1;
  const h = new Float32Array(nx * nz);
  /** 0 Schnee, 1 Piste (festgefahren), 2 Spalte, 3 Meeresgrund. */
  const art = new Uint8Array(nx * nz);
  const fest = new Uint8Array(nx * nz);
  const kein = new Uint8Array(nx * nz);
  const loch = new Uint8Array(nx * nz);
  const grob = strecke.proben.filter((q, i) => i % 10 === 0 && hatFahrbahn(q.art));
  const sueden = tz1 - 40;
  const natur = (x: number, z: number, drin: boolean): number => {
    let weit = Infinity;
    for (const q of grob) weit = Math.min(weit, (q.x - x) ** 2 + (q.z - z) ** 2);
    // Weg von der Strecke steigt rundum der Gletscher an; im Inneren der Runde schon nach 30 (dort steht der
    // Gletscherdom, das große Ziel, das man vom Dorf aus sieht), außen erst nach 50.
    const ab = Math.sqrt(weit) + (fbm(x / 50 - 7, z / 50 + 3) - 0.5) * 40;
    const aus = drin ? glatt(30, 140, ab) : glatt(50, 160, ab);
    const nord = glatt(-60, -330, z);
    const massiv = Math.max(aus, nord * 0.8) * (38 + fbm(x / 70 + 3, z / 70 - 2) * 46) + (drin ? aus * 18 : 0);
    // Im Süden fällt alles ins Meer: Nach ~40 hinter dem südlichsten Fahrbahnpunkt beginnt das offene Wasser.
    const meer = glatt(sueden - 30, sueden + 30, z) * (drin ? 0 : 1);
    const land = 0.4 + fbm(x / 30, z / 30) * 1.4 + massiv;
    return land * (1 - meer) + -8 * meer;
  };
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const drin = innen(x, z);
      let wert = natur(x, z, drin);
      let a = 0;
      if (imVieleck(BUCHT, x, z) || imVieleck(LAGUNE, x, z)) wert = -8;
      const n = naechste(x, z, 60);
      if (n) {
        const { q, rand } = n;
        if (q.art === 'tunnel') {
          // Über der Höhle ein Eisrücken, seitlich abfallend; das Massiv darf höher sein.
          wert = Math.max(wert, q.y + HOEHLE_HOCH + 3 - Math.max(0, rand - 8) * 0.5);
          if (rand < 6.5) loch[k] = 1;
          if (rand < 12) fest[k] = 1;
        } else if (q.art === 'bruecke') {
          // Unter Brücken nie Gelände über dem Belag (an den Enden lag es sonst auf den Bohlen).
          const w = glatt(4, 20, rand);
          wert = Math.min(wert, (q.y - 1.4) * (1 - w) + wert * w);
        } else {
          // Die Rutsche hat eigene, hohe Eiswände: Dort reicht ein schmaler ebener Streifen.
          const flach = q.art === 'eis' ? 6 : q.y < 2 ? 14 : 8;
          const w = glatt(flach, flach + 16, rand);
          wert = (q.y - 0.12) * (1 - w) + wert * w;
          if (rand < flach + 2) {
            fest[k] = 1;
            a = rand < 6 ? 1 : 0;
          }
        }
      }
      // Gletscherspalten auf dem Plateau: senkrechte Wände, tiefer Grund. Zählt für den Hangbegrenzer nicht.
      const sp = inSpalte(x, z);
      if (sp > 0 && wert > PLATEAU - 6) {
        wert = PLATEAU - SPALTE_TIEF + (1 - sp) * 6;
        a = 2;
        kein[k] = 1;
        fest[k] = 1;
      }
      if (wert < EIS_WASSER - 0.5) a = 3;
      h[k] = wert;
      art[k] = a;
    }
  }
  // Hangbegrenzer: kein Feld mehr als STUFE über einem Nachbarn — nur absenken.
  const STUFE = ZELLE * 0.85;
  const SCHRAEG = STUFE * Math.SQRT2;
  for (let lauf = 0; lauf < 2; lauf += 1) {
    for (const vor of [true, false]) {
      for (let jj = 0; jj < nz; jj += 1) {
        const j = vor ? jj : nz - 1 - jj;
        for (let ii = 0; ii < nx; ii += 1) {
          const i = vor ? ii : nx - 1 - ii;
          const k = j * nx + i;
          if (fest[k]) continue;
          let tief = h[k]!;
          for (let dj = -1; dj <= 1; dj += 1) {
            for (let di = -1; di <= 1; di += 1) {
              if ((di === 0 && dj === 0) || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
              const nk = (j + dj) * nx + i + di;
              if (kein[nk]) continue;
              tief = Math.min(tief, h[nk]! + (di !== 0 && dj !== 0 ? SCHRAEG : STUFE));
            }
          }
          h[k] = tief;
        }
      }
    }
  }
  // An steilen Hängen bricht ein feines Rauschen die gleichmäßigen 40°-Flächen zu Eisklippen.
  {
    const roh = Float32Array.from(h);
    for (let j = 1; j < nz - 1; j += 1) {
      for (let i = 1; i < nx - 1; i += 1) {
        const k = j * nx + i;
        if (fest[k]) continue;
        const st = Math.hypot(roh[k + 1]! - roh[k - 1]!, roh[k + nx]! - roh[k - nx]!) / (2 * ZELLE);
        h[k] = roh[k]! + (fbm((x0 + i * ZELLE) / 14 + 5, (z0 + j * ZELLE) / 14) - 0.5) * 6 * glatt(0.35, 0.8, st);
      }
    }
  }
  const steilBei = (i: number, j: number): number => {
    const hx = h[j * nx + Math.min(nx - 1, i + 1)]! - h[j * nx + Math.max(0, i - 1)]!;
    const hz = h[Math.min(nz - 1, j + 1) * nx + i]! - h[Math.max(0, j - 1) * nx + i]!;
    return Math.hypot(hx, hz) / (2 * ZELLE);
  };
  // Eckfarben: Schnee (leicht bläulich gewölkt), Piste, Gletschereis an steilen Hängen, tiefes Blau in den Spalten.
  const ort = new Float32Array(nx * nz * 3);
  const farbe = new Float32Array(nx * nz * 3);
  const uv = new Float32Array(nx * nz * 2);
  const SCHNEE = new Color('#f4f8fd');
  const SCHATTEN = new Color('#dbe7f6');
  const PISTE = new Color('#e4ecf5');
  const EIS = new Color('#9fd3f0');
  const TIEFEIS = new Color('#3f8cc8');
  const GRUND = new Color('#1d4f78');
  const c = new Color();
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const y = h[k]!;
      ort.set([x, y, z], k * 3);
      uv.set([x / 11, z / 11], k * 2);
      const a = art[k]!;
      const st = steilBei(i, j);
      if (a === 3) c.copy(GRUND);
      else if (a === 2) c.copy(TIEFEIS).lerp(EIS, glatt(PLATEAU - SPALTE_TIEF, PLATEAU, y) * 0.8);
      else {
        c.copy(a === 1 ? PISTE : SCHNEE).lerp(SCHATTEN, fbm(x / 26, z / 26) * 0.7);
        // Steile Flanken sind blankes Gletschereis — je steiler, desto tiefer das Blau.
        c.lerp(EIS, glatt(0.55, 1.0, st)).lerp(TIEFEIS, glatt(1.1, 1.8, st) * 0.6);
      }
      farbe.set([c.r, c.g, c.b], k * 3);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < nz - 1; j += 1) {
    for (let i = 0; i < nx - 1; i += 1) {
      const a = j * nx + i;
      if (loch[a] || loch[a + 1] || loch[a + nx] || loch[a + nx + 1]) continue;
      index.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(ort, 3));
  geo.setAttribute('color', new BufferAttribute(farbe, 3));
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const zelle = (x: number, z: number) => {
    const fi = (x - x0) / ZELLE;
    const fj = (z - z0) / ZELLE;
    const i = Math.max(0, Math.min(nx - 2, Math.floor(fi)));
    const j = Math.max(0, Math.min(nz - 2, Math.floor(fj)));
    return { i, j, u: Math.min(1, Math.max(0, fi - i)), v: Math.min(1, Math.max(0, fj - j)) };
  };
  const hoehe = (x: number, z: number): number => {
    const { i, j, u, v } = zelle(x, z);
    const a = h[j * nx + i]! * (1 - u) + h[j * nx + i + 1]! * u;
    const b = h[(j + 1) * nx + i]! * (1 - u) + h[(j + 1) * nx + i + 1]! * u;
    return a * (1 - v) + b * v;
  };
  const steil = (x: number, z: number): number => {
    const { i, j, u, v } = zelle(x, z);
    return steilBei(i + Math.round(u), j + Math.round(v));
  };
  // Deckel über der Höhle: ein Band (Fahrbahn + 2 × 13) auf Geländehöhe, mindestens 1,5 über dem Gewölbe.
  const dOrt: number[] = [];
  const dFarbe: number[] = [];
  const dUv: number[] = [];
  const dIndex: number[] = [];
  const QUER = [-1, -0.7, -0.4, -0.15, 0, 0.15, 0.4, 0.7, 1];
  const tunnel = tunnelStuecke(strecke);
  for (const st of tunnel) {
    const anfang = dOrt.length / 3;
    let reihen = 0;
    for (let s = st.von - 2; s <= st.bis + 2.01; s += 2) {
      const q = abtastungBei(strecke, Math.min(s, st.bis + 2));
      const breit = q.halb + 13;
      for (const f of QUER) {
        const o = ortAufWeg(strecke, s, f * breit);
        const y = Math.max(hoehe(o.x, o.z) + 0.15, q.y + HOEHLE_HOCH + 1.5);
        dOrt.push(o.x, y, o.z);
        dUv.push(o.x / 11, o.z / 11);
        c.copy(SCHNEE).lerp(SCHATTEN, fbm(o.x / 26, o.z / 26) * 0.7);
        dFarbe.push(c.r, c.g, c.b);
      }
      reihen += 1;
    }
    const n = QUER.length;
    for (let r = 0; r < reihen - 1; r += 1) {
      for (let c2 = 0; c2 < n - 1; c2 += 1) {
        const a = anfang + r * n + c2;
        dIndex.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
      }
    }
  }
  const deckel = new BufferGeometry();
  deckel.setAttribute('position', new BufferAttribute(new Float32Array(dOrt), 3));
  deckel.setAttribute('color', new BufferAttribute(new Float32Array(dFarbe), 3));
  deckel.setAttribute('uv', new BufferAttribute(new Float32Array(dUv), 2));
  deckel.setIndex(dIndex);
  deckel.computeVertexNormals();
  const boden = { hoehe, steil, geo, deckel };
  LAGER.set(strecke, boden);
  return boden;
}

/** Die Tunnelstücke der Hauptstrecke als Weg von–bis (am Eisberg nur die Kristallhöhle). */
function tunnelStuecke(strecke: Strecke): { von: number; bis: number }[] {
  const out: { von: number; bis: number }[] = [];
  let von = -1;
  for (const q of strecke.proben) {
    if (q.art === 'tunnel' && von < 0) von = q.s;
    if (q.art !== 'tunnel' && von >= 0) {
      out.push({ von, bis: q.s });
      von = -1;
    }
  }
  if (von >= 0) out.push({ von, bis: strecke.laenge });
  return out;
}

function Boden({ boden }: { boden: Eisboden }): React.JSX.Element {
  const kacheln = useKacheln(EIS_KURS, ['umland']);
  return (
    <>
      <mesh geometry={boden.geo} receiveShadow>
        <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.85} />
      </mesh>
      <mesh geometry={boden.deckel} receiveShadow castShadow>
        <meshStandardMaterial vertexColors map={kacheln.umland.bild ?? undefined} color="#ffffff" roughness={0.85} side={DoubleSide} />
      </mesh>
    </>
  );
}

/* --------------------------------------------------------------------------
 * Meer und Schollen
 * ------------------------------------------------------------------------ */

function wiederholt(bild: Texture | null, mass: number): Texture | null {
  if (!bild) return null;
  const t = bild.clone();
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.repeat.set(mass, mass);
  t.needsUpdate = true;
  return t;
}

/**
 * Wie weit das Panorama aus der Mitte steht (Buehne.tsx nimmt denselben Wert): 240 hinter dem fernsten
 * Fahrbahnpunkt, aber nie weiter als 950 minus diesen Punkt — die Kamera sieht 1000 weit, sonst schnitte sie das
 * Bild ab. Das Meer endet genau dort: Reichte es weiter, läge seine Kante als Strich über dem gemalten Eis.
 */
export function eisHorizont(strecke: Strecke, mitte: [number, number]): number {
  let weit = 0;
  for (const p of strecke.proben) weit = Math.max(weit, Math.hypot(p.x - mitte[0], p.z - mitte[1]));
  return Math.min(950 - weit, Math.max(560, weit + 240));
}

/** Das Polarmeer: eine große, dunkle Fläche auf der Wasserlinie bis ans Panorama; die Kachel zieht langsam. */
function Meer({ mitte, weit }: { mitte: [number, number]; weit: number }): React.JSX.Element {
  const kacheln = useKacheln(EIS_KURS, ['wasser']);
  const bild = useMemo(() => wiederholt(kacheln.wasser.bild, (2 * weit) / 24), [kacheln.wasser.bild, weit]);
  useEffect(() => () => bild?.dispose(), [bild]);
  useFrame((_, dt) => {
    if (!bild) return;
    bild.offset.x += dt * 0.004;
    bild.offset.y += dt * 0.0025;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[mitte[0], EIS_WASSER, mitte[1]]} receiveShadow>
      <circleGeometry args={[weit, 96]} />
      <meshStandardMaterial key={bild ? 'bild' : 'farbe'} map={bild ?? undefined} color={bild ? '#5d8fbf' : '#1f5d8c'} roughness={0.18} metalness={0.25} />
    </mesh>
  );
}

/** Flache Schollen unter der Schollenbrücke (die Brücke läuft von Scholle zu Scholle) und lose in Bucht und Lagune. */
function Schollen({ strecke }: { strecke: Strecke }): React.JSX.Element | null {
  const orte = useMemo(() => {
    const r = zufall(611);
    const out: { x: number; z: number; r: number; dreh: number; d: number }[] = [];
    for (let s = 0; s < strecke.laenge; s += 13) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'bruecke' || q.y > 3) continue;
      out.push({ x: q.x + (r() - 0.5) * 6, z: q.z + (r() - 0.5) * 6, r: 8 + r() * 4, dreh: r() * 6, d: 1.3 });
    }
    // Lose Schollen in Bucht und Lagune, nicht unter der Fahrbahn.
    const frei = naechsteAller(strecke, () => true);
    for (const flaeche of [BUCHT, LAGUNE]) {
      const xs = flaeche.map((p) => p.x);
      const zs = flaeche.map((p) => p.z);
      for (let n = 0; n < 70; n += 1) {
        const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs));
        const z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs));
        if (!imVieleck(flaeche, x, z) || frei(x, z, 10)) continue;
        out.push({ x, z, r: 3 + r() * 7, dreh: r() * 6, d: 0.9 });
      }
    }
    return out;
  }, [strecke]);
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => {
    // Unregelmäßiger Umriss: ein flacher Zylinder mit verschobenen Randpunkten.
    const g = new CylinderGeometry(1, 0.92, 1, 11, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 1) {
      const w = Math.atan2(p.getZ(i), p.getX(i));
      const f = 0.82 + 0.3 * fbm(Math.cos(w) * 2 + 4, Math.sin(w) * 2);
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const hoch = new Vector3(0, 1, 0);
    orte.forEach((o, i) => {
      q.setFromAxisAngle(hoch, o.dreh);
      mat.compose(new Vector3(o.x, EIS_WASSER + 0.1, o.z), q, new Vector3(o.r, o.d, o.r * 0.8));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]} receiveShadow castShadow>
      <meshStandardMaterial color="#eef6fd" roughness={0.6} />
    </instancedMesh>
  );
}

/* --------------------------------------------------------------------------
 * Fahrbahn: Schneepiste, Eisrutsche, Schneewall
 * ------------------------------------------------------------------------ */

/**
 * Ein Querprofil entlang der Strecke (Wall, Eiswand): `punkte` sind (Abstand hinter der Fahrbahnkante, Höhe über
 * der Kante) von innen nach außen. Gebaut wird nur, wo `nimm` für beide Enden eines Stücks ja sagt.
 */
function profil(linie: Linie, seite: 1 | -1, punkte: readonly (readonly [number, number])[], nimm: (q: Abtastung) => boolean): BufferGeometry {
  const p = linie.proben;
  const n = p.length;
  const m = punkte.length;
  const ort: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const glieder = linie.ring ? n : n - 1;
  let s = 0;
  for (let i = 0; i < glieder; i += 2) {
    const a = p[i]!;
    const b = p[(i + 2) % n]!;
    if (!nimm(a) || !nimm(b)) continue;
    const basis = ort.length / 3;
    for (const q of [a, b]) {
      punkte.forEach(([dq, dy], k) => {
        const quer = seite * (q.halb + dq);
        ort.push(q.x - q.tz * quer, hoeheBei(q, quer) + dy, q.z + q.tx * quer);
        uv.push(k / 2, q.s / 4);
      });
    }
    for (let k = 0; k < m - 1; k += 1) {
      const a0 = basis + k;
      const b0 = basis + m + k;
      // Die Wicklung hängt an der Seite, damit die Flächen nach oben bzw. zur Fahrbahn zeigen.
      if (seite > 0) index.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
      else index.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
    }
    s += 1;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Schneewall der Piste: weich, bis 1 hoch, hinter der Wand (4,5) flach auslaufend. */
const WALL: readonly (readonly [number, number])[] = [
  [-0.05, -0.04],
  [0.6, 0.35],
  [1.5, 0.75],
  [2.8, 0.9],
  [4.1, 0.6],
  [5.6, -0.6],
];
/** Eiswand der Rutsche: steil und hoch wie eine Bobbahn. */
const RUTSCHWAND: readonly (readonly [number, number])[] = [
  [-0.05, -0.04],
  [0.35, 0.7],
  [0.9, 1.7],
  [1.7, 2.3],
  [2.9, 2.45],
  [4.4, 1.9],
  [5.8, -1.2],
];

function Fahrbahn({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(EIS_KURS, ['bahn', 'eis', 'umland']);
  const linie: Linie = useMemo(() => ({ proben: strecke.proben, ring: true, laenge: strecke.laenge }), [strecke]);
  const geos = useMemo(() => {
    const schnee = (q: Abtastung) => q.art === 'schnee';
    const eis = (q: Abtastung) => q.art === 'eis';
    return {
      piste: band(linie, { von: (q) => -q.halb, bis: (q) => q.halb, heben: 0.03, nimm: schnee, uvQuer: 5, uvLaengs: 5 }),
      eis: band(linie, { von: (q) => -q.halb, bis: (q) => q.halb, heben: 0.03, nimm: eis, uvQuer: 7, uvLaengs: 7 }),
      // Boden der Kristallhöhle: blankes Eis bis unter das Gewölbe (der Strassenbau legt dort nichts).
      hoehle: band(linie, { von: (q) => -(q.halb + 1.4), bis: (q) => q.halb + 1.4, heben: 0.03, nimm: (q) => q.art === 'tunnel', uvQuer: 7, uvLaengs: 7 }),
      wall: ([-1, 1] as const).map((s) => profil(linie, s, WALL, schnee)),
      rutsche: ([-1, 1] as const).map((s) => profil(linie, s, RUTSCHWAND, eis)),
    };
  }, [linie]);
  useEffect(() => () => [geos.piste, geos.eis, geos.hoehle, ...geos.wall, ...geos.rutsche].forEach((g) => g.dispose()), [geos]);
  return (
    <group>
      <mesh geometry={geos.piste} receiveShadow>
        <meshStandardMaterial map={kacheln.bahn.bild ?? undefined} color={kacheln.bahn.bild ? '#ffffff' : '#dfeaf4'} roughness={0.8} />
      </mesh>
      <mesh geometry={geos.eis} receiveShadow>
        <meshStandardMaterial map={kacheln.eis.bild ?? undefined} color={kacheln.eis.bild ? '#e6f6ff' : '#7ec4ea'} roughness={0.08} metalness={0.15} />
      </mesh>
      <mesh geometry={geos.hoehle} receiveShadow>
        <meshStandardMaterial map={kacheln.eis.bild ?? undefined} color={kacheln.eis.bild ? '#cfeeff' : '#7ec4ea'} emissive="#1d5a92" emissiveIntensity={0.3} roughness={0.06} metalness={0.15} />
      </mesh>
      {geos.wall.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow castShadow>
          <meshStandardMaterial map={kacheln.umland.bild ?? undefined} color="#f2f7fd" roughness={0.9} side={DoubleSide} />
        </mesh>
      ))}
      {geos.rutsche.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow castShadow>
          <meshStandardMaterial color="#9ed6f4" emissive="#1c5e94" emissiveIntensity={0.25} roughness={0.12} metalness={0.1} transparent opacity={0.92} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Kristallhöhle
 * ------------------------------------------------------------------------ */

/** Das Gewölbe aus Eis über dem Tunnel, Eiszapfen von der Decke und leuchtende Kristalle am Boden. */
function Kristallhoehle({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const teile = useMemo(() => {
    const r = zufall(733);
    const ort: number[] = [];
    const farbe: number[] = [];
    const index: number[] = [];
    const RING = 14;
    const hell = new Color('#bfe6fb');
    const tief = new Color('#4f8fd0');
    const lila = new Color('#8a6ee0');
    const c = new Color();
    const zapfen: { x: number; y: number; z: number; l: number }[] = [];
    const kristalle: { x: number; y: number; z: number; s: number; dreh: number; kipp: number; lila: boolean }[] = [];
    for (const st of tunnelStuecke(strecke)) {
      const anfang = ort.length / 3;
      let reihen = 0;
      for (let s = st.von - 3; s <= st.bis + 3.01; s += 1.5) {
        const q = abtastungBei(strecke, Math.min(Math.max(s, 0), strecke.laenge - 0.01));
        const o = ortAufWeg(strecke, s, 0);
        const breit = q.halb + 1.4;
        for (let k = 0; k <= RING; k += 1) {
          const w = (k / RING) * Math.PI;
          // Leicht unregelmäßig, damit es nach gewachsenem Eis aussieht und nicht nach Röhre.
          const wellig = 1 + (fbm(s / 6 + k * 0.7, k * 0.4) - 0.5) * 0.25;
          const quer = Math.cos(w) * breit * wellig;
          const y = q.y - 0.3 + Math.sin(w) * HOEHLE_HOCH * wellig;
          ort.push(o.x - o.tz * quer, y, o.z + o.tx * quer);
          c.copy(hell).lerp(tief, fbm(s / 9 + k, k * 0.3 + s / 13)).lerp(lila, glatt(0.55, 0.8, fbm(s / 20 + 9, k * 0.2)) * 0.6);
          farbe.push(c.r, c.g, c.b);
        }
        reihen += 1;
        // Eiszapfen von der Decke, Kristalle in den Ecken am Boden.
        if (r() < 0.55) {
          const w = 0.35 + r() * 2.4;
          const quer = Math.cos(w) * breit * 0.95;
          zapfen.push({ x: o.x - o.tz * quer, y: q.y + Math.sin(w) * HOEHLE_HOCH * 0.95, z: o.z + o.tx * quer, l: 1.2 + r() * 2.6 });
        }
        if (r() < 0.5) {
          const seite = r() < 0.5 ? -1 : 1;
          const quer = seite * (q.halb + 0.4 + r() * 0.6);
          kristalle.push({ x: o.x - o.tz * quer, y: q.y + 0.3, z: o.z + o.tx * quer, s: 1 + r() * 2.2, dreh: r() * 6, kipp: seite * (0.2 + r() * 0.4), lila: r() < 0.35 });
        }
      }
      const n = RING + 1;
      for (let rr = 0; rr < reihen - 1; rr += 1) {
        for (let k = 0; k < n - 1; k += 1) {
          const a = anfang + rr * n + k;
          index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        }
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(farbe), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    return { geo, zapfen, kristalle };
  }, [strecke]);
  useEffect(() => () => teile.geo.dispose(), [teile]);
  return (
    <group>
      <mesh geometry={teile.geo} receiveShadow>
        <meshStandardMaterial vertexColors emissive="#2a6aa8" emissiveIntensity={0.35} roughness={0.15} metalness={0.1} side={DoubleSide} />
      </mesh>
      <Zapfen orte={teile.zapfen} />
      <Kristalle orte={teile.kristalle.filter((k) => !k.lila)} farbe="#7fdcff" />
      <Kristalle orte={teile.kristalle.filter((k) => k.lila)} farbe="#b88cff" />
    </group>
  );
}

function Zapfen({ orte }: { orte: readonly { x: number; y: number; z: number; l: number }[] }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new ConeGeometry(0.35, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    orte.forEach((o, i) => {
      mat.compose(new Vector3(o.x, o.y, o.z), new Quaternion(), new Vector3(1, o.l, 1));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]}>
      <meshStandardMaterial color="#d8f1ff" emissive="#5fb6ee" emissiveIntensity={0.5} roughness={0.1} />
    </instancedMesh>
  );
}

/** Leuchtende Kristalle (Achtflächner, gestreckt) als eine Schar. */
function Kristalle({ orte, farbe }: { orte: readonly { x: number; y: number; z: number; s: number; dreh: number; kipp: number }[]; farbe: string }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new OctahedronGeometry(1, 0), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    orte.forEach((o, i) => {
      q.setFromAxisAngle(new Vector3(Math.cos(o.dreh), 0, Math.sin(o.dreh)), o.kipp);
      mat.compose(new Vector3(o.x, o.y, o.z), q, new Vector3(o.s * 0.35, o.s, o.s * 0.35));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]}>
      <meshStandardMaterial color={farbe} emissive={farbe} emissiveIntensity={1.8} roughness={0.2} metalness={0.1} flatShading />
    </instancedMesh>
  );
}

/**
 * In der Höhle scheint keine Sonne: Sonne, Füll- und Himmelslicht werden auf gut ein Drittel gedimmt (weich über
 * ~0,5 s), damit die Kristalle und das blaue Eis leuchten. Maßgeblich ist die Kamera (wie im Bergwerk).
 */
function Hoehlenlicht({ strecke }: { strecke: Strecke }): null {
  const scene = useThree((s) => s.scene);
  const naechste = useMemo(() => naechsteAller(strecke, (q) => q.art === 'tunnel'), [strecke]);
  const lichter = useRef<{ l: Light; basis: number }[] | null>(null);
  const stand = useRef(1);
  useFrame(({ camera }, dt) => {
    if (!lichter.current) {
      const l: { l: Light; basis: number }[] = [];
      scene.traverse((o) => {
        if (o instanceof DirectionalLight || o instanceof AmbientLight || o instanceof HemisphereLight) l.push({ l: o, basis: o.intensity });
      });
      if (l.length === 0) return;
      lichter.current = l;
    }
    const c = camera.position;
    const n = naechste(c.x, c.z, 3);
    const drinnen = !!n && n.rand < 1 && c.y < n.q.y + HOEHLE_HOCH - 0.5;
    const ziel = drinnen ? 0.38 : 1;
    stand.current += (ziel - stand.current) * Math.min(1, dt * 4);
    for (const { l, basis } of lichter.current) l.intensity = basis * stand.current;
  });
  useEffect(
    () => () => {
      for (const { l, basis } of lichter.current ?? []) l.intensity = basis;
    },
    [],
  );
  return null;
}

/* --------------------------------------------------------------------------
 * Polarlicht
 * ------------------------------------------------------------------------ */

const POLAR_VERT = /* glsl */ `
uniform float zeit;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  // Der Vorhang weht: eine langsame Welle quer zur Bahn, oben stärker als unten.
  p.x += sin(uv.x * 9.0 + zeit * 0.23) * 14.0 * (0.4 + uv.y);
  p.z += cos(uv.x * 7.0 - zeit * 0.17) * 14.0 * (0.4 + uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const POLAR_FRAG = /* glsl */ `
uniform float zeit;
uniform vec3 unten;
uniform vec3 oben;
varying vec2 vUv;
void main() {
  // Unten eine scharfe, helle Kante, nach oben weich ausblendend; senkrechte Strahlen, die langsam wandern.
  float kante = smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
  float strahl = 0.55 + 0.45 * sin(vUv.x * 120.0 + sin(vUv.x * 13.0 + zeit * 0.4) * 4.0 + zeit * 0.3);
  float puls = 0.75 + 0.25 * sin(zeit * 0.25 + vUv.x * 5.0);
  float ende = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  vec3 farbe = mix(unten, oben, smoothstep(0.1, 0.8, vUv.y));
  gl_FragColor = vec4(farbe * kante * strahl * puls * ende * 1.4, 1.0);
}`;

/**
 * Polarlichter (Robin, Vorgabe für den Eisberg: „Polarlichter am Himmel“): drei wehende Lichtvorhänge zwischen 110
 * und 300 über dem Gletscher, additiv gezeichnet, ohne Dunst — sie stehen vor dem gemalten Himmel des Panoramas.
 */
export function Polarlicht({ mitte }: { mitte: [number, number] }): React.JSX.Element {
  const teile = useMemo(() => {
    const vorhaenge = [
      { r: 520, von: -2.6, bis: -1.1, y: 120, h: 170, unten: '#3dffa8', oben: '#7a5cff' },
      { r: 560, von: -1.6, bis: -0.2, y: 150, h: 150, unten: '#5affc8', oben: '#c06bff' },
      { r: 500, von: 2.2, bis: 3.2, y: 130, h: 140, unten: '#46ff9a', oben: '#6aa8ff' },
    ];
    return vorhaenge.map((v) => {
      const N = 60;
      const ort: number[] = [];
      const uv: number[] = [];
      const index: number[] = [];
      for (let i = 0; i <= N; i += 1) {
        const t = i / N;
        const w = v.von + (v.bis - v.von) * t;
        const r = v.r + Math.sin(t * 7) * 40;
        const x = Math.cos(w) * r;
        const z = Math.sin(w) * r;
        ort.push(x, v.y, z, x, v.y + v.h, z);
        uv.push(t, 0, t, 1);
        if (i > 0) {
          const a = (i - 1) * 2;
          index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      geo.setIndex(index);
      const stoff = new ShaderMaterial({
        uniforms: { zeit: { value: 0 }, unten: { value: new Color(v.unten) }, oben: { value: new Color(v.oben) } },
        vertexShader: POLAR_VERT,
        fragmentShader: POLAR_FRAG,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: DoubleSide,
        fog: false,
        toneMapped: false,
      });
      return { geo, stoff };
    });
  }, []);
  useEffect(() => () => teile.forEach((t) => [t.geo, t.stoff].forEach((d) => d.dispose())), [teile]);
  useFrame((_, dt) => {
    for (const t of teile) (t.stoff.uniforms.zeit as { value: number }).value += Math.min(dt, 0.1);
  });
  return (
    <group position={[mitte[0], 0, mitte[1]]}>
      {teile.map((t, i) => (
        <mesh key={i} geometry={t.geo} material={t.stoff} renderOrder={-0.5} frustumCulled={false} />
      ))}
    </group>
  );
}

/* --------------------------------------------------------------------------
 * Modelle und Aufstellung
 * ------------------------------------------------------------------------ */

/**
 * Gletscher-Modelle von Tripo (`public/kart/eis/modelle`, 09.12.2026), je in drei Fassungen: Handy, `_fern`, `_hd`.
 * Front bei +Z wie alle Kart-Modelle. Was fehlt, fällt aus der Aufstellung.
 */
const EIS = [
  'iglu', 'iglu_gross', 'fischerhuette', 'fischgestell', 'fischkisten', 'pinguin_fan', 'pinguin_fan2', 'robbe', 'walross', 'eisbaer',
  'eisscholle', 'eisberg_spitz', 'eisberg_tafel', 'eiswand_breit', 'eiswand_hoch', 'eisnadel', 'kristall_gross', 'kristall_klein', 'starttor',
  'holzturm', 'festzelt', 'schneewehe', 'lastschlitten', 'walflosse',
] as const;
type EisModell = (typeof EIS)[number];
const HD_EIS: ReadonlySet<string> = new Set<string>(EIS);
const WUENSCHE_EIS = [...hdWuensche(EIS, HD_EIS), ...EIS.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Vom Weihnachtsmarkt die verschneite Tanne und den Schneemann. */
const MARKT = ['tanne', 'schneemann'] as const;
const HD_MARKT: ReadonlySet<string> = new Set<string>(MARKT);
const WUENSCHE_MARKT = [...hdWuensche(MARKT, HD_MARKT), ...MARKT.map((m) => ({ modell: `${m}_fern`, ersatz: '' }))];
/** Vom Burghof die Laterne (ihr Glas kennt `Laternenlicht`). */
const BURG = ['laterne'] as const;
const WUENSCHE_BURG = hdWuensche(BURG, HD_BURGHOF);
type Modell = EisModell | (typeof MARKT)[number] | (typeof BURG)[number];
const MIT_FERN: ReadonlySet<string> = new Set<string>([...EIS, ...MARKT]);
// Kleinkram steht zu Hunderten: Sein Schatten wäre ein Fleck, kostet aber jede Kachel ein zweites Mal.
const OHNE_SCHATTEN: ReadonlySet<string> = new Set(['pinguin_fan', 'pinguin_fan2', 'fischkisten', 'kristall_klein', 'schneewehe', 'laterne', 'walflosse', 'eisscholle']);
type Plan = Partial<Record<string, Scharteil[]>>;

const IGLUS: readonly EisModell[] = ['iglu', 'iglu', 'iglu_gross', 'fischerhuette', 'iglu', 'festzelt', 'iglu_gross', 'fischerhuette', 'holzturm'];
const EISWAENDE: readonly EisModell[] = ['eiswand_breit', 'eiswand_hoch', 'eiswand_breit', 'eisnadel', 'eiswand_breit', 'eiswand_hoch'];

function aufstellung(strecke: Strecke, fuss: Partial<Record<Modell, Fuss>>, boden: Eisboden, mitte: [number, number], horizont: number): Plan {
  const plan: Plan = {};
  const r = zufall(1207);
  const da = (m: Modell) => fuss[m] !== undefined;
  const setze = (m: Modell, t: Scharteil) => {
    if (da(m)) (plan[m] ??= []).push(t);
  };
  const belegt: { x: number; z: number; r: number }[] = [];
  const frei = (x: number, z: number, rad: number) => belegt.every((b) => (b.x - x) ** 2 + (b.z - z) ** 2 > (b.r + rad) ** 2);
  const merke = (x: number, z: number, rad: number) => belegt.push({ x, z, r: rad });
  const rand = naechsteAller(strecke, (q) => hatFahrbahn(q.art));
  const wasser = (x: number, z: number) => boden.hoehe(x, z) < EIS_WASSER + 0.2;
  /** Stellt ein Modell an Land: nicht auf Fahrbahn, Wasser oder in eine Spalte; Fuß an der tiefsten Stelle. */
  const stelle = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh = r() * 360, abstand = 1.5): boolean => {
    if (!da(m) || !frei(x, z, rad)) return false;
    if (rand(x, z, rad + abstand) !== null) return false;
    if (wasser(x, z) || inSpalte(x, z) > 0) return false;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: fussAmHang(boden.hoehe, x, z, rad) - 0.15, mass: hoch, dreh });
    return true;
  };
  /** Auf dem Wasser (Schollen, Eisberge, Walflosse): nur, wo wirklich Meer ist. */
  const schwimmt = (m: Modell, x: number, z: number, hoch: number, rad: number, dreh = r() * 360, tief = 0): boolean => {
    if (!da(m) || !frei(x, z, rad) || !wasser(x, z) || rand(x, z, rad + 3) !== null) return false;
    merke(x, z, rad);
    setze(m, { x, y: z, boden: EIS_WASSER - tief, mass: hoch, dreh });
    return true;
  };

  /* Start: das Eistor über der Dorfstraße. Die lichte Weite schätzen wir auf 0,6 der Breite. */
  if (fuss.starttor) {
    const o = ortAufWeg(strecke, 22, 0);
    const q = abtastungBei(strecke, 22);
    const hoch = (q.halb * 2 + 4) / (0.6 * fuss.starttor.breite);
    setze('starttor', { x: o.x, y: o.z, boden: o.y - 0.1, mass: hoch, dreh: zu(-o.tx, -o.tz) });
    merke(o.x, o.z, q.halb + 1);
  }

  /* Pinguin-Fans in Reihen an Start und Zielkurve: hinter der Wand (4,5), dicht an dicht, zur Fahrbahn gedreht. */
  for (let s = -140; s < 260; s += 1.7) {
    const ss = (s + strecke.laenge) % strecke.laenge;
    const q = abtastungBei(strecke, ss);
    if (q.art !== 'schnee' || q.y > 2) continue;
    for (const seite of [-1, 1]) {
      for (const reihe of [0, 1]) {
        if (reihe === 1 && r() < 0.35) continue;
        const o = ortAufWeg(strecke, ss + reihe * 0.85, seite * (q.halb + 5.4 + reihe * 1.6));
        const m: Modell = r() < 0.5 ? 'pinguin_fan' : 'pinguin_fan2';
        if (!da(m) || !frei(o.x, o.z, 0.5) || wasser(o.x, o.z)) continue;
        merke(o.x, o.z, 0.5);
        setze(m, { x: o.x, y: o.z, boden: boden.hoehe(o.x, o.z) - 0.05 + reihe * 0.35, mass: 1.5 + r() * 0.25, dreh: zu(seite * o.tz, -seite * o.tx) + (r() - 0.5) * 30 });
      }
    }
  }

  /* Iglu-Dorf: am Ufer entlang der flachen Schneepiste zwei Reihen Iglus, Hütten, Zelte und Türme, dazwischen
     Fischgestelle, Kisten, Schlitten und Schneemänner. */
  {
    let i = 0;
    for (let s = 0; s < strecke.laenge; s += 4) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'schnee' || q.y > 2.5) continue;
      for (const seite of [-1, 1]) {
        for (const ab of [11, 24]) {
          const o = ortAufWeg(strecke, s + (r() - 0.5) * 3, seite * (q.halb + ab + r() * 4));
          const m = IGLUS[i++ % IGLUS.length]!;
          const hoch = m === 'iglu' ? 5.5 + r() * 1.5 : m === 'iglu_gross' ? 8 + r() * 2 : m === 'holzturm' ? 13 : m === 'festzelt' ? 8.5 : 7;
          stelle(m, o.x, o.z, hoch, hoch * 0.6, zu(-seite * -o.tz, -seite * o.tx) + (r() - 0.5) * 30, 2);
        }
        const o = ortAufWeg(strecke, s + 2, seite * (q.halb + 7 + r() * 2));
        const wahl = r();
        const m: Modell = wahl < 0.25 ? 'fischgestell' : wahl < 0.45 ? 'fischkisten' : wahl < 0.6 ? 'lastschlitten' : wahl < 0.75 ? 'schneemann' : 'laterne';
        const hoch = m === 'fischgestell' ? 3.2 : m === 'fischkisten' ? 1.8 : m === 'lastschlitten' ? 2 : m === 'schneemann' ? 2.4 : 4.6;
        stelle(m, o.x, o.z, hoch, m === 'laterne' ? 0.4 : 1.4, m === 'laterne' ? (Math.atan2(seite * o.tx, seite * o.tz) * 180) / Math.PI : r() * 360, 1);
      }
    }
  }

  /* Gletscher: an jeder Bergseite der Piste Eiswände Wand an Wand („Häuserschlucht“), auf der Talseite Schneewehen
     und Eisnadeln. Bergseite ist, wo das Gelände 18 neben der Fahrbahn höher liegt als die Fahrbahn. */
  {
    let i = 0;
    for (let s = 0; s < strecke.laenge; ) {
      const q = abtastungBei(strecke, s);
      if (!hatFahrbahn(q.art) || q.art === 'tunnel' || q.art === 'bruecke' || q.y < 2.5) {
        s += 3;
        continue;
      }
      let schritt = 6;
      for (const seite of [-1, 1]) {
        const aussen = ortAufWeg(strecke, s, seite * (q.halb + 18));
        const berg = boden.hoehe(aussen.x, aussen.z) > q.y + 4;
        if (berg) {
          const m = EISWAENDE[i++ % EISWAENDE.length]!;
          const f = fuss[m];
          if (!f) continue;
          const hoch = (m === 'eisnadel' ? 18 : m === 'eiswand_hoch' ? 20 : 13) + r() * 6;
          const breit = f.breite * hoch;
          const o = ortAufWeg(strecke, s, seite * (q.halb + 6.5 + (f.tiefe * hoch) / 2));
          if (stelle(m, o.x, o.z, hoch, Math.min(breit, f.tiefe * hoch) * 0.45, zu(-seite * -o.tz, -seite * o.tx), 0.5)) schritt = Math.min(schritt, breit * 0.9);
        } else {
          // Talseite (Rundgang 09.12.2026: an der Serpentine viel leeres Weiß): vorn eine Reihe Wehen, Kristalle
          // und Eisnadeln, dahinter zwei Reihen verschneiter Tannen, wo der Hang es zulässt.
          const o = ortAufWeg(strecke, s, seite * (q.halb + 7 + r() * 3));
          const w = r();
          const m: Modell = w < 0.55 ? 'schneewehe' : w < 0.78 ? 'kristall_klein' : 'eisnadel';
          const hoch = m === 'schneewehe' ? 2.4 + r() * 1.2 : m === 'eisnadel' ? 7 + r() * 6 : 1.8 + r() * 1.4;
          stelle(m, o.x, o.z, hoch, hoch * 0.4, zu(seite * o.tz, -seite * o.tx), 1.5);
          for (const ab of [14 + r() * 6, 25 + r() * 10]) {
            const t = ortAufWeg(strecke, s + (r() - 0.5) * 4, seite * (q.halb + ab));
            if (boden.steil(t.x, t.z) < 0.75) stelle('tanne', t.x, t.z, 7 + r() * 6, 1.8, r() * 360, 3);
          }
        }
      }
      s += Math.max(4, schritt);
    }
  }

  /* Höhle: Kristalle an den Mundlöchern, Eisnadeln wie Torpfosten. */
  for (const st of tunnelStuecke(strecke)) {
    for (const s of [st.von - 3, st.bis + 3]) {
      const q = abtastungBei(strecke, (s + strecke.laenge) % strecke.laenge);
      for (const seite of [-1, 1]) {
        const o = ortAufWeg(strecke, s, seite * (q.halb + 4));
        stelle('kristall_gross', o.x, o.z, 6 + r() * 2, 2, r() * 360, 0.5);
        const o2 = ortAufWeg(strecke, s + (s < st.bis ? -6 : 6), seite * (q.halb + 8));
        stelle('eisnadel', o2.x, o2.z, 16 + r() * 6, 3, r() * 360, 0.5);
      }
    }
  }

  /* An den Spaltenrändern glitzern kleine Kristalle. */
  for (const sp of SPALTEN) {
    const l = Math.hypot(sp.tx, sp.tz);
    for (let n = 0; n < 16; n += 1) {
      const laengs = (r() - 0.5) * sp.lang * 1.4;
      const seite = r() < 0.5 ? -1 : 1;
      const x = sp.x + (sp.tx / l) * laengs + (-sp.tz / l) * seite * (SPALTE_HALB + 2.5);
      const z = sp.z + (sp.tz / l) * laengs + (sp.tx / l) * seite * (SPALTE_HALB + 2.5);
      stelle('kristall_klein', x, z, 1.6 + r() * 1.4, 0.8, r() * 360, 1);
    }
  }

  /* Plateau: Aussichtsturm, Festzelt und ein Eisbär, der zuschaut. */
  {
    const ziele: [Modell, number, number][] = [
      ['holzturm', 13, 1],
      ['festzelt', 9, 1],
      ['eisbaer', 4.2, -1],
      ['eisbaer', 3.6, 1],
    ];
    let k = 0;
    for (let s = 0; s < strecke.laenge && k < ziele.length; s += 37) {
      const q = abtastungBei(strecke, s);
      if (q.art !== 'schnee' || q.y < PLATEAU - 1) continue;
      const [m, hoch, seite] = ziele[k]!;
      const o = ortAufWeg(strecke, s, seite * (q.halb + 9 + hoch * 0.3));
      if (stelle(m, o.x, o.z, hoch, hoch * 0.4, zu(seite * o.tz, -seite * o.tx), 1)) k += 1;
    }
  }

  /* Tannen unten am Gletscher, wo noch Schnee frei ist, und Schneemänner. */
  for (let n = 0; n < 1400; n += 1) {
    const s = r() * strecke.laenge;
    const q = abtastungBei(strecke, s);
    if (!hatFahrbahn(q.art) || q.art === 'tunnel') continue;
    const seite = r() < 0.5 ? -1 : 1;
    const o = ortAufWeg(strecke, s, seite * (q.halb + 9 + r() * 40));
    const y = boden.hoehe(o.x, o.z);
    if (y > 22 || boden.steil(o.x, o.z) > 0.6) continue;
    stelle('tanne', o.x, o.z, 6 + r() * 5, 1.6, r() * 360, 3);
  }

  /* Meer: Eisschollen mit Tieren in Bucht und Lagune, eine Walflosse, rundum Eisberge bis zum Horizont. */
  for (const flaeche of [BUCHT, LAGUNE]) {
    const xs = flaeche.map((p) => p.x);
    const zs = flaeche.map((p) => p.z);
    for (let n = 0; n < 40; n += 1) {
      const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs));
      const z = Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs));
      if (!imVieleck(flaeche, x, z)) continue;
      const g = 9 + r() * 6;
      if (!schwimmt('eisscholle', x, z, g * 0.25, g * 0.6, r() * 360, 0.3)) continue;
      const tier: Modell = r() < 0.4 ? 'robbe' : r() < 0.5 ? 'walross' : r() < 0.7 ? 'pinguin_fan' : 'pinguin_fan2';
      setze(tier, { x: x + (r() - 0.5) * 2, y: z + (r() - 0.5) * 2, boden: EIS_WASSER + g * 0.12, mass: tier === 'walross' ? 2.4 : tier === 'robbe' ? 1.4 : 1.4, dreh: r() * 360 });
    }
  }
  {
    const x = (BUCHT[3]!.x + BUCHT[6]!.x) / 2;
    const z = (BUCHT[3]!.z + BUCHT[6]!.z) / 2;
    schwimmt('walflosse', x, z, 6, 3, 200, 0.8);
  }
  // Rundum Eisberge zwischen Gletscher und Panorama — sie verdecken die Linie, an der Meer und Bild sich treffen.
  for (let n = 0; n < 140; n += 1) {
    const w = r() * Math.PI * 2;
    const d = horizont - 260 + r() * 225;
    const x = mitte[0] + Math.cos(w) * d;
    const z = mitte[1] + Math.sin(w) * d;
    const spitz = r() < 0.5;
    const hoch = spitz ? 30 + r() * 45 : 20 + r() * 25;
    schwimmt(spitz ? 'eisberg_spitz' : 'eisberg_tafel', x, z, hoch, hoch * 0.7, r() * 360, 2);
  }
  // Ein paar kleine Eisberge in der Bucht, weit weg von der Brücke.
  for (let n = 0; n < 30; n += 1) {
    const x = BUCHT[0]!.x + r() * (BUCHT[4]!.x - BUCHT[0]!.x);
    const z = BUCHT[1]!.z + r() * (BUCHT[6]!.z - BUCHT[1]!.z);
    if (!imVieleck(BUCHT, x, z) || rand(x, z, 35) !== null) continue;
    const hoch = 9 + r() * 12;
    schwimmt(r() < 0.5 ? 'eisberg_spitz' : 'eisberg_tafel', x, z, hoch, hoch * 0.7, r() * 360, 1);
  }
  return plan;
}

export function Gletscherwelt({ strecke, mitte, rennen }: { strecke: Strecke; mitte: [number, number]; rennen: React.RefObject<Rennen> }): React.JSX.Element {
  const boden = useMemo(() => eisbodenVon(strecke), [strecke]);
  const horizont = useMemo(() => eisHorizont(strecke, mitte), [strecke, mitte]);
  const eis = useModelle(WUENSCHE_EIS, '/kart/eis');
  const markt = useModelle(WUENSCHE_MARKT, '/kart/markt');
  const burg = useModelle(WUENSCHE_BURG, '/kart');
  const modelle = useMemo((): Record<string, Object3D> => ({ ...ohneHd(burg.modelle), ...ohneHd(markt.modelle), ...ohneHd(eis.modelle) }), [burg.modelle, markt.modelle, eis.modelle]);
  const plan = useMemo(() => {
    if (!eis.fertig || !markt.fertig || !burg.fertig) return null;
    const fuss: Partial<Record<Modell, Fuss>> = {};
    for (const m of [...EIS, ...MARKT, ...BURG]) {
      const o = modelle[m];
      if (o) fuss[m] = miss(o);
    }
    return aufstellung(strecke, fuss, boden, mitte, horizont);
  }, [eis.fertig, markt.fertig, burg.fertig, modelle, strecke, boden, mitte, horizont]);
  return (
    <group>
      <Boden boden={boden} />
      <Meer mitte={mitte} weit={horizont} />
      <Schollen strecke={strecke} />
      <Fahrbahn strecke={strecke} />
      <Kristallhoehle strecke={strecke} />
      <Hoehlenlicht strecke={strecke} />
      {plan &&
        Object.entries(plan).map(([name, teile]) => {
          const modell = modelle[name];
          if (!modell || !teile || teile.length === 0) return null;
          const fern = MIT_FERN.has(name) ? modelle[`${name}_fern`] : undefined;
          return <Kachelschar key={name} name={name} modell={modell} fern={fern} teile={teile} sicht={QUALITAET.sicht} schatten={QUALITAET.alleSchatten || !OHNE_SCHATTEN.has(name)} />;
        })}
      {plan?.laterne && <Laternenlicht teile={plan.laterne} strecke={strecke} rennen={rennen} />}
    </group>
  );
}

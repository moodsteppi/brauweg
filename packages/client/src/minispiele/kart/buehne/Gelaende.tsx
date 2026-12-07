/**
 * Gelände statt flacher Wiese (Grafik-Plan G5, Robin 06.12.2026 mit Vergleichsvideos:
 * „Das Grün ist noch ein Problem", „der Übergang von Hintergrund zu Grünfläche
 * komisch").
 *
 * Bis G5 lag eine 1400er-Ebene bis zum Panorama, und wo sie auf den gemalten
 * Zylinder traf, sah man die Kante. Jetzt ist der Boden ein Höhenfeld:
 * - **flach** nahe jeder Fahrbahn (Physik, Rand, Herde und Häuser stehen auf 0),
 * - **Böschungen und Hügel** dahinter, damit die Strecke eingefasst wirkt statt
 *   auf einer Wiese bis zum Horizont zu liegen,
 * - **ein Rand**, der vor dem Panorama ansteigt und dessen unteren Teil
 *   verdeckt: Die Naht liegt hinter einem Kamm,
 * - **Wasser** bleibt auf 0, mit flachem Ufer, sonst stünde der Fluss im Hang.
 *
 * Das Gras ist entsättigt und getönt (vorher fast reines Grün mit Faktor 1,6),
 * große Flecken kommen aus Eckfarben: warme, trockene Kuppen, sattere Senken.
 *
 * `gelaendeVon(strecke)` rechnet das Feld einmal je Strecke; Deko und Weide
 * stellen ihre Teile mit `hoehe(x, z)` auf den Hang.
 */

import { useEffect, useMemo } from 'react';
import { BufferAttribute, type BufferGeometry, Color, MeshStandardMaterial, PlaneGeometry, type Texture } from 'three';

import { useKacheln, weltUV } from '../../golf/neu/stoffe';
import { imWasser, type Strecke } from '../strecke';
import { KURS } from './gemeinsam';

/** Kantenlänge einer Zelle des Höhenfelds. */
const ZELLE = 4;
/** Halbe Kantenlänge des Felds um die Streckenmitte (Panorama steht bei 360). */
const WEITE = 400;
/** Bis hierhin (hinter dem Fahrbahnrand) bleibt der Boden flach. */
const FLACH = 20;
/** Hier sind die Böschungen oben. */
const HANG_OBEN = 62;
/** Ab diesem Abstand zur Mitte steigt der Rand vor dem Panorama an. */
const RAND_VON = 215;
const RAND_BIS = 345;

export interface Gelaende {
  /** Bodenhöhe an (x, z); außerhalb des Felds die des Rands. */
  hoehe(x: number, z: number): number;
  /** Abstand hinter dem nächsten Fahrbahnrand (Haupt- oder Nebenweg). */
  abstand(x: number, z: number): number;
  /** Grasfarbe an (x, z): Die Grasstreifen am Rand nehmen dieselbe, sonst sähe man ihre Kante. */
  farbeBei(x: number, z: number): [number, number, number];
  x0: number;
  z0: number;
  n: number;
  h: Float32Array;
  /** Eckfarbe je Gitterpunkt (r, g, b). */
  farbe: Float32Array;
}

/** Wertrauschen, fest aus der Lage: dieselben Hügel bei jedem Öffnen. */
function rauschen(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const h = (a: number, b: number) => {
    let t = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    t = Math.imul(t ^ (t >>> 13), 1274126177);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = h(xi, zi) + (h(xi + 1, zi) - h(xi, zi)) * u;
  const b = h(xi, zi + 1) + (h(xi + 1, zi + 1) - h(xi, zi + 1)) * u;
  return a + (b - a) * v;
}

function fbm(x: number, z: number): number {
  return rauschen(x, z) * 0.55 + rauschen(x * 2.1 + 17, z * 2.1 - 9) * 0.3 + rauschen(x * 4.3 - 5, z * 4.3 + 31) * 0.15;
}

const glatt = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Abstandstransformation (zwei Durchgänge, 3-4-Gewichte) auf dem Gitter: Was
 * nah an Strecke oder Wasser liegt, ist exakt gesetzt, der Rest wird
 * fortgeschrieben. Kostet zwei Läufe über 40 000 Zellen statt Abstandsfragen
 * an tausende Streckenpunkte.
 */
function verteile(d: Float32Array, n: number): void {
  const s = ZELLE;
  const q = ZELLE * 1.4142;
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = j * n + i;
      let v = d[k]!;
      if (i > 0) v = Math.min(v, d[k - 1]! + s);
      if (j > 0) {
        v = Math.min(v, d[k - n]! + s);
        if (i > 0) v = Math.min(v, d[k - n - 1]! + q);
        if (i < n - 1) v = Math.min(v, d[k - n + 1]! + q);
      }
      d[k] = v;
    }
  }
  for (let j = n - 1; j >= 0; j -= 1) {
    for (let i = n - 1; i >= 0; i -= 1) {
      const k = j * n + i;
      let v = d[k]!;
      if (i < n - 1) v = Math.min(v, d[k + 1]! + s);
      if (j < n - 1) {
        v = Math.min(v, d[k + n]! + s);
        if (i < n - 1) v = Math.min(v, d[k + n + 1]! + q);
        if (i > 0) v = Math.min(v, d[k + n - 1]! + q);
      }
      d[k] = v;
    }
  }
}

const LAGER = new WeakMap<Strecke, Gelaende>();

export function gelaendeVon(strecke: Strecke): Gelaende {
  const alt = LAGER.get(strecke);
  if (alt) return alt;
  let mx = 0;
  let mz = 0;
  for (const p of strecke.proben) {
    mx += p.x;
    mz += p.z;
  }
  mx /= strecke.proben.length;
  mz /= strecke.proben.length;
  const n = Math.round((2 * WEITE) / ZELLE) + 1;
  const x0 = mx - WEITE;
  const z0 = mz - WEITE;

  // Abstand hinter dem Fahrbahnrand: um jeden Streckenpunkt exakt, dann verteilt.
  const strasse = new Float32Array(n * n).fill(1e6);
  const linien = [strecke.proben, ...strecke.nebenwege.map((nw) => nw.proben)];
  for (const proben of linien) {
    for (const p of proben) {
      const r = p.halb + 10;
      const i0 = Math.max(0, Math.floor((p.x - r - x0) / ZELLE));
      const i1 = Math.min(n - 1, Math.ceil((p.x + r - x0) / ZELLE));
      const j0 = Math.max(0, Math.floor((p.z - r - z0) / ZELLE));
      const j1 = Math.min(n - 1, Math.ceil((p.z + r - z0) / ZELLE));
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          const d = Math.max(0, Math.hypot(x0 + i * ZELLE - p.x, z0 + j * ZELLE - p.z) - p.halb);
          const k = j * n + i;
          if (d < strasse[k]!) strasse[k] = d;
        }
      }
    }
  }
  verteile(strasse, n);

  // Abstand zum Wasser: Zellen im See auf 0, dann verteilt.
  const wasser = new Float32Array(n * n).fill(1e6);
  const nass = new Uint8Array(n * n);
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      if (imWasser(strecke, x0 + i * ZELLE, z0 + j * ZELLE)) {
        wasser[j * n + i] = 0;
        nass[j * n + i] = 1;
      }
    }
  }
  verteile(wasser, n);

  const h = new Float32Array(n * n);
  const farbe = new Float32Array(n * n * 3);
  // Gelbgrün statt Neongrün, Kuppen trocken-oliv, Senken satter.
  const warm = new Color('#a8a65a');
  const satt = new Color('#5f8f3a');
  const grund = new Color('#86a84c');
  const c = new Color();
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = j * n + i;
      const x = x0 + i * ZELLE;
      const z = z0 + j * ZELLE;
      const d = strasse[k]!;
      const r = Math.hypot(x - mx, z - mz);
      const huegel = fbm(x / 70, z / 70);
      // Böschung: steigt hinter der flachen Zone an, unterschiedlich hoch je nach Hügel.
      const hang = glatt(FLACH, HANG_OBEN, d) * (4 + huegel * 14);
      // Weiter draußen wellig, damit zwischen Böschung und Rand kein Teller liegt.
      const welle = glatt(HANG_OBEN, HANG_OBEN + 60, d) * fbm(x / 38 + 50, z / 38) * 9;
      // Der Kamm vor dem Panorama – aber nie über einer Fahrbahn: Die Weide reicht bis r ≈ 260 hinaus,
      // dort stand der Kamm sonst als Decke über der Strecke.
      const rand = glatt(RAND_VON, RAND_BIS, r) * (16 + fbm(x / 55 - 20, z / 55) * 18) * glatt(FLACH, HANG_OBEN + 20, d);
      let y = hang + welle + rand;
      // Ufer: flach auslaufen, im Wasser selbst knapp unter der Wasserfläche.
      y *= glatt(2, 22, wasser[k]!);
      if (nass[k]) y = -0.05;
      h[k] = y;
      // Kuppen warm und trocken, Senken satter; dazu große Flecken.
      const fleck = fbm(x / 22 + 7, z / 22 - 3);
      c.copy(grund).lerp(satt, glatt(0.35, 0.75, fleck) * 0.8).lerp(warm, glatt(3, 16, y) * 0.42 + glatt(0.6, 0.9, fbm(x / 14, z / 14 + 40)) * 0.35);
      const hell = 0.9 + fbm(x / 9 - 30, z / 9) * 0.2;
      farbe[k * 3] = c.r * hell;
      farbe[k * 3 + 1] = c.g * hell;
      farbe[k * 3 + 2] = c.b * hell;
    }
  }

  const feld = (werte: Float32Array, x: number, z: number, aussen: number): number => {
    const fi = (x - x0) / ZELLE;
    const fj = (z - z0) / ZELLE;
    if (fi < 0 || fj < 0 || fi >= n - 1 || fj >= n - 1) return aussen;
    const i = Math.floor(fi);
    const j = Math.floor(fj);
    const u = fi - i;
    const v = fj - j;
    const k = j * n + i;
    const a = werte[k]! + (werte[k + 1]! - werte[k]!) * u;
    const b = werte[k + n]! + (werte[k + n + 1]! - werte[k + n]!) * u;
    return a + (b - a) * v;
  };
  const g: Gelaende = {
    hoehe: (x, z) => feld(h, x, z, 30),
    abstand: (x, z) => feld(strasse, x, z, 1e6),
    farbeBei: (x, z) => {
      const i = Math.min(n - 1, Math.max(0, Math.round((x - x0) / ZELLE)));
      const j = Math.min(n - 1, Math.max(0, Math.round((z - z0) / ZELLE)));
      const k = (j * n + i) * 3;
      return [farbe[k]!, farbe[k + 1]!, farbe[k + 2]!];
    },
    x0,
    z0,
    n,
    h,
    farbe,
  };
  LAGER.set(strecke, g);
  return g;
}

/**
 * Grasstoff: Die Wiesenkachel liefert nur noch die Zeichnung (Halme, Blüten),
 * den Farbton geben die Eckfarben. Die Kachel ist fast reines Grün (Mittel
 * 36/82/10, linear kaum Rot und gar kein Blau); jeder Farbfaktor darauf machte
 * sie nur heller, nie weicher – genau das „knallige Grün", das Robin störte.
 */
export function grasStoff(bild: Texture | null, eckfarben: boolean): MeshStandardMaterial {
  const stoff = new MeshStandardMaterial({ map: bild ?? undefined, color: eckfarben ? '#ffffff' : '#7fa64a', roughness: 1, vertexColors: eckfarben });
  stoff.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
         vec4 kachel = texture2D(map, vMapUv);
         // Helligkeit relativ zum Mittel der Kachel (linear ≈ 0,06): 1 heißt „Farbe wie die Ecke".
         float zeichnung = clamp(dot(kachel.rgb, vec3(0.299, 0.587, 0.114)) / 0.06, 0.45, 2.0);
         diffuseColor.rgb *= zeichnung;
       #endif`,
    );
  };
  stoff.customProgramCacheKey = () => `gras-${eckfarben ? 'ecke' : 'flach'}`;
  return stoff;
}

/** Eckfarben einer fertigen Fläche aus dem Gelände (Grasstreifen an der Fahrbahn). */
export function einfaerben(geo: BufferGeometry, g: Gelaende): BufferGeometry {
  const ort = geo.getAttribute('position');
  const werte = new Float32Array(ort.count * 3);
  for (let k = 0; k < ort.count; k += 1) {
    const [r, gr, b] = g.farbeBei(ort.getX(k), ort.getZ(k));
    werte[k * 3] = r;
    werte[k * 3 + 1] = gr;
    werte[k * 3 + 2] = b;
  }
  geo.setAttribute('color', new BufferAttribute(werte, 3));
  return geo;
}

/** Der Boden: Höhenfeld mit Gras bis an den Kamm vor dem Panorama. */
export function Gelaendeboden({ strecke }: { strecke: Strecke }): React.JSX.Element {
  const kacheln = useKacheln(KURS, ['umland']);
  const geo = useMemo(() => {
    const g = gelaendeVon(strecke);
    const span = (g.n - 1) * ZELLE;
    const geom = new PlaneGeometry(span, span, g.n - 1, g.n - 1).rotateX(-Math.PI / 2);
    const ort = geom.getAttribute('position');
    // Nach rotateX liegt Zeile 0 der Ebene bei −z: genau die Reihenfolge des Felds (j wächst mit z).
    for (let k = 0; k < ort.count; k += 1) {
      ort.setY(k, g.h[k]!);
    }
    geom.translate(g.x0 + span / 2, -0.02, g.z0 + span / 2);
    geom.setAttribute('color', new BufferAttribute(g.farbe, 3));
    geom.computeVertexNormals();
    return weltUV(geom, 1 / 7);
  }, [strecke]);
  useEffect(() => () => geo.dispose(), [geo]);
  const stoff = useMemo(() => grasStoff(kacheln.umland.bild, true), [kacheln.umland.bild]);
  useEffect(() => () => stoff.dispose(), [stoff]);
  return <mesh geometry={geo} material={stoff} receiveShadow />;
}

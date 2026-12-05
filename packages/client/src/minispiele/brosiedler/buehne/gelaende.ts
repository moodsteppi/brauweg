/**
 * Reine Rechnungen der Bühne rund um das Höhenfeld — ohne three, ohne DOM,
 * damit sie sich mit vitest prüfen lassen: Höhe und Normale an jedem Punkt,
 * Kachel-Gitter (Chunks) mit Detailstufen und Schürzen, Splat-Gewichte der
 * Bodentexturen, Tiefe und Küstenabstand fürs Wasser und der Strahl auf das
 * Höhenfeld (Feld unter dem Finger).
 */

import { BODEN, STRASSE, type WeltDaten } from './welt';

/** Kantenlänge einer Kachel in Feldern. */
export const CHUNK = 32;
/** Gitterabstand je Detailstufe: Stufe 0 halbiert das Feld, Stufe 3 nimmt jede vierte Ecke. */
export const LOD_SCHRITTE = [0.5, 1, 2, 4] as const;
/** So tief hängen die Schürzen unter dem Kachelrand und verdecken Risse zwischen Detailstufen. */
export const SCHUERZE = 0.6;

type Hoehenwelt = Pick<WeltDaten, 'breite' | 'hoehe' | 'hoehen'>;

function ecke(w: Hoehenwelt, x: number, y: number): number {
  const cx = x < 0 ? 0 : x > w.breite ? w.breite : x;
  const cy = y < 0 ? 0 : y > w.hoehe ? w.hoehe : y;
  return w.hoehen[cy * (w.breite + 1) + cx];
}

/** Catmull-Rom, auf die beiden inneren Stützwerte begrenzt: kein Überschwingen, ebene Flächen bleiben eben. */
export function crBegrenzt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  if (t <= 0) return p1;
  if (t >= 1) return p2;
  const t2 = t * t;
  const t3 = t2 * t;
  const v = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  const lo = p1 < p2 ? p1 : p2;
  const hi = p1 < p2 ? p2 : p1;
  return v < lo ? lo : v > hi ? hi : v;
}

/** Höhe der Geländeoberfläche an einem Weltpunkt (X, Z), weich zwischen den Ecken. */
export function hoeheAn(w: Hoehenwelt, x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const tx = x - ix;
  const tz = z - iz;
  if (tx === 0 && tz === 0) return ecke(w, ix, iz);
  if (tz === 0) return crBegrenzt(ecke(w, ix - 1, iz), ecke(w, ix, iz), ecke(w, ix + 1, iz), ecke(w, ix + 2, iz), tx);
  if (tx === 0) return crBegrenzt(ecke(w, ix, iz - 1), ecke(w, ix, iz), ecke(w, ix, iz + 1), ecke(w, ix, iz + 2), tz);
  const r = [0, 0, 0, 0];
  for (let j = 0; j < 4; j++) {
    const y = iz - 1 + j;
    r[j] = crBegrenzt(ecke(w, ix - 1, y), ecke(w, ix, y), ecke(w, ix + 1, y), ecke(w, ix + 2, y), tx);
  }
  return crBegrenzt(r[0], r[1], r[2], r[3], tz);
}

/** Flächennormale an (X, Z) aus zentralen Differenzen; schreibt in `aus` [nx, ny, nz]. */
export function normaleAn(w: Hoehenwelt, x: number, z: number, aus: number[] | Float32Array = [0, 0, 0], e = 0.5): number[] | Float32Array {
  const hx = hoeheAn(w, x + e, z) - hoeheAn(w, x - e, z);
  const hz = hoeheAn(w, x, z + e) - hoeheAn(w, x, z - e);
  const nx = -hx;
  const ny = 2 * e;
  const nz = -hz;
  const l = Math.hypot(nx, ny, nz) || 1;
  aus[0] = nx / l;
  aus[1] = ny / l;
  aus[2] = nz / l;
  return aus;
}

// ---------------------------------------------------------------------------
// Kacheln
// ---------------------------------------------------------------------------

export interface KachelGitter {
  positionen: Float32Array;
  normalen: Float32Array;
  index: Uint32Array | Uint16Array;
  /** Kleinste und größte Höhe (für die Hüllkugel). */
  min: number;
  max: number;
}

export function kachelZahl(w: Pick<WeltDaten, 'breite' | 'hoehe'>): [number, number] {
  return [Math.ceil(w.breite / CHUNK), Math.ceil(w.hoehe / CHUNK)];
}

/**
 * Das Gitter einer Kachel: (n + 1)² Punkte im Abstand `schritt`, dazu eine
 * Schürze rundum, die `SCHUERZE` tief nach unten hängt. Die Schürze kostet
 * 4n Vierecke und erspart das Vernähen der Detailstufen.
 */
export function baueKachel(w: Hoehenwelt, kx: number, ky: number, schritt: number): KachelGitter {
  const x0 = kx * CHUNK;
  const z0 = ky * CHUNK;
  const bx = Math.min(CHUNK, w.breite - x0);
  const bz = Math.min(CHUNK, w.hoehe - z0);
  const nx = Math.max(1, Math.round(bx / schritt));
  const nz = Math.max(1, Math.round(bz / schritt));
  const sx = bx / nx;
  const sz = bz / nz;
  const innen = (nx + 1) * (nz + 1);
  const rand = 2 * (nx + 1) + 2 * (nz + 1);
  const n = innen + rand;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const nn = [0, 0, 0];
  let min = Infinity;
  let max = -Infinity;
  const e = Math.max(0.35, Math.min(schritt, 1));
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      const x = x0 + i * sx;
      const z = z0 + j * sz;
      const h = hoeheAn(w, x, z);
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      normaleAn(w, x, z, nn, e);
      nor[k * 3] = nn[0];
      nor[k * 3 + 1] = nn[1];
      nor[k * 3 + 2] = nn[2];
      if (h < min) min = h;
      if (h > max) max = h;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + (nx + 1);
      const d = c + 1;
      // Diagonale abwechselnd, damit Böschungen nicht alle in dieselbe Richtung „kämmen“.
      if ((i + j) % 2 === 0) idx.push(a, c, b, b, c, d);
      else idx.push(a, c, d, a, d, b);
    }
  }
  // Schürzen: je Rand eine Reihe Punkte darunter.
  let s = innen;
  const schuerze = (ring: number[], umkehren: boolean) => {
    const start = s;
    for (const k of ring) {
      pos[s * 3] = pos[k * 3];
      pos[s * 3 + 1] = pos[k * 3 + 1] - SCHUERZE;
      pos[s * 3 + 2] = pos[k * 3 + 2];
      nor[s * 3] = nor[k * 3];
      nor[s * 3 + 1] = nor[k * 3 + 1];
      nor[s * 3 + 2] = nor[k * 3 + 2];
      s++;
    }
    for (let q = 0; q < ring.length - 1; q++) {
      const a = ring[q];
      const b = ring[q + 1];
      const c = start + q;
      const d = start + q + 1;
      if (umkehren) idx.push(a, b, c, b, d, c);
      else idx.push(a, c, b, b, c, d);
    }
  };
  const oben: number[] = [];
  const unten: number[] = [];
  for (let i = 0; i <= nx; i++) {
    oben.push(i);
    unten.push(nz * (nx + 1) + i);
  }
  const links: number[] = [];
  const rechts: number[] = [];
  for (let j = 0; j <= nz; j++) {
    links.push(j * (nx + 1));
    rechts.push(j * (nx + 1) + nx);
  }
  schuerze(oben, true);
  schuerze(unten, false);
  schuerze(links, false);
  schuerze(rechts, true);
  const index = n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
  return { positionen: pos, normalen: nor, index, min, max };
}

/** Detailstufe einer Kachel nach Abstand ihrer Mitte zur Kamera, gemessen in Kachelbreiten. */
export function detailstufe(abstand: number, nahGrenze: number): number {
  const k = abstand / CHUNK;
  if (k < nahGrenze) return 0;
  if (k < nahGrenze * 2) return 1;
  if (k < nahGrenze * 3.5) return 2;
  return 3;
}

// ---------------------------------------------------------------------------
// Splat
// ---------------------------------------------------------------------------

/**
 * Die acht Bodenschichten, verteilt auf zwei RGBA-Bilder:
 * A = gras, grasDunkel, sand, erde · B = fels, feld, pflaster, weg (Feldweg).
 * Schnee auf den Gipfeln malt der Shader nach der Höhe, er braucht keinen Kanal.
 */
export const SCHICHTEN = ['gras', 'gras-dunkel', 'sand', 'erde', 'fels', 'feld', 'pflaster', 'weg'] as const;
export type Schicht = (typeof SCHICHTEN)[number];

/** Grundgewichte einer Bodenart (Reihenfolge wie `SCHICHTEN`). */
export function bodenGewichte(boden: number, hoehe: number): number[] {
  const g = [0, 0, 0, 0, 0, 0, 0, 0];
  if (hoehe < 0.16 && boden !== BODEN.fels && boden !== BODEN.berg) {
    g[2] = 1;
    return g;
  }
  switch (boden) {
    case BODEN.wasser:
    case BODEN.strand:
      g[2] = 1;
      break;
    case BODEN.wiese:
      g[0] = 1;
      break;
    case BODEN.huegel:
      g[0] = 0.45;
      g[1] = 0.55;
      break;
    case BODEN.berg:
      // Bergwiese; Fels kommt im Shader über die Hangneigung dazu.
      g[4] = 0.3;
      g[1] = 0.7;
      break;
    case BODEN.feld:
      g[5] = 1;
      break;
    case BODEN.waldboden:
      g[1] = 1;
      break;
    case BODEN.erde:
      g[3] = 1;
      break;
    case BODEN.fels:
      g[4] = 1;
      break;
    // Stadtbild: Der Platz ist Pflaster, weich gezeichnet wie jeder Boden (Straßen bleiben hart).
    case BODEN.platz:
      g[6] = 1;
      break;
    case BODEN.hof:
      g[6] = 0.6;
      g[3] = 0.4;
      break;
    case BODEN.garten:
      g[5] = 0.5;
      g[1] = 0.5;
      break;
    default:
      g[0] = 1;
  }
  return g;
}

/** Weichzeichnen eines Kanals: ein Kasten 3×3, `n` Mal. */
function weich(f: Float32Array, b: number, h: number, n: number): void {
  const t = new Float32Array(f.length);
  for (let r = 0; r < n; r++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < b; x++) {
        let s = 0;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= b) continue;
            s += f[yy * b + xx];
            c++;
          }
        }
        t[y * b + x] = s / c;
      }
    }
    f.set(t);
  }
}

export interface SplatKarte {
  breite: number;
  hoehe: number;
  /** RGBA8: gras, grasDunkel, sand, erde. */
  a: Uint8Array;
  /** RGBA8: fels, feld, pflaster, schnee. */
  b: Uint8Array;
}

/**
 * Splat-Gewichte in `aufloesung` Texeln je Feld. Der Boden wird zweimal
 * weichgezeichnet (weiche Übergänge über etwa ein Feld), Straßen gar nicht:
 * Sie bleiben genau so breit wie ihr Feld, die Kante macht der Shader
 * (Schwelle + Rauschen). Die Summe je Texel ist 255 (± Rundung).
 */
export function splatKarte(w: WeltDaten, aufloesung = 2): SplatKarte {
  const B = w.breite * aufloesung;
  const H = w.hoehe * aufloesung;
  const karte: SplatKarte = { breite: B, hoehe: H, a: new Uint8Array(B * H * 4), b: new Uint8Array(B * H * 4) };
  splatBereich(w, karte, 0, 0, w.breite - 1, w.hoehe - 1, aufloesung);
  return karte;
}

/** Rand (in Texeln), den zwei Weichzeichner-Durchgänge in einen Ausschnitt hineinwirken. */
const SPLAT_RAND = 2;

/**
 * Rechnet die Splat-Gewichte für einen Ausschnitt von Feldern (fx0..fx1,
 * fy0..fy1, einschließlich) neu und schreibt sie in `karte`. Gerechnet wird
 * mit einem Rand, damit das Weichzeichnen genau dasselbe ergibt wie über
 * die ganze Karte. Gibt die geänderten Texelzeilen zurück [ty0, ty1].
 */
export function splatBereich(w: WeltDaten, karte: SplatKarte, fx0: number, fy0: number, fx1: number, fy1: number, aufloesung = 2): [number, number] {
  const B = karte.breite;
  const H = karte.hoehe;
  // Zielbereich in Texeln, um den Weichzeichner-Rand erweitert (das Ergebnis dort ändert sich mit).
  const zx0 = Math.max(0, fx0 * aufloesung - SPLAT_RAND);
  const zy0 = Math.max(0, fy0 * aufloesung - SPLAT_RAND);
  const zx1 = Math.min(B - 1, (fx1 + 1) * aufloesung - 1 + SPLAT_RAND);
  const zy1 = Math.min(H - 1, (fy1 + 1) * aufloesung - 1 + SPLAT_RAND);
  // Rechenbereich: noch einmal so viel Rand, damit die Randtexel des Ziels richtig gemittelt werden.
  const rx0 = Math.max(0, zx0 - SPLAT_RAND);
  const ry0 = Math.max(0, zy0 - SPLAT_RAND);
  const rx1 = Math.min(B - 1, zx1 + SPLAT_RAND);
  const ry1 = Math.min(H - 1, zy1 + SPLAT_RAND);
  const bb = rx1 - rx0 + 1;
  const hh = ry1 - ry0 + 1;
  const kanaele = Array.from({ length: 8 }, () => new Float32Array(bb * hh));
  const strasse = new Float32Array(bb * hh);
  const feldweg = new Float32Array(bb * hh);
  for (let ty = ry0; ty <= ry1; ty++) {
    for (let tx = rx0; tx <= rx1; tx++) {
      const wx = (tx + 0.5) / aufloesung;
      const wz = (ty + 0.5) / aufloesung;
      const fx = Math.min(w.breite - 1, Math.floor(wx));
      const fy = Math.min(w.hoehe - 1, Math.floor(wz));
      const f = fy * w.breite + fx;
      const g = bodenGewichte(w.boden[f], hoeheAn(w, wx, wz));
      const k = (ty - ry0) * bb + (tx - rx0);
      for (let i = 0; i < 8; i++) kanaele[i][k] = g[i];
      const s = w.strasse[f];
      if (s === STRASSE.pflaster) strasse[k] = 1;
      else if (s === STRASSE.feldweg) feldweg[k] = 1;
    }
  }
  for (const c of kanaele) weich(c, bb, hh, 2);
  const v = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let ty = zy0; ty <= zy1; ty++) {
    for (let tx = zx0; tx <= zx1; tx++) {
      const k = (ty - ry0) * bb + (tx - rx0);
      const p = strasse[k];
      const e = feldweg[k] * (1 - p);
      const rest = 1 - p - e;
      let sum = 0;
      for (let i = 0; i < 8; i++) {
        v[i] = kanaele[i][k] * rest;
        if (i === 6) v[i] += p;
        if (i === 7) v[i] += e;
        sum += v[i];
      }
      const m = sum > 0 ? 255 / sum : 0;
      const o = (ty * B + tx) * 4;
      for (let i = 0; i < 4; i++) {
        karte.a[o + i] = Math.round(v[i] * m);
        karte.b[o + i] = Math.round(v[4 + i] * m);
      }
    }
  }
  return [zy0, zy1];
}

/** Begrenzungsrechteck einer Liste von Feldindizes: [x0, y0, x1, y1] oder null. */
export function feldRahmen(breite: number, felder: readonly number[]): [number, number, number, number] | null {
  if (!felder.length) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const f of felder) {
    const x = f % breite;
    const y = (f - x) / breite;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

/**
 * Begrenzungsrechtecke je Gruppe von `raster` × `raster` Feldern. Ein Rechteck
 * um alle Felder zusammen spannte über die halbe Karte, sobald irgendwo ein
 * Bot einen Baum fällte und daheim einer wuchs — der Splat-Ausschnitt dafür
 * kostete am Handy 150 ms je Bild. Je Gruppe bleibt er klein.
 */
export function feldRahmenJeGruppe(breite: number, felder: readonly number[], raster = 16): [number, number, number, number][] {
  const gruppen = new Map<number, [number, number, number, number]>();
  for (const f of felder) {
    const x = f % breite;
    const y = (f - x) / breite;
    const schluessel = Math.floor(y / raster) * 4096 + Math.floor(x / raster);
    const r = gruppen.get(schluessel);
    if (!r) gruppen.set(schluessel, [x, y, x, y]);
    else {
      if (x < r[0]) r[0] = x;
      if (y < r[1]) r[1] = y;
      if (x > r[2]) r[2] = x;
      if (y > r[3]) r[3] = y;
    }
  }
  return [...gruppen.values()];
}

/** Welche Kacheln berühren diese Felder (mit Rand `rand` Felder für weiche Kurven und Schürzen)? */
export function kachelnVon(w: Pick<WeltDaten, 'breite' | 'hoehe'>, felder: readonly number[], rand = 0): Set<number> {
  const [nx, ny] = kachelZahl(w);
  const aus = new Set<number>();
  for (const f of felder) {
    const x = f % w.breite;
    const y = (f - x) / w.breite;
    const kx0 = Math.max(0, Math.floor((x - rand) / CHUNK));
    const kx1 = Math.min(nx - 1, Math.floor((x + rand) / CHUNK));
    const ky0 = Math.max(0, Math.floor((y - rand) / CHUNK));
    const ky1 = Math.min(ny - 1, Math.floor((y + rand) / CHUNK));
    for (let ky = ky0; ky <= ky1; ky++) for (let kx = kx0; kx <= kx1; kx++) aus.add(ky * nx + kx);
  }
  return aus;
}

/**
 * Haben sich an diesen Feldern Eckhöhen geändert? Vergleicht mit `kopie`
 * und schreibt die neuen Werte gleich hinein.
 */
export function hoehenAbgleich(w: Pick<WeltDaten, 'breite' | 'hoehen'>, kopie: Float32Array, felder: readonly number[] | null): boolean {
  if (!felder) {
    let anders = false;
    for (let i = 0; i < w.hoehen.length; i++) {
      if (kopie[i] !== w.hoehen[i]) {
        anders = true;
        kopie[i] = w.hoehen[i];
      }
    }
    return anders;
  }
  const B = w.breite + 1;
  let anders = false;
  for (const f of felder) {
    const x = f % w.breite;
    const y = (f - x) / w.breite;
    for (const k of [y * B + x, y * B + x + 1, (y + 1) * B + x, (y + 1) * B + x + 1]) {
      if (kopie[k] !== w.hoehen[k]) {
        anders = true;
        kopie[k] = w.hoehen[k];
      }
    }
  }
  return anders;
}

// ---------------------------------------------------------------------------
// Wasser
// ---------------------------------------------------------------------------

/** Wertebereich der Höhe im Küstenbild. */
export const KUESTE_HOEHE: [number, number] = [-6, 6];
/** Abstand zur Küste, ab dem das Wasser als offenes Meer gilt (Felder). */
export const KUESTE_WEIT = 24;

/**
 * Bild je Feldecke für den Wassershader, RGBA8:
 * R = Höhe (KUESTE_HOEHE auf 0..255), G = Abstand zum nächsten Land
 * (0..KUESTE_WEIT), B = Abstand im Land zum nächsten Wasser (0..8), A = 255.
 */
export function kuestenKarte(w: Hoehenwelt): { breite: number; hoehe: number; daten: Uint8Array } {
  const B = w.breite + 1;
  const H = w.hoehe + 1;
  const land = new Float32Array(B * H);
  const see = new Float32Array(B * H);
  const GROSS = 1e6;
  for (let k = 0; k < B * H; k++) {
    const istLand = w.hoehen[k] > 0;
    land[k] = istLand ? 0 : GROSS;
    see[k] = istLand ? GROSS : 0;
  }
  abstandFeld(land, B, H);
  abstandFeld(see, B, H);
  const daten = new Uint8Array(B * H * 4);
  const [lo, hi] = KUESTE_HOEHE;
  for (let k = 0; k < B * H; k++) {
    daten[k * 4] = Math.round(Math.max(0, Math.min(1, (w.hoehen[k] - lo) / (hi - lo))) * 255);
    daten[k * 4 + 1] = Math.round(Math.min(1, land[k] / KUESTE_WEIT) * 255);
    daten[k * 4 + 2] = Math.round(Math.min(1, see[k] / 8) * 255);
    daten[k * 4 + 3] = 255;
  }
  return { breite: B, hoehe: H, daten };
}

/** Zwei-Pass-Fasenabstand (1 / √2) — genau genug für Farbverläufe. */
export function abstandFeld(f: Float32Array, b: number, h: number): void {
  const D = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const k = y * b + x;
      let v = f[k];
      if (x > 0) v = Math.min(v, f[k - 1] + 1);
      if (y > 0) {
        v = Math.min(v, f[k - b] + 1);
        if (x > 0) v = Math.min(v, f[k - b - 1] + D);
        if (x < b - 1) v = Math.min(v, f[k - b + 1] + D);
      }
      f[k] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = b - 1; x >= 0; x--) {
      const k = y * b + x;
      let v = f[k];
      if (x < b - 1) v = Math.min(v, f[k + 1] + 1);
      if (y < h - 1) {
        v = Math.min(v, f[k + b] + 1);
        if (x < b - 1) v = Math.min(v, f[k + b + 1] + D);
        if (x > 0) v = Math.min(v, f[k + b - 1] + D);
      }
      f[k] = v;
    }
  }
}

// ---------------------------------------------------------------------------
// Strahl
// ---------------------------------------------------------------------------

/** Höchste Eckhöhe, mindestens 0 (der Wasserspiegel) — die Oberkante der Weltbox für den Strahl. */
export function hoechsteHoehe(w: Pick<WeltDaten, 'hoehen'>): number {
  let m = 0;
  const h = w.hoehen;
  for (let i = 0; i < h.length; i++) if (h[i] > m) m = h[i];
  return m;
}

/**
 * Abschnitt [ein, aus] eines Strahls in der Weltbox 0..breite × 0..oben × 0..hoehe
 * (Slab-Verfahren), ab t = 0; null, wenn er sie verfehlt.
 */
export function strahlInBox(
  breite: number,
  hoehe: number,
  oben: number,
  o: readonly [number, number, number],
  d: readonly [number, number, number],
): [number, number] | null {
  let ein = 0;
  let aus = Infinity;
  const grenzen: [number, number][] = [
    [0, breite],
    [0, oben],
    [0, hoehe],
  ];
  for (let a = 0; a < 3; a++) {
    const [lo, hi] = grenzen[a];
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < lo || o[a] > hi) return null;
      continue;
    }
    let t0 = (lo - o[a]) / d[a];
    let t1 = (hi - o[a]) / d[a];
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > ein) ein = t0;
    if (t1 < aus) aus = t1;
    if (ein > aus) return null;
  }
  return [ein, aus];
}

/**
 * Schnittpunkt eines Strahls mit dem Gelände (und dem Wasserspiegel: Wer
 * aufs Meer tippt, trifft die Wasserfläche). Schrittweise abtasten, dann
 * halbieren. Liefert den Weltpunkt oder null.
 *
 * Abgetastet wird nur, wo der Strahl in der Weltbox liegt (Karte × 0..höchste
 * Höhe). Vorher lief er in Viertelfeldern bis t = 2000 — außerhalb der Karte
 * über die fortgesetzten Randhöhen, bis zu 8.000 Höhenabfragen je Zeigerbewegung.
 * `oben` (höchste Eckhöhe) kann der Aufrufer zwischenspeichern; fehlt es, wird es gerechnet.
 */
export function strahlAufGelaende(
  w: Hoehenwelt,
  o: [number, number, number],
  d: [number, number, number],
  weit = 2000,
  oben = hoechsteHoehe(w),
): [number, number, number] | null {
  const hoehe = (x: number, z: number) => Math.max(0, hoeheAn(w, x, z));
  const schritt = 0.25;
  const unter = (t: number) => o[1] + d[1] * t - hoehe(o[0] + d[0] * t, o[2] + d[2] * t);
  // Etwas Luft über der höchsten Ecke: Die weiche Kurve überschwingt nicht (crBegrenzt), Rundung schon.
  const box = strahlInBox(w.breite, w.hoehe, oben + 0.01, o, d);
  if (!box) return null;
  let t = box[0];
  const ende = Math.min(box[1], weit);
  if (unter(t) < 0) {
    // Ursprung unter der Oberfläche (oder Eintritt durch die Seitenwand): dort, wo er steht.
    const x = o[0] + d[0] * t;
    const z = o[2] + d[2] * t;
    return [x, hoehe(x, z), z];
  }
  for (; t < ende; t += schritt) {
    const b0 = Math.min(t + schritt, ende);
    if (unter(b0) <= 0) {
      let a = t;
      let b = b0;
      for (let i = 0; i < 18; i++) {
        const m = (a + b) / 2;
        if (unter(m) > 0) a = m;
        else b = m;
      }
      const x = o[0] + d[0] * b;
      const z = o[2] + d[2] * b;
      return [x, hoehe(x, z), z];
    }
  }
  return null;
}

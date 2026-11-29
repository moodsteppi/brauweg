/**
 * Eine erzeugte Testwelt für die Vorführung der Bühne: 256 × 256 Felder,
 * zwölf Inseln (eine Startinsel um 70 × 70 Felder mit Stadt, eine
 * Nachbarsiedlung), Straßen, Wälder, Berge, Schiffe. Nur für die
 * Vorführung und Tests — das Spiel bekommt seine Welt vom Kern.
 */

import { BAUM, BODEN, STRASSE, ebneFlaeche, type BuehnenGebaeude, type BuehnenSchiff, type WeltDaten } from './welt';

// ---------------------------------------------------------------------------
// Rauschen (deterministisch aus der Saat)
// ---------------------------------------------------------------------------

function hash2(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function glatt(t: number): number {
  return t * t * (3 - 2 * t);
}

export function wertRauschen(x: number, y: number, s: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = glatt(x - ix);
  const fy = glatt(y - iy);
  const a = hash2(ix, iy, s);
  const b = hash2(ix + 1, iy, s);
  const c = hash2(ix, iy + 1, s);
  const d = hash2(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm(x: number, y: number, s: number, oktaven = 4): number {
  let v = 0;
  let a = 0.5;
  let f = 1;
  let n = 0;
  for (let i = 0; i < oktaven; i++) {
    v += a * wertRauschen(x * f, y * f, s + i * 17);
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return v / n;
}

export function zufallsquelle(saat: number): () => number {
  let s = saat >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Inseln
// ---------------------------------------------------------------------------

interface Inselplan {
  x: number;
  y: number;
  r: number;
  /** 0..1: wie viel Gebirge. */
  berg: number;
  wald: number;
  palmen: boolean;
  /** Lage des Gebirges relativ zur Mitte, in Inselradien. */
  bx?: number;
  by?: number;
}

const INSELN: Inselplan[] = [
  // Startinsel in der Mitte, Berge im Nordosten.
  { x: 120, y: 138, r: 46, berg: 0.9, wald: 0.6, palmen: false, bx: 0.5, by: -0.45 },
  { x: 205, y: 62, r: 34, berg: 1, wald: 0.7, palmen: false, bx: 0.2, by: -0.35 },
  { x: 48, y: 52, r: 30, berg: 0.6, wald: 0.8, palmen: false, bx: -0.4, by: -0.1 },
  { x: 212, y: 196, r: 26, berg: 0.6, wald: 0.5, palmen: false },
  { x: 40, y: 200, r: 22, berg: 0.2, wald: 0.6, palmen: true },
  { x: 130, y: 40, r: 19, berg: 0.7, wald: 0.5, palmen: false },
  { x: 180, y: 128, r: 13, berg: 0, wald: 0.4, palmen: true },
  { x: 90, y: 228, r: 12, berg: 0, wald: 0.3, palmen: true },
  { x: 236, y: 120, r: 10, berg: 0.3, wald: 0.5, palmen: false },
  { x: 160, y: 232, r: 11, berg: 0, wald: 0.2, palmen: true },
  { x: 22, y: 128, r: 12, berg: 0.5, wald: 0.6, palmen: false },
  { x: 82, y: 98, r: 7, berg: 0, wald: 0.2, palmen: true },
];

/** Bauhöhe der flachen Niederung. */
export const EBENE = Math.fround(0.42);

export interface Testwelt extends WeltDaten {
  /** Mitte der Startstadt (Feld). */
  stadt: [number, number];
  /** Kontor der Startinsel (für „zum Hafen fliegen“). */
  hafen: [number, number];
  /** Wasserwege der Schiffe: geschlossene Schleifen in Feldkoordinaten. */
  routen: [number, number][][];
}

/** Wert der Insel an einem Punkt: > 0 Land, steigt zur Mitte hin. */
function inselWert(x: number, y: number, saat: number): { v: number; insel: number } {
  let best = -1;
  let wo = -1;
  // Verbogene Koordinaten — Küsten werden zerklüftet statt kreisrund.
  const wx = x + (fbm(x * 0.035, y * 0.035, saat + 3) - 0.5) * 22;
  const wy = y + (fbm(x * 0.035, y * 0.035, saat + 9) - 0.5) * 22;
  for (let i = 0; i < INSELN.length; i++) {
    const p = INSELN[i];
    const d = Math.hypot(wx - p.x, wy - p.y) / p.r;
    const v = 1 - d;
    if (v > best) {
      best = v;
      wo = i;
    }
  }
  const rau = (fbm(x * 0.08, y * 0.08, saat + 21) - 0.5) * 0.25;
  return { v: best + rau, insel: wo };
}

/** Höhe je Ecke aus dem Inselwert. */
function eckhoehe(x: number, y: number, saat: number): number {
  const { v, insel } = inselWert(x, y, saat);
  if (v < 0) return Math.max(-5.5, v * 14 - 0.15);
  if (v < 0.04) return -0.15 + (v / 0.04) * 0.33;
  if (v < 0.09) return 0.18 + glatt((v - 0.04) / 0.05) * (EBENE - 0.18);
  const p = INSELN[insel];
  let h = EBENE;
  // Sanfte Hügel hier und da, das Gebirge nur in einem Teil der Insel.
  const huegel = fbm(x * 0.05, y * 0.05, saat + 41);
  // Die Mitte der Startinsel bleibt frei für die Stadt.
  const frei = insel === 0 ? glatt(Math.min(1, Math.max(0, Math.hypot(x - p.x, y - p.y) / p.r - 0.45) * 4)) : 1;
  if (huegel > 0.64) h += glatt(Math.min(1, (huegel - 0.64) / 0.12)) * 0.8 * frei;
  if (p.berg > 0) {
    const mx = p.x + (p.bx ?? 0) * p.r;
    const my = p.y + (p.by ?? 0) * p.r;
    // Verbogener Abstand: Das Gebirge ist kein Kreis, sondern ein Kamm mit Ausläufern.
    const bx = x + (fbm(x * 0.04, y * 0.04, saat + 91) - 0.5) * 18;
    const by = y + (fbm(x * 0.04, y * 0.04, saat + 97) - 0.5) * 18;
    const nah = 1 - Math.hypot(bx - mx, by - my) / (p.r * 0.66);
    if (nah > 0) {
      // Grate aus „geknicktem“ Rauschen, dazu Gipfel zur Mitte hin.
      const grat = 1 - Math.abs(fbm(x * 0.06, y * 0.06, saat + 57) * 2 - 1);
      const grat2 = 1 - Math.abs(fbm(x * 0.13, y * 0.13, saat + 59) * 2 - 1);
      const grund = Math.pow(nah, 1.15);
      const zack = 0.8 + 0.4 * fbm(x * 0.25, y * 0.25, saat + 61);
      const berg = grund * 4.5 + grund * Math.pow(grat, 2.2) * 6 + Math.pow(grund, 2.2) * grat2 * 3.5;
      h += berg * p.berg * zack * Math.min(1, (v - 0.09) * 6);
    }
  }
  return h;
}

export function erzeugeTestwelt(saat = 7, breite = 256, hoehe = 256): Testwelt {
  const B = breite;
  const H = hoehe;
  const hoehen = new Float32Array((B + 1) * (H + 1));
  for (let y = 0; y <= H; y++) for (let x = 0; x <= B; x++) hoehen[y * (B + 1) + x] = eckhoehe(x, y, saat);
  // Rand der Welt: offenes Meer.
  for (let y = 0; y <= H; y++) {
    for (let x = 0; x <= B; x++) {
      const r = Math.min(x, y, B - x, H - y);
      if (r < 6) hoehen[y * (B + 1) + x] = Math.min(hoehen[y * (B + 1) + x], -5.5 + r * 0.2);
    }
  }
  const boden = new Uint8Array(B * H);
  const baum = new Uint8Array(B * H);
  const strasse = new Uint8Array(B * H);
  const inselVon = new Int16Array(B * H);
  const welt: Testwelt = {
    breite: B,
    hoehe: H,
    hoehen,
    boden,
    baum,
    strasse,
    version: 1,
    gebaeude: [],
    schiffe: [],
    stadt: [0, 0],
    hafen: [0, 0],
    routen: [],
  };
  const ecke = (x: number, y: number) => hoehen[y * (B + 1) + x];
  const istEben = (x: number, y: number) => {
    const h = ecke(x, y);
    return h === EBENE && ecke(x + 1, y) === EBENE && ecke(x, y + 1) === EBENE && ecke(x + 1, y + 1) === EBENE;
  };
  const z = zufallsquelle(saat * 7919 + 1);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < B; x++) {
      const a = ecke(x, y);
      const b = ecke(x + 1, y);
      const c = ecke(x, y + 1);
      const d = ecke(x + 1, y + 1);
      const mitte = (a + b + c + d) / 4;
      const steil = Math.max(a, b, c, d) - Math.min(a, b, c, d);
      const f = y * B + x;
      inselVon[f] = inselWert(x + 0.5, y + 0.5, saat).insel;
      if (mitte < 0.02) boden[f] = BODEN.wasser;
      else if (mitte < 0.26) boden[f] = BODEN.strand;
      else if (steil > 1.3) boden[f] = BODEN.fels;
      else if (mitte > 1.7) boden[f] = BODEN.berg;
      else if (mitte > EBENE + 0.15) boden[f] = BODEN.huegel;
      else boden[f] = BODEN.wiese;
    }
  }

  // --- Stadt auf der Startinsel -------------------------------------------
  const gebaeude: BuehnenGebaeude[] = [];
  const belegt = new Uint8Array(B * H);
  let naechste = 1;
  const frei = (x: number, y: number, n: number, rand = 0) => {
    for (let j = y - rand; j < y + n + rand; j++) {
      for (let i = x - rand; i < x + n + rand; i++) {
        if (i < 0 || j < 0 || i >= B || j >= H) return false;
        if (!istEben(i, j) || belegt[j * B + i] || (strasse[j * B + i] && j >= y && j < y + n && i >= x && i < x + n)) return false;
      }
    }
    return true;
  };
  const setze = (art: string, x: number, y: number, n: number, drehung: number, bau = 1, besitzer = 0): boolean => {
    if (!frei(x, y, n)) return false;
    for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) belegt[j * B + i] = 1;
    gebaeude.push({ id: naechste++, art, x, y, groesse: n, drehung, bau, aktiv: z() < 0.8, besitzer });
    return true;
  };
  const strasseAn = (x: number, y: number, art: number = STRASSE.pflaster) => {
    if (x < 0 || y < 0 || x >= B || y >= H) return false;
    if (!istEben(x, y) || belegt[y * B + x]) return false;
    strasse[y * B + x] = art;
    return true;
  };

  // Hafen: der ebene 3×3-Platz an einer Südküste, der der Inselmitte am nächsten liegt.
  const s0 = INSELN[0];
  let hx = Math.round(s0.x) - 2;
  let hy = Math.round(s0.y);
  let bester = Infinity;
  for (let y = Math.round(s0.y - s0.r); y < s0.y + s0.r; y++) {
    for (let x = Math.round(s0.x - s0.r); x < s0.x + s0.r; x++) {
      if (x < 2 || y < 20 || x > B - 6 || y > H - 8) continue;
      let eben = true;
      for (let j = 0; j < 3 && eben; j++) for (let i = 0; i < 3; i++) if (!istEben(x + i, y + j)) eben = false;
      if (!eben) continue;
      let kueste = false;
      for (let k = 3; k <= 10; k++) {
        const bo = boden[(y + k) * B + x + 1];
        if (bo === BODEN.huegel || bo === BODEN.berg || bo === BODEN.fels) break;
        if (bo === BODEN.wasser) kueste = true;
      }
      if (!kueste) continue;
      // Die Stadt braucht Platz nördlich davon.
      if (!istEben(x + 1, y - 10) || !istEben(x + 1, y - 18) || !istEben(x - 8, y - 10) || !istEben(x + 10, y - 10)) continue;
      const d = Math.hypot(x - s0.x, y - s0.y);
      if (d < bester) {
        bester = d;
        hx = x;
        hy = y;
      }
    }
  }
  // Den Kai bis ans Wasser vorziehen: Plateau aufschütten, bis vor dem Kontor Wasser liegt.
  const hy0 = hy;
  while (hy < hy0 + 8 && boden[(hy + 3) * B + hx + 1] !== BODEN.wasser) hy++;
  if (hy > hy0) {
    for (let y = hy0; y <= hy + 2; y++) {
      for (let x = hx - 1; x <= hx + 3; x++) boden[y * B + x] = BODEN.wiese;
    }
    for (let y = hy0; y <= hy + 3; y++) for (let x = hx - 1; x <= hx + 4; x++) hoehen[y * (B + 1) + x] = EBENE;
  }
  // Hafenbecken vor dem Kai: tief genug für Schiffe.
  for (let y = hy + 4; y <= hy + 9; y++) {
    for (let x = hx - 3; x <= hx + 6; x++) {
      const k = y * (B + 1) + x;
      const rand = Math.min(x - (hx - 3), hx + 6 - x, 3) / 3;
      hoehen[k] = Math.min(hoehen[k], -0.25 - (y - hy - 4) * 0.35 * rand - rand * 0.3);
    }
  }
  for (let y = hy + 3; y <= hy + 8; y++) for (let x = hx - 2; x <= hx + 4; x++) boden[y * B + x] = BODEN.wasser;
  const kontorY = hy;
  setze('kontor', hx, kontorY, 3, 0);
  welt.hafen = [hx + 1.5, kontorY + 3];
  const mx = hx + 1;
  const my = kontorY - 14;
  welt.stadt = [mx, my];

  // Hauptstraße nach Norden, Querstraßen alle 5 Felder.
  for (let y = kontorY - 1; y > my - 16; y--) strasseAn(mx, y);
  for (let k = 0; k < 6; k++) {
    const qy = kontorY - 3 - k * 5;
    const len = 14 - Math.abs(k - 2) * 2;
    for (let x = mx - len; x <= mx + len; x++) strasseAn(x, qy, k % 2 ? STRASSE.feldweg : STRASSE.pflaster);
  }
  // Uferweg am Kontor.
  for (let x = hx - 8; x <= hx + 10; x++) strasseAn(x, kontorY - 1);

  setze('marktplatz', mx + 1, my - 1, 3, 0);
  setze('kapelle', mx - 3, my - 5, 2, 0);
  setze('wirtshaus', mx + 1, my + 3, 2, 0);
  setze('lagerhaus', mx - 3, kontorY - 2 - 2, 2, 0);
  setze('badehaus', mx + 2, my - 6, 2, 1);

  // Wohnhäuser entlang der Querstraßen.
  const wohnen = ['huette', 'huette', 'fachwerkhaus', 'fachwerkhaus', 'buergerhaus'];
  for (let k = 0; k < 6; k++) {
    const qy = kontorY - 3 - k * 5;
    for (let x = mx - 13; x <= mx + 13; x++) {
      if (!strasse[qy * B + x]) continue;
      for (const dy of [-1, 1]) {
        if (z() < 0.25) continue;
        const art = wohnen[Math.min(wohnen.length - 1, Math.floor(z() * (k < 3 ? 5 : 3)))];
        const bau = z() < 0.07 ? 0.15 + z() * 0.7 : 1;
        setze(art, x, qy + dy, 1, dy < 0 ? 0 : 2, bau);
      }
    }
  }
  // Ein paar Stadtpaläste.
  setze('stadtpalais', mx + 3, kontorY - 8 - 2, 2, 0);
  setze('stadtpalais', mx - 6, kontorY - 8 - 2, 2, 0);

  // Betriebe am Stadtrand: Felder, Mühle, Bäckerei, Holzfäller am Wald.
  const betriebe: [string, number][] = [
    ['weizenfeld', 2],
    ['weizenfeld', 2],
    ['muehle', 2],
    ['baeckerei', 2],
    ['schaffarm', 2],
    ['weberei', 2],
    ['obstgarten', 2],
    ['mosterei', 2],
    ['holzfaeller', 2],
    ['holzfaeller', 2],
    ['saegewerk', 2],
    ['schmiede', 2],
    ['ziegelei', 2],
    ['brauerei', 2],
    ['hopfengarten', 2],
  ];
  let w = 0;
  for (let ring = 17; ring < 30 && w < betriebe.length; ring += 3) {
    for (let a = 0; a < 24 && w < betriebe.length; a++) {
      const win = (a / 24) * Math.PI * 2 + ring;
      const x = Math.round(mx + Math.cos(win) * ring);
      const y = Math.round(my + 2 + Math.sin(win) * ring * 0.8);
      const [art, n] = betriebe[w];
      if (!frei(x, y, n, 1)) continue;
      setze(art, x, y, n, Math.floor(z() * 4), z() < 0.12 ? 0.4 : 1);
      // Feldweg zur nächsten Straße (gerade Linie in x, dann y).
      let px = x + (n === 2 ? 1 : 0);
      let py = y + n;
      for (let i = 0; i < 40 && !strasse[py * B + px]; i++) {
        if (!strasseAn(px, py, STRASSE.feldweg)) break;
        if (Math.abs(px - mx) > 0 && (i % 2 === 0 || py === my)) px += Math.sign(mx - px);
        else py += Math.sign(my - py) || 1;
      }
      // Äcker rund um Felder und Gärten.
      if (art === 'weizenfeld' || art === 'hopfengarten' || art === 'obstgarten') {
        for (let j = y - 2; j < y + n + 2; j++) {
          for (let i = x - 2; i < x + n + 2; i++) {
            const f = j * B + i;
            if (istEben(i, j) && !belegt[f] && !strasse[f]) boden[f] = BODEN.feld;
          }
        }
      }
      w++;
    }
  }
  // Fischer und Werft an der Küste neben dem Kontor.
  setze('fischer', hx + 6, kontorY, 2, 0);
  setze('werft', hx - 6, kontorY - 1, 3, 0);
  // Fischer an die Küste schieben, falls belegt.
  setze('fischer', hx - 10, kontorY, 2, 0);

  // --- Nachbarsiedlung (Bot) auf der Insel im Nordosten ----------------------
  const s1 = INSELN[1];
  const bx = Math.round(s1.x - 8);
  const by = Math.round(s1.y + 6);
  for (let x = bx - 6; x <= bx + 8; x++) strasseAn(x, by, STRASSE.feldweg);
  for (let y = by - 6; y <= by + 6; y++) strasseAn(bx, y, STRASSE.feldweg);
  for (let i = 0; i < 14; i++) {
    const x = bx - 6 + Math.floor(z() * 15);
    const y = by + (z() < 0.5 ? -1 : 1);
    setze(z() < 0.7 ? 'huette' : 'fachwerkhaus', x, y, 1, y < by ? 0 : 2, 1, 1);
  }
  setze('kapelle', bx + 2, by - 4, 2, 0, 1, 1);
  setze('holzfaeller', bx - 5, by + 3, 2, 0, 1, 1);

  // --- Bäume ---------------------------------------------------------------
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < B; x++) {
      const f = y * B + x;
      const bo = boden[f];
      if (belegt[f] || strasse[f] || bo === BODEN.wasser || bo === BODEN.feld) continue;
      const p = INSELN[inselVon[f]];
      const dicht = fbm(x * 0.06, y * 0.06, saat + 81);
      const nahStadt = Math.hypot(x - mx, y - my) < 22;
      const schwelle = 0.62 - p.wald * 0.18 + (nahStadt ? 0.25 : 0);
      const h = (ecke(x, y) + ecke(x + 1, y + 1)) / 2;
      if (bo === BODEN.strand) {
        if (p.palmen && z() < 0.07) baum[f] = BAUM.palme;
        continue;
      }
      if (bo === BODEN.fels) {
        if (z() < 0.04) baum[f] = BAUM.nadel;
        continue;
      }
      if (dicht > schwelle && z() < 0.75) {
        baum[f] = h > 1.6 ? BAUM.nadel : z() < 0.18 ? BAUM.birke : z() < 0.3 ? BAUM.nadel : BAUM.laub;
        if (bo === BODEN.wiese || bo === BODEN.huegel) boden[f] = BODEN.waldboden;
      } else if (dicht > schwelle - 0.08 && z() < 0.18) {
        baum[f] = z() < 0.5 ? BAUM.busch : BAUM.laub;
      } else if (z() < 0.012) {
        baum[f] = BAUM.busch;
      }
    }
  }
  // Rund um Holzfäller steht Wald.
  for (const g of gebaeude) {
    if (g.art !== 'holzfaeller') continue;
    for (let j = g.y - 4; j < g.y + 6; j++) {
      for (let i = g.x - 4; i < g.x + 6; i++) {
        if (i < 0 || j < 0 || i >= B || j >= H) continue;
        const f = j * B + i;
        if (!belegt[f] && !strasse[f] && boden[f] !== BODEN.wasser && boden[f] !== BODEN.strand && z() < 0.55) {
          baum[f] = z() < 0.3 ? BAUM.birke : BAUM.laub;
          boden[f] = BODEN.waldboden;
        }
      }
    }
  }

  // Baustellen bekommen Erde.
  for (const g of gebaeude) {
    if (g.bau >= 1) continue;
    for (let j = g.y - 1; j <= g.y + g.groesse; j++) {
      for (let i = g.x - 1; i <= g.x + g.groesse; i++) {
        const f = j * B + i;
        if (!strasse[f] && boden[f] !== BODEN.wasser) boden[f] = BODEN.erde;
      }
    }
  }

  welt.gebaeude = gebaeude;
  // Die Bauplateaus sind schon eben (EBENE); ebneFlaeche ist für den Adapter da.
  void ebneFlaeche;

  // --- Schiffe auf Schleifen zwischen den Inseln ------------------------------
  // Schleifen rund um Inseln, immer im tiefen Wasser: je Winkel vom Inselrand nach außen,
  // bis das Wasser tief genug ist, dann noch ein Stück weiter.
  const tief = (x: number, y: number) => {
    const ix = Math.max(0, Math.min(B, Math.round(x)));
    const iy = Math.max(0, Math.min(H, Math.round(y)));
    return hoehen[iy * (B + 1) + ix];
  };
  const umrunde = (p: Inselplan, abstand: number): [number, number][] => {
    const punkte: [number, number][] = [];
    for (let i = 0; i < 28; i++) {
      const w = (i / 28) * Math.PI * 2;
      let r = p.r * 0.5;
      while (r < p.r * 2.2 && tief(p.x + Math.cos(w) * r, p.y + Math.sin(w) * r) > -1.6) r += 1;
      r += abstand;
      punkte.push([Math.max(6, Math.min(B - 6, p.x + Math.cos(w) * r)), Math.max(6, Math.min(H - 6, p.y + Math.sin(w) * r))]);
    }
    return punkte;
  };
  const routen: [number, number][][] = [umrunde(INSELN[0], 4), umrunde(INSELN[1], 3), umrunde(INSELN[2], 3), umrunde(INSELN[3], 3)];
  welt.routen = routen;
  const arten = ['handelsschiff', 'handelsschiff', 'haendlerschiff', 'kriegsschiff', 'handelsschiff', 'piratenschiff'];
  const schiffe: BuehnenSchiff[] = arten.map((art, i) => ({ id: i + 1, art, x: 0, y: 0, kurs: 0, tempo: 1.6, besitzer: art === 'piratenschiff' ? -1 : 0 }));
  welt.schiffe = schiffe;
  bewegeSchiffe(welt, 0);
  schiffe.push({ id: 99, art: 'handelsschiff', x: welt.hafen[0] + 2.2, y: welt.hafen[1] + 3.4, kurs: 0, tempo: 0, besitzer: 0 });
  return welt;
}

/** Lässt die Schiffe der Testwelt ihre Schleifen fahren (Vorführung). */
export function bewegeSchiffe(welt: Testwelt, zeit: number): void {
  welt.schiffe.forEach((s, i) => {
    // Ab Id 99 liegen Schiffe fest (am Kai).
    if (s.id >= 99) return;
    const r = welt.routen[i % welt.routen.length];
    const laengen: number[] = [];
    let gesamt = 0;
    for (let k = 0; k < r.length; k++) {
      const a = r[k];
      const b = r[(k + 1) % r.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      laengen.push(l);
      gesamt += l;
    }
    const tempo = 1.6 + (i % 3) * 0.4;
    const versatz = (i * 0.37 + Math.floor(i / welt.routen.length) * 0.5) * gesamt;
    let d = (zeit * tempo + versatz) % gesamt;
    for (let k = 0; k < r.length; k++) {
      if (d <= laengen[k]) {
        const a = r[k];
        const b = r[(k + 1) % r.length];
        const t = d / laengen[k];
        // Weiche Ecken: Richtung zum nächsten Stück anteilig einblenden.
        s.x = a[0] + (b[0] - a[0]) * t;
        s.y = a[1] + (b[1] - a[1]) * t;
        s.kurs = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
        s.tempo = tempo;
        break;
      }
      d -= laengen[k];
    }
  });
}

/**
 * Die Insel der Brosiedler-Probe — ohne DOM, ohne three.js.
 *
 * Ein Quadratraster (docs/BROSIEDLER-PLAN.md, Abschnitt 1 und 4) mit
 * Höhenstufen, erzeugt aus einer Saat. Hier stehen nur die Dinge, die der
 * spätere Regelkern auch braucht und die sich ohne Grafik prüfen lassen:
 * wo Land ist, wo gebaut werden darf und wie eine Straße dem Finger folgt.
 * Die Probe hat absichtlich noch keine Wirtschaft — die rechnet die
 * Wirtschafts-Probe für sich.
 */

export const BREITE = 48;
export const HOEHE = 48;

/** Was auf einem Feld liegt, von unten nach oben. */
export type Boden = 'wasser' | 'strand' | 'wiese' | 'huegel' | 'berg';

export type GebaeudeArt = 'huette' | 'buergerhaus' | 'holzfaeller' | 'fischer' | 'kontor' | 'muehle';

export interface GebaeudeInfo {
  readonly name: string;
  /** Kantenlänge der quadratischen Grundfläche in Feldern. */
  readonly groesse: number;
  /** Fischer müssen ans Wasser — die einzige Lageregel der Probe. */
  readonly ansUfer?: boolean;
}

export const GEBAEUDE: Record<GebaeudeArt, GebaeudeInfo> = {
  huette: { name: 'Hütte', groesse: 1 },
  buergerhaus: { name: 'Fachwerkhaus', groesse: 1 },
  holzfaeller: { name: 'Holzfäller', groesse: 2 },
  fischer: { name: 'Fischer', groesse: 2, ansUfer: true },
  muehle: { name: 'Mühle', groesse: 2 },
  kontor: { name: 'Kontor', groesse: 3 },
};

export interface Gebaeude {
  readonly id: number;
  readonly art: GebaeudeArt;
  /** Linke obere Ecke der Grundfläche. */
  readonly x: number;
  readonly y: number;
  /** Vierteldrehungen, 0–3. Die Grundfläche ist quadratisch, also ändert sie sich nicht. */
  readonly drehung: number;
}

export interface Karte {
  readonly boden: Boden[];
  /** Zusätzliche Höhenstufen der Berge, 0–4 — Berge als Terrassen statt als flache Platten. */
  readonly stufe: number[];
  /** Bäume stehen auf Wiese und Hügel; Bauen räumt sie. */
  readonly baum: boolean[];
  readonly strasse: boolean[];
  /** Id des Gebäudes auf dem Feld, sonst 0. */
  readonly belegt: number[];
  readonly gebaeude: Gebaeude[];
  naechsteId: number;
}

export function index(x: number, y: number): number {
  return y * BREITE + x;
}

export function imFeld(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < BREITE && y < HOEHE;
}

// ---------------------------------------------------------------------------
// Erzeugen
// ---------------------------------------------------------------------------

/** Ein kleiner Zufall aus der Saat — `Math.random` hätte jede Probe anders gemacht. */
export function zufall(saat: number): () => number {
  let s = saat >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function wertRauschen(saat: number, zelle: number): (x: number, y: number) => number {
  const z = zufall(saat);
  const n = Math.ceil(BREITE / zelle) + 2;
  const gitter = Array.from({ length: n * n }, () => z());
  const glatt = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const gx = x / zelle;
    const gy = y / zelle;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const tx = glatt(gx - x0);
    const ty = glatt(gy - y0);
    const w = (a: number, b: number) => gitter[(b % n) * n + (a % n)];
    const oben = w(x0, y0) * (1 - tx) + w(x0 + 1, y0) * tx;
    const unten = w(x0, y0 + 1) * (1 - tx) + w(x0 + 1, y0 + 1) * tx;
    return oben * (1 - ty) + unten * ty;
  };
}

export function erzeugeInsel(saat = 7): Karte {
  const grob = wertRauschen(saat, 9);
  const fein = wertRauschen(saat + 1, 4);
  const wald = wertRauschen(saat + 2, 6);
  const z = zufall(saat + 3);
  const boden: Boden[] = [];
  const stufe: number[] = [];
  const baum: boolean[] = [];
  const mx = (BREITE - 1) / 2;
  const my = (HOEHE - 1) / 2;
  for (let y = 0; y < HOEHE; y++) {
    for (let x = 0; x < BREITE; x++) {
      // Abfall zum Rand, damit immer eine Insel entsteht und nie ein Kontinent.
      const d = Math.hypot((x - mx) / mx, (y - my) / my);
      const h = grob(x, y) * 0.65 + fein(x, y) * 0.35 - d * d * 0.95 + 0.18;
      const b: Boden = h < 0.12 ? 'wasser' : h < 0.19 ? 'strand' : h < 0.5 ? 'wiese' : h < 0.6 ? 'huegel' : 'berg';
      boden.push(b);
      stufe.push(b === 'berg' ? Math.min(4, Math.floor((h - 0.6) * 22)) : 0);
      baum.push((b === 'wiese' || b === 'huegel') && wald(x, y) > 0.58 && z() < 0.75);
    }
  }
  // Die Mitte frei halten: Dort beginnt man, und ein Startplatz im Wald
  // zwänge den ersten Griff zum Abriss statt zum Bauen.
  for (let y = Math.floor(my) - 5; y <= Math.ceil(my) + 5; y++) {
    for (let x = Math.floor(mx) - 5; x <= Math.ceil(mx) + 5; x++) {
      const i = index(x, y);
      if (boden[i] === 'huegel' || boden[i] === 'berg') boden[i] = 'wiese';
      stufe[i] = 0;
      baum[i] = false;
    }
  }
  return {
    boden,
    stufe,
    baum,
    strasse: boden.map(() => false),
    belegt: boden.map(() => 0),
    gebaeude: [],
    naechsteId: 1,
  };
}

// ---------------------------------------------------------------------------
// Bauen
// ---------------------------------------------------------------------------

export function baubar(b: Boden): boolean {
  return b === 'wiese' || b === 'strand';
}

/** Darf `art` mit linker oberer Ecke (x, y) stehen? */
export function darfBauen(k: Karte, art: GebaeudeArt, x: number, y: number): boolean {
  const { groesse, ansUfer } = GEBAEUDE[art];
  let ufer = false;
  for (let dy = 0; dy < groesse; dy++) {
    for (let dx = 0; dx < groesse; dx++) {
      if (!imFeld(x + dx, y + dy)) return false;
      const i = index(x + dx, y + dy);
      if (!baubar(k.boden[i]) || k.belegt[i] !== 0 || k.strasse[i]) return false;
    }
  }
  if (!ansUfer) return true;
  for (let dy = -1; dy <= groesse; dy++) {
    for (let dx = -1; dx <= groesse; dx++) {
      if (imFeld(x + dx, y + dy) && k.boden[index(x + dx, y + dy)] === 'wasser') ufer = true;
    }
  }
  return ufer;
}

/** Setzt das Gebäude, wenn es darf, und räumt die Bäume darunter. */
export function baue(k: Karte, art: GebaeudeArt, x: number, y: number, drehung = 0): Gebaeude | null {
  if (!darfBauen(k, art, x, y)) return null;
  const g: Gebaeude = { id: k.naechsteId++, art, x, y, drehung: ((drehung % 4) + 4) % 4 };
  const n = GEBAEUDE[art].groesse;
  for (let dy = 0; dy < n; dy++) {
    for (let dx = 0; dx < n; dx++) {
      const i = index(x + dx, y + dy);
      k.belegt[i] = g.id;
      k.baum[i] = false;
    }
  }
  k.gebaeude.push(g);
  return g;
}

/** Reißt ab, was auf dem Feld steht: erst ein Gebäude, sonst die Straße. */
export function reisseAb(k: Karte, x: number, y: number): boolean {
  if (!imFeld(x, y)) return false;
  const i = index(x, y);
  const id = k.belegt[i];
  if (id !== 0) {
    const g = k.gebaeude.find((e) => e.id === id);
    if (!g) return false;
    const n = GEBAEUDE[g.art].groesse;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) k.belegt[index(g.x + dx, g.y + dy)] = 0;
    k.gebaeude.splice(k.gebaeude.indexOf(g), 1);
    return true;
  }
  if (k.strasse[i]) {
    k.strasse[i] = false;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Straßen
// ---------------------------------------------------------------------------

/**
 * Die Felder von `von` nach `nach`, wie eine Straße dem Finger folgt: erst
 * entlang der längeren Achse, dann um die Ecke. Ohne Diagonalen, weil das
 * Raster keine kennt — und ein Finger, der schneller zieht, als ein Bild
 * dauert, sonst Lücken in die Straße riss.
 */
export function strassenweg(von: readonly [number, number], nach: readonly [number, number]): [number, number][] {
  const [x0, y0] = von;
  const [x1, y1] = nach;
  const weg: [number, number][] = [];
  const sx = Math.sign(x1 - x0);
  const sy = Math.sign(y1 - y0);
  let x = x0;
  let y = y0;
  weg.push([x, y]);
  if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) {
    while (x !== x1) weg.push([(x += sx), y]);
    while (y !== y1) weg.push([x, (y += sy)]);
  } else {
    while (y !== y1) weg.push([x, (y += sy)]);
    while (x !== x1) weg.push([(x += sx), y]);
  }
  return weg;
}

export function darfStrasse(k: Karte, x: number, y: number): boolean {
  if (!imFeld(x, y)) return false;
  const i = index(x, y);
  return baubar(k.boden[i]) && k.belegt[i] === 0;
}

/** Legt Straße auf jedes erlaubte Feld des Weges; gibt die Zahl neuer Felder zurück. */
export function legeStrasse(k: Karte, weg: readonly (readonly [number, number])[]): number {
  let neu = 0;
  for (const [x, y] of weg) {
    if (!darfStrasse(k, x, y)) continue;
    const i = index(x, y);
    if (!k.strasse[i]) neu++;
    k.strasse[i] = true;
    k.baum[i] = false;
  }
  return neu;
}

/** Wege durchs Straßennetz für die Leute — Breitensuche, das Netz ist klein. */
export function wegDurchNetz(k: Karte, von: number, nach: number): number[] | null {
  if (!k.strasse[von] || !k.strasse[nach]) return null;
  const vorher = new Map<number, number>([[von, -1]]);
  const schlange = [von];
  while (schlange.length) {
    const i = schlange.shift()!;
    if (i === nach) break;
    const x = i % BREITE;
    const y = Math.floor(i / BREITE);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ]) {
      if (!imFeld(nx, ny)) continue;
      const j = index(nx, ny);
      if (!k.strasse[j] || vorher.has(j)) continue;
      vorher.set(j, i);
      schlange.push(j);
    }
  }
  if (!vorher.has(nach)) return null;
  const weg: number[] = [];
  for (let i = nach; i !== -1; i = vorher.get(i)!) weg.push(i);
  return weg.reverse();
}

/** Ein kleines Startdorf, damit die Probe nicht leer beginnt. */
export function startdorf(k: Karte): void {
  const mx = Math.floor(BREITE / 2);
  const my = Math.floor(HOEHE / 2);
  legeStrasse(k, strassenweg([mx - 6, my], [mx + 6, my]));
  legeStrasse(k, strassenweg([mx, my - 5], [mx, my + 5]));
  baue(k, 'kontor', mx - 4, my + 1);
  for (const [dx, dy] of [
    [-3, -2],
    [-2, -2],
    [1, -2],
    [2, -2],
    [3, -2],
    [1, 1],
    [2, 1],
    [1, -4],
    [-1, -4],
  ]) {
    baue(k, 'huette', mx + dx, my + dy);
  }
  baue(k, 'buergerhaus', mx - 1, my + 2);
  baue(k, 'holzfaeller', mx + 3, my + 1);
  baue(k, 'muehle', mx - 3, my - 4);
}

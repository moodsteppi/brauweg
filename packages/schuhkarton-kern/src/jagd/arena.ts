/**
 * Das Haus: alle Maße und die reine Geometrie darüber. Server, Vorhersage, Szene und Bots lesen dieselben Listen, damit
 * niemand gegen etwas läuft, das er nicht sieht.
 *
 *                    Klappe
 *   x 0            12   ^  17              30
 * z 0  +--------------+------+---------------+
 *      | Kinderzimmer    Flur    Küche  Luke | >
 *      |              |      |               |
 * z 9  +--------Loch--+      +-------offen---+
 *      | Startraum    |          Wohnzimmer  | > Fenster (über die Kommode)
 *      | (Gläser)   Spalt    |               |
 * z 18 +--------------+------+---------------+
 *              Brett ~~~~~~~~~> (Kriechgang unter dem Boden)
 *
 * Alles liegt auf einem Boden der Höhe 0. Die Innenwände sind Körper wie die Möbel, die Außenwände sind der Rand von INNEN.
 * Offene Türen sind Lücken in der Wand; alles Engere ist ein Durchgang, den bewegung.ts führt.
 */
import type { Durchgang, DurchgangArt, Flaeche, Gang, GlasNr, Punkt, Punkt3, Raum, Rechteck } from './typen.js';
import { KANTE, MENSCH } from './werte.js';

export const INNEN = { x0: 0, x1: 30, z0: 0, z1: 18 } as const;
/** Schreibtischfläche rundum; bis hierher reicht die Hand. */
export const TISCH = { x0: -12, x1: 42, z0: -9, z1: 30 } as const;
/** Höher, als sich jemand vom höchsten Möbel aus hinaufziehen kann. */
export const WAND = { dicke: 0.4, hoehe: 3.2 } as const;
/** Die beiden Wandlinien längs und die eine quer. */
export const LINIE = { x1: 12, x2: 17, z: 9 } as const;
/** So tief unter dem Boden liegen Kriechgang und Kellerluke; der Kopf bleibt darunter. */
export const TIEFE = 1.3;

/** So viel Spiel hat jeder Höhenvergleich, sonst entscheidet die Rundung. */
const EPS = 1e-6;

export const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- Räume

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
/** Bis zur Mitte der Wände, damit jede Stelle im Haus zu genau einem Raum gehört. */
export const RAEUME: Record<Raum, Rechteck> = {
  start: von(INNEN.x0, LINIE.x1, LINIE.z, INNEN.z1),
  kinder: von(INNEN.x0, LINIE.x1, INNEN.z0, LINIE.z),
  flur: von(LINIE.x1, LINIE.x2, INNEN.z0, INNEN.z1),
  kueche: von(LINIE.x2, INNEN.x1, INNEN.z0, LINIE.z),
  wohn: von(LINIE.x2, INNEN.x1, LINIE.z, INNEN.z1),
};
export const RAUMNAMEN = Object.keys(RAEUME) as readonly Raum[];

/** null außerhalb des Hauses. */
export function raumBei(x: number, z: number): Raum | null {
  if (x < INNEN.x0 || x > INNEN.x1 || z < INNEN.z0 || z > INNEN.z1) return null;
  if (x >= LINIE.x1 && x < LINIE.x2) return 'flur';
  return x < LINIE.x1 ? (z < LINIE.z ? 'kinder' : 'start') : z < LINIE.z ? 'kueche' : 'wohn';
}

// ---------------------------------------------------------------- Was fest steht

export const unterkante = (f: Flaeche): number => f.y - f.dicke;

/** Er deckt, wer unter ihm kriecht. */
export const BODEN: Flaeche = { id: 'boden', y: 0, dicke: 0.1, deckt: true, ...von(INNEN.x0, INNEN.x1, INNEN.z0, INNEN.z1) };

/** Offene Türen: Lücken in einer Wandlinie, von `von` bis `bis`. */
export const TUEREN: readonly { an: 'x1' | 'x2' | 'z'; von: number; bis: number }[] = [
  { an: 'x1', von: 3.2, bis: 5.2 },
  { an: 'x2', von: 5.6, bis: 7.6 },
  { an: 'x2', von: 11.2, bis: 13.2 },
  { an: 'z', von: 25.4, bis: 27.6 },
];
function wandstuecke(): Flaeche[] {
  const halb = WAND.dicke / 2, aus: Flaeche[] = [];
  const reihe = (an: 'x1' | 'x2' | 'z', a: number, b: number): void => {
    const luecken = TUEREN.filter((t) => t.an === an).sort((s, t) => s.von - t.von);
    let ab = a;
    for (const { von: v, bis } of [...luecken, { von: b, bis: b }]) {
      const r = an === 'z' ? von(ab, v, LINIE.z - halb, LINIE.z + halb) : von(LINIE[an] - halb, LINIE[an] + halb, ab, v);
      aus.push({ id: `wand-${aus.length}`, y: WAND.hoehe, dicke: WAND.hoehe, deckt: false, ...r });
      ab = bis;
    }
  };
  reihe('x1', INNEN.z0, INNEN.z1);
  reihe('x2', INNEN.z0, INNEN.z1);
  // Der Flur ist durchgehend; die Querwand hat deshalb zwei Teile.
  aus.push({ id: `wand-${aus.length}`, y: WAND.hoehe, dicke: WAND.hoehe, deckt: false, ...von(INNEN.x0, LINIE.x1 - halb, LINIE.z - halb, LINIE.z + halb) });
  reihe('z', LINIE.x2 + halb, INNEN.x1);
  return aus;
}
export const WAENDE: readonly Flaeche[] = wandstuecke();

/** `tisch`, `bett` und `bank` stehen auf Beinen: Darunter versteckt man sich. Alles andere ist massiv. */
export type MoebelArt = 'tisch' | 'bett' | 'bank' | 'zeile' | 'sofa' | 'lehne' | 'kommode' | 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel';
export interface Moebel extends Flaeche { art: MoebelArt }
const AUF_BEINEN: ReadonlySet<MoebelArt> = new Set<MoebelArt>(['tisch', 'bett', 'bank']);
/** So dick ist eine Platte auf Beinen. Darunter bleibt Platz für eine stehende Figur. */
export const PLATTE = 0.2;
/**
 * Zwei Regeln für jedes neue Möbel: höchstens WAND.hoehe - KANTE.hoehe hoch, sonst zieht sich jemand auf eine Wand; und entweder dicht
 * an der Wand oder so weit davon weg, dass eine Figur dazwischenpasst, sonst fällt jemand in den Spalt.
 */
const moebel = (art: MoebelArt, x: number, z: number, b: number, t: number, h: number, rund = false): Moebel =>
  ({ id: '', art, x, z, b, t, y: h, dicke: AUF_BEINEN.has(art) ? PLATTE : h, deckt: AUF_BEINEN.has(art), ...(rund ? { rund } : {}) });
export const MOEBEL: readonly Moebel[] = [
  // Startraum. Unter dem Tisch beginnen alle.
  moebel('tisch', 6.6, 13.2, 3.6, 2.4, 1.5),
  moebel('buecher', 10.9, 10.7, 1.8, 1.3, 1.0),
  moebel('streichholz', 5.4, 17.55, 1.6, 0.9, 0.8),
  // Kinderzimmer
  moebel('bett', 2.1, 6.7, 4.2, 2.4, 1.5),
  moebel('tisch', 8.2, 5.0, 2.4, 1.8, 1.4),
  moebel('wuerfel', 9.2, 1.4, 1, 1, 1.4),
  moebel('radiergummi', 6.0, 1.0, 1.5, 0.7, 0.6),
  moebel('garnrolle', 11.35, 8.35, 0.9, 0.9, 1.2, true),
  // Flur
  moebel('bank', 16.25, 1.9, 1.1, 2.6, 1.4),
  moebel('tisch', 13.1, 17.1, 1.8, 1.8, 1.4),
  moebel('wuerfel', 16.3, 9.4, 1, 1, 1.4),
  // Küche
  moebel('zeile', 23.4, 0.7, 8.0, 1.4, 1.4),
  moebel('tisch', 22.6, 5.2, 3.8, 2.2, 1.5),
  moebel('radiergummi', 29.25, 7.9, 1.5, 0.7, 0.6),
  moebel('garnrolle', 17.65, 0.45, 0.9, 0.9, 1.2, true),
  // Wohnzimmer
  moebel('sofa', 23.4, 16.8, 4.2, 1.2, 0.8),
  moebel('lehne', 23.4, 17.7, 4.2, 0.6, 1.4),
  moebel('tisch', 23.4, 13.4, 3.0, 1.8, 1.4),
  moebel('kommode', 29.2, 13.8, 1.6, 2.8, 1.2),
  moebel('tisch', 21.0, 10.0, 2.4, 1.6, 1.4),
  moebel('buecher', 29.1, 17.35, 1.8, 1.3, 1.0),
].map((m, i) => ({ ...m, id: `moebel-${i}` }));

/** Die Beine. Das Modell im Client zeichnet sie aus dieser Liste: Woran man sichtbar stößt, daran stößt man auch. */
export const BEIN = { radius: 0.12, einzug: 0.26 } as const;
export const BEINE: readonly Flaeche[] = MOEBEL.filter((m) => m.deckt).flatMap((m) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j], nr): Flaeche => ({
  id: `bein-${m.id}-${nr}`, x: m.x + i! * (m.b / 2 - BEIN.einzug), z: m.z + j! * (m.t / 2 - BEIN.einzug), b: 2 * BEIN.radius, t: 2 * BEIN.radius,
  y: unterkante(m), dicke: unterkante(m), rund: true, deckt: false,
})));

export const GLASMASS = { radius: 0.9, hoehe: 1.8 } as const;
export const GLAESER: readonly (Punkt & { nr: GlasNr })[] = [{ nr: 0, x: 2.2, z: 11.6 }, { nr: 1, x: 2.2, z: 15.8 }];

/** Unter dem Tisch im Startraum, also verdeckt: Niemand wird im ersten Takt gegriffen. */
export const STARTPLAETZE: readonly Punkt3[] = [{ x: 6.6, y: 0, z: 13.4 }, { x: 5.7, y: 0, z: 13 }, { x: 7.5, y: 0, z: 13 }];
/** Über dem Startraum: Hier beginnt das Alien, auch nach jeder Aufgabe. */
export const HANDSTART: Punkt3 = { x: 6, y: 4.5, z: 15.6 };

/** Alles Feste, woran man stößt und worauf man steht. */
export const FEST: readonly Flaeche[] = [
  BODEN, ...WAENDE, ...MOEBEL, ...BEINE,
  ...GLAESER.map((g): Flaeche => ({ id: `glas-${g.nr}`, x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius, y: GLASMASS.hoehe, dicke: GLASMASS.hoehe, rund: true, deckt: false })),
];

// ---------------------------------------------------------------- Durchgänge

/** So weit vor der Wand liegt ein Ende. */
const VOR = WAND.dicke / 2 + 0.35;
const durchgang = (art: DurchgangArt, a: Punkt3, b: Punkt3): Omit<Durchgang, 'nr'> => ({
  art, a, b, hinaus: art === 'klappe' || art === 'fenster' || art === 'luke', unten: art === 'brett' || art === 'luke',
});
export const DURCHGAENGE: readonly Durchgang[] = [
  durchgang('spalt', { x: LINIE.x1 - VOR, y: 0, z: 14.6 }, { x: LINIE.x1 + VOR, y: 0, z: 14.6 }),
  durchgang('loch', { x: 7.4, y: 0, z: LINIE.z + VOR }, { x: 7.4, y: 0, z: LINIE.z - VOR }),
  durchgang('brett', { x: 9.4, y: 0, z: 16.8 }, { x: 19.2, y: 0, z: 16.2 }),
  // Aus dem Haus: jeder in einem anderen Raum, keiner neben dem Startraum. In der Haustür am Ende des Flurs ist eine Katzenklappe.
  durchgang('klappe', { x: 14.2, y: 0, z: INNEN.z0 + 0.4 }, { x: 14.2, y: 0, z: INNEN.z0 - 2 }),
  // Von der Kommode aus: Dafür ist der Sprung da.
  durchgang('fenster', { x: INNEN.x1 - 0.5, y: 1.2, z: 13.8 }, { x: INNEN.x1 + 2.2, y: 0, z: 13.8 }),
  durchgang('luke', { x: 28.6, y: 0, z: 2.4 }, { x: INNEN.x1 + 2.6, y: 0, z: 2.4 }),
].map((d, nr) => ({ ...d, nr }));

/**
 * Wo jemand ist, der sich seit `gang.dauer - gang.rest` Sekunden durch diesen Durchgang bewegt. Zuerst an das Ende heran, an dem
 * er losging, dann hindurch: unter dem Boden oder, am Fenster, über das Fensterbrett.
 */
export function gangOrt(gang: Gang): Punkt3 & { winkel: number } {
  const d = DURCHGAENGE[gang.nr]!, [ein, aus] = gang.rueck ? [d.b, d.a] : [d.a, d.b], anteil = 1 - gang.rest / gang.dauer;
  const wand = d.art === 'fenster' ? 1.45 : null;
  const wege: (Punkt3 & { bei: number })[] = [
    { ...gang.von, bei: 0 }, { ...ein, bei: 0.12 },
    ...(d.unten ? [{ ...ein, y: -TIEFE, bei: 0.24 }, { ...aus, y: -TIEFE, bei: 0.86 }] : []),
    ...(wand !== null ? [{ x: INNEN.x1 - 0.1, y: wand, z: ein.z, bei: 0.4 }, { x: INNEN.x1 + 0.6, y: wand, z: ein.z, bei: 0.62 }] : []),
    { ...aus, bei: 1 },
  ];
  const i = Math.max(1, wege.findIndex((w) => w.bei >= anteil)), a = wege[i - 1]!, b = wege[i]!, t = klemme((anteil - a.bei) / (b.bei - a.bei), 0, 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, winkel: Math.atan2(aus.x - ein.x, aus.z - ein.z) };
}

// ---------------------------------------------------------------- Höhen

/** Liegt die Stelle im Grundriss? */
export const liegtUeber = (f: Flaeche, x: number, z: number): boolean => (f.rund
  ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 + EPS
  : Math.abs(x - f.x) <= f.b / 2 + EPS && Math.abs(z - f.z) <= f.t / 2 + EPS);

/** Die höchste Fläche an dieser Stelle, die nicht über y liegt. null nur außerhalb des Hauses oder unter dem Boden. */
export function flaecheUnter(x: number, z: number, y: number, fest: readonly Flaeche[] = FEST): Flaeche | null {
  let beste: Flaeche | null = null;
  for (const f of fest) if (f.y <= y + EPS && (!beste || f.y > beste.y) && liegtUeber(f, x, z)) beste = f;
  return beste;
}
/** Worüber die Hand schwebt. null über dem Schreibtisch, dort gilt Höhe 0. */
export const obersteFlaeche = (x: number, z: number): Flaeche | null => flaecheUnter(x, z, Infinity);

/** Liegt der Punkt (Füße einer Figur) unter etwas Deckendem, einem Tisch oder dem Boden? Dann greift die Hand dort nicht und das Alien sieht ihn nicht. */
export const istVerdeckt = (x: number, y: number, z: number): boolean => FEST.some((f) => f.deckt && f.y > y + 0.5 && liegtUeber(f, x, z));

/** In diesen Höhen kann die Hand hier zupacken, von oben nach unten: alles bis einschließlich der ersten deckenden Fläche. */
export function griffHoehen(x: number, z: number): number[] {
  const hoehen: number[] = [];
  for (let f = obersteFlaeche(x, z); f; f = flaecheUnter(x, z, f.y - 0.01)) {
    hoehen.push(f.y);
    if (f.deckt) break;
  }
  return hoehen.length ? hoehen : [0];
}

// ---------------------------------------------------------------- Kreis gegen Körper

/** Schiebt einen Kreis seitlich aus einem Körper heraus; null = berührt ihn nicht. */
export function kreisGegen(x: number, z: number, r: number, f: Flaeche): Punkt | null {
  if (f.rund) {
    const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz), weit = f.b / 2 + r;
    if (d >= weit) return null;
    return d < EPS ? { x: f.x, z: f.z + weit } : { x: f.x + (dx / d) * weit, z: f.z + (dz / d) * weit };
  }
  const x0 = f.x - f.b / 2, x1 = f.x + f.b / 2, z0 = f.z - f.t / 2, z1 = f.z + f.t / 2;
  if (x >= x0 && x <= x1 && z >= z0 && z <= z1) {
    // Die Kante gehört zum Innen: Von dort hat der Weg hinaus keine Länge, und durch null geteilt käme NaN heraus.
    const wege = [x - x0, x1 - x, z - z0, z1 - z], i = wege.indexOf(Math.min(...wege));
    return i === 0 ? { x: x0 - r, z } : i === 1 ? { x: x1 + r, z } : i === 2 ? { x, z: z0 - r } : { x, z: z1 + r };
  }
  const nx = klemme(x, x0, x1), nz = klemme(z, z0, z1), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
  return d >= r ? null : { x: nx + (dx / d) * r, z: nz + (dz / d) * r };
}

/** Steht dieser Körper einer Figur mit den Füßen auf y im Weg? Was höchstens `stufe` höher ist, tritt sie hinauf. */
export const stehtImWeg = (f: Flaeche, y: number, stufe: number): boolean => f.y > y + stufe + EPS && unterkante(f) < y + MENSCH.hoehe - EPS;

const imHaus = (x: number, z: number, r: number): boolean => x >= INNEN.x0 + r - EPS && x <= INNEN.x1 - r + EPS && z >= INNEN.z0 + r - EPS && z <= INNEN.z1 - r + EPS;

/** Passt eine Figur mit den Füßen auf y hierher, ohne in etwas zu stecken? */
export const istFrei = (x: number, y: number, z: number, fest: readonly Flaeche[] = FEST): boolean =>
  imHaus(x, z, MENSCH.radius)
  // Ein Tausendstel kleiner, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  && !fest.some((f) => stehtImWeg(f, y, 0) && kreisGegen(x, z, MENSCH.radius - 1e-3, f) !== null);

// ---------------------------------------------------------------- Kanten

export interface Kante { y: number; /** Hier steht, wer sich hochgezogen hat. */ nach: Punkt3 }

/**
 * Die höchste Kante in Reichweite, die zwischen den Höhen `ab` (ausschließlich) und `bis` liegt und in Richtung `richtung`
 * (Länge 1) vor der Figur, und auf der auch Platz für sie ist.
 */
export function kanteBei(ort: Punkt, richtung: Punkt, ab: number, bis: number, fest: readonly Flaeche[] = FEST): Kante | null {
  let beste: Kante | null = null;
  const r = MENSCH.radius + KANTE.naehe;
  for (const f of fest) {
    if (f.y <= ab + EPS || f.y > bis + EPS || (beste && f.y <= beste.y)) continue;
    // Nächster Punkt am Grundriss und die Richtung dorthin.
    let nx: number, nz: number;
    if (f.rund) {
      const d = Math.hypot(ort.x - f.x, ort.z - f.z) || 1;
      nx = f.x + ((ort.x - f.x) / d) * (f.b / 2);
      nz = f.z + ((ort.z - f.z) / d) * (f.b / 2);
    } else {
      nx = klemme(ort.x, f.x - f.b / 2, f.x + f.b / 2);
      nz = klemme(ort.z, f.z - f.t / 2, f.z + f.t / 2);
    }
    const dx = nx - ort.x, dz = nz - ort.z, d = Math.hypot(dx, dz);
    if (d > r || d < EPS || liegtUeber(f, ort.x, ort.z)) continue;
    if ((dx * richtung.x + dz * richtung.z) / d < 0.3) continue;
    const nach = { x: nx + (dx / d) * KANTE.dahinter, y: f.y, z: nz + (dz / d) * KANTE.dahinter };
    if (flaecheUnter(nach.x, nach.z, f.y, fest)?.y !== f.y || !istFrei(nach.x, nach.y, nach.z, fest)) continue;
    beste = { y: f.y, nach };
  }
  return beste;
}

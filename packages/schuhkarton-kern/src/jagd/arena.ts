/**
 * Die Arena: alle Maße und die reine Geometrie darüber. Server, Vorhersage, Szene und Bots lesen dieselben Listen, damit
 * niemand gegen etwas läuft, das er nicht sieht.
 *
 * Innenboden x 0 bis 24, z 0 bis 12. Die Ebenen sind feste Plattformen, keine Vollböden. Was Bauwerke und der Zug dazu
 * beisteuern, steht nicht hier: Jede Hilfe nimmt es als Liste `zusatz` entgegen (umfeldFuer() in bewegung.ts sammelt es ein).
 *
 * Der Sims am Rand deckt NICHT, obwohl er über einem hängt: Sonst wäre jeder sicher, der sich an eine Wand drückt, auch auf
 * dem letzten Stück nach oben. Die Hand reicht dort an ihm vorbei, siehe griffHoehen().
 */
import type { BauOrt, BauwerkArt, Flaeche, GlasNr, KletterArt, Kletterstelle, Punkt, Punkt3, Rechteck, Viertel, Zug } from './typen.js';
import { DT, KANTE, KLETTERN, MENSCH, ZUG } from './werte.js';

export const INNEN = { x0: 0, x1: 24, z0: 0, z1: 12 } as const;
/** Schreibtischfläche rundum; bis hierher reicht die Hand. */
export const TISCH = { x0: -11, x1: 35, z0: -8, z1: 24 } as const;
export const EBENE = { e0: 0, e1: 2.5, e2: 5, rand: 7.5 } as const;
export const RAND = { y: EBENE.rand, breite: 0.6 } as const;
/** Pappstärke von Plattformen und Sims. */
export const PAPPE = 0.15;

/** So viel Spiel hat jeder Höhenvergleich, sonst entscheidet die Rundung. */
const EPS = 1e-6;

export const klemme = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const RICHTUNGEN: readonly Punkt[] = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }];
export const richtungVon = (viertel: Viertel): Punkt => RICHTUNGEN[viertel]!;

// ---------------------------------------------------------------- Was fest steht

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
export const unterkante = (f: Flaeche): number => Math.min(f.y, f.schraege?.y1 ?? f.y) - f.dicke;
const platte = (id: string, y: number, r: Rechteck, deckt = true): Flaeche => ({ id, y, dicke: PAPPE, deckt, ...r });

export const BODEN: Flaeche = { id: 'e0', y: EBENE.e0, dicke: 1, deckt: false, ...von(INNEN.x0, INNEN.x1, INNEN.z0, INNEN.z1) };
export const PLATTFORMEN: readonly Flaeche[] = [
  platte('e1-hinten', EBENE.e1, von(0, 24, 0, 2.6)),
  platte('e1-links', EBENE.e1, von(0, 3, 2.6, 9)),
  platte('e1-rechts', EBENE.e1, von(21, 24, 2.6, 9)),
  platte('e1-insel', EBENE.e1, von(9.5, 14.5, 5, 8.5)),
  platte('e2-links', EBENE.e2, von(0, 5, 0, 3)),
  platte('e2-rechts', EBENE.e2, von(19, 24, 0, 3)),
  platte('e2-mitte', EBENE.e2, von(10, 14, 0, 2.2)),
];
export const SIMS: readonly Flaeche[] = [
  platte('rand-hinten', RAND.y, von(0, 24, 0, RAND.breite), false),
  platte('rand-vorn', RAND.y, von(0, 24, 12 - RAND.breite, 12), false),
  platte('rand-links', RAND.y, von(0, RAND.breite, RAND.breite, 12 - RAND.breite), false),
  platte('rand-rechts', RAND.y, von(24 - RAND.breite, 24, RAND.breite, 12 - RAND.breite), false),
];

/**
 * Die vier Buntstifte unter den Ecken der Insel. Das Modell (jagd/modelle/arena.ts des Clients) zeichnet sie aus dieser
 * Liste: Woran man sichtbar stößt, daran stößt man auch.
 */
export const STUETZE = { radius: 0.13, einzug: 0.3 } as const;
export const STUETZEN: readonly Flaeche[] = PLATTFORMEN.filter((p) => p.id === 'e1-insel').flatMap((p) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j], nr): Flaeche => ({
  id: `stuetze-${nr}`, x: p.x + i! * (p.b / 2 - STUETZE.einzug), z: p.z + j! * (p.t / 2 - STUETZE.einzug), b: 2 * STUETZE.radius, t: 2 * STUETZE.radius,
  y: unterkante(p), dicke: unterkante(p), rund: true, deckt: false,
})));

export type MoebelArt = 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel';
const MOEBELMASS: Record<MoebelArt, { b: number; t: number; h: number; rund?: boolean }> = {
  buecher: { b: 1.8, t: 1.3, h: 1.0 },
  streichholz: { b: 1.6, t: 0.9, h: 0.8 },
  garnrolle: { b: 0.9, t: 0.9, h: 1.2, rund: true },
  radiergummi: { b: 1.5, t: 0.7, h: 0.6 },
  wuerfel: { b: 1, t: 1, h: 1.4 },
};
const MOEBELPLAETZE: readonly [MoebelArt, number, number][] = [
  // Die Würfel stehen so, dass man von ihnen aus die Kante der seitlichen Stege greifen kann.
  // Zwischen ihnen bleibt je eine Gasse zur Insel und zum seitlichen Steg frei, breit genug für eine Rampe.
  ['wuerfel', 4.6, 4.9], ['buecher', 7.6, 5.05], ['garnrolle', 5.6, 7.65], ['radiergummi', 8, 7.75], ['streichholz', 8.6, 10.9],
  ['wuerfel', 19.4, 4.9], ['buecher', 16.4, 5.05], ['garnrolle', 18.4, 7.65], ['radiergummi', 16, 7.75], ['streichholz', 15.4, 10.9],
];
export const MOEBEL_FEST: readonly (Flaeche & { art: MoebelArt })[] = MOEBELPLAETZE.map(([art, x, z], i) => {
  const { h, ...m } = MOEBELMASS[art];
  return { id: `moebel-${i}`, art, x, z, y: h, dicke: h, deckt: false, ...m };
});

export const GLASMASS = { radius: 0.9, hoehe: 1.8 } as const;
export const GLAESER: readonly (Punkt & { nr: GlasNr })[] = [{ nr: 0, x: 4, z: 10.8 }, { nr: 1, x: 20, z: 10.8 }];

/** Zu hoch zum Greifen, sonst käme man über ihn ohne Leiter auf E2. */
export const AUTOMAT = { x: 23, y: EBENE.e1, z: 4, b: 0.9, t: 0.9, h: 1.8 } as const;

/** x, y, z: Mitte der Klappe unten an der Wand; `viertel` zeigt in den Raum. */
export const KLAPPEN: readonly (Punkt3 & { nr: number; viertel: Viertel })[] = [
  { nr: 0, x: 6, y: EBENE.e1, z: 0, viertel: 0 },
  { nr: 1, x: 18, y: EBENE.e1, z: 0, viertel: 0 },
  { nr: 2, x: 0, y: EBENE.e0, z: 6, viertel: 1 },
  { nr: 3, x: 24, y: EBENE.e0, z: 6, viertel: 3 },
];

/** Hier liegen die Knöpfe; es sind mehr Plätze als Knöpfe, damit sie nicht am selben Fleck nachwachsen. */
export const KNOPF_PLAETZE: readonly Punkt3[] = [
  { x: 1.2, y: EBENE.e0, z: 10.5 }, { x: 22.8, y: EBENE.e0, z: 10.5 }, { x: 12, y: EBENE.e0, z: 11 }, { x: 6.2, y: EBENE.e0, z: 6.6 },
  { x: 17.8, y: EBENE.e0, z: 6.6 }, { x: 12, y: EBENE.e0, z: 1.3 }, { x: 1.5, y: EBENE.e1, z: 7.5 }, { x: 22, y: EBENE.e1, z: 7.5 },
  { x: 10.2, y: EBENE.e1, z: 6 }, { x: 8, y: EBENE.e1, z: 1.4 }, { x: 16, y: EBENE.e1, z: 1.4 }, { x: 3.5, y: EBENE.e2, z: 1.8 },
];

/** Unter der Insel, also verdeckt: Niemand wird im ersten Takt gegriffen. */
export const STARTPLAETZE: readonly Punkt3[] = [{ x: 12, y: 0, z: 6.4 }, { x: 10.7, y: 0, z: 7 }, { x: 13.3, y: 0, z: 7 }];
export const HANDSTART: Punkt3 = { x: 12, y: 9, z: 14 };

/** Alles Feste, woran man stößt und worauf man steht. */
export const FEST: readonly Flaeche[] = [
  BODEN, ...PLATTFORMEN, ...SIMS, ...STUETZEN, ...MOEBEL_FEST,
  ...GLAESER.map((g): Flaeche => ({ id: `glas-${g.nr}`, x: g.x, z: g.z, b: 2 * GLASMASS.radius, t: 2 * GLASMASS.radius, y: GLASMASS.hoehe, dicke: GLASMASS.hoehe, rund: true, deckt: false })),
  { id: 'automat', x: AUTOMAT.x, z: AUTOMAT.z, b: AUTOMAT.b, t: AUTOMAT.t, y: AUTOMAT.y + AUTOMAT.h, dicke: AUTOMAT.h, deckt: false },
];

const klettern = (id: string, art: KletterArt, x: number, z: number, viertel: Viertel, breite: number, y0: number): Kletterstelle => ({ id, art, x, z, viertel, breite, y0, y1: y0 + EBENE.e1, platz: art === 'netz' ? 3 : 2 });
export const KLETTERSTELLEN: readonly Kletterstelle[] = [
  klettern('leiter-links', 'leiter', 3.2, 6, 3, 0.8, EBENE.e0),
  klettern('leiter-rechts', 'leiter', 20.8, 6, 1, 0.8, EBENE.e0),
  // Zehn Zentimeter vor der Vorderkante der Insel, sonst steckte die Figur beim Klettern in der Pappe.
  klettern('netz', 'netz', 12, 8.6, 2, 2, EBENE.e0),
  klettern('leiter-mitte', 'leiter', 12, 2.4, 2, 0.8, EBENE.e1),
];

// ---------------------------------------------------------------- Gleis

export const GLEIS = { x0: 2, x1: 22, z0: 3.5, z1: 9 } as const;
export const BAHNHOF: Punkt = { x: 12, z: GLEIS.z1 };
/** Quadratisch, damit niemand herunterfällt, wenn der Wagen um die Ecke fährt; `abstand` von Mitte zu Mitte. */
export const WAGENMASS = { b: 0.8, h: 0.5, abstand: 0.95 } as const;
/**
 * Die Lok vor dem ersten Wagen, Maße aus dem Modell (lok() in jagd/modelle/nachschub.ts des Clients). `h` ist die Oberkante des
 * Kessels und nicht das Dach des Führerhauses: Von dort oben griffe man die Kante von E1, und der Zug wäre ein Aufzug.
 */
export const LOKMASS = { quer: 0.67, laengs: 1.2, h: 0.8, abstand: 1.1 } as const;
/** Vom Bahnhof nach rechts, hinten herum und links zurück. */
const GLEISECKEN: readonly Punkt[] = [BAHNHOF, { x: GLEIS.x1, z: GLEIS.z1 }, { x: GLEIS.x1, z: GLEIS.z0 }, { x: GLEIS.x0, z: GLEIS.z0 }, { x: GLEIS.x0, z: GLEIS.z1 }, BAHNHOF];
export const GLEIS_LAENGE = 2 * (GLEIS.x1 - GLEIS.x0) + 2 * (GLEIS.z1 - GLEIS.z0);

/** Ort und Fahrtrichtung nach so vielen Metern ab dem Bahnhof; auch negativ (hintere Wagen). */
export function gleisOrt(strecke: number): Punkt & { winkel: number } {
  let rest = ((strecke % GLEIS_LAENGE) + GLEIS_LAENGE) % GLEIS_LAENGE;
  for (let i = 1; ; i++) {
    const a = GLEISECKEN[i - 1]!, b = GLEISECKEN[i]!, l = Math.abs(b.x - a.x) + Math.abs(b.z - a.z);
    if (rest <= l || i === GLEISECKEN.length - 1) {
      return { x: a.x + ((b.x - a.x) * rest) / l, z: a.z + ((b.z - a.z) * rest) / l, winkel: Math.atan2(b.x - a.x, b.z - a.z) };
    }
    rest -= l;
  }
}
/** Meter bis zur nächsten Ecke. Der Bahnhof ist keine. */
function bisEcke({ x, z, winkel }: Punkt & { winkel: number }): number {
  const rechts = Math.sin(winkel), vorn = Math.cos(winkel);
  return Math.abs(rechts) > 0.5 ? Math.abs((rechts > 0 ? GLEIS.x1 : GLEIS.x0) - x) : Math.abs((vorn > 0 ? GLEIS.z1 : GLEIS.z0) - z);
}
/**
 * In der Ecke liegt die Lok von einem Takt zum nächsten quer: Wer vorn oder hinten auf ihr stand, stünde dann neben ihr.
 * Deshalb rückt er auf dem letzten Meter davor zur Mitte, je Meter Fahrt um so viele Meter.
 */
const EINRUECKEN = 0.25;
/** Wagen und Lok als Flächen, auf denen man mitfährt und die einen zur Seite schieben. Die Lok steht hinten in der Liste. */
export const zugFlaechen = (zug: Zug): Flaeche[] => {
  const koerper = (id: string, vor: number, quer: number, laengs: number, h: number): Flaeche => {
    const da = gleisOrt(zug.strecke + vor), vorher = gleisOrt(zug.vorher + vor), entlangX = Math.abs(Math.sin(da.winkel)) > 0.5;
    return { id, x: da.x, z: da.z, b: entlangX ? laengs : quer, t: entlangX ? quer : laengs, y: h, dicke: h, deckt: false, vx: (da.x - vorher.x) / DT, vz: (da.z - vorher.z) / DT };
  };
  // Einen Takt vor der Ecke muss jeder eingerückt sein, der nächste führt schon um sie herum. Gemessen vom Ort vor diesem Takt:
  // So gilt der enge Platz auch noch in dem Takt um die Ecke, für den, der sich gerade erst hinaufzieht.
  const spielraum = LOKMASS.quer / 2 + Math.max(0, bisEcke(gleisOrt(zug.vorher + LOKMASS.abstand)) - 2 * ZUG.tempo * DT) * EINRUECKEN;
  return [
    ...zug.wagen.flatMap((w, i) => (w.gehoben ? [] : [koerper(`wagen-${i}`, -i * WAGENMASS.abstand, WAGENMASS.b, WAGENMASS.b, WAGENMASS.h)])),
    { ...koerper('lok', LOKMASS.abstand, LOKMASS.quer, LOKMASS.laengs, LOKMASS.h), spielraum },
  ];
};

// ---------------------------------------------------------------- Höhen

/** Liegt die Stelle im Grundriss? */
export const liegtUeber = (f: Flaeche, x: number, z: number): boolean => (f.rund
  ? Math.hypot(x - f.x, z - f.z) <= f.b / 2 + EPS
  : Math.abs(x - f.x) <= f.b / 2 + EPS && Math.abs(z - f.z) <= f.t / 2 + EPS);

/** Höhe der Oberseite an dieser Stelle; außerhalb gilt der nächste Punkt der Fläche. */
export function hoeheAuf(f: Flaeche, x: number, z: number): number {
  if (!f.schraege) return f.y;
  const t = f.schraege.achse === 'x' ? (x - f.x) / f.b + 0.5 : (z - f.z) / f.t + 0.5;
  return f.y + (f.schraege.y1 - f.y) * klemme(t, 0, 1);
}

function hoechste(x: number, z: number, y: number, listen: readonly (readonly Flaeche[])[]): Flaeche | null {
  let beste: Flaeche | null = null, hoehe = -Infinity;
  for (const liste of listen) for (const f of liste) {
    if (!liegtUeber(f, x, z)) continue;
    const h = hoeheAuf(f, x, z);
    if (h <= y + EPS && h > hoehe) { beste = f; hoehe = h; }
  }
  return beste;
}
/** Die höchste Fläche an dieser Stelle, die nicht über y liegt. null nur außerhalb des Kartons. */
export const flaecheUnter = (x: number, z: number, y: number, zusatz: readonly Flaeche[] = []): Flaeche | null => hoechste(x, z, y, [FEST, zusatz]);
/** Worüber die Hand schwebt. null über dem Schreibtisch, dort gilt Höhe 0. */
export const obersteFlaeche = (x: number, z: number, zusatz: readonly Flaeche[] = []): Flaeche | null => flaecheUnter(x, z, Infinity, zusatz);

/** Liegt der Punkt (Füße einer Figur, ein Teil) unter etwas Deckendem? Dann greift die Hand dort nicht und das Alien sieht ihn nicht. */
export const istVerdeckt = (x: number, y: number, z: number, zusatz: readonly Flaeche[] = []): boolean =>
  [FEST, zusatz].some((liste) => liste.some((f) => f.deckt && hoeheAuf(f, x, z) > y + 0.5 && liegtUeber(f, x, z)));

/** In diesen Höhen kann die Hand hier zupacken, von oben nach unten: alles bis einschließlich der ersten deckenden Fläche. */
export function griffHoehen(x: number, z: number, zusatz: readonly Flaeche[] = []): number[] {
  const hoehen: number[] = [];
  for (let f = obersteFlaeche(x, z, zusatz); f; f = flaecheUnter(x, z, hoehen.at(-1)! - 0.01, zusatz)) {
    hoehen.push(hoeheAuf(f, x, z));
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
export const stehtImWeg = (f: Flaeche, x: number, z: number, y: number, stufe: number): boolean =>
  hoeheAuf(f, x, z) > y + stufe + EPS && unterkante(f) < y + MENSCH.hoehe - EPS;

const imKarton = (x: number, z: number, r: number): boolean => x >= INNEN.x0 + r - EPS && x <= INNEN.x1 - r + EPS && z >= INNEN.z0 + r - EPS && z <= INNEN.z1 - r + EPS;

/** Passt eine Figur mit den Füßen auf y hierher, ohne in etwas zu stecken? */
export const istFrei = (x: number, y: number, z: number, zusatz: readonly Flaeche[] = []): boolean =>
  imKarton(x, z, MENSCH.radius)
  // Ein Tausendstel kleiner, sonst gilt eine gerade herausgeschobene Figur durch Rundung weiter als drin.
  && ![FEST, zusatz].some((liste) => liste.some((f) => stehtImWeg(f, x, z, y, 0) && kreisGegen(x, z, MENSCH.radius - 1e-3, f) !== null));

// ---------------------------------------------------------------- Kanten

export interface Kante { flaeche: Flaeche; y: number; /** Hier steht, wer sich hochgezogen hat. */ nach: Punkt3 }

/**
 * Die höchste Kante in Reichweite, die zwischen den Höhen `ab` (ausschließlich) und `bis` liegt und in Richtung `richtung`
 * (Länge 1) vor der Figur, und auf der auch Platz für sie ist.
 */
export function kanteBei(ort: Punkt, richtung: Punkt, ab: number, bis: number, zusatz: readonly Flaeche[] = []): Kante | null {
  let beste: Kante | null = null;
  const r = MENSCH.radius + KANTE.naehe;
  for (const liste of [FEST, zusatz]) for (const f of liste) {
    if (f.schraege || f.y <= ab + EPS || f.y > bis + EPS || (beste && f.y <= beste.y)) continue;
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
    if (flaecheUnter(nach.x, nach.z, f.y, zusatz)?.y !== f.y || !istFrei(nach.x, nach.y, nach.z, zusatz)) continue;
    beste = { flaeche: f, y: f.y, nach };
  }
  return beste;
}

// ---------------------------------------------------------------- Bauen: passt es hier?

/** Grundriss (quer und längs zur Blickrichtung) und Höhe; `hoch` ist der größte Höhenunterschied, den es überbrückt. */
export const BAUMASS: Record<BauwerkArt, { quer: number; laengs: number; h: number; hoch: number }> = {
  // Einen halben Meter tief: So passt der Fuß noch zwischen den hinteren Steg und das Gleis.
  leiter: { quer: 0.8, laengs: 0.5, h: 0, hoch: EBENE.e1 },
  hakenseil: { quer: 0.5, laengs: 0.5, h: 0, hoch: EBENE.e2 },
  sprungfeder: { quer: 0.9, laengs: 0.9, h: 0.2, hoch: 0 },
  rampe: { quer: 1.1, laengs: 3.6, h: 0, hoch: EBENE.e1 },
  ballonkorb: { quer: 1.4, laengs: 1.4, h: 0.3, hoch: EBENE.rand },
  blinklampe: { quer: 0.5, laengs: 0.5, h: 0.9, hoch: 0 },
  pappdach: { quer: 2.4, laengs: 2.4, h: 1.7, hoch: 0 },
};

/** Welche Fläche ein Bauwerk am Boden belegt. Was an einer Kante hochführt, reicht vom Fuß rückwärts, der Rest liegt mittig. */
export function grundriss(art: BauwerkArt, ort: BauOrt): Rechteck {
  const { quer, laengs } = BAUMASS[art], r = richtungVon(ort.viertel);
  const zurueck = art === 'leiter' || art === 'hakenseil' || art === 'rampe' ? laengs / 2 : 0;
  return { x: ort.x - r.x * zurueck, z: ort.z - r.z * zurueck, b: r.x ? laengs : quer, t: r.x ? quer : laengs };
}

const ueberlappen = (a: Rechteck, b: Rechteck): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 - EPS && Math.abs(a.z - b.z) < (a.t + b.t) / 2 - EPS;
/** Ragt nichts in den Raum über diesem Grundriss zwischen den beiden Höhen? */
const raumFrei = (r: Rechteck, y0: number, y1: number, zusatz: readonly Flaeche[]): boolean => ![FEST, zusatz].some((liste) =>
  liste.some((f) => Math.max(f.y, f.schraege?.y1 ?? f.y) > y0 + 0.02 && unterkante(f) < y1 - EPS && ueberlappen(r, f)));
const aufGleis = (r: Rechteck): boolean => {
  const halb = WAGENMASS.b / 2, { x0, x1, z0, z1 } = GLEIS;
  return [von(x0 - halb, x1 + halb, z0 - halb, z0 + halb), von(x0 - halb, x1 + halb, z1 - halb, z1 + halb), von(x0 - halb, x0 + halb, z0, z1), von(x1 - halb, x1 + halb, z0, z1)]
    .some((g) => ueberlappen(r, g));
};

/**
 * Geht dieses Bauwerk genau hier? Geprüft wird nur die Geometrie; Anzahl und Reichweite prüft bauen.ts.
 * `belegt`: vorhandene Bauwerke und Baustellen. `zusatz`: Flächen der Bauwerke, ohne den Zug.
 */
export function passt(
  bauwerk: BauwerkArt, ort: BauOrt, belegt: readonly { art: BauwerkArt; ort: BauOrt }[] = [], zusatz: readonly Flaeche[] = [],
): boolean {
  const mass = BAUMASS[bauwerk], r = grundriss(bauwerk, ort), vor = richtungVon(ort.viertel);
  if (r.x - r.b / 2 < INNEN.x0 - EPS || r.x + r.b / 2 > INNEN.x1 + EPS || r.z - r.t / 2 < INNEN.z0 - EPS || r.z + r.t / 2 > INNEN.z1 + EPS) return false;
  // Eben und getragen: Mitte und Ecken stehen auf derselben Höhe.
  for (const [i, j] of [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
    const x = r.x + i * (r.b / 2 - 0.05), z = r.z + j * (r.t / 2 - 0.05), f = flaecheUnter(x, z, ort.y + 0.02, zusatz);
    // Auf dem Glas nicht: Dort setzt die Hand Gefangene ab.
    if (!f || f.schraege || Math.abs(f.y - ort.y) > 0.02 || f.id.startsWith('glas-')) return false;
  }
  if (ort.y < 0.02 && aufGleis(r)) return false;
  const oben = ort.y + ort.hoehe;
  if (mass.hoch === 0 ? Math.abs(ort.hoehe) > 0.01 : ort.hoehe < 0.5 || ort.hoehe > mass.hoch + 0.01) return false;
  if (mass.hoch > 0) {
    // Oben muss eine Fläche sein, auf die man von hier aus tritt.
    if (bauwerk === 'ballonkorb' && Math.abs(oben - RAND.y) > 0.01) return false;
    const weit = bauwerk === 'ballonkorb' ? mass.laengs / 2 + KLETTERN.dahinter - MENSCH.radius : KLETTERN.dahinter;
    const x = ort.x + vor.x * weit, z = ort.z + vor.z * weit, ziel = flaecheUnter(x, z, oben + 0.01, zusatz);
    if (!ziel || Math.abs(hoeheAuf(ziel, x, z) - oben) > 0.01 || !istFrei(x, ziel.y, z, zusatz)) return false;
  }
  // Rampe und Korb brauchen auch über dem oberen Ende Platz für einen Kopf.
  const raum = oben + mass.h + (bauwerk === 'rampe' || bauwerk === 'ballonkorb' ? MENSCH.hoehe : 0);
  if (!raumFrei(r, ort.y, raum, zusatz)) return false;
  return !belegt.some((b) => ueberlappen(r, grundriss(b.art, b.ort)) && ort.y < b.ort.y + b.ort.hoehe + BAUMASS[b.art].h && b.ort.y < raum);
}

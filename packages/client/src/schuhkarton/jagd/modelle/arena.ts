/**
 * Die Arena der Fangjagd: ein großer, oben offener Schuhkarton mit drei Ebenen und dem Rand als Ziel.
 *
 * Koordinaten der Welt: Innenboden bei y = 0, x 0 bis 24, z 0 bis 12, das Alien sitzt bei großem z.
 * Die Tischplatte liegt um `TISCHTIEFE` darunter (siehe tisch.ts).
 *
 * Woran man die Ebenen erkennt: Jede hat eine Farbe, und die steht an drei Stellen zugleich, nämlich auf der
 * Fläche, am Griffband der Kante und auf der Tapete, die in dieser Höhe beginnt. Unten Dielen und Grün, E1
 * gelb, E2 blau, der Rand kariert: Karo hieß schon im alten Spiel „hier hinaus“. Dazu stehen Ziffern auf
 * den Flächen, damit es nicht allein an der Farbe hängt.
 *
 * Woran man das Klettern erkennt: Kanten, an denen man sich hochziehen kann, tragen ein Griffband mit hellen
 * Kerben; Leitern und Netz sind ziegelrot, und davor liegt ein grüner Zettel mit Pfeil.
 *
 * Die Vorderwand ist ein Schaufenster aus Folie. Eine Pappwand von 7,5 m nähme den Menschen jeden Blick auf
 * das Alien. Für das Alien klappt sie auf den Tisch, und vom vorderen Sims bleibt nur ein Folienstreifen:
 * Als Pappe läge er von oben gesehen über einem gut metertiefen Streifen Boden. Welche Ansicht gilt, muss
 * hier angesagt werden (`ansicht`). An der Kamera ablesen wie im alten Haus geht nicht mehr, denn ein Mensch
 * auf dem Rand schaut aus derselben Höhe wie das herangezoomte Alien.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr.
 */
import { Group, Matrix4 } from 'three';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import {
  amBoden, Bastler, FARBE, FLECK, klemme, lage, schnitt, wuerfel, type Anstrich, type Muster, type P2,
} from '../../modelle/stil-haus';

// ---------------------------------------------------------------- Maße
// Dieselben Zahlen führt jagd/arena.ts in @brauweg/schuhkarton-kern; dort rechnet die Regel, hier wird danach
// gebaut. Die Aufgabe „Szene“ bindet beide aneinander. Bis dahin gilt: Wer hier etwas ändert, ändert es dort mit.

export interface Flaeche { x0: number; x1: number; z0: number; z1: number }

export const ARENA = { b: 24, t: 12, h: 7.5 } as const;
/** Oberkanten über dem Innenboden. */
export const EBENE = { e0: 0, e1: 2.5, e2: 5, rand: 7.5 } as const;
export const E1 = {
  hinten: { x0: 0, x1: 24, z0: 0, z1: 2.6 },
  links: { x0: 0, x1: 3, z0: 2.6, z1: 9 },
  rechts: { x0: 21, x1: 24, z0: 2.6, z1: 9 },
  insel: { x0: 9.5, x1: 14.5, z0: 5, z1: 8.5 },
} as const satisfies Record<string, Flaeche>;
export const E2 = {
  links: { x0: 0, x1: 5, z0: 0, z1: 3 },
  rechts: { x0: 19, x1: 24, z0: 0, z1: 3 },
  mitte: { x0: 10, x1: 14, z0: 0, z1: 2.2 },
} as const satisfies Record<string, Flaeche>;
/** Breite des Simses, innen an allen vier Wänden. */
export const SIMS = 0.6;

export interface Kletterweg {
  art: 'leiter' | 'netz';
  x: number; z: number;
  von: number; bis: number;
  /** Zu dieser Seite steht, wer klettern will; 0 = nach +z. */
  dreh: number;
  breite: number;
}
export const KLETTERWEGE: readonly Kletterweg[] = [
  { art: 'leiter', x: 3.2, z: 6, von: EBENE.e0, bis: EBENE.e1, dreh: Math.PI / 2, breite: 0.8 },
  { art: 'leiter', x: 20.8, z: 6, von: EBENE.e0, bis: EBENE.e1, dreh: -Math.PI / 2, breite: 0.8 },
  { art: 'netz', x: 12, z: 8.5, von: EBENE.e0, bis: EBENE.e1, dreh: 0, breite: 2 },
  { art: 'leiter', x: 12, z: 2.4, von: EBENE.e1, bis: EBENE.e2, dreh: 0, breite: 0.8 },
];

export type Klettermoebelart = 'buecher' | 'streichholz' | 'garnrolle' | 'radiergummi' | 'wuerfel';
/** x und z sind die Mitte, b liegt entlang x, t entlang z. */
export interface Klettermoebel { art: Klettermoebelart; x: number; z: number; b: number; t: number; h: number }
/**
 * Orte und Grundmaße aus dem Kern: Er stößt die Figuren an genau diesen Körpern ab. Die Szene darf andere mitgeben
 * (siehe `baueArena`). Die Würfel stehen so, dass man von ihnen aus die Kante der seitlichen Stege greifen kann.
 */
const MOEBELMASS: Record<Klettermoebelart, { b: number; t: number; h: number }> = {
  buecher: { b: 1.8, t: 1.3, h: 1 },
  streichholz: { b: 1.6, t: 0.9, h: 0.8 },
  garnrolle: { b: 0.9, t: 0.9, h: 1.2 },
  radiergummi: { b: 1.5, t: 0.7, h: 0.6 },
  wuerfel: { b: 1, t: 1, h: 1.4 },
};
const MOEBELPLAETZE: readonly [Klettermoebelart, number, number][] = [
  ['wuerfel', 4.6, 4.9], ['buecher', 7.6, 5.05], ['garnrolle', 5.6, 7.65], ['radiergummi', 8, 7.75], ['streichholz', 8.6, 10.9],
  ['wuerfel', 19.4, 4.9], ['buecher', 16.4, 5.05], ['garnrolle', 18.4, 7.65], ['radiergummi', 16, 7.75], ['streichholz', 15.4, 10.9],
];
export const KLETTERMOEBEL: readonly Klettermoebel[] = MOEBELPLAETZE.map(([art, x, z]) => ({ art, x, z, ...MOEBELMASS[art] }));
export const GLAESER = [{ x: 4, z: 10.8, r: 0.9 }, { x: 20, z: 10.8, r: 0.9 }] as const;
/** Eckstützen der Insel, Halbmesser. Sie stehen nicht im Regelwerk; dünn genug, dass sie niemanden aufhalten müssen. */
export const STUETZE = 0.13;

/** So tief liegt die Tischplatte unter dem Innenboden: die Pappe des Kartonbodens. */
export const TISCHTIEFE = 0.2;

// ---------------------------------------------------------------- Farben

const WAND = 0.25, PLATTE = 0.15, BLENDE = 0.36, GRIFF = 0.28;
/** Farbe je Ebene: Griffband und Fläche. */
export const EBENENFARBE = {
  e1: { band: FARBE.senf, flaeche: '#f6e3ad' },
  e2: { band: '#3f7f95', flaeche: '#bcdbe3' },
  rand: { band: FARBE.laubTief, flaeche: FARBE.creme },
} as const;
const PAPPE: Anstrich = { farbe: FARBE.pappe, muster: 'pappe', linie: 1.2 };
const PAPPE_INNEN: Anstrich = { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1.2 };
const UNTERSEITE: Anstrich = { farbe: FARBE.pappeTief, muster: 'pappe' };
const SCHNITTKANTE: Anstrich = { muster: 'welle', linie: 1 };
const LEISTE: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 0.8 };
/** Alles, woran man fest hinaufkommt. */
const KLETTERROT: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 0.9 };

type Zufall = () => number;
const { b: B, t: T, h: H } = ARENA;
const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
/** Umriss einer Bodenfläche in der Zeichenebene von `amBoden`, die nach hinten zählt. */
const grundriss = (...p: P2[]): P2[] => p.map(([x, z]): P2 => [x, -z]);
const alsUmriss = (f: Flaeche): P2[] => grundriss([f.x0, f.z1], [f.x1, f.z1], [f.x1, f.z0], [f.x0, f.z0]);

// ---------------------------------------------------------------- Ebenen

/** Griffband an einer freien Kante von a nach b; `nx`, `nz` zeigt ins Freie. */
function griffband(k: Bastler, a: P2, b: P2, y: number, nx: number, nz: number, farbe: string): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), x0 = -l / 2;
  k.bei(lage((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, Math.atan2(nx, nz)), () => {
    k.bei(lage(0, -BLENDE + 0.012, -0.01), () => k.quader(l, BLENDE, 0.06, { farbe, muster: 'stift', linie: 1.2 }));
    k.bei(amBoden(0, 0.014, 0), () => k.blatt([[x0, 0], [-x0, 0], [-x0, GRIFF], [x0, GRIFF]], { farbe, muster: 'stift', linie: 0.7 }));
    const zahl = Math.max(1, Math.round(l / 0.6));
    for (let i = 0; i < zahl; i++) {
      const x = x0 + ((i + 0.5) * l) / zahl;
      k.linie([x, 0.02, -GRIFF + 0.06], [x, 0.02, 0.02], 2.6, FARBE.creme);
      k.linie([x, 0, 0.026], [x, -BLENDE + 0.1, 0.026], 2.6, FARBE.creme);
    }
  });
}

function ziffer(k: Bastler, x: number, y: number, z: number, n: 1 | 2, farbe: string): void {
  k.bei(amBoden(x, y + 0.016, z), () => {
    k.blatt(kreis(0.5, 14), { farbe: FARBE.creme, linie: 1, linienfarbe: farbe });
    const zug: P2[] = n === 1 ? [[-0.15, 0.14], [0.05, 0.3], [0.05, -0.3]] : [[-0.18, 0.15], [-0.08, 0.29], [0.1, 0.28], [0.17, 0.12], [-0.19, -0.29], [0.2, -0.29]];
    k.zug(zug, farbe, 5);
  });
}

/** Dreieckige Konsole in Wandmaßen, Oberkante bei y. Plattformen hängen an der Wand, damit der Boden frei bleibt. */
function konsole(k: Bastler, x: number, y: number, tief: number, hoch: number): void {
  k.bei(lage(x + 0.05, y, 0, -Math.PI / 2), () => {
    k.platte([[0, -hoch], [tief, 0], [0, 0]], 0.1, PAPPE, PAPPE, { ...SCHNITTKANTE, linie: 0.6 });
  });
}

/** Schatten einer Plattform auf die Fläche darunter. Am Handy gibt es keine Schattenkarte, die das täte. */
function schatten(k: Bastler, f: Flaeche, y: number, kraft: number): void {
  k.bei(amBoden((f.x0 + f.x1) / 2, y + 0.02, (f.z0 + f.z1) / 2), () => k.fleck(FLECK.kasten, (f.x1 - f.x0) / 2, (f.z1 - f.z0) / 2, FARBE.tinte, kraft, kraft));
}

function ebeneEins(k: Bastler): void {
  const y = EBENE.e1, { band, flaeche } = EBENENFARBE.e1, { hinten, links, rechts, insel } = E1;
  const oben: Anstrich = { farbe: flaeche, muster: 'stift', linie: 1 };
  k.bei(amBoden(0, y, 0), () => {
    k.platte(grundriss([0, 0], [0, links.z1], [links.x1, links.z1], [links.x1, hinten.z1], [rechts.x0, hinten.z1], [rechts.x0, rechts.z1], [B, rechts.z1], [B, 0]), PLATTE, oben, UNTERSEITE, SCHNITTKANTE);
    k.platte(alsUmriss(insel), PLATTE, oben, UNTERSEITE, SCHNITTKANTE);
  });
  griffband(k, [links.x1, hinten.z1], [rechts.x0, hinten.z1], y, 0, 1, band);
  griffband(k, [links.x1, hinten.z1], [links.x1, links.z1], y, 1, 0, band);
  griffband(k, [0, links.z1], [links.x1, links.z1], y, 0, 1, band);
  griffband(k, [rechts.x0, hinten.z1], [rechts.x0, rechts.z1], y, -1, 0, band);
  griffband(k, [rechts.x0, rechts.z1], [B, rechts.z1], y, 0, 1, band);
  rundum(k, insel, y, band);
  for (const [x, z] of [[7.9, 1.3], [16.1, 1.3], [1.5, 7.9], [22.5, 7.9], [13.7, 7.6]] as const) ziffer(k, x, y, z, 1, '#9a6a1c');

  // Die Insel steht auf vier Buntstiften, alles andere hängt an der Wand.
  for (const x of [insel.x0 + 0.3, insel.x1 - 0.3]) for (const z of [insel.z0 + 0.3, insel.z1 - 0.3]) {
    k.bei(lage(x, 0, z), () => k.drehkoerper([[0.02, 0], [STUETZE, 0.24], [STUETZE, y - PLATTE]], 6, { farbe: FARBE.senf, muster: 'papier', linie: 1 }));
  }
  schatten(k, { x0: -1, x1: B + 1, z0: -1, z1: hinten.z1 + 0.75 }, 0, 0.62);
  schatten(k, { x0: -1, x1: links.x1 + 0.75, z0: hinten.z1 - 0.6, z1: links.z1 + 0.75 }, 0, 0.62);
  schatten(k, { x0: rechts.x0 - 0.75, x1: B + 1, z0: hinten.z1 - 0.6, z1: rechts.z1 + 0.75 }, 0, 0.62);
  schatten(k, { x0: insel.x0 - 0.7, x1: insel.x1 + 0.7, z0: insel.z0 - 0.7, z1: insel.z1 + 0.7 }, 0, 0.62);
}
function rundum(k: Bastler, f: Flaeche, y: number, farbe: string): void {
  griffband(k, [f.x0, f.z1], [f.x1, f.z1], y, 0, 1, farbe);
  griffband(k, [f.x0, f.z0], [f.x1, f.z0], y, 0, -1, farbe);
  griffband(k, [f.x0, f.z0], [f.x0, f.z1], y, -1, 0, farbe);
  griffband(k, [f.x1, f.z0], [f.x1, f.z1], y, 1, 0, farbe);
}

function ebeneZwei(k: Bastler): void {
  const y = EBENE.e2, { band, flaeche } = EBENENFARBE.e2, { links, rechts, mitte } = E2;
  for (const f of [links, rechts, mitte]) {
    k.bei(amBoden(0, y, 0), () => k.platte(alsUmriss(f), PLATTE, { farbe: flaeche, muster: 'stift', linie: 1 }, UNTERSEITE, SCHNITTKANTE));
    griffband(k, [f.x0, f.z1], [f.x1, f.z1], y, 0, 1, band);
    if (f.x0 > 0) griffband(k, [f.x0, 0], [f.x0, f.z1], y, -1, 0, band);
    if (f.x1 < B) griffband(k, [f.x1, 0], [f.x1, f.z1], y, 1, 0, band);
    ziffer(k, f === mitte ? 13.2 : (f.x0 + f.x1) / 2, y, f === mitte ? 1.2 : 1.6, 2, '#2f6377');
    // Der Schatten endet an der Kante von E1, sonst hinge er dahinter in der Luft.
    schatten(k, { x0: f.x0 - 0.7, x1: f.x1 + 0.7, z0: -1.2, z1: E1.hinten.z1 }, EBENE.e1, 0.6);
  }
  schatten(k, { x0: -1, x1: E1.links.x1, z0: 1.7, z1: links.z1 + 1 }, EBENE.e1, 0.4);
  schatten(k, { x0: E1.rechts.x0, x1: B + 1, z0: 1.7, z1: rechts.z1 + 1 }, EBENE.e1, 0.4);
}

/** Karo an der Wand, Griffband innen. */
function sims(k: Bastler): void {
  const y = EBENE.rand, i = SIMS, oben: Anstrich = { farbe: EBENENFARBE.rand.flaeche, muster: 'stift', linie: 1 };
  k.bei(amBoden(0, y, 0), () => k.platte(grundriss([0, 0], [0, T], [i, T], [i, i], [B - i, i], [B - i, T], [B, T], [B, 0]), PLATTE, oben, UNTERSEITE, SCHNITTKANTE));
  karoreihe(k, 0, 0, B, 0.4, y);
  karoreihe(k, 0, 0.4, 0.4, T, y);
  karoreihe(k, B - 0.4, 0.4, B, T, y);
  griffband(k, [i, i], [B - i, i], y, 0, 1, EBENENFARBE.rand.band);
  griffband(k, [i, i], [i, T], y, 1, 0, EBENENFARBE.rand.band);
  griffband(k, [B - i, i], [B - i, T], y, -1, 0, EBENENFARBE.rand.band);
  // Der Sims liegt über E2; dort fällt ein schmaler Schatten an die Wand entlang.
  for (const x of [2.5, 21.5]) k.bei(amBoden(x, EBENE.e2 + 0.02, 0.5, Math.PI), () => k.fleck(FLECK.kante, 2.5, 0.5, FARBE.tinte, 0.4, 0.4));
}
function karoreihe(k: Bastler, x0: number, z0: number, x1: number, z1: number, y: number): void {
  k.bei(amBoden(0, y + 0.01, 0), () => k.blatt(alsUmriss({ x0, x1, z0, z1 }), { muster: 'karo', linie: 0.8 }));
}

/** Zahnstocher mit Fähnchen in den vier Ecken: Hier geht es hinaus. */
function faehnchen(k: Bastler, x: number, z: number): void {
  k.bei(lage(x, EBENE.rand, z), () => {
    k.drehkoerper([[0.16, 0], [0.12, 0.1], [0, 0.13]], 7, { farbe: FARBE.terrakotta, linie: 0.8 });
    k.drehkoerper([[0.035, 0.05], [0.035, 1.5], [0, 1.56]], 5, { farbe: FARBE.holz, linie: 0.6 });
    const s = x < B / 2 ? 1 : -1, tuch: P2[] = [[0, 0.95], [s * 0.8, 1.2], [0, 1.48]];
    k.blatt(s > 0 ? tuch : tuch.reverse(), { farbe: FARBE.blattgruen, muster: 'papier', linie: 1 });
  });
}

// ---------------------------------------------------------------- Feste Wege

function leiter(k: Bastler, w: Kletterweg): void {
  const h = w.bis - w.von, ueber = 0.55, halb = w.breite / 2, neigung = -0.12;
  k.bei(lage(w.x, w.von, w.z, w.dreh, neigung), () => k.bei(lage(0, 0, 0.13), () => {
    const l = (h + ueber) / Math.cos(neigung);
    for (const s of [-1, 1]) k.bei(lage(s * (halb - 0.06), 0, 0), () => k.quader(0.11, l, 0.08, { ...KLETTERROT, farbe: FARBE.holz, muster: 'dielen', quer: true }, 0.012, () => 0.2));
    const sprossen = Math.round(h / 0.34);
    for (let i = 1; i <= sprossen; i++) k.bei(lage(0, (i * h) / sprossen - 0.06, 0.035), () => k.quader(w.breite + 0.1, 0.09, 0.07, KLETTERROT));
  }));
  k.bei(amBoden(w.x + Math.sin(w.dreh) * 0.2, w.von + 0.024, w.z + Math.cos(w.dreh) * 0.15), () => k.fleck(FLECK.rund, 0.75, w.dreh ? 0.75 : 0.35, FARBE.tinte, 0.5, 0.5));
}

function netz(k: Bastler, w: Kletterweg, z: Zufall): void {
  const h = w.bis - w.von, halb = w.breite / 2, seil: Anstrich = { farbe: FARBE.terrakotta, muster: 'stoff', linie: 0.7 };
  k.bei(lage(w.x, w.von, w.z + 0.09), () => {
    const beule = (y: number): number => 0.05 + Math.sin((y / h) * Math.PI) * 0.05;
    for (let i = 0; i <= 5; i++) {
      const x = -halb + (i * w.breite) / 5;
      k.schlauch([0.02, h * 0.5, h + 0.03].map((y) => [x + (z() - 0.5) * 0.05, y, beule(y)] as const), 0.035, 4, seil);
    }
    for (let i = 1; i <= 6; i++) {
      const y = (i * h) / 6.4;
      k.schlauch([[-halb - 0.05, y, beule(y) + 0.03], [0, y - 0.07, beule(y) + 0.05], [halb + 0.05, y, beule(y) + 0.03]], 0.035, 4, seil);
    }
    // Oben hält es ein Holzstab, unten zwei Knöpfe.
    k.bei(lage(-halb - 0.2, h + 0.06, 0, 0, 0, -Math.PI / 2), () => k.drehkoerper([[0, 0], [0.07, 0], [0.07, w.breite + 0.4], [0, w.breite + 0.4]], 6, { farbe: FARBE.holz, muster: 'papier', linie: 0.9 }));
    for (const s of [-1, 1]) k.bei(lage(s * halb, 0, 0.05), () => k.drehkoerper([[0.13, 0], [0.13, 0.06], [0, 0.07]], 8, { farbe: FARBE.senf, linie: 0.8 }));
  });
}

/** Grüner Klebezettel mit Pfeil zum Aufstieg, so wie die Zettel, die früher vom Tisch hinunter zeigten. */
function zettel(k: Bastler, x: number, y: number, z: number, dreh: number, zufall: Zufall): void {
  k.bei(amBoden(x, y + 0.03, z, dreh + (zufall() - 0.5) * 0.14), () => {
    k.blatt(schnitt(-0.42, -0.42, 0.42, 0.42, zufall, 0.02), { farbe: FARBE.blattgruen, muster: 'papier', linie: 1 });
    k.zug([[0, -0.27], [0, 0.26]], FARBE.tinte, 4, 0.008);
    k.zug([[-0.2, 0.06], [0, 0.28], [0.2, 0.06]], FARBE.tinte, 4, 0.008);
  });
}

// ---------------------------------------------------------------- Klettermöbel

const MOEBELBAU: Record<Klettermoebelart, (k: Bastler, m: Klettermoebel, ecken: number, nr: number) => void> = {
  buecher(k, { b, t, h }, _ecken, nr) {
    const toene = nr % 2 ? [FARBE.laub, FARBE.creme, FARBE.pflaume] : [FARBE.pflaume, FARBE.senf, FARBE.blaugrau];
    const hoehen = [0.4, 0.32, 0.28], rueck = [0, 0.05, -0.07];
    let y = 0;
    for (const [i, anteil] of hoehen.entries()) {
      const bb = b - i * 0.14, tt = t - i * 0.1, hh = h * anteil, deckel = 0.045, einband: Anstrich = { farbe: toene[i]!, muster: 'stift', linie: 1.1 };
      k.bei(lage(rueck[i]!, y, 0), () => {
        k.quader(bb, deckel, tt, einband);
        k.bei(lage(0, hh - deckel, 0), () => k.quader(bb, deckel, tt, einband));
        k.bei(lage(0, deckel, -0.03), () => k.quader(bb - 0.1, hh - 2 * deckel, tt - 0.1, { farbe: FARBE.papier, muster: 'papier', linie: 0 }));
        k.bei(lage(0, 0, tt / 2 - 0.02), () => k.quader(bb, hh, 0.05, einband));
        for (const x of [-bb * 0.34, bb * 0.34]) k.linie([x, 0.04, tt / 2 + 0.01], [x, hh - 0.04, tt / 2 + 0.01], 3, FARBE.creme);
      });
      y += hh;
    }
    k.bei(amBoden(rueck[2]!, h + 0.006, 0), () => k.zug([[-b * 0.36, -t * 0.32], [b * 0.36, -t * 0.32], [b * 0.36, t * 0.32], [-b * 0.36, t * 0.32]], FARBE.creme, 2, 0.004, true));
  },
  streichholz(k, { b, t, h }) {
    k.quader(b - 0.1, h - 0.06, t - 0.06, { farbe: FARBE.creme, muster: 'papier', linie: 1 });
    k.bei(lage(-0.05, 0, 0), () => k.quader(b - 0.22, h, t, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.2 }));
    k.bei(amBoden(-0.05, h + 0.006, 0), () => {
      const [x, y] = [b * 0.32, t * 0.34];
      k.blatt([[-x, -y], [x, -y], [x, y], [-x, y]], { farbe: FARBE.creme, muster: 'papier', linie: 0.8 });
      k.zug([[-x * 0.6, -y * 0.5], [x * 0.35, y * 0.4]], FARBE.holzTief, 4);
      k.bogen(x * 0.42, y * 0.48, 0.06, FARBE.terrakotta, 5, 0, 7, 7);
    });
    // Reibfläche.
    for (const s of [0, Math.PI]) k.bei(lage(-0.05, h * 0.5, 0, s), () => k.bei(lage(0, 0, t / 2 + 0.006), () => k.blatt([[-b * 0.4, -h * 0.26], [b * 0.4, -h * 0.26], [b * 0.4, h * 0.26], [-b * 0.4, h * 0.26]], { farbe: '#8a5a4a', muster: 'stoff', linie: 0.7 })));
  },
  garnrolle(k, { b, h }, ecken, nr) {
    const r = b / 2, holz: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.1 }, faden = nr % 2 ? FARBE.terrakotta : FARBE.laub;
    k.drehkoerper([[0, 0], [r, 0], [r, 0.12], [r * 0.72, 0.24], [0, 0.24]], ecken, holz);
    k.drehkoerper([[r * 0.7, 0.2], [r * 0.86, h * 0.35], [r * 0.86, h * 0.65], [r * 0.7, h - 0.2]], ecken, { farbe: faden, muster: 'stoff', linie: 0.9 });
    k.drehkoerper([[0, h - 0.24], [r * 0.72, h - 0.24], [r, h - 0.12], [r, h], [0, h]], ecken, holz);
    for (const a of [0.38, 0.5, 0.62]) k.bei(amBoden(0, h * a, 0), () => k.bogen(0, 0, r * 0.875, FARBE.tinte, 0.7, 0, Math.PI * 2, ecken));
    k.bei(amBoden(0, h + 0.006, 0), () => k.blatt(kreis(r * 0.26, 8), { farbe: FARBE.loch, linie: 0.8 }));
  },
  radiergummi(k, { b, t, h }) {
    k.quader(b, h - 0.03, t - 0.06, { farbe: '#f0d3c8', muster: 'papier', linie: 1.1 });
    k.bei(lage(b * 0.14, 0, 0), () => k.quader(b * 0.68, h, t, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.1 }));
    k.bei(amBoden(b * 0.14, h + 0.006, 0), () => { for (const y of [-t * 0.22, t * 0.22]) k.zug([[-b * 0.33, y], [b * 0.33, y]], FARBE.creme, 4); });
  },
  wuerfel(k, { b, t, h: ganz }, ecken) {
    // Ein Würfel muss würfelig aussehen. Ist der Körper höher als breit, steht er deshalb auf einer flachen Schachtel.
    const sockel = Math.max(0, ganz - b), h = ganz - sockel;
    if (sockel > 0) k.quader(b, sockel, t, { farbe: FARBE.senf, muster: 'stift', linie: 1.1 });
    k.bei(lage(0, sockel, 0), () => {
      k.quader(b, h, t, { farbe: FARBE.creme, muster: 'papier', linie: 1.3 });
      const augen = (m: Matrix4, halb: number, ...p: P2[]): void => k.bei(m, () => {
        for (const [x, y] of p) k.bei(lage(x * halb * 0.55, y * halb * 0.55, 0.008), () => k.blatt(kreis(b * 0.1, Math.min(10, ecken)), { farbe: FARBE.terrakotta, linie: 0.7 }));
      });
      const m = h / 2;
      augen(amBoden(0, h, 0), b / 2, [-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]);
      augen(lage(0, m, t / 2), b / 2, [-1, 1], [0, 0], [1, -1]);
      augen(lage(0, m, -t / 2, Math.PI), b / 2, [-1, 1], [1, 1], [-1, -1], [1, -1]);
      augen(lage(b / 2, m, 0, Math.PI / 2), t / 2, [0, 0]);
      augen(lage(-b / 2, m, 0, -Math.PI / 2), t / 2, [-1, -1], [1, 1]);
    });
  },
};

function moebel(k: Bastler, m: Klettermoebel, ecken: number, nr: number): void {
  k.bei(amBoden(m.x, 0.022, m.z), () => k.fleck(FLECK.kasten, m.b / 2 + 0.45, m.t / 2 + 0.45, FARBE.tinte, 0.55, 0.55));
  k.bei(lage(m.x, 0, m.z), () => MOEBELBAU[m.art](k, m, ecken, nr));
}

// ---------------------------------------------------------------- Boden und Wände

function boden(k: Bastler, z: Zufall): void {
  k.bei(lage(B / 2, -TISCHTIEFE, T / 2), () => k.quader(B + 2 * WAND, TISCHTIEFE - 0.03, T + 2 * WAND, { ...PAPPE, linie: 1.2 }));
  k.bei(amBoden(0, -0.012, 0), () => k.blatt(alsUmriss({ x0: 0, x1: B, z0: 0, z1: T }), { farbe: FARBE.loch }));
  const reihen = 14, breit = T / reihen, fuge = 0.018, toene = ['#e3bf88', '#dbb57e', '#e8c894', '#d6ad74'];
  k.bei(amBoden(0, 0, 0), () => {
    for (let r = 0; r < reihen; r++) {
      const oben = -r * breit - fuge, unten = -(r + 1) * breit + fuge;
      for (let x = -((r * 2.3) % 4.2); x < B; x += 4.2) {
        const a = Math.max(0, x) + fuge, b = Math.min(B, x + 4.2) - fuge;
        if (b - a > 0.2) k.blatt([[a, unten], [b, unten], [b, oben], [a, oben]], { farbe: toene[Math.floor(z() * 4)]!, muster: 'dielen', linie: 0.5, linienfarbe: FARBE.holzTief });
      }
    }
  });
  const saum = (x: number, zz: number, dreh: number, halb: number): void => k.bei(amBoden(x, 0.012, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.4, FARBE.loch, 0.3, 0.3));
  saum(B / 2, T - 0.4, 0, B / 2);
  saum(0.4, T / 2, -Math.PI / 2, T / 2);
  saum(B - 0.4, T / 2, Math.PI / 2, T / 2);
  // Kontaktschatten des Kartons auf dem Tisch.
  const aussen = (x: number, zz: number, dreh: number, halb: number): void => k.bei(amBoden(x, -TISCHTIEFE + 0.012, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.9, FARBE.tinte, 0.45, 0.45));
  aussen(B / 2, -WAND - 0.9, 0, B / 2 + WAND);
  aussen(-WAND - 0.9, T / 2, Math.PI / 2, T / 2 + WAND);
  aussen(B + WAND + 0.9, T / 2, -Math.PI / 2, T / 2 + WAND);
  // Wo die Gläser stehen, klebt ein Ring. So weiß man auch ohne Gefangene, wohin das Alien trägt.
  for (const g of GLAESER) k.bei(amBoden(g.x, 0.014, g.z), () => {
    const teile = 20, a = g.r + 0.02, b = g.r + 0.2;
    k.blatt(kreis(b, teile), { farbe: FARBE.pflaume, muster: 'stift', linie: 1 }, [kreis(a, teile)]);
    for (let i = 0; i < 10; i++) {
      const w = (i / 10) * 2 * Math.PI;
      k.linie([Math.cos(w) * a, Math.sin(w) * a, 0.006], [Math.cos(w) * b, Math.sin(w) * b, 0.006], 2.4, FARBE.creme);
    }
  });
}

/** Tapete je Ebene, in Bahnen: jede oben etwas anders abgeschnitten, darüber schaut Pappe heraus. */
function tapete(k: Bastler, l: number, z: Zufall, baender: readonly (readonly [Muster, number, number])[], x0 = 0): void {
  for (const [muster, unten, hoehe] of baender) {
    const bahnen = Math.max(1, Math.round((l - x0) / 3)), b = (l - x0) / bahnen;
    for (let i = 0; i < bahnen; i++) {
      const a = x0 + i * b, h = unten + hoehe - 0.05 - z() * 0.12;
      k.blatt([[a, unten], [a + b, unten], [a + b, h + (z() - 0.5) * 0.06], [a, h]], { muster, linie: 0.5, linienfarbe: FARBE.pappeTief }, [], 0.012);
    }
  }
}
const TAPETE = [['wohnen', 0, EBENE.e1], ['kueche', EBENE.e1, 2.5], ['schlafen', EBENE.e2, 2.2]] as const;

/** Farbstreifen in der Höhe jeder Ebene: Auch wo keine Plattform hängt, sieht man, wie hoch man schon ist. */
function hoehenstreifen(k: Bastler, l: number): void {
  for (const [y, farbe] of [[EBENE.e1, EBENENFARBE.e1.band], [EBENE.e2, EBENENFARBE.e2.band]] as const) {
    k.blatt([[0, y - 0.13], [l, y - 0.13], [l, y + 0.03], [0, y + 0.03]], { farbe, muster: 'stift', linie: 0.7 }, [], 0.022);
  }
  k.bei(lage(l / 2, 0, 0.035), () => k.quader(l, 0.16, 0.05, LEISTE));
  // Unter jeder Ebene ist die Wand dunkler; von unten sieht man daran, wo man geschützt ist.
  k.bei(lage(l / 2, 0.5, 0.03), () => k.fleck(FLECK.kante, l / 2, 0.5, FARBE.loch, 0.28, 0.28));
}

function bild(k: Bastler, x: number, y: number, b: number, h: number, muster: Muster, dreh: number): void {
  k.bei(lage(x, y, 0.03, 0, 0, dreh), () => {
    k.blatt([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]], { muster, linie: 1 }, [], 0.004);
    k.streifen(-b / 2, h / 2, 0.34, 0.14, 0.75);
    k.streifen(b / 2, h / 2, 0.34, 0.14, -0.75);
  });
}

/** Wand in Wandmaßen: Innenseite bei z = 0 mit Blick nach +z, Außenseite bei −WAND. Umriss wie im alten Haus. */
function wand(k: Bastler, l: number, z: Zufall): void {
  k.platte([[-WAND, -TISCHTIEFE], [l + WAND, -TISCHTIEFE], [l + WAND, H], [-WAND, H]], WAND, PAPPE_INNEN, PAPPE, SCHNITTKANTE);
  tapete(k, l, z, TAPETE);
  hoehenstreifen(k, l);
}

const HINTEN = lage(0, 0, 0), LINKS = lage(0, 0, T, Math.PI / 2), RECHTS = lage(B, 0, 0, -Math.PI / 2);

function waende(k: Bastler, z: Zufall): void {
  const y1 = EBENE.e1 - PLATTE, y2 = EBENE.e2 - PLATTE;
  k.bei(HINTEN, () => {
    wand(k, B, z);
    for (const x of [1.2, 4.6, 8.2, 12, 15.8, 19.4, 22.8]) konsole(k, x, y1, 1.9, 0.95);
    for (const x of [1.2, 4.2, 10.6, 13.4, 19.8, 22.8]) konsole(k, x, y2, 1.7, 0.85);
    bild(k, 8.6, 6.2, 1.5, 1.6, 'wirDrei', 0.05);
    bild(k, 15.4, 6.2, 1.4, 1.4, 'herz', -0.06);
    bild(k, 16.1, 3.75, 1.3, 1.3, 'heftseite', 0.04);
    k.streifen(0.1, 6.4, 1.1, 0.3, 0.05, 0.03); k.streifen(23.8, 6.1, 1.1, 0.3, -0.07, 0.03);
    // Außen: über die Ecken geklebt, und ein Etikett, das sagt, was der Karton einmal war.
    k.bei(lage(B, 0, -WAND, Math.PI), () => {
      k.streifen(0.1, 5, 2.6, 0.5, 0.04); k.streifen(23.8, 2.2, 2.8, 0.5, -0.05);
      schuh(k, 12, 3.6);
    });
  });
  k.bei(LINKS, () => {
    wand(k, T, z);
    // Wandmaß x zählt hier von vorn nach hinten. Bei x = 6 (z = 6) sitzt eine Klappe, dort bleibt frei.
    for (const x of [3.6, 8.2]) konsole(k, x, y1, 1.5, 0.8);
    konsole(k, 9.6, y2, 1.7, 0.85);
    bild(k, 1.5, 3.6, 1.5, 1.5, 'herz', 0.05);
    k.streifen(0.2, 5.6, 1.2, 0.34, 0.5, 0.03);
    k.bei(lage(T, 0, -WAND, Math.PI), () => { k.streifen(0.1, 5.6, 2.4, 0.5, -0.05); k.streifen(11.8, 3, 2.4, 0.5, 0.05); schuh(k, 6, 4); });
  });
  k.bei(RECHTS, () => {
    wand(k, T, z);
    for (const x of [3.8, 8.4]) konsole(k, x, y1, 1.5, 0.8);
    konsole(k, 2.4, y2, 1.7, 0.85);
    bild(k, 10.5, 3.6, 1.5, 1.6, 'wirDrei', -0.05);
    k.streifen(11.8, 5.6, 1.2, 0.34, -0.5, 0.03);
    k.bei(lage(T, 0, -WAND, Math.PI), () => { k.streifen(0.1, 3.4, 2.4, 0.5, 0.05); k.streifen(11.8, 5.4, 2.4, 0.5, -0.04); schuh(k, 6, 4); });
  });
}

/** Ein Turnschuh als Buntstiftzeichnung, dazu drei Kästchen für die Größe. */
function schuh(k: Bastler, x: number, y: number): void {
  k.bei(lage(x, y, 0.01), () => {
    k.blatt([[-2.2, -1.3], [2.2, -1.3], [2.2, 1.3], [-2.2, 1.3]], { farbe: FARBE.creme, muster: 'papier', linie: 1.2 });
    k.zug([[-1.5, 0.75], [-1.5, -0.35], [1.6, -0.35], [1.62, -0.05], [0.75, 0.15], [0.1, 0.75], [-0.35, 0.72], [-0.8, 0.5], [-1.5, 0.75]], FARBE.terrakotta, 3.4, 0.01);
    k.zug([[-1.55, -0.52], [1.65, -0.52]], FARBE.tinte, 5, 0.01);
    for (let i = 0; i < 3; i++) k.zug([[0.02 + i * 0.22, 0.6 - i * 0.18], [0.22 + i * 0.22, 0.72 - i * 0.18]], FARBE.tinte, 3, 0.01);
  });
}

/**
 * Vorderwand in Wandmaßen: ein Rahmen aus Pappe, dazwischen Folie. Die Folie selbst ist nur ein Glanz, denn
 * echte Durchsicht kostete einen vierten Zeichenaufruf.
 */
function schaufenster(k: Bastler, z: Zufall): void {
  const unten = 0.45, oben = 6.9, felder = [[0.3, 7.88], [8.12, 15.88], [16.12, 23.7]] as const;
  const loecher = felder.map(([a, b]) => schnitt(a, unten, b, oben, z, 0.03));
  k.platte([[-WAND, -TISCHTIEFE], [B + WAND, -TISCHTIEFE], [B + WAND, H], [-WAND, H]], WAND, PAPPE_INNEN, PAPPE, SCHNITTKANTE, loecher);
  k.bei(lage(B / 2, 0, 0.035), () => k.quader(B, 0.16, 0.05, LEISTE));
  for (const [a, b] of felder) {
    for (const [x, y, w] of [[a, unten, -0.75], [b, unten, 0.75], [a, oben, 0.75], [b, oben, -0.75]] as const) k.streifen(x, y, 0.8, 0.24, w, 0.02);
    const m = (a + b) / 2;
    for (const [x, breit, kraft] of [[m - 1.6, 0.34, 0.2], [m - 0.7, 0.14, 0.16], [m + 2.3, 0.22, 0.14]] as const) {
      k.bei(lage(x, (unten + oben) / 2, -WAND / 2), () => k.fleck(FLECK.schein, breit, 2.9, '#ffffff', kraft, kraft, 0.9));
    }
  }
}

/** Vorderer Sims aus Pappe, für die Menschen. */
function simsVorn(k: Bastler): void {
  const y = EBENE.rand, f: Flaeche = { x0: SIMS, x1: B - SIMS, z0: T - SIMS, z1: T };
  k.bei(amBoden(0, y, 0), () => k.platte(alsUmriss(f), PLATTE, { farbe: EBENENFARBE.rand.flaeche, muster: 'stift', linie: 1 }, UNTERSEITE, SCHNITTKANTE));
  karoreihe(k, f.x0, T - 0.4, f.x1, T, y);
  griffband(k, [f.x0, f.z0], [f.x1, f.z0], y, 0, -1, EBENENFARBE.rand.band);
}
/** Derselbe Sims als Folie, für das Alien: Man sieht, wo jemand darauf steht, und trotzdem den Boden darunter. */
function simsFolie(k: Bastler): void {
  const y = EBENE.rand, a = SIMS, b = B - SIMS, vorn = T, hinten = T - SIMS;
  k.bei(amBoden(0, y, 0), () => {
    // Gestrichelt und dünn: Ein durchgehender Strich zerschnitte dem Alien das Bild genau dort, wo der Zug fährt.
    const teile = 30, schritt = (b - a) / teile;
    for (let i = 0; i < teile; i++) for (const zz of [vorn, hinten]) k.zug([[a + (i + 0.22) * schritt, -zz], [a + (i + 0.78) * schritt, -zz]], EBENENFARBE.rand.band, 1.8, 0);
  });
}

// ---------------------------------------------------------------- Arena

export type Ansicht = 'alien' | 'mensch';
export interface Arenamodell extends Modell {
  /** Aus wessen Augen man zuschaut. Der erste Aufruf stellt sofort, jeder weitere klappt sichtbar um. */
  ansicht: (rolle: Ansicht) => void;
}
export interface Arenabauart extends Bauart {
  /** Andere Orte oder Maße als `KLETTERMOEBEL`, zum Beispiel die des Kerns. */
  moebel?: readonly Klettermoebel[];
}

/** Sekunden, bis die Vorderwand liegt oder steht. */
const KLAPPZEIT = 0.6;

export function baueArena({ guete, moebel: plaetze = KLETTERMOEBEL }: Arenabauart): Arenamodell {
  const ecken = guete === 'hoch' ? 18 : 10, z = wuerfel(11), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'arena';
  const fest = k.gelenk('fest'), vorn = k.gelenk('vorn'), pappe = k.gelenk('simsVorn'), folie = k.gelenk('simsFolie');
  k.an(fest, () => {
    boden(k, z);
    waende(k, z);
    ebeneEins(k);
    ebeneZwei(k);
    sims(k);
    for (const x of [0.2, B - 0.2]) for (const zz of [0.2, T - 0.2]) faehnchen(k, x, zz);
    for (const w of KLETTERWEGE) {
      if (w.art === 'leiter') leiter(k, w); else netz(k, w, z);
      // Auf dem schmalen Steg vor der oberen Leiter liegt der Zettel daneben, sonst ragte er über die Kante.
      const oben = w.von > 0, weit = w.art === 'netz' ? 1.75 : 1.05;
      zettel(k, oben ? w.x - 1.1 : w.x + Math.sin(w.dreh) * weit, w.von, oben ? 1.75 : w.z + Math.cos(w.dreh) * weit, oben ? -Math.PI / 2 : w.dreh, z);
    }
    plaetze.forEach((m, i) => moebel(k, m, ecken, i));
  });
  k.an(vorn, () => schaufenster(k, z));
  k.an(pappe, () => simsVorn(k));
  k.an(folie, () => simsFolie(k));
  const { uniformen, entsorgen } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.6 : 0);

  let rolle: Ansicht | null = null, klapp = 0, ziel = 0;
  const dreh = new Matrix4(), weg = new Matrix4();
  function stelle(): void {
    // Weicher Anlauf und Auslauf; das Scharnier ist die Unterkante außen, die Pappe legt sich auf den Tisch.
    const t = klapp * klapp * (3 - 2 * klapp);
    vorn.matrix.makeRotationY(Math.PI).setPosition(B, -TISCHTIEFE, T)
      .multiply(weg.makeTranslation(0, 0, -WAND)).multiply(dreh.makeRotationX((-t * Math.PI) / 2)).multiply(weg.makeTranslation(0, TISCHTIEFE, WAND));
    if (t > 0.5) { pappe.matrix.makeScale(0, 0, 0); folie.matrix.identity(); } else { pappe.matrix.identity(); folie.matrix.makeScale(0, 0, 0); }
  }
  stelle();
  return {
    gruppe,
    ansicht(neu) {
      if (neu === rolle) return;
      ziel = neu === 'alien' ? 1 : 0;
      if (rolle === null) { klapp = ziel; stelle(); }
      rolle = neu;
    },
    aktualisieren(dt) {
      uniformen.uZeit.value += dt;
      if (klapp === ziel) return;
      klapp = klemme(klapp + (Math.sign(ziel - klapp) * dt) / KLAPPZEIT);
      stelle();
    },
    entsorgen,
  };
}

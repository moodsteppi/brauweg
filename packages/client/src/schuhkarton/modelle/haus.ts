/**
 * Das Puppenhaus: ein Schuhkarton, den ein Alien liebevoll eingerichtet hat. Pappe mit sichtbarer Welle,
 * Papiertapete, die oben nicht ganz reicht, Klebeband über jeder Naht und eine Tür, die nur gemalt ist.
 *
 * Ursprung: linke hintere Ecke von Zimmer 1 auf Tischhöhe, der Boden innen liegt auf 0,2.
 *
 * Hineinsehen: Steht die Kamera außerhalb und über der Wandhöhe, klappt die Wand zu ihr hin auf den
 * Tisch, wie die Lasche eines Kartons. Das Haus merkt es selbst an der Kamera, die es zeichnet; niemand
 * muss es ansagen, und es gilt auch, wenn das Alien das Haus dreht. Wer innen oder auf dem Tisch steht,
 * ist tiefer und sieht die Wand stehen. Eine Ausnahme: Rennt ein Mensch draußen dicht am Haus, sitzt
 * seine Kamera noch darin; dann hebt sich die Wand zwischen beiden ab, sonst sähe er nur Tapete.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr. Dazu je Zimmer ein
 * Punktlicht ohne Schatten; es ist immer da, weil three sonst beim Einschalten alle Stoffe neu übersetzt.
 */
import { Group, Matrix4, PointLight, Vector3, type Bone, type Camera } from 'three';

import {
  amBoden, Bastler, FARBE, FLECK, klemme, lage, mische, schnitt, wuerfel, type Anstrich, type Guete, type Muster, type P2,
} from './stil-haus';

export type { Guete } from './stil-haus';
export type Zimmer = 1 | 2 | 3;
export type Wand = 'vorn' | 'links' | 'rechts';

export interface Haus {
  gruppe: Group;
  /** So viele Zimmer stehen offen, von links gezählt. Vor dem ersten Bild sofort, danach wächst es sichtbar. */
  zimmerZeigen: (zimmer: Zimmer) => void;
  /** 0 = steht, 1 = ganz abgehoben. */
  wandHeben: (wand: Wand, anteil: number) => void;
  /** 0 = Nacht, 1 = Tag. */
  tageslicht: (anteil: number) => void;
  /** −1 bis 1, Neigung nach links oder rechts. */
  kippen: (neigung: number) => void;
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
  /** Zugabe zum Vertrag, freiwillig: das lose Brett im Boden; 0 = liegt, 1 = beiseite, das Loch ist offen. */
  brettLoesen: (zimmer: Zimmer, anteil: number) => void;
}

// Dieselben Maße wie HAUS in @brauweg/schuhkarton-kern/haus.
const B = 6, T = 5, H = 3, W = 0.15, BODEN = 0.2, OBEN = BODEN + H;
const TUER = { von: 1.9, bis: 3.1, h: 2.1 } as const;
const REIHEN = 9, DIELE = T / REIHEN;

/** Mitte und Grundfläche der losen Bretter. Dort liegt der Tunnel, wenn die Regel dieselben Zahlen nimmt. */
export const BODENBRETTER: readonly { zimmer: Zimmer; x: number; z: number; b: number; t: number }[] = [
  { zimmer: 1, x: 4.5, z: 4.5 * DIELE, b: 1.2, t: DIELE },
  { zimmer: 2, x: 7.7, z: 4.5 * DIELE, b: 1.2, t: DIELE },
  { zimmer: 3, x: 14.3, z: 5.5 * DIELE, b: 1.2, t: DIELE },
];

/** Dauer des Wachsens in Sekunden; ein zweites Zimmer im selben Zug beginnt etwas später. Zusammen unter 1,5. */
const WACHSEN = 1.2, VERSATZ = 0.15;
/** Neigung bei vollem Kippen, dieselbe wie in kipplage.ts des Grundgerüsts. */
const KIPPWINKEL = 0.12;
const WARM = '#ffb566';
/** Kamerahöhen: Im Zimmer schaut man aus 1,75, auf dem Tisch aus 3, darüber ist es das Alien. */
const AUGE_TISCH = 2.5, AUGE_ALIEN = OBEN + 0.9;
/** So weit vor der Tischkamera steht der Mensch, dem sie folgt. */
const FOLGT = 5.5;

const TAPETE: readonly Muster[] = ['wohnen', 'schlafen', 'kueche'];
const PAPPE: Anstrich = { farbe: FARBE.pappe, muster: 'pappe', linie: 1 };
const PAPPE_INNEN: Anstrich = { farbe: FARBE.pappeHell, muster: 'pappe', linie: 1 };
const SCHNITTKANTE: Anstrich = { muster: 'welle', linie: 0.8 };
const LEISTE: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 0.7 };

interface Fenster { x0: number; y0: number; x1: number; y1: number }
type Platz = 'hinten' | 'vorn';
/** Fenster in Wandmaßen: x läuft von innen gesehen nach rechts, y ab Tischhöhe. */
const FENSTER: Record<Platz, readonly Fenster[]> = {
  hinten: [{ x0: 2.2, y0: 1.25, x1: 3.7, y1: 2.45 }, { x0: 3.1, y0: 1.25, x1: 4.5, y1: 2.45 }, { x0: 2.4, y0: 1.45, x1: 3.7, y1: 2.5 }],
  vorn: [{ x0: 3.2, y0: 1.2, x1: 4.9, y1: 2.4 }, { x0: 2.2, y0: 1.2, x1: 3.9, y1: 2.4 }, { x0: 1.3, y0: 1.2, x1: 3, y1: 2.4 }],
};
/** Wandlampen, ebenso in Maßen der Rückwand. */
const LAMPEN: readonly P2[] = [[0.85, 1.42], [1.05, 1.42], [5.2, 1.42]];

const daempfe = (von: number, nach: number, dt: number, tempo: number): number => von + (nach - von) * (1 - Math.exp(-dt * tempo));
const phase = (p: number, a: number, b: number): number => klemme((p - a) / (b - a));
const sanft = (t: number): number => 1 - (1 - t) ** 3;
/** Schwingt über und kommt zurück: Pappe federt. */
const federn = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);

// ---------------------------------------------------------------- Bauteile

/** Tapete aus drei Bahnen: Jede ist oben ein wenig anders abgeschnitten, darüber schaut Pappe heraus. */
function tapete(k: Bastler, muster: Muster, x0: number, x1: number, loch: readonly (readonly P2[])[], z: () => number, tuer = false): void {
  const bahnen = 3, l = (x1 - x0) / bahnen, oben: P2[] = [], naehte: [P2, P2][] = [];
  for (let i = 0; i < bahnen; i++) {
    const h = OBEN - 0.1 - z() * 0.16;
    oben.push([x0 + i * l, h], [x0 + (i + 1) * l, h + (z() - 0.5) * 0.07]);
    if (i > 0) naehte.push([[x0 + i * l, BODEN], [x0 + i * l, h]]);
  }
  const rand = 0.05;
  const unten: P2[] = tuer
    ? [
        [x0, BODEN], [TUER.von - rand, BODEN], [TUER.von - rand, BODEN + TUER.h + rand],
        [TUER.bis + rand, BODEN + TUER.h + rand], [TUER.bis + rand, BODEN], [x1, BODEN],
      ]
    : [[x0, BODEN], [x1, BODEN]];
  k.blatt([...unten, ...oben.reverse()], { muster, linie: 0.6, linienfarbe: FARBE.pappeTief }, loch, 0.012);
  // Nähte nur neben dem Loch, sonst stünde ein Strich in der Luft.
  for (const [a, b] of naehte) {
    const f = loch[0];
    const quert = f && a[0] > Math.min(...f.map((p) => p[0])) && a[0] < Math.max(...f.map((p) => p[0]));
    const imWeg = quert
      ? [Math.min(...f.map((p) => p[1])), Math.max(...f.map((p) => p[1]))]
      : tuer && a[0] > TUER.von && a[0] < TUER.bis ? [BODEN, BODEN + TUER.h + rand] : null;
    if (imWeg) {
      if (imWeg[0]! > a[1]) k.zug([a, [a[0], imWeg[0]!]], FARBE.pappeTief, 0.45, 0.013);
      k.zug([[a[0], imWeg[1]!], b], FARBE.pappeTief, 0.45, 0.013);
    } else k.zug([a, b], FARBE.pappeTief, 0.45, 0.013);
  }
}

function fensterkreuz(k: Bastler, f: Fenster, z: () => number): void {
  const mx = (f.x0 + f.x1) / 2, my = (f.y0 + f.y1) / 2, b = f.x1 - f.x0, h = f.y1 - f.y0;
  const stab = (x: number, y: number, l: number, senkrecht: boolean, tief: number, dick: number): void => {
    const dreh = (senkrecht ? Math.PI / 2 : 0) + (z() - 0.5) * 0.035;
    k.bei(lage(x, y, -W / 2, 0, 0, dreh), () => k.bei(lage(0, -dick / 2, 0), () => k.quader(l, dick, tief, LEISTE, 0.006, z)));
  };
  // Rahmen aus Eisstielen, innen wie außen eine Nasenlänge vor der Wand.
  stab(mx, f.y0 - 0.02, b + 0.24, false, W + 0.12, 0.11);
  stab(mx, f.y1 + 0.02, b + 0.2, false, W + 0.1, 0.1);
  stab(f.x0 - 0.02, my, h + 0.1, true, W + 0.08, 0.1);
  stab(f.x1 + 0.02, my, h + 0.1, true, W + 0.08, 0.1);
  stab(mx, my, b, false, 0.05, 0.06);
  stab(mx, my, h, true, 0.05, 0.06);
}

/** Außenwand in Wandmaßen: Innenseite bei z = 0 mit Blick nach +z, Außenseite bei −W. */
function aussenwand(k: Bastler, x0: number, x1: number, z: () => number, muster: Muster | null, f?: Fenster): void {
  const loch = f ? [schnitt(f.x0, f.y0, f.x1, f.y1, z, 0.025)] : [];
  k.platte([[x0, 0], [x1, 0], [x1, OBEN], [x0, OBEN]], W, PAPPE_INNEN, PAPPE, SCHNITTKANTE, loch);
  if (muster) tapete(k, muster, x0, x1, loch, z);
  if (f) fensterkreuz(k, f, z);
}

function fussleiste(k: Bastler, von: number, bis: number, z: () => number): void {
  k.bei(lage((von + bis) / 2, BODEN, 0.035), () => k.quader(bis - von, 0.13, 0.045, LEISTE, 0.008, z));
}

/** Dunkler Saum, wo Wand und Boden sich treffen: Am Handy gibt es keine Schattenkarte, die das täte. */
function wandsaum(k: Bastler, mitte: number, halb: number): void {
  k.bei(lage(mitte, BODEN + 0.45, 0.02), () => k.fleck(FLECK.kante, halb, 0.45, FARBE.loch, 0.26, 0.34));
}

function bild(k: Bastler, x: number, y: number, b: number, h: number, muster: Muster, dreh: number): void {
  k.bei(lage(x, y, 0.02, 0, 0, dreh), () => {
    k.blatt([[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]], { muster, linie: 0.8 }, [], 0.004);
    k.streifen(-b / 2, h / 2, 0.24, 0.1, 0.75);
    k.streifen(b / 2, h / 2, 0.24, 0.1, -0.75);
  });
}

/** Nachttischlampe auf einer Streichholzschachtel: Knopf als Fuß, Stecknadel als Stiel, Schirm aus Papier. */
function wandlampe(k: Bastler, x: number, y: number, ecken: number, schirm: string): void {
  k.bei(lage(x, y, 0.2), () => {
    k.quader(0.62, 0.14, 0.36, { farbe: FARBE.blaugrau, muster: 'stift' });
    k.bei(lage(0, 0.02, 0.182), () => k.blatt([[-0.26, 0], [0.26, 0], [0.26, 0.1], [-0.26, 0.1]], { farbe: FARBE.creme, linie: 0.5 }));
    k.bei(lage(0, 0.14, 0), () => {
      k.drehkoerper([[0, 0], [0.13, 0], [0.13, 0.04], [0, 0.04]], ecken, { farbe: FARBE.pflaume, linie: 0.7 });
      k.drehkoerper([[0.018, 0.04], [0.018, 0.3]], 6, { farbe: FARBE.tinte, linie: 0 });
      k.drehkoerper([[0, 0.22], [0.2, 0.22], [0.12, 0.5], [0, 0.5]], ecken, { farbe: schirm, muster: 'papier', licht: [0.12, 1.15] });
    });
  });
  k.bei(lage(x, y + 0.45, 0.035), () => k.fleck(FLECK.schein, 1.5, 1.4, WARM, 0, 0.5));
}

/** Lichterkette aus Stecknadelköpfen, nachts das Nächste, was die Menschen sehen. */
function lichterkette(k: Bastler, von: number, bis: number, y: number, boegen: number): void {
  const punkte: P2[] = [];
  for (let i = 0; i <= boegen * 4; i++) {
    const t = i / (boegen * 4);
    punkte.push([mische(von, bis, t), y - Math.abs(Math.sin(t * Math.PI * boegen)) * 0.22]);
  }
  k.zug(punkte, FARBE.tinte, 0.9, 0.04);
  const toene = [FARBE.senf, FARBE.terrakotta, FARBE.lampe];
  for (let i = 1; i < boegen * 2; i++) {
    const [x, h] = punkte[i * 2]!;
    k.bei(lage(x, h - 0.05, 0.06), () => k.kugel(0.055, 6, { farbe: toene[i % 3]!, licht: [0.1, 1.6], linie: 0.5 }));
  }
}

/** Zimmer 1: Bild der drei Bewohner und ein Bücherbrett aus einem Lineal, die Bücher aus gefaltetem Buntpapier. */
function wandWohnen(k: Bastler, z: () => number): void {
  bild(k, 1.62, 2.35, 0.78, 0.86, 'wirDrei', 0.04);
  k.bei(lage(4.85, 2.35, 0.17), () => {
    k.quader(1.5, 0.05, 0.3, { farbe: FARBE.senf, muster: 'stift' });
    for (let s = 0; s < 14; s++) {
      const x = -0.7 + s * 0.108;
      k.linie([x, 0.045, 0.153], [x, s % 5 ? 0.028 : 0.01, 0.153], 0.6);
    }
    const toene = [FARBE.terrakotta, FARBE.pflaume, FARBE.creme, FARBE.blaugrau, FARBE.blattgruen, FARBE.terrakotta];
    let x = -0.62;
    for (const [n, farbe] of toene.entries()) {
      const b = 0.09 + z() * 0.07, h = 0.3 + z() * 0.14;
      // Das letzte lehnt sich an.
      k.bei(lage(x + b / 2, 0.05, 0, 0, 0, n === 5 ? -0.28 : 0), () => k.quader(b, h, 0.22, { farbe, muster: 'stift', linie: 0.8 }));
      x += b + 0.012;
    }
  });
}

/** Zimmer 2: ein Herzbild und ein Mantelknopf als Uhr. */
function wandSchlafen(k: Bastler, ecken: number): void {
  bild(k, 2.2, 2.3, 0.66, 0.66, 'herz', -0.06);
  k.bei(lage(5.25, 2.3, 0.02, 0, Math.PI / 2), () => {
    k.drehkoerper([[0, 0], [0.36, 0], [0.36, 0.05], [0.27, 0.07], [0.27, 0.04], [0, 0.04]], ecken + 6, { farbe: FARBE.terrakotta, linie: 0.9 });
  });
  k.bei(lage(5.25, 2.3, 0.075), () => {
    k.zug([[0, 0], [0.02, 0.18]], FARBE.creme, 2.2);
    k.zug([[0, 0], [0.12, -0.05]], FARBE.creme, 2.2);
    for (let s = 0; s < 4; s++) {
      const w = (s * Math.PI) / 2;
      k.bogen(Math.cos(w) * 0.2, Math.sin(w) * 0.2, 0.012, FARBE.creme, 1.2, 0, 7, 4);
    }
  });
}

/** Zimmer 3: Küchenzeile aus Karton, flach, damit niemand dagegenläuft, und eine Werkzeugwand. */
function wandKueche(k: Bastler, z: () => number): void {
  k.bei(lage(1.9, BODEN, 0.06), () => k.quader(1.9, 0.95, 0.09, { farbe: FARBE.blaugrau, muster: 'stift' }));
  k.bei(lage(1.9, BODEN + 0.95, 0.075), () => k.quader(2, 0.06, 0.13, { farbe: FARBE.holz, muster: 'dielen' }));
  k.bei(lage(0.75, BODEN, 0.112), () => {
    k.blatt([[0.32, 0.1], [1.08, 0.1], [1.08, 0.62], [0.32, 0.62]], { farbe: FARBE.tinte, linie: 0.7, licht: [0, 0.05] });
    k.blatt([[0.42, 0.18], [0.98, 0.18], [0.98, 0.5], [0.42, 0.5]], { farbe: FARBE.terrakotta, muster: 'stift', licht: [0, 0.5] }, [], 0.004);
    k.zug([[0.42, 0.56], [0.98, 0.56]], FARBE.creme, 2);
    for (const [n, farbe] of [FARBE.senf, FARBE.creme, FARBE.terrakotta].entries()) {
      const knopf = Array.from({ length: 10 }, (_, w): P2 => [Math.cos(w * 0.628) * 0.07, Math.sin(w * 0.628) * 0.07]);
      k.bei(lage(0.45 + n * 0.25, 0.79, 0.004), () => k.blatt(knopf, { farbe, linie: 0.7 }));
    }
    for (const [a, b] of [[1.24, 1.62], [1.66, 2.02]] as const) k.zug([[a, 0.1], [a, 0.84], [b, 0.84], [b, 0.1]], FARBE.creme, 1.4, 0, true);
    k.bogen(1.56, 0.5, 0.025, FARBE.senf, 2, 0, 7, 6);
    k.bogen(1.73, 0.5, 0.025, FARBE.senf, 2, 0, 7, 6);
  });
  // Werkzeugwand: Hammer, Säge und Schraubendreher hängen, wo Menschen nicht hinkommen.
  k.bei(lage(4.38, 1.7, 0.02), () => {
    k.blatt(schnitt(-0.5, -0.35, 0.5, 0.75, z, 0.02), { farbe: FARBE.pappeTief, muster: 'pappe', linie: 0.9 });
    const teil = (umriss: readonly P2[], farbe: string, tief = 0.012): void => k.blatt(umriss, { farbe, muster: 'stift', linie: 0.9 }, [], tief);
    teil([[-0.33, -0.2], [-0.25, -0.2], [-0.25, 0.42], [-0.33, 0.42]], FARBE.holz);
    teil([[-0.44, 0.38], [-0.18, 0.38], [-0.12, 0.44], [-0.18, 0.54], [-0.44, 0.54]], FARBE.blaugrau, 0.016);
    // Sägeblatt mit Zähnen links, der Griff oben.
    const zaehne = Array.from({ length: 9 }, (_, i): P2 => [i % 2 ? -0.06 : -0.01, 0.3 - i * 0.065]);
    teil([[0.02, -0.26], [0.09, -0.26], [0.14, 0.34], [-0.03, 0.34], ...zaehne], FARBE.creme);
    teil([[-0.05, 0.32], [0.16, 0.32], [0.18, 0.56], [-0.03, 0.56]], FARBE.terrakotta, 0.016);
    teil([[0.32, -0.22], [0.35, -0.22], [0.35, 0.2], [0.32, 0.2]], FARBE.creme);
    teil([[0.27, 0.18], [0.4, 0.18], [0.42, 0.5], [0.25, 0.5]], FARBE.senf, 0.016);
    k.streifen(-0.46, 0.72, 0.26, 0.1, 0.7);
    k.streifen(0.46, 0.72, 0.26, 0.1, -0.7);
  });
}

function herz(k: Bastler, x: number, y: number, r: number): void {
  const punkte = Array.from({ length: 17 }, (_, n): P2 => {
    const w = (n / 16) * Math.PI * 2;
    return [x + r * Math.sin(w) ** 3, y + r * (0.81 * Math.cos(w) - 0.31 * Math.cos(2 * w) - 0.12 * Math.cos(3 * w))];
  });
  k.zug(punkte, FARBE.terrakotta, 2.4);
}

/** Buntstift auf der Außenseite der Vorderwand, je Zimmer etwas anderes. Zeichenebene von außen gesehen. */
function aussenzeichnung(k: Bastler, i: number, z: () => number): void {
  if (i === 0) {
    // Sonne, Wiese und unter dem Fenster drei Strichmenschen in ihren Farben.
    k.bogen(5.1, 2.6, 0.26, FARBE.senf, 2.4);
    for (let s = 0; s < 9; s++) {
      const c = Math.cos(s * 0.7), d = Math.sin(s * 0.7);
      k.zug([[5.1 + c * 0.34, 2.6 + d * 0.34], [5.1 + c * 0.5, 2.6 + d * 0.5]], FARBE.senf, 2.2);
    }
    for (let s = 0; s < 26; s++) {
      const x = 0.2 + s * 0.22;
      k.zug([[x, 0.08], [x + (z() - 0.5) * 0.14, 0.26 + z() * 0.16]], s % 3 ? FARBE.laub : FARBE.laubTief, 2);
    }
    for (const [n, ton] of [FARBE.blaugrau, FARBE.terrakotta, FARBE.laub].entries()) {
      const x = 1.4 + n * 0.55, y = 0.42;
      k.bogen(x, y + 0.6, 0.1, ton, 2);
      k.zug([[x, y + 0.5], [x, y + 0.2], [x - 0.12, y - 0.06]], ton, 2);
      k.zug([[x, y + 0.2], [x + 0.12, y - 0.06]], ton, 2);
      k.zug([[x - 0.18, y + 0.44], [x, y + 0.34], [x + 0.18, y + 0.44]], ton, 2);
    }
  } else if (i === 1) {
    herz(k, 1.1, 2.3, 0.34); herz(k, 1.75, 1.75, 0.2); herz(k, 4.9, 0.8, 0.28);
    for (const x of [0.6, 1.2, 4.3, 5.4]) {
      k.zug([[x, 0.1], [x + 0.04, 0.62]], FARBE.laubTief, 2.2);
      k.bogen(x + 0.04, 0.74, 0.07, FARBE.senf, 2.2, 0, 7, 8);
      for (let s = 0; s < 5; s++) k.bogen(x + 0.04 + Math.cos(s * 1.257) * 0.14, 0.74 + Math.sin(s * 1.257) * 0.14, 0.07, FARBE.pflaume, 1.8, 0, 7, 7);
    }
  } else {
    // Was auf jeder Lieferkiste steht: oben, und zerbrechlich.
    for (const x of [0.7, 1.2]) k.zug([[x, 0.7], [x, 1.5], [x - 0.17, 1.28], [x, 1.5], [x + 0.17, 1.28]], FARBE.terrakotta, 3);
    k.zug([[0.45, 0.58], [1.45, 0.58]], FARBE.terrakotta, 3);
    k.zug([[5.05, 0.6], [5.55, 0.6]], FARBE.terrakotta, 3);
    k.zug([[5.3, 0.6], [5.3, 1]], FARBE.terrakotta, 3);
    k.zug([[5.02, 1.6], [5.1, 1.15], [5.3, 1], [5.5, 1.15], [5.58, 1.6], [5.02, 1.6]], FARBE.terrakotta, 3);
    k.zug([[5.3, 1.6], [5.22, 1.4], [5.36, 1.32]], FARBE.terrakotta, 2);
  }
}

/** Eine Tür aus Buntpapier. Sie geht nicht auf; das Alien fand trotzdem, dass eine hingehört. */
function gemalteTuer(k: Bastler, x: number, z: () => number): void {
  k.bei(lage(x, BODEN, 0.016), () => {
    k.blatt(schnitt(-0.6, 0, 0.6, 2.05, z, 0.02), { farbe: FARBE.terrakotta, muster: 'stift', linie: 0.9 });
    for (const y of [0.2, 1.12]) k.zug([[-0.4, y], [0.4, y], [0.4, y + 0.72], [-0.4, y + 0.72]], FARBE.creme, 1.6, 0.006, true);
    k.bogen(0.47, 1, 0.045, FARBE.senf, 2.6, 0, 7, 8);
    k.streifen(-0.58, 2, 0.3, 0.12, 0.8);
    k.streifen(0.58, 2, 0.3, 0.12, -0.8);
  });
}

function boden(k: Bastler, i: number, z: () => number, fein: boolean): void {
  k.bei(lage(B / 2, 0, T / 2), () => k.quader(B, BODEN - 0.03, T, { ...PAPPE, linie: 0 }));
  const brett = BODENBRETTER[i]!, bx = brett.x - i * B, reihe = Math.floor(brett.z / DIELE);
  k.bei(amBoden(0, BODEN - 0.012, 0), () => k.blatt([[0, -T], [B, -T], [B, 0], [0, 0]], { farbe: FARBE.loch }));
  k.bei(amBoden(0, BODEN, 0), () => {
    const toene = ['#e3bf88', '#d9b27a', '#e8c894', '#d2a86f'];
    for (let r = 0; r < REIHEN; r++) {
      const fuge = 0.014, oben = -r * DIELE - fuge, unten = -(r + 1) * DIELE + fuge;
      const stoesse = [0, 1.4 + ((r * 1.9) % 3.1), B];
      if (r === reihe) stoesse.splice(0, 3, 0, bx - brett.b / 2, bx + brett.b / 2, B);
      for (let s = 0; s < stoesse.length - 1; s++) {
        // Hier liegt das lose Brett, ein eigenes Teil.
        if (r === reihe && s === 1) continue;
        const a = stoesse[s]! + (s ? fuge : 0), b = stoesse[s + 1]! - fuge;
        k.blatt([[a, unten], [b, unten], [b, oben], [a, oben]], { farbe: toene[Math.floor(z() * 4)]!, muster: 'dielen', linie: 0.5, linienfarbe: FARBE.holzTief });
        for (const nx of [a + 0.1, b - 0.1]) if (nx > 0.2 && nx < B - 0.2) k.bogen(nx, (oben + unten) / 2, 0.016, FARBE.holzTief, 0.8, 0, 7, 4);
      }
    }
  });
  const saum = (x: number, zz: number, dreh: number, halb: number): void =>
    k.bei(amBoden(x, BODEN + 0.006, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.4, FARBE.loch, 0.3, 0.4));
  saum(B / 2, 0.4, Math.PI, B / 2);
  saum(B / 2, T - 0.4, 0, B / 2);
  saum(0.4 + (i ? W / 2 : 0), T / 2, -Math.PI / 2, T / 2);
  saum(B - 0.4, T / 2, Math.PI / 2, T / 2);
  // Kontaktschatten auf dem Tisch vor und hinter dem Karton.
  k.bei(amBoden(B / 2, 0.008, T + W + 0.7, Math.PI), () => k.fleck(FLECK.kante, B / 2, 0.7, FARBE.tinte, 0.42, 0.5));
  k.bei(amBoden(B / 2, 0.008, -W - 0.7), () => k.fleck(FLECK.kante, B / 2, 0.7, FARBE.tinte, 0.42, 0.5));
  // Mondlicht durch das hintere Fenster; tagsüber ohne Schattenkarte ein Rest Sonne.
  const f = FENSTER.hinten[i]!, mx = (f.x0 + f.x1) / 2;
  k.bei(amBoden(mx + 0.35, BODEN + 0.014, 1.75), () => k.fleck(FLECK.fenster, 0.8, 1.15, '#8fb0ff', 0, 0.36, -0.3));
  if (!fein) k.bei(amBoden(mx - 0.5, BODEN + 0.014, 2.9), () => k.fleck(FLECK.fenster, 0.8, 0.95, '#ffe2a8', 0.16, 0, 0.35));
  const [lx] = LAMPEN[i]!;
  k.bei(amBoden(lx, BODEN + 0.018, 1), () => k.fleck(FLECK.schein, 1.7, 1.5, WARM, 0, 0.2));
}

function zwischenwand(k: Bastler, i: number, z: () => number): void {
  const { von, bis } = TUER, th = BODEN + TUER.h;
  const umriss: P2[] = [
    [0, BODEN], [von, BODEN], [von - 0.02, th - 0.12], [von + 0.14, th], [bis - 0.1, th + 0.03], [bis + 0.02, th - 0.1],
    [bis, BODEN], [T, BODEN], [T, OBEN], [0, OBEN],
  ];
  // Seite zum linken Zimmer: Die Zeichenebene schaut nach −x, ihr x läuft nach +z.
  k.bei(lage(-W / 2, 0, 0, -Math.PI / 2), () => {
    k.platte(umriss, W, PAPPE_INNEN, PAPPE_INNEN, SCHNITTKANTE);
    tapete(k, TAPETE[i - 1]!, 0, T, [], z, true);
    fussleiste(k, 0, von - 0.08, z); fussleiste(k, bis + 0.08, T, z);
    wandsaum(k, von / 2, von / 2); wandsaum(k, (bis + T) / 2, (T - bis) / 2);
    tuerband(k);
  });
  k.bei(lage(W / 2, 0, T, Math.PI / 2), () => {
    tapete(k, TAPETE[i]!, 0, T, [], z, true);
    fussleiste(k, 0, T - bis - 0.08, z); fussleiste(k, T - von + 0.08, T, z);
    wandsaum(k, (T - bis) / 2, (T - bis) / 2); wandsaum(k, T - von / 2, von / 2);
    tuerband(k);
  });
}

/** Klebeband rund um die Türöffnung. Sie liegt mittig, deshalb passt es auf beiden Seiten. */
function tuerband(k: Bastler): void {
  const { von, bis } = TUER, th = BODEN + TUER.h;
  k.streifen(von - 0.07, BODEN + 1.05, 2.05, 0.14, Math.PI / 2 + 0.01, 0.03, FARBE.senf);
  k.streifen(bis + 0.07, BODEN + 1.05, 2.05, 0.14, Math.PI / 2 - 0.012, 0.03, FARBE.senf);
  k.streifen((von + bis) / 2, th + 0.09, 1.55, 0.14, 0.015, 0.034, FARBE.senf);
}

/** Ein Hauch zu hell, zu kurz und schief: Wer hinsieht, merkt, dass dieses Brett lose ist. */
function losesBrett(k: Bastler, b: number, t: number): void {
  k.bei(lage(0, -0.004, 0, 0.022, 0, 0.012), () => {
    k.quader(b - 0.07, 0.05, t - 0.05, { farbe: '#f0d3a0', muster: 'dielen', linie: 0.8, linienfarbe: FARBE.loch });
    k.bei(amBoden(0, 0.052, 0), () => {
      k.zug([[-0.45, -0.06], [-0.33, 0.06]], FARBE.terrakotta, 1.6);
      k.zug([[-0.45, 0.06], [-0.33, -0.06]], FARBE.terrakotta, 1.6);
      k.bogen(0.44, 0.1, 0.02, FARBE.tinte, 1, 0, 7, 5);
    });
  });
}

function linkeWand(k: Bastler, z: () => number): void {
  aussenwand(k, -W, T + W, z, null);
  tapete(k, TAPETE[0]!, 0, T, [], z);
  fussleiste(k, 0, T, z);
  wandsaum(k, T / 2, T / 2);
  // Messlatte: Das Alien hält fest, wie seine Menschen wachsen. Sie wachsen nicht.
  k.zug([[2.4, BODEN + 0.05], [2.4, 1.95]], FARBE.tinte, 1.4, 0.02);
  for (let s = 1; s < 9; s++) k.zug([[2.4, BODEN + s * 0.2], [2.4 + (s % 2 ? 0.09 : 0.16), BODEN + s * 0.2]], FARBE.tinte, 1.1, 0.02);
  for (const [n, ton] of [FARBE.blaugrau, FARBE.terrakotta, FARBE.laubTief].entries()) {
    for (let s = 0; s < 3; s++) k.zug([[2.62 + n * 0.22, BODEN + 1.08 + s * 0.012], [2.8 + n * 0.22, BODEN + 1.1 + s * 0.012]], ton, 1.7, 0.02);
  }
  k.bei(lage(T, 0, -W, Math.PI), () => {
    k.streifen(0.15, 2.5, 0.9, 0.3, 0.06); k.streifen(4.8, 1.2, 1, 0.3, -0.1);
    k.bogen(2.5, 1.7, 0.5, FARBE.blaugrau, 2.4); k.bogen(2.5, 1.7, 0.36, FARBE.blaugrau, 2); k.bogen(2.5, 1.7, 0.2, FARBE.blaugrau, 2, 0, 7, 9);
  });
  k.bei(amBoden(T / 2, 0.008, -W - 0.7), () => k.fleck(FLECK.kante, T / 2 + W, 0.7, FARBE.tinte, 0.42, 0.5));
}

/** Ihre Tapete ist ein eigenes Teil, weil sie davon abhängt, welches Zimmer gerade das letzte ist. */
function rechteWand(k: Bastler, z: () => number): void {
  aussenwand(k, -W, T + W, z, null);
  fussleiste(k, 0, T, z);
  wandsaum(k, T / 2, T / 2);
  k.bei(lage(T, 0, -W, Math.PI), () => {
    k.streifen(0.15, 2.2, 0.9, 0.3, -0.06); k.streifen(4.8, 2.6, 1, 0.3, 0.08);
    for (const x of [2.1, 2.9]) k.zug([[x, 1], [x, 2.1], [x - 0.24, 1.8], [x, 2.1], [x + 0.24, 1.8]], FARBE.terrakotta, 3);
    k.zug([[1.7, 0.82], [3.3, 0.82]], FARBE.terrakotta, 3);
  });
  k.bei(amBoden(T / 2, 0.008, -W - 0.7), () => k.fleck(FLECK.kante, T / 2 + W, 0.7, FARBE.tinte, 0.42, 0.5));
}

// ---------------------------------------------------------------- Haus

export function baueHaus({ guete }: { guete: Guete }): Haus {
  const fein = guete === 'hoch', ecken = fein ? 14 : 8, z = wuerfel(7);
  const gruppe = new Group(), innen = new Group();
  gruppe.name = 'haus';
  gruppe.add(innen);
  const k = new Bastler();

  const zimmer = [0, 1, 2].map((i) => {
    const teile = {
      boden: k.gelenk(`boden${i + 1}`), hinten: k.gelenk(`hinten${i + 1}`), zierde: k.gelenk(`zierde${i + 1}`), vorn: k.gelenk(`vorn${i + 1}`),
      brett: k.gelenk(`brett${i + 1}`), teiler: i ? k.gelenk(`teiler${i + 1}`) : null, tapeteRechts: k.gelenk(`tapeteRechts${i + 1}`),
    };
    k.an(teile.boden, () => boden(k, i, z, fein));
    k.an(teile.brett, () => losesBrett(k, BODENBRETTER[i]!.b, BODENBRETTER[i]!.t));
    k.an(teile.hinten, () => {
      aussenwand(k, 0, B, z, TAPETE[i]!, FENSTER.hinten[i]);
      fussleiste(k, i ? W / 2 : 0, B, z);
      wandsaum(k, B / 2, B / 2);
      k.streifen(0.02, 2.5, 0.7, 0.2, 0.05, 0.02);
      k.streifen(5.7, 3.05, 0.5, 0.16, 0.6, 0.02);
      k.bei(lage(B, 0, -W, Math.PI), () => { k.streifen(i < 2 ? 0 : 0.2, 1.7, 2.6, 0.3, Math.PI / 2 + 0.02); k.streifen(3, 0.5, 1.3, 0.24, 0.1); });
    });
    k.an(teile.zierde, () => {
      if (i === 0) wandWohnen(k, z); else if (i === 1) wandSchlafen(k, ecken); else wandKueche(k, z);
      wandlampe(k, ...LAMPEN[i]!, ecken, i === 1 ? FARBE.creme : FARBE.lampe);
    });
    k.an(teile.vorn, () => {
      aussenwand(k, 0, B, z, TAPETE[i]!, FENSTER.vorn[i]);
      fussleiste(k, 0, B, z);
      wandsaum(k, B / 2, B / 2);
      if (i === 0) gemalteTuer(k, 1.4, z);
      lichterkette(k, 0.15, B - 0.15, 2.98, fein ? 5 : 4);
      k.bei(lage(B, 0, -W, Math.PI), () => {
        aussenzeichnung(k, i, z);
        // Außen an derselben Stelle wie innen, von dort gesehen spiegelverkehrt gezählt.
        if (i === 0) gemalteTuer(k, B - 1.4, z);
        // Über die Naht zum linken Nachbarn, und einer quer als Flicken.
        k.streifen(i ? 0 : 0.18, 1.8, 2.5, 0.34, Math.PI / 2 - 0.02);
        k.streifen(i ? 0.05 : 0.3, 2.9, 0.9, 0.26, 0.12);
      });
    });
    if (teile.teiler) k.an(teile.teiler, () => zwischenwand(k, i, z));
    k.an(teile.tapeteRechts, () => tapete(k, TAPETE[i]!, 0, T, [], z));
    return teile;
  });
  const seiten = { links: k.gelenk('links'), rechts: k.gelenk('rechts') };
  k.an(seiten.links, () => linkeWand(k, z));
  k.an(seiten.rechts, () => rechteWand(k, z));

  const { netze, uniformen, entsorgen } = k.fertig(innen, guete);
  const lichter = zimmer.map((_, i) => {
    const l = new PointLight(WARM, 0, 6.5, 1.5), [x, y] = LAMPEN[i]!;
    l.position.set(i * B + x, y + 0.75, 0.75);
    innen.add(l);
    return l;
  });

  // ---- Zustand

  /** Wie weit jedes Zimmer steht, 0 bis 1. Zimmer 1 gibt es immer. */
  const da = [1, 0, 0], ruhe = [0, 0, 0];
  const heben = { vorn: 0, links: 0, rechts: 0 };
  const klapp = { vorn: 0, links: 0, rechts: 0, hinten: 0 };
  const loesen = [0, 0, 0];
  /** Zwischen Kamera und Läufer im Weg; die Zwischenwände heißen nach dem Zimmer rechts davon. */
  const weg = { vorn: 0, hinten: 0, links: 0, rechts: 0, teiler1: 0, teiler2: 0 };
  /**
   * Steht ein Mensch an der Rückwand, steckt seine Kamera dahinter, und ihre Nahebene schneidet die Wand
   * weg, aber nicht, was davor hängt: Lampe und Bücher schwebten sonst groß im Bild.
   */
  let hinterWand = false;
  const auge = new Vector3(), augeAlt = new Vector3(), laeufer = new Vector3();
  let offen: Zimmer = 1, neigung = 0, tag = 1, lebt = false, gesehen = false, ersterBlick = true, neu = true;

  // Wer das Haus zeichnet, verrät, von wo er schaut. Schattenkarten laufen hier nicht durch.
  netze[0]!.onBeforeRender = (_r, _s, kamera: Camera) => {
    auge.setFromMatrixPosition(kamera.matrixWorld);
    gruppe.worldToLocal(auge);
    laeufer.set(0, 0, -FOLGT).applyMatrix4(kamera.matrixWorld);
    gruppe.worldToLocal(laeufer);
    gesehen = true;
  };

  const m1 = new Matrix4(), m2 = new Matrix4(), platz = new Matrix4(), LIEGT = Math.PI / 2;
  /** Wand an ihrem Platz: `winkel` 0 steht, π/2 liegt außen auf dem Tisch; Scharnier ist die Unterkante außen. */
  function stelleWand(b: Bone, ort: Matrix4, winkel: number, hub: number, streckung = 1): void {
    // Liegend sinkt die Pappe in die Matte ein, sonst stünde davor jeder bis zu den Knöcheln in ihr.
    const tiefer = Math.sin(winkel) * 0.1;
    if (hub >= 0.98 || streckung <= 0.001) { b.matrix.makeScale(0, 0, 0); return; }
    b.matrix.copy(ort).multiply(m1.makeTranslation(0, hub * 6 - tiefer, -W - hub * 0.6)).multiply(m1.makeRotationX(-winkel));
    b.matrix.multiply(m2.makeScale(1, streckung, 1)).multiply(m1.makeTranslation(0, 0, W));
  }

  function stelle(): void {
    let links = 0, letztes = 0;
    zimmer.forEach((t, i) => {
      const p = da[i]!, erstes = i === 0;
      // Erst schiebt sich der Boden heraus wie eine Schublade, dann klappen die Laschen hoch, zuletzt fällt das Brett.
      const schub = erstes ? 1 : sanft(phase(p, 0, 0.4));
      if (!erstes) links += B * schub;
      if (p > 0) {
        letztes = i;
        t.boden.matrix.makeTranslation(links, -0.03 * (1 - schub), 0);
      } else t.boden.matrix.makeScale(0, 0, 0);
      const lasche = erstes ? 1 : sanft(phase(p, 0.14, 0.42));
      const steht = (von: number): number => (erstes ? 1 : federn(phase(p, von, von + 0.42)));
      stelleWand(t.hinten, platz.makeTranslation(links, 0, 0), LIEGT * (1 - steht(0.4) * (1 - klapp.hinten)), weg.hinten, lasche);
      if (hinterWand) t.zierde.matrix.makeScale(0, 0, 0); else t.zierde.matrix.copy(t.hinten.matrix);
      const v = klapp.vorn * (1 - klemme(heben.vorn * 2.5));
      stelleWand(t.vorn, platz.makeRotationY(Math.PI).setPosition(links + B, 0, T), LIEGT * (1 - steht(0.48) * (1 - v)), Math.max(heben.vorn, weg.vorn), lasche);
      if (t.teiler) {
        const hoch = federn(phase(p, 0.36, 0.72)), hub = i === 1 ? weg.teiler1 : weg.teiler2;
        if (p > 0.3 && hub < 0.98) t.teiler.matrix.makeTranslation(i * B, hub * 6 - (OBEN + 0.1) * (1 - hoch), 0); else t.teiler.matrix.makeScale(0, 0, 0);
      }
      const b = BODENBRETTER[i]!, fall = erstes ? 1 : phase(p, 0.72, 1), auf = sanft(loesen[i]!);
      if (fall > 0) {
        const y = BODEN + 1.6 * (1 - fall) ** 2 + Math.sin(auf * Math.PI) * 0.25 + auf * 0.06;
        t.brett.matrix.copy(lage(b.x - i * B + links + auf * 0.15, y, b.z + auf * b.t * 1.05, auf * 0.35, (1 - fall) * 0.9));
      } else t.brett.matrix.makeScale(0, 0, 0);
      lichter[i]!.intensity = (1 - tag) * 5 * (erstes ? 1 : phase(p, 0.6, 1));
    });
    platz.makeRotationY(Math.PI / 2).setPosition(0, 0, T);
    stelleWand(seiten.links, platz, LIEGT * klapp.links * (1 - klemme(heben.links * 2.5)), Math.max(heben.links, weg.links));
    platz.makeRotationY(-Math.PI / 2).setPosition(links + B, 0, 0);
    stelleWand(seiten.rechts, platz, LIEGT * klapp.rechts * (1 - klemme(heben.rechts * 2.5)), Math.max(heben.rechts, weg.rechts));
    zimmer.forEach((t, i) => { if (i === letztes) t.tapeteRechts.matrix.copy(seiten.rechts.matrix); else t.tapeteRechts.matrix.makeScale(0, 0, 0); });

    // Um die Mitte der Bodenplatte gedreht und so weit angehoben, dass die tiefe Kante auf dem Tisch bleibt.
    const mitte = (offen * B) / 2, w = -neigung * KIPPWINKEL;
    innen.position.set(mitte - Math.cos(w) * mitte, (Math.abs(Math.sin(w)) - Math.sin(w)) * mitte, 0);
    innen.rotation.z = w;
    uniformen.uTag.value = tag;
    neu = false;
  }

  /** Schneidet die Sicht auf den Läufer die Wand x = `bei` (oder z = `bei`) zwischen `von` und `bis`? */
  function imWeg(achse: 'x' | 'z', bei: number, von: number, bis: number): boolean {
    const a = auge[achse] - bei, b = laeufer[achse] - bei, quer = achse === 'x' ? 'z' : 'x';
    if (a * b >= 0) return false;
    // Mit Rand: Auch eine Wandkante knapp neben ihm nähme die halbe Sicht.
    const ort = mische(auge[quer], laeufer[quer], a / (a - b));
    return ort > von - 0.8 && ort < bis + 0.8;
  }

  /** Führt jeden Wert auf sein Ziel zu; beim Kameraschnitt springt er, sonst sähe man der Wand nach jedem Schnitt zu. */
  function folge<N extends string>(werte: Record<N, number>, soll: Record<N, boolean>, sprung: boolean, dt: number): void {
    for (const n of Object.keys(soll) as N[]) {
      const ziel = soll[n] ? 1 : 0;
      if (werte[n] === ziel) continue;
      const v = sprung ? ziel : daempfe(werte[n], ziel, dt, 7);
      werte[n] = Math.abs(v - ziel) < 0.002 ? ziel : v;
      neu = true;
    }
  }

  /** Welche Wände stehen der zeichnenden Kamera im Weg? */
  function schaue(dt: number): void {
    if (!gesehen) return;
    const breite = offen * B, hoch = auge.y > AUGE_ALIEN, tischblick = !hoch && auge.y > AUGE_TISCH;
    const sprung = ersterBlick || auge.distanceTo(augeAlt) > 5;
    folge(klapp, {
      vorn: hoch && auge.z > T + 0.6, hinten: hoch && auge.z < -0.6,
      links: hoch && auge.x < -0.6, rechts: hoch && auge.x > breite + 0.6,
    }, sprung, dt);
    folge(weg, {
      vorn: tischblick && imWeg('z', T, 0, breite), hinten: tischblick && imWeg('z', 0, 0, breite),
      links: tischblick && imWeg('x', 0, 0, T), rechts: tischblick && imWeg('x', breite, 0, T),
      teiler1: tischblick && imWeg('x', B, 0, T), teiler2: tischblick && imWeg('x', 2 * B, 0, T),
    }, sprung, dt);
    // Etwas vor der Wand: Dort liegt noch alles vor der Nahebene, niemand sieht den Wechsel.
    const dahinter = auge.y < AUGE_TISCH && auge.z < 0.3;
    if (dahinter !== hinterWand) { hinterWand = dahinter; neu = true; }
    augeAlt.copy(auge);
    ersterBlick = false;
  }

  stelle();
  return {
    gruppe,
    zimmerZeigen(n) {
      if (n === offen && lebt) return;
      const vorher = offen;
      offen = n;
      for (let i = 1; i < 3; i++) {
        // Wer später dazukommt, sieht das fertige Haus und nicht noch einmal den Aufbau.
        if (!lebt) da[i] = i < n ? 1 : 0;
        ruhe[i] = i < n ? Math.max(0, i - vorher) * VERSATZ : 0;
      }
      stelle();
    },
    wandHeben(wand, anteil) {
      const a = klemme(anteil);
      if (a !== heben[wand]) { heben[wand] = a; neu = true; }
    },
    tageslicht(anteil) {
      const a = klemme(anteil);
      if (a !== tag) { tag = a; neu = true; }
    },
    kippen(n) {
      const a = klemme(n, -1, 1);
      if (a !== neigung) { neigung = a; neu = true; }
    },
    brettLoesen(n, anteil) {
      const a = klemme(anteil);
      if (a !== loesen[n - 1]) { loesen[n - 1] = a; neu = true; }
    },
    aktualisieren(dt) {
      lebt = true;
      uniformen.uZeit.value += dt;
      for (let i = 1; i < 3; i++) {
        const ziel = i < offen ? 1 : 0, p = da[i]!;
        if (p === ziel) continue;
        if (ruhe[i]! > 0) { ruhe[i] = ruhe[i]! - dt; continue; }
        da[i] = ziel > p ? Math.min(1, p + dt / WACHSEN) : Math.max(0, p - dt / WACHSEN);
        neu = true;
      }
      schaue(dt);
      if (neu) stelle();
    },
    entsorgen() {
      for (const l of lichter) l.dispose();
      entsorgen();
    },
  };
}

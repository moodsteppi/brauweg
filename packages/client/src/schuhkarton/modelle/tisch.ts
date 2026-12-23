/**
 * Der Schreibtisch, auf dem das Puppenhaus steht, und das Kinderzimmer des Aliens dahinter.
 *
 * Koordinaten der Welt: Platte bei y = 0, x −11 bis 29, z −8 bis 16. Der karierte Rand ist das Ziel der
 * Flucht; die grünen Zettel zeigen hinaus. Was höher als eine Fußleiste ist und auf der Lauffläche steht,
 * MUSS in `DECKUNG` stehen, sonst läuft man durch Dinge hindurch oder gegen Luft. Alles andere auf der
 * Platte ist flach; Pflanze, Regal und Fenster stehen dahinter im Zimmer.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr. Kein eigenes Licht: Schein
 * und Glühen sind gemalt, weil jedes echte Licht jeden Stoff der Szene teurer macht.
 */
import { Group } from 'three';

import { amBoden, Bastler, FARBE, FLECK, lage, klemme, schnitt, wuerfel, type Anstrich, type Guete, type P2 } from './stil-haus';

export interface Deckung { x: number; z: number; b: number; t: number; h: number }

export interface Tisch {
  gruppe: Group;
  /** 0 = Nacht, 1 = Tag. */
  tageslicht: (anteil: number) => void;
  /** Wohinter man sich verstecken kann: Mitte, Grundfläche und Höhe. */
  deckung: readonly Deckung[];
  aktualisieren: (dt: number) => void;
  entsorgen: () => void;
}

// Dieselben Zahlen wie DECKUNG in @brauweg/schuhkarton-kern; dort rechnet die Regel, hier wird danach gebaut.
const TASSE: Deckung = { x: -5, z: 5.5, b: 2.4, t: 2.4, h: 2.6 };
const BUECHER: Deckung = { x: 23.5, z: 4, b: 4, t: 3, h: 1.6 };
const LAMPE: Deckung = { x: -7, z: -3, b: 2.6, t: 2.6, h: 6 };
const GUMMI: Deckung = { x: 4, z: 9.5, b: 2.2, t: 1.1, h: 0.8 };
const STIFTE: Deckung = { x: 14.5, z: 11, b: 4.5, t: 0.8, h: 0.6 };
const HEFT: Deckung = { x: 21, z: 12, b: 3, t: 3, h: 0.7 };
export const DECKUNG: readonly Deckung[] = [TASSE, BUECHER, LAMPE, GUMMI, STIFTE, HEFT];

const X0 = -11, X1 = 29, Z0 = -8, Z1 = 16, MX = (X0 + X1) / 2, MZ = (Z0 + Z1) / 2;
/** Zimmerboden, in den Maßen der Menschen ein tiefer Abgrund. */
const TIEF = -18;
const RAND = 0.8;
const HOLZ: Anstrich = { farbe: '#d9a56e', muster: 'tischholz', linie: 1.6 };
const REGALHOLZ: Anstrich = { farbe: '#b98a63', muster: 'tischholz', linie: 1.6 };

const rechteck = (b: number, h: number): P2[] => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);

// ---------------------------------------------------------------- Platte und Ziel

function platte(k: Bastler, z: () => number): void {
  k.bei(lage(MX, -1, MZ), () => k.quader(X1 - X0, 1, Z1 - Z0, HOLZ));
  for (const x of [X0 + 1.4, X1 - 1.4]) for (const zz of [Z0 + 1.4, Z1 - 1.4]) k.bei(lage(x, TIEF, zz), () => k.quader(1.5, -TIEF - 1, 1.5, HOLZ));

  k.bei(amBoden(0, 0.012, 0), () => {
    // Zielband rundum. Die Zeichenebene zählt nach hinten, deshalb die umgedrehten Vorzeichen.
    const karo: Anstrich = { muster: 'karo' }, vorn = -Z1, hinten = -Z0;
    k.blatt([[X0, vorn], [X1, vorn], [X1, vorn + RAND], [X0, vorn + RAND]], karo);
    k.blatt([[X0, hinten - RAND], [X1, hinten - RAND], [X1, hinten], [X0, hinten]], karo);
    k.blatt([[X0, vorn + RAND], [X0 + RAND, vorn + RAND], [X0 + RAND, hinten - RAND], [X0, hinten - RAND]], karo);
    k.blatt([[X1 - RAND, vorn + RAND], [X1, vorn + RAND], [X1, hinten - RAND], [X1 - RAND, hinten - RAND]], karo);
    k.zug([[X0 + RAND, vorn + RAND], [X1 - RAND, vorn + RAND], [X1 - RAND, hinten - RAND], [X0 + RAND, hinten - RAND]], FARBE.tinte, 2, 0.004, true);
  });
  // Grüner Schimmer an der Innenseite des Bandes: Auch nachts und aus der Hocke sieht man, wo es hinausgeht.
  const schimmer = (x: number, zz: number, dreh: number, halb: number): void =>
    k.bei(amBoden(x, 0.02, zz, dreh), () => k.fleck(FLECK.kante, halb, 0.9, '#7fcf86', 0.5, 0.42));
  schimmer(MX, Z1 - RAND - 0.9, 0, (X1 - X0) / 2 - RAND);
  schimmer(MX, Z0 + RAND + 0.9, Math.PI, (X1 - X0) / 2 - RAND);
  schimmer(X1 - RAND - 0.9, MZ, Math.PI / 2, (Z1 - Z0) / 2 - RAND);
  schimmer(X0 + RAND + 0.9, MZ, -Math.PI / 2, (Z1 - Z0) / 2 - RAND);

  // Klebezettel mit Pfeil nach draußen.
  const zettel = (x: number, zz: number, dreh: number): void => k.bei(amBoden(x, 0.03, zz, dreh + (z() - 0.5) * 0.2), () => {
    k.blatt(schnitt(-0.85, -0.85, 0.85, 0.85, z, 0.03), { farbe: FARBE.blattgruen, muster: 'papier', linie: 1, licht: [0, 0.22] });
    k.zug([[0, -0.55], [0, 0.5]], FARBE.tinte, 4.5, 0.008);
    k.zug([[-0.38, 0.12], [0, 0.55], [0.38, 0.12]], FARBE.tinte, 4.5, 0.008);
  });
  for (const x of [-2, 9, 18]) zettel(x, Z1 - 2.1, Math.PI);
  for (const x of [2, 14, 24]) zettel(x, Z0 + 2.1, 0);
  for (const zz of [0.5, 8.5]) { zettel(X1 - 2.1, zz, -Math.PI / 2); zettel(X0 + 2.1, zz + 1, Math.PI / 2); }

  // Fähnchen aus Zahnstochern an den Ecken, ganz außen auf dem Band.
  for (const [x, zz] of [[X0 + 0.4, Z0 + 0.4], [X1 - 0.4, Z0 + 0.4], [X0 + 0.4, Z1 - 0.4], [X1 - 0.4, Z1 - 0.4]] as const) k.bei(lage(x, 0, zz), () => {
    k.drehkoerper([[0.35, 0], [0.3, 0.16], [0, 0.2]], 8, { farbe: FARBE.terrakotta });
    k.drehkoerper([[0.05, 0.1], [0.05, 2.6], [0, 2.7]], 5, { farbe: FARBE.holz, linie: 0.6 });
    const tuch: P2[] = x < 0 ? [[0, 1.7], [1.2, 2.1], [0, 2.55]] : [[0, 2.55], [-1.2, 2.1], [0, 1.7]];
    k.blatt(tuch, { farbe: FARBE.blattgruen, muster: 'papier', linie: 1, licht: [0, 0.25] });
    k.blatt(tuch, { farbe: FARBE.blattgruen, muster: 'papier', licht: [0, 0.25] }, [], -0.01, true);
  });
}

/** Alles Flache: Schneidematte unter dem Haus, Lineal, Papierreste vom Basteln. */
function bastelplatz(k: Bastler, z: () => number): void {
  k.bei(lage(9, 0, 2.6), () => k.quader(25, 0.004, 12, { farbe: '#7fa79b', muster: 'matte', linie: 1.2 }));
  k.bei(lage(-4.6, 0.01, 11.4, 0.5), () => {
    k.quader(8.5, 0.05, 1, { farbe: FARBE.senf, muster: 'stift' });
    for (let i = 0; i < 33; i++) k.linie([-4 + i * 0.25, 0.055, -0.5], [-4 + i * 0.25, 0.055, i % 4 ? -0.28 : -0.08], 0.9);
  });
  const toene = [FARBE.terrakotta, FARBE.blaugrau, FARBE.creme, FARBE.senf, FARBE.pflaume, FARBE.blattgruen];
  for (let i = 0; i < 26; i++) {
    // Reste liegen rund um die Matte, nicht im Haus und nicht auf dem Zielband.
    const vorn = i % 2 === 0, x = -8.5 + z() * 35, zz = vorn ? 9 + z() * 4 : -5.4 + z() * 1.8, r = 0.16 + z() * 0.24;
    const ecken = 3 + (i % 3), dreh = z() * 6;
    k.bei(amBoden(x, 0.016 + i * 0.0004, zz, dreh), () => k.blatt(Array.from({ length: ecken }, (_, j): P2 => {
      const w = (j / ecken) * 2 * Math.PI, l = r * (0.7 + z() * 0.6);
      return [Math.cos(w) * l, Math.sin(w) * l];
    }), { farbe: toene[i % toene.length]!, muster: 'papier', linie: 0.8 }));
  }
  // Das ausgeschnittene Fenster liegt noch da, wo das Alien es fallen ließ.
  k.bei(amBoden(10.4, 0.05, 10.3, 0.4), () => {
    k.blatt(schnitt(-0.85, -0.6, 0.85, 0.6, z, 0.03), { farbe: FARBE.pappeTief, muster: 'pappe', linie: 1.2 });
    k.zug([[0, -0.56], [0, 0.56]], FARBE.creme, 2.4);
    k.zug([[-0.8, 0], [0.8, 0]], FARBE.creme, 2.4);
  });
}

// ---------------------------------------------------------------- Deckung

function tasse(k: Bastler, ecken: number): void {
  // Der Henkel gehört zur Grundfläche, deshalb steht der Becher ein Stück neben der Mitte.
  k.bei(amBoden(TASSE.x - 0.1, 0.035, TASSE.z), () => k.fleck(FLECK.rund, 1.75, 1.6, FARBE.tinte, 0.55, 0.6));
  k.bei(lage(TASSE.x - 0.24, 0, TASSE.z, 0), () => {
    k.drehkoerper([[0, 0], [0.76, 0], [0.86, 0.12], [0.95, 0.9], [0.96, 2.5], [0.92, 2.6], [0.84, 2.5], [0.82, 2.2]], ecken, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.3 });
    k.bei(amBoden(0, 2.24, 0), () => k.blatt(kreis(0.83, ecken), { farbe: '#8a5a3a', linie: 0.8 }));
    k.schlauch([[0.88, 2.05, 0], [1.2, 2.1, 0], [1.38, 1.75, 0], [1.36, 1.15, 0], [1.16, 0.75, 0], [0.88, 0.75, 0]], 0.13, 7, { farbe: FARBE.terrakotta, linie: 1.2 });
    // Zwei aufgemalte Streifen und Punkte zwischen ihnen.
    for (const [y, b] of [[0.62, 0.945], [2.2, 0.972]] as const) k.bei(amBoden(0, y, 0), () => k.bogen(0, 0, b, FARBE.creme, 3, 0, Math.PI * 2, ecken));
    for (let i = 0; i < 9; i++) {
      const w = (i / 9) * Math.PI * 2 + 0.35;
      k.bei(lage(Math.sin(w) * 0.985, 1.45, Math.cos(w) * 0.985, w), () => k.blatt(kreis(0.17, 8), { farbe: FARBE.creme, linie: 0.7 }));
    }
    for (const dreh of [0.4, 1.97]) k.bei(lage(0, 3.5, 0, dreh), () => k.fleck(FLECK.dampf, 0.75, 1.25, FARBE.creme, 0.42, 0.2));
  });
}

function buch(k: Bastler, b: number, h: number, t: number, farbe: string, dekor: string): void {
  const deckel = 0.07, einband: Anstrich = { farbe, muster: 'stift', linie: 1.2 };
  k.quader(b, deckel, t, einband);
  k.bei(lage(0, h - deckel, 0), () => k.quader(b, deckel, t, einband));
  k.bei(lage(0, deckel, 0.05), () => k.quader(b - 0.16, h - 2 * deckel, t - 0.18, { farbe: FARBE.creme, muster: 'papier', linie: 0 }));
  // Seiten als ein paar Striche statt als Blätter.
  for (const s of [-1, 1]) for (const y of [0.35, 0.6]) k.linie([s * (b / 2 - 0.075), h * y, -t / 2 + 0.2], [s * (b / 2 - 0.075), h * y, t / 2 - 0.1], 0.6, FARBE.pappeTief);
  k.bei(lage(0, 0, -t / 2 + 0.04), () => k.quader(b, h, 0.08, einband));
  k.bei(lage(0, h / 2, -t / 2 - 0.006, Math.PI), () => { for (const x of [-b * 0.36, b * 0.36]) k.zug([[x, -h * 0.4], [x, h * 0.4]], dekor, 3); });
}

function buecher(k: Bastler): void {
  k.bei(amBoden(BUECHER.x, 0.035, BUECHER.z), () => k.fleck(FLECK.kasten, BUECHER.b / 2 + 0.6, BUECHER.t / 2 + 0.6, FARBE.tinte, 0.6, 0.6));
  k.bei(lage(BUECHER.x, 0, BUECHER.z), () => {
    k.bei(lage(0, 0, 0), () => buch(k, 4, 0.62, 3, FARBE.pflaume, FARBE.senf));
    k.bei(lage(0.08, 0.62, 0, 0.05), () => buch(k, 3.6, 0.5, 2.7, FARBE.senf, FARBE.creme));
    k.bei(lage(-0.1, 1.12, 0.02, -0.08), () => {
      buch(k, 3.3, 0.48, 2.5, FARBE.blaugrau, FARBE.creme);
      // Auf dem Deckel: ein Planet, das Lieblingsbuch.
      k.bei(amBoden(0, 0.486, 0), () => {
        k.blatt(kreis(0.52, 16), { farbe: FARBE.creme, linie: 1 });
        k.zug(Array.from({ length: 15 }, (_, i): P2 => { const w = -0.5 + (i / 14) * 4.2; return [Math.cos(w) * 0.92, Math.sin(w) * 0.24 + Math.cos(w) * 0.2]; }), FARBE.terrakotta, 3.2, 0.01);
        k.zug([[-1.4, -1], [1.4, -1], [1.4, 1], [-1.4, 1]], FARBE.creme, 1.6, 0.006, true);
      });
    });
  });
}

function lampe(k: Bastler, ecken: number): void {
  k.bei(amBoden(LAMPE.x, 0.035, LAMPE.z), () => k.fleck(FLECK.rund, 1.9, 1.9, FARBE.tinte, 0.55, 0.5));
  // Nachts bleibt sie auf kleinster Stufe an. Das Alien mag die Dunkelheit auch nicht.
  k.bei(amBoden(LAMPE.x + 0.4, 0.04, LAMPE.z + 0.3), () => k.fleck(FLECK.schein, 6.5, 6, '#ffb566', 0, 0.34));
  k.bei(lage(LAMPE.x, 0, LAMPE.z), () => {
    const lack: Anstrich = { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.3 };
    k.drehkoerper([[0, 0], [1.2, 0], [1.25, 0.12], [1.1, 0.3], [0.3, 0.42], [0, 0.42]], ecken, lack);
    k.bei(lage(0.6, 0.36, 0.55), () => k.drehkoerper([[0.17, 0], [0.17, 0.12], [0, 0.16]], 8, { farbe: FARBE.terrakotta, linie: 0.9 }));
    const arm: Anstrich = { farbe: FARBE.creme, linie: 1.1 };
    k.schlauch([[0, 0.4, 0], [-0.75, 2.5, 0]], 0.1, 6, arm);
    k.schlauch([[-0.75, 2.5, 0], [0.05, 4.8, 0]], 0.1, 6, arm);
    k.bei(lage(-0.75, 2.5, 0), () => k.kugel(0.22, 8, { farbe: FARBE.senf }));
    k.bei(lage(0.05, 0, 0), () => {
      k.drehkoerper([[1.16, 4.2], [1.22, 4.22], [0.62, 5.5], [0.4, 5.8], [0.2, 6], [0, 6]], ecken, { ...lack, farbe: FARBE.senf, licht: [0, 0.3] });
      // Innen eigene Fläche: Von unten sieht man in den Schirm hinein.
      k.drehkoerper([[0, 5.5], [0.58, 5.45], [1.16, 4.2]], ecken, { farbe: FARBE.creme, linie: 0, licht: [0.1, 0.7] });
      k.bei(lage(0, 4.55, 0), () => k.kugel(0.38, 10, { farbe: FARBE.lampe, licht: [0.2, 1.1], linie: 0.9 }));
    });
  });
}

function kleinkram(k: Bastler, z: () => number, fein: boolean): void {
  // Radiergummi mit Papierhülse, eine Ecke schon rund gerubbelt.
  k.bei(amBoden(GUMMI.x, 0.035, GUMMI.z), () => k.fleck(FLECK.kasten, 1.5, 0.95, FARBE.tinte, 0.55, 0.55));
  k.bei(lage(GUMMI.x, 0, GUMMI.z), () => {
    k.quader(2.2, 0.76, 1.02, { farbe: '#f0d3c8', muster: 'papier', linie: 1.1 }, 0.02, z);
    k.bei(lage(0.33, 0, 0), () => k.quader(1.5, 0.8, 1.1, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.1 }));
    k.bei(lage(0.33, 0.4, 0.556), () => { k.zug([[-0.72, 0], [0.72, 0]], FARBE.creme, 5); });
    k.bei(amBoden(0.33, 0.806, 0), () => { k.zug([[-0.72, 0], [0.72, 0]], FARBE.creme, 6); });
  });

  // Drei Sechskantstifte, zwei unten, einer darauf.
  k.bei(amBoden(STIFTE.x, 0.035, STIFTE.z), () => k.fleck(FLECK.kasten, 2.6, 0.75, FARBE.tinte, 0.55, 0.55));
  const stift = (y: number, zz: number, farbe: string, spitze: 1 | -1): void => k.bei(lage(STIFTE.x, y, STIFTE.z + zz, spitze > 0 ? 0 : Math.PI), () => {
    const r = 0.165, s: Anstrich = { farbe, muster: 'papier', linie: 1 };
    k.schlauch([[-2.0, 0, 0], [1.55, 0, 0]], r, 6, s);
    k.schlauch([[-2.24, 0, 0], [-2.0, 0, 0]], r * 0.96, 6, { farbe: FARBE.creme, linie: 1 });
    k.schlauch([[1.55, 0, 0], [2.06, 0, 0]], (t) => r * (1 - t * 0.68), 6, { farbe: FARBE.holz, linie: 1 });
    k.schlauch([[2.06, 0, 0], [2.24, 0, 0]], (t) => r * 0.32 * (1 - t * 0.9), 6, { farbe, linie: 1 });
  });
  stift(0.165, -0.2, FARBE.terrakotta, 1);
  stift(0.165, 0.2, FARBE.laub, -1);
  stift(0.45, 0, FARBE.senf, 1);

  // Heft mit Drahtspirale. Aufgeschlagen ist der Bauplan des Hauses.
  k.bei(amBoden(HEFT.x, 0.035, HEFT.z), () => k.fleck(FLECK.kasten, 2.05, 2.05, FARBE.tinte, 0.6, 0.6));
  k.bei(lage(HEFT.x, 0, HEFT.z), () => {
    k.quader(3, 0.1, 3, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.2 });
    k.bei(lage(0, 0.1, 0), () => k.quader(2.86, 0.5, 2.86, { farbe: FARBE.creme, muster: 'papier', linie: 1 }));
    for (const y of [0.22, 0.34, 0.46]) k.zug([[-1.43, 1.43], [1.43, 1.43]].map(([x]): P2 => [x!, y]), FARBE.pappeTief, 0.6, 1.436);
    k.bei(amBoden(0, 0.606, 0.02, 0.012), () => k.blatt(rechteck(2.8, 2.74), { muster: 'heftseite', linie: 0.9 }));
    const ringe = fein ? 10 : 7;
    for (let i = 0; i < ringe; i++) {
      const x = -1.2 + (i * 2.4) / (ringe - 1);
      k.schlauch([[x, 0.3, -1.42], [x, 0.62, -1.46], [x, 0.68, -1.3], [x, 0.6, -1.18]], 0.035, 4, { farbe: FARBE.tinte, linie: 0 });
    }
  });
}

// ---------------------------------------------------------------- Zimmer dahinter

/** Ein großes Blatt aus zwei Hälften, an der Mittelrippe geknickt. Beide Seiten, denn man läuft darunter durch. */
function laubblatt(k: Bastler, l: number, farbe: string): void {
  const halb: P2[] = [[0, 0], [0.24, 0.12], [0.36, 0.36], [0.33, 0.62], [0.18, 0.86], [0, 1]];
  for (const s of [1, -1] as const) k.bei(lage(0, 0, 0, s * -0.38), () => {
    const form = halb.map(([x, y]): P2 => [x * l * s, y * l]);
    if (s < 0) form.reverse();
    k.blatt(form, { farbe, muster: 'stift' });
    k.blatt(form, { farbe: FARBE.laubTief, muster: 'stift' }, [], -0.02, true);
    k.zug(halb.map(([x, y]): P2 => [x * l * s, y * l]), FARBE.tinte, 1.7, 0);
  });
  k.zug([[0, 0], [0, l * 0.94]], FARBE.laubTief, 2, 0.03);
}

function pflanze(k: Bastler, z: () => number, ecken: number): void {
  k.bei(lage(-16, 0, 21), () => {
    // Hocker und Topf stehen auf dem Zimmerboden; über die Tischkante ragen nur Topf und Laub.
    k.bei(lage(0, TIEF, 0), () => k.drehkoerper([[3.4, 0], [3.4, 0.4], [1, 1], [0.9, 13], [3.6, 14], [3.6, 14.6], [0, 14.6]], ecken, { ...REGALHOLZ, linie: 1.6 }));
    k.drehkoerper([[0, -3.4], [2.3, -3.4], [3, 1.4], [3.4, 1.5], [3.4, 2.5], [3, 2.6], [2.9, 2.1], [0, 2.1]], ecken + 4, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.8 });
    k.bei(amBoden(0, 2.14, 0), () => k.blatt(kreis(2.9, ecken), { farbe: FARBE.loch }));
    for (let i = 0; i < 13; i++) {
      const w = i * 2.4, weit = 0.8 + (i / 13) * 3, hoch = 11.5 - (i / 13) * 6.5 + z(), farbe = i % 3 ? FARBE.laub : FARBE.blattgruen;
      const ex = Math.sin(w) * weit, ez = Math.cos(w) * weit;
      k.schlauch([[ex * 0.1, 2, ez * 0.1], [ex * 0.35, 2 + hoch * 0.45, ez * 0.35], [ex, 2 + hoch * 0.8, ez]], 0.11, 5, { farbe: FARBE.laubTief, linie: 0.9 });
      // Vom Stielende nach außen geneigt, die Oberseite zum Licht.
      k.bei(lage(ex, 2 + hoch * 0.8, ez, w + Math.PI, -0.35 - (i / 13) * 0.75), () => laubblatt(k, 3.6 + z() * 1.4, farbe));
    }
  });
}

/** Geschenk mit Band und Schleife. Eines davon war einmal ein Schuhkarton. */
function geschenk(k: Bastler, b: number, h: number, t: number, farbe: string, band: string): void {
  k.quader(b, h, t, { farbe, muster: 'stift', linie: 1.7, licht: [0, 0.03] });
  const stoff: Anstrich = { farbe: band, muster: 'stoff', linie: 0.8 }, d = Math.min(b, h) * 0.13;
  k.quader(d * 2, h + 0.05, t + 0.1, stoff);
  k.bei(lage(0, h * 0.5 - d, 0), () => k.quader(b + 0.1, d * 2, t + 0.1, { ...stoff, linie: 0.8 }));
  for (const s of [-1, 1]) k.bei(lage(s * 0.1, h + 0.05, 0, 0, 0, s * -0.55), () => {
    const r = Math.min(b, 3) * 0.28;
    k.schlauch([[0, 0, 0], [s * 0.1 * r, r * 0.9, 0], [s * r * 0.8, r * 1.3, 0], [s * r * 0.9, r * 0.6, 0], [0, 0, 0]], r * 0.17, 5, { farbe: band, linie: 1.2 });
  });
}

function regal(k: Bastler): void {
  const links = -9, rechts = 20, b = rechts - links, mx = (links + rechts) / 2;
  k.bei(lage(mx, 0, 28), () => {
    for (const x of [-b / 2, b / 2]) k.bei(lage(x, TIEF, 0), () => k.quader(0.8, 21 - TIEF, 5, REGALHOLZ));
    k.bei(lage(0, TIEF, 2.6), () => k.quader(b, 21 - TIEF, 0.2, { farbe: '#8d6a50', muster: 'tischholz', linie: 0 }));
    for (const y of [-9, -3, 3, 8.6, 14.4, 20.6]) k.bei(lage(0, y, 0), () => k.quader(b, 0.6, 5, REGALHOLZ));
    const auf = (y: number, dinge: readonly (readonly [number, number, number, number, string, string, number])[]): void => {
      for (const [x, bb, h, t, f, bd, dreh] of dinge) {
        k.bei(lage(x, y + 0.6, -0.3, dreh), () => geschenk(k, bb, h, t, f, bd));
        k.bei(amBoden(x, y + 0.63, -0.3), () => k.fleck(FLECK.kasten, bb / 2 + 0.6, t / 2 + 0.5, FARBE.tinte, 0.45, 0.4));
      }
    };
    auf(3, [[-9.5, 5.4, 2.8, 3.4, FARBE.senf, FARBE.pflaume, 0.05], [-2, 3.6, 3.4, 3, FARBE.blaugrau, FARBE.creme, -0.1], [5.5, 6, 2.2, 3.4, FARBE.creme, FARBE.terrakotta, 0.03], [11.5, 2.8, 3.2, 2.8, FARBE.pflaume, FARBE.senf, 0.12]]);
    auf(8.6, [[-10.8, 3, 3.4, 2.8, FARBE.terrakotta, FARBE.creme, 0.1], [-5, 5, 2.6, 3.2, FARBE.blattgruen, FARBE.pflaume, -0.06], [10.2, 4.8, 3, 3.2, FARBE.blaugrau, FARBE.senf, 0.08]]);
    auf(14.4, [[-8.4, 6.2, 2.4, 3.4, FARBE.creme, FARBE.blaugrau, 0.04], [0.4, 3.2, 3.6, 3, FARBE.senf, FARBE.terrakotta, -0.12], [7.4, 4.6, 2.8, 3.2, FARBE.terrakotta, FARBE.blattgruen, 0.07]]);
    // Bilderbücher zwischen den Päckchen, eines kippt gegen das nächste.
    let x = 0.2;
    for (const [i, farbe] of [FARBE.pflaume, FARBE.senf, FARBE.terrakotta, FARBE.creme, FARBE.laub].entries()) {
      const bb = 0.7 + (i % 3) * 0.2, h = 3.4 + ((i * 7) % 4) * 0.25;
      k.bei(lage(x + bb / 2, 9.2, -0.4, 0, 0, i === 4 ? 0.2 : 0), () => k.quader(bb, h, 2.8, { farbe, muster: 'stift', linie: 1.5 }));
      x += bb + (i === 3 ? 0.75 : 0.06);
    }
  });
}

/** Zimmerfenster. Es hängt rechts neben dem Regal, dort fällt das Mondlicht her. */
function fenster(k: Bastler): void {
  // Die Zeichenebene schaut zum Tisch, also nach −z; ihr x läuft deshalb nach links.
  k.bei(lage(32, 14, 30, Math.PI), () => {
    k.blatt(rechteck(13, 14), { farbe: '#9cc4cf', licht: [0.42, 0.1] });
    k.bei(lage(2.6, 3, 0.02), () => k.blatt(kreis(1.9, 20), { farbe: FARBE.creme, licht: [0.3, 1.15], linie: 0 }));
    k.bei(lage(2.6, 3, 0.06), () => k.fleck(FLECK.schein, 5.5, 5.5, '#a9c0ff', 0, 0.5));
    for (const [x, y, r] of [[-4.6, 5, 0.16], [-2.4, 2.2, 0.12], [-4, -1.6, 0.14], [4.8, -1.2, 0.12], [1.8, -3.4, 0.15], [-1.8, -4.6, 0.11], [5.2, 5.6, 0.1]] as const) {
      k.bei(lage(x, y, 0.03, 0, 0, 0.785), () => k.blatt(rechteck(r * 2, r * 2), { farbe: '#c5dce2', licht: [0.2, 1.3] }));
    }
    const rahmen: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.7 };
    for (const y of [-7.6, -0.3, 7]) k.bei(lage(0, y, 0.2), () => k.quader(14.2, y === -0.3 ? 0.5 : 0.8, 0.5, rahmen));
    for (const x of [-6.7, 0, 6.7]) k.bei(lage(x, -7.2, 0.2), () => k.quader(x ? 0.8 : 0.5, 14.6, 0.5, rahmen));
    k.bei(lage(0, -8.4, 0.7), () => k.quader(15.4, 0.7, 1.8, rahmen));
    // Vorhänge, zur Seite gebunden.
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.bei(lage(s * (6.4 + i * 0.95), -8, 0.9 + (i % 2) * 0.3), () => k.quader(1, 16.4, 0.4, { farbe: i % 2 ? '#c98b7d' : FARBE.terrakotta, muster: 'stoff', linie: 1.4 }));
    k.bei(lage(0, 8.4, 1), () => k.quader(19, 0.45, 0.45, { farbe: FARBE.holzTief, linie: 1.5 }));
  });
}

/** Pinnwand hinter dem Haus: Wer hinten hinausläuft, soll nicht ins Leere schauen. */
function pinnwand(k: Bastler, z: () => number): void {
  k.bei(lage(9, 11, -22), () => {
    k.bei(lage(0, -7.5, -0.4), () => k.quader(30, 15, 0.4, { farbe: FARBE.pappe, muster: 'pappe', linie: 1.8 }));
    const leiste: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.6 };
    for (const y of [-8, 7.3]) k.bei(lage(0, y, 0), () => k.quader(31, 0.8, 0.8, leiste));
    for (const x of [-15.2, 15.2]) k.bei(lage(x, -8, 0), () => k.quader(0.8, 16, 0.8, leiste));
    const zettel: readonly (readonly [number, number, number, number, Anstrich])[] = [
      [-10.5, 1.5, 6, 7, { muster: 'wirDrei' }], [-3, -1.6, 6.4, 6.4, { muster: 'heftseite' }], [3.4, 2.8, 4.2, 4.2, { farbe: FARBE.senf }],
      [4.6, -3.4, 4, 4, { farbe: FARBE.blattgruen }], [10.4, 0.4, 5.6, 5.6, { muster: 'herz' }], [-3.4, 4.6, 3.6, 2.6, { farbe: FARBE.blaugrau }],
    ];
    for (const [x, y, b, h, a] of zettel) k.bei(lage(x, y, 0.05, 0, 0, (z() - 0.5) * 0.16), () => {
      k.blatt(schnitt(-b / 2, -h / 2, b / 2, h / 2, z, 0.05), { ...a, linie: 1.5 });
      k.bei(lage(0, h / 2 - 0.4, 0.2), () => k.kugel(0.3, 8, { farbe: FARBE.terrakotta }));
    });
    k.bei(lage(3.4, 2.8, 0.07), () => k.zug(Array.from({ length: 11 }, (_, i): P2 => { const w = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.7 : 1.5; return [Math.cos(w) * r, Math.sin(w) * r]; }), FARBE.pflaume, 3, 0));
  });
}

/** Seitenwände: Wer zur schmalen Kante läuft, sieht die Zimmertür oder die Bilder des Aliens. */
function seitenwaende(k: Bastler): void {
  const rahmen: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.8 };
  // Rechts die Tür, einen Spalt breit in Menschenmaß ein Tor.
  k.bei(lage(48, 0, 6, -Math.PI / 2), () => {
    k.bei(lage(0, TIEF, 0), () => k.quader(17, 33, 0.5, { farbe: '#8fb3bd', muster: 'tischholz', quer: true, linie: 1.8 }));
    for (const x of [-9.3, 9.3]) k.bei(lage(x, TIEF, 0.2), () => k.quader(1.7, 34, 1, rahmen));
    k.bei(lage(0, 15, 0.2), () => k.quader(21.5, 1.8, 1.2, rahmen));
    for (const [y, h] of [[1.5, 11], [-14, 12]] as const) for (const x of [-3.9, 3.9]) k.bei(lage(x, y, 0.3), () => k.quader(5.8, h, 0.25, { farbe: '#7fa8b4', muster: 'tischholz', quer: true, linie: 1.5 }));
    k.bei(lage(7.2, -2, 1), () => k.kugel(0.85, 10, { farbe: FARBE.senf, linie: 1.6 }));
    wimpel(k, -26, 24, 21);
  });
  k.bei(lage(-30, 0, 4, Math.PI / 2), () => {
    for (const [x, y, b, h, muster] of [[-9, 8, 9, 11, 'wirDrei'], [3.5, 10.5, 8, 8, 'herz'], [14, 7, 8, 10, 'heftseite']] as const) {
      k.bei(lage(x, y - h / 2 - 0.7, 0), () => k.quader(b + 1.4, h + 1.4, 0.5, { farbe: FARBE.holz, muster: 'dielen', linie: 1.8 }));
      k.bei(lage(x, y, 0.52), () => k.blatt(rechteck(b, h), { muster, linie: 1.4 }));
    }
    wimpel(k, -26, 26, 19.5);
  });
}
/** Wimpelkette, zwei Bögen, in den Farben des Hauses. */
function wimpel(k: Bastler, von: number, bis: number, y: number): void {
  const zahl = 16, toene = [FARBE.terrakotta, FARBE.senf, FARBE.blaugrau, FARBE.blattgruen, FARBE.pflaume];
  const ort = (t: number): P2 => [von + (bis - von) * t, y - Math.abs(Math.sin(t * Math.PI * 2)) * 2.6];
  k.zug(Array.from({ length: zahl + 1 }, (_, i) => ort(i / zahl)), FARBE.tinte, 2, 0.5);
  for (let i = 0; i < zahl; i++) {
    const a = ort((i + 0.12) / zahl), b = ort((i + 0.88) / zahl);
    k.blatt([[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 3.2], b, a], { farbe: toene[i % toene.length]!, muster: 'stift', linie: 1.6 }, [], 0.45);
  }
}

function zimmerboden(k: Bastler): void {
  k.bei(amBoden(MX, TIEF - 0.1, MZ), () => k.blatt(rechteck(150, 110), { farbe: '#c79d77', muster: 'tischholz' }));
  const teppich: readonly (readonly [number, string])[] = [[30, FARBE.blaugrau], [24, FARBE.creme], [18, FARBE.terrakotta], [11, FARBE.creme]];
  for (const [i, [r, farbe]] of teppich.entries()) k.bei(amBoden(MX, TIEF + i * 0.12, MZ), () => k.blatt(kreis(r, 28), { farbe, muster: 'stift', linie: 2 }));
  k.bei(amBoden(MX, TIEF + 0.7, MZ), () => k.fleck(FLECK.kasten, 25, 16, FARBE.tinte, 0.5, 0.5));
}

export function baueTisch({ guete }: { guete: Guete }): Tisch {
  const fein = guete === 'hoch', ecken = fein ? 22 : 12, z = wuerfel(23);
  const gruppe = new Group();
  gruppe.name = 'tisch';
  const k = new Bastler();
  zimmerboden(k);
  platte(k, z);
  bastelplatz(k, z);
  tasse(k, ecken);
  buecher(k);
  lampe(k, ecken);
  kleinkram(k, z, fein);
  pflanze(k, z, fein ? 16 : 10);
  regal(k);
  fenster(k);
  pinnwand(k, z);
  seitenwaende(k);
  // Mondlicht durch das Zimmerfenster, quer über die freie Ecke des Tisches.
  k.bei(amBoden(24.5, 0.045, 8, 0.35), () => k.fleck(FLECK.fenster, 3.2, 4.4, '#8fb0ff', 0, 0.26, 0.8));
  const { uniformen, entsorgen } = k.fertig(gruppe, guete);

  return {
    gruppe,
    deckung: DECKUNG,
    tageslicht(anteil) { uniformen.uTag.value = klemme(anteil); },
    aktualisieren(dt) { uniformen.uZeit.value += dt; },
    entsorgen,
  };
}

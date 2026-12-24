/**
 * Der Schreibtisch unter der großen Arena und das Kinderzimmer dahinter.
 *
 * Koordinaten der Welt wie in arena.ts: Der Innenboden des Kartons liegt bei y = 0, die Tischplatte deshalb
 * bei y = −TISCHTIEFE. Platte x −11 bis 35, z −8 bis 24.
 *
 * Auf dem Tisch wird nicht mehr gespielt; was hier steht, ist Kulisse. Zwei Flächen bleiben trotzdem leer:
 * vor dem Karton bis z = 20,5, dorthin klappt die Vorderwand, und davor die Mitte, dort liegen die Arme
 * des Aliens. Karo und grüne Pfeile fehlen mit Absicht: Sie heißen „hier hinaus“, und hinaus geht es jetzt
 * über den Rand des Kartons, nicht über die Tischkante.
 *
 * Kosten: drei Zeichenaufrufe (stil-haus.ts), mit Schattenkarte einer mehr.
 */
import { Group } from 'three';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, lage, schnitt, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { ARENA, TISCHTIEFE } from './arena';

// Dieselben Zahlen führt jagd/arena.ts in @brauweg/schuhkarton-kern, siehe den Hinweis in arena.ts.
export const TISCH = { x0: -11, x1: 35, z0: -8, z1: 24 } as const;
/** Hier legt sich die Vorderwand ab; nichts auf dem Tisch darf hineinragen. */
export const ABLAGE = { x0: -0.5, x1: ARENA.b + 0.5, z0: ARENA.t, z1: 20.5 } as const;

const MX = (TISCH.x0 + TISCH.x1) / 2, MZ = (TISCH.z0 + TISCH.z1) / 2, BREIT = TISCH.x1 - TISCH.x0, LANG = TISCH.z1 - TISCH.z0;
/** Zimmerboden unter der Platte. */
const TIEF = -18;
const HOLZ: Anstrich = { farbe: '#d9a56e', muster: 'tischholz', linie: 1.6 };
const REGALHOLZ: Anstrich = { farbe: '#b98a63', muster: 'tischholz', linie: 1.6 };
const RAHMEN: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.7 };

type Zufall = () => number;
const rechteck = (b: number, h: number): P2[] => [[-b / 2, -h / 2], [b / 2, -h / 2], [b / 2, h / 2], [-b / 2, h / 2]];
const kreis = (r: number, ecken: number): P2[] => Array.from({ length: ecken }, (_, i): P2 => [Math.cos((i / ecken) * 2 * Math.PI) * r, Math.sin((i / ecken) * 2 * Math.PI) * r]);
const schatten = (k: Bastler, form: number, x: number, z: number, b: number, t: number): void =>
  k.bei(amBoden(x, 0.035, z), () => k.fleck(form, b, t, FARBE.tinte, 0.55, 0.55));

// ---------------------------------------------------------------- Platte

function platte(k: Bastler, z: Zufall): void {
  k.bei(lage(MX, -1, MZ), () => k.quader(BREIT, 1, LANG, HOLZ));
  for (const x of [TISCH.x0 + 1.6, TISCH.x1 - 1.6]) for (const zz of [TISCH.z0 + 1.6, TISCH.z1 - 1.6]) k.bei(lage(x, TIEF, zz), () => k.quader(1.7, -TIEF - 1, 1.7, HOLZ));
  // Schneidematte. Der Karton steht darauf, die Vorderwand liegt darauf: So liest man beides als einen Bastelplatz.
  k.bei(lage(ARENA.b / 2, 0, 9), () => k.quader(31, 0.004, 24, { farbe: '#7fa79b', muster: 'matte', linie: 1.2 }));

  const toene = [FARBE.terrakotta, FARBE.blaugrau, FARBE.creme, FARBE.senf, FARBE.pflaume, FARBE.blattgruen];
  for (let i = 0; i < 34; i++) {
    // Papierreste liegen neben und hinter dem Karton und an der Vorderkante, nie auf der Ablage.
    const seite = i % 3, x = seite === 0 ? -9.5 + z() * 5 : seite === 1 ? 28.5 + z() * 5 : -2 + z() * 28;
    const zz = seite === 2 ? (i % 2 ? -6.8 + z() * 4 : 21.2 + z() * 1.8) : -6 + z() * 28;
    const r = 0.18 + z() * 0.26, ecken = 3 + (i % 3);
    k.bei(amBoden(x, 0.016 + i * 0.0004, zz, z() * 6), () => k.blatt(Array.from({ length: ecken }, (_, j): P2 => {
      const w = (j / ecken) * 2 * Math.PI, l = r * (0.7 + z() * 0.6);
      return [Math.cos(w) * l, Math.sin(w) * l];
    }), { farbe: toene[i % toene.length]!, muster: 'papier', linie: 0.8 }));
  }
  // Lineal vor der Rückkante.
  k.bei(lage(7, 0.01, -5.4, 0.06), () => {
    k.quader(14, 0.05, 1.2, { farbe: FARBE.senf, muster: 'stift' });
    for (let i = 0; i < 28; i++) k.linie([-6.8 + i * 0.5, 0.056, 0.6], [-6.8 + i * 0.5, 0.056, i % 4 ? 0.34 : 0.1], 1);
  });
  // Die drei Fensterstücke, die das Alien aus der Vorderwand geschnitten hat.
  for (const [i, dreh] of [0.25, -0.12, 0.4].entries()) k.bei(amBoden(18.5 + i * 0.9, 0.05 + i * 0.03, -4.8 + i * 0.25, dreh), () => {
    k.blatt(schnitt(-2.2, -1.5, 2.2, 1.5, z, 0.05), { farbe: i % 2 ? FARBE.pappeHell : FARBE.pappeTief, muster: 'pappe', linie: 1.2 });
  });
}

// ---------------------------------------------------------------- Dinge links und rechts vom Karton

function lampe(k: Bastler, ecken: number): void {
  const x = -7.4, z = -3;
  schatten(k, FLECK.rund, x, z, 2.3, 2.3);
  k.bei(lage(x, 0, z), () => {
    const lack: Anstrich = { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.3 }, arm: Anstrich = { farbe: FARBE.creme, linie: 1.1 };
    k.drehkoerper([[0, 0], [1.6, 0], [1.65, 0.16], [1.4, 0.4], [0.4, 0.55], [0, 0.55]], ecken, lack);
    k.schlauch([[0, 0.5, 0], [-1, 4.6, 0]], 0.13, 6, arm);
    k.schlauch([[-1, 4.6, 0], [1.1, 9, 0]], 0.13, 6, arm);
    k.bei(lage(-1, 4.6, 0), () => k.kugel(0.3, 8, { farbe: FARBE.senf }));
    k.bei(lage(1.3, 7.7, 0, 0, 0, 0.3), () => {
      k.drehkoerper([[1.7, 0], [1.76, 0.03], [0.9, 1.7], [0.5, 2.1], [0, 2.2]], ecken, { ...lack, farbe: FARBE.senf });
      k.drehkoerper([[0, 1.7], [0.85, 1.6], [1.7, 0]], ecken, { farbe: FARBE.creme, linie: 0, licht: [0.1, 0.7] });
      k.bei(lage(0, 0.45, 0), () => k.kugel(0.55, 10, { farbe: FARBE.lampe, licht: [0.2, 1.1], linie: 0.9 }));
    });
  });
}

/** Becher voller Stifte: Er ist höher als der Karton, und an ihm sieht man, wie klein man ist. */
function stiftebecher(k: Bastler, ecken: number): void {
  const x = -7, z = 6;
  schatten(k, FLECK.rund, x, z, 2.8, 2.6);
  k.bei(lage(x, 0, z), () => {
    k.drehkoerper([[0, 0], [1.65, 0], [1.8, 0.2], [1.95, 4.4], [1.85, 4.5], [1.7, 4.4], [1.65, 3.6], [0, 3.6]], ecken, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.4 });
    for (const [y, r] of [[1, 1.85], [3.6, 1.945]] as const) k.bei(amBoden(0, y, 0), () => k.bogen(0, 0, r, FARBE.creme, 3.4, 0, Math.PI * 2, ecken));
    for (let i = 0; i < 9; i++) {
      const w = (i / 9) * Math.PI * 2 + 0.35;
      k.bei(lage(Math.sin(w) * 1.955, 2.3, Math.cos(w) * 1.955, w), () => k.blatt(kreis(0.32, 8), { farbe: FARBE.creme, linie: 0.8 }));
    }
    const stifte: readonly (readonly [string, number, number, number])[] = [[FARBE.senf, 0.2, 0.16, 8.6], [FARBE.laub, 1.7, 0.2, 7.8], [FARBE.blaugrau, 3.1, 0.18, 9.1], [FARBE.pflaume, 4.4, 0.22, 8.2], [FARBE.creme, 5.4, 0.1, 7.4]];
    for (const [farbe, w, kipp, l] of stifte) k.bei(lage(Math.sin(w) * 0.8, 0.6, Math.cos(w) * 0.8, w, kipp), () => {
      k.drehkoerper([[0.24, 0], [0.24, l - 1]], 6, { farbe, muster: 'papier', linie: 1.1 });
      k.drehkoerper([[0.24, l - 1], [0.08, l - 0.3]], 6, { farbe: FARBE.holz, linie: 1.1 });
      k.drehkoerper([[0.08, l - 0.3], [0, l]], 6, { farbe, linie: 1.1 });
    });
  });
}

function klebeband(k: Bastler, ecken: number): void {
  const x = -7.2, z = 14.2;
  schatten(k, FLECK.rund, x, z, 2.5, 2.4);
  k.bei(lage(x, 0, z, 0.4), () => {
    k.drehkoerper([[1.05, 0], [1.9, 0], [1.9, 1.1], [1.05, 1.1], [1.05, 0]], ecken + 2, { farbe: FARBE.band, muster: 'band', linie: 1.2 });
    k.drehkoerper([[1.04, 1.12], [0.92, 1.12], [0.92, 0]], ecken, { farbe: FARBE.pappeTief, muster: 'pappe', linie: 0.9 });
    // Das lose Ende, schon ein Stück abgerollt.
    k.bei(lage(1.9, 0, 0, Math.PI / 2 - 0.12), () => k.blatt([[0, 0.02], [1.9, 0.02], [1.75, 0.38], [1.95, 0.72], [1.8, 1.08], [0, 1.08]], { farbe: FARBE.band, muster: 'band', linie: 1 }));
  });
}

function schere(k: Bastler): void {
  k.bei(amBoden(-7, 0.05, 19.6, 0.5), () => {
    const stahl: Anstrich = { farbe: '#c9d3d3', muster: 'stift', linie: 1.2 };
    for (const s of [1, -1]) {
      const klinge: P2[] = [[s * 0.1, -0.4], [s * 0.42, -0.1], [s * 0.5, 1.2], [s * 0.16, 3.4]];
      k.blatt(s > 0 ? klinge : klinge.reverse(), stahl, [], s > 0 ? 0.02 : 0.04);
      k.schlauch(Array.from({ length: 11 }, (_, i) => { const w = (i / 10) * Math.PI * 2 - s * 0.6; return [s * -0.75 + Math.cos(w) * 0.55, -1.6 + Math.sin(w) * 0.9, 0.14] as const; }), 0.15, 6, { farbe: FARBE.terrakotta, linie: 1.1 });
    }
    k.bei(lage(0, 0, 0.05), () => k.blatt(kreis(0.16, 8), { farbe: FARBE.senf, linie: 1 }));
  });
}

function buch(k: Bastler, b: number, h: number, t: number, farbe: string, dekor: string): void {
  const deckel = 0.1, einband: Anstrich = { farbe, muster: 'stift', linie: 1.3 };
  k.quader(b, deckel, t, einband);
  k.bei(lage(0, h - deckel, 0), () => k.quader(b, deckel, t, einband));
  k.bei(lage(0.06, deckel, 0), () => k.quader(b - 0.2, h - 2 * deckel, t - 0.24, { farbe: FARBE.creme, muster: 'papier', linie: 0 }));
  // Der Rücken zeigt zum Karton.
  k.bei(lage(-b / 2 + 0.05, 0, 0), () => k.quader(0.1, h, t, einband));
  k.bei(lage(-b / 2 - 0.008, h / 2, 0, -Math.PI / 2), () => { for (const x of [-t * 0.36, t * 0.36]) k.zug([[x, -h * 0.4], [x, h * 0.4]], dekor, 3.4); });
}

function rechteSeite(k: Bastler, z: Zufall, ecken: number, fein: boolean): void {
  schatten(k, FLECK.kasten, 30.7, -2.6, 3.4, 4);
  k.bei(lage(30.7, 0, -2.6), () => {
    buch(k, 5, 1.1, 6.4, FARBE.pflaume, FARBE.senf);
    k.bei(lage(0.1, 1.1, 0, 0.06), () => buch(k, 4.6, 0.9, 5.8, FARBE.senf, FARBE.creme));
    k.bei(lage(-0.1, 2, 0.1, -0.09), () => {
      buch(k, 4.2, 0.8, 5.2, FARBE.blaugrau, FARBE.creme);
      k.bei(amBoden(0, 0.81, 0), () => {
        k.blatt(kreis(1, 16), { farbe: FARBE.creme, linie: 1 });
        k.zug(Array.from({ length: 15 }, (_, i): P2 => { const w = -0.5 + (i / 14) * 4.2; return [Math.cos(w) * 1.7, Math.sin(w) * 0.45 + Math.cos(w) * 0.4]; }), FARBE.terrakotta, 3.6, 0.01);
      });
    });
  });

  // Aufgeschlagenes Heft mit dem Bauplan.
  schatten(k, FLECK.kasten, 31, 6.2, 3, 3.6);
  k.bei(lage(31, 0, 6.2, -0.1), () => {
    k.quader(4.8, 0.12, 6, { farbe: FARBE.pflaume, muster: 'stift', linie: 1.2 });
    k.bei(lage(0, 0.12, 0), () => k.quader(4.6, 0.5, 5.8, { farbe: FARBE.creme, muster: 'papier', linie: 1 }));
    k.bei(amBoden(0, 0.626, 0), () => k.blatt(rechteck(4.5, 5.7), { muster: 'heftseite', linie: 0.9 }));
    const ringe = fein ? 11 : 7;
    for (let i = 0; i < ringe; i++) {
      const x = -2 + (i * 4) / (ringe - 1);
      k.schlauch([[x, 0.3, -2.85], [x, 0.68, -2.95], [x, 0.76, -2.7], [x, 0.62, -2.5]], 0.05, 4, { farbe: FARBE.tinte, linie: 0 });
    }
  });

  // Leimflasche. Ohne sie hielte hier gar nichts.
  schatten(k, FLECK.rund, 30.4, 13.4, 2, 2);
  k.bei(lage(30.4, 0, 13.4), () => {
    k.drehkoerper([[0, 0], [1.3, 0], [1.4, 0.2], [1.4, 3.4], [1.1, 4.1], [0.55, 4.4], [0, 4.4]], ecken, { farbe: FARBE.creme, muster: 'papier', linie: 1.4 });
    k.drehkoerper([[1.415, 0.8], [1.415, 2.7]], ecken, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1 });
    k.drehkoerper([[0.62, 4.3], [0.62, 4.8], [0.3, 5.1], [0.14, 6.1], [0, 6.15]], 8, { farbe: FARBE.terrakotta, linie: 1.2 });
    for (const w of [-Math.PI / 2, 0.4]) k.bei(lage(Math.sin(w) * 1.44, 1.75, Math.cos(w) * 1.44, w), () => { k.blatt(kreis(0.62, 12), { farbe: FARBE.creme, linie: 1 }); k.zug([[0, 0.34], [-0.26, -0.05], [-0.1, -0.32], [0.14, -0.3], [0.26, -0.05]], FARBE.terrakotta, 3, 0.01, true); });
  });

  // Drei Stifte, zwei unten, einer darauf.
  schatten(k, FLECK.kasten, 30.6, 19.4, 3.6, 1.1);
  const stift = (y: number, zz: number, farbe: string, s: 1 | -1): void => k.bei(lage(30.6, y, 19.4 + zz, (s > 0 ? 0 : Math.PI) + (z() - 0.5) * 0.1), () => {
    k.schlauch([[-3, 0, 0], [2.1, 0, 0]], 0.25, 6, { farbe, muster: 'papier', linie: 1.1 });
    k.schlauch([[2.1, 0, 0], [2.8, 0, 0]], (t) => 0.25 * (1 - t * 0.68), 6, { farbe: FARBE.holz, linie: 1.1 });
    k.schlauch([[2.8, 0, 0], [3.1, 0, 0]], (t) => 0.08 * (1 - t * 0.9), 6, { farbe, linie: 1 });
  });
  stift(0.25, -0.32, FARBE.terrakotta, 1); stift(0.25, 0.32, FARBE.laub, -1); stift(0.67, 0, FARBE.senf, 1);
}

// ---------------------------------------------------------------- Zimmer

function zimmerboden(k: Bastler): void {
  k.bei(amBoden(MX, TIEF - 0.1, MZ), () => k.blatt(rechteck(190, 150), { farbe: '#c79d77', muster: 'tischholz' }));
  for (const [i, [r, farbe]] of ([[36, FARBE.blaugrau], [29, FARBE.creme], [22, FARBE.terrakotta], [13, FARBE.creme]] as const).entries()) {
    k.bei(amBoden(MX, TIEF + i * 0.12, MZ), () => k.blatt(kreis(r, 28), { farbe, muster: 'stift', linie: 2 }));
  }
  k.bei(amBoden(MX, TIEF + 0.7, MZ), () => k.fleck(FLECK.kasten, 29, 21, FARBE.tinte, 0.5, 0.5));
}

function geschenk(k: Bastler, b: number, h: number, t: number, farbe: string, band: string): void {
  const stoff: Anstrich = { farbe: band, muster: 'stoff', linie: 0.8 }, d = Math.min(b, h) * 0.13;
  k.quader(b, h, t, { farbe, muster: 'stift', linie: 1.7 });
  k.quader(d * 2, h + 0.05, t + 0.1, stoff);
  k.bei(lage(0, h * 0.5 - d, 0), () => k.quader(b + 0.1, d * 2, t + 0.1, stoff));
  for (const s of [-1, 1]) k.bei(lage(s * 0.1, h + 0.05, 0, 0, 0, s * -0.55), () => {
    const r = Math.min(b, 3) * 0.28;
    k.schlauch([[0, 0, 0], [s * 0.1 * r, r * 0.9, 0], [s * r * 0.8, r * 1.3, 0], [s * r * 0.9, r * 0.6, 0], [0, 0, 0]], r * 0.17, 5, { farbe: band, linie: 1.2 });
  });
}

/** Hinter dem Alien. Von E0 aus schaut man flach hinüber, vom Rand aus darüber hinweg; das Regal reicht für beides. */
function regal(k: Bastler): void {
  const b = 38, hoch = 27;
  k.bei(lage(9, 0, 42), () => {
    for (const x of [-b / 2, b / 2]) k.bei(lage(x, TIEF, 0), () => k.quader(1, hoch - TIEF, 6, REGALHOLZ));
    k.bei(lage(0, TIEF, 3), () => k.quader(b, hoch - TIEF, 0.2, { farbe: '#8d6a50', muster: 'tischholz', linie: 0 }));
    for (const y of [-9, -2.5, 4, 11, 18.5, 26.4]) k.bei(lage(0, y, 0), () => k.quader(b, 0.7, 6, REGALHOLZ));
    const auf = (y: number, ...dinge: (readonly [number, number, number, string, string, number])[]): void => {
      for (const [x, bb, h, farbe, band, dreh] of dinge) {
        k.bei(lage(x, y + 0.7, -0.4, dreh), () => geschenk(k, bb, h, 3.8, farbe, band));
        k.bei(amBoden(x, y + 0.73, -0.4), () => k.fleck(FLECK.kasten, bb / 2 + 0.6, 2.5, FARBE.tinte, 0.45, 0.4));
      }
    };
    auf(4, [-13, 6.4, 3.4, FARBE.senf, FARBE.pflaume, 0.05], [-4, 4.4, 4.2, FARBE.blaugrau, FARBE.creme, -0.1], [6, 7, 2.8, FARBE.creme, FARBE.terrakotta, 0.03], [14, 3.8, 4, FARBE.pflaume, FARBE.senf, 0.12]);
    auf(11, [-14, 4, 4.4, FARBE.terrakotta, FARBE.creme, 0.1], [-6.4, 6, 3.2, FARBE.blattgruen, FARBE.pflaume, -0.06], [12.8, 6, 3.8, FARBE.blaugrau, FARBE.senf, 0.08]);
    auf(18.5, [-11, 7.4, 3, FARBE.creme, FARBE.blaugrau, 0.04], [0.4, 4, 4.4, FARBE.senf, FARBE.terrakotta, -0.12], [10, 5.6, 3.6, FARBE.terrakotta, FARBE.blattgruen, 0.07]);
    let x = 0.4;
    for (const [i, farbe] of [FARBE.pflaume, FARBE.senf, FARBE.terrakotta, FARBE.creme, FARBE.laub].entries()) {
      const bb = 0.9 + (i % 3) * 0.25, h = 4.4 + ((i * 7) % 4) * 0.3;
      k.bei(lage(x + bb / 2, 11.7, -0.6, 0, 0, i === 4 ? 0.2 : 0), () => k.quader(bb, h, 3.4, { farbe, muster: 'stift', linie: 1.5 }));
      x += bb + (i === 3 ? 0.95 : 0.08);
    }
  });
}

function fenster(k: Bastler): void {
  // Die Zeichenebene schaut zum Tisch, also nach −z; ihr x läuft deshalb nach links.
  k.bei(lage(41, 15, 44, Math.PI), () => {
    k.blatt(rechteck(15, 17), { farbe: '#9cc4cf', licht: [0.42, 0.1] });
    k.bei(lage(3, 3.6, 0.02), () => k.blatt(kreis(2.2, 20), { farbe: FARBE.creme, licht: [0.3, 1.15], linie: 0 }));
    for (const [x, y, b] of [[-3.6, 4.4, 2.6], [1.6, -3, 3.2]] as const) for (const [dx, r] of [[-0.6, 0.42], [0, 0.62], [0.6, 0.4]] as const) {
      k.bei(lage(x + dx * b, y, 0.03 + dx * 0.01), () => k.blatt(kreis(r * b * 0.6, 12), { farbe: FARBE.creme, licht: [0.2, 0] }));
    }
    for (const y of [-9.1, -0.3, 8.5]) k.bei(lage(0, y, 0.2), () => k.quader(16.4, y === -0.3 ? 0.55 : 0.9, 0.5, RAHMEN));
    for (const x of [-7.8, 0, 7.8]) k.bei(lage(x, -8.7, 0.2), () => k.quader(x ? 0.9 : 0.55, 17.6, 0.5, RAHMEN));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.bei(lage(s * (7.5 + i * 1.05), -9.6, 0.9 + (i % 2) * 0.3), () => k.quader(1.1, 19.6, 0.4, { farbe: i % 2 ? '#c98b7d' : FARBE.terrakotta, muster: 'stoff', linie: 1.4 }));
    k.bei(lage(0, 10.1, 1), () => k.quader(22, 0.5, 0.5, { farbe: FARBE.holzTief, linie: 1.5 }));
  });
}

function pflanze(k: Bastler, z: Zufall, ecken: number): void {
  k.bei(lage(-19, 0, 31), () => {
    k.bei(lage(0, TIEF, 0), () => k.drehkoerper([[4, 0], [4, 0.5], [1.2, 1.2], [1.1, 13], [4.2, 14], [4.2, 14.6], [0, 14.6]], ecken, REGALHOLZ));
    k.drehkoerper([[0, -3.4], [2.7, -3.4], [3.5, 1.8], [4, 1.9], [4, 3.1], [3.5, 3.2], [3.4, 2.6], [0, 2.6]], ecken + 2, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.8 });
    const halb: P2[] = [[0, 0], [0.24, 0.12], [0.36, 0.36], [0.33, 0.62], [0.18, 0.86], [0, 1]];
    for (let i = 0; i < 13; i++) {
      const w = i * 2.4, weit = 1 + (i / 13) * 3.6, hoch = 14 - (i / 13) * 8 + z(), l = 4.4 + z() * 1.7, farbe = i % 3 ? FARBE.laub : FARBE.blattgruen;
      const ex = Math.sin(w) * weit, ez = Math.cos(w) * weit;
      k.schlauch([[ex * 0.1, 2.5, ez * 0.1], [ex * 0.35, 2.5 + hoch * 0.45, ez * 0.35], [ex, 2.5 + hoch * 0.8, ez]], 0.13, 5, { farbe: FARBE.laubTief, linie: 0.9 });
      // Vom Stielende nach außen geneigt; zwei Hälften, an der Mittelrippe geknickt.
      k.bei(lage(ex, 2.5 + hoch * 0.8, ez, w + Math.PI, -0.35 - (i / 13) * 0.75), () => {
        for (const s of [1, -1] as const) k.bei(lage(0, 0, 0, s * -0.38), () => {
          const form = halb.map(([x, y]): P2 => [x * l * s, y * l]);
          k.blatt(s < 0 ? form.reverse() : form, { farbe, muster: 'stift', linie: 1.6 });
        });
      });
    }
  });
}

/** Pinnwand hinter dem Karton. Man sieht sie vom Rand aus und mit der Kamera des Aliens über die Rückwand hinweg. */
function pinnwand(k: Bastler, z: Zufall): void {
  k.bei(lage(ARENA.b / 2, 11, -26), () => {
    k.bei(lage(0, -9, -0.4), () => k.quader(40, 19, 0.4, { farbe: FARBE.pappe, muster: 'pappe', linie: 1.8 }));
    const leiste: Anstrich = { farbe: FARBE.holz, muster: 'dielen', linie: 1.6 };
    for (const y of [-9.6, 9.6]) k.bei(lage(0, y, 0), () => k.quader(41.4, 1, 1, leiste));
    for (const x of [-20.2, 20.2]) k.bei(lage(x, -9.6, 0), () => k.quader(1, 20, 1, leiste));
    const zettel: readonly (readonly [number, number, number, number, Anstrich])[] = [
      [-14, 1.8, 7.6, 9, { muster: 'wirDrei' }], [-4.4, -1.6, 8, 8, { muster: 'heftseite' }], [4, 4.4, 5.2, 5.2, { farbe: FARBE.senf }],
      [5.4, -4, 5, 5, { farbe: FARBE.blattgruen }], [13.6, 0.6, 7, 7, { muster: 'herz' }], [-4.6, 6.2, 4.6, 3.2, { farbe: FARBE.blaugrau }],
    ];
    for (const [x, y, b, h, a] of zettel) k.bei(lage(x, y, 0.05, 0, 0, (z() - 0.5) * 0.16), () => {
      k.blatt(schnitt(-b / 2, -h / 2, b / 2, h / 2, z, 0.05), { ...a, linie: 1.5 });
      k.bei(lage(0, h / 2 - 0.5, 0.2), () => k.kugel(0.36, 8, { farbe: FARBE.terrakotta }));
    });
  });
}

function wimpel(k: Bastler, von: number, bis: number, y: number): void {
  const zahl = 16, toene = [FARBE.terrakotta, FARBE.senf, FARBE.blaugrau, FARBE.blattgruen, FARBE.pflaume];
  const ort = (t: number): P2 => [von + (bis - von) * t, y - Math.abs(Math.sin(t * Math.PI * 2)) * 3];
  k.zug(Array.from({ length: zahl + 1 }, (_, i) => ort(i / zahl)), FARBE.tinte, 2, 0.5);
  for (let i = 0; i < zahl; i++) {
    const a = ort((i + 0.12) / zahl), b = ort((i + 0.88) / zahl);
    k.blatt([[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 3.6], b, a], { farbe: toene[i % toene.length]!, muster: 'stift', linie: 1.6 }, [], 0.45);
  }
}

function seitenwaende(k: Bastler): void {
  // Rechts die Zimmertür.
  k.bei(lage(60, 0, 8, -Math.PI / 2), () => {
    k.bei(lage(0, TIEF, 0), () => k.quader(20, 40, 0.5, { farbe: '#8fb3bd', muster: 'tischholz', quer: true, linie: 1.8 }));
    for (const x of [-10.9, 10.9]) k.bei(lage(x, TIEF, 0.2), () => k.quader(2, 41, 1, RAHMEN));
    k.bei(lage(0, 22, 0.2), () => k.quader(25, 2.2, 1.2, RAHMEN));
    for (const [y, h] of [[4, 14], [-14, 14]] as const) for (const x of [-4.6, 4.6]) k.bei(lage(x, y, 0.3), () => k.quader(6.8, h, 0.25, { farbe: '#7fa8b4', muster: 'tischholz', quer: true, linie: 1.5 }));
    k.bei(lage(8.4, 0, 1), () => k.kugel(1, 10, { farbe: FARBE.senf, linie: 1.6 }));
    wimpel(k, -32, 32, 28);
  });
  k.bei(lage(-37, 0, 8, Math.PI / 2), () => {
    for (const [x, y, b, h, muster] of [[-13, 9, 11, 13, 'wirDrei'], [3, 12, 10, 10, 'herz'], [17, 8, 10, 12, 'heftseite']] as const) {
      k.bei(lage(x, y - h / 2 - 0.8, 0), () => k.quader(b + 1.6, h + 1.6, 0.5, { farbe: FARBE.holz, muster: 'dielen', linie: 1.8 }));
      k.bei(lage(x, y, 0.52), () => k.blatt(rechteck(b, h), { muster, linie: 1.4 }));
    }
    wimpel(k, -32, 32, 25);
  });
}

export function baueTisch({ guete }: Bauart): Modell {
  const fein = guete === 'hoch', ecken = fein ? 20 : 12, z = wuerfel(41), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'jagdtisch';
  k.bei(lage(0, -TISCHTIEFE, 0), () => {
    zimmerboden(k);
    platte(k, z);
    lampe(k, ecken);
    stiftebecher(k, ecken);
    klebeband(k, ecken);
    schere(k);
    rechteSeite(k, z, ecken, fein);
    regal(k);
    fenster(k);
    pflanze(k, z, fein ? 14 : 10);
    pinnwand(k, z);
    seitenwaende(k);
  });
  const { uniformen, entsorgen } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.9 : 0);
  return { gruppe, aktualisieren(dt) { uniformen.uZeit.value += dt; }, entsorgen };
}

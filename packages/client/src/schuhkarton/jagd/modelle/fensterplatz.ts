/**
 * Der Fensterplatz im Wohnzimmer: ein Fenster mit kurzen Vorhängen, durch das man wirklich in den Garten sieht, davor eine breite Bank mit Töpfen und einer Gießkanne.
 * Die große Pflanze lässt erst alles hängen. Ist sie gegossen, richtet sie sich auf, ihr Laub wölbt sich über die Bank, und eine Ranke rollt sich bis zum Boden ab.
 *
 * Maße und Stellen kommen aus jagd/fensterplatz.ts: Dort, wo sich das Laub wölbt, ist man versteckt, und die Ranke hängt, wo man klettert. Alles hängt an den Netzen des
 * Zimmers und kostet keinen Aufruf mehr. Was wächst, wird von seinem Ansatz aus gestreckt.
 */
import { Matrix4, type Bone } from 'three';

import { BLATTWERK, BLUMENFENSTER, FENSTERBANK, GIESSKANNE, GROSSER_TOPF, PFLANZE, RANKE } from '@brauweg/schuhkarton-kern/jagd/fensterplatz';
import type { Hochplatte, Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { PflanzeSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, FLECK, klemme, lage, wuerfel, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { AUSSENWAND, kreis, LEISTE, type Haus } from './formen';

const R = Math.PI / 2, OBEN = FENSTERBANK.y, F = BLUMENFENSTER, HOCH = F.oben - F.unten;
/** Hier kommt alles aus der Erde. */
const ERDE = { x: GROSSER_TOPF.x, y: OBEN + GROSSER_TOPF.h, z: GROSSER_TOPF.z } as const;
const GRUEN = [FARBE.laub, '#7fb06f', FARBE.laubTief, '#8cbb74'] as const, STIEL = '#4f7446', WELK = ['#b7a469', '#a59257', '#c2b27c'] as const;
const TON: Anstrich = { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.4 }, KRUME: Anstrich = { farbe: '#5b4236', muster: 'stoff', linie: 1 }, BLECH: Anstrich = { farbe: '#6f9fb0', muster: 'stift', linie: 1.3 };
/** Lack der Fensterbank; das Alien sieht sie durchscheinend, in einem dunkleren Ton (tischglas.ts). */
const LACK: Anstrich = { farbe: '#f3e7cd', muster: 'tischholz', linie: 1.4 };
const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });

// ---------------------------------------------------------------- Was steht: Fenster, Bank, Töpfe

/** Rahmen und Laibung stehen in der Mauer, die Vorhänge davor. Eine Scheibe ist wie überall im Haus nur ihr Glanz. */
export function fenster({ wohnzimmer: { k, oben } }: Haus): void {
  const mitte = F.unten + HOCH / 2, rahmen: Anstrich = { ...LEISTE, farbe: '#f6ead0', linie: 1.2 };
  k.an(oben, () => {
    // Die Laibung unten und oben; links und rechts baut sie schon die Wand.
    for (const y of [F.unten - 0.05, F.oben]) k.bei(lage(-AUSSENWAND / 2, y, F.z), () => k.quader(AUSSENWAND + 0.12, 0.06, F.breite, { ...LEISTE, linie: 1 }));
    k.bei(lage(-AUSSENWAND * 0.62, mitte, F.z, R), () => {
      for (const s of [-1, 1]) { k.bei(lage((s * (F.breite - 0.3)) / 2, -HOCH / 2, 0), () => k.quader(0.3, HOCH, 0.24, rahmen)); k.bei(lage(0, (s * (HOCH - 0.3)) / 2 - 0.15, 0), () => k.quader(F.breite - 0.6, 0.3, 0.24, rahmen)); }
      // Ein Pfosten, ein Kämpfer, und in jedem Flügel unten noch eine Sprosse.
      k.bei(lage(0, -HOCH / 2 + 0.3, 0), () => k.quader(0.26, HOCH - 0.6, 0.3, rahmen));
      k.bei(lage(0, 1.05, 0), () => k.quader(F.breite - 0.6, 0.24, 0.27, rahmen));
      for (const s of [-1, 1]) k.bei(lage((s * F.breite) / 4, 0, 0), () => {
        k.bei(lage(0, -0.95, 0), () => k.quader(F.breite / 2 - 0.4, 0.11, 0.14, { ...rahmen, linie: 1 }));
        for (const [x, y, b, h] of [[-0.75, -1.9, 0.18, 0.7], [-0.3, -1.95, 0.08, 0.6], [0.5, 0.05, 0.24, 0.75], [-0.5, 1.95, 0.2, 0.5]] as const) k.bei(lage(x, y, 0.02), () => k.fleck(FLECK.schein, b, h, '#ffffff', 0.38, 0.28, 0.3));
      });
      // Der Griff.
      k.bei(lage(0.02, -0.5, 0.17), () => { k.brett(0.13, 0.5, 0.05, { farbe: FARBE.senf, linie: 1 }); k.bei(lage(0.2, 0.26, 0.05, 0, 0, 0.1), () => k.brett(0.5, 0.13, 0.07, { farbe: FARBE.senf, linie: 1 })); });
    });
    // Stange, Ringe und zwei kurze Vorhänge, zur Seite geschoben. Sie enden über der Bank.
    k.schlauch([[0.34, F.oben + 0.62, F.z - F.breite / 2 - 1.35], [0.34, F.oben + 0.62, F.z + F.breite / 2 + 1.35]], 0.09, 7, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1.2 });
    for (const s of [-1, 1]) {
      k.bei(lage(0.34, F.oben + 0.62, F.z + s * (F.breite / 2 + 1.4)), () => k.kugel(0.2, 8, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }));
      k.bei(lage(0.02, F.oben + 0.62, F.z + s * (F.breite / 2 + 1.1), R), () => k.quader(0.12, 0.12, 0.6, { farbe: FARBE.holzTief, linie: 1 }));
      vorhang(k, F.z + s * (F.breite / 2 + 0.42), s);
    }
  });
}
/** Ein Stoff mit sechs Falten; er endet eine Handbreit über der Bank. */
function vorhang(k: Bastler, z: number, s: number): void {
  const n = 6, breit = 1.3, hoch = F.oben + 0.5, tief = OBEN + 0.28, x = (i: number): number => 0.34 + (i % 2 ? 0.12 : -0.12), stelle = (i: number): number => z + (i / n - 0.5) * breit * s;
  k.stueck(() => {
    for (let i = 0; i < n; i++) {
      // Jede Falte ist ein schmales Blatt, das abwechselnd nach vorn und nach hinten läuft.
      const dx = x(i + 1) - x(i), dz = stelle(i + 1) - stelle(i), l = Math.hypot(dx, dz);
      k.bei(lage(x(i), 0, stelle(i), Math.atan2(-dz, dx)), () => {
        k.blatt([[0, tief], [l, tief], [l, hoch], [0, hoch]], { farbe: i % 2 ? '#d9a08f' : '#e6b5a2', muster: 'stoff', gross: 2.4, linie: 1.1 });
        for (const y of [0.16, 0.3]) k.zug([[0, tief + y], [l, tief + y]], FARBE.creme, 3.2, s > 0 ? -0.01 : 0.01);
      });
      if (i % 2) k.bei(lage(0.34, hoch + 0.1, stelle(i)), () => k.schlauch(Array.from({ length: 7 }, (_, j) => [Math.sin(j * 1.05) * 0.14, Math.cos(j * 1.05) * 0.14, 0] as const), 0.03, 4, { farbe: FARBE.senf, linie: 0 }));
    }
  });
}

/** Die Bank aus lackiertem Holz, mit runder Kante, und darunter zwei Stützen, die sich an die Wand schmiegen: Unten läuft man hindurch. */
export function fensterbank(k: Bastler, { b, t, dicke }: Hochplatte): void {
  k.quader(b, dicke, t, LACK);
  k.bei(lage(b / 2 + 0.01, dicke / 2, 0, R), () => k.zug([[-t / 2 + 0.1, -0.05], [t / 2 - 0.1, -0.05]], '#c9b48a', 2.4, 0.004));
  for (const s of [-1, 1]) k.bei(lage(-b / 2, 0, s * (t / 2 - 0.55), 0), () => k.bei(lage(0, 0, 0.09), () => {
    k.platte([[0, -1.25], [0.2, -1.25], [0.32, -0.8], [0.7, -0.4], [1.5, -0.16], [1.7, 0], [0, 0]], 0.18, LACK, LACK, { ...LACK, farbe: '#d9c49a' });
    k.bogen(0.62, -0.74, 0.16, '#c9b48a', 2.2, 1.7, 5.2, 9);
  }));
}

/** Ein Topf aus Ton mit Rand. Der höchste steht umgedreht auf dem Boden: Über ihn kommt man hinauf, bevor die Ranke hängt. */
export function blumentopf(k: Bastler, { b, y: h }: Moebel, ecken: number): void {
  const r = b / 2, n = Math.max(9, ecken);
  if (h > 2) {
    k.drehkoerper([[r, 0], [r, 0.46], [r * 0.93, 0.5], [r * 0.86, h - 0.06], [r * 0.82, h], [0, h]], n, TON, 0.6);
    // Abzugsloch, ein Sprung und zwei Kalkränder: Der steht schon länger da.
    k.bei(amBoden(0, h + 0.006, 0), () => { k.blatt(kreis(0.13, 10), { farbe: FARBE.loch, linie: 1 }); k.bogen(0, 0, r * 0.6, '#a24c3d', 1.8, 0, 7, 16); });
    k.bei(lage(0, 0, 0, 1.2), () => k.bei(lage(0, 0, r * 0.93), () => { k.zug([[-0.05, 0.52], [0.05, 0.8], [-0.04, 1], [0.08, 1.24]], '#8c3f36', 1.8, 0.02); k.zug([[0.05, 0.8], [0.18, 0.92]], '#8c3f36', 1.4, 0.02); }));
    return;
  }
  k.drehkoerper([[0, 0], [r * 0.74, 0], [r * 0.9, h * 0.66], [r, h * 0.68], [r, h], [r * 0.88, h], [r * 0.86, h - 0.05], [0, h - 0.04]], n, h > 1 ? TON : { ...TON, farbe: h > 0.7 ? '#7fa7b4' : '#dba63c' }, 0.6);
  k.bei(amBoden(0, h - 0.03, 0), () => k.blatt(kreis(r * 0.85, n), KRUME));
  if (h > 1) {
    // Ein weißer Streifen mit Zacken.
    k.drehkoerper([[r * 0.8, h * 0.24], [r * 0.862, h * 0.46]], n, { farbe: FARBE.creme, muster: 'stift', linie: 1 });
    return;
  }
  k.bei(lage(0, h - 0.04, 0), () => (h > 0.7 ? tulpen(k, r) : rosette(k, r, n)));
}
/** Im mittleren Topf: drei Tulpen und ihre Blätter. */
function tulpen(k: Bastler, r: number): void {
  for (const [i, [x, z, h, farbe]] of ([[-0.14, 0.05, 1.05, '#c2604f'], [0.12, -0.12, 0.88, '#dba63c'], [0.08, 0.16, 0.7, '#a9557a']] as const).entries()) {
    k.schlauch([[x * 0.5, 0, z * 0.5], [x, h * 0.5, z], [x * 1.3, h, z * 1.3]], 0.035, 5, { farbe: STIEL, linie: 0.9 });
    k.bei(lage(x * 1.3, h - 0.02, z * 1.3, i), () => k.drehkoerper([[0, 0], [0.13, 0.05], [0.16, 0.16], [0.1, 0.3], [0, 0.27]], 7, { farbe, muster: 'stift', linie: 1.1 }, 0.4));
  }
  for (let i = 0; i < 5; i++) k.bei(lage(0, 0, 0, i * 1.26 + 0.3), () => k.bei(lage(0, 0, r * 0.3, 0, 0.34), () => k.blatt([[-0.05, 0], [0.05, 0], [0.09, 0.34], [0, 0.72], [-0.09, 0.34]], papp(GRUEN[i % 4]!, 1))));
}
/** Im kleinen Topf: eine Hauswurz. */
function rosette(k: Bastler, r: number, n: number): void {
  for (const [ring, zahl, kipp, l] of [[0, 8, 1.25, 0.3], [1, 6, 0.85, 0.25], [2, 4, 0.4, 0.2]] as const) for (let i = 0; i < (n > 10 ? zahl : zahl - 2); i++) k.bei(lage(0, 0.02 + ring * 0.05, 0, (i / (n > 10 ? zahl : zahl - 2)) * 2 * Math.PI + ring * 0.4), () => k.bei(lage(0, 0, r * 0.12, 0, kipp), () => k.blatt([[-0.04, 0], [0.04, 0], [0.09, l * 0.6], [0, l], [-0.09, l * 0.6]], { farbe: ['#7fa98c', '#94bd9a', '#b3d2a8'][ring]!, muster: 'stift', linie: 1, linienfarbe: '#8c3f63' })));
}

// ---------------------------------------------------------------- Was wächst und sich regt

/** Ein großes herzförmiges Blatt, der Stiel bei (0, 0), die Spitze oben. Von beiden Seiten zu sehen. */
function herzblatt(k: Bastler, g: number, farbe: string, linie = 1.2): void {
  k.blatt(([[0, 0.08], [0.26, -0.06], [0.5, 0.16], [0.46, 0.5], [0.24, 0.84], [0, 1.1], [-0.24, 0.84], [-0.46, 0.5], [-0.5, 0.16], [-0.26, -0.06]] as const).map(([x, y]): P2 => [x * g, y * g]), { farbe, muster: 'stift', linie });
  for (const z of [0.008, -0.008]) k.zug([[0, 0.08 * g], [0, 0.94 * g]], '#3f6340', 1.8, z);
  if (g > 0.6) for (const s of [-1, 1]) for (const [a, b] of [[0.28, 0.46], [0.52, 0.72]] as const) k.zug([[0, a * g], [s * 0.3 * g, b * g]], '#3f6340', 1.1, 0.008);
}
/** Ein Stiel in weitem Bogen aus der Topfmitte, am Ende ein Blatt, das sich über die Bank neigt. `weit`: so weit reicht der Bogen, `hoch`: so hoch steigt er, `tief`: so tief hängt sein Ende. */
function wedel(k: Bastler, winkel: number, weit: number, hoch: number, tief: number, g: number, farbe: string): void {
  k.bei(lage(0, 0, 0, winkel), () => {
    const p = ([[0, -0.05], [0.14, 0.45], [0.42, 0.86], [0.76, 1], [1, 0.92]] as const).map(([a, y]) => [0, y * hoch - Math.max(0, a - 0.7) * 3.3 * tief, 0.12 + a * weit] as const), ende = p.at(-1)!;
    k.schlauch(p, (q) => 0.055 - q * 0.02, 4, { farbe: STIEL, linie: 1 });
    // Je tiefer das Ende hängt, desto steiler zeigt das Blatt nach unten.
    k.bei(lage(ende[0], ende[1], ende[2] - 0.05, 0, R + 0.25 + tief * 0.55), () => herzblatt(k, g, farbe));
  });
}
/** Sechs Büschel nacheinander, das höchste zuletzt; zusammen wölben sie sich über BLATTWERK. Winkel 0 zeigt nach Süden, R in das Zimmer. */
const BUESCHEL: readonly (readonly (readonly [winkel: number, weit: number, hoch: number, tief: number, g: number])[])[] = [
  [[R, 1.45, 0.75, 0.75, 1.05], [R - 0.55, 1.45, 0.62, 0.62, 0.95], [R + 0.55, 1.5, 0.66, 0.66, 0.95]],
  [[0.3, 0.95, 0.72, 0.42, 0.9], [Math.PI - 0.25, 1.0, 0.72, 0.5, 0.95], [R + 0.95, 1.25, 0.9, 0.5, 0.9]],
  [[R - 0.28, 1.1, 1.12, 0.25, 1.05], [R + 0.3, 1.15, 1.18, 0.3, 1.0], [R - 0.95, 1.15, 1.0, 0.34, 0.95]],
  [[0.05, 0.6, 1.25, 0.1, 0.85], [Math.PI + 0.05, 0.62, 1.3, 0.12, 0.9], [-0.7, 0.5, 1.1, 0.1, 0.75], [Math.PI + 0.75, 0.5, 1.15, 0.1, 0.75]],
  [[R + 0.05, 0.62, 1.62, 0.06, 1.0], [0.62, 0.55, 1.5, 0.1, 0.9], [Math.PI - 0.7, 0.6, 1.55, 0.1, 0.9]],
  [[R - 0.6, 0.3, 1.9, 0.0, 0.8], [R + 0.8, 0.26, 2.05, 0.0, 0.85], [-R, 0.12, 1.8, 0.0, 0.7]],
];
/** So weit (Bogenmaß) schlagen die Büschel zum Stiel hoch, wenn das Alien hineingreift. Die, die nur ins Zimmer ragen, können es ganz; die übrigen rücken bloß zusammen. */
const SCHLAEGT_HOCH = [1.8, 0, 0.75, 0, 0.35, 0] as const;
/** So schmal ziehen sie sich dabei zusammen, und so schnell geht es auf und wieder zu (s). */
const ZUSAMMEN = { schmal: 0.46, auf: 0.18, zu: 0.6 } as const;
/** Fünf Stränge nebeneinander, so breit und so dick wie im Kern, dazwischen Schlingen als Sprossen, und Blätter daran. Gebaut von der Kante der Bank bis zum Boden. */
function ranke(k: Bastler): void {
  const z = wuerfel(17), n = 5, tief = OBEN - 0.04, breit = RANKE.t - 0.2, strang = (i: number, q: number): readonly [number, number, number] => [RANKE.x + Math.sin(q * 9 + i * 2) * 0.03, -q * tief, (i / (n - 1) - 0.5) * breit + Math.sin(q * 7 + i * 1.7) * 0.09];
  for (let i = 0; i < n; i++) {
    k.schlauch(Array.from({ length: 9 }, (_, j) => strang(i, (j / 8) * (i % 2 ? 0.97 : 1))), (q) => (i % 2 ? 0.05 : 0.07) - q * 0.02, 5, { farbe: i % 2 ? '#5d8a52' : STIEL, linie: 1.1 });
    for (let j = 0; j < 6; j++) {
      const q = 0.05 + ((j + (i % 2) * 0.5) / 6) * 0.94, [x, y, zz] = strang(i, q), s = (i + j) % 2 ? 1 : -1;
      if (q < 0.99) k.bei(lage(x + 0.09, y, zz, R, 0.12), () => k.bei(lage(0, 0, 0, 0, 0, Math.PI + s * (0.5 + z() * 0.5)), () => herzblatt(k, 0.3 + z() * 0.1, GRUEN[(i + j) % 4]!, 1)));
    }
  }
  // Sprossen: Jede verbindet zwei Stränge.
  for (let j = 0; j < 9; j++) { const i = j % (n - 1), q = 0.1 + j * 0.1, a = strang(i, q), b = strang(i + 1, q - 0.03); k.schlauch([a, [a[0] + 0.03, (a[1] + b[1]) / 2 - 0.07, (a[2] + b[2]) / 2], b], 0.03, 4, { farbe: '#5d8a52', linie: 0.8 }); }
}
/** Oben laufen die Stränge vom Topfrand über die Bank zur Kante. Sie wachsen mit dem Laub, nicht mit der Ranke, sonst zöge sie sich in die Länge. */
function anlauf(k: Bastler): void {
  const r = GROSSER_TOPF.b / 2, dx = RANKE.x - ERDE.x, dz = RANKE.z - ERDE.z, h = GROSSER_TOPF.h;
  for (let i = 0; i < 5; i++) {
    const zz = dz + (i / 4 - 0.5) * (RANKE.t - 0.2), w = (i / 4 - 0.5) * 1.1;
    k.schlauch([[0.2, 0, w * 0.2], [Math.cos(w) * r * 0.96, 0.08, Math.sin(w) * r * 0.96], [r + 0.12, -h * 0.36, zz * 0.86], [dx - 0.34, -h + 0.13, zz * 0.95], [dx - 0.1, -h + 0.07, zz], [dx, -h - 0.02, zz]], i % 2 ? 0.05 : 0.07, 5, { farbe: i % 2 ? '#5d8a52' : STIEL, linie: 1.1 });
  }
}

/** Trocken hängt alles über den Rand, und ein Blatt liegt schon auf der Bank. */
function welk(k: Bastler): void {
  for (const [i, [w, weit, hoch, tief, g]] of ([[R + 0.2, 0.85, 0.42, 0.62, 0.62], [0.35, 0.8, 0.36, 0.66, 0.56], [Math.PI - 0.3, 0.82, 0.4, 0.6, 0.58], [R - 0.7, 0.7, 0.62, 0.55, 0.5], [R + 1, 0.5, 0.78, 0.4, 0.46]] as const).entries()) wedel(k, w, weit, hoch, tief, g, WELK[i % 3]!);
  k.bei(amBoden(0, 0.012, 0), () => { for (const p of [[[-0.6, 0.1], [-0.2, 0.02], [0.1, 0.2], [0.55, 0.12]], [[-0.2, 0.02], [-0.1, -0.35], [0.2, -0.6]], [[0.1, 0.2], [0.05, 0.6]]] as const) k.zug(p.map(([x, y]): P2 => [x, y]), '#8d7158', 3); });
  k.bei(amBoden(1.3, -GROSSER_TOPF.h + 0.03, 0.75, 0.7), () => herzblatt(k, 0.5, WELK[1]));
}
/** Drei Blüten, wenn sie ganz ausgewachsen ist. */
function blueten(k: Bastler): void {
  for (const [i, [x, y, z]] of ([[0.62, 1.72, 0.5], [0.95, 1.36, -0.62], [0.1, 1.98, -0.12]] as const).entries()) k.bei(lage(x, y, z, R + i * 0.4 - 0.4, -0.5), () => {
    for (let j = 0; j < 5; j++) k.bei(lage(0, 0, 0, 0, 0, (j / 5) * 2 * Math.PI), () => k.blatt([[-0.05, 0.04], [0.05, 0.04], [0.15, 0.2], [0.09, 0.34], [-0.09, 0.34], [-0.15, 0.2]], papp(i === 1 ? '#f3e3bf' : '#d98fa5', 1.1), [], j * 0.004));
    k.bei(lage(0, 0, 0.02), () => k.kugel(0.075, 7, { farbe: FARBE.senf, linie: 1 }));
  });
}

/** Der Bauch der Kanne passt in ihr Möbel im Kern; der Ausguss steigt erst steil und reicht dann über den Topf. */
function kanne(k: Bastler): void {
  const r = GIESSKANNE.b / 2 - 0.02, h = GIESSKANNE.h, hinten = GIESSKANNE.t / 2;
  k.drehkoerper([[0, 0], [r, 0], [r, 0.07], [r * 0.95, 0.1], [r * 0.9, h - 0.12], [r * 0.94, h - 0.07], [r * 0.94, h], [0, h]], 14, BLECH, 0.6);
  k.bei(amBoden(0, h + 0.006, -r * 0.2), () => k.blatt(kreis(1, 12).filter(([, y]) => y <= 0.01).map(([x, y]): P2 => [x * r * 0.7, y * r * 0.62]), { farbe: '#34505a', linie: 1 }));
  // Eine Blume auf dem Bauch, zum Zimmer hin.
  k.bei(lage(r * 0.94, h * 0.48, 0, R), () => { for (let j = 0; j < 5; j++) k.bei(lage(Math.sin(j * 1.257) * 0.12, Math.cos(j * 1.257) * 0.12, 0.012), () => k.blatt(kreis(0.075, 7), { farbe: FARBE.creme, linie: 0.9 })); k.bei(lage(0, 0, 0.022), () => k.blatt(kreis(0.06, 7), { farbe: FARBE.senf, linie: 0.9 })); });
  k.schlauch([[0, 0.24, -r * 0.8], [0, 0.5, -r - 0.1], [0, 1.2, -r - 0.18], [0, 1.85, -r - 0.27], [0, 2.14, -r - 0.5], [0, 2.18, -r - 0.76]], (q) => 0.1 - q * 0.035, 7, BLECH);
  k.bei(lage(0, 2.18, -r - 0.74, 0, -R - 0.35), () => k.drehkoerper([[0.06, 0], [0.17, 0.16], [0.17, 0.2], [0, 0.22]], 10, { ...BLECH, farbe: FARBE.senf }));
  k.schlauch([[0, 0.16, r * 0.9], [0, 0.2, hinten - 0.05], [0, 0.6, hinten], [0, 1.02, hinten - 0.12], [0, 1.2, 0.12], [0, 1.02, -r * 0.6], [0, h - 0.04, -r * 0.72]], 0.055, 6, { ...BLECH, farbe: '#54808f' });
}
/** Fünf dünne Strahlen von der Brause in die Erde, gerechnet ab der Brause. */
function strahlen(k: Bastler): void {
  for (const x of [-0.11, -0.055, 0, 0.055, 0.11]) k.schlauch([[x, 0, 0], [x * 1.3, -0.1, -0.12], [x * 1.7, -0.3, -0.2], [x * 2, -0.58, -0.24]], 0.024, 4, { farbe: '#8fd0e6', linie: 0.8, linienfarbe: '#4f8fae', licht: [0.2, 0.3] });
  k.bei(amBoden(0, -0.55, -0.23), () => k.bogen(0, 0, 0.13, '#8fd0e6', 2.6, 0, 7, 9));
}

/** So weit neigt sie sich beim Gießen. */
const KIPPT = 0.26;
const weich = (t: number): number => { const k = klemme(t); return k * k * (3 - 2 * k); };
/** Schießt ein wenig über das Ziel hinaus und federt zurück, wie etwas Lebendiges. */
const treibt = (t: number): number => { const u = klemme(t) - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; };

export class Fensterplatz {
  private readonly welk: Bone;
  private readonly laub: readonly Bone[];
  private readonly anlauf: Bone;
  private readonly ranke: Bone;
  private readonly bluete: Bone;
  private readonly kanne: Bone;
  private readonly strahl: Bone;
  private stand: PflanzeSicht | null = null;
  private zeit = 0;
  private kippt = 0;
  private uhr = 0;
  private bild = '';
  private ruht = false;
  private readonly m = new Matrix4();

  constructor(h: Haus, private readonly sanft = false) {
    const { k } = h.wohnzimmer, bone = (name: string, bau: () => void): Bone => { const b = k.gelenk(`pflanze-${name}`); k.an(b, () => k.stueck(bau)); return b; };
    fenster(h);
    this.welk = bone('welk', () => welk(k));
    this.laub = BUESCHEL.map((alle, i) => bone(`laub-${i}`, () => { for (const [j, [w, weit, hoch, tief, g]] of alle.entries()) wedel(k, w, weit, hoch, tief, g, GRUEN[(i + j) % 4]!); }));
    this.anlauf = bone('anlauf', () => anlauf(k));
    this.ranke = bone('ranke', () => ranke(k));
    this.bluete = bone('bluete', () => blueten(k));
    this.kanne = bone('kanne', () => kanne(k));
    this.strahl = bone('strahl', () => strahlen(k));
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    const p = { x: (BLATTWERK.x0 + BLATTWERK.x1) / 2, z: (BLATTWERK.z0 + BLATTWERK.z1) / 2 + 0.4, weit: 3.4, oben: OBEN + 4 };
    for (const b of [this.welk, ...this.laub, this.anlauf, this.ranke, this.bluete, this.kanne, this.strahl]) yield [b, p];
  }
  /** Wie weit sie gewachsen ist, 0 bis 1. Zu wachsen braucht sie so lange wie im Kern; wer später dazukommt, sieht sie gleich fertig. */
  private get weite(): number { const s = this.stand; return !s || s.stufe === 'trocken' ? 0 : s.stufe === 'gewachsen' ? 1 : klemme((this.zeit - s.seit) / PFLANZE.waechst); }
  *verborgen(): Generator<Bone> {
    const w = this.weite;
    if (w > 0.35) yield this.welk;
    if (w <= 0) { yield* this.laub; yield this.anlauf; yield this.ranke; yield this.bluete; }
    if (!this.stand?.giesst) yield this.strahl;
  }
  /** Je Bild. */
  setze(p: PflanzeSicht, zeit: number): void { this.stand = p; this.zeit = zeit; }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number): boolean {
    this.uhr += dt;
    const w = this.weite, giesst = this.stand?.giesst ?? false, bild = `${w > 0.35} ${w <= 0} ${giesst}`, neu = bild !== this.bild, schwankt = this.schwankt;
    this.kippt = giesst ? Math.min(1, this.kippt + dt * 4) : Math.max(0, this.kippt - dt * 4);
    const ruht = (w <= 0 || w >= 1) && this.kippt === 0 && schwankt <= 0 && !neu;
    if (!ruht || !this.ruht) this.stelle();
    this.ruht = ruht;
    this.bild = bild;
    return neu;
  }
  neu(): void { this.kippt = 0; this.ruht = false; this.stelle(); }

  /** Eben griff das Alien hinein: 1 gleich danach, 0, wenn alles wieder zusammensteht. So lange ist man zu sehen, wie im Kern. */
  private get schwankt(): number { const s = this.stand; return s && s.stufe === 'gewachsen' ? klemme(1 - (this.zeit - s.schwanktSeit) / PFLANZE.schwankt) : 0; }

  private stelle(): void {
    const w = this.weite, { x, y, z } = ERDE, s = this.schwankt, seit = (1 - s) * PFLANZE.schwankt;
    // Die welken Blätter schrumpfen, während die neuen kommen.
    const alt = 1 - weich(w / 0.35), wuchs = (i: number): number => Math.max(0.001, treibt((w - 0.08 - i * 0.09) / 0.46));
    this.welk.matrix.copy(lage(x, y, z)).multiply(this.m.makeScale(Math.max(0.001, alt), Math.max(0.001, alt), Math.max(0.001, alt)));
    // Hineingegriffen schlagen sie zum Stiel hoch: Von oben liegt dann frei, wer darunter steckt, so lange, wie der Kern ihn zeigt.
    const hoch = s <= 0 ? 0 : weich(seit / ZUSAMMEN.auf) * weich((PFLANZE.schwankt - seit) / ZUSAMMEN.zu), eng = 1 - (1 - ZUSAMMEN.schmal) * hoch;
    this.laub.forEach((b, i) => {
      const g = wuchs(i), zittert = this.sanft ? 0 : hoch * Math.sin(seit * 11 + i) * 0.14 * Math.exp(-seit * 1.1);
      b.matrix.copy(lage(x, y, z, 0, zittert, SCHLAEGT_HOCH[i]! * hoch)).multiply(this.m.makeScale(g * eng, g * (1 + 0.12 * hoch), g * eng));
    });
    const a = wuchs(0);
    this.anlauf.matrix.copy(lage(x, y, z)).multiply(this.m.makeScale(a, a, a));
    // Zuletzt rollt sich die Ranke ab, von der Kante bis zum Boden.
    this.ranke.matrix.copy(lage(0, OBEN - 0.02, RANKE.z, 0, s * 0.03 * Math.sin(seit * 9))).multiply(this.m.makeScale(1, Math.max(0.001, weich((w - 0.34) / 0.66)), 1));
    const b = Math.max(0.001, treibt((w - 0.72) / 0.28));
    this.bluete.matrix.copy(lage(x, y, z)).multiply(this.m.makeScale(b * eng, b, b * eng));
    // Sie kippt über ihre vordere Kante.
    const vorn = GIESSKANNE.b / 2 - 0.02, kipp = weich(this.kippt) * KIPPT + (this.kippt >= 1 && !this.sanft ? Math.sin(this.uhr * 5) * 0.02 : 0), K = GIESSKANNE;
    this.kanne.matrix.copy(lage(K.x, OBEN, K.z - vorn, 0, -kipp)).multiply(lage(0, 0, vorn));
    const [ty, tz] = [2.06, -vorn - 0.92];
    this.strahl.matrix.copy(lage(K.x + 0.02, OBEN + ty * Math.cos(kipp) + (tz + vorn) * Math.sin(kipp), K.z - vorn - ty * Math.sin(kipp) + (tz + vorn) * Math.cos(kipp)));
  }
}

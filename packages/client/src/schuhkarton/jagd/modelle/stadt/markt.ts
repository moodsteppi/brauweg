/**
 * Wovon Tropfstadt lebt: die Wasserleitung mit dem gläsernen Wasserwerk und den Wohnungen am Steigrohr, der undichte Abfluss, der leuchtende Stein in seiner Maschine und das
 * Rathaus aus einer Quietscheente. Was stillsteht, baut `baueMarkt`; was sich dreht, fährt oder schwimmt, hängt an Gelenken (`Getriebe`). Das Glas selbst und das Wasser darin
 * sind durchsichtig und kommen aus wasser.ts.
 */
import type { Bone, Matrix4 } from 'three';

import { ABFLUSS, BAUPLAETZE, BAUCH, KANAL, KANALWASSER, LEITUNG, PFLASTER, ROHRHOF, ROHRWOHNUNGEN, STEINPLATZ, TONNEN, WASSERRAD, WASSERWERK } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { FLECK, lage, wuerfel, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis } from '../formen';
import { BUNT, glueht, HOLZ, KUPFER, MESSING, papp, R, schatten, STAHL, STEINLICHT, WARM } from './bau';

const P = PFLASTER, ST = STEINPLATZ, A = ABFLUSS, RAD = WASSERRAD, WERK = WASSERWERK, platz = (id: string) => BAUPLAETZE.find((p) => p.id === id)!;
type P3 = readonly [number, number, number];
type Ort = { readonly x: number; readonly y: number; readonly z: number };
/** z zeigt von `a` nach `b`. */
const entlang = (a: Ort, b: Ort): Matrix4 => lage(a.x, a.y, a.z, Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(a.y - b.y, Math.hypot(b.x - a.x, b.z - a.z)));
const zahnrad = (r: number, n: number): P2[] => Array.from({ length: n * 4 }, (_, i): P2 => { const w = ((i + 0.5) / (n * 4)) * 2 * Math.PI, q = i % 4 < 2 ? r : r * 0.82; return [Math.cos(w) * q, Math.sin(w) * q]; });
/**
 * Die Kraft: Aus dem Glas kommt die Achse nach Norden heraus, zwei Zahnräder tragen sie hinauf unter den Bauch, eine Stricknadel über den Kai, ein Gummiband hinab zum Pumpwerk.
 * `vor` liegt knapp vor dem Glas, sonst streifte man die Räder beim Vorbeigehen.
 */
const WELLE = { y: 2.4, vor: WERK.z - WERK.tief - 0.05, hinten: 1.02 } as const;

/** Je Teil ein Gelenk, damit nur gezeichnet wird, was im Bild ist (index.ts). */
export const baueMarkt = (k: Bastler, fein: boolean): Bone[] => [leitung, wasserwerk, rohrhof, abfluss, steinmaschine, pumpwerk, rathaus].map((bau) => { const g = k.gelenk('maschine'); k.an(g, () => bau(k, fein)); return g; });

// ---------------------------------------------------------------- Die Wasserleitung

/** Dasselbe Metall wie am Hahn oben: Man soll sehen, dass es zusammengehört. */
const CHROM: Anstrich = { farbe: '#c3d2d8', muster: 'stift', linie: 1 };
/** Ein Rohr mit runden Knien. An jedem Ende eines Knies sitzt eine Muffe aus Messing. */
function rohrzug(k: Bastler, punkte: readonly Ort[], r: number, ecken: number): void {
  const bogen = 0.17, weg: P3[] = [], muffen: [Ort, Ort][] = [], hin = (a: Ort, b: Ort, d: number): Ort => { const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); return { x: a.x + ((b.x - a.x) / l) * d, y: a.y + ((b.y - a.y) / l) * d, z: a.z + ((b.z - a.z) / l) * d }; }, dazu = ({ x, y, z }: Ort): void => { weg.push([x, y, z]); };
  punkte.forEach((p, i) => {
    const vor = punkte[i - 1], nach = punkte[i + 1];
    if (!vor || !nach) { dazu(p); return; }
    const a = hin(p, vor, bogen), b = hin(p, nach, bogen);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) { const u = 1 - t; dazu({ x: u * u * a.x + 2 * u * t * p.x + t * t * b.x, y: u * u * a.y + 2 * u * t * p.y + t * t * b.y, z: u * u * a.z + 2 * u * t * p.z + t * t * b.z }); }
    muffen.push([a, vor], [b, nach]);
  });
  k.stueck(() => k.schlauch(weg, r, ecken, CHROM));
  for (const [a, b] of muffen) k.stueck(() => k.bei(entlang(a, b).multiply(lage(0, 0, 0, 0, R)), () => k.drehkoerper([[r, -0.02], [r + 0.03, 0], [r + 0.03, 0.07], [r, 0.09]], ecken, MESSING)));
}
/** Eine Schelle mit zwei Drähten hinauf zum Bauch: Daran hängt die Leitung. */
function schelle(k: Bastler, x: number, y: number, z: number, laengsX: boolean, ecken: number): void {
  const r = LEITUNG.r;
  k.stueck(() => k.bei(lage(x, y, z, laengsX ? R : 0, R), () => k.drehkoerper([[r + 0.012, -0.03], [r + 0.024, -0.02], [r + 0.024, 0.02], [r + 0.012, 0.03]], ecken, papp('#c2604f', 0.8))));
}
function leitung(k: Bastler, fein: boolean): void {
  const n = fein ? 12 : 8, { r, herein, hinauf } = LEITUNG, oben = hinauf[hinauf.length - 1]!, knie = hinauf[hinauf.length - 2]!;
  rohrzug(k, herein, r, n); rohrzug(k, hinauf, r, n);
  // Sie kommt aus dem Grund des Kanals, mit einer Rosette wie im Bad.
  k.stueck(() => k.bei(lage(herein[0]!.x, 0, herein[0]!.z), () => k.drehkoerper([[r + 0.12, 0.014], [r + 0.09, 0.05], [r + 0.01, 0.08]], n, MESSING)));
  for (let i = 3; i + 2 < hinauf.length; i++) { const a = hinauf[i]!, b = hinauf[i + 1]!, l = Math.abs(b.x - a.x) + Math.abs(b.z - a.z), m = Math.max(1, Math.round(l / 1.3)); for (let j = 0; j < m; j++) { const t = (j + 0.5) / m; schelle(k, a.x + (b.x - a.x) * t, a.y, a.z + (b.z - a.z) * t, a.z === b.z, n); } }
  // Pfeile sagen, wohin es fließt, in der Farbe vom Kaltwasser.
  const pfeil = (m: Matrix4): void => k.bei(m, () => k.blatt([[-0.1, -0.022], [0.02, -0.022], [0.02, -0.055], [0.12, 0], [0.02, 0.055], [0.02, 0.022], [-0.1, 0.022]], { farbe: '#3f7fb0', linie: 0.8 }));
  for (const x of [2.5, 0.75]) pfeil(lage(x, hinauf[3]!.y, hinauf[3]!.z + r + 0.012, 0, 0, Math.PI));
  pfeil(lage(oben.x + r + 0.012, 3.72, oben.z, R, 0, R));
  // Das Steigrohr steht auf dem Hof und verschwindet oben im Wannenrand. Genau darüber steht der Hahn.
  k.stueck(() => k.bei(lage(oben.x, 0, oben.z), () => {
    k.drehkoerper([[0.2, ROHRHOF.y + 0.012], [0.17, ROHRHOF.y + 0.07], [r * 0.8, ROHRHOF.y + 0.12], [r * 0.8, knie.y - 0.14], [r + 0.01, knie.y - 0.1]], n, MESSING);
    k.drehkoerper([[r, oben.y - 0.34], [r + 0.05, oben.y - 0.3], [r + 0.06, oben.y - 0.2], [0.2, oben.y - 0.16], [0.215, oben.y - 0.02]], n, MESSING);
  }));
  for (let i = 0; i < 6; i++) { const w = (i / 6) * 6.283 + 0.3; k.bei(lage(oben.x + Math.cos(w) * 0.165, oben.y - 0.165, oben.z + Math.sin(w) * 0.165), () => k.drehkoerper([[0, -0.045], [0.028, -0.035], [0.028, 0]], 6, papp('#8f6226', 0.7))); }
  k.bei(lage(oben.x + 0.02, oben.y - 0.03, oben.z, 0, R), () => k.fleck(FLECK.schein, 0.62, 0.62, WARM, 0.05, 0.3));
}
/** Was am gläsernen Stück aus Metall ist: Flansche mit Schrauben, die Böcke darunter und das Gestell, das die Zahnräder trägt. */
function wasserwerk(k: Bastler, fein: boolean): void {
  const n = fein ? 20 : 12, r = LEITUNG.r, { x, y, z } = WERK;
  for (const s of [-1, 1]) {
    k.stueck(() => k.bei(lage(x + s * (WERK.halb - 0.07), y, z, 0, 0, -s * R).scale({ x: 1, y: 1, z: WERK.tief / WERK.hoch * 1.12 } as never), () => {
      k.drehkoerper([[0.31, -0.035], [0.37, -0.03], [0.37, 0.045], [0.24, 0.06], [r + 0.05, 0.11], [r + 0.03, 0.17], [r, 0.18]], n, MESSING);
      for (let i = 0; i < 8; i++) { const w = (i / 8) * 6.283 + 0.39; k.bei(lage(Math.cos(w) * 0.31, 0.05, Math.sin(w) * 0.31), () => k.drehkoerper([[0.03, 0], [0.03, 0.03], [0, 0.035]], 6, papp('#8f6226', 0.7))); }
    }));
    // Es liegt auf zwei Böcken aus Bleistiften im Kanal.
    for (const q of [-1, 1]) k.stueck(() => k.schlauch([[x + s * 0.44, 0.02, z + q * 0.24], [x + s * 0.34, y - WERK.hoch + 0.04, z + q * 0.08]], 0.032, 6, papp(q > 0 ? '#eab04a' : '#e2694f', 0.9)));
  }
  // Wo die Achse herauskommt, sitzt eine Stopfbuchse.
  k.stueck(() => k.bei(lage(x, y, z - WERK.tief + 0.03, 0, -R), () => k.drehkoerper([[0.13, 0], [0.12, 0.03], [0.07, 0.04], [0.06, 0.06]], 10, MESSING)));
  k.stueck(() => k.schlauch([[x, y, z - RAD.breit / 2], [x, y, z - WERK.tief], [x, y, WELLE.vor - 0.05]], 0.034, 7, STAHL));
  // Das Gestell: zwei Holme aus Haarnadeln hinauf zum Bauch, dahinter läuft die Stricknadel zum Pumpwerk.
  for (const s of [-1, 1]) k.stueck(() => k.schlauch([[x + s * 0.1, y - 0.06, WELLE.vor + 0.034], [x + s * 0.13, 1.8, WELLE.vor + 0.034], [x + s * 0.1, BAUCH.y + 0.01, WELLE.vor + 0.034]], 0.018, 5, STAHL));
  k.stueck(() => k.schlauch([[x, WELLE.y, WELLE.vor + 0.05], [x, WELLE.y, WELLE.hinten - 0.06]], 0.024, 7, STAHL));
  for (const zz of [WELLE.hinten + 0.16]) k.stueck(() => { for (const s of [-1, 1]) k.linie([x + s * 0.13, BAUCH.y + 0.02, zz], [x, WELLE.y, zz], 3, '#8f86ad'); });
  // Ein Emailschild wie an einem alten Wasserwerk.
  k.bei(lage(x + 0.02, y - WERK.hoch - 0.06, z + 0.2, 0, -0.1), () => { k.blatt(kasten(0.46, 0.17), papp('#3f7fb0', 1.1)); k.blatt(kasten(0.41, 0.12), { farbe: '#fdf8ec', linie: 0.6 }, [], 0.011); for (let i = 0; i < 3; i++) k.zug([[-0.15, 0.03 - i * 0.03], [-0.08, 0.045 - i * 0.03], [0, 0.03 - i * 0.03], [0.08, 0.045 - i * 0.03], [0.15, 0.03 - i * 0.03]], '#3f7fb0', 1.6, 0.022); });
}

// ---------------------------------------------------------------- Der Hof am Steigrohr

/**
 * Die beste Lage der Stadt: Türmchen aus Parfümdeckeln, Fingerhüten und Pillendosen das Steigrohr entlang, bis dorthin, wo es im Wannenrand verschwindet. Unten zwei auf dem
 * Hof, die übrigen hängen am Rohr, jedes mit Balkon und Laterne und einer Leiter zum nächsten.
 */
function rohrhof(k: Bastler, fein: boolean): void {
  const n = fein ? 13 : 8, H = ROHRHOF, b = H.x1 - H.x0, t = H.z1 - H.z0, mx = (H.x0 + H.x1) / 2, mz = (H.z0 + H.z1) / 2, rohr = LEITUNG.hinauf[LEITUNG.hinauf.length - 1]!;
  k.bei(lage(mx, P, mz), () => {
    k.stueck(() => k.quader(b - 0.02, H.y - P, t - 0.02, papp('#e6dcd0', 1.4)));
    // Obenauf ein Muster aus ganzen Mosaiksteinen, ringsum eine Kante aus Messing.
    const m = 4, l = Math.round(t / 0.22); for (let i = 0; i < m; i++) for (let j = 0; j < l; j++) k.bei(lage(-b / 2 + ((i + 0.5) / m) * b, H.y - P + 0.013, -t / 2 + ((j + 0.5) / l) * t, 0, -R), () => k.blatt(kasten(b / m - 0.03, t / l - 0.03), { farbe: (i + j) % 2 ? '#7fb7c9' : (i * j) % 3 ? '#fdf8ec' : '#e8a04b', linie: 0.6, linienfarbe: '#5a4d70' }));
    k.linie([b / 2 - 0.012, H.y - P + 0.016, -t / 2], [b / 2 - 0.012, H.y - P + 0.016, t / 2], 2.6, '#d9a548');
  });
  const farben = ['#f3b9c6', '#bfe3d0', '#f7e3a6', '#c9c4ec', '#f2cdb0', '#b9dcec'];
  ROHRWOHNUNGEN.forEach((w, i) => {
    const steht = w.y0 === H.y, hinaus = steht ? R : w.z > rohr.z ? 0 : Math.PI, h = w.y - w.y0, farbe = farben[i]!, r = w.r;
    k.stueck(() => k.bei(lage(w.x, w.y0, w.z, hinaus), () => {
      if (steht) k.drehkoerper([[r - 0.01, 0.012], [r - 0.01, h * 0.74], [r - 0.03, h * 0.78]], n, papp(farbe, 1.2)); else k.drehkoerper([[0, -0.24], [0.05, -0.2], [r * 0.6, -0.1], [r, 0], [r, h * 0.62], [r * 0.9, h * 0.7]], n, papp(farbe, 1.3));
      const dach = steht ? h * 0.74 : h * 0.64, spitze = steht ? h - 0.07 : h + 0.02;
      k.drehkoerper([[r * 1.08, dach], [r * 0.86, dach + (spitze - dach) * 0.4], [r * 0.4, dach + (spitze - dach) * 0.85], [0, spitze]], n, i % 2 ? MESSING : KUPFER); k.bei(lage(0, spitze + 0.02, 0), () => k.kugel(0.03, 6, glueht(WARM, 1.2)));
      if (steht) { for (let y = 0.46; y < h * 0.7; y += 0.36) k.drehkoerper([[r - 0.01, y - 0.02], [r + 0.012, y], [r - 0.01, y + 0.02]], n, MESSING); tuerchen(k, r - 0.004, BUNT[(i * 3 + 2) % 8]!); }
      for (let y = steht ? 0.58 : 0.16; y < dach - 0.07; y += 0.36) for (const s of steht ? [-1, 0, 1] : [-1, 0, 1, 2.86]) k.bei(lage(Math.sin(s * 1.1) * r, y, Math.cos(s * 1.1) * r, s * 1.1), () => fensterchen(k, 0.058, (i + Math.round(s)) % 3 ? WARM : STEINLICHT, 0.006));
    }));
    if (steht) return;
    // Woran sie hängt: ein Arm aus Messing, um das Rohr gebogen.
    k.stueck(() => { k.schlauch([[rohr.x, w.y0 + 0.05, rohr.z], [w.x, w.y0 + 0.05, w.z]], 0.026, 5, MESSING); k.bei(lage(rohr.x, w.y0 + 0.05, rohr.z), () => k.drehkoerper([[LEITUNG.r + 0.012, -0.04], [LEITUNG.r + 0.03, 0], [LEITUNG.r + 0.012, 0.04]], n, MESSING)); });
    balkon(k, lage(w.x + Math.sin(hinaus) * r * 0.86, w.y0 + 0.02, w.z + Math.cos(hinaus) * r * 0.86, hinaus), 0.17, BUNT[(i * 2 + 1) % 8]!);
    k.bei(lage(w.x + Math.sin(hinaus) * (r + 0.14), w.y0 - 0.09, w.z + Math.cos(hinaus) * (r + 0.14)), () => { k.kugel(0.034, 6, glueht(WARM, 1.2, 0.6)); k.fleck(FLECK.schein, 0.22, 0.22, WARM, 0, 0.4); });
  });
  // Leitern aus Streichhölzern, vom Hof von Balkon zu Balkon.
  const x = rohr.x + 0.42; k.stueck(() => { for (const [y0, y1, z0, z1] of [[H.y + 0.02, 2.88, rohr.z - 0.76, rohr.z - 0.66], [2.9, 3.74, rohr.z - 0.62, rohr.z - 0.66]] as const) { const m = Math.round((y1 - y0) / 0.13); for (const s of [-1, 1]) k.linie([x + s * 0.06, y0, z0], [x + s * 0.06, y1, z1], 2, '#e6c594'); for (let i = 1; i < m; i++) { const q = i / m, y = y0 + (y1 - y0) * q, z = z0 + (z1 - z0) * q; k.linie([x - 0.06, y, z], [x + 0.06, y, z], 1.6, '#e6c594'); } } });
}

// ---------------------------------------------------------------- Der Abfluss

/** Der zweite Gast vom Bad: Er kommt mitten aus dem Bauch und geht in den Boden, und dicht ist er schon lange nicht mehr. Die Leute darunter haben ihn verbunden wie ein krankes Bein. */
function abfluss(k: Bastler, fein: boolean): void {
  const n = fein ? 18 : 11, r = A.r - 0.03;
  k.bei(lage(A.x, 0, A.z), () => {
    schatten(k, 0, P + 0.004, 0, 1.3, 1.3, 0.5, FLECK.rund);
    k.stueck(() => k.drehkoerper([[r + 0.16, P + 0.014], [r + 0.13, P + 0.06], [r + 0.02, P + 0.1]], n, papp('#8d99a0')));
    k.stueck(() => k.drehkoerper([[r, P + 0.05], [r, A.y - 0.06]], n, { farbe: '#9fa9ad', muster: 'stift', linie: 0 }));
    for (const y of [0.92, 1.94]) k.stueck(() => k.drehkoerper([[r, y - 0.09], [r + 0.045, y - 0.07], [r + 0.05, y + 0.07], [r, y + 0.09]], n, papp('#a87f58')));
    k.stueck(() => k.drehkoerper([[r, A.y - 0.34], [r + 0.09, A.y - 0.3], [r + 0.1, A.y - 0.14], [r + 0.24, A.y - 0.1], [r + 0.27, A.y - 0.012]], n, papp('#a4b0b4', 1.4)));
    k.stueck(() => k.drehkoerper([[r + 0.1, A.y - 0.2], [r + 0.15, A.y - 0.17], [r + 0.1, A.y - 0.13]], n, papp('#c2604f', 1)));
    for (let i = 0; i < 8; i++) { const w = (i / 8) * 6.283 + 0.2; k.bei(lage(Math.cos(w) * (r + 0.18), A.y - 0.1, Math.sin(w) * (r + 0.18)), () => k.drehkoerper([[0, -0.05], [0.032, -0.04], [0.032, 0]], 6, papp('#7f8f9c', 0.7))); }
    // Pflaster, Klebeband und ein Gummi: Jeder hat einmal geholfen.
    k.stueck(() => k.bei(lage(0, 1.44, 0, 0, 0.12, 0.05), () => k.drehkoerper([[r + 0.012, -0.12], [r + 0.02, -0.1], [r + 0.02, 0.1], [r + 0.012, 0.12]], n, { farbe: '#d8c49a', muster: 'stoff', linie: 1 })));
    k.stueck(() => k.bei(lage(0, 2.26, 0, 0, -0.1, 0.06), () => k.drehkoerper([[r + 0.012, -0.05], [r + 0.026, 0], [r + 0.012, 0.05]], n, papp('#c2604f', 1))));
    for (const [w, y, dreh] of [[-1.75, 1.2, 0.5], [-0.95, 1.72, -0.4], [2.9, 2.12, 0.3]] as const) k.bei(lage(Math.cos(w) * (r + 0.03), y, Math.sin(w) * (r + 0.03), R - w, 0, dreh), () => { for (const q of [0, R]) k.bei(lage(0, 0, q ? 0.014 : 0, 0, 0, q), () => k.blatt([[-0.17, -0.045], [0.17, -0.045], [0.17, 0.045], [-0.17, 0.045]], { farbe: '#eec3a0', muster: 'stoff', linie: 0.9 })); });
    // Wo es ausläuft, wächst Moos und ist das Metall grün.
    for (const [w, y, l] of [[-1.3, 2.4, 0.5], [0.4, 1.8, 0.42], [2.2, 1.8, 0.6], [-2.4, 1.3, 0.5]] as const) k.bei(lage(Math.cos(w) * (r + 0.012), y, Math.sin(w) * (r + 0.012), R - w), () => k.blatt([[-0.06, 0], [0.07, 0], [0.05, -l * 0.6], [0.01, -l], [-0.03, -l * 0.5]], papp('#6fae8d', 0)));
  });
  // Filmdosen, Deckel obenauf. Von der einen auf die nächste kommt man aufs Dach.
  TONNEN.forEach((w, i) => k.stueck(() => k.bei(lage(w.x, P, w.z), () => {
    const h = w.y - P, farbe = ['#4d4668', '#b98540', '#5f7f8a'][i]!, q = w.r - 0.02;
    k.drehkoerper([[q, 0.012], [q, h - 0.1]], n, papp(farbe, 1.2));
    for (let y = 0.14; y < h - 0.2; y += 0.2) k.drehkoerper([[q, y - 0.02], [q + 0.014, y], [q, y + 0.02]], n, papp(farbe, 0.7));
    k.drehkoerper([[q, h - 0.11], [q + 0.018, h - 0.1], [q + 0.018, h - 0.01], [q, h], [0, h]], n, papp(['#d9d3c4', '#e2694f', '#d9d3c4'][i]!, 1.1));
    k.bei(lage(-0.05, h * 0.42, q + 0.006, 0, 0, 0.12), () => k.blatt(kasten(0.22, 0.16), { farbe: '#efe2c4', muster: 'papier', linie: 0.8 }));
  })));
  // Was danebengeht, läuft durch eine Rinne im Pflaster zum Kanal.
  const l = A.z - r - 0.14 - KANAL.z1; k.bei(lage(A.x, P + 0.014, KANAL.z1 + l / 2, 0, -R), () => { k.blatt(kasten(0.2, l), { farbe: '#6d6684', linie: 0.9 }); k.blatt(kasten(0.13, l), { farbe: '#5f93a8', licht: [0.05, 0.12] }, [], 0.011); });
}
function tuerchen(k: Bastler, vor: number, farbe: string): void {
  const bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 5 }, (_, i): P2 => { const w = ((i + 0.5) / 5) * Math.PI; return [Math.cos(w) * r, h + Math.sin(w) * r]; }), [-r, h], [-r, 0]];
  k.bei(lage(0, 0.01, vor), () => { k.blatt(bogen(0.13, 0.36), papp('#f7efdc', 1), [], 0.014); k.blatt(bogen(0.1, 0.34), { farbe, muster: 'dielen', linie: 0.9, gross: 0.5 }, [], 0.026); k.blatt(kreis(0.03, 6).map(([a, b]): P2 => [a, b + 0.36]), glueht(WARM, 0.9), [], 0.038); });
}
/** Ein halber Knopf mit Geländer, nach +z. */
export function balkon(k: Bastler, m: Matrix4, r: number, farbe: string): void {
  k.stueck(() => k.bei(m, () => {
    const um = Array.from({ length: 9 }, (_, i): P2 => { const w = (i / 8) * Math.PI; return [Math.cos(w) * r, Math.sin(w) * r]; });
    k.bei(lage(0, 0, 0, 0, R), () => k.platte(um, 0.03, papp(farbe, 1), papp(farbe, 1), papp(farbe, 0)));
    for (let i = 0; i < 9; i++) { const [x, z] = um[i]!; if (i % 2 === 0) k.linie([x, 0.03, z], [x, 0.17, z], 1.2, '#d9a548'); if (i) k.linie([um[i - 1]![0], 0.17, um[i - 1]![1]], [x, 0.17, z], 1.8, '#d9a548'); }
  }));
}

// ---------------------------------------------------------------- Der Stein

/** Der Stein schwebt in dieser Höhe. */
const MITTE = 1.46;
function steinmaschine(k: Bastler, fein: boolean): void {
  const n = fein ? 22 : 14, { r, y } = ST.stufe, q = ST.r;
  k.bei(lage(ST.x, 0, ST.z), () => {
    // Der Deckel eines Marmeladenglases als Stufe, darauf eine Fassung vom Raumschiff mit Kupferdraht darum.
    schatten(k, 0, P + 0.004, 0, r + 0.3, r + 0.3, 0.45, FLECK.rund);
    k.stueck(() => k.drehkoerper([[r, P], [r, y - 0.03], [r - 0.03, y], [0, y]], n, papp('#c2604f', 1.3)));
    for (let i = 0; i < n * 2; i++) { const w = ((i + 0.5) / (n * 2)) * 2 * Math.PI; k.linie([Math.cos(w) * r * 1.006, P + 0.02, Math.sin(w) * r * 1.006], [Math.cos(w) * r * 1.006, y - 0.035, Math.sin(w) * r * 1.006], 1, '#7a3040'); }
    k.stueck(() => k.drehkoerper([[q, y], [q, y + 0.08], [q * 0.72, y + 0.12], [q * 0.72, y + 0.36], [q * 0.95, y + 0.4], [q * 0.9, y + 0.48], [q * 0.45, y + 0.5], [q * 0.3, y + 0.43]], fein ? 14 : 10, papp('#8f86ad', 1.2)));
    for (let i = 0; i < 3; i++) k.stueck(() => k.drehkoerper([[q * 0.74, y + 0.14 + i * 0.07], [q * 0.84, y + 0.16 + i * 0.07], [q * 0.74, y + 0.19 + i * 0.07]], fein ? 14 : 10, { ...KUPFER, farbe: i % 2 ? '#d08a55' : '#e0a066', linie: 0.7 }));
    for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI; k.bei(lage(Math.sin(w) * (q + 0.008), y + 0.045, Math.cos(w) * (q + 0.008), w), () => k.blatt(kreis(0.024, 6), glueht(i % 2 ? STEINLICHT : '#ff9ed2', 1.1))); }
    // Vier Klauen aus Löffelstielen halten ihn, oben ein Ring, von dem die Kabel abgehen.
    for (let i = 0; i < 4; i++) k.stueck(() => k.bei(lage(0, 0, 0, i * R + 0.4), () => { k.schlauch([[0, y + 0.36, q * 0.86], [0, y + 0.6, q * 1.0], [0, MITTE, q * 1.02], [0, 1.95, q * 0.8], [0, ST.y, q * 0.44]], (t) => 0.045 - 0.018 * t, 6, STAHL); k.bei(lage(0, 1.14, q * 1.09), () => k.blatt(kreis(0.022, 6), glueht('#ffd98a', 1.1))); }));
    k.stueck(() => k.drehkoerper([[q * 0.4, ST.y - 0.04], [q * 0.52, ST.y], [q * 0.5, ST.y + 0.05], [q * 0.3, ST.y + 0.07]], fein ? 14 : 10, papp('#8f86ad', 1.1)));
    for (let i = 0; i < 6; i++) { const w = (i / 6) * 2 * Math.PI + 0.3; k.stueck(() => k.schlauch([[Math.cos(w) * 0.17, ST.y + 0.04, Math.sin(w) * 0.17], [Math.cos(w) * 0.13, ST.y + 0.22, Math.sin(w) * 0.13], [Math.cos(w) * 0.04, ST.y + 0.34, Math.sin(w) * 0.04], [Math.cos(w) * 0.09, BAUCH.y - 0.02, Math.sin(w) * 0.09]], 0.016, 5, papp(['#c8483a', '#eab04a', '#5f8fae'][i % 3]!, 0.6))); }
    // Ein Pult mit Zeigern: Hier steht immer jemand und passt auf.
    k.stueck(() => k.bei(lage(-0.57, y, 0.22, -R + 0.36), () => {
      k.quader(0.26, 0.26, 0.12, papp('#8f86ad', 1.1), 0.006);
      k.bei(lage(0, 0.26, 0.01, 0, -0.7), () => { k.blatt(kasten(0.28, 0.18), papp('#3f3a5c', 1.1), [], 0.03); k.blatt(kreis(0.05, 10).map(([a, b]): P2 => [a - 0.07, b]), { farbe: '#fdf3e0', licht: [0.1, 0.6], linie: 0.7 }, [], 0.042); for (let i = 0; i < 4; i++) k.blatt(kreis(0.017, 6).map(([a, b]): P2 => [a + 0.03 + (i % 2) * 0.06, b + (i < 2 ? 0.035 : -0.03)]), glueht(['#ff6b5e', '#ffd98a', STEINLICHT, '#ff9ed2'][i]!, 1.1), [], 0.042); });
    }));
    k.bei(lage(0, MITTE, 0), () => { for (const w of [0.2, R + 0.2]) k.bei(lage(0, 0, 0, w), () => k.fleck(FLECK.schein, 1.15, 1.05, STEINLICHT, 0.02, 0.34)); });
    k.bei(lage(0, y + 0.012, 0, 0, -R), () => k.fleck(FLECK.schein, 1, 1, STEINLICHT, 0, 0.3));
  });
}

// ---------------------------------------------------------------- Das Pumpwerk

function pumpwerk(k: Bastler): void {
  const w = platz('pumpwerk'), h = w.h, z = wuerfel(99), t = w.t / 2;
  k.bei(lage(w.x, w.y0, w.z), () => {
    // Eine Keksdose, Rand oben umgebördelt. Obendrauf steht man.
    k.stueck(() => {
      k.quader(w.b - 0.05, h, w.t - 0.05, papp('#6f95a8', 1.4), 0.008, z);
      for (const y of [0.02, h - 0.075]) k.bei(lage(0, y, 0), () => k.quader(w.b - 0.01, 0.08, w.t - 0.01, papp('#a9b3bd', 1.1)));
      for (const s of [-1, 1]) for (const y of [0.24, 0.7, 1.14]) k.bei(lage(s * 0.66, y, t - 0.012), () => k.blatt(kreis(0.032, 6), papp('#dfe6ea', 0.8)));
    });
    k.bei(lage(0.46, 0, t - 0.01), () => { k.blatt([[-0.15, 0.02], [0.15, 0.02], [0.15, 0.62], [0.08, 0.72], [-0.08, 0.72], [-0.15, 0.62]], { ...HOLZ, farbe: '#c97a52', gross: 0.5 }); k.blatt(kreis(0.018, 5).map(([a, b]): P2 => [a - 0.1, b + 0.34]), { farbe: '#fdf3e0' }, [], 0.012); });
    k.bei(lage(UHR.x, UHR.y, t - 0.01), () => { k.blatt(kreis(0.19, 14), papp('#fdf3e0', 1.2)); k.blatt(kreis(0.155, 14), { farbe: '#fff7df', licht: [0.1, 0.7] }, [], 0.012); for (let i = 0; i < 7; i++) { const g = Math.PI * (1.15 - (i / 6) * 1.3); k.linie([Math.cos(g) * 0.12, Math.sin(g) * 0.12, 0.018], [Math.cos(g) * 0.148, Math.sin(g) * 0.148, 0.018], 1, i > 4 ? '#c8483a' : '#2d2a32'); } });
  });
  // Das Gummiband, das die Kraft vom Wasserwerk herunterholt.
  for (const s of [-1, 1]) k.linie([RAD.x + s * 0.09, WELLE.y, WELLE.hinten], [w.x - 0.02 + s * 0.14, w.y0 + 0.86, w.z + t + 0.07], 2.4, '#c2604f');
  // Vom Pumpwerk geht ein Knickhalm am Rand hinauf und versorgt die Türme.
  k.stueck(() => k.schlauch([[w.x + 0.6, w.y0 + h, 0.24], [w.x + 0.6, 3.1, 0.24], [w.x + 0.6, 4.1, 0.22], [w.x + 0.6, 4.46, 0.2]], 0.05, 7, papp('#f4efe6', 0.9)));
  for (const y of [2.6, 3.4]) k.stueck(() => k.bei(lage(w.x + 0.6, y, 0.235), () => k.drehkoerper([[0.065, -0.05], [0.065, 0.05]], 7, papp('#e2694f', 0.8))));
}
const UHR = { x: -0.5, y: 0.62 } as const;

// ---------------------------------------------------------------- Das Rathaus

/** Eine Quietscheente, die sich zwischen die Türme am Südrand gezwängt hat und hinaus auf die Gasse schaut. Gebaut in ihren eigenen Maßen, dann eingepasst. */
function rathaus(k: Bastler, fein: boolean): void {
  const p = platz('rathaus'), n = fein ? 24 : 15, gelb = papp('#f4c63d', 1.5), orange = papp('#ec7f3a', 1.2);
  k.bei(lage(p.x, p.y0, p.z + p.t / 2 - 0.05, Math.PI).scale({ x: 0.445, y: 0.47, z: 0.41 } as never), () => {
    k.stueck(() => k.drehkoerper([[1.98, 0], [2, 0.5], [1.94, 1.3], [1.7, 2.1], [1.25, 2.7], [0.7, 3.02], [0, 3.1]], n, gelb));
    // Der Kopf mit dem Schnabel als Vordach, die Augen sind Fenster.
    k.stueck(() => {
      k.bei(lage(0, 3.62, 0.62), () => k.kugel(1.12, fein ? 18 : 12, gelb));
      k.bei(lage(0, 3.42, 1.56), () => { k.haut([[[-0.5, 0, 0], [0, 0.26, 0], [0.5, 0, 0], [0, -0.1, 0]], [[-0.44, 0.02, 0.4], [0, 0.18, 0.42], [0.44, 0.02, 0.4], [0, -0.06, 0.42]], [[-0.18, 0.08, 0.68], [0, 0.12, 0.7], [0.18, 0.08, 0.68], [0, 0.02, 0.7]]], orange, -1); k.haut([[[-0.4, -0.12, 0], [0, 0, 0], [0.4, -0.12, 0], [0, -0.28, 0]], [[-0.24, -0.1, 0.4], [0, -0.04, 0.42], [0.24, -0.1, 0.4], [0, -0.2, 0.42]]], papp('#d96a2c', 1.1), -1); });
    });
    for (const s of [-1, 1]) k.bei(lage(s * 0.52, 3.98, 1.55, s * 0.44, -0.32), () => { k.blatt(kreis(0.25, 12), { farbe: '#2d2540', linie: 1.4 }, [], 0.03); k.blatt(kreis(0.095, 8).map(([a, b]): P2 => [a + 0.06, b + 0.08]), glueht('#fff2c8', 1.2), [], 0.055); k.blatt(kreis(0.045, 6).map(([a, b]): P2 => [a - 0.08, b - 0.07]), glueht('#fff2c8', 0.9), [], 0.055); });
    // Das Portal: ein Reißverschluss als Rahmen, darüber eine Uhr.
    k.bei(lage(0, 0, 1.99, 0, -0.02), () => {
      const bogen = (r: number, h: number): P2[] => [[r, 0], [r, h], ...Array.from({ length: 7 }, (_, i): P2 => { const w = ((i + 0.5) / 7) * Math.PI; return [Math.cos(w) * r, h + Math.sin(w) * r]; }), [-r, h], [-r, 0]];
      k.blatt(bogen(0.62, 1.25), papp('#dfe6ea', 1.3), [], 0.04); k.blatt(bogen(0.47, 1.25), { farbe: '#ffcf83', licht: [0.12, 0.75], linie: 1.1 }, [], 0.07); k.linie([0, 0, 0.08], [0, 1.7, 0.08], 1.4);
      for (let i = 0; i < 11; i++) for (const s of [-1, 1]) k.blatt(kasten(0.08, 0.05).map(([a, b]): P2 => [a + s * 0.54, b + 0.1 + i * 0.11]), { farbe: '#4d4668' }, [], 0.07);
      k.bei(lage(0, 2.3, -0.24, 0, -0.32), () => { k.blatt(kreis(0.3, 14), papp('#fdf3e0', 1.4), [], 0.06); for (let i = 0; i < 12; i += 3) { const w = (i / 12) * 2 * Math.PI; k.linie([Math.cos(w) * 0.21, Math.sin(w) * 0.21, 0.08], [Math.cos(w) * 0.27, Math.sin(w) * 0.27, 0.08], 1.2); } k.linie([0, 0, 0.08], [0.12, 0.1, 0.08], 1.4); });
    });
    for (const w of [-1.05, -0.62, 0.62, 1.05]) k.bei(lage(Math.sin(w) * 1.9, 1.5, Math.cos(w) * 1.9, w, -0.16), () => fensterchen(k, 0.24, WARM, 0.06));
  });
  // Auf dem Kopf die Fahne mit dem Tropfen, in der Lücke neben dem Becken.
  k.stueck(() => { const z = p.z + 0.12, y = p.y0 + 2.1; k.linie([p.x, y, z], [p.x, y + 1.15, z], 3, '#e6c594'); k.bei(lage(p.x + 0.01, y + 0.86, z, Math.PI), () => { k.blatt([[0, -0.13], [0.46, -0.08], [0.34, 0.05], [0.48, 0.18], [0, 0.21]], { farbe: '#5f8fae', muster: 'stoff', linie: 1 }); k.blatt([[0.14, -0.02], [0.2, 0], [0.21, 0.05], [0.17, 0.14], [0.12, 0.05]], { farbe: '#dff4ff' }, [], 0.012); }); });
}
export function fensterchen(k: Bastler, r: number, farbe: string, vor = 0.01): void {
  k.blatt(kreis(r * 1.25, 10), papp('#7a5636', 0.9), [], vor); k.blatt(kreis(r, 10), glueht(farbe, 0.85), [], vor + 0.012);
  k.linie([0, -r, vor + 0.018], [0, r, vor + 0.018], 1, '#5a3b2a'); k.linie([-r, 0, vor + 0.018], [r, 0, vor + 0.018], 1, '#5a3b2a');
}

// ---------------------------------------------------------------- Was sich bewegt

/** Zwischen dem Steg hinter dem Wasserwerk und dem am Sieb fährt eine Gondel hin und her. */
export const BOOTE = [{ von: 7.1, bis: 10.05, zeit: 15 }] as const;
export interface Antrieb { zeit: number; /** So weit hat sich das Rad gedreht, in Bogenmaß. */ rad: number; /** Je Boot, wo es gerade ist und wohin es fährt. */ boote: readonly { x: number; hin: 1 | -1; dreh: number }[] }
/** Alle beweglichen Teile an einem Bastler: drei Zeichenaufrufe zusammen. */
export class Getriebe {
  private readonly rad: Bone; private readonly stein: Bone; private readonly ringe: Bone[]; private readonly boote: Bone[]; private readonly raeder: { b: Bone; x: number; y: number; z: number; tempo: number }[] = []; private readonly kolben: Bone; private readonly zeiger: Bone;
  constructor(k: Bastler, fein: boolean) {
    const g = (n: string): Bone => k.gelenk(n), n = fein ? 22 : 14, tief = RAD.breit / 2;
    this.rad = g('rad');
    k.an(this.rad, () => {
      for (const s of [-1, 1]) k.bei(lage(0, 0, s * (tief - 0.04)), () => k.blatt(kreis(RAD.r - 0.17, n), { farbe: '#d9a566', muster: 'dielen', linie: 1.3, gross: 0.5 }, [kreis(RAD.r - 0.25, n)]));
      for (let i = 0; i < 12; i++) k.bei(lage(0, 0, 0, 0, 0, (i / 12) * 2 * Math.PI), () => {
        // Schaufeln aus halben Kronkorken, abwechselnd zwei Farben. Sie ragen weit über die Reifen hinaus, damit man durch das Glas sieht, wie der Strom sie schiebt.
        k.stueck(() => k.bei(lage(RAD.r - 0.1, 0, 0), () => { k.haut([[[-0.1, 0.03, -tief], [0.01, -0.04, -tief], [0.1, 0.04, -tief], [0.01, -0.01, -tief]], [[-0.1, 0.03, tief], [0.01, -0.04, tief], [0.1, 0.04, tief], [0.01, -0.01, tief]]], papp(i % 2 ? '#e2523f' : '#f2c14e', 1.1), -1); }));
        if (i % 2 === 0) for (const s of [-1, 1]) k.bei(lage(RAD.r * 0.44, -0.018, s * (tief - 0.04)), () => k.quader(RAD.r * 0.86, 0.036, 0.028, { ...HOLZ, linie: 0.7 }));
      });
      k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0, -tief - 0.03], [0.11, -tief - 0.02], [0.125, 0], [0.11, tief + 0.02], [0, tief + 0.03]], 10, { farbe: '#c9975f', muster: 'flausch', linie: 1 }));
    });
    this.stein = g('stein');
    k.an(this.stein, () => k.stueck(() => k.bei(lage(0, 0, 0).scale({ x: 0.44, y: 0.44, z: 0.44 } as never), () => {
      k.drehkoerper([[0, -1.02], [0.44, -0.42], [0.5, 0.24], [0.26, 0.86], [0, 1.08]], 6, { farbe: '#a9ffe6', linie: 1.4, linienfarbe: '#2c7f78', licht: [0.5, 0.8] }, 0.9);
      for (let i = 0; i < 6; i++) { const w = -(i / 6) * 2 * Math.PI, a = (r: number, y: number): [number, number, number] => [Math.cos(w) * r, y, Math.sin(w) * r]; k.linie(a(0.445, -0.42), a(0.505, 0.24), 1.3, '#e9fff8'); k.linie(a(0.505, 0.24), a(0.262, 0.86), 1.3, '#e9fff8'); k.linie(a(0.445, -0.42), [0, -1.02, 0], 1, '#3fb8a4'); }
      for (const [w, y, s] of [[0.5, -0.75, 0.5], [2.6, -0.8, 0.42], [4.4, 0.72, 0.34]] as const) k.bei(lage(Math.cos(w) * 0.42, y, Math.sin(w) * 0.42, -w, 0, -0.5), () => k.drehkoerper([[0, -0.36 * s], [0.2 * s, 0], [0, 0.7 * s]], 5, { farbe: '#d6fff2', linie: 1, linienfarbe: '#2c7f78', licht: [0.5, 0.9] }, 0.9));
    })));
    this.ringe = [0, 1].map((i) => { const b = g(`ring${i}`), r = 0.37 - i * 0.06; k.an(b, () => { k.stueck(() => k.drehkoerper([[r, -0.018], [r + 0.03, -0.012], [r + 0.03, 0.012], [r, 0.018], [r, -0.018]], fein ? 24 : 16, i ? KUPFER : STAHL)); for (let q = 0; q < 4; q++) { const w = (q / 4) * 2 * Math.PI; k.bei(lage(Math.cos(w) * (r + 0.015), 0, Math.sin(w) * (r + 0.015)), () => k.kugel(0.032, 6, glueht(i ? '#ffd98a' : STEINLICHT, 1.2, 0.7))); } }); return b; });
    this.boote = BOOTE.map((_, i) => { const b = g(`boot${i}`); k.an(b, () => boot(k, i)); return b; });
    // Vor dem Glas zwei Zahnräder und oben noch eines, hinten an der Stricknadel die Garnrolle für das Gummiband.
    const w = platz('pumpwerk'), vorn = w.z + w.t / 2, dazu = (r: number, zaehne: number, y: number, tempo: number, farbe: string): void => {
      const b = g('zahn'); this.raeder.push({ b, x: RAD.x, y, z: WELLE.vor, tempo });
      k.an(b, () => { for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.016, s < 0 ? Math.PI : 0), () => { k.blatt(zahnrad(r, zaehne), papp(farbe, 1.1), r > 0.3 ? [0, 1, 2, 3, 4].map((i) => kreis(r * 0.2, 8).map(([a, c]): P2 => [a + Math.cos(i * 1.2566) * r * 0.5, c + Math.sin(i * 1.2566) * r * 0.5])) : []); k.blatt(kreis(r * 0.22, 8), papp('#8f6226', 0.8), [], 0.011); }); });
    };
    dazu(0.2, 10, WERK.y, 1, '#d9a548'); dazu(0.46, 23, (WERK.y + WELLE.y) / 2, -0.2 / 0.46, '#c97a52'); dazu(0.2, 10, WELLE.y, 1, '#d9a548');
    { const b = g('rolle'); this.raeder.push({ b, x: RAD.x, y: WELLE.y, z: WELLE.hinten, tempo: 1 }); k.an(b, () => { k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.13, -0.05], [0.13, -0.035], [0.09, -0.02], [0.09, 0.02], [0.13, 0.035], [0.13, 0.05]], 10, { ...HOLZ, linie: 0.9 })); for (const s of [-1, 1]) k.bei(lage(0, 0, s * 0.052, s < 0 ? Math.PI : 0), () => { k.blatt(kreis(0.128, 10), papp('#e9c89a', 0.8)); k.linie([0.02, 0, 0.004], [0.11, 0, 0.004], 2.4, '#8a5426'); }); }); }
    for (const [r, x, y, zaehne, farbe, tempo, vor] of [[0.24, -0.02, 0.86, 12, '#eab04a', 1, 0.05], [0.16, 0.36, 0.94, 8, '#c2604f', -1.5, 0.05], [0.13, -0.3, 1.16, 8, '#dfe6ea', -1.8, 0.05]] as const) {
      const b = g('zahn');
      this.raeder.push({ b, x: w.x + x, y: w.y0 + y, z: vorn + vor, tempo });
      k.an(b, () => { k.blatt(zahnrad(r, zaehne), papp(farbe, 1.1), [kreis(r * 0.45, 8)]); for (let i = 0; i < 3; i++) { const q = (i / 3) * Math.PI; k.linie([Math.cos(q) * r * 0.5, Math.sin(q) * r * 0.5, 0], [-Math.cos(q) * r * 0.5, -Math.sin(q) * r * 0.5, 0], 3, farbe); } });
    }
    this.kolben = g('kolben');
    k.an(this.kolben, () => { k.drehkoerper([[0.022, 0], [0.022, 0.4]], 6, STAHL); k.bei(lage(0, 0.4, 0), () => k.drehkoerper([[0.075, 0], [0.085, 0.025], [0.075, 0.06], [0, 0.065]], 9, papp('#c8483a', 1))); });
    this.zeiger = g('zeiger');
    k.an(this.zeiger, () => k.linie([0, -0.02, 0], [0, 0.12, 0], 2.4, '#c8483a'));
  }
  stelle(a: Antrieb, druck: number): void {
    const { zeit } = a, setze = (b: Bone, m: Matrix4): void => { b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; };
    setze(this.rad, lage(RAD.x, RAD.y, RAD.z, 0, 0, -a.rad));
    setze(this.stein, lage(ST.x, MITTE + Math.sin(zeit * 1.1) * 0.03, ST.z, zeit * 0.35));
    this.ringe.forEach((b, i) => setze(b, lage(ST.x, MITTE, ST.z, zeit * (i ? -0.7 : 0.5), i ? 0.5 + Math.sin(zeit * 0.6) * 0.5 : 0.35, zeit * (i ? 0.9 : 0.3))));
    a.boote.forEach((l, i) => setze(this.boote[i]!, lage(l.x, KANALWASSER + Math.sin(zeit * 1.7 + i * 2) * 0.012, (KANAL.z0 + KANAL.z1) / 2, l.dreh, Math.sin(zeit * 1.3 + i) * 0.03, Math.sin(zeit * 1.9 + i) * 0.05)));
    for (const r of this.raeder) setze(r.b, lage(r.x, r.y, r.z, 0, 0, -a.rad * r.tempo));
    const w = platz('pumpwerk'), vorn = w.z + w.t / 2;
    setze(this.kolben, lage(w.x + 0.62, w.y0 + 0.72 + Math.abs(Math.sin(a.rad * 1.5)) * 0.2, vorn + 0.045));
    setze(this.zeiger, lage(w.x + UHR.x, w.y0 + UHR.y, vorn + 0.024, 0, 0, 1.1 - druck * 2.2 + Math.sin(zeit * 9) * 0.03));
  }
}
/** Gondel aus einem Flaschendeckel: vorn hochgezogen, eine Laterne am Bug, ein Kissen darin. Sie fährt nach +x. */
function boot(k: Bastler, nr: number): void {
  const farbe = nr ? '#5f8fae' : '#c2604f';
  k.bei(lage(0, 0, 0).scale({ x: 0.78, y: 0.72, z: 0.56 } as never), () => {
    k.stueck(() => {
      k.drehkoerper([[0.3, -0.12], [0.43, 0], [0.46, 0.14], [0.41, 0.15], [0.36, 0.03], [0, 0]], 12, papp(farbe, 1.2));
      for (const s of [-1, 1]) k.schlauch([[s * 0.42, 0.1, 0], [s * 0.56, 0.3, 0], [s * 0.52, 0.5, 0]], (t) => 0.05 - 0.02 * t, 5, papp('#eab04a', 0.8));
      k.bei(lage(-0.1, 0.03, 0), () => k.quader(0.34, 0.09, 0.44, { farbe: '#f0e3c4', muster: 'stoff', linie: 0.8 }));
    });
    k.bei(lage(0.52, 0.42, 0), () => k.kugel(0.065, 6, glueht(WARM, 1.2, 0.7)));
    k.bei(lage(0.52, 0.42, 0, R), () => k.fleck(FLECK.schein, 0.4, 0.4, WARM, 0, 0.4));
  });
}

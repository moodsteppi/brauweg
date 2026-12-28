/**
 * Alles, worunter und worin man sich versteckt: Tische, Betten, Schuhe, Tassen, Kissen, Büsche, Papierhaufen, Zeitungszelte. Das Alien hebt
 * sie hoch, pustet sie weg oder schlägt sie kaputt; wo jedes gerade ist und in welchem Zustand, sagt der Server, hier bewegt es sich dorthin.
 *
 * Maße und Beine kommen aus jagd/arena.ts (DINGMASS, dingBeine): Woran man sichtbar stößt, daran stößt man auch.
 *
 * Kosten: drei Zeichenaufrufe für alle zusammen, mit Schattenkarte einer mehr. Jedes hängt an einem Knochen, sein Schatten am Boden an
 * einem zweiten, seine Trümmer an dreien (`truemmer.ts`). Dazu jedes Werkzeug, das herumliegt (`werkzeug.ts`). Gezeichnet wird davon nur, was es gerade gibt und was die Kamera
 * sehen kann.
 */
import { LOD, Matrix4, Sphere, Vector3, type Bone, type Camera } from 'three';

import { BEIN, DINGE, dingBeine, DINGMASS, PLATTE, raumBei, type Ding, type Dingmass } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingArt, DingStand, Punkt, Punkt3, Raum, WerkzeugSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DINGWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { rege, REGDAUER, seiteVon, WEISE, type Regung } from '../schlupf';
import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, mische, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, rundeck, type Zufall } from './formen';
import { Blickwechsel } from './raumblick';
import { HAUFEN, KISSENFARBE, SCHUHFARBE, SOHLE, TASSENFARBE, TRUEMMER } from './truemmer';
import { fundring, WERKZEUGE, werkzeugform } from './werkzeug';

type Bau = (k: Bastler, m: Dingmass, d: Ding, ecken: number, z: Zufall) => void;
const TUCH = [FARBE.creme, '#cfe0d0', '#f0dca8', '#e7bdb0', '#cddde2'];

const beine = (k: Bastler, d: Ding): void => { for (const b of dingBeine(d.nr, { x: 0, z: 0 })) k.bei(lage(b.x, 0, b.z), () => k.drehkoerper([[BEIN.radius * 0.7, 0], [BEIN.radius, b.y]], 6, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 })); };

/** Rundlich und krumm: geknülltes Papier. */
function knaeuel(k: Bastler, r: number, h: number, a: Anstrich, z: Zufall, ecken: number): void {
  const n = Math.max(6, Math.min(8, ecken)), ringe = 4;
  k.drehkoerper(Array.from({ length: ringe + 1 }, (_, i): P2 => { const w = (i / ringe) * Math.PI / 2; return [i === ringe ? 0 : Math.cos(w) * r * (0.84 + z() * 0.16), Math.sin(w) * h]; }), n, a, 0.97);
}

const BAU: Record<DingArt, Bau> = {
  tisch(k, { b, t, h }, d) {
    beine(k, d);
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE, t, { ...HOLZ, muster: 'tischholz' }));
    // Ein Läufer quer darüber: Von oben sieht man daran, dass dies eine Platte ist und kein Boden.
    k.bei(amBoden(0, h + 0.008, 0), () => k.blatt(kasten(b * 0.94, t * 0.5), { farbe: TUCH[d.nr % 5]!, muster: 'stoff', linie: 0.9 }));
    for (const s of [-1, 1]) k.bei(lage(0, h - PLATTE / 2, s * (t / 2 + 0.006), s > 0 ? 0 : Math.PI), () => k.zug([[-b * 0.45, 0], [b * 0.45, 0]], FARBE.creme, 1.8, 0));
  },
  bett(k, { b, t, h }, d) {
    beine(k, d);
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE * 0.6, t, { ...HOLZ, farbe: FARBE.terrakotta, muster: 'stift' }));
    k.bei(lage(0, h - PLATTE * 0.4, 0), () => k.quader(b - 0.1, PLATTE * 0.4, t - 0.1, { farbe: FARBE.creme, muster: 'papier', linie: 0.9 }));
    k.bei(amBoden(0, h + 0.008, 0), () => {
      k.blatt([[-b * 0.2, -t * 0.47], [b * 0.48, -t * 0.47], [b * 0.48, t * 0.47], [-b * 0.2, t * 0.47]], { farbe: d.nr % 2 ? '#c98ba0' : '#8fb4c0', muster: 'stoff', linie: 1 });
      k.blatt([[-b * 0.46, -t * 0.32], [-b * 0.26, -t * 0.32], [-b * 0.26, t * 0.32], [-b * 0.46, t * 0.32]], { farbe: '#f5e4b4', muster: 'stoff', linie: 1 });
      for (const y of [-0.3, 0, 0.3]) k.zug([[-b * 0.18, y * t], [b * 0.46, y * t]], FARBE.creme, 3.4);
    });
  },
  bank(k, { b, t, h }, d) {
    beine(k, d);
    const n = 3;
    for (let i = 0; i < n; i++) k.bei(lage(((i - 1) * b) / n, h - PLATTE, 0), () => k.quader(b / n - 0.05, PLATTE, t, { ...HOLZ, farbe: i % 2 ? '#8fb4c0' : '#7fa7b4', muster: 'stift' }));
  },
  hocker(k, { b, t, h }, d, ecken) {
    beine(k, d);
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE, t, { ...HOLZ, farbe: FARBE.senf, muster: 'stift' }));
    k.bei(amBoden(0, h + 0.008, 0), () => { k.blatt(kreis(b * 0.4, Math.min(14, ecken)), { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1 }); k.bogen(0, 0, b * 0.26, FARBE.creme, 3.4); });
  },
  /** Kopfüber, vorn ein Griffloch wie ein Guckloch. */
  karton(k, { b, t, h }, d, ecken) {
    const pappe: Anstrich = { farbe: d.nr % 2 ? FARBE.pappeHell : FARBE.pappe, muster: 'pappe', linie: 1.3 };
    k.quader(b - 0.08, h - 0.02, t - 0.08, pappe);
    // Boden nach oben: zwei Klappen und ein Streifen Klebeband.
    k.bei(amBoden(0, h - 0.01, 0), () => { k.blatt(kasten(b, t), { ...pappe, linie: 1.1 }); k.zug([[-b / 2, 0], [b / 2, 0]], FARBE.pappeTief, 2.4); k.streifen(0, 0, b * 0.98, 0.26, 0, 0.014); });
    for (const [x, z, dreh, l] of [[0, t / 2, 0, b], [0, -t / 2, Math.PI, b], [b / 2, 0, Math.PI / 2, t], [-b / 2, 0, -Math.PI / 2, t]] as const) k.bei(lage(x, 0, z, dreh), () => {
      k.bei(lage(0, h * 0.62, -0.03), () => k.blatt(kreis(0.16, Math.min(10, ecken)).map(([p, q]): P2 => [p * 1.7, q]), { farbe: '#3a2c2a', linie: 1.2 }));
      if (dreh === 0) { k.zug([[-l * 0.34, h * 0.14], [-l * 0.34, h * 0.34]], FARBE.terrakotta, 5, -0.03); k.zug([[-l * 0.42, h * 0.25], [-l * 0.34, h * 0.35], [-l * 0.26, h * 0.25]], FARBE.terrakotta, 5, -0.03); }
    });
  },
  /** Ein Turnschuh. Von vorn eine Höhle, von oben unverkennbar. */
  schuh(k, { b, t, h }, d) {
    const stoff: Anstrich = { farbe: SCHUHFARBE[d.nr % SCHUHFARBE.length]!, muster: 'stoff', gross: 3, linie: 1.4 }, weiss: Anstrich = { farbe: FARBE.creme, muster: 'stift', linie: 1.2 };
    k.polster(SOHLE.map(([x, y]): P2 => [x * b, y * t]), [[1, 0], [1.01, 0.26], [0.97, 0.34], [0, 0.34]], weiss);
    // Von der Ferse zur Spitze: Stelle, halbe Breite, Höhe. Bis zum Knöchel hinauf, dann flach nach vorn.
    const profil = [[-1.7, 0.36, 1.1], [-1.55, 0.52, 1.46], [-0.95, 0.6, h - 0.04], [-0.35, 0.62, h - 0.12], [0.25, 0.68, 1.16], [0.95, 0.72, 0.88], [1.45, 0.58, 0.74], [1.68, 0.3, 0.56]] as const;
    const schnitte = profil.map(([x, w, hh]) => ([[-1, 0.3], [-0.98, 0.62], [-0.62, 0.94], [0, 1], [0.62, 0.94], [0.98, 0.62], [1, 0.3]] as const).map(([s, y]): readonly [number, number, number] => [x, y === 0.3 ? 0.3 : 0.3 + (hh - 0.3) * ((y - 0.3) / 0.7), s * w]));
    k.haut([schnitte[0]!.map(() => [-1.74, 0.6, 0] as const), ...schnitte, schnitte[0]!.map(() => [1.74, 0.36, 0] as const)], stoff);
    // Einstieg, Schnürsenkel und Kappe.
    k.bei(lage(-0.92, h - 0.01, 0, 0, 0, -0.06), () => k.bei(amBoden(0, 0, 0), () => { k.blatt(kreis(1, 12).map(([x, y]): P2 => [x * 0.68, y * 0.5]), { ...weiss, linie: 0.9 }); k.blatt(kreis(1, 12).map(([x, y]): P2 => [x * 0.58, y * 0.41]), { farbe: '#3a2c2a', linie: 1 }, [], 0.012); }));
    const band = (p: readonly [number, number, number], q: readonly [number, number, number]): void => k.schlauch([p, q], 0.05, 4, { farbe: FARBE.creme, linie: 0 });
    // Auf dem Spann fällt der Schuh nach vorn ab; die Bänder liegen quer darüber.
    for (const x of [-0.12, 0.2, 0.52]) { const y = 1.47 - (x + 0.12) * 0.52; band([x, y - 0.07, -0.42], [x + 0.2, y - 0.1, 0.42]); band([x + 0.2, y - 0.1, -0.42], [x, y - 0.07, 0.42]); }
    for (const s of [-1, 1]) for (const x of [-0.75, -0.45, -0.15]) k.linie([x, 0.46, s * 0.63], [x - 0.24, 1.1, s * 0.62], 2.6, FARBE.creme);
  },
  /** Umgedreht, der Rand steht auf dem Boden: eine Kuppel mit Griff. */
  tasse(k, { b, h }, d, ecken) {
    const r = b / 2, ton: Anstrich = { farbe: TASSENFARBE[d.nr % TASSENFARBE.length]!, muster: 'papier', linie: 1.4 }, n = Math.max(9, ecken);
    k.drehkoerper([[r, 0], [r, 0.09], [r * 0.95, 0.12], [r * 0.88, h * 0.7], [r * 0.7, h * 0.9], [r * 0.62, h - 0.06], [r * 0.62, h], [r * 0.52, h], [r * 0.5, h - 0.05], [0, h - 0.05]], n, ton);
    k.drehkoerper([[r * 0.955, 0.34], [r * 0.93, 0.6]], n, { farbe: FARBE.creme, muster: 'papier', linie: 0 });
    k.bei(lage(0, 0, 0, d.nr * 1.3), () => k.schlauch([[r * 0.86, 0.36, 0], [r * 1.18, 0.34, 0], [r * 1.34, 0.62, 0], [r * 1.24, 0.96, 0], [r * 0.82, 1.06, 0]], 0.11, 6, ton));
  },
  kissen(k, { b, t, h }, d) {
    const stoff: Anstrich = { farbe: KISSENFARBE[d.nr % KISSENFARBE.length]!, muster: 'stoff', gross: 3, linie: 1.4 };
    // Die Ecken sind Zipfel, die Seiten eingezogen.
    const um = rundeck(b, t, 0.24, 2).flatMap((p, i, l): P2[] => { const q = l[(i + 1) % l.length]!; return i % 3 === 2 ? [p, [(p[0] + q[0]) * 0.47, (p[1] + q[1]) * 0.47]] : [p]; });
    k.polster(um, [[0.82, 0.02], [1, 0.34], [1, 0.5], [0.84, 1.04], [0.5, h - 0.06], [0, h]], stoff, 0.1);
    k.bei(lage(0, h - 0.02, 0), () => k.kugel(0.15, 6, { farbe: FARBE.creme, linie: 1 }, 0.09));
    for (const [x, zz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const a = Math.atan2(zz, x), e = [x * (b / 2 - 0.1), zz * (t / 2 - 0.1)] as const; k.schlauch([[e[0], 0.4, e[1]], [e[0] + Math.cos(a) * 0.16, 0.34, e[1] + Math.sin(a) * 0.16], [e[0] + Math.cos(a) * 0.36, 0.12, e[1] + Math.sin(a) * 0.36]], (q) => 0.05 + q * 0.09, 6, { farbe: FARBE.creme, linie: 1 }); }
  },
  /** Topfpflanze ohne Topf: fünf Ballen Laub, damit er rund aussieht, aber nicht wie ein Ball. */
  busch(k, { b, h }, _d, ecken, z) {
    const r = b / 2, n = Math.min(7, ecken);
    k.bei(lage(0, h * 0.42, 0), () => k.kugel(r * 0.72, n, { farbe: FARBE.laubTief, muster: 'stift', linie: 0 }, h * 0.42));
    for (let i = 0; i < 5; i++) {
      const w = (i / 5) * 6.28 + z() * 0.4, g = r * (0.4 + z() * 0.1);
      k.bei(lage(Math.sin(w) * (r - g), h * (0.24 + (i % 2) * 0.2), Math.cos(w) * (r - g)), () => k.kugel(g, n, { farbe: i % 2 ? FARBE.laub : '#7fb06f', muster: 'stift', linie: 1.2 }, g * 0.86));
    }
    k.bei(lage(0.1, h - r * 0.38, 0), () => k.kugel(r * 0.42, n, { farbe: '#8dbb78', muster: 'stift', linie: 1.2 }, r * 0.38));
    for (let i = 0; i < 6; i++) { const w = i * 1.05 + z(), y = h * (0.45 + z() * 0.35); k.bei(lage(Math.sin(w) * r * 0.86, y, Math.cos(w) * r * 0.86, w, -0.5), () => k.blatt(kreis(0.1, 6), { farbe: i % 2 ? FARBE.terrakotta : FARBE.creme, linie: 0.9 })); }
  },
  papier(k, { b, h }, _d, ecken, z) {
    const r = b / 2, weiss: Anstrich = { farbe: '#f3ead6', muster: 'papier', linie: 1.2 };
    knaeuel(k, r * 0.82, h, weiss, z, ecken);
    for (let i = 0; i < 4; i++) { const w = i * 1.57 + z(), g = r * 0.42; k.bei(lage(Math.sin(w) * (r - g), 0, Math.cos(w) * (r - g), z() * 6), () => knaeuel(k, g, h * (0.4 + z() * 0.2), { ...weiss, farbe: [FARBE.senf, '#f3ead6', '#cfe0e4', '#e7bdb0'][i]! }, z, ecken)); }
  },
  /** Eine Zeitung, aufgestellt wie ein Zelt. */
  zeitung(k, { b, t, h }) {
    const l = Math.hypot(t / 2, h), w = Math.atan2(t / 2, h);
    for (const s of [1, -1]) k.bei(lage(0, 0, s * (t / 2), s > 0 ? 0 : Math.PI, -w), () => {
      k.platte([[-b / 2, 0], [b / 2, 0], [b / 2, l], [-b / 2, l]], 0.02, { farbe: '#f1ead8', muster: 'papier', linie: 1.3 }, { farbe: '#e2d9c2', muster: 'papier' }, { farbe: '#e2d9c2' });
      k.zug([[-b * 0.42, l * 0.86], [b * 0.42, l * 0.86]], FARBE.tinte, 7);
      k.zug([[-b * 0.42, l * 0.74], [b * 0.2, l * 0.74]], FARBE.tinte, 4);
      for (let i = 0; i < 7; i++) for (const x of [-0.42, 0.04]) if (x < 0 || i > 3) k.zug([[b * x, l * (0.62 - i * 0.085)], [b * (x + 0.36 + (i % 3) * 0.01), l * (0.62 - i * 0.085)]], '#8d8478', 1.8);
      k.bei(lage(b * 0.22, l * 0.5, 0.006), () => k.blatt(kasten(b * 0.34, l * 0.24), { farbe: '#b9c7c9', muster: 'stift', linie: 1 }));
    });
  },
};

// ---------------------------------------------------------------- Bewegung

export interface Dingbild {
  dinge: readonly DingStand[];
  /** Was man davon weiß; gezeichnet wird, was noch daliegt. */
  werkzeuge: readonly WerkzeugSicht[];
  /** Serverzeit, zu der dieses Bild gehört. */
  zeit: number;
  /** Fläche unter der Hand, wie man sie gerade sieht; null, solange sie fort ist. */
  hand: Punkt3 | null;
  /** Danach greift die Hand gerade: Es zittert schon. */
  gemeint: number | null;
}
export interface Dingmodell extends Modell {
  stelle: (b: Dingbild) => void;
  /** Schockwelle: Was im Umkreis steht, hüpft kurz. Reine Zierde. */
  huepfe: (ort: Punkt, weit: number) => void;
  /** Jemand schlüpft hinein oder heraus, und zwar hier: Das Ding wackelt, kippt oder federt. Auch das ist nur Zierde. */
  rege: (nr: number, raus: boolean, ort: Punkt) => void;
}

/** So hoch über der Fläche hängt die Unterseite in der Hand: Man soll sehen, wer darunter war. */
export const HEBEHOEHE = 2.1;
/** So lange dauert der Weg hinauf und hinunter. */
const HEBEN = 0.28;
/** Scheitel des Flugs. */
const FLUGHOEHE = 2.6;
const weich = (t: number): number => { const k = klemme(t); return k * k * (3 - 2 * k); };

/** Zerbrechen: Erst staucht es sich, dann springen die Haufen auseinander und fallen hin. Danach liegt alles still. */
const STAUCHEN = 0.1, SPRINGEN = 0.42, STILL = 0.8;
/** Schockwelle: so schnell läuft sie, so lange und so hoch hüpft, was sie trifft. */
const WELLE = { tempo: 24, dauer: 0.4, hoch: 0.62 } as const;
interface Teil { ding: Bone; schatten: Bone; haufen: Bone[]; dreh: number; bild: 'heil' | 'bricht' | 'liegt'; raum: Raum | null; x: number; z: number; ruht: boolean; regung: Regung | null; /** So weit und so hoch reicht es samt Schatten, Trümmern und Hopsern. */ weit: number; oben: number; da: boolean; wirft: boolean }
/** Sagt vor jedem Bild, wer schaut. */
class Kamerafrage extends LOD { frage: (kamera: Camera) => void = () => {}; override update(kamera: Camera): void { this.frage(kamera); } }

export function baueDinge({ guete }: Bauart): Dingmodell {
  const ecken = guete === 'hoch' ? 14 : 8, z = wuerfel(23), gruppe = new Kamerafrage(), k = new Bastler();
  gruppe.name = 'dinge';
  const teile: Teil[] = DINGE.map((d) => {
    const m = DINGMASS[d.art], ding = k.gelenk(`ding-${d.nr}`), schatten = k.gelenk(`schatten-${d.nr}`), haufen = Array.from({ length: HAUFEN }, (_, i) => k.gelenk(`truemmer-${d.nr}-${i}`));
    k.an(ding, () => BAU[d.art](k, m, d, ecken, z));
    k.an(schatten, () => k.bei(amBoden(0, 0.04, 0), () => k.fleck(m.rund ? FLECK.rund : FLECK.kasten, m.b / 2 + 0.35, m.t / 2 + 0.35, FARBE.tinte, 0.5, 0.5)));
    haufen.forEach((b, i) => k.an(b, () => TRUEMMER[d.art](k, m, d, z, i)));
    // Rundes liegt jedes Mal anders, Eckiges nur gewendet: Sonst ragte es weiter hinaus, als es vorher stand.
    return { ding, schatten, haufen, dreh: m.rund ? d.nr * 2.4 : (d.nr % 2) * Math.PI, bild: 'heil', raum: raumBei(d.x, d.z), x: NaN, z: NaN, ruht: false, regung: null, weit: Math.hypot(m.b, m.t) / 2 + 1.8, oben: m.h + WELLE.hoch + 0.2, da: true, wirft: true };
  });
  // Höchstens drei liegen herum, aber welche, weiß vorher niemand.
  const funde = WERKZEUGE.map((art) => {
    const teil = k.gelenk(`werkzeug-${art}`), ring = k.gelenk(`fundring-${art}`);
    k.an(teil, () => werkzeugform(k, art));
    k.an(ring, () => fundring(k));
    return { art, teil, ring, ort: null as Punkt | null };
  });
  const { uniformen, entsorgen, verstecke } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.9 : 0.6), g = new Matrix4(), mass = new Vector3();
  let uhr = 0, wellen: { x: number; z: number; weit: number; ab: number }[] = [];
  const fern = (): Bone[] => teile.flatMap((t) => (t.wirft ? [] : [t.ding, ...t.haufen]));
  const ohneFund = (): Bone[] => funde.flatMap((f) => (f.ort ? [] : [f.teil, f.ring]));
  const sortiere = (): void => verstecke([...teile.flatMap((t) => (!t.da ? [t.ding, t.schatten, ...t.haufen] : t.bild === 'liegt' ? [t.ding] : t.haufen)), ...ohneFund()], fern(), fern());
  sortiere();
  const wechsel = new Blickwechsel(), kugel = new Sphere();
  const imBild = (t: Teil): boolean => t.raum === null || Number.isNaN(t.x) || (wechsel.blick.intersectsSphere(kugel.set(mass.set(t.x, 0.7, t.z), t.weit)) && wechsel.frei(t));
  gruppe.frage = (kamera) => {
    if (!wechsel.neu(kamera)) return;
    let neu = false;
    for (const t of teile) {
      const da = imBild(t), wirft = da && wechsel.nah(kugel);
      if (t.da !== da || t.wirft !== wirft) { t.da = da; t.wirft = wirft; neu = true; }
    }
    if (neu) sortiere();
  };

  function setze(nr: number, x: number, y: number, zz: number, dreh = 0, kipp = 0, roll = 0): void {
    const { ding, schatten } = teile[nr]!;
    ding.matrix.copy(lage(x, y, zz, dreh, kipp, roll));
    // Je höher es hängt, desto kleiner und blasser wäre der Fleck; blasser kann er nicht, also nur kleiner.
    const s = 1 - 0.45 * klemme(y / 3);
    schatten.matrix.makeTranslation(x, 0, zz).multiply(g.makeScale(s, 1, s));
  }
  /** Wie hoch die Schockwellen etwas an dieser Stelle gerade werfen. */
  function hopser(x: number, zz: number): number {
    let y = 0;
    for (const w of wellen) {
      const d = Math.hypot(x - w.x, zz - w.z), t = (uhr - w.ab - d / WELLE.tempo) / WELLE.dauer;
      if (d < w.weit && t > 0 && t < 1) y = Math.max(y, 4 * t * (1 - t) * WELLE.hoch * (1 - 0.8 * (d / w.weit)));
    }
    return y;
  }
  function zerbrich(t: Teil, x: number, zz: number, seit: number, hoch: number): void {
    if (seit < STAUCHEN) {
      setze(teile.indexOf(t), x, 0, zz);
      t.ding.matrix.scale(mass.set(1 + seit, mische(1, 0.45, seit / STAUCHEN), 1 + seit));
      return;
    }
    const auf = klemme((seit - STAUCHEN) / SPRINGEN), nach = klemme((seit - STAUCHEN - SPRINGEN) / 0.16);
    t.haufen.forEach((b, i) => {
      const weit = mische(0.5, 1, 1 - (1 - auf) ** 2), y = Math.sin(auf * Math.PI) * (0.5 + i * 0.22) + Math.sin(nach * Math.PI) * 0.07 + hoch * 0.3, dreh = (1 - auf) * (i - 1) * 0.9;
      b.matrix.copy(lage(x, y, zz, t.dreh + dreh, (1 - auf) * auf * (i % 2 ? 0.9 : -0.8), (1 - auf) * auf * (i - 1) * 0.9)).scale(mass.set(weit, 1, weit));
    });
    t.schatten.matrix.makeTranslation(x, 0, zz).multiply(g.makeScale(0.95, 1, 0.95));
  }

  return {
    gruppe,
    stelle({ dinge, werkzeuge, zeit, hand, gemeint }) {
      let neu = false;
      for (const [i, f] of funde.entries()) {
        const w = werkzeuge.find((e) => e.art === f.art && !e.da);
        if (f.ort?.x !== w?.x || f.ort?.z !== w?.z) { f.ort = w ? { x: w.x, z: w.z } : null; neu = true; }
        if (!f.ort) continue;
        // Schräg, damit man es von vorn und von oben erkennt.
        f.teil.matrix.copy(lage(f.ort.x, 0.72 + 0.08 * Math.sin(uhr * 2.2 + i), f.ort.z, uhr * 0.9 + i, -0.85));
        const s = 1 + 0.08 * Math.sin(uhr * 4 + i);
        f.ring.matrix.makeTranslation(f.ort.x, 0, f.ort.z).multiply(g.makeScale(s, 1, s));
      }
      for (const d of dinge) {
        const seit = Math.max(0, zeit - d.seit), m = DINGMASS[DINGE[d.nr]!.art], t = teile[d.nr]!, bild = d.lage !== 'kaputt' ? 'heil' : seit < STAUCHEN ? 'bricht' : 'liegt';
        // Was gerade getragen wird, gehört in kein Zimmer.
        const raum = d.lage === 'gehoben' || d.lage === 'fliegt' ? null : raumBei(d.x, d.z);
        if (bild !== t.bild || raum !== t.raum || (d.x !== t.x && !t.da)) { t.bild = bild; t.raum = raum; t.ruht = false; t.da = t.wirft = true; neu = true; }
        const hoch = wellen.length > 0 && (d.lage === 'steht' || bild === 'liegt') ? hopser(d.x, d.z) : 0;
        if (t.ruht && hoch === 0 && d.nr !== gemeint && !t.regung && d.x === t.x && d.z === t.z && (d.lage === 'steht' || bild === 'liegt')) continue;
        t.x = d.x; t.z = d.z; t.ruht = false;
        if (d.lage === 'kaputt') {
          zerbrich(t, d.x, d.z, seit, hoch);
          t.ruht = seit > STILL && hoch === 0;
        } else if (d.lage === 'gehoben') {
          const s = weich(seit / HEBEN), h = hand ?? { x: d.x, y: 0, z: d.z };
          setze(d.nr, mische(d.von.x, h.x, s), mische(0, h.y + HEBEHOEHE, s), mische(d.von.z, h.z, s), 0, Math.sin(uhr * 5.2) * 0.05 * s, Math.sin(uhr * 4.1 + 1) * 0.06 * s);
        } else if (d.lage === 'fliegt') {
          const f = klemme(seit / DINGWERTE.flug), dx = d.x - d.von.x, dz = d.z - d.von.z, l = Math.hypot(dx, dz) || 1, roll = Math.sin(f * Math.PI) * 0.9;
          setze(d.nr, mische(d.von.x, d.x, f), Math.sin(f * Math.PI) * FLUGHOEHE, mische(d.von.z, d.z, f), weich(f) * Math.PI * 2, (dz / l) * roll, (-dx / l) * roll);
        } else if (seit < HEBEN && (d.von.x !== d.x || d.von.z !== d.z) && m.weise === 'heben') {
          const s = weich(seit / HEBEN);
          setze(d.nr, mische(d.von.x, d.x, s), HEBEHOEHE * (1 - s), mische(d.von.z, d.z, s));
        } else {
          const w = d.nr === gemeint ? Math.sin(uhr * 52) : 0;
          setze(d.nr, d.x + w * 0.03, hoch, d.z, 0, hoch * 0.12, w * 0.018 + hoch * 0.1);
          if (t.regung && uhr - t.regung.ab >= REGDAUER) t.regung = null;
          if (t.regung) rege(t.ding.matrix, t.regung, d.x, d.z, uhr - t.regung.ab);
          t.ruht = hoch === 0 && w === 0 && !t.regung;
        }
      }
      if (neu) sortiere();
    },
    rege(nr, raus, ort) {
      const t = teile[nr], art = DINGE[nr]?.art;
      if (t && art && !Number.isNaN(t.x)) t.regung = { weise: WEISE[art], art, raus, seite: seiteVon(art, ort.x - t.x, ort.z - t.z), ab: uhr };
    },
    huepfe({ x, z: zz }, weit) { wellen.push({ x, z: zz, weit, ab: uhr }); },
    aktualisieren(dt) {
      uhr += dt;
      uniformen.uZeit.value += dt;
      if (wellen.length > 0) wellen = wellen.filter((w) => uhr - w.ab < w.weit / WELLE.tempo + WELLE.dauer + 0.1);
    },
    entsorgen,
  };
}

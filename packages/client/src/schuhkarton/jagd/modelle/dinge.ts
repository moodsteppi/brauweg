/**
 * Alles, worunter und worin man sich versteckt: Schuhe, Stiefel, Socken, Tassen, Töpfe, Taschen, Wäschekörbe, Kissen, Papierhaufen, Zeitungszelte. Das Alien hebt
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
import type { Ausgangfarbe, DingArt, DingStand, Punkt, Punkt3, Raum, WerkzeugSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DINGWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { bodenhoehe, insBild } from '../ebene';
import { rege, REGDAUER, seiteVon, WEISE, type Regung } from '../schlupf';
import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, mische, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { AUSGANGFARBEN, HOLZ, kasten, kreis, rundeck, type Zufall } from './formen';
import { anRampe } from './gangbogen';
import { kippeln, wenigerBewegung } from './klappern';
import { poststapel } from './post';
import { Blickwechsel } from './raumblick';
import { BUCHFARBE, HAUFEN, KISSENFARBE, PLUESCHFARBE, SCHUHFARBE, SOCKENFARBE, SOHLE, STIEFELFARBE, TASCHENFARBE, TASSENFARBE, TOPFFARBE, TRUEMMER } from './truemmer';
import { fundring, WERKZEUGE, werkzeugform } from './werkzeug';

type Bau = (k: Bastler, m: Dingmass, d: Ding, ecken: number, z: Zufall) => void;
const TUCH = [FARBE.creme, '#cfe0d0', '#f0dca8', '#e7bdb0', '#cddde2'];

const beine = (k: Bastler, d: Ding): void => { for (const b of dingBeine(d.nr, { x: 0, z: 0 })) k.bei(lage(b.x, 0, b.z), () => k.drehkoerper([[BEIN.radius * 0.7, 0], [BEIN.radius, b.y]], 6, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 })); };

/** Rundlich und krumm: geknülltes Papier. */
function knaeuel(k: Bastler, r: number, h: number, a: Anstrich, z: Zufall, ecken: number): void {
  const n = Math.max(6, Math.min(8, ecken)), ringe = 4;
  k.drehkoerper(Array.from({ length: ringe + 1 }, (_, i): P2 => { const w = (i / ringe) * Math.PI / 2; return [i === ringe ? 0 : Math.cos(w) * r * (0.84 + z() * 0.16), Math.sin(w) * h]; }), n, a, 0.97);
}

/**
 * Ein weicher Schlauch, der auf dem Boden liegt: Stiefel, Socke, Pantoffel. Je Stelle Ort, Richtung, halbe Breite und Höhe; die Unterseite bleibt unten.
 * `offen`: ohne Deckel an den Enden, wenn dort das nächste Stück weitergeht.
 */
type Stelle = readonly [x: number, z: number, winkel: number, halb: number, hoch: number];
function rohr(k: Bastler, stellen: readonly Stelle[], n: number, a: Anstrich, offen = false): void {
  const ringe = stellen.map(([x, z, w, halb, hoch]) => Array.from({ length: n }, (_, i): readonly [number, number, number] => {
    const g = (i / n) * 2 * Math.PI, quer = Math.cos(g) * halb;
    return [x - Math.sin(w) * quer, (hoch / 2) * (1 - Math.sin(g)), z + Math.cos(w) * quer];
  }));
  const deckel = ([x, z, , , hoch]: Stelle): (readonly [number, number, number])[] => Array.from({ length: n }, () => [x, hoch / 2, z] as const);
  k.haut(offen ? ringe : [deckel(stellen[0]!), ...ringe, deckel(stellen[stellen.length - 1]!)], a);
}
/** Die dunkle Öffnung am linken Ende: Dort kriecht man hinein. */
const muendung = (k: Bastler, x: number, z: number, halb: number, hoch: number, mitte: number, n: number): void => k.bei(lage(x, mitte, z, -Math.PI / 2), () => k.blatt(kreis(1, n).map(([p, q]): P2 => [p * halb, q * hoch]), { farbe: '#3a2c2a', linie: 1.2 }));

const BAU: Record<DingArt, Bau> = {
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
  /** Wächst im Garten: breiter und dichter als der Busch im Haus, voller Beeren, unten schaut Gras heraus. */
  strauch(k, { b, h }, d, ecken, z) {
    const r = b / 2, n = Math.min(8, ecken), gruen = ['#6f9f63', '#7fae66', '#8dbb78'], beere = d.nr % 3 === 0 ? FARBE.terrakotta : d.nr % 3 === 1 ? FARBE.pflaume : FARBE.senf;
    k.bei(lage(0, h * 0.4, 0), () => k.kugel(r * 0.78, n, { farbe: FARBE.laubTief, muster: 'stift', linie: 0 }, h * 0.4));
    for (let i = 0; i < 7; i++) {
      const w = (i / 7) * 6.28 + z() * 0.3, g = r * (0.36 + z() * 0.08);
      k.bei(lage(Math.sin(w) * (r - g), h * (0.22 + (i % 2) * 0.2), Math.cos(w) * (r - g)), () => k.kugel(g, n, { farbe: gruen[i % 3]!, muster: 'stift', linie: 1.3 }, g * 0.9));
    }
    for (const [x, zz, g] of [[0.32, 0.1, 0.46], [-0.34, -0.12, 0.42]] as const) k.bei(lage(x * r, h - g * r * 0.9, zz * r), () => k.kugel(g * r, n, { farbe: gruen[2]!, muster: 'stift', linie: 1.3 }, g * r * 0.9));
    for (let i = 0; i < 10; i++) { const w = i * 0.63 + z() * 0.3, y = h * (0.3 + z() * 0.45); k.bei(lage(Math.sin(w) * r * 0.93, y, Math.cos(w) * r * 0.93), () => k.kugel(0.09, 5, { farbe: beere, linie: 0.8 })); }
    for (let i = 0; i < 6; i++) { const w = i * 1.05 + z() * 0.6; k.bei(lage(Math.sin(w) * r * 0.98, 0, Math.cos(w) * r * 0.98, w, 0.35), () => k.blatt([[-0.1, 0], [0.1, 0], [0.16, 0.34], [0, 0.5], [-0.14, 0.3]], { farbe: gruen[i % 3]!, linie: 0.9 })); }
  },
  papier(k, { b, h }, _d, ecken, z) {
    const r = b / 2, weiss: Anstrich = { farbe: '#f3ead6', muster: 'papier', linie: 1.2 };
    knaeuel(k, r * 0.82, h, weiss, z, ecken);
    for (let i = 0; i < 4; i++) { const w = i * 1.57 + z(), g = r * 0.42; k.bei(lage(Math.sin(w) * (r - g), 0, Math.cos(w) * (r - g), z() * 6), () => knaeuel(k, g, h * (0.4 + z() * 0.2), { ...weiss, farbe: [FARBE.senf, '#f3ead6', '#cfe0e4', '#e7bdb0'][i]! }, z, ecken)); }
  },
  /** Briefe an das Alien, gegeneinandergelehnt, wie sie gefallen sind (post.ts). */
  poststapel: (k) => poststapel(k),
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
  /** Fürs Frühstück im Bett: ein Brett mit hohem Rand, zwei Griffen und einer Serviette. */
  tablett(k, { b, t, h }, d) {
    beine(k, d);
    const lack: Anstrich = { farbe: '#8fb4c0', muster: 'stift' };
    k.bei(lage(0, h - PLATTE, 0), () => k.quader(b, PLATTE, t, lack));
    k.bei(amBoden(0, h + 0.008, 0), () => { k.zug(kasten(b - 0.3, t - 0.3), FARBE.creme, 3, 0, true); k.blatt([[-0.5, -0.55], [0.75, -0.7], [0.9, 0.5], [-0.35, 0.65]], { farbe: TUCH[d.nr % 5]!, muster: 'karo', linie: 1 }); });
    for (const s of [-1, 1]) k.bei(lage(s * (b / 2 - 0.05), h - 0.02, 0, Math.PI / 2), () => k.schlauch([[-0.55, 0, 0], [-0.45, 0.3, 0], [0.45, 0.3, 0], [0.55, 0, 0]], 0.07, 5, { farbe: FARBE.holzTief, linie: 1 }));
  },
  /** Ein Gummistiefel liegt auf der Seite: vorn ein dunkler Schacht, hinten die Sohle. */
  stiefel(k, { b, t, h }, d, ecken) {
    const gummi: Anstrich = { farbe: STIEFELFARBE[d.nr % STIEFELFARBE.length]!, muster: 'papier', linie: 1.4 }, n = Math.max(8, Math.min(12, ecken)), x = b / 2, s = -t * 0.17;
    rohr(k, [[-x, s, 0, t * 0.33, h], [-x * 0.5, s, 0, t * 0.31, h * 0.96], [x * 0.05, s, 0, t * 0.28, h * 0.86], [x * 0.42, s * 0.8, 0.12, t * 0.32, h * 0.86], [x * 0.66, 0.02, 0, t * 0.46, h * 0.82], [x * 0.88, 0.04, 0, t * 0.48, h * 0.78]], n, gummi);
    // Der Rand steht vor, dahinter ist es dunkel.
    rohr(k, [[-x, s, 0, t * 0.36, h], [-x + 0.3, s, 0, t * 0.35, h]], n, { farbe: FARBE.creme, muster: 'stift', linie: 1.2 });
    muendung(k, -x - 0.01, s, t * 0.27, h * 0.42, h / 2, n);
    rohr(k, [[x * 0.87, 0.04, 0, t * 0.5, h * 0.84], [x * 0.99, 0.04, 0, t * 0.5, h * 0.84]], n, { farbe: '#3f3536', muster: 'papier', linie: 1.2 });
    // Absatz und Schnalle.
    k.bei(lage(x * 0.84, 0.12, -t * 0.42, 0), () => k.quader(0.34, h * 0.6, 0.34, { farbe: '#3f3536', linie: 1 }));
    k.bei(lage(-x * 0.45, h * 0.98, s), () => k.quader(0.5, 0.06, 0.3, { farbe: FARBE.senf, linie: 1 }));
  },
  /** Plüsch, hinten offen: Vorn wölbt sich die Kappe wie ein Zelt, darauf sitzt ein Bommel. */
  pantoffel(k, { b, t, h }, d, ecken) {
    const plueschig: Anstrich = { farbe: PLUESCHFARBE[d.nr % PLUESCHFARBE.length]!, muster: 'flausch', gross: 2, linie: 1.4 }, n = Math.max(8, Math.min(12, ecken));
    k.polster(SOHLE.map(([x, y]): P2 => [x * b, y * t]), [[1, 0], [1.02, 0.1], [0.98, 0.2], [0, 0.2]], { farbe: FARBE.holz, muster: 'papier', linie: 1.2 });
    k.bei(lage(-0.02, 0.2, 0), () => k.bei(amBoden(0, 0, 0), () => k.blatt(SOHLE.map(([x, y]): P2 => [x * b * 0.9, y * t * 0.84]), { farbe: FARBE.creme, muster: 'flausch', linie: 1 }, [], 0.008)));
    const kappe = [[-0.18, t * 0.46, h * 0.86], [0.1, t * 0.5, h * 0.98], [0.6, t * 0.5, h * 0.86], [1.1, t * 0.44, h * 0.62], [1.5, t * 0.26, h * 0.4]] as const;
    // Einen Fingerbreit über der Unterseite des Bunds: Trägt ihn der Alien vorbei, sieht man beide von unten.
    k.bei(lage(0, 0.012, 0), () => rohr(k, kappe.map(([x, halb, hoch]) => [x, 0, 0, halb, hoch] as const), n, plueschig));
    muendung(k, -0.19, 0, t * 0.38, h * 0.36, h * 0.43, n);
    rohr(k, [[-0.3, 0, 0, t * 0.48, h * 0.9], [-0.1, 0, 0, t * 0.5, h * 0.95]], n, { farbe: FARBE.creme, muster: 'flausch', gross: 2, linie: 1.2 }, true);
    k.bei(lage(0.55, h * 0.9, 0), () => k.kugel(0.26, 8, { farbe: FARBE.creme, muster: 'flausch', linie: 1.1 }));
  },
  /** Umgedreht wie die Tasse: Email mit dunklem Rand, zwei Henkel, auf dem Boden die Ringe der Herdplatte. */
  topf(k, { b, h }, d, ecken) {
    const r = b / 2, email: Anstrich = { farbe: TOPFFARBE[d.nr % TOPFFARBE.length]!, muster: 'papier', linie: 1.4 }, dunkel: Anstrich = { farbe: '#4a4447', muster: 'papier', linie: 1.2 }, n = Math.max(10, ecken);
    k.drehkoerper([[r, 0], [r, 0.12], [r * 0.95, 0.14]], n, dunkel);
    k.drehkoerper([[r * 0.95, 0.12], [r * 0.95, h - 0.14], [r * 0.9, h], [0, h]], n, email);
    k.bei(amBoden(0, h + 0.008, 0), () => { k.blatt(kreis(r * 0.72, n), dunkel); for (const q of [0.5, 0.28]) k.bogen(0, 0, r * q, '#8d8478', 2.4); });
    for (let i = 0; i < 6; i++) k.bei(lage(0, h * (i % 2 ? 0.36 : 0.62), 0, i * 1.047 + 0.5), () => k.bei(lage(0, 0, r * 0.955), () => k.blatt(kreis(0.13, 7), { farbe: FARBE.creme, linie: 0 })));
    for (const s of [-1, 1]) k.schlauch([[s * r * 0.92, 0.42, -0.36], [s * r * 1.12, 0.42, -0.3], [s * r * 1.12, 0.42, 0.3], [s * r * 0.92, 0.42, 0.36]], 0.1, 6, dunkel);
  },
  /** Eine Handtasche steht offen: Klappe, Schnalle, ein Bügel zum Tragen. */
  tasche(k, { b, t, h }, d, ecken) {
    const leder: Anstrich = { farbe: TASCHENFARBE[d.nr % TASCHENFARBE.length]!, muster: 'papier', linie: 1.4 }, bauch = h * 0.86, um = rundeck(b, t, 0.4, 2);
    k.polster(um, [[0.94, 0], [1, 0.12], [0.98, bauch * 0.6], [0.86, bauch], [0.6, bauch - 0.02], [0, bauch - 0.02]], leder);
    // Vorn hängt die Klappe über den Rand, dahinter klafft der Spalt.
    k.bei(amBoden(0, bauch + 0.006, 0), () => k.blatt(rundeck(b * 0.74, t * 0.36, 0.2, 2), { farbe: '#3a2c2a', linie: 1.2 }));
    k.bei(lage(0, bauch * 0.98, t * 0.4, 0, -0.14), () => { k.platte([[-b * 0.36, 0], [-b * 0.32, -bauch * 0.48], [-b * 0.12, -bauch * 0.62], [b * 0.12, -bauch * 0.62], [b * 0.32, -bauch * 0.48], [b * 0.36, 0]], 0.08, leder, leder, leder); k.bei(lage(0, -bauch * 0.6, 0.03), () => k.quader(0.42, 0.24, 0.06, { farbe: FARBE.senf, linie: 1 })); });
    k.bei(lage(0, bauch - 0.1, 0), () => k.schlauch([[-b * 0.3, 0, 0], [-b * 0.26, 0.34, 0], [-b * 0.1, 0.52, 0], [b * 0.1, 0.52, 0], [b * 0.26, 0.34, 0], [b * 0.3, 0, 0]], 0.08, Math.min(6, ecken), { farbe: '#6b4a35', linie: 1.2 }));
    for (const s of [-1, 1]) k.bei(lage(s * b * 0.4, bauch * 0.12, t / 2 + 0.005), () => k.zug([[0, 0], [0, bauch * 0.62]], FARBE.creme, 1.6, 0));
  },
  /** Der Wäschekorb, randvoll: Geflecht, zwei Griffe, obenauf Hemden und eine Socke, die heraushängt. */
  korb(k, { b, t, h }, d, _ecken, z) {
    const flecht: Anstrich = { farbe: '#d9b878', muster: 'karo', gross: 2, linie: 1.3, linienfarbe: '#7a5a34' }, rand = h * 0.74;
    k.polster(rundeck(b, t, 0.6, 2), [[0.86, 0], [0.92, rand * 0.5], [0.98, rand - 0.12], [1, rand - 0.12], [1, rand], [0.92, rand], [0.9, rand - 0.1], [0, rand - 0.1]], flecht);
    for (const y of [0.24, 0.5, 0.76]) for (const s of [-1, 1]) { const g = 0.865 + 0.115 * y; k.bei(lage(0, rand * y, s * (t / 2) * g + s * 0.012, s > 0 ? 0 : Math.PI), () => k.zug([[-b * 0.36, 0], [b * 0.36, 0]], '#8a6a3c', 2.6, 0)); }
    for (const s of [-1, 1]) k.bei(lage(s * b * 0.48, rand - 0.06, 0, Math.PI / 2), () => k.schlauch([[-0.4, 0, 0], [-0.3, 0.26, 0], [0.3, 0.26, 0], [0.4, 0, 0]], 0.08, 6, { farbe: '#b08a4c', linie: 1 }));
    // Die Wäsche: vier weiche Haufen, jeder anders gefärbt.
    for (const [i, [x, zz, g]] of ([[-0.95, -0.35, 0.78], [0.2, 0.4, 0.86], [1.0, -0.4, 0.72], [-0.2, -0.6, 0.6]] as const).entries()) k.bei(lage(x, rand - 0.2, zz, z() * 3), () => k.drehkoerper([[g, 0], [g * 0.96, 0.24], [g * 0.6, h - rand + 0.12 - i * 0.05], [0, h - rand + 0.2 - i * 0.05]], 7, { farbe: ['#f3ead6', '#8fb4c0', '#e7bdb0', '#dba63c'][(i + d.nr) % 4]!, muster: 'stoff', gross: 2, linie: 1.2 }, 0.6));
    k.bei(lage(b * 0.18, rand + 0.04, t * 0.5 + 0.05, 0, 0.06), () => { k.platte([[-0.2, 0.06], [-0.2, -0.62], [0.06, -0.86], [0.36, -0.86], [0.36, -0.6], [0.2, -0.5], [0.2, 0.06]], 0.06, { farbe: FARBE.terrakotta, muster: 'stoff', linie: 1.2 }, {}, { farbe: FARBE.terrakotta }); for (const y of [-0.12, -0.28]) k.zug([[-0.18, y], [0.18, y]], FARBE.creme, 3.4); });
  },
  /** Aufgeschlagen hingestellt wie ein Dach: außen der Einband, darunter die Seiten. */
  buch(k, { b, t, h }, d) {
    const l = Math.hypot(t / 2, h) - 0.04, w = Math.atan2(t / 2, h), farbe = BUCHFARBE[d.nr % BUCHFARBE.length]!, seiten: Anstrich = { farbe: '#f5eedb', muster: 'stift', linie: 0.9 };
    for (const s of [1, -1]) k.bei(lage(0, 0, s * (t / 2), s > 0 ? 0 : Math.PI, -w), () => {
      k.platte([[-b / 2, 0], [b / 2, 0], [b / 2, l], [-b / 2, l]], 0.07, { farbe, muster: 'stoff', linie: 1.4 }, { farbe: '#f5eedb' }, { farbe });
      k.bei(lage(0, 0.1, -0.08), () => k.platte(kasten(b - 0.2, l - 0.16).map(([x, y]): P2 => [x, y + (l - 0.16) / 2]), 0.16, seiten, seiten, seiten));
      k.zug(kasten(b * 0.88, l * 0.84).map(([x, y]): P2 => [x, y + l / 2]), FARBE.senf, 2.2, 0.008, true);
      if (s > 0) { k.bei(lage(0, l * 0.64, 0.01), () => k.blatt(kasten(b * 0.6, l * 0.24), { farbe: FARBE.creme, linie: 1 })); for (const [y, g] of [[0.68, 0.22], [0.6, 0.14]] as const) k.zug([[-b * g, l * y], [b * g, l * y]], FARBE.tinte, 3, 0.016); k.bogen(0, l * 0.28, 0.2, FARBE.senf, 3, 0, Math.PI * 2, 8); }
    });
    k.bei(lage(0, h - 0.08, 0, 0, 0, Math.PI / 2), () => k.drehkoerper([[0.1, -b / 2], [0.1, b / 2]], 6, { farbe, linie: 1 }));
  },
  /** Eine Ringelsocke, wie sie einer hat fallen lassen: Bündchen, Ringel, Ferse und Spitze. */
  socke(k, { b, t, h }, d, ecken) {
    const [grund, ringel] = SOCKENFARBE[d.nr % SOCKENFARBE.length]!, x = b / 2, s = -t * 0.2, n = Math.max(8, Math.min(10, ecken)), stoff = (farbe: string): Anstrich => ({ farbe, muster: 'stoff', gross: 3, linie: 1.2 });
    const stellen = [[-x, s, 0, t * 0.3, h], [-x * 0.7, s, 0, t * 0.29, h * 0.98], [-x * 0.42, s, 0, t * 0.28, h * 0.92], [-x * 0.14, s, 0, t * 0.28, h * 0.84], [x * 0.14, s, 0, t * 0.28, h * 0.78], [x * 0.44, s, 0.2, t * 0.32, h * 0.74], [x * 0.7, -t * 0.02, 0.9, t * 0.3, h * 0.68], [x * 0.7, t * 0.26, 1.5, t * 0.27, h * 0.6], [x * 0.68, t * 0.42, 1.57, t * 0.16, h * 0.46]] as const;
    for (const [i, farbe] of [FARBE.creme, grund, ringel, grund, ringel, FARBE.creme, grund, FARBE.creme].entries()) rohr(k, [stellen[i]!, stellen[i + 1]!], n, stoff(farbe), i > 0 && i < 7);
    muendung(k, -x - 0.01, s, t * 0.24, h * 0.42, h / 2, n);
  },
  /** Eine Pudelmütze: der umgeschlagene Rand, ein Streifen, der Bommel. */
  muetze(k, { b, h }, d, ecken) {
    const r = b / 2, [grund, ringel] = SOCKENFARBE[(d.nr + 1) % SOCKENFARBE.length]!, n = Math.max(9, ecken), kuppe = h - 0.12;
    k.drehkoerper([[r * 0.98, 0], [r, 0.1], [r, 0.4], [r * 0.93, 0.44]], n, { farbe: ringel, muster: 'stoff', gross: 3, linie: 1.3 });
    k.drehkoerper([[r * 0.93, 0.4], [r * 0.88, kuppe * 0.62]], n, { farbe: grund, muster: 'stoff', gross: 3, linie: 1 });
    k.drehkoerper([[r * 0.88, kuppe * 0.62], [r * 0.78, kuppe * 0.76]], n, { farbe: FARBE.creme, muster: 'stoff', gross: 3, linie: 1 });
    k.drehkoerper([[r * 0.78, kuppe * 0.76], [r * 0.5, kuppe * 0.94], [0, kuppe]], n, { farbe: grund, muster: 'stoff', gross: 3, linie: 1 }, 0.4);
    for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI + 0.2; k.linie([Math.cos(w) * r * 1.01, 0.04, Math.sin(w) * r * 1.01], [Math.cos(w) * r * 1.01, 0.38, Math.sin(w) * r * 1.01], 1.6, FARBE.tinte); }
    k.bei(lage(0, h - 0.02, 0), () => k.kugel(0.34, 8, { farbe: FARBE.creme, muster: 'flausch', linie: 1.2 }));
  },
  /** Eine Schuhschachtel mit Deckel: vorn der Aufkleber mit der Größe, an der Seite schaut Seidenpapier heraus. */
  schachtel(k, { b, t, h }, d) {
    const [unten, oben] = [['#f0e2c4', FARBE.terrakotta], ['#dfe8e6', '#5f97a8'], ['#f0dca8', FARBE.laubTief]][d.nr % 3] as [string, string];
    k.quader(b - 0.14, h - 0.2, t - 0.14, { farbe: unten, muster: 'pappe', linie: 1.3 });
    k.bei(lage(0.03, h - 0.52, 0, 0.02), () => k.quader(b - 0.02, 0.52, t - 0.02, { farbe: oben, muster: 'pappe', linie: 1.4 }));
    k.bei(amBoden(0, h + 0.008, 0, 0.02), () => { k.blatt(kasten(b * 0.44, t * 0.4), { farbe: unten, linie: 1 }); k.zug([[-b * 0.12, 0.05], [b * 0.12, 0.05]], oben, 4.5); k.zug([[-b * 0.07, -0.14], [b * 0.07, -0.14]], oben, 3); });
    for (const s of [-1, 1]) k.bei(lage(s * (b / 2 - 0.06), h * 0.34, 0, (s * Math.PI) / 2), () => { k.blatt(kasten(0.72, 0.5), { farbe: FARBE.weiss, linie: 1 }); k.zug([[-0.24, 0.1], [0.06, 0.1]], FARBE.tinte, 3); for (const x of [-0.24, -0.16, -0.06, 0.04, 0.1, 0.2]) k.zug([[x, -0.16], [x, -0.02]], FARBE.tinte, 2); });
    k.bei(lage(-b * 0.2, h - 0.54, t / 2 - 0.06), () => k.blatt([[-0.5, 0], [-0.36, -0.26], [-0.1, -0.12], [0.1, -0.34], [0.34, -0.1], [0.5, 0]], { farbe: '#fbf3df', muster: 'papier', linie: 1 }));
  },
  /** Klopapier, umgekippt: außen die Rolle, in der Mitte die Pappröhre, ein Blatt hängt herunter. */
  klorolle(k, { b, h }, _d, ecken) {
    const r = h / 2, n = Math.max(12, ecken), weiss: Anstrich = { farbe: '#fbf7ec', muster: 'papier', linie: 1.3 };
    k.bei(lage(0, r, 0, 0, 0, Math.PI / 2), () => k.drehkoerper([[r * 0.36, -b / 2], [r * 0.99, -b / 2], [r * 0.99, b / 2], [r * 0.36, b / 2]], n, weiss));
    for (const s of [-1, 1]) k.bei(lage(s * (b / 2 + 0.006), r, 0, (s * Math.PI) / 2), () => {
      k.blatt(kreis(r * 0.4, n), { farbe: FARBE.pappe, muster: 'pappe', linie: 1.2 }); k.blatt(kreis(r * 0.33, n), { farbe: '#3a2c2a', linie: 1 }, [], 0.006);
      for (const q of [0.55, 0.7, 0.85]) k.bogen(0, 0, r * q, '#c9bfa8', 1.6, q * 4, q * 4 + 5, 10);
    });
    k.bei(lage(0, 0, r - 0.02), () => { k.platte([[-b / 2, 0.06], [-b * 0.3, 0.02], [0, 0.07], [b * 0.3, 0.02], [b / 2, 0.06], [b / 2, r + 0.1], [-b / 2, r + 0.1]], 0.03, weiss, weiss, weiss); for (let i = 0; i < 7; i++) k.zug([[-b * 0.46 + i * b * 0.14, r * 0.62], [-b * 0.39 + i * b * 0.14, r * 0.62]], '#b8ac98', 2.2); });
  },
};

// ---------------------------------------------------------------- Bewegung

export interface Dingbild {
  dinge: readonly DingStand[];
  /** Was man davon weiß; gezeichnet wird, was noch daliegt. */
  werkzeuge: readonly WerkzeugSicht[];
  /** Serverzeit, zu der dieses Bild gehört. */
  zeit: number;
  /** Fläche unter der Hand, die dieses Ding hält, wie man sie gerade sieht; null, solange sie fort ist. */
  hand: (ding: number) => Punkt3 | null;
  /** Danach greift gerade eine Hand: Es zittert schon. */
  gemeint: readonly number[];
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
interface Teil { ding: Bone; schatten: Bone; haufen: Bone[]; dreh: number; bild: 'heil' | 'bricht' | 'liegt' | 'fehlt'; /** `null`: in einer Hand oder in der Luft, also womöglich überall. */ raum: Raum | 'draussen' | null; x: number; z: number; ruht: boolean; regung: Regung | null; /** So weit und so hoch reicht es samt Schatten, Trümmern und Hopsern. */ weit: number; oben: number; da: boolean; wirft: boolean }
/** Sagt vor jedem Bild, wer schaut. */
class Kamerafrage extends LOD { frage: (kamera: Camera) => void = () => {}; override update(kamera: Camera): void { this.frage(kamera); } }

export function baueDinge({ guete }: Bauart): Dingmodell {
  const ecken = guete === 'hoch' ? 14 : 8, z = wuerfel(23), gruppe = new Kamerafrage(), k = new Bastler();
  gruppe.name = 'dinge';
  const teile: Teil[] = DINGE.map((d) => {
    const m = DINGMASS[d.art], ding = k.gelenk(`ding-${d.nr}`), schatten = k.gelenk(`schatten-${d.nr}`), haufen = Array.from({ length: HAUFEN }, (_, i) => k.gelenk(`truemmer-${d.nr}-${i}`));
    k.an(ding, () => k.stueck(() => BAU[d.art](k, m, d, ecken, z)));
    k.an(schatten, () => k.bei(amBoden(0, 0.064, 0), () => k.fleck(m.rund ? FLECK.rund : FLECK.kasten, m.b / 2 + 0.35, m.t / 2 + 0.35, FARBE.tinte, 0.5, 0.5)));
    haufen.forEach((b, i) => k.an(b, () => k.stueck(() => TRUEMMER[d.art](k, m, d, z, i))));
    // Rundes liegt jedes Mal anders, Eckiges nur gewendet: Sonst ragte es weiter hinaus, als es vorher stand.
    return { ding, schatten, haufen, dreh: m.rund ? d.nr * 2.4 : (d.nr % 2) * Math.PI, bild: 'heil', raum: raumBei(d.x, d.z) ?? 'draussen', x: NaN, z: NaN, ruht: false, regung: null, weit: Math.hypot(m.b, m.t) / 2 + 1.8, oben: m.h + WELLE.hoch + 0.2, da: true, wirft: true };
  });
  // Höchstens drei liegen herum, aber welche, weiß vorher niemand.
  const funde = WERKZEUGE.map((art) => {
    const teil = k.gelenk(`werkzeug-${art}`);
    k.an(teil, () => k.stueck(() => werkzeugform(k, art)));
    return { art, teil, ort: null as Punkt3 | null, farbe: 0 as Ausgangfarbe };
  });
  // Von jeder Farbe gibt es nur eines, also auch nur einen Ring.
  const ringe = AUSGANGFARBEN.map((farbe, i) => { const ring = k.gelenk(`fundring-${i}`); k.an(ring, () => fundring(k, farbe)); return ring; });
  const { uniformen, entsorgen, verstecke } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.9 : 0.6), g = new Matrix4(), mass = new Vector3();
  const sanft = wenigerBewegung();
  let uhr = 0, wellen: { x: number; z: number; weit: number; ab: number }[] = [];
  const fern = (): Bone[] => teile.flatMap((t) => (t.wirft ? [] : [t.ding, ...t.haufen]));
  const ohneFund = (): Bone[] => [...funde.flatMap((f) => (f.ort ? [] : [f.teil])), ...ringe.filter((_, i) => !funde.some((f) => f.ort && f.farbe === i))];
  const sortiere = (): void => verstecke([...teile.flatMap((t) => (!t.da || t.bild === 'fehlt' ? [t.ding, t.schatten, ...t.haufen] : t.bild === 'liegt' ? [t.ding] : t.haufen)), ...ohneFund()], fern(), fern());
  sortiere();
  const wechsel = new Blickwechsel(), kugel = new Sphere();
  const imBild = (t: Teil): boolean => t.raum === null || Number.isNaN(t.x) || (wechsel.blick.intersectsSphere(kugel.set(mass.set(t.x, bodenhoehe(t) + 0.7, t.z), t.weit)) && (t.raum === 'draussen' ? wechsel.garten() : wechsel.frei(t)));
  gruppe.frage = (kamera) => {
    if (!wechsel.neu(kamera)) return;
    let neu = false;
    for (const t of teile) {
      const da = imBild(t), wirft = da && wechsel.nah(kugel);
      if (t.da !== da || t.wirft !== wirft) { t.da = da; t.wirft = wirft; neu = true; }
    }
    if (neu) sortiere();
  };

  /** `y`: so hoch über dem Boden. */
  function setze(nr: number, x: number, y: number, zz: number, dreh = 0, kipp = 0, roll = 0): void {
    const { ding, schatten } = teile[nr]!, boden = bodenhoehe({ x, z: zz });
    anRampe(ding.matrix.copy(lage(x, boden + y, zz, dreh, kipp, roll)), { x, z: zz }, 1 - klemme(y));
    // Je höher es hängt, desto kleiner und blasser wäre der Fleck; blasser kann er nicht, also nur kleiner.
    const s = 1 - 0.45 * klemme(y / 3);
    anRampe(schatten.matrix.makeTranslation(x, boden, zz), { x, z: zz }).multiply(g.makeScale(s, 1, s));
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
    const boden = bodenhoehe({ x, z: zz }), auf = klemme((seit - STAUCHEN) / SPRINGEN), nach = klemme((seit - STAUCHEN - SPRINGEN) / 0.16);
    t.haufen.forEach((b, i) => {
      const weit = mische(0.5, 1, 1 - (1 - auf) ** 2), y = Math.sin(auf * Math.PI) * (0.5 + i * 0.22) + Math.sin(nach * Math.PI) * 0.07 + hoch * 0.3, dreh = (1 - auf) * (i - 1) * 0.9;
      anRampe(b.matrix.copy(lage(x, boden + y, zz, t.dreh + dreh, (1 - auf) * auf * (i % 2 ? 0.9 : -0.8), (1 - auf) * auf * (i - 1) * 0.9)), { x, z: zz }, 1 - klemme(y)).scale(mass.set(weit, 1, weit));
    });
    // Tiefer als sonst: Die Trümmer liegen fast auf dem Boden und darüber.
    anRampe(t.schatten.matrix.makeTranslation(x, boden - 0.028, zz), { x, z: zz }).multiply(g.makeScale(0.95, 1, 0.95));
  }

  return {
    gruppe,
    stelle({ dinge, werkzeuge, zeit, hand, gemeint }) {
      let neu = false;
      for (const [i, f] of funde.entries()) {
        const w = werkzeuge.find((e) => e.art === f.art && !e.da);
        if (f.ort?.x !== w?.x || f.ort?.z !== w?.z || (w && w.farbe !== f.farbe)) { f.ort = w ? insBild({ x: w.x, y: w.y, z: w.z }) : null; f.farbe = w?.farbe ?? f.farbe; neu = true; }
        if (!f.ort) continue;
        // Schräg, damit man es von vorn und von oben erkennt.
        f.teil.matrix.copy(lage(f.ort.x, f.ort.y + 0.72 + 0.08 * Math.sin(uhr * 2.2 + i), f.ort.z, uhr * 0.9 + i, -0.85));
        const s = 1 + 0.08 * Math.sin(uhr * 4 + i);
        ringe[f.farbe]!.matrix.makeTranslation(f.ort.x, f.ort.y, f.ort.z).multiply(g.makeScale(s, 1, s));
      }
      for (const d of dinge) {
        const seit = Math.max(0, zeit - d.seit), m = DINGMASS[DINGE[d.nr]!.art], t = teile[d.nr]!, bild = d.lage === 'fehlt' ? 'fehlt' : d.lage !== 'kaputt' ? 'heil' : seit < STAUCHEN ? 'bricht' : 'liegt';
        // Was gerade getragen wird, gehört in kein Zimmer.
        const raum = d.lage === 'gehoben' || d.lage === 'fliegt' ? null : raumBei(d.x, d.z) ?? 'draussen';
        if (bild !== t.bild || raum !== t.raum || (d.x !== t.x && !t.da)) { t.bild = bild; t.raum = raum; t.ruht = false; t.da = t.wirft = true; neu = true; }
        // Die Post ist noch nicht gekommen.
        if (bild === 'fehlt') continue;
        const hoch = wellen.length > 0 && (d.lage === 'steht' || bild === 'liegt') ? hopser(d.x, d.z) : 0;
        if (t.ruht && hoch === 0 && !gemeint.includes(d.nr) && !t.regung && d.x === t.x && d.z === t.z && (d.lage === 'steht' || bild === 'liegt')) continue;
        t.x = d.x; t.z = d.z; t.ruht = false;
        if (d.lage === 'kaputt') {
          zerbrich(t, d.x, d.z, seit, hoch);
          t.ruht = seit > STILL && hoch === 0;
        } else if (d.lage === 'gehoben') {
          const s = weich(seit / HEBEN), h = hand(d.nr) ?? insBild({ x: d.x, y: 0, z: d.z }), x = mische(d.von.x, h.x, s), zz = mische(d.von.z, h.z, s);
          setze(d.nr, x, mische(bodenhoehe(d.von), h.y + HEBEHOEHE, s) - bodenhoehe({ x, z: zz }), zz, 0, Math.sin(uhr * 5.2) * 0.05 * s, Math.sin(uhr * 4.1 + 1) * 0.06 * s);
        } else if (d.lage === 'fliegt') {
          const f = klemme(seit / DINGWERTE.flug), dx = d.x - d.von.x, dz = d.z - d.von.z, l = Math.hypot(dx, dz) || 1, roll = Math.sin(f * Math.PI) * 0.9;
          setze(d.nr, mische(d.von.x, d.x, f), Math.sin(f * Math.PI) * FLUGHOEHE, mische(d.von.z, d.z, f), weich(f) * Math.PI * 2, (dz / l) * roll, (-dx / l) * roll);
        } else if (seit < HEBEN && (d.von.x !== d.x || d.von.z !== d.z) && m.weise === 'heben') {
          const s = weich(seit / HEBEN);
          setze(d.nr, mische(d.von.x, d.x, s), HEBEHOEHE * (1 - s), mische(d.von.z, d.z, s));
        } else {
          const w = gemeint.includes(d.nr) ? Math.sin(uhr * 52) : 0, kippelt = d.lage === 'steht' && (d.von.x !== d.x || d.von.z !== d.z) && !sanft ? kippeln(seit - (m.weise === 'heben' ? HEBEN : DINGWERTE.flug), m) : null;
          setze(d.nr, d.x + w * 0.03, hoch + (kippelt?.hoch ?? 0), d.z, 0, hoch * 0.12 + (kippelt?.vor ?? 0), w * 0.018 + hoch * 0.1 + (kippelt?.quer ?? 0));
          if (t.regung && uhr - t.regung.ab >= REGDAUER) t.regung = null;
          if (t.regung) rege(t.ding.matrix, t.regung, d.x, d.z, uhr - t.regung.ab, bodenhoehe(d));
          t.ruht = hoch === 0 && w === 0 && !t.regung && !kippelt;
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

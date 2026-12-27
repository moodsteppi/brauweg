/**
 * Alles, worunter und worin man sich versteckt: Tische, Betten, Hocker, Kartons, Büsche, Papierhaufen, Zeitungszelte. Das Alien hebt
 * sie hoch oder pustet sie weg; wo jedes gerade ist, sagt der Server, hier bewegt es sich dorthin.
 *
 * Maße und Beine kommen aus jagd/arena.ts (DINGMASS, dingBeine): Woran man sichtbar stößt, daran stößt man auch.
 *
 * Kosten: drei Zeichenaufrufe für alle zusammen, mit Schattenkarte einer mehr. Jedes hängt an einem Knochen, sein Schatten am Boden an
 * einem zweiten.
 */
import { Group, Matrix4, type Bone } from 'three';

import { BEIN, DINGE, dingBeine, DINGMASS, PLATTE, type Ding, type Dingmass } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingArt, DingStand, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DINGWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Bauart, Modell } from '../../modelle/schnittstellen';
import { amBoden, Bastler, FARBE, FLECK, klemme, lage, mische, wuerfel, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { HOLZ, kasten, kreis, type Zufall } from './formen';

type Bau = (k: Bastler, m: Dingmass, d: Ding, ecken: number, z: Zufall) => void;
const TUCH = [FARBE.creme, '#cfe0d0', '#f0dca8', '#e7bdb0', '#cddde2'];

const beine = (k: Bastler, d: Ding): void => { for (const b of dingBeine(d.nr, { x: 0, z: 0 })) k.bei(lage(b.x, 0, b.z), () => k.drehkoerper([[BEIN.radius * 0.7, 0], [BEIN.radius, b.y]], 6, { farbe: FARBE.holzTief, muster: 'dielen', linie: 1 })); };

/** Rundlich und krumm: geknülltes Papier. */
function knaeuel(k: Bastler, r: number, h: number, a: Anstrich, z: Zufall, ecken: number): void {
  const n = Math.max(6, Math.min(9, ecken)), ringe = 5;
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
  /** Topfpflanze ohne Topf: fünf Ballen Laub, damit er rund aussieht, aber nicht wie ein Ball. */
  busch(k, { b, h }, _d, ecken, z) {
    const r = b / 2, n = Math.min(8, ecken);
    k.bei(lage(0, h * 0.42, 0), () => k.kugel(r * 0.72, n, { farbe: FARBE.laubTief, muster: 'stift', linie: 1.3 }, h * 0.42));
    for (let i = 0; i < 5; i++) {
      const w = (i / 5) * 6.28 + z() * 0.4, g = r * (0.4 + z() * 0.1);
      k.bei(lage(Math.sin(w) * (r - g), h * (0.24 + (i % 2) * 0.2), Math.cos(w) * (r - g)), () => k.kugel(g, n, { farbe: i % 2 ? FARBE.laub : '#7fb06f', muster: 'stift', linie: 1.2 }, g * 0.86));
    }
    k.bei(lage(0.1, h - r * 0.38, 0), () => k.kugel(r * 0.42, n, { farbe: '#8dbb78', muster: 'stift', linie: 1.2 }, r * 0.38));
    for (let i = 0; i < 6; i++) { const w = i * 1.05 + z(), y = h * (0.45 + z() * 0.35); k.bei(lage(Math.sin(w) * r * 0.78, y, Math.cos(w) * r * 0.78), () => k.kugel(0.09, 5, { farbe: i % 2 ? FARBE.terrakotta : FARBE.creme, linie: 0.7 })); }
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
  /** Serverzeit, zu der dieses Bild gehört. */
  zeit: number;
  /** Fläche unter der Hand, wie man sie gerade sieht; null, solange sie fort ist. */
  hand: Punkt3 | null;
  /** Danach greift die Hand gerade: Es zittert schon. */
  gemeint: number | null;
}
export interface Dingmodell extends Modell { stelle: (b: Dingbild) => void }

/** So hoch über der Fläche hängt die Unterseite in der Hand: Man soll sehen, wer darunter war. */
export const HEBEHOEHE = 2.1;
/** So lange dauert der Weg hinauf und hinunter. */
const HEBEN = 0.28;
/** Scheitel des Flugs. */
const FLUGHOEHE = 2.6;
const weich = (t: number): number => { const k = klemme(t); return k * k * (3 - 2 * k); };

export function baueDinge({ guete }: Bauart): Dingmodell {
  const ecken = guete === 'hoch' ? 14 : 8, z = wuerfel(23), gruppe = new Group(), k = new Bastler();
  gruppe.name = 'dinge';
  const knochen: { ding: Bone; schatten: Bone }[] = DINGE.map((d) => {
    const m = DINGMASS[d.art], teil = { ding: k.gelenk(`ding-${d.nr}`), schatten: k.gelenk(`schatten-${d.nr}`) };
    k.an(teil.ding, () => BAU[d.art](k, m, d, ecken, z));
    k.an(teil.schatten, () => k.bei(amBoden(0, 0.03, 0), () => k.fleck(m.rund ? FLECK.rund : FLECK.kasten, m.b / 2 + 0.35, m.t / 2 + 0.35, FARBE.tinte, 0.5, 0.5)));
    return teil;
  });
  const { uniformen, entsorgen } = k.fertig(gruppe, guete, guete === 'niedrig' ? 0.6 : 0), g = new Matrix4();
  let uhr = 0;

  function setze(nr: number, x: number, y: number, zz: number, dreh = 0, kipp = 0, roll = 0): void {
    const { ding, schatten } = knochen[nr]!;
    ding.matrix.copy(lage(x, y, zz, dreh, kipp, roll));
    // Je höher es hängt, desto kleiner und blasser wäre der Fleck; blasser kann er nicht, also nur kleiner.
    const s = 1 - 0.45 * klemme(y / 3);
    schatten.matrix.makeTranslation(x, 0, zz).multiply(g.makeScale(s, 1, s));
  }

  return {
    gruppe,
    stelle({ dinge, zeit, hand, gemeint }) {
      for (const d of dinge) {
        const seit = Math.max(0, zeit - d.seit), art = DINGE[d.nr]!.art, m = DINGMASS[art];
        if (d.lage === 'gehoben') {
          const s = weich(seit / HEBEN), h = hand ?? { x: d.x, y: 0, z: d.z };
          setze(d.nr, mische(d.von.x, h.x, s), mische(0, h.y + HEBEHOEHE, s), mische(d.von.z, h.z, s), 0, Math.sin(uhr * 5.2) * 0.05 * s, Math.sin(uhr * 4.1 + 1) * 0.06 * s);
        } else if (d.lage === 'fliegt') {
          const t = klemme(seit / DINGWERTE.flug), dx = d.x - d.von.x, dz = d.z - d.von.z, l = Math.hypot(dx, dz) || 1, roll = Math.sin(t * Math.PI) * 0.9;
          setze(d.nr, mische(d.von.x, d.x, t), Math.sin(t * Math.PI) * FLUGHOEHE, mische(d.von.z, d.z, t), weich(t) * Math.PI * 2, (dz / l) * roll, (-dx / l) * roll);
        } else if (seit < HEBEN && (d.von.x !== d.x || d.von.z !== d.z) && m.weise === 'heben') {
          const s = weich(seit / HEBEN);
          setze(d.nr, mische(d.von.x, d.x, s), HEBEHOEHE * (1 - s), mische(d.von.z, d.z, s));
        } else {
          const w = d.nr === gemeint ? Math.sin(uhr * 52) : 0;
          setze(d.nr, d.x + w * 0.03, 0, d.z, 0, 0, w * 0.018);
        }
      }
    },
    aktualisieren(dt) { uhr += dt; uniformen.uZeit.value += dt; },
    entsorgen,
  };
}

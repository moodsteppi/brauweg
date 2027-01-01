/**
 * Der Heizraum zwischen Bad und Garage, und dahinter die Rohrgasse. Hinein kommt das Alien vom Wohnzimmer durch eine eigene Tür (badtuer.ts), und wer klein ist, durch das Loch darin oder durch
 * den Spinnentunnel (verbindung.ts), an dem eine Luke ist. Hier steht der Kessel, an dem man drehen kann, wenn einem danach ist. Was sich an ihm bewegt, baut sabotage/.
 *
 * In die Rohrgasse hinter dem Tunnel kommt niemand, und hineinschauen kann nur, wer von oben aufs Haus sieht: das Alien, wer zuschaut und die Karte. Deshalb hängt alles, was darin steht, an der
 * `krone`, und die Menschen zeichnen nichts davon.
 */
import type { Bone } from 'three';

import { AUSSENWAND, GARAGENTIEFE, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD, HEIZRAUM, HEIZTUER } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { HEIZUNG, KESSEL } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, kasten, kreis, ROHRGASSE, rundeck, SCHNITT, SCHNITTKANTE, type Haus, type Kanten } from './formen';
import { fassade } from './zimmer';

const D = AUSSENWAND, R = Math.PI / 2, SUED = BAD.z1 + D, H = HEIZRAUM;
/** Ein Stück unter der Mauerkrone und damit unter der Traufe vom Ziegeldach (ziegeldach.ts). */
const BLECHDACH = MAUER.hoehe - 0.3;

const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const KUPFER = papp('#c77b4e', 1.4), BAND = papp('#8f5236', 1), STAHL = papp('#8b95a1', 1.1), DUNKEL = papp('#4b4458', 1), LACK = papp('#f6e3c8', 1.3), TUERKIS = papp('#4a9aa3', 1.3), ROT = papp('#d9583f', 1.1), BLAU = papp('#4f86c8', 1.1), GLUT = '#ff9b3d', NEON = '#7df0d2', GELB = '#e9bb3c';

export function baueHeizraum(h: Haus, ecken: number): void {
  const { k, boden, krone } = h.garten;
  k.an(boden, () => estrich(k, ROHRGASSE));
  wand(h);
  dach(h, ecken);
  k.an(krone, () => { schlange(k); heizkoerper(k); speicher(k, ecken); });
  raum(h, ecken);
}

/** Der Boden reicht unter die Wände ringsum, sonst klaffte dort ein Spalt zur Wiese. */
function estrich(k: Bastler, r: Kanten): void {
  k.bei(amBoden(0, -0.04, 0), () => k.blatt(alsUmriss({ x0: r.x0 - 0.3, x1: r.x1 + 0.3, z0: r.z0 - 0.3, z1: r.z1 + 0.3 }), { farbe: '#77718a', muster: 'papier', gross: 2 }));
  k.bei(amBoden(0, -0.02, 0), () => {
    // Platten aus Riffelblech, nebeneinander und hintereinander, so nah wie möglich an anderthalb Metern.
    const spalten = Math.max(2, Math.round((r.x1 - r.x0) / 1.45)), b = (r.x1 - r.x0) / spalten, reihen = Math.round((r.z1 - r.z0) / b), t = (r.z1 - r.z0) / reihen;
    for (let i = 0; i < reihen; i++) for (let s = 0; s < spalten; s++) {
      const x = r.x0 + (s + 0.5) * b, z = r.z0 + (i + 0.5) * t;
      k.blatt(kasten(b - 0.06, t - 0.06).map(([u, v]): P2 => [x + u, v - z]), { farbe: (i + s) % 2 ? '#9a93a8' : '#a7a2b0', muster: 'papier', gross: 2, linie: 0.8 }, [], 0.004);
      for (const [u, v] of [[-0.36, -0.3], [0.1, -0.36], [0.4, 0.06], [-0.12, 0.1], [-0.42, 0.4], [0.24, 0.42]] as const) k.zug([[x + u - 0.07, v - z - 0.07], [x + u + 0.07, v - z + 0.07]], '#7d7690', 2.4, 0.01);
    }
  });
}

/** Im Süden dieselbe Pappe wie an den Häusern links und rechts. Von oben gesehen ist sie aufgeschnitten wie jede Wand, und weil die Garage nebenan tiefer liegt, sieht man dort ihr Ende. */
function wand(h: Haus): void {
  const a = h.garten, { k, fest, krone } = a, { x0, x1, z1 } = ROHRGASSE, pappe: Anstrich = { farbe: '#e2c79a', muster: 'pappe', gross: 3 };
  fassade(a, lage(x0, 0, SUED), x1 - x0);
  k.an(fest, () => {
    k.bei(lage(x1, 0, z1, Math.PI), () => k.blatt([[0, -0.05], [x1 - x0, -0.05], [x1 - x0, SCHNITT], [0, SCHNITT]], pappe));
    k.bei(lage(x1, 0, SUED, R), () => k.blatt([[0, -0.05], [D, -0.05], [D, SCHNITT], [0, SCHNITT]], { ...SCHNITTKANTE, linie: 1.3 }));
  });
  k.an(krone, () => k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss({ x0, x1, z0: z1, z1: SUED }), SCHNITTKANTE)));
}

/** Blech mit Stehfalzen über allem, und der Schornstein vom Kessel. Über dem Heizraum ist es breiter als über der Rohrgasse. */
function dach({ garten: { k, wand: hohe } }: Haus, ecken: number): void {
  const blech: Anstrich = { farbe: '#8ea6ad', muster: 'stift', linie: 1.2 }, x1 = ROHRGASSE.x1;
  k.an(hohe, () => {
    for (const [x0, z0, z1] of [[VERBINDUNG.x0, H.z0, ROHRGASSE.z0], [ROHRGASSE.x0, ROHRGASSE.z0, SUED]] as const) k.bei(amBoden((x0 + x1) / 2, BLECHDACH, (z0 + z1) / 2), () => {
      const b = x1 - x0, t = z1 - z0, falze = Math.round(b / 0.75);
      k.blatt(kasten(b, t), blech);
      for (let i = 1; i < falze; i++) k.zug([[-b / 2 + (i * b) / falze, -t / 2], [-b / 2 + (i * b) / falze, t / 2]], '#6d848c', 3.4, 0.01);
    });
    k.stueck(() => k.bei(lage(x1 - 0.6, BLECHDACH, 49.6), () => {
      k.drehkoerper([[0.46, 0], [0.34, 0.16], [0.26, 0.2], [0.26, 2.5]], ecken > 10 ? 10 : 7, blech);
      k.bei(lage(0, 2.66, 0), () => k.drehkoerper([[0.5, 0], [0.5, 0.06], [0, 0.42]], ecken > 10 ? 10 : 7, ROT));
      for (const w of [0.4, 2.5, 4.6]) k.schlauch([[Math.cos(w) * 0.24, 2.42, Math.sin(w) * 0.24], [Math.cos(w) * 0.26, 2.74, Math.sin(w) * 0.26]], 0.03, 4, DUNKEL);
    }));
  });
}

// ---------------------------------------------------------------- Was darin steht

/** Hier liegt der Kessel, von Nord nach Süd, mit ein wenig Luft in dem Kasten, den die Regeln von ihm kennen. */
const ROHKESSEL = { x: 34.3, y: 0.98, z0: KESSEL.z0 + 0.12, z1: KESSEL.z1 - 0.12, r: 0.82 } as const;
/** Sein Vorlauf geht dort in die Wand, wo er im Bad an den Rippen ankommt. */
const VORLAUF = { y: 0.95, z: HEIZUNG.z0 - 0.66 } as const;
/** Zwei Rohre laufen unter dem Tunnel hindurch nach hinten: warm hin, kalt zurück. */
const HIN = 33.35, ZURUECK = 33.05;

function uhr(k: Bastler, r: number, zeiger: number): void {
  k.blatt(kreis(r, 12), { farbe: '#fbf4e0', linie: 1.4 });
  k.zug([[0, 0], [Math.cos(zeiger) * r * 0.75, Math.sin(zeiger) * r * 0.75]], FARBE.terrakotta, 3, 0.008);
}

function raum({ heizraum: { k, boden, fest, wand, oben, krone } }: Haus, ecken: number): void {
  k.an(boden, () => {
    estrich(k, H);
    // Gelbe Striche um den Kessel: Hier wird es heiß. Sie sagen auch dem Alien von oben, worum es hier geht.
    k.bei(amBoden(0, 0.012, 0), () => {
      const x0 = KESSEL.x0 - 0.75, z1 = KESSEL.z1 + 0.34, n = 11, m = 7;
      for (let i = 0; i < n; i++) { const z = H.z0 + 0.1 + ((z1 - H.z0 - 0.1) * i) / n, t = (z1 - H.z0 - 0.1) / n; k.blatt([[x0, -z - t], [x0 + 0.24, -z - t * 0.55], [x0 + 0.24, -z + t * 0.45], [x0, -z]].map(([a, b]): P2 => [a!, Math.min(b!, -H.z0 - 0.02)]), { farbe: i % 2 ? DUNKEL.farbe! : GELB, muster: 'papier' }); }
      for (let i = 0; i < m; i++) { const x = x0 + 0.24 + ((H.x1 - x0 - 0.3) * i) / m, b = (H.x1 - x0 - 0.3) / m; k.blatt([[x, -z1], [x + b, -z1], [x + b * 1.3, -z1 + 0.24], [x + b * 0.3, -z1 + 0.24]].map(([a, c]): P2 => [Math.min(a!, H.x1 - 0.02), c!]), { farbe: i % 2 ? GELB : DUNKEL.farbe!, muster: 'papier' }); }
    });
    k.bei(amBoden(ROHKESSEL.x, 0.016, (ROHKESSEL.z0 + ROHKESSEL.z1) / 2), () => k.fleck(FLECK.kante, ROHKESSEL.r + 0.35, (ROHKESSEL.z1 - ROHKESSEL.z0) / 2 + 0.35, FARBE.loch, 0.34, 0.3));
    k.bei(amBoden(32.3, 0.02, 50.6), () => k.fleck(FLECK.schein, 1.7, 1.5, GLUT, 0.16, 0.4));
    // Ein Abfluss im Boden, und eine Pfütze, die nicht recht hineinfindet.
    k.bei(amBoden(29.35, 0.014, 48.5), () => { k.blatt(kreis(0.72, 16).map(([x, y]): P2 => [x * 1.25 + 0.3, y * 0.8 - 0.1]), { farbe: '#7fb6c4', linie: 0.7, linienfarbe: '#4f86a8' }); k.blatt(kreis(0.34, 14), DUNKEL, [], 0.006); for (const x of [-0.18, 0, 0.18]) k.zug([[x, -0.24], [x, 0.24]], '#a7a2b0', 3, 0.012); });
  });
  k.an(kesselgelenk(k), () => kessel(k, ecken));
  k.an(fest, () => kesselrohre(k));
  // Der Sockel ist dunkel gestrichen, mit einer hellen Kante.
  const tuer = [HEIZTUER.von - 0.36, HEIZTUER.bis + 0.36] as const, luke = [TUNNELLUKE.von - 0.2, TUNNELLUKE.bis + 0.2] as const, farbe = papp('#4a7c86', 0), strich = '#f4ead2';
  const seite = (wo: ReturnType<typeof lage>, l: number, frei: readonly (readonly [number, number])[]): void => k.bei(wo, () => {
    let ab = 0;
    for (const [a, b] of [...frei, [l, l] as const]) {
      if (a - ab > 0.05) { k.an(fest, () => k.blatt([[ab, 0], [a, 0], [a, SCHNITT], [ab, SCHNITT]], farbe, [], 0.01)); k.an(wand, () => { k.blatt([[ab, SCHNITT], [a, SCHNITT], [a, 2.3], [ab, 2.3]], farbe, [], 0.01); k.zug([[ab, 2.34], [a, 2.34]], strich, 5, 0.014); }); }
      ab = b;
    }
  });
  seite(lage(H.x0, 0, H.z0), H.x1 - H.x0, [[tuer[0] - H.x0, tuer[1] - H.x0]]);
  seite(lage(H.x1, 0, H.z1, Math.PI), H.x1 - H.x0, [[H.x1 - luke[1], H.x1 - luke[0]]]);
  seite(lage(H.x0, 0, H.z1, R), H.z1 - H.z0, []);
  seite(lage(H.x1, 0, H.z0, -R), H.z1 - H.z0, []);
  k.an(oben, () => { rohre(k, ecken); tafel(k); lampe(k); });
  // Die Schnittfläche der Außenwand im Osten fällt zur Garage hinab, die tiefer liegt.
  k.an(krone, () => {
    const hoch = Math.hypot(D, GARAGENTIEFE), w = Math.atan2(GARAGENTIEFE, D);
    k.bei(lage(H.x1, SCHNITT, H.z1, 0, 0, -w).multiply(lage(0, 0, 0, 0, -R)), () => k.blatt([[0, 0], [hoch, 0], [hoch, H.z1 - H.z0], [0, H.z1 - H.z0]], SCHNITTKANTE));
  });
}

/** Der Kessel hängt an einem eigenen Gelenk: Steht er unter Druck, bebt er samt Drehrad, Druckuhr und Ventil, die davor sitzen (sabotage/badmaschinen.ts). */
export const kesselgelenk = (k: Bastler): Bone => k.gelenke.find((b) => b.name === 'kessel') ?? k.gelenk('kessel');
/** Ein kupferner Bauch auf zwei Füßen. */
function kessel(k: Bastler, ecken: number): void {
  const { x, y, z0, z1, r } = ROHKESSEL, lang = z1 - z0, n = ecken > 10 ? 18 : 11;
  k.stueck(() => {
    // Liegend: Was sonst nach oben zeigt, zeigt nach Süden.
    k.bei(lage(x, y, z0, 0, R), () => {
      k.drehkoerper([[0, 0], [0.5, 0.02], [r - 0.06, 0.16], [r, 0.3], [r, lang - 0.3], [r - 0.06, lang - 0.16], [0.5, lang - 0.02], [0, lang]], n, KUPFER);
      for (const b of [0.42, lang / 2 - 0.09, lang - 0.6]) k.drehkoerper([[r, b], [r + 0.05, b + 0.02], [r + 0.05, b + 0.16], [r, b + 0.18]], n, BAND);
    });
    for (const z of [z0 + 0.55, z1 - 0.55]) k.bei(lage(x, 0, z), () => k.quader(1.3, 0.34, 0.24, DUNKEL));
    // Nieten auf den Bändern, zur Mitte des Raums hin.
    for (const b of [0.51, lang / 2, lang - 0.51]) for (const w of [-0.5, 0, 0.5, 1]) k.bei(lage(x - Math.cos(w) * (r + 0.05), y + Math.sin(w) * (r + 0.05), z0 + b), () => k.kugel(0.035, 5, STAHL, 0.035));
    // Zur Luke hin hat er ein Gesicht, wie alles, was ihm gehört: das Maul mit dem Feuer, darüber zwei Schaugläser.
    k.bei(lage(x, y, z1 + 0.015), () => {
      k.bei(lage(0, -0.22, 0.01), () => { k.blatt(rundeck(0.9, 0.42, 0.18, 3), DUNKEL); k.blatt(rundeck(0.76, 0.28, 0.13, 3), { farbe: GLUT, licht: [0.8, 1] }, [], 0.006); for (const s of [-0.22, 0, 0.22]) k.zug([[s, -0.14], [s, 0.14]], '#4b4458', 4, 0.012); });
      for (const s of [-1, 1]) k.bei(lage(s * 0.25, 0.2, 0.01), () => { k.blatt(kreis(0.18, 12), BAND); k.blatt(kreis(0.13, 12), { farbe: '#ffe9ad', licht: [0.8, 1] }, [], 0.006); });
    });
    // Oben noch eines: So sieht das Alien von seiner Warte aus, dass geheizt wird.
    k.bei(amBoden(x, y + r + 0.03, z1 - 0.95), () => {
      k.blatt(rundeck(0.62, 0.66, 0.2, 3), { farbe: '#8f5236', linie: 1.5 });
      k.blatt(rundeck(0.46, 0.5, 0.15, 3), { farbe: GLUT, licht: [0.85, 1] }, [], 0.012);
      k.blatt([[-0.13, -0.2], [0.13, -0.2], [0.15, -0.02], [0.05, 0.06], [0.03, 0.21], [-0.06, 0.06], [-0.15, 0.08]], { farbe: '#ffe9ad', licht: [0.9, 1] }, [], 0.02);
    });
  });
}
/** Seine Rohre stehen fest: Zur Garage kalt zurück, und unter dem Tunnel hindurch nach hinten. */
function kesselrohre(k: Bastler): void {
  const { x, z1, r } = ROHKESSEL;
  k.stueck(() => {
    k.schlauch([[x + r - 0.1, 0.6, 50.4], [H.x1 + 0.02, 0.6, 50.4]], 0.12, 7, BLAU);
    k.schlauch([[x - 0.45, 0.7, z1 - 0.2], [HIN + 0.1, 0.56, z1 + 0.3], [HIN, 0.5, z1 + 0.5], [HIN, 0.5, H.z1 + 0.02]], 0.1, 7, ROT);
    k.schlauch([[x - 0.55, 0.42, z1 - 0.4], [ZURUECK + 0.06, 0.34, z1 + 0.2], [ZURUECK, 0.3, z1 + 0.45], [ZURUECK, 0.3, H.z1 + 0.02]], 0.09, 6, BLAU);
  });
}

/** Der Vorlauf steigt aus dem Kessel, läuft hoch an der Südwand entlang und kommt im Westen wieder herunter, wo er durch die Wand ins Bad geht. Das kalte Wasser kommt daneben zurück. */
function rohre(k: Bastler, ecken: number): void {
  const { x, y, r } = ROHKESSEL, z = H.z1 - 0.24, hoch = 6.6, n = ecken > 10 ? 8 : 6, w = H.x0 + 0.22;
  k.stueck(() => {
    k.schlauch([[x, y + r - 0.05, 50.1], [x, 3.4, 50.1], [x, hoch - 0.5, 50.3], [x, hoch, 50.8], [x - 0.1, hoch, z - 0.35], [x - 0.5, hoch, z], [32, hoch, z], [w + 0.5, hoch, z], [w, hoch, z - 0.5], [w, hoch, VORLAUF.z + 0.5], [w, hoch - 0.5, VORLAUF.z], [w, 3, VORLAUF.z], [w, VORLAUF.y + 0.3, VORLAUF.z], [w - 0.02, VORLAUF.y, VORLAUF.z], [H.x0 - 0.02, VORLAUF.y, VORLAUF.z]], 0.16, n, ROT);
    for (const s of [30, 32.6]) k.bei(lage(s, hoch, z + 0.1), () => k.quader(0.12, 0.44, 0.3, STAHL));
    for (const s of [2.6, 4.9]) k.bei(lage(w - 0.08, s, VORLAUF.z), () => k.quader(0.28, 0.12, 0.44, STAHL));
    k.schlauch([[H.x0 - 0.02, 0.5, 51.1], [w, 0.55, 51.1], [w, 1.2, 51.1], [w, 5.3, 51.1], [w, 5.8, 51.3], [w + 0.4, 5.8, z], [32.6, 5.8, z], [33.4, 5.8, z], [33.9, 5.4, z], [33.95, 1.3, z], [33.95, 1, z - 0.3]], 0.12, n, BLAU);
  });
  // Ausdehnungsgefäß an der Ostwand, und der Rauch geht durchs Dach.
  k.stueck(() => {
    k.bei(lage(H.x1 - 0.6, 4.3, 48.5), () => { k.kugel(0.55, ecken > 10 ? 12 : 8, ROT, 0.72); k.drehkoerper([[0.54, -0.05], [0.59, -0.04], [0.59, 0.04], [0.54, 0.05]], ecken > 10 ? 12 : 8, BAND); });
    k.bei(lage(H.x1 - 0.12, 4.3, 48.5), () => k.quader(0.24, 0.3, 0.7, STAHL));
    k.schlauch([[H.x1 - 0.6, 3.6, 48.5], [H.x1 - 0.6, 3.2, 48.5], [x, 2.7, 48.7], [x, y + r - 0.05, 48.8]], 0.08, 6, KUPFER);
    k.schlauch([[x + 0.2, y + r - 0.1, 49.6], [x + 0.2, 4, 49.6], [H.x1 - 0.6, 5, 49.6], [H.x1 - 0.6, BLECHDACH + 0.1, 49.6]], 0.26, n + 2, STAHL);
    for (const s of [6.4, 9]) k.bei(lage(H.x1 - 0.6, s, 49.6), () => k.drehkoerper([[0.26, -0.06], [0.32, -0.05], [0.32, 0.05], [0.26, 0.06]], n + 2, DUNKEL));
  });
}

/** Über der Luke die Schalttafel mit vier Röhren: Daran stellt das Alien den Druck wieder ein. */
function tafel(k: Bastler): void {
  k.bei(lage(30.9, 3.95, H.z1, Math.PI), () => k.stueck(() => {
    k.bei(lage(0, 0, 0.16), () => k.platte(rundeck(3.5, 2.5, 0.3, 3), 0.15, LACK, LACK, LACK));
    k.bei(lage(0, 0, 0.17), () => {
      k.blatt(rundeck(3.1, 2.1, 0.22, 3), TUERKIS);
      for (const [i, [farbe, stand]] of ([[GLUT, 0.72], [NEON, 0.4], ['#ffd65a', 0.58], ['#ff8a7a', 0.3]] as const).entries()) k.bei(lage(-1.11 + i * 0.74, 0.08, 0.01), () => {
        k.blatt(rundeck(0.42, 1.5, 0.2, 3), { farbe: '#dff1f2', linie: 1.4, licht: [0.1, 0.25] });
        k.blatt(kasten(0.3, 1.3 * stand).map(([u, v]): P2 => [u, v - 0.66 + 0.65 * stand]), { farbe, licht: [0.55, 0.95] }, [], 0.006);
        for (const m of [-0.3, 0, 0.3]) k.zug([[0.06, m], [0.18, m]], FARBE.tinte, 2, 0.012);
        k.bei(lage(0, -0.92, 0.02), () => { k.blatt(kreis(0.13, 10), ROT); k.zug([[-0.07, 0], [0.07, 0]], '#fbf4e0', 3, 0.006); });
      });
    });
    for (const s of [-1, 1]) for (const o of [-1, 1]) k.bei(lage(s * 1.62, o * 1.12, 0.166), () => k.blatt(kreis(0.06, 7), STAHL));
  }));
  // Daneben an der Westwand zwei Druckuhren am Rohr.
  for (const [y, zeiger] of [[3.3, 2.2], [4.2, 0.9]] as const) k.bei(lage(H.x0 + 0.38, y, VORLAUF.z, R), () => k.stueck(() => { k.bei(lage(0, 0, 0.08), () => k.platte(kreis(0.34, 16), 0.1, BAND, BAND, BAND)); k.bei(lage(0, 0, 0.086), () => uhr(k, 0.27, zeiger)); }));
}

/** Eine Lampe im Käfig, mitten unter dem Dach. */
function lampe(k: Bastler): void {
  k.bei(lage(31.2, 8.6, 49.6), () => k.stueck(() => {
    k.schlauch([[0, BLECHDACH - 8.6, 0], [0, 0.5, 0]], 0.04, 4, DUNKEL);
    k.drehkoerper([[0.9, 0], [0.82, 0.1], [0.3, 0.46], [0.1, 0.52]], 12, TUERKIS);
    k.bei(lage(0, -0.06, 0), () => k.kugel(0.3, 10, { farbe: '#ffe9ad', licht: [0.7, 1], linie: 1 }, 0.28));
  }));
}

/** Hinten kommt das warme Rohr aus der Wand und schlängelt sich über den Boden, das kalte läuft daneben zurück. */
function schlange(k: Bastler): void {
  const { z0 } = ROHRGASSE, [links, rechts] = [33.5, 35.05], je = 0.36, punkte: [number, number, number][] = [[HIN, 0.5, z0 - 0.02], [HIN, 0.5, z0 + 0.18], [HIN + 0.1, 0.1, z0 + 0.34]];
  for (let i = 0; i < 6; i++) { const z = z0 + 0.42 + i * je, [a, b] = i % 2 ? [rechts, links] : [links, rechts], s = i % 2 ? -1 : 1; punkte.push([a, 0.09, z], [b - s * 0.1, 0.09, z], [b, 0.09, z + je * 0.28], [b, 0.09, z + je * 0.72]); }
  k.bei(amBoden((links + rechts) / 2, 0.004, z0 + 0.42 + 2.5 * je), () => k.fleck(FLECK.schein, 1.1, 1.5, GLUT, 0.12, 0.3));
  k.stueck(() => {
    k.schlauch([...punkte, [links, 0.09, 60.8], [33.6, 0.3, 61.2]], 0.075, 6, papp('#e8894b', 1));
    k.schlauch([[ZURUECK, 0.3, z0 - 0.02], [ZURUECK, 0.3, 62.3], [33.3, 0.3, 62.6]], 0.1, 6, BLAU);
  });
}

/** Ein Heizkörper wie der im Bad, nur kleiner: Von oben sind das fünf dicke Rippen. */
function heizkoerper(k: Bastler): void {
  const form = rundeck(0.84, 1.2, 0.2, 3).map(([x, y]): P2 => [x, y + 0.68]), dick = 0.24;
  k.stueck(() => {
    for (let i = 0; i < 5; i++) k.bei(lage(33.48 + i * 0.37, 0, 61.5, R), () => k.platte(form, dick, LACK, LACK, { ...LACK, linie: 0 }));
    for (const y of [0.3, 1.02]) k.schlauch([[33.3, y, 61.5], [35.1, y, 61.5]], 0.12, 6, LACK);
    k.bei(lage(35.14, 1.02, 61.5, 0, 0, -R), () => k.drehkoerper([[0.14, 0], [0.16, 0.16], [0, 0.18]], 8, TUERKIS));
  });
}

/** Der Speicher mit dem Deckel aus Blech und einer Anzeige, und daneben sein Schaltkasten. */
function speicher(k: Bastler, ecken: number): void {
  const n = ecken > 10 ? 14 : 9;
  k.bei(amBoden(33.72, 0.006, 63.1), () => k.fleck(FLECK.kante, 0.95, 0.95, FARBE.loch, 0.34, 0.3));
  k.stueck(() => k.bei(lage(33.72, 0, 63.1), () => {
    k.drehkoerper([[0.66, 0], [0.7, 0.08], [0.7, 1.0], [0.62, 1.18], [0.3, 1.28], [0, 1.3]], n, TUERKIS);
    for (const y of [0.3, 0.84]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.7, -0.05], [0.74, -0.04], [0.74, 0.04], [0.7, 0.05]], n, STAHL));
    k.bei(amBoden(0, 1.31, 0), () => { k.blatt(kreis(0.3, 14), DUNKEL); k.bei(lage(0, 0, 0.008), () => uhr(k, 0.22, 1.1)); });
  }));
  k.stueck(() => k.bei(lage(34.92, 0, 63.35), () => {
    k.quader(0.72, 0.86, 0.56, LACK);
    k.bei(amBoden(0, 0.866, 0), () => { k.blatt(kasten(0.56, 0.4), DUNKEL); for (const [x, farbe] of [[-0.18, NEON], [0, GLUT], [0.18, '#ff6b7a']] as const) k.bei(lage(x, 0, 0.008), () => k.blatt(kreis(0.065, 8), { farbe, licht: [0.9, 1] })); });
    k.schlauch([[-0.36, 0.5, 0], [-0.52, 0.62, -0.06], [-0.6, 0.7, -0.12]], 0.05, 5, DUNKEL);
  }));
}

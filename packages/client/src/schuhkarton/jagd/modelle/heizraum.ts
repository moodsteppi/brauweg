/**
 * Die Lücke zwischen Bad und Garage, vor und hinter dem Gang (verbindung.ts). Früher lag dort Wiese mitten im Haus. Jetzt ist sie zu: nach Süden eine Wand, oben ein Blechdach, und darin steht die Heizung. Sie versorgt die Rippen
 * im Bad. Hinein kommt niemand, und hineinschauen kann nur, wer von oben aufs Haus sieht: das Alien, wer zuschaut und die Karte. Deshalb hängt alles, was darin steht, an der `krone`, und die Menschen zeichnen nichts davon.
 */
import { AUSSENWAND } from '@brauweg/schuhkarton-kern/jagd/grund';
import { MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { HEIZUNG } from '@brauweg/schuhkarton-kern/jagd/badmoebel';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { alsUmriss, HEIZRAUM, kasten, kreis, rundeck, SCHNITT, SCHNITTKANTE, type Haus, type Kanten } from './formen';
import { fassade } from './zimmer';

const D = AUSSENWAND, R = Math.PI / 2, SUED = BAD.z1 + D;
/** Ein Stück unter der Mauerkrone und damit unter der Traufe vom Ziegeldach (ziegeldach.ts). */
const BLECHDACH = MAUER.hoehe - 0.3;

const papp = (farbe: string, linie = 1.2): Anstrich => ({ farbe, muster: 'stift', linie });
const KUPFER = papp('#c77b4e', 1.4), BAND = papp('#8f5236', 1), STAHL = papp('#8b95a1', 1.1), DUNKEL = papp('#4b4458', 1), LACK = papp('#f6e3c8', 1.3), TUERKIS = papp('#4a9aa3', 1.3), ROT = papp('#d9583f', 1.1), BLAU = papp('#4f86c8', 1.1), GLUT = '#ff9b3d', NEON = '#7df0d2';

export function baueHeizraum(h: Haus, ecken: number): void {
  const { k, boden, krone } = h.garten;
  k.an(boden, () => { for (const r of Object.values(HEIZRAUM)) estrich(k, r); });
  wand(h);
  dach(h, ecken);
  k.an(krone, () => { kessel(k, ecken); beiwerk(k, ecken); schlange(k); heizkoerper(k); speicher(k, ecken); });
}

/** Der Boden reicht unter die Wände ringsum, sonst klaffte dort ein Spalt zur Wiese. */
function estrich(k: Bastler, r: Kanten): void {
  k.bei(amBoden(0, -0.04, 0), () => k.blatt(alsUmriss({ x0: r.x0 - 0.3, x1: r.x1 + 0.3, z0: r.z0 - 0.3, z1: r.z1 + 0.3 }), { farbe: '#77718a', muster: 'papier', gross: 2 }));
  k.bei(amBoden(0, -0.02, 0), () => {
    // Platten aus Riffelblech, je zwei nebeneinander.
    const b = (r.x1 - r.x0) / 2, reihen = Math.round((r.z1 - r.z0) / b), t = (r.z1 - r.z0) / reihen;
    for (let i = 0; i < reihen; i++) for (const s of [0, 1]) {
      const x = r.x0 + (s + 0.5) * b, z = r.z0 + (i + 0.5) * t;
      k.blatt(kasten(b - 0.06, t - 0.06).map(([u, v]): P2 => [x + u, v - z]), { farbe: (i + s) % 2 ? '#9a93a8' : '#a7a2b0', muster: 'papier', gross: 2, linie: 0.8 }, [], 0.004);
      for (const [u, v] of [[-0.36, -0.3], [0.1, -0.36], [0.4, 0.06], [-0.12, 0.1], [-0.42, 0.4], [0.24, 0.42]] as const) k.zug([[x + u - 0.07, v - z - 0.07], [x + u + 0.07, v - z + 0.07]], '#7d7690', 2.4, 0.01);
    }
  });
}

/** Im Süden dieselbe Pappe wie an den Häusern links und rechts. Von oben gesehen ist sie aufgeschnitten wie jede Wand, und weil die Garage nebenan tiefer liegt, sieht man dort ihr Ende. */
function wand(h: Haus): void {
  const a = h.garten, { k, fest, krone } = a, { x0, x1, z1 } = HEIZRAUM.hinten, pappe: Anstrich = { farbe: '#e2c79a', muster: 'pappe', gross: 3 };
  fassade(a, lage(x0, 0, SUED), x1 - x0);
  k.an(fest, () => {
    k.bei(lage(x1, 0, z1, Math.PI), () => k.blatt([[0, -0.05], [x1 - x0, -0.05], [x1 - x0, SCHNITT], [0, SCHNITT]], pappe));
    k.bei(lage(x1, 0, SUED, R), () => k.blatt([[0, -0.05], [D, -0.05], [D, SCHNITT], [0, SCHNITT]], { ...SCHNITTKANTE, linie: 1.3 }));
  });
  k.an(krone, () => k.bei(amBoden(0, SCHNITT, 0), () => k.blatt(alsUmriss({ x0, x1, z0: z1, z1: SUED }), SCHNITTKANTE)));
}

/** Blech mit Stehfalzen über allem, und der Schornstein vom Kessel. */
function dach({ garten: { k, wand: hohe } }: Haus, ecken: number): void {
  const { x0, x1, z0 } = HEIZRAUM.vorn, blech: Anstrich = { farbe: '#8ea6ad', muster: 'stift', linie: 1.2 };
  k.an(hohe, () => {
    k.bei(amBoden((x0 + x1) / 2, BLECHDACH, (z0 + SUED) / 2), () => {
      k.blatt(kasten(x1 - x0, SUED - z0), blech);
      for (const x of [-0.7, 0, 0.7]) k.zug([[x, -(SUED - z0) / 2], [x, (SUED - z0) / 2]], '#6d848c', 3.4, 0.01);
    });
    k.stueck(() => k.bei(lage(x1 - 0.6, BLECHDACH, 49.6), () => {
      k.drehkoerper([[0.46, 0], [0.34, 0.16], [0.26, 0.2], [0.26, 2.5]], ecken > 10 ? 10 : 7, blech);
      k.bei(lage(0, 2.66, 0), () => k.drehkoerper([[0.5, 0], [0.5, 0.06], [0, 0.42]], ecken > 10 ? 10 : 7, ROT));
      for (const w of [0.4, 2.5, 4.6]) k.schlauch([[Math.cos(w) * 0.24, 2.42, Math.sin(w) * 0.24], [Math.cos(w) * 0.26, 2.74, Math.sin(w) * 0.26]], 0.03, 4, DUNKEL);
    }));
  });
}

// ---------------------------------------------------------------- Was darin steht

/** Hier liegt der Kessel, von Nord nach Süd. Sein Vorlauf geht dort in die Wand, wo er im Bad an den Rippen ankommt. */
const KESSEL = { x: 34.2, y: 0.98, z0: 47.9, z1: 51.1, r: 0.82 } as const, VORLAUF = HEIZUNG.z0 - 0.66;
/** Zwei Rohre laufen unter dem Gang hindurch nach hinten: warm hin, kalt zurück. */
const HIN = 33.35, ZURUECK = 33.05;

function rad(k: Bastler, r: number, a: Anstrich): void {
  k.schlauch([...kreis(r, 10), [r, 0] as P2].map(([x, z]) => [x, 0, z] as const), 0.045, 4, a);
  for (const w of [0, R]) k.schlauch([[-Math.cos(w) * r, 0, -Math.sin(w) * r], [Math.cos(w) * r, 0, Math.sin(w) * r]], 0.03, 4, a);
}
function uhr(k: Bastler, r: number, zeiger: number): void {
  k.blatt(kreis(r, 12), { farbe: '#fbf4e0', linie: 1.4 });
  k.zug([[0, 0], [Math.cos(zeiger) * r * 0.75, Math.sin(zeiger) * r * 0.75]], FARBE.terrakotta, 3, 0.008);
}

function kessel(k: Bastler, ecken: number): void {
  const { x, y, z0, z1, r } = KESSEL, lang = z1 - z0, n = ecken > 10 ? 16 : 10;
  k.bei(amBoden(x, 0.006, (z0 + z1) / 2), () => k.fleck(FLECK.kante, r + 0.35, lang / 2 + 0.35, FARBE.loch, 0.34, 0.3));
  k.stueck(() => {
    // Liegend: Was sonst nach oben zeigt, zeigt nach Süden.
    k.bei(lage(x, y, z0, 0, R), () => {
      k.drehkoerper([[0, -0.12], [0.5, -0.1], [r - 0.06, 0.06], [r, 0.22], [r, lang - 0.22], [r - 0.06, lang - 0.06], [0.5, lang], [0, lang]], n, KUPFER);
      for (const b of [0.34, lang / 2 - 0.09, lang - 0.52]) k.drehkoerper([[r, b], [r + 0.05, b + 0.02], [r + 0.05, b + 0.16], [r, b + 0.18]], n, BAND);
    });
    for (const z of [z0 + 0.5, z1 - 0.5]) k.bei(lage(x, 0, z), () => k.quader(1.3, 0.34, 0.24, DUNKEL));
    // Vorn hat er ein Gesicht, wie alles, was ihm gehört: zwei Druckmesser und darunter das Feuer.
    k.bei(lage(x, y, z1 + 0.005), () => {
      k.bei(lage(0, -0.26, 0.01), () => { k.blatt(rundeck(0.9, 0.42, 0.18, 3), DUNKEL); k.blatt(rundeck(0.76, 0.28, 0.13, 3), { farbe: GLUT, licht: [0.8, 1] }, [], 0.006); for (const s of [-0.22, 0, 0.22]) k.zug([[s, -0.14], [s, 0.14]], '#4b4458', 4, 0.012); });
      for (const s of [-1, 1]) k.bei(lage(s * 0.27, 0.2, 0.01), () => uhr(k, 0.2, s < 0 ? 2.2 : 0.7));
    });
    // Oben ein Schauglas: So sieht das Alien von seiner Warte aus, dass geheizt wird.
    k.bei(amBoden(x, y + r + 0.03, (z0 + z1) / 2 + 0.52), () => {
      k.blatt(rundeck(0.62, 0.86, 0.2, 3), { farbe: '#8f5236', linie: 1.5 });
      k.blatt(rundeck(0.46, 0.7, 0.15, 3), { farbe: GLUT, licht: [0.85, 1] }, [], 0.012);
      k.blatt([[-0.15, -0.3], [0.15, -0.3], [0.17, -0.06], [0.06, 0.06], [0.03, 0.28], [-0.07, 0.06], [-0.17, 0.1]], { farbe: '#ffe9ad', licht: [0.9, 1] }, [], 0.02);
    });
    k.bei(lage(x, y + r, z0 + 0.95), () => { k.drehkoerper([[0.12, 0], [0.12, 0.2], [0, 0.22]], 8, STAHL); k.bei(lage(0, 0.26, 0), () => rad(k, 0.3, ROT)); });
  });
  k.stueck(() => {
    // Zum Bad warm, von der Garage kalt zurück.
    k.schlauch([[x - r + 0.1, 0.95, VORLAUF], [HEIZRAUM.vorn.x0 - 0.02, 0.95, VORLAUF]], 0.14, 7, ROT);
    k.bei(lage(HEIZRAUM.vorn.x0 + 0.38, 0.95, VORLAUF, 0, 0, R), () => k.drehkoerper([[0.14, -0.06], [0.22, -0.05], [0.22, 0.05], [0.14, 0.06]], 8, STAHL));
    k.schlauch([[x + r - 0.1, 0.6, 50.4], [HEIZRAUM.vorn.x1 + 0.02, 0.6, 50.4]], 0.12, 7, BLAU);
    k.schlauch([[x - 0.45, 0.9, z1 - 0.1], [x - 0.5, 0.86, z1 + 0.4], [HIN, 0.5, z1 + 0.9], [HIN, 0.5, HEIZRAUM.vorn.z1 + 0.02]], 0.12, 7, ROT);
    k.schlauch([[ZURUECK, 0.3, HEIZRAUM.vorn.z1 + 0.02], [ZURUECK, 0.3, 52.4], [ZURUECK, 0.3, z0 + 0.6], [x - r + 0.2, 0.4, z0 + 0.5]], 0.1, 6, BLAU);
  });
}

/** Ausdehnungsgefäß und Pumpe. */
function beiwerk(k: Bastler, ecken: number): void {
  k.stueck(() => {
    k.bei(lage(34.82, 0.6, 53.3), () => { k.kugel(0.46, ecken > 10 ? 12 : 8, ROT, 0.54); k.bei(lage(0, 0.1, 0), () => k.drehkoerper([[0.45, -0.05], [0.5, -0.04], [0.5, 0.04], [0.45, 0.05]], ecken > 10 ? 12 : 8, BAND)); });
    for (const w of [0.5, 2.6, 4.7]) k.bei(lage(34.82 + Math.cos(w) * 0.3, 0, 53.3 + Math.sin(w) * 0.3), () => k.quader(0.09, 0.3, 0.09, DUNKEL));
    k.schlauch([[34.6, 1.0, 53.1], [34.5, 1.16, 52.6], [34.5, 1.0, 51.9], [34.5, 0.95, 51.0]], 0.07, 5, KUPFER);
  });
  k.bei(lage(33.95, 0, 53.35), () => k.stueck(() => {
    k.quader(0.62, 0.62, 0.72, TUERKIS);
    k.bei(amBoden(0, 0.626, 0.06), () => { k.blatt(kreis(0.22, 12), DUNKEL); for (let i = 0; i < 4; i++) k.zug([[0, 0], [Math.cos(i * R + 0.4) * 0.18, Math.sin(i * R + 0.4) * 0.18]], '#c9c2d6', 4, 0.008); });
    k.bei(amBoden(0, 0.626, -0.26), () => k.blatt(kasten(0.36, 0.1), { farbe: NEON, licht: [0.9, 1] }));
  }));
}

/** Hinten kommt das warme Rohr aus der Wand und schlängelt sich über den Boden, das kalte läuft daneben zurück. */
function schlange(k: Bastler): void {
  const { z0 } = HEIZRAUM.hinten, [links, rechts] = [33.5, 35.05], je = 0.36, punkte: [number, number, number][] = [[HIN, 0.5, z0 - 0.02], [HIN, 0.5, z0 + 0.18], [HIN + 0.1, 0.1, z0 + 0.34]];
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

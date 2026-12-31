/**
 * Die Möbel des Alien. Für die Menschen sind sie Felsen, Türme und Dächer: Gegen jedes läuft man genau dort, wo es unten steht, und auf die
 * meisten klettert man. Oben ist deshalb jedes so breit und so hoch, wie man darauf steht; was dort noch im Weg wäre, ist ein eigenes Möbel im
 * Kern. Was übersteht oder offen ist (Kühlschrankfächer, Lampenschirm), fängt erst über den Köpfen an.
 *
 * Jedes Möbel steht in seinen eigenen Maßen: Mitte im Ursprung, y ab Boden. `oben` sehen nur die Menschen.
 */
import type { Bone } from 'three';

import { HOCHPLATTEN, INNEN, MAUER, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { abteilBei, HOLZ, kasten, kreis, rundeck, type Haus } from './formen';
import { lose } from './klappern';

const R = Math.PI / 2;
/** Bis hierher reicht kein Kopf. Tiefer ist jedes Möbel eine geschlossene Wand. */
const KOPFFREI = 1.9;
/** Tischbeine stehen halb neben der Platte und gehen durch sie hindurch: So weit (m) schauen sie oben heraus. Gleich hoch stritten beide um dieselben Bildpunkte. */
export const BEINUEBERSTAND = 0.02;
const STAHL: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };

/** Vor einer Schrankseite stehen: x nach rechts, y nach oben, die Fläche bei z = 0. */
export const vor = (k: Bastler, weit: number, dreh: number, bau: () => void): void => k.bei(lage(Math.sin(dreh) * weit, 0, Math.cos(dreh) * weit, dreh), bau);
/** Schublade oder Schranktür mit abgesetztem Feld und Griff. `griff`: waagerecht, senkrecht oder ein Knopf. */
export function front(k: Bastler, x: number, y: number, b: number, h: number, a: Anstrich, griff: 'quer' | 'hoch' | 'knopf', wo = 0): void {
  k.bei(lage(x, y, 0.06), () => k.brett(b, h, 0.12, a));
  k.bei(lage(x, y + h / 2, 0.128), () => k.zug(kasten(b - 0.44, h - 0.4), FARBE.tinte, 0.8, 0, true));
  const metall: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 1.1 };
  if (griff === 'quer') k.bei(lage(x, y + h * 0.62, 0.28), () => k.brett(Math.min(1.5, b * 0.4), 0.16, 0.16, metall));
  if (griff === 'hoch') k.bei(lage(x + wo, y + h * 0.36, 0.3), () => k.brett(0.2, Math.min(2, h * 0.3), 0.2, metall));
  if (griff === 'knopf') k.bei(lage(x + wo, y + h / 2, 0.3), () => k.kugel(0.2, 7, metall));
}
/** Das Sofa ist pflaumenblau, der Sessel gegenüber grün. Beide sehen zueinander hin. */
const bezug = (m: Moebel): { tief: Anstrich; stoff: Anstrich; hell: Anstrich } => {
  const [tief, stoff, hell] = vorn(m) ? ['#2f5a52', '#4f8377', '#6fa394'] as const : ['#5d2743', '#8c3f63', '#a9557a'] as const, a: Anstrich = { muster: 'stoff', gross: 4, linie: 1.4 };
  return { tief: { ...a, farbe: tief }, stoff: { ...a, farbe: stoff }, hell: { ...a, farbe: hell } };
};
/** Wohin die Vorderseite eines Sitzmöbels schaut: zur Mitte des Zimmers. */
const vorn = (m: Moebel): number => (m.z > (MAUER.z + INNEN.z1) / 2 ? Math.PI : 0);
/** Fransen, jede so lang wie ein Bein. */
const fransen = (k: Bastler, b: number, t: number): void => vor(k, t / 2, 0, () => { for (let x = -b / 2 + 0.2; x < b / 2; x += 0.42) k.linie([x, 0.6, 0.02], [x + 0.04, 0.08, 0.02], 3.4, FARBE.senf); });
/** Ringsum eingeschnitzt, alle 0,7 m: So sieht man, dass man hier hinaufkommt. */
export const kerben = (k: Bastler, b: number, t: number, h: number, farbe: string): void => {
  for (const [weit, dreh, l] of [[t / 2, 0, b], [t / 2, Math.PI, b], [b / 2, R, t], [b / 2, -R, t]] as const) vor(k, weit, dreh, () => { for (let y = 0.6; y < h - 0.3; y += 0.7) k.linie([-l * 0.36, y, 0.01], [l * 0.36, y, 0.01], 3.4, farbe); });
};
const naht = (k: Bastler, punkte: readonly P2[], farbe: string = FARBE.creme): void => k.zug(punkte, farbe, 3);

/** Ein Schuh im Regal, die Spitze bei +x. Nur so genau, wie man ihn von draußen sieht. */
function stehschuh(k: Bastler, farbe: string): void {
  k.quader(2.5, 0.16, 0.74, { farbe: FARBE.creme, linie: 1 });
  k.haut([[-1.2, 0.3, 0.95], [-0.4, 0.34, 0.95], [0.5, 0.36, 0.52], [1.22, 0.24, 0.32]].map(([x, w, h]) => ([[-1, 0.16], [-0.8, 1], [0.8, 1], [1, 0.16]] as const).map(([s, y]) => [x!, y === 1 ? h! : y, s * w!] as const)), { farbe, muster: 'stoff', linie: 1.1 });
  k.bei(amBoden(-0.8, 0.96, 0), () => k.blatt(kasten(0.6, 0.4), { farbe: '#3a2c2a' }));
}

export type Bau = (k: Bastler, m: Moebel, ecken: number, oben: Bone) => void;
export const RIESENBAU: Partial<Record<MoebelArt, Bau>> = {
  /** Nur der Sitz. Lehnen und Rücken sind eigene Möbel, sie schließen dicht an. */
  riesensofa(k, m) {
    const { b, t, y: h } = m, { tief, stoff, hell } = bezug(m), n = b > 5 ? 2 : 1;
    k.bei(lage(0, 0, 0, vorn(m)), () => {
      k.quader(b - 0.02, 0.62, t - 0.02, tief);
      fransen(k, b, t);
      k.bei(lage(0, 0.62, 0), () => k.quader(b, h - 0.62 - 0.75, t, stoff));
      vor(k, t / 2, 0, () => { naht(k, [[-b / 2 + 0.2, 0.84], [b / 2 - 0.2, 0.84]]); naht(k, [[-b / 2 + 0.2, h - 1], [b / 2 - 0.2, h - 1]]); });
      for (let i = 0; i < n; i++) k.bei(lage(((i + 0.5) / n - 0.5) * b, 0, 0), () => k.polster(rundeck(b / n - 0.04, t, 0.3), [[1, h - 0.78], [1.01, h - 0.4], [1, h - 0.1], [0.96, h]], hell));
    });
  },
  armlehne(k, m) {
    const { b, t, y: h } = m, { tief, stoff, hell } = bezug(m);
    k.bei(lage(0, 0, 0, vorn(m)), () => {
      k.quader(b - 0.02, 0.62, t - 0.02, tief);
      fransen(k, b, t);
      k.bei(lage(0, 0.62, 0), () => k.quader(b - 0.06, h - 1.7, t - 0.06, stoff));
      vor(k, t / 2 - 0.03, 0, () => naht(k, [[-b / 2 + 0.2, 0.84], [-b / 2 + 0.2, h - 1.3], [b / 2 - 0.2, h - 1.3], [b / 2 - 0.2, 0.84]]));
      k.polster(rundeck(b, t, 0.3), [[0.96, h - 1.1], [1, h - 0.9], [1, h - 0.2], [0.94, h]], hell);
    });
  },
  sofalehne(k, m) {
    const { b, t, y: h } = m, { stoff, hell } = bezug(m), knoepfe = b > 5 ? [-0.35, -0.14, 0.14, 0.35] : [-0.25, 0.25];
    k.bei(lage(0, 0, 0, vorn(m)), () => {
      k.quader(b, h - 0.7, t, stoff);
      k.polster(rundeck(b, t, 0.3), [[1, h - 0.7], [1, h - 0.16], [0.95, h]], hell);
      vor(k, t / 2, 0, () => { if (b > 5) naht(k, [[0, 3.3], [0, h - 0.8]]); for (const x of knoepfe) k.bei(lage(x * b, 4.4, 0.02), () => k.kugel(0.16, 7, { farbe: FARBE.senf, linie: 1 }, 0.1)); });
    });
  },

  /** Gegenüber vom Sofa: zwei Türen, dazwischen ein Fach mit dem Spieler und ein paar Hüllen. */
  fernsehbank(k, { b, t, y: h }) {
    const holz: Anstrich = { ...HOLZ, farbe: '#b9805a', gross: 3, linie: 1.4 }, tuer: Anstrich = { farbe: '#f0e2c4', muster: 'stift', linie: 1.2 };
    k.quader(b - 0.2, h - 0.3, t - 0.2, { ...holz, farbe: '#94603f' });
    k.bei(lage(0, h - 0.3, 0), () => k.quader(b, 0.3, t, holz));
    vor(k, t / 2 - 0.1, Math.PI, () => {
      for (const s of [-1, 1]) front(k, s * b * 0.34, 0.24, b * 0.28, h - 0.7, tuer, 'knopf', -s * b * 0.1);
      k.bei(lage(0, (h - 0.3) / 2, 0.01), () => k.blatt(kasten(b * 0.34, h - 0.7), { farbe: '#4a3430', linie: 1.2 }));
      k.bei(lage(-0.9, 0.3, 0.04), () => { k.brett(2, 0.5, 0.08, { farbe: '#4a4447', muster: 'stift', linie: 1.1 }); k.bei(lage(0.6, 0.25, 0.05), () => k.blatt(kreis(0.08, 7), { farbe: FARBE.lampe, licht: [0.6, 0.8] })); });
      for (const [i, farbe] of ['#c2604f', '#5f97a8', '#dba63c', '#a9557a', '#6f9f63', '#f3ead6'].entries()) k.bei(lage(0.5 + i * 0.24, 0.3, 0.05), () => k.brett(0.2, 1.3 - (i % 3) * 0.14, 0.1, { farbe, linie: 0.9 }));
    });
  },
  /** Er ist aus. Den Knopf und das Bild, wenn ihn jemand anmacht, hängt sabotage/fernseher.ts davor. */
  fernseher(k, { b, t, y: h }) {
    const rahmen: Anstrich = { farbe: '#3f3a40', muster: 'stift', linie: 1.4 };
    k.quader(b * 0.3, 0.24, t, rahmen);
    k.bei(lage(0, 0.2, 0), () => k.quader(b, h - 0.2, t * 0.7, rahmen));
    vor(k, t * 0.35 + 0.01, Math.PI, () => {
      const bb = b - 1.5, hh = h - 0.66, y = 0.2 + (h - 0.2) / 2, feld = { x: -3.55, y: 0.95 }, blass = { farbe: '#cfc6b4', linie: 1 };
      k.bei(lage(0.5, y, 0), () => {
        k.blatt(kasten(bb, hh), { farbe: '#2b3340', linie: 1.6 });
        // Das Fenster gegenüber spiegelt sich.
        k.blatt([[-bb * 0.4, hh * 0.38], [-bb * 0.22, hh * 0.38], [-bb * 0.34, -hh * 0.1], [-bb * 0.44, -hh * 0.1]], { farbe: '#455064' }, [], 0.006);
        k.blatt([[-bb * 0.18, hh * 0.38], [-bb * 0.13, hh * 0.38], [-bb * 0.25, -hh * 0.1], [-bb * 0.3, -hh * 0.1]], { farbe: '#455064' }, [], 0.006);
      });
      // Daneben das Bedienfeld: Lautsprecher, zwei Drehknöpfe und unten, wo ein Mensch gerade hinreicht, der Kragen für den großen Knopf.
      k.bei(lage(feld.x, y, 0), () => k.blatt(rundeck(1.02, hh, 0.12), { farbe: '#5a5460', linie: 1.4 }, [], 0.01));
      for (let i = 0; i < 5; i++) k.bei(lage(feld.x, 4.55 - i * 0.2, 0.02), () => k.blatt(kasten(0.72, 0.08), { farbe: '#2b2830' }));
      for (const [i, yy] of [3.05, 2.3].entries()) k.bei(lage(feld.x, yy, 0.02, 0, R), () => { k.drehkoerper([[0.25, 0], [0.25, 0.1], [0.2, 0.14], [0, 0.14]], 12, blass); k.bei(lage(0, 0.15, 0, i ? 0.6 : -0.7), () => k.quader(0.06, 0.03, 0.3, { farbe: '#3f3a40' })); });
      k.bei(lage(feld.x, feld.y, 0.012), () => k.blatt(kreis(0.42, 18), { farbe: FARBE.creme, linie: 1.4 }));
      k.bei(lage(feld.x, feld.y + 0.8, 0.02), () => { k.bogen(0, 0, 0.13, '#e2331c', 4); k.zug([[0, 0.02], [0, 0.2]], '#e2331c', 4, 0.004); });
    });
  },

  /** Ein Berg aus Decke. An der Wand das Kopfende, davor das Kissen, flach genug zum Darüberlaufen. */
  riesenbett(k, { b, t, y: h }) {
    const holz: Anstrich = { ...HOLZ, farbe: '#b5794a', gross: 3, linie: 1.4 }, decke: Anstrich = { farbe: '#e3b558', muster: 'flausch', gross: 1.6, linie: 1.4 }, flicken = ['#c2604f', '#f3ead6', '#7fa7b4', '#c2604f', '#7fa7b4', '#f3ead6'];
    k.quader(b, 1.5, t, holz);
    k.bei(lage(-0.05, 1.5, -0.05), () => k.quader(b - 0.1, 0.7, t - 0.1, { farbe: FARBE.creme, muster: 'papier', linie: 1 }));
    for (const [weit, dreh, l] of [[b / 2, R, t], [t / 2, 0, b]] as const) vor(k, weit, dreh, () => {
      for (const y of [0.34, 1.18]) k.linie([-l / 2, y, 0.01], [l / 2, y, 0.01], 1);
      // Die Decke hängt in Bögen über die Kante.
      const n = Math.round(l / 1.5), zipfel: P2[] = [];
      for (let i = 0; i <= n * 2; i++) zipfel.push([-l / 2 + (i * l) / (2 * n), i % 2 ? 1.02 : 1.3]);
      k.blatt([...zipfel, [l / 2, 2.7], [-l / 2, 2.7]], { ...decke, farbe: '#d6a548' }, [], 0.07);
      k.zug(zipfel, FARBE.terrakotta, 4, 0.08);
    });
    k.bei(lage(1.4, 0, 0), () => k.polster(rundeck(b - 2.8, t, 0.7, 3), [[1.0, 2.3], [1.0, 2.7], [0.99, h - 0.12], [0.96, h]], decke));
    // Flicken und Steppnähte.
    k.bei(amBoden(1.4, h + 0.012, 0), () => {
      const bx = (b - 2.8) * 0.88, tz = t * 0.88;
      for (let i = 0; i < 6; i++) { const x = -bx / 2 + ((i % 3) + 0.5) * (bx / 3), y = -tz / 2 + ((i % 2) + 0.5) * (tz / 2); k.blatt(kasten(bx / 3 - 0.5, tz / 2 - 0.6).map(([p, q]): P2 => [p + x, q + y]), { farbe: flicken[i]!, muster: i % 2 ? 'karo' : 'stoff', gross: i % 2 ? 1 : 4, linie: 1.2 }); k.zug(kasten(bx / 3 - 0.8, tz / 2 - 0.9).map(([p, q]): P2 => [p + x, q + y]), FARBE.creme, 2.4, 0.006, true); }
    });
    k.bei(lage(-b / 2 + 1.6, 0, 0), () => k.polster(rundeck(2.8, t - 2.4, 0.7), [[0.86, 2.2], [1, 2.75], [0.98, h - 0.1], [0.94, h + 0.02]], { farbe: '#f7f1e2', muster: 'flausch', linie: 1.4 }));
  },

  kopfende(k, { b, t, y: h }) {
    const holz: Anstrich = { ...HOLZ, farbe: '#b5794a', gross: 3, linie: 1.4 };
    k.quader(b, h, t, holz);
    vor(k, b / 2, R, () => { for (const z of [-1, 0, 1]) k.bei(lage((z * t) / 3.2, h - 1.25, 0.01), () => k.zug(kasten(2.6, 1.7), FARBE.holzTief, 2.4, 0.004, true)); });
  },

  nachttisch(k, { x, z, b, t, y: h }, ecken, oben) {
    const holz: Anstrich = { farbe: '#e4a57f', muster: 'tischholz', linie: 1.4 };
    k.quader(b - 0.1, h - 0.3, t - 0.1, holz);
    k.bei(lage(0, h - 0.3, 0), () => k.quader(b, 0.3, t, { ...holz, farbe: '#b9704d' }));
    vor(k, b / 2 - 0.05, R, () => { front(k, 0, 0.3, t - 0.5, 1.3, { ...holz, farbe: '#eeb893', linie: 1.2 }, 'knopf'); front(k, 0, 1.7, t - 0.5, 1.25, { ...holz, farbe: '#eeb893', linie: 1.2 }, 'knopf'); });
    // Der Schirm hängt über den Köpfen, der Fuß darunter ist ein eigenes Möbel (leuchte).
    lose(k, oben, { art: 'schirm', ort: { x: x - 0.6, y: h + 1.9, z: z - 0.6 }, weit: 1.3, hoch: 1.7 }, () => k.bei(lage(-0.6, h, -0.6), () => k.drehkoerper([[0, 1.9], [1.3, 1.9], [0.8, 3.5], [0, 3.5]], ecken, { farbe: FARBE.lampe, muster: 'stoff', gross: 3, licht: [0.3, 0.6] })));
  },

  /** Er steht offen. Das Gemüsefach unten ist zu, die Fächer fangen über den Köpfen an, und die Tür hängt noch höher. */
  kuehlschrank(k, { b, t, y: h }, ecken, oben) {
    const weiss: Anstrich = { farbe: '#d5e6e8', muster: 'stift', linie: 1.4 }, innen: Anstrich = { farbe: '#f3fafa', muster: 'papier', linie: 1, licht: [0.16, 0.4] }, d = 0.4, auf = t / 2 - 2.2;
    k.bei(lage(0, 0, (auf - t / 2) / 2), () => k.quader(b, h, auf + t / 2, weiss));
    for (const s of [-1, 1]) k.bei(lage((s * (b - d)) / 2, 0, (auf + t / 2) / 2), () => k.quader(d, h, t / 2 - auf, weiss));
    for (const [y, dick] of [[0, KOPFFREI], [h - d, d], [3.9, 0.12], [6, 0.12]] as const) k.bei(lage(0, y, (auf + t / 2) / 2), () => k.quader(b - 2 * d, dick, t / 2 - auf, y ? innen : weiss));
    k.bei(lage(0, 0, auf + 0.012), () => k.blatt([[-b / 2 + d, KOPFFREI], [b / 2 - d, KOPFFREI], [b / 2 - d, h - d], [-b / 2 + d, h - d]], innen));
    vor(k, t / 2, 0, () => { front(k, 0, 0.3, b - 0.6, 1.4, { ...weiss, farbe: '#bcd6da', linie: 1.2 }, 'quer'); });
    const z = (auf + t / 2) / 2 + 0.2;
    // Milch, Käse, Ei und ein Glas: groß genug, um darin zu baden.
    k.bei(lage(-1.2, KOPFFREI, z), () => { k.quader(0.95, 1.2, 0.95, { farbe: FARBE.creme, muster: 'papier' }); k.bei(lage(0, 1.2, 0, R / 2), () => k.drehkoerper([[0.67, 0], [0.12, 0.5], [0, 0.5]], 4, { farbe: FARBE.blaugrau, muster: 'stift' }, 0.9)); k.bei(lage(0, 0.3, 0.48), () => k.blatt([[-0.47, 0], [0.47, 0], [0.47, 0.5], [-0.47, 0.5]], { farbe: FARBE.blaugrau, muster: 'stift' })); });
    k.bei(lage(0.8, KOPFFREI, z), () => k.platte([[-0.9, 0], [0.9, 0], [0.9, 0.35], [-0.9, 1.1]], 0.9, { farbe: FARBE.senf, linie: 1.2 }, { farbe: FARBE.senf }, { farbe: '#f0c868', linie: 1 }));
    for (const [i, x] of [-1.3, -0.6, 0.1].entries()) k.bei(lage(x, 4.3, z), () => k.kugel(0.32, 8, { farbe: i % 2 ? '#e9c4a2' : FARBE.creme, linie: 1.1 }, 0.42));
    k.bei(lage(1.2, 4.02, z), () => k.drehkoerper([[0.5, 0], [0.5, 1.1], [0.4, 1.25], [0.4, 1.5], [0, 1.5]], ecken, { farbe: FARBE.terrakotta, muster: 'stift' }));
    k.bei(lage(0, 6.12, z), () => k.drehkoerper([[0.9, 0], [1.1, 0.8], [0, 0.95]], ecken, { farbe: FARBE.laub, muster: 'stift' }));
    // Der Schnee quillt über die Kante des Fachs.
    for (const [x, y, r] of [[-1.5, KOPFFREI, 0.5], [0, KOPFFREI, 0.42], [1.5, KOPFFREI, 0.5]] as const) k.bei(lage(x, y, t / 2 - 0.25), () => k.kugel(r, 8, { farbe: '#f7fbfd', muster: 'papier', linie: 0.8, linienfarbe: '#a9c3cf' }, r * 0.6));
    k.an(oben, () => k.bei(lage(-b / 2 + 0.1, KOPFFREI, t / 2, -R + 0.35), () => k.bei(lage(b / 2, 0, 0.2), () => {
      k.quader(b, h - KOPFFREI, 0.4, weiss);
      for (const y of [1, 3.4]) k.bei(lage(0, y, -0.42), () => k.quader(b - 0.7, 0.7, 0.5, { ...innen, linie: 1.1 }));
      k.bei(lage(b / 2 - 0.4, 1.6, 0.4), () => k.quader(0.22, 2.6, 0.3, STAHL));
      k.bei(lage(-0.4, 4.6, 0.21), () => k.blatt(kasten(1.7, 1.7), { muster: 'wirDrei', linie: 1 }));
    })));
  },

  /** Herd, Spüle und Schränke in einem Stück. Topf und Kessel stehen als eigene Möbel darauf. */
  riesenzeile(k, { b, t, y: h }) {
    const tuer: Anstrich = { farbe: '#7fb0aa', muster: 'stift', linie: 1.2 }, HERD = 5.2;
    k.quader(b - 0.16, h - 0.45, t, { ...tuer, farbe: '#5f8f8b', linie: 1.4 });
    k.bei(lage(0, h - 0.45, 0), () => k.quader(b, 0.45, t, { ...HOLZ, gross: 3, linie: 1.4 }));
    vor(k, b / 2 - 0.08, -R, () => {
      // x läuft nach Süden: Türen, Schubladen, Herd, Tür.
      // Unter dem Becken ist die Tür zu kurz: Dort geht es in ein Rohr (rohre.ts im Kern).
      k.blatt([[-9.5, 0.1], [-7.1, 0.1], [-7.1, 1.75], [-9.5, 1.75]], { farbe: '#4a3a3c', linie: 1.4 }, [], 0.012);
      front(k, -8.3, 1.8, 2.5, 3, tuer, 'hoch', 0.9);
      for (const [i, y] of [0.4, 1.95, 3.4].entries()) front(k, -5.45, y, 2.8, i ? 1.3 : 1.4, { ...tuer, farbe: '#8fbdb7' }, 'quer');
      front(k, -2.55, 0.4, 2.7, 4.4, tuer, 'hoch', -0.95);
      front(k, 0.3, 0.4, 2.7, 4.4, tuer, 'hoch', 0.95);
      for (const [i, y] of [0.4, 1.95, 3.4].entries()) front(k, 2.55, y, 1.5, i ? 1.3 : 1.4, { ...tuer, farbe: '#8fbdb7' }, 'knopf');
      k.bei(lage(HERD, 0.2, 0.07), () => k.brett(3.5, 4.7, 0.14, { farbe: '#e6e0d2', muster: 'stift', linie: 1.4 }));
      k.bei(lage(HERD, 2, 0.15), () => { k.blatt(rundeck(2.7, 2.3, 0.3), { farbe: '#4a3a3c', linie: 1.6 }); k.fleck(FLECK.schein, 1.2, 1, '#ff9d4d', 0.6, 0.6); k.zug([[-0.9, -0.2], [-0.3, 0.7]], FARBE.creme, 4, 0.012); });
      k.bei(lage(HERD, 3.5, 0.3), () => k.brett(2.9, 0.2, 0.2, STAHL));
      for (const x of [-1.2, -0.4, 0.4, 1.2]) k.bei(lage(HERD + x, 4.3, 0.16), () => k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.26, 0], [0.2, 0.22], [0, 0.22]], 8, { farbe: FARBE.terrakotta, linie: 1 })));
      front(k, 8.3, 0.4, 2.5, 4.4, tuer, 'hoch', -0.9);
    });
    // Die Spüle unter dem Fenster und die Kochstellen: nur aufgemalt, man läuft darüber.
    k.bei(amBoden(-0.3, h + 0.01, -7.3), () => { k.blatt(rundeck(2.6, 3, 0.4), { farbe: '#c3cfd2', linie: 1.3 }); k.blatt(rundeck(2, 2.4, 0.4), { farbe: '#8fa2a7', linie: 1 }, [], 0.01); k.blatt(kreis(0.24, 10), { farbe: '#4a3a3c', linie: 1 }, [], 0.02); });
    for (const z of [3.7, 6.1]) k.bei(amBoden(-0.1, h + 0.01, z), () => { k.blatt(kreis(1.1, 14), { farbe: '#4a3a3c', linie: 1 }); k.bogen(0, 0, 0.7, FARBE.terrakotta, 5, 0, 7, 14); });
  },

  riesenregal(k, { b, t, y: h }, ecken) {
    const holz: Anstrich = { ...HOLZ, farbe: '#c99a63', gross: 3, linie: 1.4 }, d = 0.34;
    k.quader(b, KOPFFREI, t, holz);
    vor(k, t / 2, 0, () => { for (const s of [-1, 0, 1]) front(k, (s * b) / 3, 0.25, b / 3 - 0.24, KOPFFREI - 0.55, { ...holz, farbe: '#dcb27b', linie: 1.2 }, 'knopf'); });
    for (const s of [-1, 1]) k.bei(lage((s * (b - d)) / 2, KOPFFREI, 0), () => k.quader(d, h - KOPFFREI, t, holz));
    // Die Rückwand sitzt zwei Zentimeter weiter innen als die Bretter und endet unter dem obersten: In einer Ebene mit ihnen flimmerte sie.
    k.bei(lage(0, KOPFFREI, -t / 2 + 0.07), () => k.quader(b - 2 * d + 0.04, h - d - KOPFFREI, 0.1, { ...holz, farbe: '#a87b4e' }));
    for (const y of [4.6, 7, h - d]) k.bei(lage(0, y, 0), () => k.quader(b - 2 * d, d, t, holz));
    const dose = (x: number, y: number, farbe: string, r = 0.72): void => k.bei(lage(x, y, 0.3), () => { k.drehkoerper([[r, 0], [r, 1.4], [r * 1.06, 1.44], [r * 1.06, 1.56], [0, 1.56]], ecken, { ...STAHL, linie: 1.3 }); k.drehkoerper([[r * 1.02, 0.3], [r * 1.02, 1.1]], ecken, { farbe, muster: 'stift', linie: 0 }); });
    dose(-2.6, KOPFFREI, FARBE.terrakotta); dose(-0.9, KOPFFREI, FARBE.senf); dose(0.8, KOPFFREI, '#2f6f9e');
    k.bei(lage(2.5, KOPFFREI, 0.2, 0.2), () => k.quader(1.5, 1.5, 1.6, { farbe: FARBE.pappe, muster: 'pappe', gross: 2 }));
    k.bei(lage(-1.8, 4.94, 0.2, -0.1), () => { k.quader(2.6, 1.4, 1.8, { farbe: FARBE.pappeHell, muster: 'pappe', gross: 2 }); k.bei(lage(0, 0.7, 0.92), () => k.blatt(kasten(1.4, 0.7), { muster: 'herz', linie: 1 })); });
    dose(1.2, 4.94, FARBE.laub, 0.6); dose(2.7, 4.94, FARBE.pflaume, 0.6);
    k.bei(lage(0, 7.34, 0), () => k.quader(3.4, 0.9, 1.8, { farbe: FARBE.blaugrau, muster: 'stift' }));
  },



  /** Neun breite Schubladen; aus einer hängt ein Schal. */
  kommode(k, { b, t, y: h }) {
    const lack: Anstrich = { farbe: '#a9c4b0', muster: 'stift', linie: 1.2 }, je = (t - 0.5) / 3, hoch = (h - 0.75) / 3;
    k.quader(b - 0.16, h - 0.36, t - 0.1, { ...lack, farbe: '#7f9f8a', linie: 1.4 });
    k.bei(lage(0, h - 0.36, 0), () => k.quader(b, 0.36, t, { ...HOLZ, gross: 3, linie: 1.4 }));
    vor(k, b / 2 - 0.08, -R, () => {
      for (let i = 0; i < 9; i++) front(k, ((i % 3) - 1) * je, 0.24 + Math.floor(i / 3) * hoch, je - 0.24, hoch - 0.16, i % 2 ? { ...lack, farbe: '#bcd2c0' } : lack, 'quer');
      k.bei(lage(je * 0.2, 0, 0.2), () => { k.blatt([[-0.5, 2 * hoch + 0.2], [0.5, 2 * hoch + 0.3], [0.6, 1.1], [0.36, 0.86], [0.1, 1.06], [-0.2, 0.8], [-0.5, 1.02]], { farbe: '#dba63c', muster: 'karo', linie: 1.3 }); });
    });
    // Ein Deckchen liegt unter der Vase.
    k.bei(amBoden(-0.2, h + 0.01, -3.7), () => { k.blatt(kreis(1.5, 16).map(([x, y], i): P2 => [x * (i % 2 ? 1 : 0.9), y * (i % 2 ? 1 : 0.9)]), { farbe: '#fbf3df', muster: 'papier', linie: 1 }); k.bogen(0, 0, 1.1, FARBE.terrakotta, 2, 0, 7, 14); });
  },
  /** Zwei Reihen Schuhe, Paar neben Paar. Unten in der Mitte fehlt eines: Dort steckt ein Rohr (rohre.ts im Kern). */
  schuhregal(k, { b, t, y: h }) {
    const holz: Anstrich = { ...HOLZ, farbe: '#d2a469', gross: 3, linie: 1.4 }, d = 0.24, fach = (h - 0.2 - 3 * d) / 2;
    k.quader(b, 0.2, t - 0.1, { ...holz, farbe: '#9b7049' });
    // Auch hier: die Rückwand etwas weiter innen, und die Seiten gehen bis unter das oberste Brett, nicht hindurch.
    k.bei(lage(0, 0, -t / 2 + 0.21), () => k.quader(b - 0.1, h - 0.1, 0.38, { ...holz, farbe: '#9b7049' }));
    for (const x of [-1, 1]) k.bei(lage((x * (b - d)) / 2, 0.2, 0), () => k.quader(d, h - 0.2 - d, t, holz));
    for (const y of [0.2, 0.2 + d + fach, h - d]) k.bei(lage(0, y, 0), () => k.quader(b - (y < h - d ? 2 * d : 0), d, t, holz));
    const toene = ['#c2604f', '#5f97a8', '#dba63c', '#a9557a', '#6f9f63', '#8a5a4a'];
    for (let i = 0; i < 12; i++) if (i !== 2 && i !== 3) k.bei(lage(((i % 6) - 2.5) * (b - 2 * d) / 6, 0.2 + d + Math.floor(i / 6) * (d + fach), t / 2 - 1.42, -R), () => stehschuh(k, toene[(Math.floor((i % 6) / 2) + Math.floor(i / 6) * 3) % 6]!));
  },

  lampenfuss(k, { x, z, b, y: h }, ecken, oben) {
    k.drehkoerper([[0, 0], [b / 2, 0], [b / 2, h * 0.6], [b / 2 - 0.2, h], [0, h]], ecken + 4, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.4 });
    k.bei(amBoden(0, 0.03, 0), () => k.fleck(FLECK.schein, 7, 6, '#ffb961', 0.2, 0.3));
    lose(k, oben, { art: 'schirm', ort: { x, y: 9.8, z }, weit: 3, hoch: 3 }, () => k.bei(lage(0, 7.4, 0), () => {
      k.drehkoerper([[3, 0], [1.7, 3.2], [0, 3.2]], ecken, { farbe: '#ffd08a', muster: 'karo', licht: [0.35, 0.8], linie: 1.4 });
      for (let i = 0; i < ecken; i++) { const w = (i / ecken) * 2 * Math.PI; k.linie([Math.cos(w) * 2.98, 0, Math.sin(w) * 2.98], [Math.cos(w) * 2.98, -0.5, Math.sin(w) * 2.98], 4, FARBE.terrakotta); }
      k.schlauch([[1, 0.4, 0], [1, -3.4, 0]], 0.04, 4, { farbe: FARBE.senf, linie: 0 });
      k.bei(lage(1, -3.6, 0), () => k.kugel(0.22, 6, { farbe: FARBE.senf, linie: 1 }));
    }));
  },
  lampenstange(k, { b, y: h }, ecken) { k.drehkoerper([[b / 2, 0], [b / 2, h], [0, h]], Math.min(8, ecken), { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }); },
  /** Vierkant mit Kerben: Daran klettert man, und zwar an der ganzen Seite. */
  saeule(k, { b, t, y: h }) {
    k.quader(b, h + BEINUEBERSTAND, t, { farbe: '#c68b55', muster: 'tischholz', linie: 1.4 });
    kerben(k, b, t, h, FARBE.holzTief);
  },
  stuhlbein(k, { b, t, y: h }) {
    // Eine Spur schmaler: Die Lehne ist vorn genau so weit vorn wie die hinteren Beine.
    k.quader(b - 0.02, h + BEINUEBERSTAND, t - 0.02, { farbe: '#7fa7b4', muster: 'stift', linie: 1.3 });
    kerben(k, b, t, h, '#4f7683');
  },
};

/** Die Farbe der Platten; das Alien sieht sie durchscheinend (tischglas.ts). */
export const PLATTENFARBE = { esstisch: '#c98f5a', couchtisch: '#a8653f', stuhl: '#7fa7b4', rueckenlehne: '#7fa7b4', tischtuch: '#c2604f', werkbank: '#b58a62', regalbrett: '#c39a6b', rutschbrett: '#dba63c' } as const;

/** Tischplatten, Stuhl und Tischtuch, wie die Menschen sie sehen. Dem Alien verdeckten sie, was darunter läuft: Es bekommt tischglas.ts. */
export function hochplatten(h: Haus): void {
  for (const p of HOCHPLATTEN) {
    const { k, oben } = abteilBei(h, p.x, p.z), { b, t, dicke, y } = p, lack: Anstrich = { farbe: PLATTENFARBE.stuhl, muster: 'stift', linie: 1.4 };
    k.an(oben, () => k.bei(lage(p.x, y - dicke, p.z), () => k.stueck(() => {
      switch (p.art) {
        case 'stuhl': k.quader(b, dicke, t, lack); break;
        case 'rueckenlehne':
          // Geschlossen, damit niemand gegen Luft läuft; die Sprossen sind aufgesetzt.
          k.quader(b, dicke, t, { ...lack, farbe: '#8fb4c0' });
          for (const s of [-1, 1]) vor(k, t / 2, s > 0 ? 0 : Math.PI, () => { for (const x of [-1.4, 0, 1.4]) k.bei(lage(x, dicke / 2, 0.01), () => k.zug(kasten(1, dicke - 1), '#4f7683', 2.4, 0.004, true)); });
          break;
        case 'tischtuch':
          // Von vorn und von hinten ein Tuch: Daran geht es vom Stuhl auf den Tisch.
          for (const s of [-1, 1]) vor(k, t / 2, s > 0 ? 0 : Math.PI, () => {
            const n = 6, saum: P2[] = Array.from({ length: n + 1 }, (_, i): P2 => [-b / 2 + (i * b) / n, i % 2 ? 0 : 0.35]);
            k.blatt([...saum, [b / 2, dicke + 0.04], [-b / 2, dicke + 0.04]], { muster: 'karo', linie: 1.2 }, [], 0.01);
            k.zug(saum, FARBE.terrakotta, 4, 0.02);
          });
          break;
        case 'werkbank':
          k.quader(b, dicke, t, { farbe: PLATTENFARBE.werkbank, muster: 'tischholz', gross: 2, linie: 1.5 });
          // Was auf der Platte liegt, ist flach: Hier läuft man. Ein Bauplan, Brandflecken, ein Ring vom Kaffee.
          k.bei(amBoden(0, dicke + 0.012, 0), () => {
            k.bei(lage(-0.1, -0.6, 0, 0, 0, 0.14), () => { k.blatt(kasten(1.9, 2.5), { farbe: '#3f6f9c', muster: 'papier', linie: 1.2 }); k.zug(kreis(1, 18).map(([p, q]): P2 => [p * 0.7, q * 0.2]), '#dfeefa', 2.4, 0.006, true); k.zug(kreis(1, 12).filter(([, q]) => q >= -0.01).map(([p, q]): P2 => [p * 0.34, 0.12 + q * 0.34]), '#dfeefa', 2.4, 0.006); for (const y of [-0.6, -0.8, 0.85]) k.zug([[-0.7, y], [0.5, y]], '#dfeefa', 1.6, 0.006); });
            for (const [x, y, g] of [[0.7, 2.6, 0.34], [-0.8, 1.5, 0.22], [0.5, -3, 0.28]] as const) k.bei(lage(x, y, 0), () => k.fleck(FLECK.rund, g, g, '#2b1d16', 0.7, 0.7));
            k.bogen(-0.7, 2.9, 0.3, '#6d4a30', 4);
          });
          break;
        case 'regalbrett': {
          k.quader(b, dicke, t, { ...HOLZ, farbe: PLATTENFARBE.regalbrett, gross: 2, linie: 1.4 });
          // Darunter Winkel aus Holz, an der Wand entlang.
          const laengs = b > t, l = laengs ? b : t;
          for (const s of [-1, 1]) k.bei(laengs ? lage(s * (l / 2 - 0.4), 0, t / 2, R) : lage(b / 2, 0, s * (l / 2 - 0.4), Math.PI), () => k.bei(lage(0, 0, 0.07), () => k.platte([[0, -0.95], [0.16, -0.95], [(laengs ? t : b) - 0.2, -0.02], [0, -0.02]], 0.14, HOLZ, HOLZ, { ...HOLZ, farbe: FARBE.holzTief })));
          break;
        }
        case 'rutschbrett':
          // Vom Schrank hinüber zur Klappe, mit Pfeilen: Hier geht es los.
          k.quader(b, dicke, t, { farbe: PLATTENFARBE.rutschbrett, muster: 'tischholz', linie: 1.4 });
          k.bei(amBoden(0, dicke + 0.012, 0, Math.PI), () => { for (const y of [-0.45, 0, 0.45]) k.zug([[-0.4, y - 0.2], [0, y + 0.06], [0.4, y - 0.2]], FARBE.creme, 8, 0); });
          break;
        case 'couchtisch': k.quader(b, dicke, t, { farbe: PLATTENFARBE.couchtisch, muster: 'tischholz', linie: 1.5 }); break;
        case 'esstisch':
          k.quader(b, dicke, t, { farbe: PLATTENFARBE.esstisch, muster: 'tischholz', linie: 1.5 });
          // Der Läufer liegt quer, sein Ende hängt über dem Stuhl hinunter.
          k.bei(amBoden(51.2 - p.x, dicke + 0.02, 0), () => { k.blatt(kasten(3.6, t), { muster: 'karo', linie: 1.2 }); for (const s of [-1, 1]) k.zug([[s * 1.7, -t / 2], [s * 1.7, t / 2]], FARBE.terrakotta, 4, 0.006); });
          break;
      }
    })));
  }
}

/**
 * Die Möbel des Alien. Für die Menschen sind sie Felsen, Türme und Dächer: Gegen jedes läuft man genau dort, wo es unten steht. Was darüber
 * hinausragt oder offen steht (Kühlschrankfächer, Tischplatten, Lampenschirm), fängt deshalb erst über ihren Köpfen an.
 *
 * Jedes Möbel steht in seinen eigenen Maßen: Mitte im Ursprung, y ab Boden. `oben` sehen nur die Menschen.
 */
import type { Bone } from 'three';

import { HOCHPLATTEN, type Moebel, type MoebelArt } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { abteilBei, HOLZ, kasten, kreis, rundeck, type Haus } from './formen';

const R = Math.PI / 2;
/** Bis hierher reicht kein Kopf. Tiefer ist jedes Möbel eine geschlossene Wand. */
const KOPFFREI = 1.9;
const STAHL: Anstrich = { farbe: '#aebcbf', muster: 'stift', linie: 1.1 };

/** Vor einer Schrankseite stehen: x nach rechts, y nach oben, die Fläche bei z = 0. */
const vor = (k: Bastler, weit: number, dreh: number, bau: () => void): void => k.bei(lage(Math.sin(dreh) * weit, 0, Math.cos(dreh) * weit, dreh), bau);
/** Schublade oder Schranktür mit abgesetztem Feld und Griff. `griff`: waagerecht, senkrecht oder ein Knopf. */
function front(k: Bastler, x: number, y: number, b: number, h: number, a: Anstrich, griff: 'quer' | 'hoch' | 'knopf', wo = 0): void {
  k.bei(lage(x, y, 0.06), () => k.brett(b, h, 0.12, a));
  k.bei(lage(x, y + h / 2, 0.128), () => k.zug(kasten(b - 0.44, h - 0.4), FARBE.tinte, 0.8, 0, true));
  const metall: Anstrich = { farbe: FARBE.senf, muster: 'stift', linie: 1.1 };
  if (griff === 'quer') k.bei(lage(x, y + h * 0.62, 0.28), () => k.brett(Math.min(1.5, b * 0.4), 0.16, 0.16, metall));
  if (griff === 'hoch') k.bei(lage(x + wo, y + h * 0.36, 0.3), () => k.brett(0.2, Math.min(2, h * 0.3), 0.2, metall));
  if (griff === 'knopf') k.bei(lage(x + wo, y + h / 2, 0.3), () => k.kugel(0.2, 7, metall));
}
const naht = (k: Bastler, punkte: readonly P2[], farbe: string = FARBE.creme): void => k.zug(punkte, farbe, 3);

type Bau = (k: Bastler, m: Moebel, ecken: number, oben: Bone) => void;
export const RIESENBAU: Partial<Record<MoebelArt, Bau>> = {
  riesensofa(k, { b, t, y: h }, _ecken, oben) {
    const stoff: Anstrich = { farbe: '#8c3f63', muster: 'stoff', gross: 4, linie: 1.4 }, hell: Anstrich = { ...stoff, farbe: '#a9557a' }, arm = 1.7;
    k.quader(b - 0.02, 0.62, t - 0.02, { ...stoff, farbe: '#5d2743' });
    // Fransen, jede so lang wie ein Bein.
    vor(k, t / 2, 0, () => { for (let x = -b / 2 + 0.2; x < b / 2; x += 0.42) k.linie([x, 0.6, 0.02], [x + 0.04, 0.08, 0.02], 3.4, FARBE.senf); });
    k.bei(lage(0, 0.62, 0), () => k.quader(b, h - 0.62 - 0.75, t, stoff));
    vor(k, t / 2, 0, () => { naht(k, [[-b / 2 + 0.2, 0.84], [b / 2 - 0.2, 0.84]]); naht(k, [[-b / 2 + 0.2, h - 1], [b / 2 - 0.2, h - 1]]); });
    const sitz = (b - 2 * arm) / 2;
    for (const s of [-1, 1]) k.bei(lage((s * sitz) / 2, 0, 0.1), () => k.polster(rundeck(sitz - 0.06, t - 0.2, 0.5), [[1, h - 0.78], [1.01, h - 0.4], [0.97, h - 0.1], [0.86, h]], hell));
    for (const s of [-1, 1]) k.bei(lage(s * (b - arm) / 2, 0, 0), () => {
      k.polster(rundeck(arm, t, 0.4), [[1, h - 0.78], [1, h - 0.1], [0.86, h + 0.1]], stoff);
      k.an(oben, () => k.polster(rundeck(arm, t, 0.4), [[1, h - 0.1], [1.06, h + 0.5], [0.92, h + 1], [0.6, h + 1.14]], stoff));
    });
    k.an(oben, () => {
      for (const s of [-1, 1]) k.bei(lage((s * sitz) / 2, 0, -t / 2 + 0.62), () => {
        k.polster(rundeck(sitz - 0.04, 1.2, 0.45), [[1, h - 0.1], [1.02, h + 1.4], [0.96, h + 2.4], [0.7, h + 2.7]], hell);
        for (const x of [-1, 1]) k.bei(lage(x * sitz * 0.24, h + 1.5, 0.62), () => k.kugel(0.16, 7, { farbe: FARBE.senf, linie: 1 }));
      });
      // Auf der Armlehne: Auf dem Sitz stehen die Körbchen.
      k.bei(lage((arm - b) / 2, h + 1.42, 0.5, 0.35), () => k.polster(rundeck(1.7, 1.7, 0.3), [[0.8, -0.34], [1, 0], [0.8, 0.34]], { farbe: FARBE.senf, muster: 'karo', linie: 1.3 }));
    });
  },

  /** Ein Berg aus Decke. An der Wand das Kopfende, davor das Kissen. */
  riesenbett(k, { b, t, y: h }, _ecken, oben) {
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
    k.bei(lage(1.4, 0, 0), () => k.polster(rundeck(b - 2.8, t, 0.7, 3), [[1.0, 2.3], [1.0, 2.7], [0.98, h - 0.12], [0.9, h]], decke));
    // Flicken und Steppnähte.
    k.bei(amBoden(1.4, h + 0.012, 0), () => {
      const bx = (b - 2.8) * 0.88, tz = t * 0.88;
      for (let i = 0; i < 6; i++) { const x = -bx / 2 + ((i % 3) + 0.5) * (bx / 3), y = -tz / 2 + ((i % 2) + 0.5) * (tz / 2); k.blatt(kasten(bx / 3 - 0.5, tz / 2 - 0.6).map(([p, q]): P2 => [p + x, q + y]), { farbe: flicken[i]!, muster: i % 2 ? 'karo' : 'stoff', gross: i % 2 ? 1 : 4, linie: 1.2 }); k.zug(kasten(bx / 3 - 0.8, tz / 2 - 0.9).map(([p, q]): P2 => [p + x, q + y]), FARBE.creme, 2.4, 0.006, true); }
    });
    k.bei(lage(-b / 2 + 1.6, 0, 0), () => k.polster(rundeck(2.8, t - 2.4, 0.7), [[0.86, 2.2], [1, 2.75], [0.96, h + 0.1], [0.7, h + 0.42]], { farbe: '#f7f1e2', muster: 'flausch', linie: 1.4 }));
    k.an(oben, () => k.bei(lage(-b / 2 + 0.35, 2, 0), () => { k.quader(0.7, 4.6, t, holz); for (const z of [-1, 0, 1]) vor(k, 0.36, R, () => k.bei(lage((z * t) / 3.2, 2.5, 0), () => k.zug(kasten(2.6, 2.8), FARBE.holzTief, 2.4, 0.004, true))); }));
  },

  riesenschrank(k, { b, t, y: h }) {
    const lack: Anstrich = { farbe: '#d98f6a', muster: 'tischholz', linie: 1.4 }, tuer: Anstrich = { ...lack, farbe: '#e4a57f', linie: 1.2 };
    k.quader(b, h - 0.5, t - 0.14, lack);
    k.bei(lage(0, h - 0.5, 0), () => k.quader(b, 0.5, t, { ...lack, farbe: '#b9704d' }));
    vor(k, t / 2 - 0.12, 0, () => {
      for (const s of [-1, 1]) { front(k, (s * b) / 4, 2, b / 2 - 0.2, h - 2.7, tuer, 'hoch', -s * (b / 4 - 0.45)); front(k, (s * b) / 4, 0.3, b / 2 - 0.2, 1.5, tuer, 'quer'); }
      // Ein Ärmel klemmt in der Tür.
      k.bei(lage(0.1, 0, 0.14), () => k.blatt([[-0.3, 2.5], [0.4, 2.3], [0.5, 4.6], [0, 5], [-0.1, 4.6]], { farbe: '#8fb4c0', muster: 'stoff', gross: 3, linie: 1.3 }));
    });
  },

  nachttisch(k, { b, t, y: h }, ecken, oben) {
    const holz: Anstrich = { farbe: '#e4a57f', muster: 'tischholz', linie: 1.4 };
    k.quader(b - 0.1, h - 0.3, t - 0.1, holz);
    k.bei(lage(0, h - 0.3, 0), () => k.quader(b, 0.3, t, { ...holz, farbe: '#b9704d' }));
    vor(k, b / 2 - 0.05, R, () => { front(k, 0, 0.3, t - 0.5, 1.3, { ...holz, farbe: '#eeb893', linie: 1.2 }, 'knopf'); front(k, 0, 1.7, t - 0.5, 1.25, { ...holz, farbe: '#eeb893', linie: 1.2 }, 'knopf'); });
    k.bei(lage(0.7, h, 0.9, 0.3), () => { k.quader(1.5, 0.3, 1.1, { farbe: FARBE.pflaume, muster: 'stift' }); k.bei(lage(0.05, 0.05, 0.05), () => k.quader(1.5, 0.2, 1.1, { farbe: FARBE.papier, linie: 0 })); });
    k.an(oben, () => k.bei(lage(-0.5, h, -0.4), () => {
      k.drehkoerper([[0.7, 0], [0.7, 0.2], [0.16, 0.4], [0.16, 2]], ecken, { farbe: FARBE.blaugrau, muster: 'stift' });
      k.drehkoerper([[1.3, 1.9], [0.8, 3.5], [0, 3.5]], ecken, { farbe: FARBE.lampe, muster: 'stoff', gross: 3, licht: [0.3, 0.6] });
    }));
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

  /** Herd, Spüle und Schränke in einem Stück. */
  riesenzeile(k, { b, t, y: h }, ecken, oben) {
    const tuer: Anstrich = { farbe: '#7fb0aa', muster: 'stift', linie: 1.2 };
    k.quader(b - 0.16, h - 0.45, t, { ...tuer, farbe: '#5f8f8b', linie: 1.4 });
    k.bei(lage(0, h - 0.45, 0), () => k.quader(b, 0.45, t, { ...HOLZ, gross: 3, linie: 1.4 }));
    vor(k, b / 2 - 0.08, -R, () => {
      // Von links nach rechts: Tür, Schubladen, Herd, Tür. x läuft nach Süden.
      front(k, -5.6, 0.4, 2.5, 4.4, tuer, 'hoch', 0.9);
      for (const [i, y] of [0.4, 1.95, 3.4].entries()) front(k, -2.8, y, 2.8, i ? 1.3 : 1.4, { ...tuer, farbe: '#8fbdb7' }, 'quer');
      front(k, 0.1, 0.4, 2.7, 4.4, tuer, 'hoch', 0.95);
      k.bei(lage(3.4, 0.2, 0.07), () => k.brett(3.5, 4.7, 0.14, { farbe: '#e6e0d2', muster: 'stift', linie: 1.4 }));
      k.bei(lage(3.4, 2, 0.15), () => { k.blatt(rundeck(2.7, 2.3, 0.3), { farbe: '#4a3a3c', linie: 1.6 }); k.fleck(FLECK.schein, 1.2, 1, '#ff9d4d', 0.6, 0.6); k.zug([[-0.9, -0.2], [-0.3, 0.7]], FARBE.creme, 4, 0.012); });
      k.bei(lage(3.4, 3.5, 0.3), () => k.brett(2.9, 0.2, 0.2, STAHL));
      for (const x of [-1.2, -0.4, 0.4, 1.2]) k.bei(lage(3.4 + x, 4.3, 0.16), () => k.bei(lage(0, 0, 0, 0, R), () => k.drehkoerper([[0.26, 0], [0.2, 0.22], [0, 0.22]], 8, { farbe: FARBE.terrakotta, linie: 1 })));
      front(k, 6.05, 0.4, 1.6, 4.4, tuer, 'hoch', -0.5);
    });
    // Spüle, Kochstellen, Suppentopf und Kessel.
    k.bei(amBoden(-0.1, h + 0.01, -0.1), () => { k.blatt(rundeck(2.6, 3, 0.4), { farbe: '#c3cfd2', linie: 1.3 }); k.blatt(rundeck(2, 2.4, 0.4), { farbe: '#8fa2a7', linie: 1 }, [], 0.01); });
    for (const z of [2.4, 4.6]) k.bei(amBoden(0, h + 0.01, z), () => { k.blatt(kreis(0.95, 14), { farbe: '#4a3a3c', linie: 1 }); k.bogen(0, 0, 0.6, FARBE.terrakotta, 5, 0, 7, 14); });
    k.bei(lage(-0.1, h, 3.4), () => {
      k.drehkoerper([[1.2, 0.02], [1.25, 1.5], [1.32, 1.56], [0, 1.56]], ecken, { farbe: FARBE.terrakotta, muster: 'stift', linie: 1.4 });
      for (const s of [-1, 1]) k.bei(lage(0, 1, s * 1.35), () => k.quader(0.5, 0.2, 0.3, { farbe: '#8c3f36', linie: 1 }));
    });
    k.bei(lage(0, h, -3.4), () => {
      k.drehkoerper([[1.1, 0.02], [1.2, 0.5], [0.8, 1.4], [0.3, 1.5], [0, 1.7]], ecken, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.4 });
      k.schlauch([[-0.9, 0.7, 0], [-1.5, 1.1, 0], [-1.7, 1.6, 0]], (q) => 0.24 - q * 0.08, 6, { farbe: FARBE.blaugrau, linie: 1.2 });
    });
    k.an(oben, () => k.bei(lage(0, 9, 0), () => k.quader(2.6, 0.3, t - 1, { ...HOLZ, gross: 3, linie: 1.4 })));
  },

  riesenregal(k, { b, t, y: h }, ecken) {
    const holz: Anstrich = { ...HOLZ, farbe: '#c99a63', gross: 3, linie: 1.4 }, d = 0.34;
    k.quader(b, KOPFFREI, t, holz);
    vor(k, t / 2, 0, () => { for (const s of [-1, 0, 1]) front(k, (s * b) / 3, 0.25, b / 3 - 0.24, KOPFFREI - 0.55, { ...holz, farbe: '#dcb27b', linie: 1.2 }, 'knopf'); });
    for (const s of [-1, 1]) k.bei(lage((s * (b - d)) / 2, KOPFFREI, 0), () => k.quader(d, h - KOPFFREI, t, holz));
    k.bei(lage(0, KOPFFREI, -t / 2 + 0.05), () => k.quader(b - 2 * d, h - KOPFFREI, 0.1, { ...holz, farbe: '#a87b4e' }));
    for (const y of [4.6, 7, h - d]) k.bei(lage(0, y, 0), () => k.quader(b - 2 * d, d, t, holz));
    const dose = (x: number, y: number, farbe: string, r = 0.72): void => k.bei(lage(x, y, 0.3), () => { k.drehkoerper([[r, 0], [r, 1.4], [r * 1.06, 1.44], [r * 1.06, 1.56], [0, 1.56]], ecken, { ...STAHL, linie: 1.3 }); k.drehkoerper([[r * 1.02, 0.3], [r * 1.02, 1.1]], ecken, { farbe, muster: 'stift', linie: 0 }); });
    dose(-2.6, KOPFFREI, FARBE.terrakotta); dose(-0.9, KOPFFREI, FARBE.senf); dose(0.8, KOPFFREI, '#2f6f9e');
    k.bei(lage(2.5, KOPFFREI, 0.2, 0.2), () => k.quader(1.5, 1.5, 1.6, { farbe: FARBE.pappe, muster: 'pappe', gross: 2 }));
    k.bei(lage(-1.8, 4.94, 0.2, -0.1), () => { k.quader(2.6, 1.4, 1.8, { farbe: FARBE.pappeHell, muster: 'pappe', gross: 2 }); k.bei(lage(0, 0.7, 0.92), () => k.blatt(kasten(1.4, 0.7), { muster: 'herz', linie: 1 })); });
    dose(1.2, 4.94, FARBE.laub, 0.6); dose(2.7, 4.94, FARBE.pflaume, 0.6);
    k.bei(lage(0, 7.34, 0), () => k.quader(3.4, 0.9, 1.8, { farbe: FARBE.blaugrau, muster: 'stift' }));
  },

  werkbank(k, { b, t, y: h }, ecken, oben) {
    const holz: Anstrich = { ...HOLZ, farbe: '#d2a469', gross: 3, linie: 1.4 }, lade: Anstrich = { farbe: '#c2604f', muster: 'stift', linie: 1.2 };
    k.quader(b - 0.3, h - 0.7, t - 0.3, { ...holz, farbe: '#9b7049' });
    k.bei(lage(0, h - 0.7, 0), () => k.quader(b, 0.7, t, holz));
    vor(k, b / 2 - 0.15, -R, () => {
      for (const s of [-1, 1]) k.bei(lage(s * (t / 2 - 0.6), 0, 0.07), () => k.brett(1.1, h - 0.7, 0.15, holz));
      for (const [i, y] of [0.35, 1.85, 3.35].entries()) { front(k, -2.8, y, 4.6, 1.35, lade, 'quer'); front(k, 2.8, y, 4.6, 1.35, { ...lade, farbe: i % 2 ? '#dba63c' : '#e0b458' }, 'quer'); }
    });
    // Schraubstock, Holzleisten und eine Säge.
    k.bei(lage(-0.9, h, -3.6), () => { k.quader(1.4, 0.5, 1.6, { ...STAHL, farbe: '#5f97a8' }); for (const z of [-0.5, 0.5]) k.bei(lage(0, 0.5, z), () => k.quader(1.3, 0.8, 0.4, { ...STAHL, farbe: '#5f97a8' })); });
    for (const [i, x] of [-0.6, 0.1, 0.8].entries()) k.bei(lage(x, h, 1.2 + i * 0.3, 0.1 * i), () => k.quader(0.5, 0.3, 5, { ...HOLZ, gross: 2 }));
    k.an(oben, () => k.bei(lage(b / 2 - 0.1, h + 1.6, -1, -R), () => {
      k.platte([[-2.6, 0], [2, 0.5], [2, 1.6], [-2.6, 2]], 0.1, { ...STAHL, linie: 1.3 }, STAHL, STAHL);
      k.bei(lage(2.8, 1.1, 0), () => k.quader(1.6, 1.3, 0.3, { farbe: FARBE.terrakotta, muster: 'stift' }));
      k.bei(lage(-4.6, 0, 0), () => { k.quader(0.4, 3.4, 0.3, HOLZ); k.bei(lage(0, 3, 0), () => k.quader(2, 0.9, 0.7, STAHL)); });
      k.bei(lage(5.4, 0.2, 0), () => k.drehkoerper([[0.3, 0], [0.34, 1.5], [0.1, 1.7], [0.1, 3.2], [0, 3.3]], Math.min(10, ecken), { farbe: FARBE.senf, muster: 'stift' }));
    }));
  },

  werkzeugkiste(k, { b, t, y: h }, _ecken, oben) {
    const rot: Anstrich = { farbe: '#c2503f', muster: 'stift', linie: 1.4 };
    k.quader(b - 0.1, 1.9, t - 0.1, rot);
    k.bei(lage(0, 1.9, 0), () => k.quader(b, 0.24, t, { ...rot, farbe: '#8c3f36' }));
    k.bei(lage(0, 2.14, 0), () => k.polster(rundeck(b - 0.1, t - 0.1, 0.12, 1), [[1, 0], [1, 0.7], [0.94, 1.06], [0.7, h - 2.14]], rot));
    vor(k, t / 2, 0, () => {
      for (const s of [-1, 1]) k.bei(lage(s * 1.7, 1.5, 0.1), () => k.brett(0.6, 1.1, 0.2, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }));
      k.bei(lage(0, 1.1, 0.01), () => { k.blatt(kasten(1.7, 0.8), { farbe: FARBE.creme, linie: 1.1 }); k.zug([[-0.5, 0], [0.5, 0]], FARBE.tinte, 5, 0.01); k.zug([[-0.5, -0.2], [-0.62, 0], [-0.5, 0.2]], FARBE.tinte, 5, 0.01); k.zug([[0.5, -0.2], [0.62, 0], [0.5, 0.2]], FARBE.tinte, 5, 0.01); });
    });
    k.an(oben, () => k.schlauch([[-1.6, h - 0.1, 0], [-1.6, h + 0.8, 0], [-1, h + 1.1, 0], [1, h + 1.1, 0], [1.6, h + 0.8, 0], [1.6, h - 0.1, 0]], 0.18, 6, { farbe: '#4a3a3c', linie: 1.2 }));
  },

  lampenfuss(k, { b, y: h }, ecken, oben) {
    k.drehkoerper([[0, 0], [b / 2, 0], [b / 2, h * 0.6], [b / 2 - 0.2, h], [0, h]], ecken + 4, { farbe: FARBE.blaugrau, muster: 'stift', linie: 1.4 });
    k.bei(amBoden(0, 0.03, 0), () => k.fleck(FLECK.schein, 7, 6, '#ffb961', 0.2, 0.3));
    k.an(oben, () => k.bei(lage(0, 7.4, 0), () => {
      k.drehkoerper([[3, 0], [1.7, 3.2], [0, 3.2]], ecken, { farbe: '#ffd08a', muster: 'karo', licht: [0.35, 0.8], linie: 1.4 });
      for (let i = 0; i < ecken; i++) { const w = (i / ecken) * 2 * Math.PI; k.linie([Math.cos(w) * 2.98, 0, Math.sin(w) * 2.98], [Math.cos(w) * 2.98, -0.5, Math.sin(w) * 2.98], 4, FARBE.terrakotta); }
      k.schlauch([[1, 0.4, 0], [1, -3.4, 0]], 0.04, 4, { farbe: FARBE.senf, linie: 0 });
      k.bei(lage(1, -3.6, 0), () => k.kugel(0.22, 6, { farbe: FARBE.senf, linie: 1 }));
    }));
  },
  lampenstange(k, { b, y: h }, ecken) { k.drehkoerper([[b / 2, 0], [b / 2, h], [0, h]], Math.min(8, ecken), { farbe: FARBE.senf, muster: 'stift', linie: 1.2 }); },
  /** Gedrechselt, aber nirgends dünner, als man daran entlangstreift. */
  saeule(k, { b, y: h }, ecken) {
    const r = b / 2, holz: Anstrich = { farbe: '#c68b55', muster: 'tischholz', linie: 1.4 };
    k.drehkoerper([[0, 0], [r, 0], [r, 0.5], [r * 0.9, 0.62], [r * 0.9, h * 0.45], [r, h * 0.5], [r * 0.92, h * 0.55], [r, h], [0, h]], ecken, holz);
  },
  stuhlbein(k, { b, y: h }, ecken) { k.drehkoerper([[0, 0], [b / 2, 0], [b / 2, h], [0, h]], Math.min(10, ecken), { farbe: '#7fa7b4', muster: 'stift', linie: 1.3 }); },
};

/** Tischplatten hoch über allen. Das Alien schaut durch sie hindurch: Es sieht nur die Beine und wer dazwischen läuft. */
export function hochplatten(h: Haus, ecken: number): void {
  for (const p of HOCHPLATTEN) {
    const { k, oben } = abteilBei(h, p.x, p.z), { b, t, dicke, y } = p;
    k.an(oben, () => k.bei(lage(p.x, y - dicke, p.z), () => {
      if (p.art === 'stuhl') {
        const lack: Anstrich = { farbe: '#7fa7b4', muster: 'stift', linie: 1.4 };
        k.quader(b, dicke, t, lack);
        for (const s of [-1, 1]) k.bei(lage(s * (b / 2 - 0.35), dicke, t / 2 - 0.35), () => k.quader(0.5, 5.4, 0.5, lack));
        for (const yy of [2.2, 3.8]) k.bei(lage(0, dicke + yy, t / 2 - 0.35), () => k.quader(b - 1, 0.9, 0.3, { ...lack, farbe: '#8fb4c0' }));
        return;
      }
      k.quader(b, dicke, t, { farbe: p.art === 'esstisch' ? '#c98f5a' : '#a8653f', muster: 'tischholz', linie: 1.5 });
      if (p.art === 'couchtisch') {
        k.bei(lage(-2, dicke, 0.4, 0.4), () => k.quader(2.4, 0.5, 1.7, { farbe: FARBE.blaugrau, muster: 'stift' }));
        k.bei(lage(2.2, dicke, -1), () => k.drehkoerper([[0.7, 0], [0.8, 1.3], [0, 1.2]], ecken, { farbe: FARBE.senf, muster: 'stift' }));
        return;
      }
      // Das Tischtuch hängt in Zipfeln herunter; von unten sieht man fast nur das.
      k.bei(lage(0, dicke, 0), () => k.quader(b + 0.1, 0.06, t + 0.1, { muster: 'karo', linie: 1.2 }));
      for (const [weit, dreh, l] of [[t / 2 + 0.06, 0, b], [t / 2 + 0.06, Math.PI, b], [b / 2 + 0.06, R, t], [b / 2 + 0.06, -R, t]] as const) vor(k, weit, dreh, () => {
        const n = Math.round(l / 2.4), saum: P2[] = Array.from({ length: 2 * n + 1 }, (_, i): P2 => [-l / 2 + (i * l) / (2 * n), i % 2 ? -1.5 : -0.9]);
        k.blatt([...saum, [l / 2, dicke + 0.06], [-l / 2, dicke + 0.06]], { muster: 'karo' }, [], 0.01);
        k.zug(saum, FARBE.terrakotta, 4, 0.02);
      });
      k.bei(lage(-2, dicke + 0.06, 0), () => k.drehkoerper([[1.6, 0], [2.4, 1.1], [2.2, 1.1], [0, 0.6]], ecken, { farbe: FARBE.blaugrau, muster: 'stift' }));
      for (const [i, x] of [-3.1, -2, -1.1].entries()) k.bei(lage(x, dicke + 1.4, i % 2 ? 0.5 : -0.4), () => k.kugel(0.8, 8, { farbe: i % 2 ? FARBE.senf : FARBE.terrakotta, muster: 'stift' }));
    }));
  }
}

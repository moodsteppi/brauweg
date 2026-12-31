/**
 * Das Terrarium und die Spledermaus: was schiefgeht, wenn man sie nicht leise genug befreit, und was sie selbst von sich gibt.
 *
 * Die drei Patzer sind laut und unverwechselbar, denn jeder von ihnen verrät einen. Die Kreatur dagegen bleibt klein und hell: acht Füßchen, ein Fiepen. Nach einem Schreck fiept sie höher,
 * aber nie so lang ansteigend wie der Anlauf der Hand (siehe rezepte.ts).
 */
import { beben, bogen, perk, streue, zisch, type Bahn } from '../../klang/schicht';
import { kalimba, klack, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const KREATURNAMEN = ['glas_quietscht', 'gloeckchen_rasselt', 'kreatur_trippelt', 'kreatur_fiept', 'kreatur_quietscht', 'kreatur_los', 'kreatur_gefangen', 'kreatur_klettert', 'kreatur_fluegel', 'kreatur_juchzt'] as const;
export type Kreaturname = (typeof KREATURNAMEN)[number];

/** Zwei kurze Laute hintereinander, der zweite etwas höher: „fi-iep". */
const fiep = (hz: number, ab: number, laut: number): { quelle: 'sine'; ab: number; dauer: number; laut: number; hoehe: Bahn; huelle: Bahn } => ({
  quelle: 'sine', ab, dauer: 0.12, laut, hoehe: [[0, hz * 0.86], [0.04, hz * 1.12], [0.12, hz]], huelle: bogen(0.12, 0.012, 0.06),
});

export const KREATURKLAENGE: Record<Kreaturname, Klang> = {
  glas_quietscht: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Der Schneider rutscht ab: Fingernägel auf Glas, zweimal, und die Scheibe klirrt nach.
    baue: (r) => {
      const h = streue(r, 2050, 0.05), dauer = 0.46;
      return [
        { quelle: 'sawtooth', ab: 0, dauer, laut: 0.8, hoehe: beben([[0, h], [0.12, h * 1.22], [0.2, h * 1.02], [0.34, h * 1.28], [dauer, h * 1.1]], 31, 0.035), huelle: ruckeln(r, dauer, 5, 0.35), filter: { art: 'bandpass', q: 2.4, bahn: [[0, 2300], [0.2, 3000], [dauer, 2500]] } },
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.35, huelle: ruckeln(r, dauer, 7, 0.25), filter: { art: 'bandpass', q: 2, bahn: [[0, 3400], [dauer, 2900]] } },
        perk('sine', 2900, 2880, 0.4, 0.35, 0.1),
      ];
    },
  },
  gloeckchen_rasselt: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    // Die Kugel springt am Rand entlang, bis sie wieder liegt.
    baue: (r) => {
      const folge = [[0, 1], [0.09, 0.85], [0.17, 0.95], [0.27, 0.7], [0.38, 0.6], [0.52, 0.42], [0.7, 0.25]] as const, dauer = 1;
      const toene = (hz: number): Bahn => folge.flatMap(([t]) => { const f = streue(r, hz, 0.05); return [[t, f], [t + 0.05, f]] as const; });
      return [
        { quelle: 'sine', ab: 0, dauer, laut: 1, hoehe: toene(2180), huelle: schlaege(folge, 0.2, dauer) },
        { quelle: 'sine', ab: 0, dauer, laut: 0.5, hoehe: toene(4350), huelle: schlaege(folge, 0.1, dauer) },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.4, hoehe: toene(1240), huelle: schlaege(folge, 0.07, dauer) },
      ];
    },
  },
  kreatur_trippelt: {
    stufe: 'mittel', wichtig: 4, pause: 0.5,
    // Acht Füßchen, je zwei fast zugleich.
    baue: (r) => {
      const folge = [0, 0.035, 0.1, 0.135, 0.2, 0.24, 0.31, 0.34, 0.42, 0.455].map((t, i) => [t + r() * 0.008, (i % 2 ? 0.6 : 1) * (1 - i * 0.05)] as const), dauer = 0.52, h = streue(r, 1350, 0.06);
      return [
        { quelle: 'triangle', ab: 0, dauer, laut: 1, hoehe: folge.flatMap(([t], i) => { const f = h * (i % 2 ? 1.16 : 1); return [[t, f], [t + 0.02, f * 0.82]] as const; }), huelle: schlaege(folge, 0.03, dauer) },
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.6, huelle: schlaege(folge, 0.018, dauer), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 2600], [dauer, 2300]] } },
      ];
    },
  },
  kreatur_fiept: {
    stufe: 'mittel', wichtig: 4, pause: 0.5,
    baue: (r) => { const h = streue(r, 1750, 0.08); return [fiep(h, 0.14, 1), fiep(h * 1.18, 0.31, 0.8), perk('triangle', h * 0.52, h * 0.5, 0.09, 0.25, 0.31)]; },
  },
  kreatur_quietscht: {
    stufe: 'laut', wichtig: 4, pause: 0.6,
    // Erschrocken: ein hoher Pieps, der zitternd abfällt, und die Flügel schwirren los.
    baue: (r) => {
      const h = streue(r, 2550, 0.06), dauer = 0.32, flattern = Array.from({ length: 9 }, (_, i) => [0.05 + i * 0.036, 0.9 - i * 0.07] as const);
      return [
        { quelle: 'sine', ab: 0, dauer, laut: 1, hoehe: beben([[0, h], [0.08, h * 1.08], [dauer, h * 0.72]], 26, 0.04), huelle: bogen(dauer, 0.008, 0.2) },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.35, hoehe: beben([[0, h / 2], [dauer, h * 0.36]], 26, 0.04), huelle: bogen(dauer, 0.008, 0.2) },
        { quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 0.5, huelle: schlaege(flattern, 0.03, 0.42), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 1500], [0.42, 1100]] } },
      ];
    },
  },
  kreatur_klettert: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    // An der Wand: dieselben Füßchen, aber schneller und mit Krallen, die in der Tapete kratzen.
    baue: (r) => {
      const folge = [0, 0.028, 0.075, 0.1, 0.15, 0.178, 0.225, 0.25].map((t, i) => [t + r() * 0.006, (i % 2 ? 0.65 : 1) * (1 - i * 0.04)] as const), dauer = 0.31, h = streue(r, 1750, 0.07);
      return [
        { quelle: 'triangle', ab: 0, dauer, laut: 0.8, hoehe: folge.flatMap(([t], i) => { const f = h * (i % 2 ? 1.2 : 1); return [[t, f], [t + 0.016, f * 0.8]] as const; }), huelle: schlaege(folge, 0.022, dauer) },
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.9, huelle: schlaege(folge, 0.02, dauer), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 3900], [dauer, 3300]] } },
      ];
    },
  },
  kreatur_fluegel: {
    stufe: 'mittel', wichtig: 3, pause: 0.44,
    // Zwei große Schläge mit viel Luft darin, wie ein Laken, das man ausschüttelt.
    baue: (r) => {
      const h = streue(r, 520, 0.08), folge = [[0, 0.7], [0.21, 1]] as const, dauer = 0.46;
      return [
        { quelle: 'rauschen', ab: 0, dauer, laut: 1, huelle: schlaege(folge, 0.15, dauer), filter: { art: 'bandpass', q: 0.7, bahn: [[0, h * 1.3], [0.05, h * 3.4], [0.19, h * 1.4], [0.26, h * 3.8], [dauer, h * 1.2]] } },
        { quelle: 'sine', ab: 0, dauer, laut: 0.22, hoehe: [[0, 150], [0.12, 92], [0.21, 160], [dauer, 88]], huelle: schlaege(folge, 0.1, dauer) },
      ];
    },
  },
  kreatur_juchzt: {
    stufe: 'mittel', wichtig: 4, pause: 1.6,
    // Beide zugleich: Er ruft „Juhu!", und sie fiept eine Terz darüber mit.
    baue: (r) => {
      const h = streue(r, 640, 0.05);
      return [
        { quelle: 'triangle', ab: 0, dauer: 0.42, laut: 1, hoehe: [[0, h], [0.09, h * 1.06], [0.13, h * 1.5], [0.3, h * 1.62], [0.42, h * 1.34]], huelle: bogen(0.42, 0.02, 0.16) },
        { quelle: 'sine', ab: 0, dauer: 0.42, laut: 0.4, hoehe: [[0, h * 2], [0.09, h * 2.1], [0.13, h * 3], [0.3, h * 3.2], [0.42, h * 2.7]], huelle: bogen(0.42, 0.02, 0.16) },
        fiep(h * 2.52, 0.16, 0.5), fiep(h * 3.02, 0.3, 0.55),
      ];
    },
  },
  kreatur_los: {
    stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true, platz: true,
    // Auf Zehenspitzen: drei gezupfte Töne hinunter, und dann kichert etwas. Beide Seiten hören es, die einen freuen sich, das Alien nicht.
    baue: (r) => [
      kalimba(76, 0, 0.18, 0.9), kalimba(75, 0.17, 0.18, 0.85), kalimba(71, 0.34, 0.45, 1),
      ...[0.62, 0.73, 0.84].map((ab, i) => fiep(streue(r, 1900 - i * 120, 0.03), ab, 0.75 - i * 0.12)),
    ],
  },
  kreatur_gefangen: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true,
    // Ein Quieken, das in der Hand verschwindet, und die Hand schließt sich.
    baue: (r) => { const h = streue(r, 2100, 0.04); return [
      { quelle: 'sine', ab: 0, dauer: 0.42, laut: 1, hoehe: beben([[0, h * 1.15], [0.42, h * 0.5]], 17, 0.05), huelle: bogen(0.42, 0.01, 0.25) },
      klack(300, 0.02, 0.7, 0.12), zisch('lowpass', 1500, 400, 0.8, 0.16, 0.6, 0.02), kalimba(67, 0.4, 0.4, 0.6),
    ]; },
  },
};

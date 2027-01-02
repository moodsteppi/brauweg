/**
 * Der Weg durch den Filter im Aquarium und der Wasserbeutel danach. Alles gerechnet, nichts aufgenommen. Was am Filter klingt, hängt an seiner Bewegung (modelle/aquarium/filter.ts), nicht an einem
 * Ereignis der Regeln; der Beutel klingt aus dem Film heraus (modelle/flucht/beutel.ts).
 */
import { beben, bogen, perk, streue, zisch, type Schicht, type Zufall } from '../../klang/schicht';
import { klack, kruemel, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const FILTERNAMEN = ['kiesel_klemmt', 'algen_wachsen', 'algen_reissen', 'beutel_huepft', 'beutel_platzt'] as const;
export type Filterklangname = (typeof FILTERNAMEN)[number];

/** Blasen in EINER Schicht: Jede steigt einen Tupfer lang an, so wie Blasen es tun. */
const geblubber = (r: Zufall, n: number, dauer: number, hz: number, laut: number, ab = 0): Schicht => {
  const folge = Array.from({ length: n }, (_, i) => [((i + 0.1 + r() * 0.5) / n) * (dauer - 0.08), 0.5 + r() * 0.5] as const);
  return { quelle: 'sine', ab, dauer, laut, hoehe: folge.flatMap(([t]) => { const f = streue(r, hz, 0.3); return [[t, f], [t + 0.05, f * 1.45]] as const; }).concat([[dauer, hz]]), huelle: schlaege(folge, 0.06, dauer) };
};

export const FILTERKLAENGE: Record<Filterklangname, Klang> = {
  // Die Schaufeln schlagen dreimal dagegen, jedes Mal schwächer, dann steht das Rad und ächzt.
  kiesel_klemmt: {
    stufe: 'mittel', wichtig: 4, pause: 0.6,
    baue: (r) => {
      const h = streue(r, 620, 0.06), folge = [[0, 1], [0.13, 0.8], [0.3, 0.7]] as const;
      return [
        ...folge.map(([t, l]) => klack(h * (1 - t * 0.3), t, l, 0.1)), { quelle: 'rauschen', ab: 0, dauer: 0.4, laut: 0.7, huelle: schlaege(folge, 0.05, 0.4), filter: { art: 'bandpass', q: 1.3, bahn: [[0, 2400], [0.4, 1700]] } },
        { quelle: 'sawtooth', ab: 0.38, dauer: 0.42, laut: 0.5, hoehe: beben([[0, 290], [0.42, 205]], 21, 0.05), huelle: bogen(0.42, 0.06, 0.2), filter: { art: 'bandpass', q: 1.8, bahn: [[0, 1100], [0.42, 700]] } },
      ];
    },
  },
  // Es schmatzt fünfmal, für jedes Büschel einmal, und darunter gluckst das Wasser.
  algen_wachsen: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    baue: (r) => {
      const wann = [0, 0.15, 0.24, 0.4, 0.66], dauer = 1, folge = wann.map((t, i) => [t, i === 4 ? 1 : 0.7] as const);
      return [
        { quelle: 'triangle', ab: 0, dauer, laut: 1, hoehe: wann.flatMap((t, i) => { const f = streue(r, i === 4 ? 330 : 520 - i * 25, 0.06); return [[t, f * 0.7], [t + 0.03, f * 1.15], [t + 0.085, f * 0.75]] as const; }), huelle: schlaege(folge, 0.09, dauer) },
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.8, huelle: schlaege(folge, 0.07, dauer), filter: { art: 'bandpass', q: 2.4, bahn: wann.flatMap((t) => [[t, 700], [t + 0.06, 1900]] as const) } },
        geblubber(r, 7, 0.9, 480, 0.45, 0.05),
      ];
    },
  },
  // Nasse Fäden reißen, einer nach dem anderen, und treiben davon.
  algen_reissen: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.62, laut: 1, huelle: ruckeln(r, 0.62, 7, 0.15), filter: { art: 'bandpass', q: 1.5, bahn: [[0, 1500], [0.3, 1100], [0.62, 650]] } },
      { quelle: 'sawtooth', ab: 0, dauer: 0.6, laut: 0.35, hoehe: beben([[0, 340], [0.6, 180]], 31, 0.07), huelle: ruckeln(r, 0.6, 7, 0.1), filter: { art: 'bandpass', q: 2, bahn: [[0, 1300], [0.6, 600]] } },
      geblubber(r, 8, 0.85, 430, 0.6, 0.35),
    ],
  },
  // Ein praller Beutel setzt auf: dumpf, und dann schwabbelt es nach.
  beutel_huepft: {
    stufe: 'mittel', wichtig: 3, pause: 0.12,
    baue: (r) => {
      const h = streue(r, 190, 0.07);
      return [...plumps(h, 0.2, 1), { quelle: 'sine', ab: 0.03, dauer: 0.42, laut: 0.7, hoehe: beben([[0, h * 2.3], [0.42, h * 1.7]], 13, 0.16), huelle: bogen(0.42, 0.02, 0.3) }, zisch('bandpass', 1900, 800, 1.2, 0.24, 0.4, 0.02)];
    },
  },
  // Erst der Knall, dann läuft alles aus.
  beutel_platzt: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    baue: (r) => [
      perk('triangle', 900, 150, 0.16, 1), zisch('highpass', 1500, 700, 0.7, 0.14, 1),
      { quelle: 'rauschen', ab: 0.03, dauer: 0.85, laut: 0.9, huelle: bogen(0.85, 0.02, 0.6), filter: { art: 'bandpass', q: 0.6, bahn: [[0, 2100], [0.3, 1300], [0.85, 800]] } },
      { quelle: 'rauschen', ab: 0.2, dauer: 0.9, laut: 0.55, huelle: schlaege(kruemel(r, 0.9, 11), 0.05, 0.9), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 2600], [0.9, 1900]] } },
    ],
  },
};

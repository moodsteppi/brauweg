/**
 * Der Weg durch die Luft: Hakenkanone, Seil, Papierflugzeug, die knarrenden Bretter und das Raumschiff, das ins Rolltor kracht. Die Zeiten im langen Klang sind die des
 * Fehlstarts im Kern, damit es kracht, wenn es im Bild kracht.
 */
import { FEHLSTART } from '@brauweg/schuhkarton-kern/jagd/werte';

import { beben, bogen, perk, streue, zisch, type Bahn, type Schicht, type Zufall } from '../../klang/schicht';
import { blech, klack, kruemel, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const FLIEGERNAMEN = ['haken_trifft', 'haken_daneben', 'seil_kracht', 'papier_hebt_ab', 'papier_knallt', 'papier_landet', 'schiff_startet', 'tor_reisst', 'brett_knarrt', 'flug_wind'] as const;
export type Fliegerklangname = (typeof FLIEGERNAMEN)[number];

/** So lange ist der Haken unterwegs, bis er oben ist (Sekunden). Dasselbe im Bild (flieger/szene.ts). */
export const HAKENFLUG = 0.42;
/** Es knallt, die Feder schlägt nach, und das Seil surrt von der Rolle, bis der Haken oben ist: Dann braucht das Eisen die Stimmen. */
const SURRT = HAKENFLUG - 0.06;
const schuss = (r: Zufall): Schicht[] => [
  ...plumps(streue(r, 74, 0.04), 0.3, 1), zisch('bandpass', 1500, 500, 0.7, 0.16, 0.9),
  { quelle: 'sawtooth', ab: 0.05, dauer: SURRT, laut: 0.35, hoehe: beben([[0, 190], [SURRT, 260]], 34, 0.08), huelle: bogen(SURRT, 0.03, 0.12), filter: { art: 'bandpass', q: 2, bahn: [[0, 900], [SURRT, 1500]] } },
];
const S = FEHLSTART;

export const FLIEGERKLAENGE: Record<Fliegerklangname, Klang> = {
  haken_trifft: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Oben klinkt er in den Ring, und das Seil strafft sich.
    baue: (r) => [...schuss(r), ...blech(streue(r, 940, 0.03), [[0, 1], [0.07, 0.6], [0.16, 0.35]], 0.22, 0.5, 4200, HAKENFLUG), perk('sine', 1880, 1874, 0.6, 0.3, HAKENFLUG)],
  },
  haken_daneben: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Er prallt vom Dach ab, fällt herunter und scheppert auf den Beton.
    baue: (r) => [...schuss(r), ...plumps(210, 0.12, 0.9, HAKENFLUG), ...blech(streue(r, 520, 0.05), [[0, 1], [0.09, 0.8], [0.15, 0.6], [0.24, 0.45], [0.3, 0.3]], 0.14, 0.5, 2600, HAKENFLUG + 0.62)],
  },
  seil_kracht: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    // Der Eisenring ruckt in der Decke: ein Schlag durch den ganzen Balken, das Seil ächzt hinterher.
    baue: (r) => [
      ...blech(streue(r, 300, 0.04), [[0, 1], [0.1, 0.8], [0.19, 0.5]], 0.24, 0.5, 2100), perk('triangle', 210, 96, 0.32, 1),
      { quelle: 'sawtooth', ab: 0.34, dauer: 0.6, laut: 0.7, hoehe: [[0, 170], [0.3, 235], [0.6, 150]], huelle: ruckeln(r, 0.6, 9, 0.12), filter: { art: 'bandpass', q: 3, bahn: [[0, 800], [0.3, 1350], [0.6, 700]] } },
    ],
  },
  papier_hebt_ab: {
    stufe: 'laut', wichtig: 5, pause: 0.5, mitte: true, imHaus: true,
    // Das Papier schnalzt, und ein Pfiff wie auf dem Schulhof: Alle sollen nach oben schauen.
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 1, huelle: ruckeln(r, 0.5, 6, 0.3), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 1400], [0.5, 3200]] } },
      { quelle: 'sine', ab: 0.12, dauer: 0.75, laut: 0.8, hoehe: beben([[0, 1150], [0.25, 1700], [0.75, 1240]], 9, 0.02), huelle: bogen(0.75, 0.05, 0.3) },
      zisch('lowpass', 700, 260, 0.7, 0.8, 0.8, 0.05, 0.2),
    ],
  },
  papier_knallt: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Erst knautscht die Nase, dann schlägt der Pilot an.
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.42, laut: 1, huelle: ruckeln(r, 0.42, 7, 0.15), filter: { art: 'bandpass', q: 1, bahn: [[0, 3000], [0.42, 1300]] } }, ...plumps(120, 0.24, 1, 0.03), klack(420, 0.05, 0.6)],
  },
  papier_landet: {
    stufe: 'mittel', wichtig: 3, pause: 0.3,
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.6, laut: 1, huelle: [[0, 0], [0.04, 1], [0.6, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 2300], [0.6, 900]] } }, perk('triangle', 210 + r() * 20, 120, 0.12, 0.6)],
  },
  schiff_startet: {
    stufe: 'laut', wichtig: 5, pause: 3, mitte: true, imHaus: true,
    // Es stottert, verschluckt sich, zündet, heult und schießt davon. Den Aufprall macht `tor_reisst`.
    baue: (r) => {
      const stottert: [number, number][] = [];
      for (let t = 0.02, i = 0; t < S.zuendet - 0.12; t += 0.11 + r() * 0.13, i++) stottert.push([t, i % 3 === 2 ? 0.45 : 1]);
      const lang = S.kracht - S.zuendet, dauer = lang + 0.02, huelle: Bahn = [[0, 0], [0.08, 0.9], [S.schiesst - S.zuendet, 0.8], [S.schiesst - S.zuendet + 0.1, 1], [lang, 0.7], [dauer, 0]];
      return [
        { quelle: 'square', ab: 0, dauer: S.zuendet, laut: 0.7, hoehe: [[0, 58], [S.zuendet, 74]], huelle: schlaege(stottert, 0.09, S.zuendet), filter: { art: 'lowpass', q: 1, bahn: [[0, 700], [S.zuendet, 1100]] } },
        { quelle: 'rauschen', ab: 0, dauer: S.zuendet, laut: 0.6, huelle: schlaege(stottert, 0.06, S.zuendet), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 480], [S.zuendet, 800]] } },
        ...plumps(66, 0.4, 1, S.zuendet),
        { quelle: 'rauschen', ab: S.zuendet, dauer, laut: 1, huelle, filter: { art: 'lowpass', q: 0.8, bahn: [[0, 420], [S.schiesst - S.zuendet, 1100], [lang, 2100]] } },
        { quelle: 'sawtooth', ab: S.zuendet, dauer, laut: 0.55, hoehe: beben([[0, 150], [S.schiesst - S.zuendet, 215], [lang, 240]], 16, 0.05), huelle, filter: { art: 'lowpass', q: 1.2, bahn: [[0, 600], [lang, 1700]] } },
      ];
    },
  },
  tor_reisst: {
    stufe: 'laut', wichtig: 5, pause: 1, mitte: true, imHaus: true, platz: true,
    // Das ganze Rolltor scheppert, Lamellen reißen, Splitter regnen, und das Schiff kracht zurück auf seine Beine.
    baue: (r) => { const zurueck = 1.15, regnet = kruemel(r, 1.2, 13), rau = (l: Schicht[]): Schicht[] => l.filter((_, i) => i !== 1); return [
      perk('triangle', 114, 52, 0.7, 1), ...rau(blech(streue(r, 235, 0.03), [[0, 1], [0.06, 0.9], [0.13, 0.8], [0.22, 0.7], [0.33, 0.5], [0.47, 0.35]], 0.3, 0.9, 2600)),
      zisch('bandpass', 2600, 700, 0.6, 0.7, 1), { quelle: 'rauschen', ab: 0.72, dauer: 1.2, laut: 0.6, huelle: schlaege(regnet, 0.05, 1.2), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 3400], [1.2, 2300]] } },
      perk('triangle', 154, 70, 0.45, 0.9, zurueck), ...rau(blech(streue(r, 170, 0.03), [[0, 1], [0.12, 0.6], [0.2, 0.35]], 0.26, 0.6, 1400, zurueck)),
    ]; },
  },
  brett_knarrt: {
    stufe: 'mittel', wichtig: 4, pause: 0.6,
    baue: (r) => { const h = streue(r, 120, 0.08); return [
      { quelle: 'sawtooth', ab: 0, dauer: 1.1, laut: 1, hoehe: [[0, h], [0.4, h * 1.3], [0.75, h * 1.05], [1.1, h * 1.45]], huelle: ruckeln(r, 1.1, 15, 0.08), filter: { art: 'bandpass', q: 3.5, bahn: [[0, 620], [0.5, 1050], [1.1, 760]] } },
      klack(300, 1.0, 0.5),
    ]; },
  },
  flug_wind: {
    stufe: 'leise', wichtig: 2, pause: 1.9,
    // Solange er fliegt: Wind an den Papierkanten. Eine Kante flattert.
    baue: (r) => { const huelle: Bahn = [[0, 0], [0.12, 1], [1.9, 1], [2, 0]]; return [
      { quelle: 'rauschen', ab: 0, dauer: 2, laut: 1, huelle, filter: { art: 'bandpass', q: 0.7, bahn: [[0, 620], [0.6, 860 + r() * 160], [1.3, 640], [2, 700]] } },
      { quelle: 'rauschen', ab: 0, dauer: 2, laut: 0.4, huelle: ruckeln(r, 2, 32, 0.25), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 1900], [2, 2100]] } },
    ]; },
  },
};

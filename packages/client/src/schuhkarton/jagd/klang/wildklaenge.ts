/**
 * Die drei Wege aus dem Wildgarten: ein Eichhörnchen, das schimpft und nagt, eine Kurbel an einem alten Damm, das Wasser dahinter und ein Rasenmäher mit Lasern.
 * Jeder hängt an der Bewegung, die ihn macht (modelle/wildgarten/fluchtorte.ts), nicht an einem Ereignis der Regeln.
 */
import { beben, bogen, perk, streue, zisch, type Bahn, type Schicht, type Zufall } from '../../klang/schicht';
import { klack, kruemel, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const WILDNAMEN = ['eichhorn_keckert', 'eichhorn_nagt', 'kurbel_ratscht', 'kurbel_springt', 'damm_schwall', 'laser_brennt', 'hecke_faellt', 'maeher_tuckert'] as const;
export type Wildklangname = (typeof WILDNAMEN)[number];

/** Ein gleichmäßiger Takt: `n` Schläge im Abstand `je`, einer fast wie der andere. */
const takt = (r: Zufall, n: number, je: number, ab = 0): (readonly [number, number])[] => Array.from({ length: n }, (_, i) => [ab + i * je + r() * je * 0.12, 0.75 + r() * 0.25] as const);
const blasen = (r: Zufall, von: number, bis: number, n: number, laut: number): Schicht[] => Array.from({ length: n }, (_, i) => { const hz = streue(r, 380, 0.4); return perk('sine', hz, hz * 1.8, 0.06 + r() * 0.05, laut * (0.6 + r() * 0.4), von + ((i + r() * 0.7) / n) * (bis - von)); });

export const WILDKLAENGE: Record<Wildklangname, Klang> = {
  // „Tschk-tschk-tschk-tschuu": Es schimpft, und der letzte Laut fällt ab.
  eichhorn_keckert: {
    stufe: 'mittel', wichtig: 3, pause: 1.2, reicht: 18,
    baue: (r) => {
      const h = streue(r, 1500, 0.07), folge = takt(r, 5, 0.085), dauer = 0.72;
      const hoehe: Bahn = [...folge.flatMap(([t], i) => { const f = h * (1 - i * 0.03); return [[t, f * 1.35], [t + 0.05, f * 0.8]] as const; }), [0.46, h * 1.15], [dauer, h * 0.62]];
      return [
        { quelle: 'sawtooth', ab: 0, dauer, laut: 0.7, hoehe, huelle: [...schlaege(folge, 0.055, 0.45).slice(0, -1), [0.47, 0.8], [0.6, 0.5], [dauer, 0]], filter: { art: 'bandpass', q: 1.8, bahn: [[0, 2500], [0.45, 2700], [dauer, 1500]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.45, laut: 0.7, huelle: schlaege(folge, 0.03, 0.45), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 3300], [0.45, 2900]] } },
      ];
    },
  },
  eichhorn_nagt: {
    stufe: 'leise', wichtig: 2, pause: 0.5, reicht: 14,
    baue: (r) => {
      const folge = [...takt(r, 7, 0.062), ...takt(r, 5, 0.062, 0.56)], dauer = 0.94, h = streue(r, 1900, 0.1);
      return [
        { quelle: 'rauschen', ab: 0, dauer, laut: 1, huelle: schlaege(folge, 0.022, dauer), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 2700], [dauer, 2300]] } },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.55, hoehe: folge.flatMap(([t]) => { const f = streue(r, h, 0.12); return [[t, f], [t + 0.02, f * 0.8]] as const; }), huelle: schlaege(folge, 0.024, dauer) },
      ];
    },
  },
  // Die Sperrklinke läuft über die Zähne, und am Ende rastet sie ein; darunter ächzt das Holz.
  kurbel_ratscht: {
    stufe: 'mittel', wichtig: 4, pause: 0.15,
    baue: (r) => {
      const h = streue(r, 980, 0.05), folge = takt(r, 6, 0.045), dauer = 0.34;
      return [
        { quelle: 'square', ab: 0, dauer, laut: 0.5, hoehe: [[0, h], [dauer, h * 0.94]], huelle: schlaege(folge, 0.024, dauer), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 2200], [dauer, 1900]] } },
        { quelle: 'sawtooth', ab: 0, dauer, laut: 0.4, hoehe: beben([[0, 215], [dauer, 190]], 27, 0.05), huelle: bogen(dauer, 0.05, 0.12), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 760], [dauer, 640]] } },
        klack(h * 0.42, 0.3, 1, 0.12), perk('triangle', h * 1.7, h * 1.66, 0.2, 0.4, 0.3),
      ];
    },
  },
  // Losgelassen: Sie schnurrt zurück, schlägt an, und das Wasser drückt.
  kurbel_springt: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    baue: (r) => {
      const h = streue(r, 1150, 0.05), folge = takt(r, 9, 0.024), dauer = 0.24;
      return [
        { quelle: 'square', ab: 0, dauer, laut: 0.5, hoehe: [[0, h], [dauer, h * 0.6]], huelle: schlaege(folge, 0.018, dauer), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 2600], [dauer, 1500]] } },
        ...plumps(128, 0.24, 1, 0.22), klack(430, 0.22, 1, 0.14), klack(620, 0.33, 0.5), zisch('bandpass', 1700, 800, 0.7, 0.34, 0.7, 0.24),
      ];
    },
  },
  damm_schwall: {
    stufe: 'laut', wichtig: 5, pause: 1.5,
    // Erst kracht der Schieber oben an, dann kommt alles auf einmal.
    baue: (r) => [
      ...plumps(105, 0.26, 1), klack(340, 0.02, 0.7, 0.12),
      { quelle: 'rauschen', ab: 0.08, dauer: 2.3, laut: 1, huelle: [[0, 0], [0.09, 1], [0.7, 0.72], [2.3, 0]], filter: { art: 'bandpass', q: 0.5, bahn: [[0, 1900], [0.5, 1300], [2.3, 800]] } },
      { quelle: 'rauschen', ab: 0.08, dauer: 1.5, laut: 0.8, huelle: ruckeln(r, 1.5, 9, 0.45), filter: { art: 'lowpass', q: 0.7, bahn: [[0, 900], [1.5, 420]] } }, ...blasen(r, 0.4, 2, 10, 0.4),
    ],
  },
  // Zwei Strahlen fressen sich durchs Laub: ein Summen, das zittert, und darin knistert es.
  laser_brennt: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    baue: (r) => {
      const h = streue(r, 620, 0.04), dauer = 1.5;
      return [
        ...[1, 1.012].map((q): Schicht => ({ quelle: 'sawtooth', ab: 0, dauer, laut: 0.4, hoehe: beben([[0, h * 1.3 * q], [0.12, h * q], [dauer, h * 0.94 * q]], 17, 0.025), huelle: bogen(dauer, 0.03, 0.18), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 2600], [0.2, 1700], [dauer, 1500]] } })),
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.9, huelle: schlaege(kruemel(r, dauer, 26).map(([t, l]) => [t, 0.35 + l * 0.6] as const), 0.03, dauer), filter: { art: 'highpass', q: 0.7, bahn: [[0, 2300], [dauer, 2000]] } },
      ];
    },
  },
  hecke_faellt: {
    stufe: 'mittel', wichtig: 3, pause: 0.8,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 0.5, laut: 0.7, huelle: ruckeln(r, 0.5, 5, 0.3), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 2600], [0.5, 1500]] } },
      ...plumps(streue(r, 120, 0.08), 0.26, 1, 0.46), { quelle: 'rauschen', ab: 0.46, dauer: 0.6, laut: 0.7, huelle: schlaege(kruemel(r, 0.6, 9), 0.05, 0.6), filter: { art: 'bandpass', q: 1, bahn: [[0, 2900], [0.6, 2400]] } },
    ],
  },
  // Ein kleiner Zweitakter im Leerlauf.
  maeher_tuckert: {
    stufe: 'leise', wichtig: 1, pause: 1, reicht: 14,
    baue: (r) => {
      const folge = takt(r, 10, 0.108), dauer = 1.12;
      return [
        { quelle: 'triangle', ab: 0, dauer, laut: 1, hoehe: folge.flatMap(([t], i) => { const f = i % 2 ? 205 : 232; return [[t, f], [t + 0.06, f * 0.66]] as const; }), huelle: schlaege(folge, 0.075, dauer) },
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.8, huelle: schlaege(folge, 0.04, dauer), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 950], [dauer, 900]] } },
      ];
    },
  },
};

/**
 * Was im Bad zu hören ist: ein Platscher, ein leiser Zug beim Schwimmen, das quietschende Rad, der Schwall aus dem Hahn, die Heizung und die Toilette.
 * Alles ist gerechnet, aus denselben Bausteinen wie der Rest.
 */
import { beben, bogen, perk, schlag, streue, zisch, type Schicht, type Zufall } from '../../klang/schicht';
import { klack, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const BADNAMEN = ['platsch_leise', 'platsch_laut', 'schwimmzug', 'hahn_quietscht', 'wasser_schiesst', 'heizung_gluckert', 'heizung_klopft', 'deckel_knarrt', 'spuelung'] as const;
export type Badname = (typeof BADNAMEN)[number];

/** Eine Luftblase, die aufsteigt: Ihr Ton rutscht nach oben. */
const blase = (hz: number, ab: number, laut: number, dauer = 0.07): Schicht => perk('sine', hz, hz * 1.9, dauer, laut, ab);
const blasen = (r: Zufall, von: number, bis: number, n: number, hz: number, laut: number): Schicht[] =>
  Array.from({ length: n }, (_, i) => blase(streue(r, hz, 0.4), von + ((i + r() * 0.7) / n) * (bis - von), laut * (0.6 + r() * 0.4), 0.05 + r() * 0.05));

export const BADKLAENGE: Record<Badname, Klang> = {
  // Hineingeglitten oder herausgezogen.
  platsch_leise: {
    stufe: 'leise', wichtig: 2, pause: 0.12,
    baue: (r) => [zisch('bandpass', streue(r, 900, 0.1), 1700, 0.9, 0.16, 0.8), ...blasen(r, 0.05, 0.24, 3, 520, 0.6)],
  },
  // Mit dem Bauch zuerst.
  platsch_laut: {
    stufe: 'laut', wichtig: 4, pause: 0.1,
    baue: (r) => { const h = streue(r, 118, 0.08); return [
      ...plumps(h, 0.22, 1), zisch('bandpass', 2300, 700, 0.6, 0.34, 1), zisch('highpass', 3200, 4600, 0.5, 0.5, 0.35, 0.07, 0.08), ...blasen(r, 0.16, 0.52, 6, 430, 0.55),
    ]; },
  },
  // Die Hände teilen das Wasser, dahinter kräuselt es sich.
  schwimmzug: {
    stufe: 'leise', wichtig: 2, pause: 0.15,
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.34, laut: 0.9, huelle: bogen(0.34, 0.12, 0.2), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 620], [0.14, streue(r, 1450, 0.12)], [0.34, 760]] } }, ...blasen(r, 0.16, 0.36, 2, 610, 0.45)],
  },
  hahn_quietscht: {
    stufe: 'mittel', wichtig: 4, pause: 0.12,
    // Metall auf Metall, seit Jahren nicht geölt.
    baue: (r) => { const h = streue(r, 640, 0.06); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.27, laut: 0.8, hoehe: beben([[0, h], [0.12, h * 1.5], [0.27, h * 1.32]], 34, 0.03), huelle: bogen(0.27, 0.03, 0.09), filter: { art: 'bandpass', q: 3, bahn: [[0, 1500], [0.12, 2600], [0.27, 2100]] } },
      klack(h * 0.7, 0.25, 0.5),
    ]; },
  },
  wasser_schiesst: {
    stufe: 'laut', wichtig: 5, pause: 1,
    // Erst spuckt er Luft, dann kommt alles auf einmal, und es bleibt beim Rauschen.
    baue: (r) => [
      ...plumps(95, 0.18, 0.9), { quelle: 'rauschen', ab: 0, dauer: 0.3, laut: 0.9, huelle: schlaege([[0, 1], [0.09, 0.6], [0.2, 0.9]], 0.05, 0.3), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 700], [0.3, 1100]] } },
      { quelle: 'rauschen', ab: 0.2, dauer: 2.4, laut: 1, huelle: [[0, 0], [0.12, 1], [1.2, 0.7], [2.4, 0]], filter: { art: 'bandpass', q: 0.5, bahn: [[0, 900], [0.3, 1900], [2.4, 1400]] } },
      ...blasen(r, 0.4, 2.3, 12, 380, 0.4),
    ],
  },
  heizung_gluckert: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    // Luft im Rohr: Es blubbert sich hinauf, und das Blech singt mit.
    baue: (r) => [
      ...Array.from({ length: 11 }, (_, i) => blase(streue(r, 170 + i * 16, 0.12), i * 0.2 + r() * 0.08, 0.8 - i * 0.03, 0.11)),
      { quelle: 'sine', ab: 0.3, dauer: 2, laut: 0.2, hoehe: beben([[0, 310], [2, 420]], 5, 0.02), huelle: bogen(2, 0.7, 0.5) },
      { quelle: 'rauschen', ab: 0, dauer: 2.3, laut: 0.35, huelle: ruckeln(r, 2.3, 13, 0.15), filter: { art: 'lowpass', q: 1, bahn: [[0, 420], [2.3, 780]] } },
    ],
  },
  heizung_klopft: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // KLONK, einmal durchs ganze Haus.
    baue: (r) => { const h = streue(r, 196, 0.03); return [
      ...plumps(h * 0.6, 0.2, 1), ...[1, 2.72].map((v, i): Schicht => ({ quelle: 'sine', ab: 0, dauer: 0.9 - i * 0.2, laut: i ? 0.55 : 0.8, hoehe: [[0, h * v], [0.9 - i * 0.2, h * v * 0.995]], huelle: schlag(0.9 - i * 0.2) })),
    ]; },
  },
  deckel_knarrt: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    baue: (r) => { const h = streue(r, 150, 0.06); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.5, laut: 0.9, hoehe: [[0, h], [0.4, h * 1.7], [0.5, h * 1.6]], huelle: ruckeln(r, 0.5, 9, 0.15), filter: { art: 'bandpass', q: 3, bahn: [[0, 700], [0.4, 1500], [0.5, 1300]] } }, ...plumps(140, 0.14, 0.8, 0.5),
    ]; },
  },
  // Es rauscht, dreht sich, und am Ende schluckt das Rohr.
  spuelung: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    baue: (r) => [
      zisch('bandpass', 1500, 900, 0.6, 0.2, 0.8),
      { quelle: 'rauschen', ab: 0.08, dauer: 1.7, laut: 1, huelle: [[0, 0], [0.2, 1], [1, 0.8], [1.7, 0]], filter: { art: 'bandpass', q: 0.8, bahn: beben([[0, 1700], [1.1, 900], [1.7, 320]], 5, 0.12) } },
      { quelle: 'sawtooth', ab: 1.15, dauer: 0.75, laut: 0.7, hoehe: beben([[0, 130], [0.75, 52]], 13, 0.12), huelle: ruckeln(r, 0.75, 8, 0.2), filter: { art: 'lowpass', q: 2, bahn: [[0, 900], [0.75, 300]] } },
      ...blasen(r, 1.3, 1.95, 5, 260, 0.6),
    ],
  },
};

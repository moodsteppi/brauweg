/**
 * Der Film durch das Wurmloch und die Rettungskapsel (modelle/flucht/wurm.ts): Sog, Dehnen, Plopp, Tunnel, Luke, Knopf, Zündung, der Sturz, der Ruck am Schirm, der Aufprall und danach die Stille auf der Wiese.
 * Alles gerechnet, nichts aufgenommen. Jeder sitzt als eigene Marke auf dem Bild, zu dem er gehört.
 */
import { beben, bogen, perk, streue, zisch, type Schicht, type Zufall } from '../../klang/schicht';
import { klack, kruemel, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const WURMNAMEN = ['wurm_sog', 'wurm_dehnt', 'wurm_plopp', 'wurm_tunnel', 'kapsel_luke', 'kapsel_knopf', 'kapsel_zuendet', 'kapsel_stuerzt', 'schirm_ruck', 'kapsel_landet', 'wiese_still'] as const;
export type Wurmname = (typeof WURMNAMEN)[number];

/** Ein Vogel ruft: drei, vier kurze Töne, die jeder nach oben oder unten wegrutschen. */
const vogel = (r: Zufall, ab: number, hz: number, rufe: readonly (readonly [wann: number, mal: number, rutscht: number])[], laut: number): Schicht => {
  const dauer = rufe.at(-1)![0] + 0.14;
  return { quelle: 'sine', ab, dauer, laut, hoehe: rufe.flatMap(([t, mal, zieht]) => { const f = streue(r, hz * mal, 0.02); return [[t, f], [t + 0.09, f * zieht]] as const; }), huelle: schlaege(rufe.map(([t]) => [t, 1] as const), 0.1, dauer) };
};

export const WURMKLAENGE: Record<Wurmname, Klang> = {
  // Es zieht und wirbelt: Luft, die immer schneller im Kreis geht, darüber ein Flirren wie Glas. Es fällt, denn lange ansteigen darf nur die Hand.
  wurm_sog: {
    stufe: 'mittel', wichtig: 4, pause: 0.6,
    baue: (r) => [
      { quelle: 'rauschen', ab: 0, dauer: 1.05, laut: 1, huelle: [[0, 0], [0.25, 0.45], [0.8, 1], [0.98, 0.9], [1.05, 0]], filter: { art: 'bandpass', q: 1.8, bahn: beben([[0, 380], [1.05, 1900]], 6, 0.3) } },
      { quelle: 'sine', ab: 0.05, dauer: 1, laut: 0.5, hoehe: beben([[0, 1480], [1, 820]], 9, 0.05), huelle: [[0, 0], [0.5, 0.5], [0.9, 1], [1, 0]] },
      { quelle: 'sine', ab: 0.05, dauer: 1, laut: 0.35, hoehe: beben([[0, streue(r, 2240, 0.02)], [1, 1250]], 7, 0.06), huelle: [[0, 0], [0.5, 0.4], [0.9, 1], [1, 0]] },
    ],
  },
  // Gummi, das man langzieht: Es knarzt in kleinen Rucken, und der Ton steigt ein wenig.
  wurm_dehnt: {
    stufe: 'mittel', wichtig: 4, pause: 0.5,
    baue: (r) => { const h = streue(r, 230, 0.05); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.55, laut: 0.8, hoehe: beben([[0, h], [0.3, h * 1.25], [0.55, h * 1.62]], 24, 0.05), huelle: ruckeln(r, 0.55, 8, 0.35), filter: { art: 'bandpass', q: 1.6, bahn: [[0, 700], [0.55, 2100]] } },
      { quelle: 'triangle', ab: 0, dauer: 0.55, laut: 0.7, hoehe: [[0, h * 2], [0.55, h * 3.2]], huelle: bogen(0.55, 0.08, 0.05) },
    ]; },
  },
  // Ein Korken, der aus der Flasche kommt, und hinterher ein Glitzern.
  wurm_plopp: {
    stufe: 'mittel', wichtig: 5, pause: 0.15,
    baue: (r) => [perk('sine', 210, streue(r, 860, 0.05), 0.11, 1), zisch('bandpass', 1400, 600, 1, 0.07, 0.7), klack(streue(r, 420, 0.06), 0.005, 0.7, 0.08), ...[0.1, 0.17, 0.26].map((ab, i) => perk('sine', 1900 + 420 * i, 2000 + 420 * i, 0.16, 0.22 - 0.05 * i, ab))],
  },
  // Man saust: Fäden aus Licht ziehen vorbei, jeder ein Wischen, und alles schwebt ein wenig gegeneinander.
  wurm_tunnel: {
    stufe: 'mittel', wichtig: 4, pause: 1,
    baue: (r) => { const dauer = 1.25, wisch = [0.12, 0.38, 0.6, 0.86].map((t) => [t, 0.7 + r() * 0.3] as const); return [
      { quelle: 'rauschen', ab: 0, dauer, laut: 0.9, huelle: [[0, 0], [0.08, 0.8], [1.05, 1], [dauer, 0]], filter: { art: 'bandpass', q: 1.1, bahn: beben([[0, 1500], [0.6, 700], [dauer, 2400]], 3.2, 0.35) } },
      { quelle: 'rauschen', ab: 0, dauer, laut: 0.8, huelle: schlaege(wisch, 0.24, dauer), filter: { art: 'bandpass', q: 2.6, bahn: wisch.flatMap(([t]) => [[t, 3200], [t + 0.2, 800]] as const) } },
      { quelle: 'triangle', ab: 0, dauer, laut: 0.45, hoehe: beben([[0, 330], [dauer, 495]], 5, 0.03), huelle: bogen(dauer, 0.2, 0.25) }, { quelle: 'sine', ab: 0, dauer, laut: 0.4, hoehe: beben([[0, 499], [dauer, 742]], 4.2, 0.04), huelle: bogen(dauer, 0.3, 0.25) },
    ]; },
  },
  // Ein Deckel aus Blech fällt zu, und der Riegel schnappt ein.
  kapsel_luke: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    baue: (r) => [...plumps(streue(r, 168, 0.05), 0.2, 0.9), perk('triangle', streue(r, 830, 0.04), 800, 0.3, 0.5), klack(1500, 0.13, 0.9, 0.06)],
  },
  // Die Faust auf dem Knopf: klack, und dann heult es zweimal.
  kapsel_knopf: {
    stufe: 'mittel', wichtig: 5, pause: 0.3,
    baue: (r) => [...plumps(streue(r, 210, 0.05), 0.12, 1), klack(980, 0.01, 0.8, 0.05), { quelle: 'square', ab: 0.1, dauer: 0.26, laut: 0.5, hoehe: [[0, 620], [0.1, 880], [0.12, 620], [0.26, 880]], huelle: schlaege([[0, 1], [0.13, 1]], 0.12, 0.26), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 2200], [0.26, 2400]] } }],
  },
  // Erst ein Zischen, dann schlägt es durch und dröhnt davon.
  kapsel_zuendet: {
    stufe: 'laut', wichtig: 5, pause: 0.6,
    baue: (r) => [
      zisch('highpass', 3000, 1500, 0.7, 0.16, 0.6), perk('triangle', 260, 58, 0.5, 1, 0.1),
      { quelle: 'rauschen', ab: 0.1, dauer: 0.75, laut: 1, huelle: [[0, 0], [0.012, 1], [0.25, 0.75], [0.75, 0]], filter: { art: 'lowpass', q: 0.8, bahn: [[0, 3600], [0.2, 1500], [0.75, 420]] } },
      { quelle: 'sawtooth', ab: 0.1, dauer: 0.7, laut: 0.45, hoehe: beben([[0, streue(r, 180, 0.05)], [0.7, 70]], 37, 0.12), huelle: [[0, 0], [0.02, 1], [0.7, 0]], filter: { art: 'lowpass', q: 1, bahn: [[0, 1400], [0.7, 380]] } },
    ],
  },
  // Der Sturz: Fahrtwind, der anschwillt, darunter ein Dröhnen, und es klappert an allen Ecken.
  kapsel_stuerzt: {
    stufe: 'laut', wichtig: 4, pause: 1.2,
    baue: (r) => { const dauer = 1.68, klappert = Array.from({ length: 15 }, (_, i) => [0.3 + (i + r() * 0.7) * 0.085, 0.4 + r() * 0.6] as const); return [
      { quelle: 'rauschen', ab: 0, dauer, laut: 1, huelle: [[0, 0], [0.1, 0.4], [1.1, 1], [1.55, 0.9], [dauer, 0]], filter: { art: 'bandpass', q: 0.7, bahn: beben([[0, 500], [1.2, 1500], [dauer, 2300]], 7, 0.12) } },
      { quelle: 'sawtooth', ab: 0, dauer, laut: 0.55, hoehe: beben([[0, 92], [dauer, 128]], 29, 0.1), huelle: [[0, 0], [0.3, 0.5], [1.2, 1], [dauer, 0]], filter: { art: 'lowpass', q: 1, bahn: [[0, 340], [dauer, 760]] } },
      { quelle: 'rauschen', ab: 0, dauer, laut: 0.8, huelle: [[0, 0], [0.3, 0.4], [1.2, 1], [dauer, 0]], filter: { art: 'lowpass', q: 0.9, bahn: [[0, 260], [dauer, 420]] } },
      { quelle: 'triangle', ab: 0, dauer, laut: 0.35, hoehe: klappert.flatMap(([t]) => { const f = streue(r, 1150, 0.3); return [[t, f], [t + 0.03, f * 0.9]] as const; }), huelle: schlaege(klappert, 0.04, dauer) },
    ]; },
  },
  // Stoff schlägt auf und steht stramm.
  schirm_ruck: {
    stufe: 'mittel', wichtig: 4, pause: 0.4,
    baue: (r) => [zisch('bandpass', 700, 2200, 0.8, 0.12, 0.7, 0, 0.09), zisch('lowpass', 3200, 500, 0.9, 0.22, 1, 0.1), perk('triangle', streue(r, 320, 0.06), 120, 0.2, 0.9, 0.1), { quelle: 'rauschen', ab: 0.24, dauer: 0.5, laut: 0.45, huelle: ruckeln(r, 0.5, 6, 0.2), filter: { art: 'bandpass', q: 1, bahn: [[0, 1100], [0.5, 700]] } }],
  },
  // Rumms auf die Wiese: Der Boden gibt nach, das Blech scheppert, und Krümel rieseln herunter.
  kapsel_landet: {
    stufe: 'laut', wichtig: 5, pause: 0.4,
    baue: (r) => [...plumps(streue(r, 92, 0.05), 0.42, 1), perk('triangle', streue(r, 540, 0.05), 505, 0.4, 0.5, 0.01), { quelle: 'rauschen', ab: 0.06, dauer: 0.75, laut: 0.55, huelle: schlaege(kruemel(r, 0.75, 9), 0.05, 0.75), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1700], [0.75, 1000]] } }],
  },
  // Und dann nichts mehr als ein wenig Wind und zwei Vögel, die sich antworten.
  wiese_still: {
    stufe: 'leise', wichtig: 3, pause: 1,
    baue: (r) => { const dauer = 1.9; return [
      { quelle: 'rauschen', ab: 0, dauer, laut: 0.4, huelle: bogen(dauer, 0.5, 0.7), filter: { art: 'bandpass', q: 0.7, bahn: [[0, 420], [0.9, 640], [dauer, 380]] } },
      vogel(r, 0.12, 2350, [[0, 1, 1.16], [0.13, 1.22, 0.92], [0.27, 1, 1.2]], 0.9), vogel(r, 0.85, 1880, [[0, 1.1, 0.9], [0.16, 1, 1.14], [0.3, 1.3, 0.94], [0.42, 1.3, 0.94]], 0.6),
    ]; },
  },
};

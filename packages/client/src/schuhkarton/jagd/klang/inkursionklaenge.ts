/**
 * Die Inkursion am kleinen Planeten: der Riss, die Raketen, die Einschläge, der Zusammenstoß mit tiefem Nachhall und das Grollen danach. Dreht das Alien die Zeit zurück,
 * kommt jeder davon rückwärts: dieselben Schichten, an ihrer Länge gespiegelt. Alles gerechnet, aus denselben Bausteinen wie der Rest.
 */
import { beben, bogen, perk, streue, zisch, type Bahn, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const INKURSIONSNAMEN = ['panne_planet', 'ink_riss', 'ink_rakete', 'ink_einschlag', 'ink_stoss', 'ink_grollen', 'ink_riss_rueck', 'ink_rakete_rueck', 'ink_einschlag_rueck', 'ink_stoss_rueck'] as const;
export type Inkursionsname = (typeof INKURSIONSNAMEN)[number];

/** Eine Bahn von hinten nach vorn, auf dieselbe Dauer. */
const gespiegelt = (b: Bahn, dauer: number): Bahn => b.map(([t, w]) => [Math.max(0, dauer - t), w] as const).reverse();
/**
 * Dasselbe Rezept rückwärts. Der Anfang wird zum Ende: Was angeschlagen wird und verklingt, schwillt jetzt an und reißt ab. Die Hülle endet dabei trotzdem bei null,
 * sonst knackte es.
 */
export function rueckwaerts(schichten: Rezept): Rezept {
  const lang = Math.max(...schichten.map((s) => s.ab + s.dauer));
  return schichten.map((s): Schicht => {
    const huelle = gespiegelt(s.huelle, s.dauer), ende = huelle.at(-1)!;
    return {
      ...s, ab: Math.max(0, lang - s.ab - s.dauer), huelle: ende[1] === 0 ? huelle : [...huelle.slice(0, -1), [ende[0] - 0.012, ende[1]] as const, [ende[0], 0] as const],
      ...(s.hoehe && { hoehe: gespiegelt(s.hoehe, s.dauer) }),
      ...(s.filter && { filter: { ...s.filter, bahn: gespiegelt(s.filter.bahn, s.dauer) } }),
    };
  });
}

/** Es reißt auf wie schwerer Stoff, darunter ein Ton, der nach unten wegsackt. */
const riss = (r: Zufall): Rezept => [
  { quelle: 'rauschen', ab: 0, dauer: 1.1, laut: 0.9, huelle: ruckeln(r, 1.1, 14, 0.25), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 3800], [0.6, 1600], [1.1, 700]] } },
  { quelle: 'sawtooth', ab: 0.1, dauer: 1.3, laut: 0.55, hoehe: beben([[0, streue(r, 420, 0.05)], [1.3, 60]], 11, 0.05), huelle: bogen(1.3, 0.25, 0.5), filter: { art: 'lowpass', q: 2, bahn: [[0, 1800], [1.3, 300]] } },
  perk('sine', 90, 42, 0.9, 0.8, 0.5),
];
/** Zischt los und pfeift davon. */
const rakete = (r: Zufall): Rezept => [
  { quelle: 'rauschen', ab: 0, dauer: 0.55, laut: 0.8, huelle: [[0, 0], [0.04, 1], [0.3, 0.5], [0.55, 0]], filter: { art: 'bandpass', q: 1, bahn: [[0, 900], [0.55, streue(r, 3200, 0.1)]] } },
  { quelle: 'triangle', ab: 0.05, dauer: 0.5, laut: 0.35, hoehe: [[0, streue(r, 520, 0.1)], [0.5, 1500]], huelle: bogen(0.5, 0.06, 0.25) },
];
/** Ein Knall mit Krümeln hinterher. */
const einschlag = (r: Zufall): Rezept => [
  ...plumps(streue(r, 105, 0.12), 0.3, 1),
  zisch('lowpass', 2600, 400, 0.7, 0.4, 0.9),
  { quelle: 'rauschen', ab: 0.08, dauer: 0.5, laut: 0.35, huelle: ruckeln(r, 0.5, 9, 0.1), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 1900], [0.5, 900]] } },
];
/** Beide Kugeln zugleich, und es hallt tief nach. */
const stoss = (r: Zufall): Rezept => [
  ...plumps(62, 0.7, 1), zisch('lowpass', 1400, 120, 0.8, 1.4, 1),
  { quelle: 'sine', ab: 0.02, dauer: 3.2, laut: 0.9, hoehe: beben([[0, 52], [3.2, 31]], 4, 0.05), huelle: [[0, 0], [0.04, 1], [1, 0.55], [3.2, 0]] },
  { quelle: 'rauschen', ab: 0.1, dauer: 3, laut: 0.55, huelle: schlaege([[0, 1], [0.5, 0.6], [1.15, 0.45], [2, 0.25]], 0.55, 3), filter: { art: 'lowpass', q: 1, bahn: [[0, 520], [3, 120]] } },
  { quelle: 'triangle', ab: 0.25, dauer: 2.4, laut: 0.25, hoehe: beben([[0, streue(r, 118, 0.04)], [2.4, 70]], 7, 0.08), huelle: bogen(2.4, 0.2, 1.4) },
];
const GROLLT = 2.6;

const wie = (baue: (r: Zufall) => Rezept): Pick<Klang, 'baue'> => ({ baue });
const zurueck = (baue: (r: Zufall) => Rezept): Pick<Klang, 'baue'> => ({ baue: (r) => rueckwaerts(baue(r)) });

export const INKURSIONSKLAENGE: Record<Inkursionsname, Klang> = {
  // Die Nachricht an alle: Es reißt, und gleich dahinter kracht es dumpf.
  panne_planet: { stufe: 'laut', wichtig: 5, pause: 2, mitte: true, imHaus: true, baue: (r) => [...riss(r), ...einschlag(r).map((s) => ({ ...s, ab: s.ab + 0.9 }))] },
  ink_riss: { stufe: 'laut', wichtig: 5, pause: 1, ...wie(riss) },
  ink_rakete: { stufe: 'mittel', wichtig: 3, pause: 0.1, ...wie(rakete) },
  ink_einschlag: { stufe: 'laut', wichtig: 4, pause: 0.1, ...wie(einschlag) },
  ink_stoss: { stufe: 'laut', wichtig: 5, pause: 2, platz: true, ...wie(stoss) },
  // Solange es brodelt, und nur in der Nähe. Reiht sich mit sich selbst aneinander (anschluss.ts).
  ink_grollen: {
    stufe: 'leise', wichtig: 1, pause: GROLLT - 0.4, reicht: 14,
    baue: (r) => [
      { quelle: 'sine', ab: 0, dauer: GROLLT, laut: 0.8, hoehe: beben([[0, streue(r, 47, 0.08)], [GROLLT, 41]], 3, 0.09), huelle: bogen(GROLLT, 0.8, 0.8) },
      { quelle: 'rauschen', ab: 0, dauer: GROLLT, laut: 0.6, huelle: ruckeln(r, GROLLT, 11, 0.35), filter: { art: 'lowpass', q: 1.2, bahn: [[0, 260], [GROLLT / 2, 380], [GROLLT, 220]] } },
      perk('sine', 72, 40, 0.5, 0.5, 0.6 + r()),
    ],
  },
  ink_riss_rueck: { stufe: 'laut', wichtig: 5, pause: 0.3, imHaus: true, ...zurueck(riss) },
  ink_rakete_rueck: { stufe: 'mittel', wichtig: 3, pause: 0.08, imHaus: true, ...zurueck(rakete) },
  ink_einschlag_rueck: { stufe: 'laut', wichtig: 4, pause: 0.08, imHaus: true, ...zurueck(einschlag) },
  ink_stoss_rueck: { stufe: 'laut', wichtig: 5, pause: 0.5, imHaus: true, ...zurueck(stoss) },
};

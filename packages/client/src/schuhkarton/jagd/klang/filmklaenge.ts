/**
 * Was in den kleinen Filmen klingt: Laserkanone, Dominobahn, Aufziehauto, Fernseher, Motor, und das Einmachglas für den, der raus ist. Kein Ereignis löst diese Klänge aus, sondern das Bild selbst, im
 * selben Augenblick, in dem sich dort etwas rührt (`beiKlang` in szene.ts): Ein Stein fällt, wenn er fällt.
 *
 * Hier stehen die gerechneten Fassungen. Sind die Aufnahmen geladen, spielt das Pult stattdessen, was in echt.ts steht.
 */
import { beben, bogen, perk, streue, zisch, type Bahn, type Schicht } from '../../klang/schicht';
import { blaeser, blech, klack, kruemel, plumps, ruckeln, schlaege, VORSPANN } from './bausteine';
import type { Klang } from './rezepte';

export const FILMNAMEN = [
  'abzug_knarzt', 'laser_laedt', 'laser_schuss', 'laser_treffer', 'rohr_platzt',
  'stein_schabt', 'domino_kippt', 'regal_rumst', 'teller_scherben',
  'schluessel_ratscht', 'auto_faehrt', 'auto_springt', 'auto_kracht', 'strom_knistert',
  'knopf_klackt', 'fernseher_an',
  'seil_ratscht', 'motor_hustet', 'motor_an',
  'glas_rein', 'deckel_schraubt', 'glas_klopft',
] as const;
export type Filmname = (typeof FILMNAMEN)[number];

/** Die drei Griffe am Deckel (s von, bis), und wann er festsitzt. */
const DREHUNGEN = [[0, 0.2], [0.28, 0.48], [0.57, 0.76]] as const, DECKEL = 0.77;

export const FILMKLAENGE: Record<Filmname, Klang> = {
  // ------------------------------------------------------------ Die Laserkanone und das Rohr
  abzug_knarzt: {
    stufe: 'mittel', wichtig: 4, pause: 0.3,
    // Ein Scharnier, so schwer wie eine Kellertür, gibt ruckweise nach. Am Ende schlägt der Abzug an.
    baue: (r) => { const h = streue(r, 190, 0.06); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.6, laut: 1, hoehe: [[0, h], [0.24, h * 1.3], [0.42, h * 1.1], [0.6, h * 1.2]], huelle: ruckeln(r, 0.6, 9, 0.12), filter: { art: 'bandpass', q: 4, bahn: [[0, 1400], [0.24, 2200], [0.6, 1600]] } },
      { quelle: 'rauschen', ab: 0, dauer: 0.6, laut: 0.5, huelle: ruckeln(r, 0.6, 9, 0.1), filter: { art: 'bandpass', q: 3, bahn: [[0, 2600], [0.6, 2100]] } },
      ...blech(streue(r, 470, 0.05), [[0, 1]], 0.12, 0.15, 2400, 0.55).slice(1),
    ]; },
  },
  laser_laedt: {
    stufe: 'mittel', wichtig: 4, pause: 0.4,
    // Ein Trafo unter Last. Er steigt nur eine Sext und bleibt im Bauch, damit ihn niemand für den Griff der Hand hält.
    baue: (r) => {
      const funken: [number, number][] = [];
      // Es knistert immer dichter: Daran hört man, dass gleich etwas kommt.
      for (let t = 0.02; t < 0.74; t += Math.max(0.018, 0.11 * (1 - t) * (0.5 + r()))) funken.push([t, 0.35 + 0.65 * r()]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 0.8, laut: 0.8, hoehe: beben([[0, 200], [0.8, 330]], 23, 0.02), huelle: [[0, 0], [0.05, 0.4], [0.74, 1], [0.8, 0]], filter: { art: 'bandpass', q: 1.2, bahn: [[0, 500], [0.8, 1500]] } },
        { quelle: 'sawtooth', ab: 0, dauer: 0.8, laut: 0.6, hoehe: [[0, 302], [0.8, 496]], huelle: [[0, 0], [0.05, 0.3], [0.74, 1], [0.8, 0]], filter: { art: 'bandpass', q: 1.2, bahn: [[0, 700], [0.8, 1900]] } },
        { quelle: 'rauschen', ab: 0, dauer: 0.8, laut: 0.9, huelle: schlaege(funken, 0.014, 0.8), filter: { art: 'highpass', q: 0.8, bahn: [[0, 2600], [0.8, 3200]] } },
      ];
    },
  },
  laser_schuss: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Es reißt die Luft auf, der Strahl fällt durch alle Töne, und der Rückstoß rumst in den Boden.
    baue: (r) => { const h = streue(r, 2400, 0.04); return [
      zisch('highpass', 1800, 900, 0.7, 0.16, 0.9), { quelle: 'sawtooth', ab: 0, dauer: 0.42, laut: 0.9, hoehe: [[0, h], [0.12, h * 0.3], [0.42, h * 0.07]], huelle: [[0, 0], [0.003, 1], [0.16, 0.6], [0.42, 0]], filter: { art: 'lowpass', q: 1.4, bahn: [[0, 6500], [0.42, 700]] } },
      perk('triangle', 330, 62, 0.45, 1, 0.01), zisch('bandpass', 1500, 420, 0.7, 0.6, 0.5, 0.05, 0.02),
    ]; },
  },
  laser_treffer: {
    stufe: 'laut', wichtig: 5, pause: 0.3,
    // Das Rohr gongt, und wo es getroffen ist, kocht das Blech.
    baue: (r) => [
      ...blech(streue(r, 290, 0.05), [[0, 1], [0.09, 0.45]], 0.3, 0.42, 3200),
      { quelle: 'rauschen', ab: 0.03, dauer: 0.75, laut: 0.75, huelle: [[0, 0], [0.03, 1], [0.2, 0.55], [0.75, 0]], filter: { art: 'bandpass', q: 0.8, bahn: [[0, 5200], [0.75, 3000]] } },
    ],
  },
  rohr_platzt: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    // Erst reißt das Blech, dann schießt das Wasser heraus und prasselt auf den Boden.
    baue: (r) => [
      ...blech(streue(r, 350, 0.05), [[0, 1], [0.06, 0.8], [0.13, 0.6]], 0.09, 0.26, 3000).slice(0, 2),
      { quelle: 'rauschen', ab: 0, dauer: 1.2, laut: 1, huelle: [[0, 0], [0.004, 1], [0.07, 0.3], [0.13, 1], [0.5, 0.75], [1.2, 0]], filter: { art: 'bandpass', q: 0.7, bahn: [[0, 1900], [0.12, 4200], [1.2, 2500]] } },
      { quelle: 'rauschen', ab: 0.14, dauer: 1.1, laut: 0.8, huelle: ruckeln(r, 1.1, 8, 0.4), filter: { art: 'lowpass', q: 0.8, bahn: [[0, 1100], [1.1, 700]] } },
    ],
  },

  // ------------------------------------------------------------ Die Dominobahn und das Tellerregal
  stein_schabt: {
    stufe: 'mittel', wichtig: 3, pause: 0.15,
    // Ein Schubs, und der Stein schabt eine Handbreit über die Dielen. Der nächste folgt nach einer Viertelsekunde.
    baue: (r) => { const h = streue(r, 120, 0.06), zacken = ruckeln(r, 0.27, 3, 0.3); return [
      { quelle: 'rauschen', ab: 0, dauer: 0.27, laut: 1, huelle: zacken, filter: { art: 'bandpass', q: 1, bahn: [[0, 760], [0.27, 1100]] } },
      { quelle: 'sawtooth', ab: 0, dauer: 0.27, laut: 0.6, hoehe: [[0, h], [0.27, h * 1.2]], huelle: zacken, filter: { art: 'bandpass', q: 1.5, bahn: [[0, 520], [0.27, 700]] } },
    ]; },
  },
  domino_kippt: {
    // Größer als der, der ihn umstößt. Jeder Stein trifft den nächsten mit seinem ganzen Gewicht, und je größer, desto tiefer (`hoehe` in ablauf.ts).
    stufe: 'mittel', wichtig: 4, pause: 0.1,
    baue: (r) => { const h = streue(r, 520, 0.05); return [klack(h, 0, 1, 0.12), ...plumps(h * 0.45, 0.24, 0.9), zisch('bandpass', 2200, 1300, 1.1, 0.04, 0.5)]; },
  },
  regal_rumst: {
    stufe: 'laut', wichtig: 4, pause: 0.2,
    // Die Kugel tickt an, das Brett gibt den Stoß weiter, und oben klirrt es schon.
    baue: (r) => { const h = streue(r, 1900, 0.04); return [
      ...plumps(streue(r, 170, 0.05), 0.5, 0.8), klack(h * 0.28, 0.03, 0.8, 0.3),
      { quelle: 'sine', ab: 0.05, dauer: 0.5, laut: 0.35, hoehe: [[0, h], [0.5, h * 0.98]], huelle: schlaege([[0, 1], [0.07, 0.8], [0.13, 0.7], [0.2, 0.5], [0.29, 0.35]], 0.08, 0.5) },
    ]; },
  },
  teller_scherben: {
    // Gerufen je Teller, zwei davon nur 17 ms auseinander.
    stufe: 'laut', wichtig: 5, pause: 0,
    // Ein harter Schlag, und darüber hüpfen die Scherben aus.
    baue: (r) => { const h = streue(r, 1500, 0.09), scherben = kruemel(r, 0.5, 7); return [
      { quelle: 'rauschen', ab: 0, dauer: 0.2, laut: 1, huelle: schlaege([[0, 1]], 0.17, 0.2), filter: { art: 'highpass', q: 0.8, bahn: [[0, 1700], [0.2, 2300]] } },
      perk('triangle', h, h * 0.97, 0.2, 0.9),
      { quelle: 'sine', ab: 0.09, dauer: 0.5, laut: 0.7, hoehe: scherben.flatMap(([t]) => { const f = streue(r, h * 1.9, 0.35); return [[t, f], [t + 0.02, f]] as const; }), huelle: schlaege(scherben, 0.05, 0.5) },
    ]; },
  },

  // ------------------------------------------------------------ Das Einmachglas
  glas_rein: {
    stufe: 'mittel', wichtig: 5, pause: 0.4,
    // Ins Stroh, und das dicke Glas darunter antwortet.
    baue: (r) => [
      ...plumps(streue(r, 190, 0.05), 0.2, 1), perk('sine', 620, 615, 0.6, 0.5),
      { quelle: 'rauschen', ab: 0.01, dauer: 0.4, laut: 0.5, huelle: schlaege(kruemel(r, 0.4, 9), 0.04, 0.4), filter: { art: 'bandpass', q: 0.9, bahn: [[0, 3200], [0.4, 2500]] } },
    ],
  },
  deckel_schraubt: {
    stufe: 'mittel', wichtig: 4, pause: 0.5,
    // Blech auf Glas, dann dreimal nachgefasst. Beim letzten Mal geht es nicht weiter.
    baue: (r) => {
      const griffe: Bahn = DREHUNGEN.flatMap(([ab, bis]) => [[ab, 0], [ab + 0.03, 0.8], [bis - 0.05, 1], [bis, 0]] as const);
      return [
        klack(streue(r, 1250, 0.04), 0, 1, 0.12),
        { quelle: 'rauschen', ab: 0, dauer: DECKEL, laut: 1, huelle: [[0, 0], ...griffe.slice(1), [DECKEL, 0]], filter: { art: 'bandpass', q: 2.2, bahn: [[0, 2700], [DECKEL, 3100]] } },
        klack(900, DECKEL, 0.9, 0.08), perk('sine', 640, 632, 0.09, 0.5, DECKEL),
      ];
    },
  },
  glas_klopft: {
    // Eine kleine Faust, viermal je Sekunde und öfter.
    stufe: 'mittel', wichtig: 3, pause: 0.05,
    baue: (r) => { const h = streue(r, 640, 0.07); return [perk('triangle', h * 0.5, h * 0.3, 0.1, 1), perk('sine', h, h * 0.99, 0.15, 0.7), zisch('lowpass', 1500, 500, 0.8, 0.05, 0.6)]; },
  },

  // ------------------------------------------------------------ Das Aufziehauto und der Schalter
  schluessel_ratscht: {
    stufe: 'mittel', wichtig: 3, pause: 0.1,
    // Einmal herum: Die Sperrklinke springt von Zahn zu Zahn und zum Schluss etwas träger, weil die Feder schon zieht.
    baue: (r) => { const zaehne = [0, 0.036, 0.072, 0.11, 0.151, 0.196, 0.246, 0.302].map((t) => [t, 0.7 + r() * 0.3] as const), h = streue(r, 1250, 0.06); return [
      { quelle: 'triangle', ab: 0, dauer: 0.35, laut: 0.8, hoehe: [[0, h], [0.35, h * 1.12]], huelle: schlaege(zaehne, 0.022, 0.35) },
      { quelle: 'rauschen', ab: 0, dauer: 0.35, laut: 1, huelle: schlaege(zaehne, 0.014, 0.35), filter: { art: 'bandpass', q: 1.3, bahn: [[0, 2900], [0.35, 2500]] } },
    ]; },
  },
  auto_faehrt: {
    stufe: 'mittel', wichtig: 4, pause: 0.4,
    // Das Federwerk schnurrt los und wird schneller, die Blechräder rattern über die Dielen.
    baue: (r) => {
      const raeder: [number, number][] = [];
      for (let t = 0; t < 1.12; t += 0.11 - 0.055 * (t / 1.12)) raeder.push([t, 0.5 + r() * 0.5]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 1.2, laut: 0.8, hoehe: beben([[0, 150], [1.2, 240]], 19, 0.03), huelle: bogen(1.2, 0.02, 0.1), filter: { art: 'bandpass', q: 1, bahn: [[0, 900], [1.2, 1500]] } },
        { quelle: 'rauschen', ab: 0, dauer: 1.2, laut: 0.7, huelle: schlaege(raeder, 0.05, 1.2), filter: { art: 'bandpass', q: 1.2, bahn: [[0, 1300], [1.2, 1900]] } },
        { quelle: 'triangle', ab: 0, dauer: 1.2, laut: 0.4, hoehe: [[0, 420], [1.2, 520]], huelle: schlaege(raeder, 0.035, 1.2) },
      ];
    },
  },
  auto_springt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Vorderachse, Hinterachse über die Rampe, dann ist nur noch Luft da.
    baue: (r) => { const h = streue(r, 520, 0.06); return [
      klack(h, 0, 1, 0.09), klack(h * 0.86, 0.075, 0.9, 0.1), zisch('bandpass', 1900, 1300, 1, 0.12, 0.6, 0.002),
      { quelle: 'rauschen', ab: 0.1, dauer: 0.42, laut: 0.7, huelle: bogen(0.42, 0.12, 0.26), filter: { art: 'bandpass', q: 1.1, bahn: [[0, 1500], [0.42, 620]] } },
    ]; },
  },
  auto_kracht: {
    stufe: 'laut', wichtig: 5, pause: 0.2,
    // Blechspielzeug gegen die Wand: ein Knall, dann scheppert herunter, was nicht fest war.
    baue: (r) => [
      zisch('lowpass', 3600, 700, 0.8, 0.12, 1),
      ...blech(streue(r, 460, 0.05), [[0, 1], [0.14, 0.5], [0.23, 0.55], [0.36, 0.3], [0.45, 0.2]], 0.1, 0.6, 2800),
    ],
  },
  strom_knistert: {
    stufe: 'laut', wichtig: 5, pause: 0.5,
    // Funken, dazwischen brummt der Kurzschluss; dann klackt die Sicherung, und das Licht ist weg.
    baue: (r) => {
      const aus = 0.78, funken: [number, number][] = [];
      for (let t = 0; t < aus - 0.06; t += 0.012 + r() * 0.05) funken.push([t, 0.3 + 0.7 * r()]);
      return [
        { quelle: 'rauschen', ab: 0, dauer: aus, laut: 1, huelle: schlaege(funken, 0.013, aus), filter: { art: 'highpass', q: 0.8, bahn: [[0, 2300], [aus, 2000]] } },
        { quelle: 'sawtooth', ab: 0, dauer: aus, laut: 0.6, hoehe: [[0, 100], [aus, 100]], huelle: ruckeln(r, aus, 7, 0.05), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 1200], [aus, 900]] } },
        klack(streue(r, 820, 0.05), aus, 1, 0.07), ...plumps(210, 0.12, 0.6, aus),
      ] satisfies Schicht[];
    },
  },
  // ------------------------------------------------------------ Der Fernseher
  knopf_klackt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Ein dicker Druckschalter: hinein klackt er tief, dann rastet er ein.
    baue: (r) => [klack(streue(r, 340, 0.06), 0, 1, 0.08), klack(streue(r, 760, 0.06), 0.045, 0.7, 0.05), zisch('bandpass', 1900, 1300, 1, 0.04, 0.6, 0.04)],
  },
  fernseher_an: {
    stufe: 'laut', wichtig: 4, pause: 1,
    // Die Röhre knistert und summt sich hoch, dann platzt der Film mitten hinein.
    baue: (r) => [
      { quelle: 'sawtooth', ab: 0, dauer: 0.5, laut: 0.7, hoehe: [[0, 100], [0.5, 100]], huelle: [[0, 0], [0.03, 1], [0.3, 0.5], [0.5, 0]], filter: { art: 'bandpass', q: 0.9, bahn: [[0, 500], [0.25, 1700], [0.5, 900]] } },
      { quelle: 'rauschen', ab: 0, dauer: 0.4, laut: 0.8, huelle: ruckeln(r, 0.4, 9, 0.15), filter: { art: 'highpass', q: 0.8, bahn: [[0, 3200], [0.4, 2400]] } },
      ...VORSPANN.slice(0, 2).map(([midi, ab, dauer]) => blaeser(midi, 0.42 + ab, dauer, 0.8)),
    ],
  },
  // ------------------------------------------------------------ Der Motor vom Raumschiff
  seil_ratscht: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Das Seil reißt von der Trommel, immer schneller, dann zieht die Feder es surrend zurück.
    baue: (r) => { const zaehne = [0, 0.032, 0.06, 0.085, 0.108, 0.129, 0.148, 0.166, 0.183, 0.2, 0.217].map((t) => [t, 0.6 + r() * 0.4] as const), h = streue(r, 520, 0.05); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.24, laut: 0.8, hoehe: [[0, h * 0.8], [0.24, h * 1.3]], huelle: schlaege(zaehne, 0.02, 0.24), filter: { art: 'bandpass', q: 1, bahn: [[0, 900], [0.24, 2200]] } },
      { quelle: 'rauschen', ab: 0, dauer: 0.24, laut: 1, huelle: schlaege(zaehne, 0.016, 0.24), filter: { art: 'bandpass', q: 1, bahn: [[0, 1400], [0.24, 3400]] } },
      { quelle: 'rauschen', ab: 0.27, dauer: 0.2, laut: 0.45, huelle: bogen(0.2, 0.03, 0.12), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 2600], [0.2, 1100]] } },
    ]; },
  },
  motor_hustet: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Zweimal zündet er, dann säuft er ab.
    baue: (r) => { const h = streue(r, 66, 0.08), puff = [[0, 1], [0.1, 0.75], [0.23, 0.45]] as const; return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.4, laut: 1, hoehe: [[0, h * 1.3], [0.4, h * 0.7]], huelle: schlaege(puff, 0.09, 0.4), filter: { art: 'lowpass', q: 1.4, bahn: [[0, 1500], [0.4, 650]] } },
      { quelle: 'rauschen', ab: 0, dauer: 0.4, laut: 0.9, huelle: schlaege(puff, 0.07, 0.4), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 1200], [0.4, 600]] } },
    ]; },
  },
  motor_an: {
    stufe: 'laut', wichtig: 5, pause: 1,
    // Diesmal kommt er: stottert, fängt sich, heult auf.
    baue: (r) => {
      const schlag: [number, number][] = [];
      for (let t = 0, je = 0.15; t < 1.35; t += je, je = Math.max(0.05, je * 0.86)) schlag.push([t, 0.7 + r() * 0.3]);
      return [
        { quelle: 'sawtooth', ab: 0, dauer: 1.4, laut: 1, hoehe: beben([[0, 64], [0.8, 150], [1.4, 104]], 9, 0.04), huelle: schlaege(schlag, 0.075, 1.4), filter: { art: 'lowpass', q: 1.5, bahn: [[0, 700], [0.8, 2400], [1.4, 1300]] } },
        { quelle: 'rauschen', ab: 0, dauer: 1.4, laut: 0.8, huelle: schlaege(schlag, 0.05, 1.4), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 600], [0.8, 1700], [1.4, 1000]] } },
        ...plumps(105, 0.24, 0.9, 0.36),
      ];
    },
  },
};

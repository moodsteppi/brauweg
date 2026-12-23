/** Geschenke und Kleinkram: alles, was das Alien aus dem Regal holt oder was dabei abfällt. */
import { Vector3 } from 'three';

import { deckenton, FARBE as F } from './farben';
import { dreh, kugel, matte, oval, platte, quader, ringe, schlauch, walze, type Punkt } from './netz';
import { polster, scheibe, STEHEND, type Bauplan } from './werkbank';

export const teppich: Bauplan = (w) => {
  // Beim Ziehen hebt sich nur das linke Ende bis zur ersten Raute: Aufgesetzte Muster könnten die Biegung nicht mitmachen.
  const ende = w.gelenk({ ort: [-0.66, 0, 0], gezogen: { dreh: [0, 0, -1.15] } });
  const biegung = (p: Vector3): readonly [number, number] => [ende, Math.min(1, Math.max(0, (-p.x - 0.7) / 0.3)) ** 1.2];
  const xs = [-1.02, -0.92, -0.8, -0.7, -0.45, 0, 0.45, 0.8, 0.92, 1.02], zs = [-0.8, -0.7, -0.58, 0, 0.58, 0.7, 0.8];
  w.lege(matte(xs, zs, () => 0.03), (m) => {
    const rand = Math.min(1.02 - Math.abs(m.x), 0.8 - Math.abs(m.z));
    return rand < 0.1 ? F.pflaume : rand < 0.22 ? F.creme : F.terrakotta;
  }, [0, 0, 0], { biegung });
  for (const x of [-0.48, 0, 0.48]) {
    w.lege(platte([[-0.21, 0], [0, -0.42], [0.21, 0], [0, 0.42]], 0.008, 0.002), F.senf, [x, 0.028, 0], { biegung, linie: 0 });
    w.lege(platte([[-0.1, 0], [0, -0.2], [0.1, 0], [0, 0.2]], 0.008, 0.002), F.pflaume, [x, 0.032, 0], { biegung, linie: 0 });
  }
  const fransen = w.fein ? 11 : 8;
  for (const s of [-1, 1]) for (let k = 0; k < fransen; k++)
    w.lege(quader(0.1, 0.018, 0.075, 0.006), F.creme, [s * 1.05, 0, ((k + 0.5) / fransen - 0.5) * 1.54], { biegung, linie: 0.6 });
};

export const decke: Bauplan = (w) => {
  const ende = w.gelenk({ ort: [-0.15, 0, 0], gezogen: { dreh: [0, 0.12, -0.7] } });
  const biegung = (p: Vector3): readonly [number, number] => [ende, Math.min(1, Math.max(0, (-p.x - 0.15) / 0.6)) ** 1.4];
  const xs = [-0.75, -0.66, -0.55, -0.36, -0.18, 0, 0.18, 0.36, 0.55, 0.66, 0.75], zs = [-0.6, -0.51, -0.4, -0.2, 0, 0.2, 0.4, 0.51, 0.6];
  const falte = (x: number, z: number): number => 0.034 + 0.018 * Math.sin(x * 9 + z * 3) + 0.012 * Math.sin(z * 11 - x * 2);
  w.lege(matte(xs, zs, falte, (x, z) => [x + 0.025 * Math.sin(z * 9), z + 0.03 * Math.sin(x * 7 + 1)]),
    (m) => deckenton(Math.min(0.75 - Math.abs(m.x), 0.6 - Math.abs(m.z))), [0, 0, 0], { biegung });
  // Umgeschlagene Ecke: ohne sie wäre die Decke von oben ein zweiter Teppich.
  w.lege(platte([[0.77, 0.12], [0.22, 0.62], [0.3, 0.2]], 0.022, 0.006), F.gruenTief, [0, 0.056, 0]);
};

export const suppe: Bauplan = (w) => {
  const n = w.n(20);
  w.lege(dreh([[0.08, 0], [0.09, 0.03], [0.145, 0.075], [0.18, 0.14], [0.19, 0.2], [0.182, 0.21], [0.17, 0.2], [0.165, 0.17]], n),
    (m) => (m.y > 0.075 && m.y < 0.14 ? F.blaugrau : F.creme), [0, 0, 0]);
  w.lege(walze(0.166, 0.02, n), F.senf, [0, 0.16, 0], { linie: 0 });
  for (const [x, z] of [[-0.08, 0.05], [0.03, 0.1], [-0.05, -0.07]] as const) w.lege(walze(0.034, 0.02, 8), F.terrakotta, [x, 0.17, z], { dreh: [0.2, 0, 0.1], linie: 0.5 });
  for (const [x, z] of [[-0.12, -0.03], [0.09, 0.04], [0.02, -0.12]] as const) w.lege(kugel(0.02, 0.012, 0.026, 6), F.gruenTief, [x, 0.185, z], { linie: 0.4 });
  for (const s of [-1, 1]) w.lege(schlauch([[s * 0.17, 0.17, -0.05], [s * 0.2, 0.175, -0.03], [s * 0.2, 0.175, 0.03], [s * 0.17, 0.17, 0.05]], 0.016, 6, 6), F.blaugrau, [0, 0, 0]);
  w.lege(schlauch([[0.01, 0.17, -0.01], [0.08, 0.225, -0.07], [0.15, 0.285, -0.14]], (s) => 0.013 + 0.012 * s * s, 6, 6), F.metall, [0, 0, 0]);
};

export const ball: Bauplan = (w) => {
  const n = w.fein ? 24 : 18;
  w.lege(kugel(0.25, 0.25, 0.25, n, w.n(13)), (m) => {
    if (Math.abs(m.y) > 0.225) return F.creme;
    const feld = Math.floor(((Math.atan2(m.x, m.z) / Math.PI / 2 + 1) % 1) * 6);
    return [F.terrakotta, F.creme, F.senf, F.creme, F.blaugrau, F.creme][feld]!;
  }, [0, 0.25, 0], { dreh: [0.5, 0.3, -0.35] });
};

export const wecker: Bauplan = (w) => {
  const n = w.n(20);
  for (const s of [-1, 1]) {
    w.lege(walze(0.016, 0.1, 6, 0.024), F.holzTief, [s * 0.13, 0, 0], { dreh: [0, 0, s * 0.45] });
    // Zwei Glocken: die Ohren des Weckers, von jeder Seite und von oben zu sehen.
    w.lege(dreh([[0.07, 0], [0.078, 0.012], [0.066, 0.045], [0.03, 0.068]], w.n(14)), F.terrakotta, [s * 0.105, 0.342, 0], { dreh: [0, 0, s * -0.5] });
    w.lege(kugel(0.014, 0.014, 0.014, 6), F.creme, [s * 0.14, 0.408, 0], { linie: 0.5 });
  }
  w.lege(walze(0.165, 0.17, n), F.senf, [0, 0.205, -0.085], { dreh: STEHEND });
  w.lege(scheibe(oval(0.135, 0.135, n), 0.014), F.creme, [0, 0.205, 0.078], { dreh: STEHEND, linie: 0.5 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    w.lege(quader(0.018, 0.018, 0.006, 0.002), F.tinte, [Math.sin(a) * 0.108, 0.196 + Math.cos(a) * 0.108, 0.093], { linie: 0 });
  }
  w.lege(quader(0.02, 0.07, 0.006, 0.002), F.tinte, [0, 0.205, 0.094], { dreh: [0, 0, 0.9], linie: 0 });
  w.lege(quader(0.014, 0.1, 0.006, 0.002), F.tinte, [0, 0.205, 0.096], { dreh: [0, 0, -0.55], linie: 0 });
  w.lege(kugel(0.016, 0.016, 0.008, 8), F.terrakotta, [0, 0.205, 0.1], { linie: 0 });
  // Rückseite: Aufziehschlüssel
  w.lege(walze(0.014, 0.04, 6), F.metallTief, [0, 0.205, -0.122], { dreh: STEHEND });
  for (const s of [-1, 1]) w.lege(kugel(0.034, 0.024, 0.01, 8), F.metall, [s * 0.034, 0.205, -0.128]);
  w.lege(walze(0.009, 0.06, 6), F.holzTief, [0, 0.355, 0]);
  w.lege(schlauch([[-0.075, 0.395, 0], [-0.045, 0.437, 0], [0.045, 0.437, 0], [0.075, 0.395, 0]], 0.012, 6, 8), F.holzTief, [0, 0, 0]);
};

/**
 * Doppelgänger von Mensch 0, weil der in jeder Runde dabei ist: Haartolle, gelber
 * Schal, blauer Pulli, weiße Schuhe (Farben und Maße aus modelle/mensch/figuren.ts).
 * Aus der Höhe des Aliens schließen sich waagerechte Scheiben und die bemalte
 * Vorderseite zu einem Menschen. Von der Seite bleibt ein Brett mit Stütze, und
 * weil nur die Oberseiten bemalt sind, sieht man dort auch rohe Pappe.
 */
export const pappfigur: Bauplan = (w) => {
  const n = w.n(20);
  const spiegel = (rechts: [number, number][]): [number, number][] => [...rechts, ...rechts.map(([x, y]) => [-x, y] as [number, number]).reverse()];
  const bogen = (r: number, y: number, von: number, bis: number, je: number): [number, number][] =>
    Array.from({ length: je + 1 }, (_, k) => { const a = von + ((bis - von) * k) / je; return [Math.sin(a) * r, y - Math.cos(a) * r]; });
  const leib = spiegel([[0.012, 0.02], [0.125, 0.02], [0.13, 0.4], [0.195, 0.29], [0.25, 0.31], [0.245, 0.4], [0.175, 0.6], [0.095, 0.685], ...bogen(0.18, 0.86, 0.6, Math.PI - 0.35, 7), [0.03, 1.07]]);
  w.lege(scheibe(leib, 0.024, 0.005), F.pappe, [0, 0, -0.016], { dreh: STEHEND });
  // Bemalung vorn, jede Farbe eine eigene dünne Lage
  const mal = { dreh: STEHEND, linie: 0 };
  w.lege(scheibe(spiegel([[0.012, 0.05], [0.1, 0.05], [0.108, 0.42]]), 0.006, 0.001), F.hose, [0, 0, 0.006], mal);
  // Ein Strich trennt die Beine; ohne ihn läse man einen Rock.
  w.lege(scheibe(spiegel([[0.007, 0.05], [0.004, 0.33]]), 0.004, 0.0005), F.tinte, [0, 0, 0.0105], mal);
  w.lege(scheibe(spiegel([[0.108, 0.41], [0.118, 0.47], [0.19, 0.35], [0.228, 0.365], [0.16, 0.59], [0.07, 0.67]]), 0.006, 0.001), F.blaugrau, [0, 0, 0.007], mal);
  for (const s of [-1, 1]) w.lege(scheibe(oval(0.028, 0.03, 8), 0.006, 0.001), F.haut, [s * 0.213, 0.337, 0.007], mal);
  w.lege(scheibe(oval(0.158, 0.172, n), 0.006, 0.001), F.haut, [0, 0.86, 0.008], mal);
  w.lege(scheibe([...bogen(0.17, 0.865, 1.8, 2 * Math.PI - 1.8, 10), [-0.1, 0.935], [0.02, 0.965], [0.12, 0.925]], 0.006, 0.001), F.haar, [0, 0, 0.0095], mal);
  for (const s of [-1, 1]) w.lege(scheibe(oval(0.02, 0.028, 8), 0.004, 0.001), F.tinte, [s * 0.062, 0.835, 0.013], mal);
  w.lege(scheibe([[-0.045, 0.77], [0, 0.752], [0.045, 0.77], [0, 0.76]], 0.004, 0.0005), F.terrakottaTief, [0, 0, 0.013], mal);
  w.lege(scheibe([[-0.08, 0.68], [0.08, 0.68], [0.075, 0.63], [0.07, 0.49], [0.025, 0.49], [0.02, 0.62], [-0.075, 0.63]], 0.006, 0.001), F.senf, [0, 0, 0.0095], mal);
  // Die Täuschung: Scheiben, nur von oben bemalt. Der Schopf neigt sich nach vorn und liegt weit hinten, sonst verdeckte er das Gesicht.
  const nurOben = (ton: string, dicke: number) => (m: Vector3): string => (m.y > dicke - 0.004 ? ton : F.pappeHell);
  w.lege(platte(oval(0.165, 0.1, n), 0.02, 0.005), nurOben(F.blaugrau, 0.02), [0, 0.575, 0.01], { dreh: [0.2, 0, 0] });
  w.lege(platte(oval(0.088, 0.075, n), 0.018, 0.004), nurOben(F.senf, 0.018), [0, 0.63, 0.025], { dreh: [0.2, 0, 0], linie: 0.7 });
  w.lege(platte(oval(0.17, 0.145, n), 0.02, 0.005), nurOben(F.haar, 0.02), [0, 0.982, -0.092], { dreh: [0.3, 0, 0] });
  const tolle: [number, number][] = [[0, -0.105], [0.055, -0.09], [0.083, -0.045], [0.076, 0.005], [0.05, 0.05], [0.032, 0.095], [0.012, 0.125], [-0.008, 0.118], [-0.014, 0.075], [-0.035, 0.035], [-0.066, 0], [-0.078, -0.045], [-0.053, -0.09]];
  w.lege(platte(tolle, 0.018, 0.004), nurOben(F.haar, 0.018), [0, 1.075, -0.01], { linie: 0.7 });
  for (const s of [-1, 1]) w.lege(platte(oval(0.036, 0.05, 9), 0.018, 0.004), nurOben(F.haut, 0.018), [s * 0.205, 0.35, 0.03], { linie: 0.7 });
  // Schuhe als Fuß, dahinter die Stütze
  for (const s of [-1, 1]) w.lege(quader(0.075, 0.05, 0.2, 0.008), nurOben(F.creme, 0.05), [s * 0.062, 0, 0]);
  w.lege(scheibe([[0, 0], [0.17, 0], [0, 0.62]], 0.02, 0.004), F.pappeTief, [-0.01, 0, -0.016], { dreh: [Math.PI / 2, 0, -Math.PI / 2] });
};

export const loeffel: Bauplan = (w) => {
  // Die Kelle liegt, der Stiel steigt: So bleibt der Löffel auch von der Seite ein Löffel.
  w.lege(kugel(0.1, 0.04, 0.145, w.n(18), 6), F.metall, [0, 0.04, 0.165]);
  w.lege(platte(oval(0.066, 0.104, w.n(16)), 0.006, 0.002), F.metallTief, [0, 0.0735, 0.168], { linie: 0 });
  w.lege(platte(oval(0.018, 0.04, 8), 0.004, 0.001), F.creme, [-0.03, 0.0785, 0.13], { dreh: [0, 0.3, 0], linie: 0 });
  w.lege(schlauch([[0, 0.05, 0.05], [0, 0.075, -0.03], [0, 0.16, -0.16], [0, 0.268, -0.29]], (s) => 0.019 + 0.02 * s ** 3, w.n(10), w.n(10)), F.metall, [0, 0, 0]);
};

export const feder: Bauplan = (w) => {
  // Ein Bogen vom Kiel am Boden zur Spitze; die Fahne ist gekippt, damit Seite und Oben sie zeigen.
  const lagen = w.n(18), n = 8;
  const weg = (s: number): Punkt => [0.022 * Math.sin(s * 3), 0.02 + 0.33 * s ** 1.35, 0.29 - 0.57 * s];
  const breite = (s: number): number => {
    const b = 0.112 * Math.sin(Math.PI * Math.min(1, Math.max(0, (s - 0.2) / 0.8)) ** 0.72) + 0.006;
    return Math.abs(s - 0.52) < 0.03 || Math.abs(s - 0.74) < 0.03 ? b * 0.62 : b;
  };
  const fahne = ringe(Array.from({ length: lagen }, (_, k) => {
    const s = 0.2 + (0.8 * k) / (lagen - 1), m = weg(s), b = breite(s);
    return Array.from({ length: n }, (_, e) => {
      const a = (e / n) * Math.PI * 2, quer = Math.cos(a) * b, dick = Math.sin(a) * 0.014;
      return new Vector3(m[0] + quer * 0.92 - dick * 0.3, m[1] + quer * 0.4 + dick, m[2] + dick * 0.3);
    });
  }));
  w.lege(fahne, (m) => (m.z < -0.13 ? F.blaugrau : m.z < -0.05 ? F.blaugrauHell : F.creme), [0, 0, 0]);
  w.lege(schlauch([weg(0), weg(0.25), weg(0.5), weg(0.75), weg(0.95)], (s) => 0.017 - 0.011 * s, 6, w.n(12)), F.senfHell, [0, 0.008, 0], { linie: 0.6 });
};

/** Abwechselnd grün und creme: Es ist sichtbar aus der Decke geknotet. */
export const seil: Bauplan = (w) => {
  const kreis = (r: number, y: number, dx: number): Punkt[] => Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    return [Math.sin(a) * r + dx, y + 0.008 * Math.sin(a * 3), Math.cos(a) * r];
  });
  const ton = (m: Vector3): string => (Math.floor(((Math.atan2(m.x, m.z) / Math.PI / 2 + 1) % 1) * 6) % 2 ? F.creme : F.blattgruen);
  for (const [r, y, dx] of [[0.19, 0.045, 0], [0.175, 0.105, 0.012], [0.185, 0.155, -0.01]] as const)
    w.lege(schlauch(kreis(r, y, dx), 0.042, w.n(9), w.n(24), true), ton, [0, 0, 0]);
  for (const [a, y] of [[0.5, 0.155], [2.6, 0.155], [4.6, 0.15]] as const) w.lege(kugel(0.052, 0.045, 0.06, w.n(9)), F.gruenTief, [Math.sin(a) * 0.185, y, Math.cos(a) * 0.185], { dreh: [0, a, 0] });
  w.lege(schlauch([[0.16, 0.05, 0.1], [0.225, 0.045, 0.02], [0.235, 0.045, -0.1], [0.19, 0.054, -0.19]], (s) => 0.036 + (s > 0.85 ? 0.016 : 0), w.n(8), 8), F.blattgruen, [0, 0, 0]);
};

export const kissen: Bauplan = (w) => {
  w.lege(polster(0.62, 0.23, 0.57, w.n(6), 7), F.pflaumeHell, [0, 0, 0]);
  w.lege(kugel(0.03, 0.012, 0.03, 8), F.creme, [0, 0.228, 0], { linie: 0.5 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) w.lege(kugel(0.032, 0.032, 0.032, 7), F.senf, [x * 0.272, 0.115, z * 0.25]);
};

export const buch: Bauplan = (w) => {
  w.lege(quader(0.7, 0.026, 0.52, 0.008), F.blaugrau, [0, 0, 0]);
  w.lege(quader(0.65, 0.115, 0.475, 0.006), F.creme, [0.008, 0.022, 0], { linie: 0.6 });
  for (const y of [0.05, 0.08, 0.108]) for (const z of [-1, 1]) w.lege(quader(0.6, 0.006, 0.004, 0.001), F.pappeHell, [0.01, y, z * 0.238], { linie: 0 });
  w.lege(quader(0.7, 0.026, 0.52, 0.008), F.blaugrau, [0, 0.134, 0]);
  w.lege(quader(0.05, 0.158, 0.52, 0.02), F.blaugrauTief, [-0.328, 0.001, 0]);
  w.lege(platte([[-0.2, -0.17], [0.24, -0.17], [0.24, 0.17], [-0.2, 0.17]], 0.004, 0.001), F.senf, [0.02, 0.1585, 0], { linie: 0 });
  w.lege(platte([[-0.17, -0.14], [0.21, -0.14], [0.21, 0.14], [-0.17, 0.14]], 0.004, 0.001), F.blaugrau, [0.02, 0.1598, 0], { linie: 0 });
  w.lege(platte(oval(0.07, 0.07, w.n(14)), 0.004, 0.001), F.senf, [0.04, 0.161, 0], { linie: 0 });
  // Lesezeichen: hängt vorn heraus
  w.lege(quader(0.05, 0.012, 0.1, 0.004), F.terrakotta, [0.2, 0.09, 0.235], { dreh: [0.35, 0, 0], linie: 0.6 });
};

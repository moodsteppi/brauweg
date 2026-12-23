/**
 * Grundeinrichtung: was schon im Haus steht oder als Möbel gestapelt wird.
 *
 * +z ist die Vorderseite. Die Menschen sehen ihre Möbel meist von HINTEN — ihre
 * Kamera steht an der Rückwand und schaut zum Alien. Deshalb haben Schrank,
 * Sofa, Fernseher und Kisten auch hinten Form.
 */
import { FARBE as F } from './farben';
import { oval, platte, quader, rundeck, ringe, walze, kugel, schlauch, dreh } from './netz';
import { polster, scheibe, STEHEND, type Bauplan, type Werkbank } from './werkbank';
import { Vector3 } from 'three';

const ECKEN = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
const LIEGEND = Math.PI / 2;

export const bett: Bauplan = (w) => {
  for (const x of [-1, 1]) {
    w.lege(quader(0.1, 0.6, 0.1, 0.03), F.holzTief, [x * 0.55, 0, -0.95]);
    w.lege(quader(0.1, 0.42, 0.1, 0.03), F.holzTief, [x * 0.55, 0, 0.95]);
    w.lege(quader(0.06, 0.14, 1.84, 0.015), F.holz, [x * 0.55, 0.17, 0]);
  }
  w.lege(quader(1.04, 0.4, 0.06, 0.03), F.holz, [0, 0.16, -0.95]);
  w.lege(quader(1.04, 0.2, 0.06, 0.03), F.holz, [0, 0.15, 0.95]);
  w.lege(quader(1.06, 0.18, 1.82, 0.05), F.creme, [0, 0.21, 0]);
  w.lege(quader(1.2, 0.24, 1.18, 0.07), F.terrakotta, [0, 0.22, 0.31]);
  w.lege(quader(1.21, 0.1, 0.24, 0.04), F.creme, [0, 0.385, -0.26]);
  w.lege(polster(0.86, 0.17, 0.44, w.n(4)), F.creme, [0, 0.36, -0.66]);
  // Zwei Steppnähte, damit die Decke von oben nicht wie eine Tischplatte wirkt.
  for (const z of [0.12, 0.52]) w.lege(quader(1.08, 0.008, 0.05, 0.003), F.terrakottaHell, [0, 0.456, z], { linie: 0 });
};

export const tisch: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(quader(0.065, 0.68, 0.065, 0.012, 1.4), F.holzTief, [x * 0.6, 0, z * 0.35]);
  w.lege(quader(1.2, 0.09, 0.7, 0.012), F.holzTief, [0, 0.57, 0]);
  w.lege(platte(rundeck(1.4, 0.9, 0.12, w.n(4)), 0.09, 0.018), F.holz, [0, 0.655, 0]);
  // Läufer: von oben das Kennzeichen, liegt bündig und stört beim Stapeln nicht.
  for (const [x, b, ton] of [[0, 0.34, F.terrakotta], [-0.195, 0.05, F.creme], [0.195, 0.05, F.creme]] as const) {
    w.lege(quader(b, 0.008, 0.9, 0.003), ton, [x, 0.742, 0], { linie: 0 });
    for (const z of [-1, 1]) w.lege(quader(b, 0.2, 0.012, 0.004), ton, [x, 0.55, z * 0.455], { linie: 0.5 });
  }
};

export const stuhl: Bauplan = (w) => {
  for (const x of [-0.2, 0.2]) {
    w.lege(quader(0.045, 0.42, 0.045, 0.01, 1.3), F.holzTief, [x, 0, 0.18]);
    w.lege(quader(0.06, 0.8, 0.06, 0.012), F.holzTief, [x, 0, -0.205]);
  }
  w.lege(platte(rundeck(0.49, 0.47, 0.07, w.n(3)), 0.06, 0.014), F.holz, [0, 0.39, 0.01]);
  w.lege(polster(0.4, 0.07, 0.36, w.n(3), 4), F.terrakotta, [0, 0.445, 0.03]);
  w.lege(quader(0.34, 0.07, 0.035, 0.012), F.holz, [0, 0.56, -0.205]);
  // Breite, ebene Oberkante: Darauf steht im Turm das nächste Möbel.
  w.lege(quader(0.5, 0.18, 0.085, 0.03), F.holz, [0, 0.72, -0.205]);
};

export const hocker: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(quader(0.04, 0.42, 0.04, 0.008, 1.3), F.holzTief, [x * 0.15, 0, z * 0.15], { dreh: [z * -0.12, 0, x * 0.12] });
  w.lege(walze(0.225, 0.08, w.n(20)), F.senf, [0, 0.37, 0]);
  w.lege(platte(oval(0.15, 0.15, w.n(18)), 0.004, 0.001), F.creme, [0, 0.4475, 0], { linie: 0 });
  w.lege(platte(oval(0.1, 0.1, w.n(16)), 0.004, 0.001), F.senf, [0, 0.4495, 0], { linie: 0 });
};

export const schrank: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(quader(0.1, 0.1, 0.1, 0.02), F.pflaumeTief, [x * 0.5, 0, z * 0.2]);
  w.lege(quader(1.14, 1.48, 0.04, 0.012), F.pflaume, [0, 0.08, -0.25]);
  for (const x of [-1, 1]) w.lege(quader(0.05, 1.48, 0.5, 0.012), F.pflaume, [x * 0.545, 0.08, 0]);
  w.lege(quader(1.12, 0.05, 0.5, 0.012), F.pflaumeTief, [0, 0.08, 0]);
  w.lege(quader(1.2, 0.1, 0.6, 0.035), F.pflaumeHell, [0, 1.55, 0]);
  // Rückseite: Rahmen und Kreuzleisten
  for (const y of [0.3, 1.2]) w.lege(quader(1.0, 0.09, 0.025, 0.008), F.pflaumeHell, [0, y, -0.28]);
  // Innen: dunkel, Stange, drei Kleidungsstücke
  w.lege(quader(1.03, 1.4, 0.01, 0.002), F.innen, [0, 0.13, -0.222], { linie: 0 });
  w.lege(walze(0.014, 1.04, 6), F.metall, [0.52, 1.42, 0], { dreh: [0, 0, LIEGEND], linie: 0 });
  for (const [x, l, ton] of [[-0.34, 0.8, F.blaugrau], [-0.16, 0.62, F.senf], [0.34, 0.72, F.blattgruen]] as const)
    w.lege(quader(0.1, l, 0.32, 0.04, 0.7), ton, [x, 1.41 - l, 0], { linie: 0.6 });
  for (const s of [-1, 1] as const) {
    const tuer = w.gelenk({ ort: [s * 0.57, 0, 0.25], offen: { dreh: [0, s * 1.95, 0] }, ab: s < 0 ? 0 : 0.12 });
    w.lege(quader(0.56, 1.42, 0.04, 0.012), F.pflaume, [s * 0.285, 0.12, 0.265], { knochen: tuer });
    for (const [y, h] of [[0.2, 0.52], [0.82, 0.64]] as const) w.lege(quader(0.38, h, 0.02, 0.008), F.pflaumeHell, [s * 0.285, y, 0.285], { knochen: tuer, linie: 0.5 });
    w.lege(kugel(0.03, 0.03, 0.026, 8), F.senf, [s * 0.06, 0.8, 0.298], { knochen: tuer });
  }
  // Koffer obendrauf: So ist der Schrank auch von genau oben keine namenlose Platte.
  w.lege(quader(0.72, 0.24, 0.42, 0.05), F.terrakotta, [0.12, 1.645, -0.02], { dreh: [0, 0.12, 0] });
  for (const x of [-0.2, 0.2]) w.lege(quader(0.06, 0.255, 0.435, 0.045), F.senfHell, [0.12 + x, 1.64, -0.02 - x * 0.12], { dreh: [0, 0.12, 0], linie: 0.5 });
  w.lege(schlauch([[-0.08, 0, 0], [-0.06, 0, 0.05], [0.06, 0, 0.05], [0.08, 0, 0]], 0.014, 6, 6), F.holzTief, [0.14, 1.77, 0.185], { dreh: [0, 0.12, 0] });
};

export const kommode: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(quader(0.05, 0.12, 0.05, 0.01, 1.4), F.holzTief, [x * 0.41, 0, z * 0.18]);
  w.lege(quader(0.94, 0.64, 0.03, 0.01), F.senf, [0, 0.11, -0.215]);
  for (const x of [-1, 1]) w.lege(quader(0.04, 0.64, 0.43, 0.01), F.senf, [x * 0.45, 0.11, -0.01]);
  w.lege(quader(0.9, 0.03, 0.42, 0.008), F.senfTief, [0, 0.11, -0.01]);
  w.lege(quader(0.86, 0.6, 0.01, 0.002), F.innen, [0, 0.13, -0.19], { linie: 0 });
  w.lege(quader(0.72, 0.36, 0.02, 0.008), F.senfHell, [0, 0.24, -0.235], { linie: 0.6 });
  w.lege(quader(1.0, 0.06, 0.5, 0.02), F.senfTief, [0, 0.74, 0]);
  w.lege(platte(oval(0.3, 0.15, w.n(20)), 0.004, 0.001), F.creme, [0, 0.7985, 0], { linie: 0 });
  w.lege(platte(oval(0.2, 0.09, w.n(16)), 0.004, 0.001), F.terrakottaHell, [0, 0.8, 0], { linie: 0 });
  // Unten am weitesten heraus: Von oben sieht man dann alle drei Schubladen als Treppe.
  [[0.13, 0.32, F.terrakotta], [0.335, 0.215, F.blaugrau], [0.54, 0.11, F.creme]].forEach(([y, weit, inhalt], k) => {
    const lade = w.gelenk({ ort: [0, 0, 0], offen: { schub: [0, 0, weit as number] }, ab: k * 0.14 });
    const o = { knochen: lade }, u = y as number;
    w.lege(quader(0.88, 0.195, 0.035, 0.012), F.senf, [0, u, 0.215], o);
    w.lege(quader(0.8, 0.02, 0.38, 0.004), F.holzTief, [0, u + 0.01, 0.01], { ...o, linie: 0 });
    for (const x of [-1, 1]) {
      w.lege(quader(0.02, 0.14, 0.38, 0.004), F.holzHell, [x * 0.4, u + 0.01, 0.01], { ...o, linie: 0.6 });
      w.lege(kugel(0.028, 0.028, 0.028, 8), F.creme, [x * 0.22, u + 0.1, 0.245], o);
    }
    w.lege(polster(0.66, 0.12, 0.34, 2, 3), inhalt as string, [0, u + 0.03, 0.01], { ...o, linie: 0.6 });
  });
};

/** Eine Stoffbahn als geschlossener Schlauch; Falten unten tiefer als an der Stange. */
function bahn(w: Werkbank, x0: number, x1: number): ReturnType<typeof ringe> {
  const n = w.n(26), hoehen = w.fein ? [0.05, 0.15, 0.24, 0.9, 1.5, 1.88] : [0.05, 0.15, 0.24, 1.88];
  return ringe(hoehen.map((y) => {
    const tief = 0.044 - 0.016 * (y / 1.88);
    const punkt = (k: number, dicke: number): Vector3 => {
      const s = k / (n - 1);
      return new Vector3(x0 + (x1 - x0) * s, y, Math.sin(s * Math.PI * 7) * tief + dicke);
    };
    return [...Array.from({ length: n }, (_, k) => punkt(k, 0.012)), ...Array.from({ length: n }, (_, k) => punkt(n - 1 - k, -0.012))];
  }));
}
export const vorhang: Bauplan = (w) => {
  for (const x of [-1, 1]) {
    w.lege(walze(0.02, 1.92, 6), F.holzTief, [x * 0.665, 0, 0]);
    w.lege(quader(0.07, 0.035, 0.12, 0.012), F.holzTief, [x * 0.665, 0, 0]);
    w.lege(kugel(0.045, 0.045, 0.045, w.n(10)), F.senf, [x * 0.665, 1.945, 0]);
    const seite = w.gelenk({ ort: [x * 0.645, 0, 0], offen: { mass: [0.28, 1, 1] }, ab: x < 0 ? 0 : 0.1 });
    w.lege(bahn(w, x * 0.645, x * 0.005), (m) => (m.y > 0.15 && m.y < 0.24 ? F.creme : F.terrakotta), [0, 0, 0], { knochen: seite });
  }
  w.lege(walze(0.02, 1.34, 8), F.holzTief, [0.67, 1.92, 0], { dreh: [0, 0, LIEGEND] });
};

export const sofa: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(walze(0.035, 0.1, 8, 0.05), F.holzTief, [x * 0.86, 0, z * 0.33]);
  w.lege(quader(1.94, 0.24, 0.86, 0.05), F.blaugrauTief, [0, 0.08, 0]);
  // Lehnen und Rücken enden gemeinsam und eben auf voller Höhe, der Rücken fast bis zur Mitte: Das ist die Stufe für den Turm.
  for (const x of [-1, 1]) {
    w.lege(quader(0.27, 0.65, 0.9, 0.07), F.blaugrau, [x * 0.865, 0.2, 0]);
    w.lege(quader(0.735, 0.63, 0.43, 0.07), F.blaugrau, [x * 0.367, 0.22, -0.23]);
    w.lege(quader(0.72, 0.21, 0.5, 0.06), F.blaugrauHell, [x * 0.363, 0.28, 0.2]);
    w.lege(kugel(0.025, 0.025, 0.012, 8), F.creme, [x * 0.367, 0.56, -0.447], { linie: 0.5 });
  }
  w.lege(polster(0.34, 0.13, 0.34, w.n(4), 4), F.senf, [-0.52, 0.51, 0.06], { dreh: [1.15, 0.25, 0] });
};

export const fernseher: Bauplan = (w) => {
  for (const [x, z] of ECKEN) w.lege(walze(0.018, 0.24, 6, 0.032), F.holzTief, [x * 0.4, 0, z > 0 ? 0.18 : -0.16], { dreh: [z * -0.12, 0, x * 0.18] });
  w.lege(quader(1.1, 0.7, 0.3, 0.05), F.holz, [0, 0.2, 0.08]);
  w.lege(scheibe(rundeck(0.76, 0.56, 0.13, w.n(4)), 0.02), F.tinte, [-0.12, 0.55, 0.222], { dreh: STEHEND, linie: 0.6 });
  w.lege(scheibe(rundeck(0.68, 0.48, 0.11, w.n(4)), 0.03), F.schirm, [-0.12, 0.55, 0.222], { dreh: STEHEND, linie: 0, licht: 0.35 });
  // Ein stilles Bild, kein Text: Sonne über einem Hügel
  w.lege(scheibe(oval(0.075, 0.075, w.n(14)), 0.004, 0.001), F.senf, [-0.24, 0.64, 0.2505], { dreh: STEHEND, linie: 0, licht: 0.35 });
  w.lege(scheibe([[-0.2, 0], [0.24, 0], [0.24, 0.06], [0.15, 0.15], [0.05, 0.17], [-0.06, 0.1]], 0.004, 0.001), F.gruenTief, [-0.06, 0.34, 0.2505], { dreh: STEHEND, linie: 0, licht: 0.25 });
  for (const y of [0.7, 0.56]) w.lege(walze(0.042, 0.03, w.n(12)), F.creme, [0.41, y, 0.225], { dreh: STEHEND });
  for (const y of [0.32, 0.37, 0.42]) w.lege(quader(0.15, 0.018, 0.012, 0.004), F.holzTief, [0.41, y, 0.228], { linie: 0 });
  // Bildröhre: der Buckel hinten verrät den Fernseher von oben und von der Rückseite
  w.lege(quader(0.72, 0.54, 0.18, 0.05), F.holzTief, [0, 0.27, -0.14]);
  w.lege(quader(0.42, 0.34, 0.06, 0.02), F.tinte, [0, 0.36, -0.225]);
  for (const y of [0.44, 0.52, 0.6]) w.lege(quader(0.3, 0.025, 0.01, 0.004), F.metallTief, [0, y, -0.252], { linie: 0 });
};

export const lampe: Bauplan = (w) => {
  w.lege(walze(0.18, 0.05, w.n(20)), F.terrakotta, [0, 0, 0]);
  w.lege(walze(0.02, 1.2, 8), F.holzTief, [0, 0.04, 0]);
  // Innen offen gebaut: Von oben ist der Schirm ein leuchtender Ring um die Birne.
  w.lege(dreh([[0.25, 1.06], [0.275, 1.075], [0.262, 1.13], [0.175, 1.485], [0.165, 1.5], [0.145, 1.49], [0.2, 1.2]], w.n(22)),
    (m) => (Math.hypot(m.x, m.z) < 0.14 || m.y < 1.07 ? F.creme : m.y < 1.13 ? F.terrakotta : F.senfHell), [0, 0, 0], { licht: 0.4 });
  w.lege(kugel(0.07, 0.085, 0.07, w.n(12)), F.creme, [0, 1.26, 0], { licht: 0.8 });
  w.lege(walze(0.006, 0.2, 6), F.holzTief, [0.15, 0.9, 0], { linie: 0.7 });
  w.lege(kugel(0.025, 0.025, 0.025, 8), F.terrakotta, [0.15, 0.89, 0]);
};

export const kiste: Bauplan = (w) => {
  const deckel = w.gelenk({ ort: [0, 0.71, -0.44], offen: { dreh: [-1.85, 0, 0] } });
  w.lege(quader(0.9, 0.03, 0.8, 0.004), F.innen, [0, 0.05, 0], { linie: 0 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const y = 0.04 + k * 0.225, ton = (k + (s > 0 ? 0 : 1)) % 2 ? F.holzHell : F.holz;
      w.lege(quader(0.9, 0.215, 0.04, 0.01), ton, [0, y, s * 0.405]);
      w.lege(quader(0.04, 0.215, 0.8, 0.01), ton, [s * 0.455, y, 0]);
    }
    for (const x of [-1, 1]) w.lege(quader(0.1, 0.71, 0.1, 0.015), F.holzTief, [x * 0.45, 0, s * 0.4]);
    // Die schräge Leiste macht aus Brettern eine Kiste, auch von hinten.
    w.lege(quader(0.96, 0.085, 0.03, 0.01), F.holzTief, [0, 0.335, s * 0.432], { dreh: [0, 0, s * 0.62] });
  }
  for (let k = 0; k < 4; k++) w.lege(quader(1.0, 0.05, 0.215, 0.01), k % 2 ? F.holzHell : F.holz, [0, 0.715, -0.3375 + k * 0.225], { knochen: deckel });
  for (const x of [-0.36, 0.36]) w.lege(quader(0.1, 0.035, 0.9, 0.01), F.holzTief, [x, 0.765, 0], { knochen: deckel });
  w.lege(quader(0.13, 0.13, 0.03, 0.012), F.senf, [0, 0.61, 0.452], { knochen: deckel });
};

export const lieferkiste: Bauplan = (w) => {
  w.lege(quader(0.96, 0.03, 0.86, 0.004), F.pappeTief, [0, 0, 0], { linie: 0 });
  for (const s of [-1, 1]) {
    w.lege(quader(1.0, 0.775, 0.03, 0.01), F.pappe, [0, 0, s * 0.435]);
    w.lege(quader(0.03, 0.775, 0.88, 0.01), F.pappe, [s * 0.485, 0, 0]);
    // Klebeband, Aufkleber und Pfeile nach oben auf beiden Seiten
    w.lege(quader(0.13, 0.2, 0.008, 0.002), F.creme, [0, 0.57, s * 0.4515], { linie: 0 });
    w.lege(quader(0.28, 0.2, 0.01, 0.003), F.creme, [-0.26, 0.2, s * 0.4515], { linie: 0.5 });
    for (const [y, b] of [[0.32, 0.16], [0.26, 0.2]] as const) w.lege(quader(b, 0.02, 0.012, 0.003), F.tinte, [-0.26, y, s * 0.4525], { linie: 0 });
    for (const x of [0.2, 0.36]) w.lege(scheibe([[-0.055, 0.14], [0, 0.24], [0.055, 0.14], [0.02, 0.14], [0.02, 0], [-0.02, 0], [-0.02, 0.14]], 0.01, 0.002), F.terrakotta, [x, 0.17, s * 0.4465 - 0.005], { dreh: STEHEND, linie: 0 });
  }
  for (const s of [-1, 1] as const) {
    const innen = w.gelenk({ ort: [0, 0.77, s * 0.45], offen: { dreh: [s * 2.15, 0, 0] }, ab: 0.3 });
    w.lege(quader(0.94, 0.014, 0.3, 0.004), F.pappeTief, [0, 0.763, s * 0.29], { knochen: innen });
  }
  for (const s of [-1, 1] as const) {
    const klappe = w.gelenk({ ort: [s * 0.5, 0.785, 0], offen: { dreh: [0, 0, s * -2.25] }, ab: s < 0 ? 0 : 0.1 });
    w.lege(quader(0.494, 0.02, 0.9, 0.007), F.pappeHell, [s * 0.25, 0.777, 0], { knochen: klappe });
    w.lege(quader(0.064, 0.004, 0.9, 0.001), F.creme, [s * 0.033, 0.7965, 0], { knochen: klappe, linie: 0 });
  }
};

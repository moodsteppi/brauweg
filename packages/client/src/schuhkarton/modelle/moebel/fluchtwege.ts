/** Bodenloch (Tunnel) und Turmseil: Zeug für die Flucht, das nicht im Regal steht. */
import { FARBE as F } from './farben';
import { dreh, kugel, platte, quader, schlauch, walze } from './netz';
import type { Bauplan, Haltung } from './werkbank';

/** Ausgefranster Rand eines Lochs; die Zacken sind fest, damit jeder Tunnel gleich aussieht. */
const zacken = (rx: number, rz: number, n: number): [number, number][] => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * Math.PI * 2, r = 1 + 0.09 * Math.sin(k * 2.4) + 0.05 * Math.cos(k * 5.1);
  return [Math.cos(a) * rx * r, Math.sin(a) * rz * r];
});

/**
 * Liegt auf dem Hausboden, der dafür nicht aufgeschnitten wird: Die Tiefe ist
 * gemalt, ein heller Erdrand vorn und nach hinten versetztes Dunkel.
 */
export const bodenloch: Bauplan = (w) => {
  w.lege(platte(zacken(0.44, 0.35, w.n(22)), 0.006, 0.002), F.erde, [0, 0, 0], { linie: 0.8 });
  w.lege(platte(zacken(0.385, 0.29, w.n(20)), 0.006, 0.002), F.innen, [0, 0.003, -0.02], { linie: 0 });
  w.lege(platte(zacken(0.32, 0.22, w.n(18)), 0.006, 0.002), '#17131b', [0, 0.006, -0.045], { linie: 0 });
  const wege: Haltung[] = [
    { schub: [-0.1, 0, -0.4], dreh: [0, 0.1, 0] },
    { schub: [0.78, 0.035, 0.12], dreh: [0, 1.25, 0.05] },
    { schub: [0.06, 0, 0.4], dreh: [0, -0.16, 0] },
  ];
  wege.forEach((offen, k) => {
    const z = (k - 1) * 0.285, brett = w.gelenk({ ort: [0, 0.03, z], offen, ab: [0.2, 0, 0.35][k]! });
    // Fast bündig, aber nicht ganz gerade: Wer genau hinsieht, bemerkt die losen Bretter.
    const schief = [0.012, -0.02, 0.016][k]!;
    w.lege(quader(1.08, 0.032, 0.268, 0.008), k === 1 ? F.pappeHell : F.holzHell, [0, 0.016, z], { knochen: brett, dreh: [0, schief, 0], linie: 0.8 });
    for (const x of [-0.48, 0.48]) w.lege(walze(0.018, 0.01, 6), F.holzTief, [x, 0.044, z], { knochen: brett, linie: 0 });
    w.lege(quader(0.3, 0.003, 0.012, 0.001), F.holz, [-0.12 + k * 0.17, 0.0472, z + 0.04], { knochen: brett, linie: 0 });
  });
  for (const [x, z, r, ab] of [[-0.6, 0.2, 0.17, 0.4], [-0.66, 0.0, 0.11, 0.5], [-0.5, 0.36, 0.09, 0.55]] as const) {
    const haufen = w.gelenk({ ort: [Math.max(x, -0.52), 0, z], offen: {}, waechst: true, ab });
    w.lege(dreh([[r, 0], [r * 0.88, r * 0.34], [r * 0.52, r * 0.62], [r * 0.12, r * 0.72]], w.n(10)), F.erde, [x, 0, z], { knochen: haufen });
  }
};

/** Oberkante der Wand über dem Hausboden und halbe Wandstärke. */
const WAND = { h: 3, halb: 0.075 } as const;

export const turmseil: Bauplan = (w) => {
  // Beide Enden hängen frei und schwingen um die Wandkrone.
  const innen = w.gelenk({ ort: [0, WAND.h, 0.12], pendelt: 0.035 });
  const aussen = w.gelenk({ ort: [0, WAND.h, -0.12], pendelt: -0.028 });
  const biegung = (p: { y: number; z: number }): readonly [number, number] => [p.z > 0 ? innen : aussen, Math.min(1, Math.max(0, WAND.h - 0.1 - p.y) / 0.6)];
  const d = WAND.halb + 0.055;
  const weg: [number, number, number][] = [
    [0.02, 1.15, d + 0.03], [-0.015, 1.7, d + 0.01], [0.01, 2.3, d], [0, 2.85, d], [0, 3.03, 0.075], [0, 3.05, 0], [0, 3.03, -0.075], [0, 2.85, -d],
    [0.015, 2.2, -d], [-0.02, 1.5, -d - 0.01], [0.015, 0.8, -d - 0.01], [0, -0.17, -d - 0.03],
  ];
  const lagen = w.fein ? 40 : 22;
  w.lege(schlauch(weg, 0.042, w.n(8), lagen), (m) => ((Math.floor((3.2 - m.y) / 0.46) + (m.z > 0 ? 1 : 0)) % 2 ? F.creme : F.blattgruen), [0, 0, 0], { biegung });
  // Knoten alle halbe Meter: Tritte zum Klettern und das Zeichen für „aus Stoff“
  for (const s of [-1, 1]) for (let y = 2.74; y > (s > 0 ? 1.2 : 0); y -= 0.46) {
    w.lege(kugel(0.075, 0.055, 0.07, w.n(9), 4), F.gruenTief, [0, y, s * (d + 0.005)], { biegung });
    w.lege(quader(0.13, 0.03, 0.022, 0.01), F.creme, [0.07, y - 0.05, s * (d + 0.03)], { biegung, dreh: [0, 0, -0.7], linie: 0.7 });
  }
  // Umgeschlagenes Tuch auf der Wandkrone hält das Seil und ist von oben das Erkennungszeichen.
  w.lege(quader(0.34, 0.045, 0.24, 0.018), F.blattgruen, [0, 3.005, 0]);
  for (const s of [-1, 1]) {
    w.lege(quader(0.34, 0.2, 0.03, 0.012), F.blattgruen, [0, 2.84, s * (WAND.halb + 0.02)]);
    w.lege(quader(0.345, 0.045, 0.034, 0.012), F.creme, [0, 2.87, s * (WAND.halb + 0.02)], { linie: 0 });
  }
  w.lege(kugel(0.085, 0.06, 0.095, w.n(12), 6), F.gruenTief, [0, 3.06, 0]);
};

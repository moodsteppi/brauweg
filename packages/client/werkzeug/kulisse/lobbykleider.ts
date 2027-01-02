/** Die drei Lobby-Figuren, die es im Spiel nicht gibt: nackter Bro, Lebkuchen, Weihnachtsmann. Nur für die Bilder der Startseite, nicht wählbar. */
import { Vector3 } from 'three';
import { FIGUREN } from '../../src/schuhkarton/modelle/mensch/figuren';
import { amKopf, amRumpf, anFlosse, BAUCH, fleck, haube, KLUFTEN, schnabel, SEITEN, tafel, type Werkbank } from '../../src/schuhkarton/modelle/mensch/pinguine';

import { farbton } from '../../src/schuhkarton/modelle/mensch/netz';

const ZUCKER = '#fbf7ec', GOLD = '#f5bb35', HOCH = new Vector3(0, 1, 0);

function basis(w: Werkbank): void {
  haube(w, w.bau.farben.haar); schnabel(w, 0.13);
  w.auflage(w.bau.farben.saum, BAUCH, 0.013, 0);
}

/** Zuckerguss: Spiralen auf der Stirn, Wellen an Flossen und Füßen, drei bunte Knöpfe. */
function lebkuchen(w: Werkbank): void {
  const { netz: n, bau } = w, f = bau.farben;
  haube(w, f.haar); schnabel(w, 0.13);
  w.auflage(f.saum, BAUCH, 0.013, 0);
  // Guss als schmales Band entlang einer Linie auf einer Fläche.
  const band = (fl: ReturnType<typeof amKopf>, weg: (u: number) => readonly [number, number], dick: number, teile = 16): void => n.auftrag(fl, [teile, 1], (u, v) => { const [a, b] = weg(u), [c, d] = weg(Math.min(1, u + 0.01)), [e, g] = weg(Math.max(0, u - 0.01)), l = Math.hypot(c - e, d - g) || 1; return [a - ((d - g) / l) * (v - 0.5) * dick, b + ((c - e) / l) * (v - 0.5) * dick]; }, () => ZUCKER);
  const stirn = amKopf(w, 0, 0.8, 0.62, 1.075);
  for (const s of SEITEN) band(stirn, (u) => { const a = u * 7.4, r = 0.23 * (1 - u * 0.78); return [s * (0.27 + Math.cos(a) * r), 0.1 + Math.sin(a) * r]; }, 0.075, 26);
  band(stirn, (u) => [(u - 0.5) * 1.5, -0.24 + Math.cos((u - 0.5) * 9) * 0.05], 0.07, 22);
  for (const [t, c] of [[0.72, '#e23b3b'], [0.5, '#37a84a'], [0.28, '#3a7ee0']] as const) n.kugel(w.rumpf[t > 0.6 ? 2 : 1]!, c, [0, t * bau.rumpf, w.rumpfradius(t) * bau.tiefe + 0.012], [0.027, 0.027, 0.016], [5, 10], { umriss: 0.6 });
  for (const s of ['L', 'R'] as const) { const fl = anFlosse(w, s, 0.004); for (const t of [0.5, 0.74]) n.auftrag(fl, [1, 16], (u, v) => [v * Math.PI * 2, t + Math.sin(v * Math.PI * 8) * 0.035 + (u - 0.5) * 0.075], () => ZUCKER); }
}

/** Roter Mantel mit weißem Pelz, Gürtel, lange Zipfelmütze mit Bommel. */
function weihnacht(w: Werkbank): void {
  const { netz: n, bau } = w, f = bau.farben, [kx, ky, kz] = bau.kopf, rot = f.oben;
  haube(w, rot); schnabel(w, 0.13);
  // Pelzleiste, Gürtel, Schnalle
  w.auflage(ZUCKER, [[-0.19, 0, 0.03], [0.1, 0, 0.042], [0.5, 0, 0.042], [0.95, 0, 0.04]], 0.016, 0.6);
  const guertel = 0.3, r = w.rumpfradius(guertel);
  w.wulst(w.rumpf[1]!, '#3a3641', (a, p) => { p.set(Math.sin(a) * (r + 0.004), guertel * bau.rumpf, Math.cos(a) * (r * bau.tiefe + 0.004)); }, HOCH, 0.03, 0.014, undefined, [22, 5]);
  const vorn = amRumpf(w, guertel, 0, 0.032); tafel(w, vorn, 0.1, 0.088, GOLD); tafel(w, { ort: (a, b) => amRumpf(w, guertel, 0, 0.036).ort(a, b), gewicht: vorn.gewicht }, 0.052, 0.044, '#3a3641');
  for (const s of SEITEN) void s;
  // Mütze: Krempe aus Pelz, darüber der Zipfel, der nach links fällt.
  w.wulst(w.kopf, ZUCKER, (a, p) => { p.set(Math.sin(a) * kx * 1.0, ky * 0.56 + Math.cos(a) * 0.02, Math.cos(a) * kz * 1.0); }, HOCH, 0.05, 0.045, undefined, [22, 7]);
  const ringe = Array.from({ length: 9 }, (_, i) => { const t = i / 8, rr = 0.97 * (1 - t) ** 0.72 + 0.1, x = 0.3 * t * t * 1.05, y = ky * 0.62 + 0.235 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) - Math.max(0, t - 0.55) ** 2 * 0.7; return Array.from({ length: 16 }, (_, j) => { const a = (j / 16) * Math.PI * 2, kipp = t * 1.35; return new Vector3(x + Math.sin(a) * kx * rr * Math.cos(kipp), y + Math.sin(a) * kx * rr * -Math.sin(kipp), Math.cos(a) * kz * rr - 0.01); }); });
  n.ringe(ringe, { farbe: () => farbton(rot), gewicht: () => [[w.kopf, 1]], umriss: 1 });
  void fleck;
  n.kugel(w.kopf, ZUCKER, [0.36, ky * 0.62 + 0.09, 0], [0.052, 0.052, 0.052], [7, 10]);
}
const alle = FIGUREN as unknown as Record<number, (typeof FIGUREN)[5]>, grund = FIGUREN[5], kluften = KLUFTEN as unknown as Record<string, (typeof KLUFTEN)['frack']>;
function neu(nummer: number, kluft: string, farben: Partial<(typeof grund)['farben']>, baue: (w: Werkbank) => void, mehr: object = {}): void { alle[nummer] = { ...grund, kluft: kluft as 'frack', farben: { ...grund.farben, ...farben } }; kluften[kluft] = { seitlich: 0.03, schnabel: 0.13, baue, ...mehr }; }
neu(20, 'basis', { haar: '#333a63', oben: '#333a63', hose: '#333a63' }, basis);
neu(21, 'lebkuchen', { haar: '#c9762c', oben: '#c9762c', hose: '#c9762c' }, lebkuchen);
neu(22, 'weihnacht', { haar: '#cf2a30', oben: '#cf2a30', hose: '#cf2a30', schuh: '#3a3641' }, weihnacht, { flosse: () => [{ farbe: '#cf2a30', bis: 0.62 }, { farbe: ZUCKER, bis: 0.78 }, { farbe: '#cf2a30', bis: 1 }] });

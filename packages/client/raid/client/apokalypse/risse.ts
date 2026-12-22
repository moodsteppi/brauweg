// Rissnetze im Boden als Linienzüge. Dieselben Linien stecken gemalt im Bild boden.webp (Zeile 0) – so wachsen Gras und Löwenzahn genau aus
// den Rissen, die man sieht. Wer hier etwas ändert, muss das Bild neu backen.
/** Feldgröße eines Rissbilds in m; Linien in Feldanteilen −0,5…0,5 (x nach rechts, y nach oben), b = Rissbreite in m */
export const RISS_FELD = 3.2;
export interface Linie { b: number; p: [number, number][] }

const zufall = (saat: number) => { let s = saat; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

/** Riss, der wie Asphalt bricht: kurze gerade Stücke mit Knicken, Äste nach außen dünner */
function ast(z: () => number, aus: Linie[], x: number, y: number, w: number, laenge: number, b: number, tiefe: number) {
  const p: [number, number][] = [[x, y]]; let l = 0, r = w;
  while (l < laenge) {
    const st = 0.018 + z() * 0.045; r += (z() - 0.5) * 1.15; r += (w - r) * 0.35; x += Math.cos(r) * st; y += Math.sin(r) * st; l += st;
    if (Math.max(Math.abs(x), Math.abs(y)) > 0.47) break;
    p.push([x, y]);
    if (tiefe > 0 && z() < 0.17) ast(z, aus, x, y, r + (z() < 0.5 ? -1 : 1) * (0.6 + z() * 0.8), (laenge - l) * (0.35 + z() * 0.4), b * 0.6, tiefe - 1);
  }
  if (p.length > 1) aus.push({ b, p });
}

/** 0 langer Riss mit Ästen, 1 Stern (Frostaufbruch), 2 Netz (Elefantenhaut), 3 Plattenfugen im 40-cm-Raster des Gehwegs */
export const RISSE: Linie[][] = [0, 1, 2, 3].map((nr) => {
  const z = zufall([91, 47, 13, 77][nr]), aus: Linie[] = [];
  if (nr === 0) { ast(z, aus, -0.46, -0.12, 0.25, 1.1, 0.03, 2); ast(z, aus, 0.05, 0.02, 1.9, 0.5, 0.018, 1); }
  if (nr === 1) for (let k = 0; k < 7; k++) ast(z, aus, (z() - 0.5) * 0.04, (z() - 0.5) * 0.04, (k / 7) * 6.283 + z() * 0.5, 0.26 + z() * 0.2, 0.028, 2);
  if (nr === 2) {
    // Zellen: gestörtes Raster, Kanten zwischen Nachbarn, zum Rand hin aufgelöst
    const n = 8, P = Array.from({ length: (n + 1) * (n + 1) }, (_, i) => [((i % (n + 1)) / n - 0.5) * 0.86 + (z() - 0.5) * 0.075, (Math.floor(i / (n + 1)) / n - 0.5) * 0.86 + (z() - 0.5) * 0.075] as [number, number]);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) for (const [di, dj] of [[1, 0], [0, 1]]) {
      if (i + di > n || j + dj > n) continue; const a = P[j * (n + 1) + i], c = P[(j + dj) * (n + 1) + i + di], m: [number, number] = [(a[0] + c[0]) / 2 + (z() - 0.5) * 0.03, (a[1] + c[1]) / 2 + (z() - 0.5) * 0.03];
      if (Math.hypot(m[0] * 1.05, m[1]) > 0.3 + z() * 0.17) continue; aus.push({ b: 0.008 + z() * 0.016, p: [a, m, c] });
    }
  }
  if (nr === 3) for (let k = 0; k < 8; k++) for (const quer of [false, true]) {
    const f = k / 8 - 0.5; let an = -1;
    for (let i = 0; i <= 8; i++) {
      const d = Math.hypot(f, i / 8 - 0.44) * 1.15, da = i < 8 && z() > 0.25 + d * 1.25;
      if (da && an < 0) an = i; if (!da && an >= 0) { const a = an / 8 - 0.5, b = i / 8 - 0.5; aus.push({ b: 0.016 + z() * 0.014, p: quer ? [[a, f], [b, f]] : [[f, a], [f, b]] }); an = -1; }
    }
  }
  return aus;
});

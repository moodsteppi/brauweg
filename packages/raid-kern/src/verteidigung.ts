// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/verteidigung.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 22.12. (Robin: „alle durch eine Tür ist noch etwas komisch, da fehlt ein richtiges System“): ein Versteck hat außer der Tür je nach
// Teamgröße 1–3 Fenster in verschiedenen Wänden. Jeder Eingang hat eigene Haltbarkeit: Zombies verteilen sich darauf, das Team schießt
// durch die Bretter nach draußen und nagelt jeden einzeln zu. Ist ein Fenster aufgebrochen, steigen sie dort ein.
import type { Grundrisse } from './kollision.js';
import type { Modus } from './protokoll.js';

/** Eingang eines Verstecks: Mitte in der Wand, n zeigt nach innen, hb halbe Breite */
export interface Oeffnung { x: number; y: number; nx: number; ny: number; hb: number }
/** Eingang mit Zustand; Nr. 0 ist immer die Tür */
export interface Eingang extends Oeffnung { hp: number; /** letzter Takt, in dem daran gerüttelt wurde */ ruetteln: number }

export const FENSTER_JE: Record<Modus, number> = { solo: 1, duo: 2, trio: 3, squad: 3 };
/** Haltbarkeit eines Fensters ohne Bretter (Laden vor der Scheibe), Fenstermaße: halbe Breite, Brüstung, Sturz über dem Hausboden */
export const FENSTER_HP = 120, FENSTER_HB = 0.55, FENSTER_UNTEN = 0.85, FENSTER_OBEN = 2.05;

interface Haus { ringVon(h: number): ArrayLike<number>; bei(x: number, y: number): number; tuerVon(h: number): { x: number; y: number; nx: number; ny: number }; boden: ArrayLike<number> }

/** Fensterplätze: im selben Raum wie die Tür, innen und außen frei, möglichst weit auseinander und in verschiedenen Wänden.
 *  Nur Plätze, die man von der Haustür aus außen herum zu Fuß erreicht (Hoffenster griff sonst nie jemand an: 14 von 29 genutzt) */
export function fensterFinden(hs: Haus, welt: Grundrisse, haus: number, anzahl: number, hoehe: (x: number, y: number) => number): Oeffnung[] {
  const r = hs.ringVon(haus), n = r.length / 2, tu = hs.tuerVon(haus), z = hs.boden[haus] + 1.3;
  const ix = tu.x + tu.nx * 1.1, iy = tu.y + tu.ny * 1.1;
  const weg = umsHaus(welt, tu.x - tu.nx * 1.1, tu.y - tu.ny * 1.1);
  const plaetze: (Oeffnung & { gut: number })[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, x1 = r[i * 2], y1 = r[i * 2 + 1], ex = r[j * 2] - x1, ey = r[j * 2 + 1] - y1, l = Math.hypot(ex, ey);
    if (l < 2 * (FENSTER_HB + 0.4)) continue;
    const ux = ex / l, uy = ey / l;
    for (let s = FENSTER_HB + 0.4; s <= l - FENSTER_HB - 0.4; s += 0.4) {
      const x = x1 + ux * s, y = y1 + uy * s;
      let nx = -uy, ny = ux;
      if (hs.bei(x + nx * 0.6, y + ny * 0.6) !== haus) { nx = -nx; ny = -ny; }
      const innenX = x + nx * 1.3, innenY = y + ny * 1.3, aussenX = x - nx * 1.3, aussenY = y - ny * 1.3;
      if (hs.bei(innenX, innenY) !== haus || hs.bei(aussenX, aussenY) >= 0 || Math.hypot(x - tu.x, y - tu.y) < 2.4 || Math.hypot(x - tu.x, y - tu.y) > 14 /* sonst läuft man in langen Häusern 40 m */) continue;
      if (Math.abs(hoehe(aussenX, aussenY) - hs.boden[haus]) > 0.9) continue; // Hang oder Treppe davor
      let frei = true;
      for (const q of [-0.35, 0.35]) {
        const px = x + ux * q, py = y + uy * q;
        if (welt.strahl(px - nx * 0.12, py - ny * 0.12, px - nx * 1.5, py - ny * 1.5, z) < 1 || welt.strahl(px + nx * 0.12, py + ny * 0.12, px + nx * 1.3, py + ny * 1.3, z - 0.9) < 1) { frei = false; break; }
      }
      if (!frei || welt.strahl(innenX, innenY, ix, iy, z, -1, true) < 1) continue;
      const lauf = weg(aussenX, aussenY);
      if (lauf > 90) continue;
      plaetze.push({ x, y, nx, ny, hb: FENSTER_HB, gut: lauf < 45 ? 6 : 0 });
    }
  }
  const aus: Oeffnung[] = [], da: { x: number; y: number; nx: number; ny: number }[] = [tu];
  while (aus.length < anzahl) {
    let best: Oeffnung | null = null, bw = -1;
    for (const p of plaetze) {
      let nah = 1e9, wand = 6;
      for (const d of da) { nah = Math.min(nah, Math.hypot(p.x - d.x, p.y - d.y)); if (p.nx * d.nx + p.ny * d.ny > 0.7) wand = 0; }
      if (nah < 2.2) continue;
      const w = Math.min(nah, 10) + wand + p.gut;
      if (w > bw) { bw = w; best = p; }
    }
    if (!best) break;
    const o = { x: best.x, y: best.y, nx: best.nx, ny: best.ny, hb: best.hb }; aus.push(o); da.push(o);
  }
  return aus;
}

/** Laufweite (m) vom Punkt vor der Tür außen herum, 0,5-m-Raster, 50 m Umkreis; Infinity = kommt man nicht hin */
function umsHaus(welt: Grundrisse, sx: number, sy: number) {
  const G = 0.5, N = 200, x0 = sx - (N * G) / 2, y0 = sy - (N * G) / 2, bel = welt.belegung(x0, y0, G, N, N, 0.45);
  const weit = new Int16Array(N * N).fill(-1), schlange = [(N / 2) * N + N / 2];
  weit[schlange[0]] = 0;
  for (let q = 0; q < schlange.length; q++) {
    const c = schlange[q], i = c % N, j = (c - i) / N;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = i + a, y = j + b, d = y * N + x;
      if (x < 0 || y < 0 || x >= N || y >= N || weit[d] >= 0 || bel[d]) continue;
      weit[d] = weit[c] + 1; schlange.push(d);
    }
  }
  return (x: number, y: number) => {
    let best = Infinity;
    for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) { const i = Math.floor((x - x0) / G) + a, j = Math.floor((y - y0) / G) + b; if (i >= 0 && j >= 0 && i < N && j < N && weit[j * N + i] >= 0) best = Math.min(best, weit[j * N + i] * G); }
    return best;
  };
}

const HIMMEL = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
/** „Tür“, „Fenster Süd“ … (Himmelsrichtung, in die der Eingang zeigt) */
export function eingangName(o: { nx: number; ny: number }, nr: number) {
  const w = Math.atan2(-o.nx, -o.ny);
  return `${nr ? 'Fenster' : 'Tür'} ${HIMMEL[(Math.round(w / (Math.PI / 4)) + 8) % 8]}`;
}

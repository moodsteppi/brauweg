/**
 * Wo die Fluchtfilme spielen, wächst nichts im Weg: Der Wald wird gewürfelt (umgebung.ts), bei hoher und niedriger Güte verschieden, und mehr als einmal stand deshalb eine Tanne genau vor der Kamera, oder jemand flog
 * mitten durch eine Krone. Also gehen wir alle Filme einmal ab und merken uns, über welchem Fleck Boden wie tief geschaut und geflogen wird. Was höher würde, bleibt weg.
 */
import { weich, type Stelle } from '../../filmweg';
import { bodenhoehe } from '../umgebung';
import { FLUCHTEN } from './ablauf';
import type { Flucht, Fluchtbild } from './drehbuch';

const FELD = 1.5, TAKT = 0.1, SCHRITT = 1.2;
/** So viel Platz braucht, was fliegt oder läuft, und so viel die Kamera (m). */
const LEIB = 1.6, FLUEGEL = 3, LINSE = 2.2;
/** Darf hier etwas stehen, das so breit (Halbmesser) und so hoch ist? */
export type Schneise = (x: number, z: number, breit: number, hoch: number) => boolean;

/** Wo die Kamera zur Zeit `t` steht; gerechnet wie in sabotagefilm.ts, nur ohne den Blick. */
export function kameraort(f: Flucht, t: number): Stelle {
  const ab = f.schnitte.filter((s) => s <= t).at(-1) ?? 0, bis = f.schnitte.find((s) => s > t) ?? Infinity, st = f.stuetzen.filter((s) => s.t >= ab && s.t < bis), zeit = st.map((s) => s.t);
  const an = (i: 0 | 1 | 2): number => weich(zeit, st.map((s) => s.ort[i]), t);
  return [an(0), an(1), an(2)];
}
/** Alles, was in diesem Bild zu sehen sein soll: der Entkommene, worauf er sitzt und wer mitfliegt. */
function zuSehen({ figur, flitzer, momo, teile }: Fluchtbild): [x: number, y: number, z: number, platz: number][] {
  const l: [number, number, number, number][] = [];
  if (figur) l.push([figur.x, figur.y + 0.8, figur.z, LEIB]);
  if (flitzer) l.push([flitzer.x, flitzer.y + 0.6, flitzer.z, LEIB]);
  if (momo) l.push([momo.x, momo.y + 0.6, momo.z, FLUEGEL]);
  for (const [name, p] of Object.entries(teile)) if (p && /^(gans|flieger|maus|boot|seife|huegel0|laub)/.test(name)) l.push([p.x, p.y + 0.4, p.z, /^(gans|flieger)/.test(name) ? FLUEGEL : LEIB]);
  return l;
}

export function filmschneise(filme: readonly Flucht[] = [...new Set(Object.values(FLUCHTEN))]): Schneise {
  /** Je Feld die geringste Höhe, in der dort jemand schaut, fliegt oder läuft. */
  const tief = new Map<number, number>(), nummer = (i: number, j: number): number => (i + 500) * 1000 + j + 500;
  const merke = (x: number, y: number, z: number, platz: number): void => {
    const a = Math.floor((x - platz) / FELD), b = Math.floor((x + platz) / FELD), c = Math.floor((z - platz) / FELD), d = Math.floor((z + platz) / FELD);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const n = nummer(i, j), war = tief.get(n); if (war === undefined || y < war) tief.set(n, y); }
  };
  for (const f of filme) for (let t = 0; t < f.dauer; t += TAKT) {
    const b = f.bild(t);
    // Die drei aus dem Wildgarten haben ihre eigene Kulisse, weit weg von hier.
    if (b.wild) continue;
    const [x, y, z] = kameraort(f, t);
    merke(x, y - LINSE, z, LINSE);
    for (const [px, py, pz, platz] of zuSehen(b)) {
      merke(px, py - platz, pz, platz);
      const n = Math.ceil(Math.hypot(px - x, pz - z) / SCHRITT);
      for (let i = 1; i < n; i++) { const u = i / n; merke(x + (px - x) * u, y + (py - y) * u - 0.7, z + (pz - z) * u, 0.7); }
    }
  }
  return (x, z, breit, hoch) => {
    const oben = bodenhoehe(x, z) + hoch, r = breit + FELD * 0.5;
    for (let i = Math.floor((x - r) / FELD); i <= Math.floor((x + r) / FELD); i++) for (let j = Math.floor((z - r) / FELD); j <= Math.floor((z + r) / FELD); j++) {
      const y = tief.get(nummer(i, j));
      if (y !== undefined && y < oben && Math.hypot((i + 0.5) * FELD - x, (j + 0.5) * FELD - z) < r) return false;
    }
    return true;
  };
}

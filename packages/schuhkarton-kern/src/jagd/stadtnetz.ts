/**
 * Der Weg aus Tropfstadt hinaus: von jeder Stelle, an der man stehen kann, der kürzeste zum Loch in der Wannenfront. Gebraucht wird er von Bots, die aus Versehen
 * hineingeraten, und vom Test, der sicherstellt, dass niemand darin gefangen ist.
 *
 * Ein enges Raster aus Stellen, dazwischen nur, was ohne Können geht: laufen, eine Stufe hinauf oder hinunter, sich über eine Kante fallen lassen und der Aufzug.
 */
import { flaecheUnter, istFrei, kreisGegen, liegtUeber } from './arena.js';
import { AUFZUG, STADTEBENE, STADTFEST, STADTRAND, imStadt, oertlich, stadtDrin, stadtOrt } from './stadt.js';
import type { DurchgangArt, Flaeche, Lauffigur, Punkt, Punkt3 } from './typen.js';
import { DURCHGANG, MENSCH } from './werte.js';

/** Enger als eine Treppenstufe. */
const RASTER = 0.35;
const BREIT = Math.floor((STADTRAND.x1 - STADTRAND.x0) / RASTER), TIEF = Math.floor((STADTRAND.z1 - STADTRAND.z0) / RASTER);
/** Für Bots gibt es diese Wege nicht: Sie nehmen sie nie, und sie würfeln für sie auch keine Laune, sonst liefe jede Runde mit gleichem Startwert anders als ohne die Stadt. */
export const STADTWEG: ReadonlySet<DurchgangArt> = new Set<DurchgangArt>(['stadtloch', 'stadtaufzug']);

export interface Stelle extends Punkt3 { nr: number; /** Meter bis zum Ausgang; Infinity: Von hier kommt man nicht hinaus. */ weit: number; /** Die nächste Stelle auf dem Weg dorthin; null am Ausgang selbst. */ dann: number | null; /** So geht es weiter. */ art: 'gehen' | 'fallen' | 'aufzug' }
interface Netz { stellen: readonly Stelle[]; zellen: readonly (readonly number[])[] }

const einmal = <T>(f: () => T): (() => T) => { const w: { v?: T } = {}; return () => (w.v ??= f()); };
const mitte = (i: number, von: number): number => von + (i + 0.5) * RASTER;

/** Einmal je Prozess und erst, wenn jemand fragt: In den meisten Runden braucht es niemand. */
export const stadtnetz = einmal((): Netz => {
  const stellen: Stelle[] = [], zellen: number[][] = [], nahe: Flaeche[][] = [];
  for (let i = 0; i < BREIT; i++) for (let j = 0; j < TIEF; j++) {
    const { x, z } = stadtOrt(mitte(i, STADTRAND.x0), 0, mitte(j, STADTRAND.z0)), nah = STADTFEST.filter((f) => kreisGegen(x, z, 2 * RASTER + MENSCH.radius, f) !== null), hier: number[] = [];
    for (const y of [...new Set(nah.filter((f) => liegtUeber(f, x, z)).map((f) => f.y))].sort((a, b) => a - b)) {
      if (y > STADTEBENE + STADTRAND.decke - 0.5 || !istFrei(x, y, z, nah)) continue;
      hier.push(stellen.length);
      stellen.push({ nr: stellen.length, x, y, z, weit: Infinity, dann: null, art: 'gehen' });
    }
    zellen.push(hier); nahe.push(nah);
  }
  // Rückwärts vom Ausgang aus: Wer kommt von wo hierher?
  const herein: { von: number; weit: number; art: Stelle['art'] }[][] = stellen.map(() => []);
  for (let i = 0; i < BREIT; i++) for (let j = 0; j < TIEF; j++) for (const nr of zellen[i * TIEF + j]!) {
    const s = stellen[nr]!, nah = nahe[i * TIEF + j]!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const a = i + dx, b = j + dz;
      if (a < 0 || b < 0 || a >= BREIT || b >= TIEF) continue;
      const da = zellen[a * TIEF + b]!.map((n) => stellen[n]!), eben = da.find((n) => Math.abs(n.y - s.y) <= MENSCH.stufe + 0.01);
      if (eben) { if (istFrei(s.x + (dx * RASTER) / 2, Math.max(s.y, eben.y), s.z + (dz * RASTER) / 2, nah)) herein[eben.nr]!.push({ von: nr, weit: RASTER, art: 'gehen' }); continue; }
      // Dicht an der Wand, von der er kommt, stünde er unten halb in ihr: Beim Fallen trägt es ihn ein, zwei Stellen weiter hinaus.
      for (let n = 1; n <= 3; n++) {
        const c = i + dx * n, d = j + dz * n, px = s.x + dx * n * RASTER, pz = s.z + dz * n * RASTER;
        if (c < 0 || d < 0 || c >= BREIT || d >= TIEF || !istFrei(px, s.y, pz, nahe[c * TIEF + d]!)) break;
        const boden = flaecheUnter(px, pz, s.y, nahe[c * TIEF + d]!), unten = boden && zellen[c * TIEF + d]!.map((m) => stellen[m]!).find((m) => Math.abs(m.y - boden.y) < 0.01);
        if (!unten) continue;
        herein[unten.nr]!.push({ von: nr, weit: n * RASTER + (s.y - unten.y) * 0.4, art: 'fallen' });
        break;
      }
    }
  }
  const nahBei = (p: Punkt3): Stelle => stellen.reduce((beste, s) => (Math.hypot(s.x - p.x, (s.y - p.y) * 4, s.z - p.z) < Math.hypot(beste.x - p.x, (beste.y - p.y) * 4, beste.z - p.z) ? s : beste));
  const unten = nahBei(stadtOrt(AUFZUG.unten.x, AUFZUG.unten.y, AUFZUG.unten.z)), oben = nahBei(stadtOrt(AUFZUG.oben.x, AUFZUG.oben.y, AUFZUG.oben.z)), ausgang = nahBei(stadtDrin);
  herein[oben.nr]!.push({ von: unten.nr, weit: DURCHGANG.dauer.stadtaufzug * MENSCH.tempo, art: 'aufzug' });
  ausgang.weit = 0;
  const offen = [ausgang.nr];
  while (offen.length > 0) {
    // Ein paar tausend Stellen und einmal je Prozess: Dafür genügt die einfachste Schlange.
    let k = 0;
    for (let n = 1; n < offen.length; n++) if (stellen[offen[n]!]!.weit < stellen[offen[k]!]!.weit) k = n;
    const s = stellen[offen.splice(k, 1)[0]!]!;
    for (const h of herein[s.nr]!) {
      const v = stellen[h.von]!, weit = s.weit + h.weit;
      if (weit >= v.weit) continue;
      if (v.weit === Infinity) offen.push(v.nr);
      v.weit = weit; v.dann = s.nr; v.art = h.art;
    }
  }
  return { stellen, zellen };
});

/** Die Stelle, an der jemand steht. */
export function stelleBei(p: Punkt3): Stelle | null {
  const { stellen, zellen } = stadtnetz(), o = oertlich(p), i = Math.floor((o.x - STADTRAND.x0) / RASTER), j = Math.floor((o.z - STADTRAND.z0) / RASTER);
  let beste: Stelle | null = null, wert = Infinity;
  for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) for (const nr of a >= 0 && b >= 0 && a < BREIT && b < TIEF ? zellen[a * TIEF + b]! : []) {
    const s = stellen[nr]!, hoch = Math.abs(s.y - p.y), w = Math.hypot(s.x - p.x, s.z - p.z) + hoch * 2;
    if (hoch < 0.6 && s.weit < Infinity && w < wert) { wert = w; beste = s; }
  }
  return beste;
}

/** Dorthin läuft, wer hinaus will, als Richtung der Länge 1; null: Er fliegt gerade und lenkt nicht. */
export function heimweg(p: Pick<Lauffigur, 'x' | 'y' | 'z' | 'amBoden' | 'absprungY'>): Punkt | null {
  // Wer im Fallen zurücklenkt, zöge sich gleich wieder an der Kante hoch. Über der Absprungstelle lenkt er weiter, sonst käme er mit keinem Satz über eine Theke.
  if (!imStadt(p.y) || (!p.amBoden && p.y < p.absprungY)) return null;
  const { stellen } = stadtnetz(), hier = stelleBei(p);
  if (!hier) return null;
  // Vor dem Aufzug zählt nur, wer gerade darauf zuläuft: Dort entscheidet nicht mehr das Raster.
  const o = oertlich(p), quer = o.x - AUFZUG.x;
  if (Math.abs(o.y - AUFZUG.unten.y) < 0.05 && Math.abs(quer) < 0.6 && o.z > AUFZUG.z && o.z < AUFZUG.unten.z + 0.4) return Math.abs(quer) > 0.3 ? { x: -Math.sign(quer), z: 0 } : { x: 0, z: -1 };
  // Zwei Stellen voraus, solange es eben dahingeht: Sonst zappelte er über das Raster.
  let ziel = hier;
  for (let n = 0; n < 2 && ziel.dann !== null && ziel.art === 'gehen'; n++) ziel = stellen[ziel.dann]!;
  const nach: Punkt = hier.dann === null || ziel.dann === null ? { x: stadtDrin.x, z: stadtDrin.z - 2 } : ziel === hier ? stellen[hier.dann]! : ziel;
  const dx = nach.x - p.x, dz = nach.z - p.z, l = Math.hypot(dx, dz) || 1;
  return { x: dx / l, z: dz / l };
}

/**
 * BroLegends: wer wen sieht (Tom, 08.12.2026: „dass man Vision braucht").
 *
 * Ein Team sieht, was im Umkreis seiner Pinguine, Vasallen, Bauten und Wachposten liegt — und nicht hinter
 * einem Felsen. Wer in einem Busch steht, ist nur zu sehen, wenn ein Gegner (oder dessen Wachposten) im selben
 * Busch steht oder ihm fast auf den Füßen. Bauten und Monster sieht jeder immer.
 *
 * Was ein Team nicht sieht, kann es nicht anvisieren, und die Bühne zeichnet es nicht. Flächenschaden trifft
 * trotzdem: Wer blind in den Busch zappt, erwischt, wer drinsteht.
 *
 * Unsichtbar (Ring der Macht, Schattenschritt; Toms neunte Runde) ist ein Pinguin auch im Freien: Ihn deckt nur
 * ein Wachposten auf, oder wer ihm fast auf den Füßen steht.
 */

import { HINDERNISSE, buschBei } from './karte';
import type { Einheit, Welt } from './welt';

export const SICHTWEITE = { held: 13, vasall: 7, turm: 10.5, nexus: 13, posten: 11 } as const;
/** So nah sieht man auch in einen Busch hinein, ohne drinzustehen. */
const AUF_DEN_FUESSEN = 2.2;

export interface Sichtquelle {
  x: number;
  z: number;
  r: number;
  /** Busch, in dem die Quelle steht (−1 = keiner). */
  busch: number;
  /** Ein Wachposten: Er deckt auch Unsichtbare auf. */
  posten?: boolean;
}

/** Alles, womit ein Team sieht. */
export function sichtquellen(w: Welt, team: number): Sichtquelle[] {
  const q: Sichtquelle[] = [];
  for (const h of w.helden) if (h.team === team && !h.tot) q.push({ x: h.x, z: h.z, r: SICHTWEITE.held, busch: buschBei(h.x, h.z) });
  for (const p of w.posten) if (p.team === team && !p.tot) q.push({ x: p.x, z: p.z, r: SICHTWEITE.posten, busch: buschBei(p.x, p.z), posten: true });
  for (const v of w.vasallen) if (v.team === team && !v.tot) q.push({ x: v.x, z: v.z, r: SICHTWEITE.vasall, busch: -1 });
  for (const t of w.tuerme) if (t.team === team && !t.tot) q.push({ x: t.x, z: t.z, r: SICHTWEITE.turm, busch: -1 });
  const n = w.nexus[team];
  if (n && !n.tot) q.push({ x: n.x, z: n.z, r: SICHTWEITE.nexus, busch: -1 });
  return q;
}

/** Liegt ein Felsen zwischen den beiden Punkten? Die Felsen zählen etwas schmaler: Um die Ecke späht man. */
export function verdeckt(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return false;
  for (const h of HINDERNISSE) {
    const t = ((h.x - ax) * dx + (h.z - az) * dz) / l2;
    if (t <= 0 || t >= 1) continue;
    const px = ax + dx * t - h.x;
    const pz = az + dz * t - h.z;
    const r = h.r * 0.8;
    if (px * px + pz * pz < r * r) return true;
  }
  return false;
}

function siehtPunkt(quellen: readonly Sichtquelle[], x: number, z: number, unsichtbar = false): boolean {
  const busch = buschBei(x, z);
  for (const q of quellen) {
    const d2 = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z);
    if (d2 > q.r * q.r) continue;
    const nah = d2 <= AUF_DEN_FUESSEN * AUF_DEN_FUESSEN;
    if (unsichtbar && !nah && !q.posten) continue;
    if (busch >= 0 && q.busch !== busch && !nah) continue;
    if (!verdeckt(q.x, q.z, x, z)) return true;
  }
  return false;
}

/** Die Sicht beider Teams neu rechnen: Danach steht in `w.gesehen[team]`, welche Gegner dieses Team sieht. */
export function rechneSicht(w: Welt): void {
  for (const team of [0, 1] as const) {
    const quellen = sichtquellen(w, team);
    const s = w.gesehen[team]!;
    s.clear();
    const pruefe = (e: Einheit): void => {
      if (e.team !== team && !e.tot && siehtPunkt(quellen, e.x, e.z, 'unsichtbar' in e && (e as { unsichtbar: number }).unsichtbar > 0)) s.add(e.id);
    };
    for (const h of w.helden) pruefe(h);
    for (const v of w.vasallen) pruefe(v);
    for (const p of w.posten) pruefe(p);
    for (const m of w.mauern) pruefe(m);
  }
}

/** Sieht dieses Team die Einheit? Eigene, Bauten und Monster immer; Gegner nur in Sicht. */
export function sieht(w: Welt, team: number, e: Einheit): boolean {
  if (e.team === team || e.team === 2) return true;
  // Bauten: Nexus 3/4, Türme 10–17.
  if (e.id === 3 || e.id === 4 || (e.id >= 10 && e.id < 18)) return true;
  return w.gesehen[team]!.has(e.id);
}

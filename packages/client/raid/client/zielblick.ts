// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/zielblick.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Fadenkreuz und Schulterkamera (22.12., Tom: „wenn man reinzoomt, hat man ein verschobenes Kreuz“).
// Beim Zielen rückt die Kamera bis 1,15 m zur Seite und nach vorn. Mit gleichem Blickwinkel wanderte das Kreuz dadurch vom Gegner weg –
// auf 8 m um rund 7°. Deshalb hält kreuzHalten() den Punkt unter dem Kreuz fest und dreht den Blick um den Unterschied nach.
import * as THREE from 'three';
import type { Grundrisse } from '../../../raid-kern/src/kollision.ts';
import { SCHUSS_H, schussUrsprung } from '../../../raid-kern/src/kampf.ts';

/** Kameraort (x Ost, y Nord, z Höhe) und Blickrichtung (Länge 1) in Daten-Koordinaten */
export interface Strahl { x: number; y: number; z: number; dx: number; dy: number; dz: number }
export interface Blick { gier: number; neig: number }

/** Kameraort aus Drehpunkt p, Blickrichtung f, Abstand und Höhe cz: sieht auf den Punkt 14 m vor dem Drehpunkt */
export function strahlAus(px: number, py: number, pz: number, fx: number, fy: number, fz: number, abstand: number, cz: number): Strahl {
  const x = px - fx * abstand, y = py - fy * abstand, dx = px + fx * 14 - x, dy = py + fy * 14 - y, dz = pz + fz * 14 - cz, l = Math.hypot(dx, dy, dz) || 1;
  return { x, y, z: cz, dx: dx / l, dy: dy / l, dz: dz / l };
}

/**
 * Nach dem Verschieben der Kamera den Blick so nachdrehen, dass das Kreuz auf demselben Punkt liegt wie vorher.
 * weit: Entfernung dieses Punkts von der alten Kamera. neu: Kamerastrahl mit den neuen Werten und dem aktuellen Blick.
 * Sehr nahe Punkte zählen als 4 m vor der Kamera entfernt, sonst schwenkt das Bild direkt vor einer Wand weit herum.
 */
export function kreuzHalten(alt: Strahl, weit: number, neu: () => Strahl, blick: Blick) {
  const w = Math.max(6, Math.min(90, weit)), zx = alt.x + alt.dx * w, zy = alt.y + alt.dy * w, zz = alt.z + alt.dz * w;
  for (let i = 0; i < 3; i++) { // der Kameraort hängt selbst am Blick, daher in kleinen Schritten
    const s = neu(), ax = zx - s.x, ay = zy - s.y, az = zz - s.z, l = Math.hypot(ax, ay, az);
    if (l < 0.5) return;
    const dg = Math.atan2(ax, ay) - Math.atan2(s.dx, s.dy), dn = Math.asin(s.dz) - Math.asin(az / l);
    blick.gier += Math.atan2(Math.sin(dg), Math.cos(dg));
    blick.neig = Math.max(-0.9, Math.min(1.1, blick.neig + dn));
    if (Math.abs(dg) + Math.abs(dn) < 1e-5) return;
  }
}

/** Höhe des Strahls an der Figur (über ihren Füßen) und Steigung je m waagerecht – so versteht ihn der Server */
export function strahlAnFigur(s: Strahl, x: number, y: number, z: number): { zielA: number; zielS: number } | null {
  const hl = Math.hypot(s.dx, s.dy); if (hl < 0.05) return null;
  const s0 = ((x - s.x) * s.dx + (y - s.y) * s.dy) / hl, zielS = s.dz / hl;
  return { zielA: Math.round((s.z + zielS * s0 - z) * 1000) / 1000, zielS: Math.round(zielS * 1000) / 1000 };
}

/**
 * Kugelbahn von der Waffe zum Punkt unter dem Kreuz. Die Kamera sitzt seitlich neben der Figur; eine Kugel entlang des Blicks flöge
 * parallel am Kreuz vorbei. seite: seitlicher Abstand der Kamera (rechts positiv). ziele: wer im Weg stehen kann.
 */
export function kugelZumKreuz(welt: Grundrisse, hoehe: (x: number, y: number) => number, ich: { x: number; y: number; z: number }, gier: number, seite: number,
  strahl: { zielA: number; zielS: number }, ziele: Iterable<{ x: number; y: number; z?: number }>, team: number) {
  const fx = Math.sin(gier), fy = Math.cos(gier), sx = ich.x + fy * seite, sy = ich.y - fx * seite, hz = ich.z + strahl.zielA, L = 130;
  let D = welt.strahl(sx, sy, sx + fx * L, sy + fy * L, hz, team, false, strahl.zielS * L) * L;
  for (let t = 1, vor = Math.max(0.1, hz - hoehe(sx, sy)); t < D; t++) {
    const u = hz + strahl.zielS * t - hoehe(sx + fx * t, sy + fy * t);
    if (u < 0) { D = t - 1 + vor / (vor - u); break; }
    vor = u;
  }
  for (const z of ziele) {
    const dx = z.x - sx, dy = z.y - sy, vor = dx * fx + dy * fy, h = hz + strahl.zielS * vor - (z.z ?? ich.z);
    if (vor > 1.5 && vor < D && Math.abs(dx * fy - dy * fx) < 0.7 && h > -0.6 && h < 2.6) D = vor;
  }
  D = Math.max(0.3, D);
  const zielSeite = seite < 0 ? -1 : 1, [ox, oy] = schussUrsprung(welt, ich.x, ich.y, ich.z, gier, zielSeite, team), px = sx + fx * D, py = sy + fy * D;
  const weit = Math.hypot(px - ox, py - oy) || 0.01;
  return { zielG: Math.round(Math.atan2(px - ox, py - oy) * 1e4) / 1e4, zielK: Math.round(((strahl.zielA + strahl.zielS * D - SCHUSS_H) / weit) * 1e4) / 1e4, zielSeite, abstand: D };
}

const _p = new THREE.Vector3();
/** Rückstoß und Wackeln kippen nur das Bild, die Kugel fliegt ruhig weiter: so viele Pixel liegt der Zielpunkt gerade neben der Bildmitte */
export function kreuzVersatz(kamera: THREE.PerspectiveCamera, s: Strahl): [number, number] {
  kamera.updateMatrixWorld();
  _p.set(s.x + s.dx * 60, s.z + s.dz * 60, -(s.y + s.dy * 60)).project(kamera);
  return [Math.round(_p.x * innerWidth / 2), Math.round(-_p.y * innerHeight / 2)];
}

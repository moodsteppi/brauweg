/**
 * Gemeinsames Werkzeug der eigenen Welten (Piratenbucht, Bergwerk): Grundriss von
 * Modellen, Drehung zur Front, innen/außen und nächster Fahrbahnrand für Höhenfelder,
 * Rauschen, Pfosten als eine Instanzenschar. Stand vorher nur in der Buchtwelt.
 */

import { useEffect, useMemo, useRef } from 'react';
import { Box3, BoxGeometry, type InstancedMesh, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';

import type { Abtastung, Strecke } from '../strecke';

export interface Fuss {
  breite: number;
  tiefe: number;
}
const HUELLE = new Box3();
const GROESSE = new Vector3();
export function miss(m: Object3D): Fuss {
  HUELLE.setFromObject(m).getSize(GROESSE);
  return { breite: GROESSE.x / GROESSE.y, tiefe: GROESSE.z / GROESSE.y };
}

/** Drehung (Grad) für ein Modell mit Front bei +Z, damit die Front in Richtung (dx, dz) zeigt. */
export const zu = (dx: number, dz: number): number => (Math.atan2(dx, dz) * 180) / Math.PI;

/** Liegt (x, z) innerhalb der Streckenschleife? (Strahltest gegen jede achte Abtastung.) */
export function innenTest(strecke: Strecke): (x: number, z: number) => boolean {
  const p = strecke.proben.filter((_, i) => i % 8 === 0);
  return (x, z) => {
    let drin = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i, i += 1) {
      const a = p[i]!;
      const b = p[j]!;
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) drin = !drin;
    }
    return drin;
  };
}

/** Nächste Abtastung zu (x, z) bis `weit`, über ein Raster aus 16er-Fächern. */
export function naechsteSucher(strecke: Strecke): (x: number, z: number, weit: number) => { q: Abtastung; rand: number } | null {
  const FACH = 16;
  const faecher = new Map<string, Abtastung[]>();
  strecke.proben.forEach((q, i) => {
    if (i % 3 !== 0) return;
    const k = `${Math.floor(q.x / FACH)},${Math.floor(q.z / FACH)}`;
    let f = faecher.get(k);
    if (!f) faecher.set(k, (f = []));
    f.push(q);
  });
  return (x, z, weit) => {
    const r = Math.ceil(weit / FACH);
    const fx = Math.floor(x / FACH);
    const fz = Math.floor(z / FACH);
    let best: Abtastung | null = null;
    let bestD = Infinity;
    for (let i = -r; i <= r; i += 1) {
      for (let j = -r; j <= r; j += 1) {
        const f = faecher.get(`${fx + i},${fz + j}`);
        if (!f) continue;
        for (const q of f) {
          // Der Rand zählt, nicht die Mitte: Eine breite Stelle ist näher als eine schmale gleich weit weg.
          const d = Math.hypot(q.x - x, q.z - z) - q.halb;
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
      }
    }
    return best && bestD < weit ? { q: best, rand: bestD } : null;
  };
}

export function rauschen(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const h = (a: number, b: number) => {
    let t = Math.imul(a, 374761393) + Math.imul(b, 668265263);
    t = Math.imul(t ^ (t >>> 13), 1274126177);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = h(xi, zi) + (h(xi + 1, zi) - h(xi, zi)) * u;
  const b = h(xi, zi + 1) + (h(xi + 1, zi + 1) - h(xi, zi + 1)) * u;
  return a + (b - a) * v;
}
export const fbm = (x: number, z: number): number => rauschen(x, z) * 0.55 + rauschen(x * 2.1 + 17, z * 2.1 - 9) * 0.3 + rauschen(x * 4.3 - 5, z * 4.3 + 31) * 0.15;
export const glatt = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Klotz {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  dreh: number;
}

/** Viele Quader in einer Farbe als eine Instanzenschar (Pfosten, Seile, Balken, Schwellen). */
export function Pfosten({ orte, farbe }: { orte: readonly { x: number; y: number; z: number; sx: number; sy: number; sz: number; dreh: number }[]; farbe: string }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new BoxGeometry(1, 1, 1), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new Matrix4();
    const q = new Quaternion();
    const achse = new Vector3(0, 1, 0);
    orte.forEach((o, i) => {
      q.setFromAxisAngle(achse, o.dreh);
      mat.compose(new Vector3(o.x, o.y, o.z), q, new Vector3(o.sx, o.sy, o.sz));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [orte]);
  if (orte.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, orte.length]} castShadow>
      <meshStandardMaterial color={farbe} roughness={0.9} />
    </instancedMesh>
  );
}

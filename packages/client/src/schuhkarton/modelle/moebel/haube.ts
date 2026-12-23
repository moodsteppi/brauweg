/**
 * Die Decke, die über einem verdeckten Möbel hängt.
 *
 * Sie wird aus dem Möbel selbst errechnet statt je Art gezeichnet: Ein
 * Höhenraster tastet die Oberseite ab, eine gespannte Haut legt sich darüber,
 * und rundum fällt eine Schürze in Falten. So verrät die Decke noch, was unter
 * ihr steht — davon lebt das Verstecken.
 */
import { Vector3, type BufferGeometry } from 'three';

import { deckenton } from './farben';
import { Netz, type Form } from './netz';

/** So weit bleibt der Stoff vom Möbel weg, sonst stechen Kanten durch. */
const LUFT = 0.035;
/** Länger ist die Decke nicht: Ein Tisch verschwindet ganz, ein Schrank nur oben. */
const FALL = 0.72;
/** Höhe, auf der der Saum am Boden aufliegt. */
const BODEN = 0.02;

/** Höchster Punkt des Möbels je Zelle. */
function abtasten(g: BufferGeometry, b: number, t: number, n: number): Float32Array {
  const hoehe = new Float32Array(n * n);
  const p = g.getAttribute('position'), index = g.getIndex()!;
  const a = new Vector3(), c = new Vector3(), d = new Vector3();
  const spalte = (x: number): number => ((x + b / 2) / b) * n - 0.5, zeile = (z: number): number => ((z + t / 2) / t) * n - 0.5;
  for (let k = 0; k < (g.userData.flaeche as number); k += 3) {
    a.fromBufferAttribute(p, index.getX(k)); c.fromBufferAttribute(p, index.getX(k + 1)); d.fromBufferAttribute(p, index.getX(k + 2));
    const [ax, az, cx, cz, dx, dz] = [spalte(a.x), zeile(a.z), spalte(c.x), zeile(c.z), spalte(d.x), zeile(d.z)];
    const flaeche = (cx - ax) * (dz - az) - (dx - ax) * (cz - az);
    if (Math.abs(flaeche) < 1e-6) continue;
    const von = (...w: number[]): number => Math.max(0, Math.floor(Math.min(...w))), bis = (...w: number[]): number => Math.min(n - 1, Math.ceil(Math.max(...w)));
    for (let z = von(az, cz, dz); z <= bis(az, cz, dz); z++) for (let x = von(ax, cx, dx); x <= bis(ax, cx, dx); x++) {
      const v = ((x - ax) * (dz - az) - (dx - ax) * (z - az)) / flaeche, w = ((cx - ax) * (z - az) - (x - ax) * (cz - az)) / flaeche;
      if (v < -0.01 || w < -0.01 || v + w > 1.01) continue;
      const y = a.y + (c.y - a.y) * v + (d.y - a.y) * w;
      if (y > hoehe[z * n + x]!) hoehe[z * n + x] = y;
    }
  }
  return hoehe;
}

export function baueHaube(g: BufferGeometry, masse: readonly [b: number, t: number, h: number], fein: boolean): BufferGeometry {
  // Manche Teile ragen über das Grundmaß (Arme der Pappfigur); maßgeblich ist, was wirklich da ist.
  g.computeBoundingBox();
  const kasten = g.boundingBox!;
  const b = Math.max(masse[0], kasten.max.x * 2, -kasten.min.x * 2) + LUFT * 2, t = Math.max(masse[1], kasten.max.z * 2, -kasten.min.z * 2) + LUFT * 2;
  const feinheit = 48, roh = abtasten(g, b, t, feinheit);
  const [nx, nz] = fein ? [15, 13] : [11, 9] as const;

  // Je Stoffpunkt der höchste Wert seiner Umgebung: Auch dünne Lehnen tragen die Decke.
  const stuetze = new Float32Array(nx * nz), H = new Float32Array(nx * nz);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const mx = (x / (nx - 1)) * (feinheit - 1), mz = (z / (nz - 1)) * (feinheit - 1);
    const rx = (feinheit / nx) * 1.05, rz = (feinheit / nz) * 1.05;
    let hoch = 0;
    for (let j = Math.max(0, Math.ceil(mz - rz)); j <= Math.min(feinheit - 1, mz + rz); j++)
      for (let i = Math.max(0, Math.ceil(mx - rx)); i <= Math.min(feinheit - 1, mx + rx); i++) hoch = Math.max(hoch, roh[j * feinheit + i]!);
    stuetze[z * nx + x] = H[z * nx + x] = Math.max(BODEN, hoch + LUFT);
  }
  // Gespannte Haut: zwischen den Stützen hängt sie leicht durch, am Rand ist sie frei.
  for (let lauf = 0; lauf < 160; lauf++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const o = (i: number, j: number): number => H[Math.min(nz - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))]!;
    const mittel = (o(x - 1, z) + o(x + 1, z) + o(x, z - 1) + o(x, z + 1)) / 4;
    H[z * nx + x] = Math.max(stuetze[z * nx + x]!, mittel - 0.004);
  }

  const p: Vector3[] = [], i: number[] = [];
  const ecke = Math.min(0.09, b * 0.12, t * 0.12);
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const u = (x / (nx - 1)) * 2 - 1, v = (z / (nz - 1)) * 2 - 1, rund = (u * v) ** 8 * ecke;
    p.push(new Vector3((u * b) / 2 - Math.sign(u) * rund, H[z * nx + x]!, (v * t) / 2 - Math.sign(v) * rund));
  }
  for (let z = 0; z + 1 < nz; z++) for (let x = 0; x + 1 < nx; x++) {
    const a = z * nx + x;
    i.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
  }
  const oben = i.length / 3;

  const rand = [
    ...Array.from({ length: nx }, (_, x) => x), ...Array.from({ length: nz - 1 }, (_, z) => (z + 1) * nx + nx - 1),
    ...Array.from({ length: nx - 1 }, (_, x) => nz * nx - 2 - x), ...Array.from({ length: nz - 2 }, (_, z) => (nz - 2 - z) * nx),
  ];
  const n = rand.length, stufen = [0.1, 0.45, 0.76, 0.9, 1];
  let vorher = rand;
  for (const s of stufen) {
    const ring = rand.map((r, k) => {
      const q = p[r]!, voll = Math.min(FALL, q.y - BODEN), rest = Math.min(0.1, FALL - voll);
      // Rundum gerade Zahl von Falten: Jeder zweite Punkt steht vor, jeder zweite zurück.
      const falte = (k % 2 ? 1 : -0.35) * 0.05 * s, weg = 0.012 + 0.05 * s + Math.max(0, falte) + (s > 0.8 ? rest * (s - 0.8) * 5 : 0);
      const aus = new Vector3((q.x / (b / 2)) ** 7, 0, (q.z / (t / 2)) ** 7).normalize();
      return p.push(new Vector3(q.x + aus.x * weg, q.y - voll * s, q.z + aus.z * weg)) - 1;
    });
    ring.forEach((r, k) => {
      const w = (k + 1) % n;
      i.push(vorher[k]!, vorher[w]!, r, vorher[w]!, ring[w]!, r);
    });
    vorher = ring;
  }

  const normalen = p.map(() => new Vector3()), ab = new Vector3(), ac = new Vector3();
  for (let k = 0; k < i.length; k += 3) {
    const kreuz = ab.subVectors(p[i[k + 1]!]!, p[i[k]!]!).cross(ac.subVectors(p[i[k + 2]!]!, p[i[k]!]!));
    for (const e of [i[k]!, i[k + 1]!, i[k + 2]!]) normalen[e]!.add(kreuz);
  }
  normalen.forEach((v) => (v.lengthSq() > 0 ? v.normalize() : v.set(0, 1, 0)));
  const form: Form = { p, n: normalen, i };
  // Knochen 0 trägt die Oberseite, Knochen 1 den Saum, der beim Fallen nachweht.
  const hoch = Math.max(...H);
  const biegung = (q: Vector3): readonly [number, number] => {
    const innen = Math.max(Math.abs(q.x) / (b / 2), Math.abs(q.z) / (t / 2)) <= 1.001;
    return [1, innen ? 0 : Math.min(1, Math.max(0, (hoch - q.y) / Math.min(FALL, hoch)))];
  };
  const band = (stufe: number): string => deckenton(stufe === 3 ? 0.15 : 0.5);
  return new Netz().lege(form, (_, k) => (k < oben ? band(0) : band(Math.floor((k - oben) / (n * 2)))), { biegung }).geometrie(true);
}

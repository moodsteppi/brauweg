/**
 * Die Form des Kopfs: ein breiter, glatter Kieselstein, 7 Einheiten breit.
 *
 * Alles, was auf dem Kopf sitzt (Augen, Mund, Wangen, Tupfen), fragt dieselbe
 * Formel. Deshalb liegt der Mund auch beim Lächeln auf der Haut und verschwindet
 * nicht darin — egal, wie jemand die Maße später ändert.
 *
 * Kopfmaße: Mitte im Ursprung, +z ist vorn (Gesicht), +y oben.
 */
import { Vector3 } from 'three';

import { stufe } from './netz';

export const KOPF = { a: 3.5, b: 2.4, c: 2.65 } as const;

/** Unter 0 innerhalb, über 0 außerhalb. */
export function kopfFeld(x: number, y: number, z: number): number {
  // Schnauze: ein flacher, breiter Hügel — die „Nase“, die im Schlaf am Tisch liegt.
  const huegel = 0.5 * Math.exp(-((x / 1.55) ** 2) - ((y + 0.55) / 0.85) ** 2);
  const zz = z - huegel * stufe(0, 1.4, z) + 0.1 * (y + 0.5);
  // Oben schmaler, unten satter: So liegt der Kiesel, statt zu schweben.
  const xx = x / (1 - 0.055 * (y / KOPF.b) - 0.03 * (y / KOPF.b) ** 2);
  const yy = y < 0 ? y * 1.06 : y;
  const p = 2.35;
  return (
    Math.abs(xx / KOPF.a) ** p + Math.abs(yy / KOPF.b) ** p + Math.abs(zz / KOPF.c) ** p - 1
  );
}

/** Hautpunkt in Richtung `r` vom Kopfmittelpunkt aus. */
export function hautInRichtung(r: Vector3, aus = new Vector3()): Vector3 {
  let innen = 0;
  let aussen = 6;
  for (let i = 0; i < 26; i++) {
    const m = (innen + aussen) / 2;
    if (kopfFeld(r.x * m, r.y * m, r.z * m) < 0) innen = m;
    else aussen = m;
  }
  return aus.copy(r).multiplyScalar(innen);
}

/** Tiefe der Haut (z) an der Vorderseite über der Stelle x, y. */
export function hautVorn(x: number, y: number): number {
  let innen = 0;
  let aussen = 5;
  for (let i = 0; i < 20; i++) {
    const m = (innen + aussen) / 2;
    if (kopfFeld(x, y, m) < 0) innen = m;
    else aussen = m;
  }
  return innen;
}

export function hautNormale(p: Vector3, aus = new Vector3()): Vector3 {
  const e = 0.02;
  return aus
    .set(
      kopfFeld(p.x + e, p.y, p.z) - kopfFeld(p.x - e, p.y, p.z),
      kopfFeld(p.x, p.y + e, p.z) - kopfFeld(p.x, p.y - e, p.z),
      kopfFeld(p.x, p.y, p.z + e) - kopfFeld(p.x, p.y, p.z - e),
    )
    .normalize();
}

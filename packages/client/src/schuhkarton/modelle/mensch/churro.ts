/**
 * Der Churro: eine Teigstange mit Gesicht. Rumpf und Kopf sind EIN Stück, das sich wie ein Schlauch biegt; ein Hals fiele an einer
 * Stange sofort als Bruch auf. Dafür gibt es zum Kopf einen zweiten Knochen, der genau so liegt wie er, nur in den Maßen der Stange.
 *
 * Acht Rippen laufen von unten nach oben, eine davon genau vorn: Sie ist der helle Streifen zwischen den Augen. Die Augen sitzen auf
 * zwei Teigbeulen an den Seiten, deshalb rechnet sein Gesicht auf einer eigenen Fläche und nicht auf dem Ellipsoid der anderen.
 */
import { Color, Matrix4, Vector3 } from 'three';

import type { Koerperbau } from './figuren';
import { farbton, type Gewicht, type Netzbauer } from './netz';
import { klemme, mische, stufe, wuerfel } from './rechnen';

const RIPPEN = 8;
const TEIG = { hell: '#f0c878', ruecken: '#dc9a47', rille: '#9c5a24', streifen: '#ffe2a2', knusprig: '#b36f30', innen: '#8f5526', zucker: '#fffaf0' } as const;
/** Wie tief die Rillen sind, als Anteil des Halbmessers: am Leib, und im Gesicht, damit Nase und Mund nicht hineinfallen. */
const RILLE = { leib: 0.25, gesicht: 0.07 } as const;
/** Die Beulen unter den Augen, in Kopfradien, und ihr Halbmesser in Metern. */
const BEULE = { u: 0.83, v: 0.2, w: 0.34, r: 0.051 } as const;

/** So hoch über der Hüfte liegt in der Ruhelage die Mitte des Kopfes; koerper.ts stellt ihn genauso. */
const kopfhoehe = (bau: Koerperbau): number => bau.rumpf + bau.hals + bau.kopf[1] * 0.92;

/** Punkt auf dem Gesicht, wie `aufKopf` bei den anderen: `u`, `v` in Kopfradien von der Mitte. */
export function aufStange([kx, ky, kz]: Koerperbau['kopf'], u: number, v: number, aus: Vector3, ab = 1): Vector3 {
  const x = u * kx, y = v * ky, s = u < 0 ? -1 : 1, d = Math.hypot(x - s * BEULE.u * kx, y - BEULE.v * ky);
  const rund = Math.sqrt(Math.max(0.02, 1 - u * u)) * kz, beule = d < BEULE.r ? BEULE.w * kz + Math.sqrt(BEULE.r ** 2 - d * d) : 0;
  return aus.set(x * ab, y, Math.max(rund, beule) * ab);
}
/** Wohin die Fläche dort zeigt. */
export function normaleDerStange([kx, ky, kz]: Koerperbau['kopf'], ort: Vector3, aus: Vector3): Vector3 {
  const s = ort.x < 0 ? -1 : 1, dx = ort.x - s * BEULE.u * kx, dy = ort.y - BEULE.v * ky, dz = ort.z - BEULE.w * kz;
  if (Math.hypot(dx, dy) < BEULE.r * 0.97 && Math.hypot(dx, dy, dz) > BEULE.r * 0.9) return aus.set(dx, dy, dz).normalize();
  return aus.set(ort.x / (kx * kx), 0, ort.z / (kz * kz)).normalize();
}

/** Baut die Stange samt Beulen und liefert den Knochen, der mit dem Kopf geht. `leib` ist der Halbmesser entlang des Rumpfs. */
export function baueStange(n: Netzbauer, bau: Koerperbau, rumpf: readonly number[], kopf: number, leib: (t: number) => number, fein: boolean): number {
  const [kx, ky, kz] = bau.kopf, mitte = kopfhoehe(bau), oben = mitte + ky, unten = -bau.boden, spalten = RIPPEN * (fein ? 4 : 2), reihen = fein ? 17 : 11;
  const stange = n.neuerKnochen(new Matrix4().makeTranslation(0, -mitte, 0)), letzte = rumpf.length - 1;
  const gewicht = (y: number): Gewicht => {
    const k = stufe(bau.rumpf * 0.86, bau.rumpf + ky * 0.6, y), g = klemme(y / bau.rumpf, 0, 1) * letzte, i = Math.min(letzte - 1, Math.floor(g));
    return k >= 1 ? [[stange, 1]] : [[rumpf[i]!, (1 - (g - i)) * (1 - k)], [rumpf[i + 1]!, (g - i) * (1 - k)], [stange, k]];
  };
  /** 0 auf dem Rücken einer Rippe, 1 in der Rille. */
  const rille = (w: number): number => 0.5 - 0.5 * Math.cos(RIPPEN * (w - Math.PI / 2));
  /** 1 mitten im Gesicht. */
  const gesicht = (w: number, y: number): number => stufe(0.2, 0.62, Math.sin(w)) * stufe(mitte - 0.145, mitte - 0.09, y) * (1 - stufe(mitte + 0.055, mitte + 0.095, y));
  const punkt = (w: number, y: number, mal: number): Vector3 => {
    const r = mische(leib(klemme(y / bau.rumpf, 0, 1)), kx, stufe(bau.rumpf * 0.9, mitte, y)) * mal * (1 - mische(RILLE.leib, RILLE.gesicht, gesicht(w, y)) * rille(w));
    return new Vector3(Math.cos(w) * r, y, Math.sin(w) * r * mische(bau.tiefe, kz / kx, stufe(bau.rumpf * 0.9, mitte, y)));
  };
  const winkel = (j: number): number => (j / spalten) * Math.PI * 2;
  /** Je Reihe Höhe, Anteil des Halbmessers und wie weit die Rippen überstehen: Beide Enden sind ausgefranst, wie aus der Tülle geschnitten. */
  const zeilen: { y: number; mal: number; zacken: number; innen: number }[] = [
    { y: unten + 0.03, mal: 0.55, zacken: 0, innen: 1 }, { y: unten + 0.004, mal: 0.86, zacken: -0.008, innen: 0.5 }, { y: unten, mal: 0.985, zacken: -0.014, innen: 0 },
    ...Array.from({ length: reihen }, (_, i) => ({ y: mische(unten + 0.02, oben - 0.02, i / (reihen - 1)), mal: 1, zacken: 0, innen: 0 })),
    { y: oben, mal: 0.985, zacken: 0.016, innen: 0 }, { y: oben - 0.004, mal: 0.84, zacken: 0.01, innen: 0.5 }, { y: oben - 0.03, mal: 0.5, zacken: 0, innen: 1 },
  ];
  const farbe = (ring: number, spalte: number): Color => {
    const z = zeilen[ring]!, w = winkel(spalte), r = rille(w), g = gesicht(w, z.y), vorn = Math.sin(w) > 0.98 ? 1 : 0;
    const c = farbton(TEIG.hell).clone().lerp(farbton(TEIG.streifen), vorn);
    if (r <= 0.5) c.lerp(farbton(TEIG.ruecken), r * 2 * (1 - 0.7 * g)); else c.copy(farbton(TEIG.ruecken)).lerp(farbton(TEIG.rille), (r - 0.5) * 2 * (1 - 0.72 * g));
    // An den Enden ist er am längsten im Öl gewesen.
    c.lerp(farbton(TEIG.knusprig), 0.6 * Math.max(1 - stufe(unten, unten + 0.12, z.y), stufe(oben - 0.07, oben, z.y)));
    return c.lerp(farbton(TEIG.innen), z.innen);
  };
  n.ringe(zeilen.map((z) => Array.from({ length: spalten }, (_, j) => { const p = punkt(winkel(j), z.y, z.mal); p.y += z.zacken * (1 - 2 * rille(winkel(j))); return p; })), {
    farbe, gewicht: (ring) => gewicht(zeilen[ring]!.y), umriss: 1,
  }, new Vector3(0, unten + 0.036, 0), new Vector3(0, oben - 0.036, 0));

  for (const s of [1, -1]) n.kugel(kopf, TEIG.hell, [s * BEULE.u * kx, BEULE.v * ky, BEULE.w * kz], [BEULE.r, BEULE.r, BEULE.r], fein ? [8, 12] : [6, 9]);
  // Zuckerkörner auf den Rücken der Rippen, in festem Muster: Aus der Nähe glitzern sie, von weitem sind sie weg.
  if (fein) for (let i = 0; i < 26; i++) {
    const y = mische(0.015, bau.rumpf * 0.9, wuerfel(i * 3 + 1)), w = Math.PI / 2 + Math.floor(wuerfel(i * 3 + 2) * RIPPEN) * (Math.PI / 4) + (wuerfel(i * 3) - 0.5) * 0.34, p = punkt(w, y, 1.004);
    const k = [...gewicht(y)].sort((x, z) => z[1] - x[1])[0]![0], r = mische(0.0045, 0.007, wuerfel(i * 5 + 4));
    n.kugel(k, TEIG.zucker, [p.x, p.y, p.z], [r, r, r], [3, 5], { umriss: 0 });
  }
  return stange;
}

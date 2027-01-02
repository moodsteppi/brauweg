/** Bauteile, aus denen die kleinen Welten hinter Glas bestehen: Rahmen, Gelände, Schichten an der Scheibe, Kristalle, Pilze und Pflanzen. */
import { amBoden, FLECK, lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { kreis, type Zufall } from '../formen';
import { LEISTE, LUFT, PFOSTEN, WANNE, type Quader } from './mass';

export type P3 = readonly [number, number, number];
export const R = Math.PI / 2;
let sparsam = false;
/** Am schwachen Handy bekommt nur Großes einen Umriss aus Tusche: Bei Rundem ist er noch einmal so teuer wie das Ding selbst. Gilt, bis es jemand anders sagt; gebaut wird an einem Stück. */
export function spare(an: boolean): void { sparsam = an; }
/** Umrisse von Blättern liegen mit 0,9 eben auf der Grenze, unter der das Haus sie auf „niedrig“ weglässt (`Bastler.fertig`). */
export const papp = (farbe: string, linie = 1.2, licht?: readonly [number, number]): Anstrich => ({ farbe, muster: 'stift', linie: sparsam && linie < 1.35 ? 0 : linie, ...(licht ? { licht } : {}) });
/** So leuchtet, was im Dunkeln leuchten soll: kräftig auch bei Tag, denn dunkel wird es hier nur durch die Farben ringsum. */
export const LEUCHTET: readonly [number, number] = [0.5, 1], GLIMMT: readonly [number, number] = [0.22, 0.6];
/** An der Ostwand mit dem Gesicht nach Westen: Nach rechts zählt es dann nach Süden. */
export const nachWesten = (x: number, y: number, z: number): ReturnType<typeof lage> => lage(x, y, z, -R);
/** An der Südwand mit dem Gesicht nach Norden. */
export const nachNorden = (x: number, y: number, z: number): ReturnType<typeof lage> => lage(x, y, z, Math.PI);

/**
 * Wanne, vier Pfosten und der Rahmen vom Deckel. Seine Oberkante liegt genau auf der Höhe aus dem Kern: Dort stehen Füße. Die Querleisten bleiben einen Hauch darunter, sonst lägen
 * sie mit dem Rahmen in einer Ebene.
 */
export function rahmen(k: Bastler, q: Quader, a: Anstrich, sockel: Anstrich, quer: number): void {
  const b = q.x1 - q.x0 - 2 * LUFT, t = q.z1 - q.z0 - 2 * LUFT, mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2, oben = q.hoehe - LEISTE, laengs = t > b;
  k.bei(lage(mx, 0, mz), () => {
    k.quader(b, WANNE, t, sockel);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.bei(lage(x * (b - PFOSTEN) / 2, WANNE - 0.02, z * (t - PFOSTEN) / 2), () => k.quader(PFOSTEN, oben - WANNE + 0.04, PFOSTEN, { ...a, linie: 0.9 }));
    for (const s of [-1, 1]) {
      k.bei(lage(s * (b / 2 - 0.11), oben, 0), () => k.quader(0.22, LEISTE, t, a));
      k.bei(lage(0, oben, s * (t / 2 - 0.11)), () => k.quader(b - 0.44, LEISTE - 0.004, 0.22, a));
    }
    for (let i = 1; i <= quer; i++) { const s = i / (quer + 1) - 0.5; k.bei(laengs ? lage(0, oben + 0.02, s * t) : lage(s * b, oben + 0.02, 0), () => k.quader(laengs ? b - 0.44 : 0.14, LEISTE - 0.03, laengs ? 0.14 : t - 0.44, { ...a, linie: 0.9 })); }
  });
}

/** Ein Stück Boden mit Hügeln, unten und an den Seiten zu. `hoch` bekommt den Ort und liefert, wie hoch es dort ist. */
export function gelaende(k: Bastler, q: Omit<Quader, 'hoehe'>, unten: number, hoch: (x: number, z: number) => number, nx: number, nz: number, a: Anstrich, hart = 0.3): void {
  const quer = (z: number): P3[] => [...Array.from({ length: nx + 1 }, (_, i): P3 => { const x = q.x1 + ((q.x0 - q.x1) * i) / nx; return [x, hoch(x, z), z]; }), [q.x0, unten, z], [q.x1, unten, z]];
  const ringe = Array.from({ length: nz + 1 }, (_, j) => quer(q.z0 + ((q.z1 - q.z0) * j) / nz)), 
    // An den Enden fällt jede Stelle senkrecht hinunter. Auf einen Punkt zusammengezogen, legte sich die Stirnseite in sich selbst.
    zu = (r: readonly P3[]): P3[] => r.map(([x, , z]): P3 => [x, unten, z]);
  k.haut([zu(ringe[0]!), ...ringe, zu(ringe.at(-1)!)], a, hart);
}
/** Was man an der Scheibe vom Boden im Anschnitt sieht, Schicht für Schicht. `m` stellt die Zeichenebene, `oben` ist die Kante der obersten. */
export function schichten(k: Bastler, lang: number, unten: number, oben: (u: number) => number, farben: readonly string[], teile: number): void {
  const n = farben.length, y = (u: number, i: number): number => unten + (oben(u) - unten) * (i / n) + (i > 0 && i < n ? ((0.16 * (oben(u) - unten)) / n) * Math.sin(u * 3.1 + i * 2.3) : 0);
  farben.forEach((farbe, i) => k.blatt([...Array.from({ length: teile + 1 }, (_, j): P2 => { const u = (j / teile) * lang; return [u, y(u, i)]; }), ...Array.from({ length: teile + 1 }, (_, j): P2 => { const u = (1 - j / teile) * lang; return [u, y(u, i + 1)]; })], { farbe, muster: 'papier', gross: 1.5 }));
}

/** Ein Büschel Kristalle, das von innen leuchtet, mit seinem Schein am Boden. */
export function kristalle(k: Bastler, x: number, y: number, z: number, hoch: number, farbe: string, hell: string, dreh: number, viele: number, schein = true): void {
  k.bei(lage(x, y, z, dreh), () => {
    for (const [u, v, h, w, kipp] of ([[0, 0, 1, 0.08, 0], [0.17, 0.07, 0.66, -0.42, 0.1], [-0.16, 0.08, 0.54, 0.5, 0.15], [0.05, 0.2, 0.42, -0.1, 0.55], [-0.04, -0.17, 0.5, 0.15, -0.45]] as const).slice(0, viele)) {
      const r = hoch * (0.075 + 0.05 * h), l = hoch * h;
      k.bei(lage(u * hoch, -0.06, v * hoch, 0, kipp, w), () => k.drehkoerper([[r * 0.8, 0], [r, l * 0.7], [0, l]], 5, { ...papp(h > 0.6 ? hell : farbe, 1.2, LEUCHTET) }, 0.97));
    }
    if (schein) k.bei(amBoden(0, 0.05, 0), () => k.fleck(FLECK.schein, hoch * 0.9, hoch * 0.9, farbe, 0.3, 0.6));
  });
}
/** Ein hoher Pilz mit leuchtenden Lamellen unter dem Hut. */
export function riesenpilz(k: Bastler, x: number, y: number, z: number, hoch: number, r: number, farbe: string, licht: string, neigt: number, fein: boolean): void {
  const n = fein ? 11 : 8, kopf: P3 = [neigt * hoch, hoch, neigt * hoch * 0.3];
  k.bei(lage(x, y, z), () => {
    k.schlauch([[0, -0.05, 0], [kopf[0] * 0.25, hoch * 0.4, 0.02], [kopf[0] * 0.75, hoch * 0.8, kopf[2] * 0.6], [kopf[0], hoch, kopf[2]]], (t) => r * (0.27 - 0.13 * t) + 0.02, fein ? 7 : 5, papp('#e9dcc4', 1.2, GLIMMT));
    k.bei(lage(kopf[0], kopf[1], kopf[2], 0, 0, -neigt * 1.6), () => {
      // Die Unterseite ist ein eigener, heller Kegel: Von dort schauen die kleinen Leute hinauf.
      k.drehkoerper([[r * 0.13, -r * 0.1], [r * 0.9, 0.0]], n, { ...papp(licht, 0, LEUCHTET) });
      if (fein) for (let i = 0; i < n; i++) { const w = (i / n) * 2 * Math.PI; k.linie([Math.cos(w) * r * 0.2, -r * 0.115, Math.sin(w) * r * 0.2], [Math.cos(w) * r * 0.86, -0.025, Math.sin(w) * r * 0.86], 1.2, farbe); }
      k.drehkoerper([[r * 0.9, 0], [r, r * 0.14], [r * 0.84, r * 0.44], [r * 0.46, r * 0.68], [0, r * 0.76]], n, papp(farbe, 1.4, GLIMMT));
      for (const [w, a, g] of ([[0.5, 0.52, 0.13], [2.5, 0.6, 0.1], [4.3, 0.45, 0.15], [5.6, 0.72, 0.08]] as const).slice(0, fein ? 4 : 2)) k.bei(lage(Math.sin(w) * r * a, r * (0.79 - a * 0.52), Math.cos(w) * r * a), () => k.kugel(r * g, 5, papp('#fff3cf', 0, LEUCHTET), r * g * 0.6));
    });
  });
}
/** Ein Büschel aus Blättern, die von einer Stelle aus aufsteigen und überhängen, je aus einem Stück Papier. */
export function bueschel(k: Bastler, x: number, y: number, z: number, hoch: number, breit: number, farben: readonly string[], n: number, w: Zufall, aus = 0.45, licht?: readonly [number, number]): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI + w() * 0.8, h = hoch * (0.7 + 0.45 * w()), f = { farbe: farben[i % farben.length]!, muster: 'papier', linie: 0.9, ...(licht ? { licht } : {}) } as Anstrich;
    k.bei(lage(x + Math.sin(a) * breit * 0.5, y - 0.03, z + Math.cos(a) * breit * 0.5, a, aus * (0.5 + w() * 0.8)), () => k.blatt([[-breit * 0.3, 0], [breit * 0.3, 0], [breit * 0.5, h * 0.45], [breit * 0.3, h * 0.8], [0, h], [-breit * 0.3, h * 0.8], [-breit * 0.5, h * 0.45]], f));
  }
}
export function stein(k: Bastler, x: number, y: number, z: number, r: number, farbe: string, fein: boolean, flach = 0.65, dreh = x * 3): void {
  k.bei(lage(x, y + r * flach * 0.45, z, dreh), () => k.kugel(r, fein ? 7 : 5, { farbe, muster: 'papier', linie: fein ? 1.1 : 0 }, r * flach));
}
/** Ein rundlicher Fleck, der auf etwas liegt: Moos, Kies, eine Pfütze. */
export const fladen = (b: number, t: number, n: number, zacken = 0.12, dreh = 0): P2[] => kreis(1, n).map(([a, c], i): P2 => { const g = 1 + zacken * Math.sin(i * 2.4 + dreh); return [(a * b * g) / 2, (c * t * g) / 2]; });

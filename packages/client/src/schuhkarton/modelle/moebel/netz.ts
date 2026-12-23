/**
 * Baut ein Möbel als EINE Geometrie: Farbflächen und Umrisslinie zusammen.
 *
 * Warum die Linie mit hineinkommt: Am Handy sind für das ganze Bild sechzig
 * Zeichenaufrufe erlaubt, und ein eingerichtetes Haus hat über zwanzig Möbel.
 * Eine zweite, aufgeblasene Hülle je Möbel würde den Vorrat allein
 * aufbrauchen. Hier stecken dieselben Ecken ein zweites Mal mit umgekehrtem
 * Umlauf im selben Netz; `stoff.ts` schiebt sie nach außen und färbt sie dunkel.
 *
 * Voraussetzung: Jede Form ist rundum geschlossen und teilt sich ihre Ecken.
 * Doppelte Ecken mit verschiedenen Normalen rissen die Linie dort auf; harte
 * Kanten entstehen deshalb durch schmale Fasen.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Euler,
  Matrix4,
  Quaternion,
  ShapeUtils,
  Vector2,
  Vector3,
} from 'three';

import { farbe } from './farben';

export type Punkt = readonly [x: number, y: number, z: number];
export interface Form {
  p: Vector3[];
  n: Vector3[];
  i: number[];
  /**
   * Sparfassung für niedrige Güte: scharfe Kanten ohne Fase, ein Viertel der
   * Dreiecke. Die Umrisslinie bekommt ein eigenes Netz mit geteilten Ecken,
   * weil sie an den doppelten Ecken der Farbflächen aufrisse.
   */
  knapp?: () => { flaeche: Form; huelle: Form };
}

// ------------------------------------------------------------------ Formen

/** Normalen nach Fläche gewichtet: Große Flächen bleiben flach, schmale Fasen runden nur die Kante. */
function mitNormalen(p: Vector3[], i: number[]): Form {
  const n = p.map(() => new Vector3());
  const ab = new Vector3(), ac = new Vector3(), kreuz = new Vector3();
  let inhalt = 0;
  for (let k = 0; k < i.length; k += 3) {
    const a = p[i[k]!]!, b = p[i[k + 1]!]!, c = p[i[k + 2]!]!;
    kreuz.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
    inhalt += a.dot(kreuz);
    for (const j of [i[k]!, i[k + 1]!, i[k + 2]!]) n[j]!.add(kreuz);
  }
  // Der Umlauf ergibt sich aus dem Rauminhalt; so darf jede Form ihre Ringe in beliebiger Richtung liefern.
  if (inhalt < 0) {
    for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2]!, i[k + 1]!];
    n.forEach((v) => v.negate());
  }
  n.forEach((v) => (v.lengthSq() > 0 ? v.normalize() : v.set(0, 1, 0)));
  return { p, n, i };
}

/** Breitere Fasen prägen die Silhouette (Sofa, Matratze) und bleiben deshalb auch in niedriger Güte. */
const FASE_ENTBEHRLICH = 0.026;

/** Prisma zwischen zwei Umrissen gleicher Eckenzahl; `kappe` zerlegt den Umriss in Dreiecke. */
function kantig(unten: readonly Vector3[], oben: readonly Vector3[], kappe: readonly (readonly [number, number, number])[]): { flaeche: Form; huelle: Form } {
  const n = unten.length, i: number[] = [];
  for (let k = 0; k < n; k++) {
    const w = (k + 1) % n;
    i.push(k, w, k + n, w, w + n, k + n);
  }
  for (const [a, b, c] of kappe) i.push(a, c, b, a + n, b + n, c + n);
  const huelle = mitNormalen([...unten, ...oben], i);
  // Alle Ecken gleich weit hinaus: Die nach Fläche gewichtete Normale kippte an dünnen Platten fast senkrecht.
  const mitte = huelle.p.reduce((s, v) => s.add(v), new Vector3()).divideScalar(2 * n);
  huelle.n = huelle.p.map((v, k) => new Vector3(v.x - mitte.x, 0, v.z - mitte.z).normalize().setY(k < n ? -0.7 : 0.7));
  const p: Vector3[] = [], nn: Vector3[] = [], fi: number[] = [], ab = new Vector3(), ac = new Vector3();
  for (let k = 0; k < huelle.i.length; k += 3) {
    const [a, b, c] = [huelle.p[huelle.i[k]!]!, huelle.p[huelle.i[k + 1]!]!, huelle.p[huelle.i[k + 2]!]!];
    const kreuz = ab.subVectors(b, a).cross(ac.subVectors(c, a)).normalize().clone();
    for (const v of [a, b, c]) { fi.push(p.push(v) - 1); nn.push(kreuz); }
  }
  return { flaeche: { p, n: nn, i: fi }, huelle };
}

/** Quader mit Fase, Unterkante auf y = 0. `oben` verjüngt die Oberseite (Beine). */
export function quader(b: number, h: number, t: number, fase = 0.02, oben = 1): Form {
  const halb = [b / 2, h / 2, t / 2] as const;
  const f = Math.min(fase, ...halb.map((x) => x * 0.95));
  const p: Vector3[] = [], n: Vector3[] = [], i: number[] = [];
  for (let e = 0; e < 8; e++) {
    const s = [e & 1 ? 1 : -1, e & 2 ? 1 : -1, e & 4 ? 1 : -1] as const;
    for (let a = 0; a < 3; a++) {
      const v = new Vector3().fromArray(s.map((x, k) => x * (halb[k]! - (k === a ? 0 : f))));
      if (s[1] > 0) { v.x *= oben; v.z *= oben; }
      v.y += h / 2;
      p.push(v);
      n.push(new Vector3().setComponent(a, s[a]!));
    }
  }
  const mitte = new Vector3(0, h / 2, 0);
  const dreieck = (a: number, c: number, d: number): void => {
    const kreuz = new Vector3().subVectors(p[c]!, p[a]!).cross(new Vector3().subVectors(p[d]!, p[a]!));
    if (kreuz.dot(new Vector3().subVectors(p[a]!, mitte)) < 0) i.push(a, d, c); else i.push(a, c, d);
  };
  const viereck = (a: number, c: number, d: number, e: number): void => { dreieck(a, c, d); dreieck(a, d, e); };
  for (let a = 0; a < 3; a++) {
    const [u, w] = [1 << ((a + 1) % 3), 1 << ((a + 2) % 3)] as const;
    for (const s of [0, 1 << a]) viereck(3 * s + a, 3 * (s | u) + a, 3 * (s | u | w) + a, 3 * (s | w) + a);
    // Kanten entlang der Achse a
    const [au, aw] = [(a + 1) % 3, (a + 2) % 3] as const;
    for (const s of [0, u, w, u | w]) viereck(3 * s + au, 3 * (s | (1 << a)) + au, 3 * (s | (1 << a)) + aw, 3 * s + aw);
  }
  for (let e = 0; e < 8; e++) dreieck(3 * e, 3 * e + 1, 3 * e + 2);
  if (f > FASE_ENTBEHRLICH) return { p, n, i };
  const viereckBei = (y: number, s: number): Vector3[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, z]) => new Vector3(x * halb[0] * s, y, z * halb[2] * s));
  return { p, n, i, knapp: () => kantig(viereckBei(0, 1), viereckBei(h, oben), [[0, 1, 2], [0, 2, 3]]) };
}

/** Geschlossene Fläche aus Ringen gleicher Eckenzahl; beide Enden werden mit einem Pol geschlossen. */
export function ringe(lagen: readonly (readonly Vector3[])[], pole?: readonly [Vector3, Vector3]): Form {
  const n = lagen[0]!.length, p = lagen.flat(), i: number[] = [];
  for (let r = 0; r + 1 < lagen.length; r++) {
    for (let k = 0; k < n; k++) {
      const a = r * n + k, b = r * n + ((k + 1) % n);
      i.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const mitte = (ring: readonly Vector3[]): Vector3 => ring.reduce((s, v) => s.add(v), new Vector3()).divideScalar(n);
  const letzte = (lagen.length - 1) * n;
  const [unten, oben] = pole ?? [mitte(lagen[0]!), mitte(lagen.at(-1)!)];
  const u = p.push(unten.clone()) - 1, o = p.push(oben.clone()) - 1;
  for (let k = 0; k < n; k++) {
    i.push(u, (k + 1) % n, k);
    i.push(o, letzte + k, letzte + ((k + 1) % n));
  }
  return mitNormalen(p, i);
}

/** Drehkörper um die Hochachse aus [Radius, Höhe]-Paaren von unten nach oben. */
export function dreh(profil: readonly (readonly [r: number, y: number])[], ecken: number, streck: readonly [number, number] = [1, 1]): Form {
  const kreis = (r: number, y: number): Vector3[] => Array.from({ length: ecken }, (_, k) => {
    const w = (k / ecken) * Math.PI * 2;
    return new Vector3(Math.sin(w) * r * streck[0], y, Math.cos(w) * r * streck[1]);
  });
  return ringe(profil.map(([r, y]) => kreis(r, y)));
}

/** Zylinder mit gebrochenen Kanten, Unterkante auf y = 0. */
export const walze = (r: number, h: number, ecken: number, rOben = r, fase = Math.min(0.02, h * 0.3, r * 0.3)): Form =>
  dreh([[r - fase, 0], [r, fase], [rOben, h - fase], [rOben - fase, h]], ecken);

/** Ellipsoid um den Ursprung. */
export function kugel(rx: number, ry: number, rz: number, ecken: number, lagen = Math.max(4, Math.round(ecken / 2))): Form {
  const profil = Array.from({ length: lagen - 1 }, (_, k) => {
    const w = ((k + 1) / lagen) * Math.PI;
    return [Math.sin(w), -Math.cos(w) * ry] as const;
  });
  const f = ringe(
    profil.map(([r, y]) => Array.from({ length: ecken }, (_, k) => {
      const w = (k / ecken) * Math.PI * 2;
      return new Vector3(Math.sin(w) * r * rx, y, Math.cos(w) * r * rz);
    })),
    [new Vector3(0, -ry, 0), new Vector3(0, ry, 0)],
  );
  return f;
}

/** Schlauch entlang einer weichen Kurve; `radius` bekommt 0 bis 1 entlang des Wegs. */
export function schlauch(weg: readonly Punkt[], radius: number | ((s: number) => number), ecken: number, lagen: number, geschlossen = false): Form {
  const kurve = new CatmullRomCurve3(weg.map((w) => new Vector3(...w)), geschlossen);
  const r = typeof radius === 'number' ? () => radius : radius;
  const { normals, binormals } = kurve.computeFrenetFrames(lagen, geschlossen);
  const ring = (s: number, k: number): Vector3[] => {
    const m = kurve.getPointAt(s), rr = r(s);
    return Array.from({ length: ecken }, (_, e) => {
      const w = (e / ecken) * Math.PI * 2;
      return m.clone().addScaledVector(normals[k]!, Math.cos(w) * rr).addScaledVector(binormals[k]!, Math.sin(w) * rr);
    });
  };
  return ringe(Array.from({ length: lagen + 1 }, (_, k) => ring(k / lagen, k)));
}

/** Flache Platte aus einem Umriss in der x-z-Ebene, Dicke nach oben. */
export function platte(umriss: readonly (readonly [x: number, z: number])[], h: number, fase = Math.min(0.012, h * 0.35)): Form {
  const punkte = umriss.map(([x, z]) => new Vector2(x, z));
  if (ShapeUtils.area(punkte) < 0) punkte.reverse();
  const n = punkte.length;
  const aussen = punkte.map((q, k) => {
    const v = punkte[(k + n - 1) % n]!, w = punkte[(k + 1) % n]!;
    const a = new Vector2(q.y - v.y, v.x - q.x).normalize(), b = new Vector2(w.y - q.y, q.x - w.x).normalize();
    const s = a.clone().add(b).normalize();
    // Gehrung, begrenzt: An spitzen Ecken liefe der Versatz sonst weit hinaus.
    return s.multiplyScalar(1 / Math.max(0.5, s.dot(a)));
  });
  const p: Vector3[] = [], normalen: Vector3[] = [], i: number[] = [];
  const lage = (y: number, ein: number, ny: number): void => punkte.forEach((q, k) => {
    p.push(new Vector3(q.x - aussen[k]!.x * ein, y, q.y - aussen[k]!.y * ein));
    normalen.push(ny !== 0 ? new Vector3(0, ny, 0) : new Vector3(aussen[k]!.x, 0, aussen[k]!.y).normalize());
  });
  lage(0, fase, -1);
  lage(fase, 0, 0);
  lage(h - fase, 0, 0);
  lage(h, fase, 1);
  for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) {
    const a = r * n + k, b = r * n + ((k + 1) % n);
    i.push(a, a + n, b, b, a + n, b + n);
  }
  const kappe = ShapeUtils.triangulateShape(punkte, []) as [number, number, number][];
  for (const [a, b, c] of kappe) {
    i.push(a, b, c);
    i.push(3 * n + a, 3 * n + c, 3 * n + b);
  }
  return { p, n: normalen, i, knapp: () => kantig(punkte.map((q) => new Vector3(q.x, 0, q.y)), punkte.map((q) => new Vector3(q.x, h, q.y)), kappe) };
}

/** Höhe, auf der Stoff am Boden endet. */
const SAUM = 0.01;

/**
 * Schlägt den Saum eines Tuchs unten schmal nach innen um und richtet ihn für
 * die Umrisslinie waagerecht aus. Bewusst kein durchgehender Boden: Der
 * spannte sich beim hochgezogenen Teppich als schwarzes Segel quer darüber.
 */
export function mitBoden(p: Vector3[], i: number[], saum: readonly number[]): Form {
  const mitte = saum.reduce((s, r) => s.add(p[r]!), new Vector3()).divideScalar(saum.length), n = saum.length;
  const innen = saum.map((r) => { const q = p[r]!.clone(), zur = mitte.clone().sub(q).setY(0); return p.push(q.addScaledVector(zur, Math.min(0.5, 0.09 / zur.length()))) - 1; });
  saum.forEach((r, k) => { const w = (k + 1) % n; i.push(r, saum[w]!, innen[k]!, saum[w]!, innen[w]!, innen[k]!); });
  const f = mitNormalen(p, i);
  for (const r of saum) f.n[r]!.set(p[r]!.x - mitte.x, 0, p[r]!.z - mitte.z).normalize();
  return f;
}

/**
 * Weiche Matte über einem Raster. Der Boden liegt knapp über null und die
 * Normalen am Rand zeigen waagerecht: Sonst verschwände die Umrisslinie im
 * Fußboden, und eine helle Decke hätte auf hellem Holz keinen Rand.
 */
export function matte(xs: readonly number[], zs: readonly number[], hoehe: (x: number, z: number) => number, wohin = (x: number, z: number): [number, number] => [x, z]): Form {
  const p: Vector3[] = [], i: number[] = [], nx = xs.length, nz = zs.length;
  for (const z of zs) for (const x of xs) { const [a, b] = wohin(x, z); p.push(new Vector3(a, hoehe(x, z), b)); }
  for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < nx; j++) {
    const a = k * nx + j;
    i.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1);
  }
  const rand = [
    ...xs.map((_, j) => j), ...zs.slice(1).map((_, k) => (k + 1) * nx + nx - 1),
    ...xs.slice(1).map((_, j) => nz * nx - 2 - j), ...zs.slice(1, -1).map((_, k) => (nz - 2 - k) * nx),
  ];
  const fuss = p.length;
  for (const r of rand) p.push(p[r]!.clone().setY(SAUM));
  rand.forEach((r, k) => {
    const w = (k + 1) % rand.length;
    i.push(r, rand[w]!, fuss + k, rand[w]!, fuss + w, fuss + k);
  });
  return mitBoden(p, i, rand.map((_, k) => fuss + k));
}

/** Umriss eines Rechtecks mit runden Ecken, für `platte`. */
export function rundeck(b: number, t: number, r: number, je = 3): [number, number][] {
  const aus: [number, number][] = [];
  for (let e = 0; e < 4; e++) for (let k = 0; k <= je; k++) {
    const w = ((e + k / je) * Math.PI) / 2, sx = e === 0 || e === 3 ? 1 : -1, sz = e < 2 ? 1 : -1;
    aus.push([sx * (b / 2 - r) + Math.cos(w) * r, sz * (t / 2 - r) + Math.sin(w) * r]);
  }
  return aus;
}
export const oval = (rx: number, rz: number, n: number): [number, number][] =>
  Array.from({ length: n }, (_, k) => [Math.cos((k / n) * Math.PI * 2) * rx, Math.sin((k / n) * Math.PI * 2) * rz]);

// ------------------------------------------------------------------ Sammler

export interface Lage {
  ort?: Punkt;
  /** Euler-Winkel in Bogenmaß, gedreht wird um den Ursprung der Form. */
  dreh?: Punkt;
  knochen?: number;
  /** Zweiter Knochen und sein Anteil je Ecke, in den Maßen des Möbels. */
  biegung?: (p: Vector3) => readonly [knochen: number, anteil: number];
  /** Stärke der Umrisslinie; 0 für aufgemalte Kleinigkeiten. */
  linie?: number;
  /** Eigenlicht 0 bis 1. */
  licht?: number;
}

export class Netz {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly c: number[] = [];
  private readonly art: number[] = [];
  private readonly ki: number[] = [];
  private readonly kw: number[] = [];
  private readonly flaeche: number[] = [];
  private readonly huelle: number[] = [];

  /** Farbe als Text oder je Dreieck nach dessen Schwerpunkt in den Maßen der FORM (Streifen, Muster). */
  lege(form: Form, ton: string | ((mitte: Vector3, dreieck: number) => string), { ort = [0, 0, 0], dreh: d = [0, 0, 0], knochen = 0, biegung, linie = 1, licht = 0 }: Lage = {}, huelle = form): this {
    const q = new Quaternion().setFromEuler(new Euler(...d));
    const m = new Matrix4().compose(new Vector3(...ort), q, new Vector3(1, 1, 1));
    let p: Vector3[] = [], n: Vector3[] = [];
    const nimm = (f: Form): void => { p = f.p.map((v) => v.clone().applyMatrix4(m)); n = f.n.map((v) => v.clone().applyQuaternion(q)); };
    nimm(form);
    const ecke = (k: number, c: Color, l: number, e: number): number => {
      this.p.push(p[k]!.x, p[k]!.y, p[k]!.z);
      this.n.push(n[k]!.x, n[k]!.y, n[k]!.z);
      this.c.push(c.r, c.g, c.b);
      this.art.push(l, e);
      const [zweiter, anteil] = biegung?.(p[k]!) ?? [0, 0];
      this.ki.push(knochen, zweiter, 0, 0);
      this.kw.push(1 - anteil, anteil, 0, 0);
      return this.p.length / 3 - 1;
    };
    if (typeof ton === 'string') {
      const basis = this.p.length / 3, c = farbe(ton);
      p.forEach((_, k) => ecke(k, c, 0, licht));
      for (const k of form.i) this.flaeche.push(basis + k);
    } else {
      // Farbgrenzen brauchen eigene Ecken; Ecken gleicher Farbe werden trotzdem geteilt.
      const da = new Map<string, number>(), s = new Vector3();
      for (let k = 0; k < form.i.length; k += 3) {
        const drei = [form.i[k]!, form.i[k + 1]!, form.i[k + 2]!];
        s.set(0, 0, 0);
        for (const e of drei) s.add(form.p[e]!);
        const t = ton(s.divideScalar(3), k / 3);
        for (const e of drei) {
          const schluessel = `${e}${t}`;
          let nr = da.get(schluessel);
          if (nr === undefined) da.set(schluessel, (nr = ecke(e, farbe(t), 0, licht)));
          this.flaeche.push(nr);
        }
      }
    }
    if (linie > 0) {
      nimm(huelle);
      const basis = this.p.length / 3, c = farbe('#2d2a32');
      p.forEach((_, k) => ecke(k, c, linie, 0));
      for (let k = 0; k < huelle.i.length; k += 3) this.huelle.push(basis + huelle.i[k]!, basis + huelle.i[k + 2]!, basis + huelle.i[k + 1]!);
    }
    return this;
  }

  geometrie(gelenkig: boolean): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('aLinie', new BufferAttribute(new Float32Array(this.art), 2));
    if (gelenkig) {
      g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(this.ki), 4));
      g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.kw), 4));
    }
    g.setIndex([...this.flaeche, ...this.huelle]);
    // So viele Einträge des Index sind Farbfläche; der Rest ist Umrisslinie.
    g.userData.flaeche = this.flaeche.length;
    return g;
  }
}

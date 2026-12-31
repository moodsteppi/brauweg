/**
 * Geometrie entlang der Strecke: Bänder (Fahrbahn, Randsteine, Grasstreifen)
 * und senkrechte Wände (Unterbau, Tunnel, Zinnen) — mit Höhe und
 * Querneigung jeder Abtastung (Strecke 2.0).
 *
 * Gebaut wird nur, wo `nimm` für BEIDE Enden eines Stücks ja sagt; so
 * entstehen aus einer Linie getrennte Stücke (nur die Tunnel, nur die
 * Mauerkrone …), ohne die Abtastung zu zerschneiden.
 */

import { BufferAttribute, BufferGeometry } from 'three';

import type { Abtastung } from '../strecke';

export interface Linie {
  proben: readonly Abtastung[];
  /** Geschlossen (Hauptstrecke) oder offen (Nebenweg). */
  ring: boolean;
  laenge: number;
}

/** Höhe eines Punkts quer zur Mitte, mit Querneigung. */
export function hoeheBei(q: Abtastung, quer: number): number {
  return q.y - q.neigung * quer;
}

interface Bandwahl {
  /** Abstände zur Mitte, links (innen) und rechts (außen) der Fläche, je Abtastung. */
  von: (q: Abtastung) => number;
  bis: (q: Abtastung) => number;
  /** Zusätzliche Höhe über der Fahrbahn. */
  heben?: number;
  /** Welche Abtastungen dazugehören. */
  nimm: (q: Abtastung) => boolean;
  /** Bildmaßstab: so viele Einheiten quer und längs je Kachel. */
  uvQuer: number;
  uvLaengs: number;
}

function fertig(ort: number[], uv: number[], index: number[]): BufferGeometry {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(ort), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Ein waagerechtes Band (Fahrbahn, Rand, Grasstreifen). Zeigt nach oben. */
export function band(linie: Linie, w: Bandwahl): BufferGeometry {
  const p = linie.proben;
  const n = p.length;
  const ort: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const glieder = linie.ring ? n : n - 1;
  for (let i = 0; i < glieder; i += 1) {
    const a = p[i]!;
    const b = p[(i + 1) % n]!;
    // Nur der Anfang zählt: So schließen zwei Abschnitte lückenlos aneinander.
    if (!w.nimm(a)) continue;
    const sb = i + 1 === n ? linie.laenge : b.s;
    const basis = ort.length / 3;
    for (const [q, s] of [
      [a, a.s],
      [b, sb],
    ] as const) {
      const nx = -q.tz;
      const nz = q.tx;
      const v = w.von(q);
      const z = w.bis(q);
      const h = w.heben ?? 0;
      ort.push(q.x + nx * v, hoeheBei(q, v) + h, q.z + nz * v, q.x + nx * z, hoeheBei(q, z) + h, q.z + nz * z);
      uv.push(v / w.uvQuer, s / w.uvLaengs, z / w.uvQuer, s / w.uvLaengs);
    }
    // Von oben gesehen gegen den Uhrzeiger, sonst zeigt die Fläche nach unten.
    const flip = w.bis(a) < w.von(a);
    if (!flip) index.push(basis, basis + 1, basis + 2, basis + 1, basis + 3, basis + 2);
    else index.push(basis, basis + 2, basis + 1, basis + 1, basis + 2, basis + 3);
  }
  return fertig(ort, uv, index);
}

interface Wandwahl {
  /** Abstand zur Mitte, an dem die Wand steht. */
  quer: (q: Abtastung) => number;
  /** Unter- und Oberkante (Welthöhe) je Abtastung. */
  unten: (q: Abtastung) => number;
  oben: (q: Abtastung) => number;
  nimm: (q: Abtastung) => boolean;
  uvLaengs: number;
  uvHoch: number;
  /** Zeigt die Wand zur Mitte hin (Tunnel innen) statt nach außen (Unterbau)? */
  nachInnen?: boolean;
}

/** Eine senkrechte Wand entlang der Linie. */
export function wand(linie: Linie, w: Wandwahl): BufferGeometry {
  const p = linie.proben;
  const n = p.length;
  const ort: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const glieder = linie.ring ? n : n - 1;
  for (let i = 0; i < glieder; i += 1) {
    const a = p[i]!;
    const b = p[(i + 1) % n]!;
    // Nur der Anfang zählt: So schließen zwei Abschnitte lückenlos aneinander.
    if (!w.nimm(a)) continue;
    const sb = i + 1 === n ? linie.laenge : b.s;
    const basis = ort.length / 3;
    for (const [q, s] of [
      [a, a.s],
      [b, sb],
    ] as const) {
      const qq = w.quer(q);
      const x = q.x - q.tz * qq;
      const z = q.z + q.tx * qq;
      const u = w.unten(q);
      const o = w.oben(q);
      ort.push(x, u, z, x, o, z);
      uv.push(s / w.uvLaengs, u / w.uvHoch, s / w.uvLaengs, o / w.uvHoch);
    }
    // Die Seite (rechts/links der Mitte) und ob nach innen oder außen bestimmen die Drehrichtung.
    const rechts = w.quer(a) > 0;
    const aussen = !w.nachInnen;
    if (rechts === aussen) index.push(basis, basis + 2, basis + 1, basis + 1, basis + 2, basis + 3);
    else index.push(basis, basis + 1, basis + 2, basis + 1, basis + 3, basis + 2);
  }
  return fertig(ort, uv, index);
}

/** Punkte in gleichen Abständen entlang der Linie, wo `nimm` gilt (Pfeiler, Zinnen, Fackeln). */
export function reihe(linie: Linie, abstand: number, nimm: (q: Abtastung) => boolean, versatz = 0): Abtastung[] {
  const out: Abtastung[] = [];
  let naechster = versatz;
  for (const q of linie.proben) {
    if (q.s < naechster) continue;
    naechster = q.s + abstand;
    if (nimm(q)) out.push(q);
  }
  return out;
}

/**
 * Ein Satteldach entlang der Linie: Traufe bei ±breite auf Höhe `unten`, First in der Mitte um breite·neigung
 * höher, an Anfang und Ende ein Giebeldreieck. Beidseitig zu zeichnen (die Wicklung ist nicht ausgerichtet).
 */
export function satteldach(
  linie: Linie,
  w: { nimm: (q: Abtastung) => boolean; breite: (q: Abtastung) => number; unten: (q: Abtastung) => number; neigung: number; uv: number },
): BufferGeometry {
  const p = linie.proben;
  const n = p.length;
  const ort: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const glieder = linie.ring ? n : n - 1;
  const punkt = (q: Abtastung, quer: number, y: number) => [q.x - q.tz * quer, y, q.z + q.tx * quer] as const;
  const giebel = (q: Abtastung) => {
    const b = w.breite(q);
    const u = w.unten(q);
    const basis = ort.length / 3;
    ort.push(...punkt(q, -b, u), ...punkt(q, 0, u + b * w.neigung), ...punkt(q, b, u));
    uv.push(-b / w.uv, 0, 0, (b * w.neigung) / w.uv, b / w.uv, 0);
    index.push(basis, basis + 1, basis + 2);
  };
  for (let i = 0; i < glieder; i += 1) {
    const vor = p[(i - 1 + n) % n]!;
    const a = p[i]!;
    const b = p[(i + 1) % n]!;
    if (!w.nimm(a)) continue;
    if (!w.nimm(vor) || (!linie.ring && i === 0)) giebel(a);
    const sb = i + 1 === n ? linie.laenge : b.s;
    for (const seite of [-1, 1]) {
      const basis = ort.length / 3;
      for (const [q, s] of [
        [a, a.s],
        [b, sb],
      ] as const) {
        const br = w.breite(q);
        const u = w.unten(q);
        ort.push(...punkt(q, seite * br, u), ...punkt(q, 0, u + br * w.neigung));
        // Längs die Bahnlänge, quer die Dachschräge — die Ziegelreihen laufen parallel zum First.
        uv.push(s / w.uv, 0, s / w.uv, Math.hypot(br, br * w.neigung) / w.uv);
      }
      index.push(basis, basis + 1, basis + 2, basis + 1, basis + 3, basis + 2);
    }
    if (!w.nimm(b) || (!linie.ring && i + 1 === n - 1)) giebel(b);
  }
  return fertig(ort, uv, index);
}

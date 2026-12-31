/**
 * Baut ALLE Teile des Aliens in EINE Geometrie mit Knochengewichten.
 *
 * Warum so: Kopf, Lider, Pupillen, Mund, Fühler, Arme und sechs Finger wären
 * als einzelne Netze rund vierzig Zeichenaufrufe, mit Umriss doppelt so viele
 * — am Handy sind für das ganze Bild sechzig erlaubt. So sind es zwei: einmal
 * Farbe, einmal Umrisslinie.
 *
 * Jeder Knochen bekommt seine eigene Bindelage. Starre Teile (Kopf, Lid)
 * stehen einfach in den Maßen ihres Knochens und haben die Einheitslage;
 * Schläuche liegen in der Ruhelage gestreckt entlang +y.
 */
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Quaternion,
  Vector3,
  type Color,
  type Object3D,
} from 'three';

export interface Gewicht {
  /** Bis zu vier Knochen mit ihren Anteilen (Summe 1). */
  knochen: readonly number[];
  anteil: readonly number[];
}

export interface TeilAngaben {
  farbe: (p: Vector3, ring: number, spalte: number) => Color;
  gewicht: (ring: number, spalte: number) => Gewicht;
  /** Stärke der Umrisslinie, 0 = keine. */
  umriss?: number;
  /** Eigenlicht 0..1: damit der Blick auch nachts lesbar bleibt. */
  eigenlicht?: number;
  /** Anteil der Stimmungsfarbe 0..1 (Fühlerknospen). */
  stimmung?: number;
  /** Offene Fläche (Scheibe): Normalen sollen in diese Richtung zeigen. */
  aussen?: Vector3;
  /**
   * Zeichen auf dem Boden (Handschatten, Druckwelle): Art und Deckkraft je Ecke.
   * Ein solches Teil steht nur in der Umriss-Geometrie, siehe `umrissGeometrie`.
   */
  zeichen?: (ring: number) => readonly [art: number, deckung: number];
}

export class Netzbauer {
  readonly knochen: Bone[] = [];
  readonly bindelagen: Matrix4[] = [];
  private readonly lage: number[] = [];
  private readonly normale: number[] = [];
  private readonly farben: number[] = [];
  private readonly licht: number[] = [];
  private readonly umriss: number[] = [];
  private readonly knochenIndex: number[] = [];
  private readonly knochenAnteil: number[] = [];
  private readonly index: number[] = [];
  private readonly umrissIndex: number[] = [];
  private readonly zeichen: number[] = [];
  private hatZeichen = false;

  neuerKnochen(eltern: Object3D, bindelage = new Matrix4()): { knochen: Bone; nummer: number } {
    const knochen = new Bone();
    // Alle Lagen werden je Bild von Hand gerechnet; three soll sie nicht aus
    // position/quaternion/scale überschreiben.
    knochen.matrixAutoUpdate = false;
    eltern.add(knochen);
    this.knochen.push(knochen);
    this.bindelagen.push(bindelage);
    return { knochen, nummer: this.knochen.length - 1 };
  }

  /**
   * Fläche aus Ringen. `geschlossen` verbindet letzte und erste Spalte ohne
   * doppelte Naht-Ecken (sonst risse die Umrisslinie dort auf); die Pole sind
   * je EINE Ecke, damit ihre Normale stimmt.
   */
  teil(
    ringe: readonly (readonly Vector3[])[],
    angaben: TeilAngaben,
    { geschlossen = true, anfang, ende }: { geschlossen?: boolean; anfang?: Vector3; ende?: Vector3 } = {},
  ): void {
    const basis = this.lage.length / 3;
    const ecken: Vector3[] = [];
    const herkunft: [number, number][] = [];
    ringe.forEach((ring, i) =>
      ring.forEach((p, j) => {
        ecken.push(p);
        herkunft.push([i, j]);
      }),
    );
    const n = ringe[0]!.length;
    const dreiecke: number[] = [];
    const spalten = geschlossen ? n : n - 1;
    for (let i = 0; i + 1 < ringe.length; i++) {
      for (let j = 0; j < spalten; j++) {
        const a = i * n + j;
        const b = i * n + ((j + 1) % n);
        dreiecke.push(a, b, a + n, b, b + n, a + n);
      }
    }
    if (anfang) {
      const pol = ecken.push(anfang) - 1;
      herkunft.push([0, 0]);
      for (let j = 0; j < spalten; j++) dreiecke.push(pol, (j + 1) % n, j);
    }
    if (ende) {
      const pol = ecken.push(ende) - 1;
      const r = (ringe.length - 1) * n;
      herkunft.push([ringe.length - 1, 0]);
      for (let j = 0; j < spalten; j++) dreiecke.push(pol, r + j, r + ((j + 1) % n));
    }

    const normalen = ecken.map(() => new Vector3());
    const mitte = new Vector3();
    ecken.forEach((p) => mitte.add(p));
    mitte.multiplyScalar(1 / ecken.length);
    const ab = new Vector3();
    const ac = new Vector3();
    for (let k = 0; k < dreiecke.length; k += 3) {
      const [a, b, c] = [dreiecke[k]!, dreiecke[k + 1]!, dreiecke[k + 2]!];
      ab.subVectors(ecken[b]!, ecken[a]!);
      ac.subVectors(ecken[c]!, ecken[a]!);
      ab.cross(ac);
      normalen[a]!.add(ab);
      normalen[b]!.add(ab);
      normalen[c]!.add(ab);
    }
    // Drehsinn nicht je Form von Hand pflegen: Zeigt die Mehrheit nach innen,
    // wird alles gewendet.
    let richtung = 0;
    normalen.forEach((nn, k) => {
      nn.normalize();
      richtung += angaben.aussen ? nn.dot(angaben.aussen) : nn.dot(ab.subVectors(ecken[k]!, mitte));
    });
    const wenden = richtung < 0;

    ecken.forEach((p, k) => {
      const [ring, spalte] = herkunft[k]!;
      const nn = normalen[k]!;
      if (wenden) nn.negate();
      this.lage.push(p.x, p.y, p.z);
      this.normale.push(nn.x, nn.y, nn.z);
      const f = angaben.farbe(p, ring, spalte);
      this.farben.push(f.r, f.g, f.b);
      this.licht.push(angaben.eigenlicht ?? 0, angaben.stimmung ?? 0);
      this.umriss.push(angaben.umriss ?? 1);
      this.zeichen.push(...(angaben.zeichen?.(ring) ?? [0, 0]));
      const g = angaben.gewicht(ring, spalte);
      for (let q = 0; q < 4; q++) {
        this.knochenIndex.push(g.knochen[q] ?? 0);
        this.knochenAnteil.push(g.anteil[q] ?? 0);
      }
    });
    for (let k = 0; k < dreiecke.length; k += 3) {
      const [a, b, c] = [dreiecke[k]!, dreiecke[k + 1]!, dreiecke[k + 2]!];
      const ecke = [basis + a, basis + (wenden ? c : b), basis + (wenden ? b : c)] as const;
      if (!angaben.zeichen) this.index.push(...ecke);
      if (angaben.zeichen || (angaben.umriss ?? 1) > 0) this.umrissIndex.push(...ecke);
    }
    if (angaben.zeichen) this.hatZeichen = true;
  }

  /** Kugel oder Ellipsoid, starr an einem Knochen. */
  kugel(
    nummer: number,
    mitte: Vector3,
    radien: Vector3,
    [ringe, spalten]: readonly [number, number],
    angaben: Omit<TeilAngaben, 'gewicht'>,
  ): void {
    const netz: Vector3[][] = [];
    for (let i = 1; i < ringe; i++) {
      const w = (i / ringe) * Math.PI;
      netz.push(
        Array.from({ length: spalten }, (_, j) => {
          const a = (j / spalten) * Math.PI * 2;
          return new Vector3(Math.sin(w) * Math.cos(a), Math.cos(w), Math.sin(w) * Math.sin(a))
            .multiply(radien)
            .add(mitte);
        }),
      );
    }
    this.teil(
      netz,
      { ...angaben, gewicht: () => starr(nummer) },
      {
        anfang: new Vector3(mitte.x, mitte.y + radien.y, mitte.z),
        ende: new Vector3(mitte.x, mitte.y - radien.y, mitte.z),
      },
    );
  }

  /** Wie viele Ecken bis hierher in den beiden Dreieckslisten stehen; so lässt sich später nur der Anfang zeichnen. */
  get bisher(): { haut: number; umriss: number } { return { haut: this.index.length, umriss: this.umrissIndex.length }; }

  fertig(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.lage), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normale), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.farben), 3));
    g.setAttribute('aLicht', new BufferAttribute(new Float32Array(this.licht), 2));
    g.setAttribute('aUmriss', new BufferAttribute(new Float32Array(this.umriss), 1));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.knochenIndex), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.knochenAnteil), 4));
    if (this.hatZeichen) g.setAttribute('aZeichen', new BufferAttribute(new Float32Array(this.zeichen), 2));
    g.setIndex(this.index);
    return g;
  }

  /**
   * Dieselben Ecken, aber nur die Flächen, die der Umriss braucht, und dazu die
   * Zeichen auf dem Boden. So kosten Handschatten und Druckwelle keinen eigenen
   * Zeichenaufruf, und Pupillen, Wangen und Tupfen (Umriss 0) werden nicht
   * unsichtbar ein zweites Mal gezeichnet.
   */
  umrissGeometrie(g: BufferGeometry): BufferGeometry {
    const u = new BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) u.setAttribute(name, a);
    u.setIndex(this.umrissIndex);
    return u;
  }
}

export function starr(nummer: number): Gewicht {
  return { knochen: [nummer], anteil: [1] };
}

export interface SchlauchAngaben {
  /** Zahl der Knochen entlang des Schlauchs. */
  gelenke: number;
  /** Ringe zwischen Anfang und Ende. */
  ringe: number;
  spalten: number;
  /** Länge in der Ruhelage — ungefähr die spätere, sonst staucht die Kappe. */
  laenge: number;
  radius: (t: number) => number;
  farbe: (t: number) => Color;
  umriss?: number;
  /** Breiter als tief: Halbmesser quer und längs zur Querachse, mal `radius`. */
  oval?: readonly [quer: number, tief: number];
  /** Wie rund die Kappe am Anfang ist: 1 = halbe Kugel, 0 = platt. */
  kappe?: number;
}

/** Abstand der zwei Ringe an einer Farbgrenze, als Anteil der Länge. */
const NAHT = 0.004;
/** Gleichmäßig verteilt, dazu zwei dicht beieinander, wo die Farbe wechselt: Sonst verliefe Ringelwolle wie nasse Tusche. */
function ringstellen(a: SchlauchAngaben): number[] {
  const naehte: number[] = [], fein = 250;
  for (let i = 1; i <= fein; i++) if (!a.farbe(i / fein).equals(a.farbe((i - 1) / fein))) naehte.push((i - 0.5) / fein);
  const stellen = Array.from({ length: a.ringe + 1 }, (_, i) => i / a.ringe).filter((t) => t === 0 || t === 1 || naehte.every((n) => Math.abs(t - n) > 0.4 / a.ringe));
  return [...stellen, ...naehte.flatMap((n) => [n - NAHT / 2, n + NAHT / 2])].sort((x, y) => x - y);
}

/**
 * Weicher Schlauch: Hals, Arm, Finger, Fühler und Mundlinie. Die Knochen
 * liegen auf einer beliebigen Punktfolge; dazwischen ergibt die lineare
 * Mischung der Gewichte von selbst eine runde Biegung.
 */
export class Schlauch {
  readonly punkte: Vector3[];
  readonly lagen: Matrix4[];
  private readonly knochen: Bone[] = [];
  private readonly quer = new Vector3();
  private readonly dritte = new Vector3();
  private readonly tangente = new Vector3();

  constructor(netz: Netzbauer, eltern: Object3D, a: SchlauchAngaben) {
    const nummern: number[] = [];
    for (let i = 0; i < a.gelenke; i++) {
      const y = (i / (a.gelenke - 1)) * a.laenge;
      const k = netz.neuerKnochen(eltern, new Matrix4().makeTranslation(0, -y, 0));
      this.knochen.push(k.knochen);
      nummern.push(k.nummer);
    }
    this.punkte = nummern.map(() => new Vector3());
    this.lagen = this.knochen.map((k) => k.matrix);

    // Ringe: runde Kappe unten, Mantel, runde Kappe oben.
    const zeilen: { y: number; r: number; t: number }[] = [];
    const r0 = a.radius(0);
    const r1 = a.radius(1);
    const rund = a.spalten >= 12, kappe = a.kappe ?? 1;
    for (const w of rund ? [75, 50, 25] : [70, 35]) {
      const b = (w * Math.PI) / 180;
      zeilen.push({ y: -Math.sin(b) * r0 * kappe, r: Math.cos(b) * r0, t: 0 });
    }
    for (const t of ringstellen(a)) zeilen.push({ y: t * a.laenge, r: a.radius(t), t });
    for (const w of rund ? [15, 30, 45, 60, 76] : [25, 50, 74]) {
      const b = (w * Math.PI) / 180;
      zeilen.push({ y: a.laenge + Math.sin(b) * r1, r: Math.cos(b) * r1, t: 1 });
    }
    const ringe = zeilen.map(({ y, r }) =>
      Array.from({ length: a.spalten }, (_, j) => {
        const w = (j / a.spalten) * Math.PI * 2;
        return new Vector3(Math.cos(w) * r * (a.oval?.[0] ?? 1), y, Math.sin(w) * r * (a.oval?.[1] ?? 1));
      }),
    );
    netz.teil(
      ringe,
      {
        farbe: (_p, ring) => a.farbe(zeilen[ring]!.t),
        gewicht: (ring) => {
          const s = zeilen[ring]!.t * (a.gelenke - 1);
          const i = Math.min(a.gelenke - 2, Math.floor(s));
          const anteil = s - i;
          return { knochen: [nummern[i]!, nummern[i + 1]!], anteil: [1 - anteil, anteil] };
        },
        umriss: a.umriss,
      },
      { anfang: new Vector3(0, -r0 * kappe, 0), ende: new Vector3(0, a.laenge + r1, 0) },
    );
  }

  /** Knochen auf `punkte` legen. `quer` gibt vor, wohin die x-Achse zeigt, `mass` vergrößert Dicke und Ruhelänge. */
  legen(quer: Vector3, mass = 1): void {
    const { punkte, tangente, dritte } = this;
    const n = punkte.length;
    this.quer.copy(quer);
    for (let i = 0; i < n; i++) {
      tangente.subVectors(punkte[Math.min(n - 1, i + 1)]!, punkte[Math.max(0, i - 1)]!);
      if (tangente.lengthSq() < 1e-10) tangente.set(0, 1, 0);
      tangente.normalize();
      // Querachse mitführen statt neu bestimmen: sonst verdreht sich der
      // Schlauch schlagartig, wenn er senkrecht steht.
      this.quer.addScaledVector(tangente, -this.quer.dot(tangente));
      if (this.quer.lengthSq() < 1e-6) {
        this.quer.set(tangente.y, -tangente.x, 0.01).addScaledVector(tangente, -0.01 * tangente.z);
      }
      this.quer.normalize();
      dritte.crossVectors(this.quer, tangente);
      const k = this.knochen[i]!;
      k.matrix.makeBasis(this.quer, tangente, dritte);
      if (mass !== 1) k.matrix.scale(this.dritte.setScalar(mass));
      k.matrix.setPosition(punkte[i]!);
      k.matrixWorldNeedsUpdate = true;
    }
  }
}

const eins = new Vector3(1, 1, 1);

export function setzeKnochen(k: Bone, ort: Vector3, dreh: Quaternion, mass: Vector3 = eins): void {
  k.matrix.compose(ort, dreh, mass);
  k.matrixWorldNeedsUpdate = true;
}

/** Punkt auf einer kubischen Bezierkurve. */
export function bezier(aus: Vector3, a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: number): Vector3 {
  const u = 1 - t;
  return aus
    .copy(a)
    .multiplyScalar(u * u * u)
    .addScaledVector(b, 3 * u * u * t)
    .addScaledVector(c, 3 * u * t * t)
    .addScaledVector(d, t * t * t);
}

/** Bildratenunabhängiges Nachziehen: bei 30 und 120 Bildern gleich schnell. */
export function zieh(ist: number, soll: number, tempo: number, dt: number): number {
  return soll + (ist - soll) * Math.exp(-tempo * dt);
}

export function ziehVektor(ist: Vector3, soll: Vector3, tempo: number, dt: number): void {
  ist.lerp(soll, 1 - Math.exp(-tempo * dt));
}

export function klemme(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

/** Weicher Übergang von 0 nach 1 zwischen a und b (b darf kleiner sein). */
export function stufe(a: number, b: number, x: number): number {
  const t = klemme((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mische(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

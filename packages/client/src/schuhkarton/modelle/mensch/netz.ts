/**
 * Baut alle Teile einer Figur in EINE Geometrie mit Knochengewichten.
 *
 * Warum so: Kopf, Glieder, Schuhe, Haare und Gesicht wären einzeln rund dreißig Zeichenaufrufe je
 * Figur, mit Umriss doppelt so viele. Am Handy sind für das ganze Bild sechzig erlaubt. So sind es zwei
 * je Figur: Farbe und Umrisslinie.
 *
 * Alle Knochen hängen flach nebeneinander; koerper.ts rechnet ihre Lagen selbst. Starre Teile stehen in
 * den Maßen ihres Knochens, Schläuche liegen in der Ruhelage gestreckt entlang +y.
 */
import { Bone, BufferAttribute, BufferGeometry, Color, Matrix4, Vector3, type Object3D } from 'three';

export type Gewicht = readonly [knochen: number, anteil: number][];
export interface Farbwahl { (ring: number, spalte: number): Color }
/** Ein Stück Oberfläche, auf das man etwas aufträgt: `a` zur Seite, `b` nach oben. */
export interface Flaeche { ort: (a: number, b: number) => Vector3; gewicht: (a: number, b: number) => Gewicht }

interface Angaben {
  farbe: Farbwahl;
  gewicht: (ring: number, spalte: number) => Gewicht;
  /** Stärke der Umrisslinie, 0 = keine (Gesicht, Wangen). */
  umriss: number;
}

const farbspeicher = new Map<string, Color>();
export function farbton(hex: string): Color {
  let c = farbspeicher.get(hex);
  if (!c) farbspeicher.set(hex, (c = new Color(hex)));
  return c;
}

export class Netzbauer {
  readonly knochen: Bone[] = [];
  readonly bindelagen: Matrix4[] = [];
  private readonly lage: number[] = [];
  private readonly normale: number[] = [];
  private readonly farben: number[] = [];
  private readonly umriss: number[] = [];
  private readonly nummern: number[] = [];
  private readonly anteile: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly eltern: Object3D) {}

  neuerKnochen(bindelage = new Matrix4()): number {
    const k = new Bone();
    k.matrixAutoUpdate = false;
    this.eltern.add(k);
    this.knochen.push(k);
    this.bindelagen.push(bindelage);
    return this.knochen.length - 1;
  }

  /**
   * Fläche aus geschlossenen Ringen mit je einer Ecke als Pol. Erste und letzte Spalte teilen sich ihre
   * Ecken, sonst risse die Umrisslinie an der Naht auf.
   */
  ringe(ringe: readonly (readonly Vector3[])[], a: Angaben, anfang?: Vector3, ende?: Vector3): void {
    const basis = this.lage.length / 3, n = ringe[0]!.length;
    const ecken: Vector3[] = [], herkunft: [number, number][] = [], drei: number[] = [];
    ringe.forEach((r, i) => r.forEach((p, j) => { ecken.push(p); herkunft.push([i, j]); }));
    for (let i = 0; i + 1 < ringe.length; i++) {
      for (let j = 0; j < n; j++) {
        const p = i * n + j, q = i * n + ((j + 1) % n);
        drei.push(p, q, p + n, q, q + n, p + n);
      }
    }
    if (anfang) {
      const pol = ecken.push(anfang) - 1;
      herkunft.push([0, 0]);
      for (let j = 0; j < n; j++) drei.push(pol, (j + 1) % n, j);
    }
    if (ende) {
      const pol = ecken.push(ende) - 1, r = (ringe.length - 1) * n;
      herkunft.push([ringe.length - 1, 0]);
      for (let j = 0; j < n; j++) drei.push(pol, r + j, r + ((j + 1) % n));
    }

    const normalen = ecken.map(() => new Vector3()), mitte = new Vector3(), ab = new Vector3(), ac = new Vector3();
    for (const p of ecken) mitte.addScaledVector(p, 1 / ecken.length);
    for (let k = 0; k < drei.length; k += 3) {
      const p = ecken[drei[k]!]!;
      ab.subVectors(ecken[drei[k + 1]!]!, p).cross(ac.subVectors(ecken[drei[k + 2]!]!, p));
      for (let q = 0; q < 3; q++) normalen[drei[k + q]!]!.add(ab);
    }
    // Drehsinn nicht je Form von Hand pflegen: Zeigt die Mehrheit nach innen, wird alles gewendet.
    let richtung = 0;
    normalen.forEach((nn, k) => { nn.normalize(); richtung += nn.dot(ab.subVectors(ecken[k]!, mitte)); });
    const wenden = richtung < 0;

    ecken.forEach((p, k) => {
      const [ring, spalte] = herkunft[k]!, nn = normalen[k]!, f = a.farbe(ring, spalte), g = a.gewicht(ring, spalte);
      if (wenden) nn.negate();
      this.lage.push(p.x, p.y, p.z);
      this.normale.push(nn.x, nn.y, nn.z);
      this.farben.push(f.r, f.g, f.b);
      this.umriss.push(a.umriss);
      for (let q = 0; q < 4; q++) { this.nummern.push(g[q]?.[0] ?? 0); this.anteile.push(g[q]?.[1] ?? 0); }
    });
    for (let k = 0; k < drei.length; k += 3) {
      const [p, q, r] = [drei[k]!, drei[k + 1]!, drei[k + 2]!];
      this.index.push(basis + p, basis + (wenden ? r : q), basis + (wenden ? q : r));
    }
  }

  /** Ellipsoid, starr an einem Knochen. `form` verschiebt die Ecken nachträglich. */
  kugel(
    knochen: number, farbe: string, mitte: readonly [number, number, number], radien: readonly [number, number, number],
    [ringe, spalten]: readonly [number, number], { umriss = 1, form }: { umriss?: number; form?: (p: Vector3) => void } = {},
  ): void {
    const punkt = (w: number, a: number): Vector3 => {
      const p = new Vector3(Math.sin(w) * Math.cos(a) * radien[0], Math.cos(w) * radien[1], Math.sin(w) * Math.sin(a) * radien[2]);
      form?.(p);
      return p.add(new Vector3(...mitte));
    };
    const netz = Array.from({ length: ringe - 1 }, (_, i) =>
      Array.from({ length: spalten }, (_, j) => punkt(((i + 1) / ringe) * Math.PI, (j / spalten) * Math.PI * 2)));
    const c = farbton(farbe);
    this.ringe(netz, { farbe: () => c, gewicht: () => [[knochen, 1]], umriss }, punkt(0, 0), punkt(Math.PI, 0));
  }

  /**
   * Haarschopf oder Mütze: ein Stück Kugelschale um `pol` (Blickrichtung aus der Kopfmitte). `rand` sagt
   * je Richtung, wie weit die Schale reicht. Der Rand ist dadurch eine saubere Linie und kein Zackenmuster
   * des Rasters.
   */
  schale(
    knochen: number, farbe: string, radien: readonly [number, number, number], pol: Vector3, rand: (winkel: number) => number,
    [ringe, spalten]: readonly [number, number], dicke: number,
  ): void {
    const y = pol.clone().normalize(), z = new Vector3(0, 0, 1);
    z.addScaledVector(y, -z.dot(y)).normalize();
    const x = new Vector3().crossVectors(y, z), r = new Vector3(...radien);
    const punkt = (w: number, a: number, mal: number): Vector3 =>
      new Vector3().addScaledVector(y, Math.cos(w)).addScaledVector(x, Math.sin(w) * Math.sin(a)).addScaledVector(z, Math.sin(w) * Math.cos(a))
        .multiply(r).multiplyScalar(mal);
    const netz: Vector3[][] = [];
    for (let i = 1; i <= ringe + 1; i++) {
      netz.push(Array.from({ length: spalten }, (_, j) => {
        const a = (j / spalten) * Math.PI * 2, w = rand(a);
        // Der letzte Ring taucht in den Kopf ein: So hat der Rand eine sichtbare Dicke.
        return i > ringe ? punkt(w * 0.98, a, 0.93) : punkt((w * i) / ringe, a, 1 + dicke * (i === ringe ? 0.75 : 1));
      }));
    }
    const c = farbton(farbe);
    this.ringe(netz, { farbe: () => c, gewicht: () => [[knochen, 1]], umriss: 1 }, punkt(0, 0, 1 + dicke));
  }

  /**
   * Schlauch über mehrere Knochen (Arm, Bein, Zipfel, Mundlinie). Die Knochen liegen gleichmäßig auf der
   * Länge; dazwischen ergibt die Mischung der Gewichte von selbst eine runde Biegung.
   */
  schlauch(s: {
    gelenke: number; laenge: number; ringe: number; spalten: number; radius: (t: number) => number;
    /** Farbgrenzen: ab `bis` (0..1) gilt die nächste Farbe. Dort liegen zwei Ringe aufeinander, sonst verliefe die Farbe. */
    farben: readonly { farbe: string; bis: number }[];
    umriss?: number; tiefe?: number;
    /** Wie rund die Enden sind, 1 = Halbkugel. */
    kappen?: readonly [anfang: number, ende: number];
    /** Enden ohne Kappe, wenn sie ohnehin in Hand, Schuh oder Gesicht stecken. Spart Dreiecke. */
    offen?: { anfang?: boolean; ende?: boolean };
  }): number[] {
    const nummern = Array.from({ length: s.gelenke }, (_, i) =>
      this.neuerKnochen(new Matrix4().makeTranslation(0, (-i / (s.gelenke - 1)) * s.laenge, 0)));
    const zeilen: { y: number; r: number; t: number; f: Color }[] = [];
    const erste = farbton(s.farben[0]!.farbe), letzte = farbton(s.farben.at(-1)!.farbe), r0 = s.radius(0), r1 = s.radius(1);
    const [k0, k1] = s.kappen ?? [1, 1];
    const kappe = s.spalten >= 12 ? [25, 50, 74] : [45];
    if (!s.offen?.anfang) for (const w of [...kappe].reverse()) { const b = (w * Math.PI) / 180; zeilen.push({ y: -Math.sin(b) * r0 * k0, r: Math.cos(b) * r0, t: 0, f: erste }); }
    let stueck = 0;
    for (let i = 0; i <= s.ringe; i++) {
      const t = i / s.ringe;
      while (stueck < s.farben.length - 1 && t >= s.farben[stueck]!.bis) {
        const b = s.farben[stueck]!.bis;
        zeilen.push({ y: b * s.laenge, r: s.radius(b), t: b, f: farbton(s.farben[stueck]!.farbe) });
        stueck++;
        zeilen.push({ y: b * s.laenge, r: s.radius(b) * 1.001, t: b, f: farbton(s.farben[stueck]!.farbe) });
      }
      zeilen.push({ y: t * s.laenge, r: s.radius(t), t, f: farbton(s.farben[stueck]!.farbe) });
    }
    if (!s.offen?.ende) for (const w of kappe) { const b = (w * Math.PI) / 180; zeilen.push({ y: s.laenge + Math.sin(b) * r1 * k1, r: Math.cos(b) * r1, t: 1, f: letzte }); }
    const tiefe = s.tiefe ?? 1;
    this.ringe(
      zeilen.map(({ y, r }) => Array.from({ length: s.spalten }, (_, j) => {
        const w = (j / s.spalten) * Math.PI * 2;
        return new Vector3(Math.cos(w) * r, y, Math.sin(w) * r * tiefe);
      })),
      {
        farbe: (ring) => zeilen[ring]!.f,
        gewicht: (ring) => {
          const g = zeilen[ring]!.t * (s.gelenke - 1), i = Math.min(s.gelenke - 2, Math.floor(g));
          return [[nummern[i]!, 1 - (g - i)], [nummern[i + 1]!, g - i]];
        },
        umriss: s.umriss ?? 1,
      },
      s.offen?.anfang ? undefined : new Vector3(0, -r0 * k0, 0), s.offen?.ende ? undefined : new Vector3(0, s.laenge + r1 * k1, 0),
    );
    return nummern;
  }

  /**
   * Farbe auf einer Fläche, die schon da ist: Streifen, Flecken, Schachbrett. Ohne Rückseite und ohne Umrisslinie, also je Feld nur zwei
   * Dreiecke. `plan` legt das Raster aus (beide Wege laufen von 0 bis 1), `farbe` lässt mit `null` ein Feld weg.
   */
  auftrag({ ort, gewicht }: Flaeche, [zeilen, spalten]: readonly [number, number], plan: (u: number, v: number) => readonly [a: number, b: number], farbe: (zeile: number, spalte: number) => string | null): void {
    const e = 0.004, ab = new Vector3(), ac = new Vector3(), d = new Vector3();
    /** Aus der Fläche selbst und nicht aus dem Raster: So liegt das Licht darauf wie auf dem, was darunter ist. */
    const normale = (a: number, b: number): Vector3 => ab.subVectors(ort(a + e, b), ort(a - e, b)).cross(ac.subVectors(ort(a, b + e), ort(a, b - e))).normalize().clone();
    for (let i = 0; i < zeilen; i++) for (let j = 0; j < spalten; j++) {
      const hex = farbe(i, j);
      if (hex === null) continue;
      const c = farbton(hex), basis = this.lage.length / 3;
      const ecken = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([z, s]) => { const [a, b] = plan(z! / zeilen, s! / spalten); return { p: ort(a, b), n: normale(a, b), g: gewicht(a, b) }; });
      for (const { p, n, g } of ecken) {
        this.lage.push(p.x, p.y, p.z);
        this.normale.push(n.x, n.y, n.z);
        this.farben.push(c.r, c.g, c.b);
        this.umriss.push(0);
        for (let q = 0; q < 4; q++) { this.nummern.push(g[q]?.[0] ?? 0); this.anteile.push(g[q]?.[1] ?? 0); }
      }
      // In der Mitte eines Flecks fallen zwei Ecken zusammen; dort bleibt von zwei Dreiecken eines.
      for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]] as const) {
        const [p, q, r] = [ecken[x]!, ecken[y]!, ecken[z]!];
        d.subVectors(q.p, p.p).cross(ac.subVectors(r.p, p.p));
        if (d.lengthSq() < 1e-14) continue;
        const wenden = d.dot(p.n) < 0;
        this.index.push(basis + x, basis + (wenden ? z : y), basis + (wenden ? y : z));
      }
    }
  }

  /** Die zweite Geometrie teilt sich alles mit der ersten und lässt nur weg, was keine Umrisslinie hat: Es stünde genau hinter sich selbst und kostete doch. */
  fertig(): { farbe: BufferGeometry; umriss: BufferGeometry } {
    const farbe = this.geometrie(), umriss = new BufferGeometry(), mitLinie: number[] = [];
    for (const [name, a] of Object.entries(farbe.attributes)) umriss.setAttribute(name, a);
    for (let k = 0; k < this.index.length; k += 3) if (this.umriss[this.index[k]!]! > 0) mitLinie.push(this.index[k]!, this.index[k + 1]!, this.index[k + 2]!);
    umriss.setIndex(mitLinie);
    return { farbe, umriss };
  }

  private geometrie(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.lage), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normale), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.farben), 3));
    g.setAttribute('aUmriss', new BufferAttribute(new Float32Array(this.umriss), 1));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.nummern), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(this.anteile), 4));
    g.setIndex(this.index);
    return g;
  }
}

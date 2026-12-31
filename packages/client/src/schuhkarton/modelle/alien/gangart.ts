/**
 * Beine und stapfende Schritte.
 *
 * Ein Fuß steht, wo er aufgesetzt hat, bis der Körper ihm davongelaufen ist; dann hebt er sich, schwingt voraus und stampft auf. So rutscht
 * keiner über den Boden, egal ob das Alien rennt, sich auf der Stelle dreht oder einen Schritt zurückweicht. Für die Menschen sind die Füße
 * das, was sie zuerst sehen: Deshalb Ringelsocken.
 */
import { Quaternion, Vector3, type Bone, type Object3D } from 'three';

import { bodenhoehe } from '../../jagd/ebene';
import { FARBE, farbe } from './farben';
import { bezier, klemme, mische, Schlauch, setzeKnochen, stufe, type Netzbauer } from './netz';
import { STAND } from './stand';

/** Aufsetzen eines Fußes: Ort am Boden und wie schwer, 0 bis 1. */
export type Aufsetzen = (ort: { x: number; y: number; z: number }, staerke: number) => void;

/** Als Geist zieht es die Beine so weit hinter sich her, und so leise setzt es danach wieder auf. */
const NACHGEZOGEN = 1.3, SACHT = 0.35;

/** So hoch sitzt der Knöchel über der Sohle. */
const KNOECHEL = 0.8;
/** Länger wird ein Bein nicht; so tief duckt sich die Hüfte notfalls hinterher. */
const BEINLAENGE = 4.1;

interface Fuss {
  seite: 1 | -1;
  ort: Vector3;
  winkel: number;
  von: Vector3;
  vonWinkel: number;
  /** Anteil des Schwungs, der vorbei ist; −1 = steht. */
  t: number;
  dauer: number;
  hoch: number;
  bein: Schlauch;
  knochen: Bone;
}

const kurz = (w: number): number => Math.atan2(Math.sin(w), Math.cos(w));

export class Gangart {
  private readonly fuesse: Fuss[];
  private readonly nach = new Vector3();
  private readonly v = new Vector3();
  private readonly huefte = new Vector3();
  private readonly knie = new Vector3();
  private readonly knoechel = new Vector3();
  private readonly quer = new Vector3();
  private readonly q = new Quaternion();
  private readonly q2 = new Quaternion();
  private gestellt = false;
  private luft = false;
  private letzter = 0;
  /** Nachfedern der Hüfte: Auslenkung und Geschwindigkeit. */
  private feder = 0;
  private schwung = 0;
  beiAufsetzen: Aufsetzen | null = null;

  constructor(netz: Netzbauer, wurzel: Object3D, fein: boolean) {
    this.fuesse = ([1, -1] as const).map((seite) => {
      const bein = new Schlauch(netz, wurzel, {
        gelenke: 5, ringe: fein ? 8 : 6, spalten: fein ? 12 : 9, laenge: 3.6,
        radius: (t) => mische(1.0, 0.66, stufe(0, 0.75, t)),
        // Oben die nackte Haut, unten die hochgezogene Socke mit ihren Ringeln.
        farbe: (t) => farbe(t < 0.5 ? FARBE.pflaume : t < 0.6 ? FARBE.terrakotta : t < 0.78 ? FARBE.creme : t < 0.9 ? FARBE.terrakotta : FARBE.creme),
      });
      const { knochen, nummer } = netz.neuerKnochen(wurzel);
      knochen.name = `fuss${seite}`;
      netz.kugel(nummer, new Vector3(0, 0.62, -0.62), new Vector3(1.02, 0.64, 1.62), fein ? [9, 14] : [8, 12], {
        farbe: (p) => farbe(p.z < -1.35 ? FARBE.terrakotta : p.z > 0.55 ? FARBE.terrakotta : FARBE.creme),
      });
      return { seite, ort: new Vector3(), winkel: 0, von: new Vector3(), vonWinkel: 0, t: -1, dauer: 0.4, hoch: 0.6, bein, knochen };
    });
  }

  neu(): void { this.gestellt = false; this.luft = false; }
  /** So weit ist die Hüfte gerade eingefedert (negativ) oder angehoben. */
  get federung(): number { return this.feder; }
  /** −1 bis 1: Gewicht auf dem Fuß der Seite −1 oder +1. */
  get gewicht(): number {
    const f = this.fuesse.find((e) => e.t >= 0);
    return f ? -f.seite * Math.sin(Math.PI * f.t) : 0;
  }
  /** Wie weit der Fuß dieser Seite vor der Körpermitte ist, in Metern. */
  voraus(seite: 1 | -1, x: number, z: number, winkel: number): number {
    const f = this.fuesse.find((e) => e.seite === seite)!;
    return (f.ort.x - x) * Math.sin(winkel) + (f.ort.z - z) * Math.cos(winkel);
  }

  /** Ruheplatz eines Fußes neben der Körpermitte, auf dem Boden, wie er dort im Bild liegt. */
  private platz(aus: Vector3, seite: number, x: number, z: number, winkel: number): Vector3 {
    aus.set(x - Math.cos(winkel) * seite * STAND.fuss, 0, z + Math.sin(winkel) * seite * STAND.fuss);
    aus.y = bodenhoehe(aus);
    return aus;
  }

  schritt(dt: number, k: { x: number; z: number; winkel: number; vx: number; vz: number; hoehe: number; boden: number }): void {
    if (!this.gestellt) {
      this.gestellt = true;
      this.feder = this.schwung = 0;
      for (const f of this.fuesse) { this.platz(f.ort, f.seite, k.x, k.z, k.winkel); f.winkel = k.winkel; f.t = -1; }
    }
    if (k.hoehe > 0 || this.luft) { this.schwebe(dt, k); return; }
    const tempo = Math.hypot(k.vx, k.vz), schwingt = this.fuesse.find((f) => f.t >= 0);
    if (!schwingt) this.hebe(k, tempo);
    for (const f of this.fuesse) {
      if (f.t < 0) continue;
      f.t = Math.min(1, f.t + dt / f.dauer);
      const t = f.t;
      // Er landet so weit voraus, dass der Körper über ihn hinwegkommt, bis der andere wieder unten ist.
      const voraus = f.dauer * ((1 - t) + 0.55);
      this.platz(this.nach, f.seite, k.x + k.vx * voraus, k.z + k.vz * voraus, k.winkel);
      const s = stufe(0.05, 0.92, t);
      f.ort.lerpVectors(f.von, this.nach, s);
      f.winkel = f.vonWinkel + kurz(k.winkel - f.vonWinkel) * s;
      // Langsam hoch, schnell hinunter: Er stampft.
      f.ort.y += f.hoch * Math.sin(Math.PI * t ** 1.7);
      if (t < 1) continue;
      f.t = -1;
      f.ort.y = this.nach.y;
      this.letzter = f.seite;
      const staerke = klemme(0.35 + tempo * 0.045, 0.35, 1);
      this.schwung -= 1.6 + 2.4 * staerke;
      this.beiAufsetzen?.({ x: f.ort.x, y: f.ort.y, z: f.ort.z }, staerke);
    }
    this.federe(dt);
  }

  /** Beide Füße hängen unter dem Körper ein Stück nach hinten, einer etwas weiter. Unten setzt es sacht wieder auf. */
  private schwebe(dt: number, k: { x: number; z: number; winkel: number; vx: number; vz: number; hoehe: number; boden: number }): void {
    this.luft = k.hoehe > 0;
    const tempo = Math.hypot(k.vx, k.vz) || 1, zug = this.luft ? NACHGEZOGEN * Math.min(1, k.hoehe * 2) : 0;
    for (const f of this.fuesse) {
      this.platz(f.ort, f.seite, k.x, k.z, k.winkel);
      f.ort.addScaledVector(this.v.set(-k.vx / tempo, 0, -k.vz / tempo), zug * (f.seite > 0 ? 1 : 0.6));
      f.ort.y = k.boden + k.hoehe;
      f.winkel = k.winkel;
      f.t = -1;
    }
    if (!this.luft) { this.schwung -= 3; this.beiAufsetzen?.({ x: k.x, y: k.boden, z: k.z }, SACHT); }
    this.federe(dt);
  }

  private federe(dt: number): void {
    // In Teilschritten, sonst schaukelt sie sich bei einem langen Bild auf.
    const n = Math.max(1, Math.ceil(dt / 0.012)), d = dt / n;
    for (let i = 0; i < n; i++) {
      this.schwung += (-190 * this.feder - 15 * this.schwung) * d;
      this.feder += this.schwung * d;
    }
  }

  /** Welcher Fuß ist am weitesten zurückgeblieben, und ist es Zeit, ihn nachzuholen? */
  private hebe(k: { x: number; z: number; winkel: number; vx: number; vz: number }, tempo: number): void {
    let bester: Fuss | null = null, preis = tempo > 1 ? 0.55 : 0.3;
    for (const f of this.fuesse) {
      this.platz(this.nach, f.seite, k.x, k.z, k.winkel);
      // Abwechselnd: Der eben aufgesetzte Fuß ist erst wieder dran, wenn der andere auch einmal war.
      const p = this.nach.distanceTo(f.ort) + Math.abs(kurz(k.winkel - f.winkel)) * 0.9 - (f.seite === this.letzter ? 0.35 + tempo * 0.1 : 0);
      if (p > preis) { preis = p; bester = f; }
    }
    if (!bester) return;
    bester.t = 0;
    bester.von.copy(bester.ort);
    bester.vonWinkel = bester.winkel;
    bester.dauer = klemme(0.46 - tempo * 0.014, 0.25, 0.46);
    bester.hoch = klemme(0.55 + tempo * 0.07, 0.55, 1.5);
  }

  /** Legt Beine und Füße. `leib`: Lage des Körpers; `y` und `x` der Hüfte in seinem Raum. */
  lege(leib: Object3D, hueftX: number, hueftY: number, hueftZ: number): void {
    for (const f of this.fuesse) {
      const s = Math.sin(f.winkel), c = Math.cos(f.winkel);
      // Abheben mit der Ferse, Aufsetzen mit der Ferse zuerst; schwebt es, hängen die Spitzen.
      const kipp = this.luft ? -0.6 : f.t < 0 ? 0 : -0.55 * Math.sin(Math.PI * klemme(f.t * 2.2, 0, 1)) + 0.4 * Math.sin(Math.PI * klemme((f.t - 0.45) / 0.55, 0, 1));
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), f.winkel + Math.PI).multiply(this.q2.setFromAxisAngle(this.v.set(1, 0, 0), kipp));
      setzeKnochen(f.knochen, f.ort, this.q);
      this.knoechel.set(0, KNOECHEL, 0.05).applyQuaternion(this.q).add(f.ort);
      this.huefte.set(hueftX + f.seite * STAND.huefte.x, hueftY, hueftZ).applyMatrix4(leib.matrix);
      const lang = this.huefte.distanceTo(this.knoechel), beuge = Math.sqrt(Math.max(0, (BEINLAENGE / 2) ** 2 - (lang / 2) ** 2));
      // Das Knie geht nach vorn und etwas nach außen.
      this.knie.lerpVectors(this.huefte, this.knoechel, 0.5).addScaledVector(this.v.set(s, 0.1, c), beuge * 0.9);
      this.quer.set(-c, 0, s);
      this.knie.addScaledVector(this.quer, f.seite * beuge * 0.35);
      const p = f.bein.punkte, a = this.nach.lerpVectors(this.huefte, this.knie, 0.8), b = this.v.lerpVectors(this.knoechel, this.knie, 0.8);
      for (let i = 0; i < p.length; i++) bezier(p[i]!, this.huefte, a, b, this.knoechel, i / (p.length - 1));
      f.bein.legen(this.quer);
    }
  }
}

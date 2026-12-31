/**
 * Woran man sieht, dass ihm schlecht ist: fünf Sterne kreisen schräg um den Kopf, die Augen sind Spiralen, die Wangen grün.
 *
 * Ein eigenes Netz neben dem der Figur. Zu sehen ist es nur, solange einer benommen ist; sonst kostet es das Gerät nichts, und die Figur
 * bleibt so leicht, wie sie war. Wie benommen, sagen drei Zahlen der Haltung (pose.ts): `sterne`, `schwindel` und `flau`.
 */
import { Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Sphere, Vector3, type Color, type Object3D } from 'three';

import { aufStange } from './churro';
import type { Koerperbau } from './figuren';
import { farbton, Netzbauer } from './netz';
import type { Pose, Seite } from './pose';
import { klemme, mische, stufe } from './rechnen';
import type { Werkstoffe } from './werkstoffe';

export const STERNGELB = '#ffcf2e';
export const STERNE = 5;
const TINTE = '#2d2a32', WEISS = '#fbf7ec', GRUENLICH = '#a5cc66';
const VORN = new Vector3(0, 0, 1);
const WINZIG = 0.004;
/** Halbmesser eines Sterns in Metern, so weit fliegen sie um den Kopf herum, so schnell (Bogenmaß je Sekunde), und so schräg liegt ihre Bahn. */
const STERN = { gross: 0.11, abstand: 0.04, tempo: 3.6, schraeg: 0.36 } as const;
/** So lange (s) verpufft einer. */
const VERPUFFT = 0.22;
/** Halbmesser eines Spiralauges, so viele Umläufe hat es, und so schnell dreht es sich. */
const SPIRALE = { gross: 0.05, umlaeufe: 2.1, tempo: 8 } as const;

const q = new Quaternion(), qk = new Quaternion(), ort = new Vector3(), gross = new Vector3(), m = new Matrix4();
const turn = new Matrix4(), qs = new Quaternion(), QUER = new Vector3(0, 1, 0);
const NICHTS = new Matrix4().makeScale(WINZIG, WINZIG, WINZIG);

interface Stern { knochen: number; ist: number; tempo: number; /** Läuft von 0 bis 1, während er verpufft. */ weg: number | null }

export class Benommen {
  /** Wo die Augen sitzen, im Raum des Kopfes, mit Blick nach +z. Stellt koerper.ts. */
  readonly augen: Record<Seite, Matrix4> = { L: new Matrix4(), R: new Matrix4() };
  /** So viel größer sind die Sterne für den, der von hoch oben zuschaut. */
  sterngroesse = 1;

  private readonly gruppe = new Group();
  private readonly netz: Netzbauer;
  private readonly netze: SkinnedMesh[];
  private readonly sterne: Stern[];
  private readonly spiralen: Record<Seite, number>;
  private readonly wangen: number;
  private uhr = 0;
  /** Dorthin schaut, wer zuletzt zusah, als Drehung im Raum. Die Sterne wenden sich ihm zu; sonst sähe er von der Hälfte nur die Kante. */
  private readonly blick = new Quaternion();

  constructor(private readonly eltern: Object3D, private readonly bau: Koerperbau, werkstoffe: Werkstoffe, fein: boolean, private readonly umfang = bau.kopf[0]) {
    this.gruppe.name = 'benommen';
    this.gruppe.visible = false;
    eltern.add(this.gruppe);
    const n = (this.netz = new Netzbauer(this.gruppe)), [kx, ky, kz] = bau.kopf;
    // Heller als Gelb: So leuchten sie auch auf der Seite, die im Schatten liegt.
    const gelb: Color = farbton(STERNGELB).clone().multiplyScalar(1.7);
    this.sterne = Array.from({ length: STERNE }, () => {
      const knochen = n.neuerKnochen(), zacken = Array.from({ length: 10 }, (_, j) => new Vector3(0, j % 2 ? 0.5 : 1, 0).applyAxisAngle(VORN, (j / 10) * Math.PI * 2));
      n.ringe([zacken], { farbe: () => gelb, gewicht: () => [[knochen, 1]], umriss: 1 }, new Vector3(0, 0, -0.26), new Vector3(0, 0, 0.26));
      return { knochen, ist: 0, tempo: 0, weg: null };
    });
    const spirale = (): number => {
      const k = n.neuerKnochen(), r = SPIRALE.gross, tinte = farbton(TINTE), teile = fein ? 30 : 18;
      n.kugel(k, WEISS, [0, 0, 0], [r, r, 0.012], [4, fein ? 14 : 10], { umriss: 0.5 });
      const punkt = (t: number): Vector3 => ort.clone().set(Math.cos(t * SPIRALE.umlaeufe * Math.PI * 2), Math.sin(t * SPIRALE.umlaeufe * Math.PI * 2), 0).multiplyScalar(r * mische(0.1, 0.86, t)).setZ(0.013);
      n.ringe(Array.from({ length: teile + 1 }, (_, i) => {
        const t = i / teile, p = punkt(t), quer = p.clone().setZ(0).normalize().multiplyScalar(0.0062);
        return [p.clone().add(quer), p.clone().setZ(0.018), p.clone().sub(quer)];
      }), { farbe: () => tinte, gewicht: () => [[k, 1]], umriss: 0 });
      return k;
    };
    this.spiralen = { L: spirale(), R: spirale() };
    this.wangen = n.neuerKnochen();
    if (bau.schmuck === 'churro') {
      // Auf der Stange, unter den Beulen: Eine Kugel wie bei den anderen läge in ihr drin.
      for (const s of [1, -1]) n.kugel(this.wangen, GRUENLICH, [0, 0, 0], [0.24, 0.2, 1], fein ? [5, 12] : [4, 9], {
        umriss: 0, form: (p) => { aufStange(bau.kopf, p.x + s * 0.5, p.y - 0.5, p, p.z >= 0 ? 1.03 : 0.93); },
      });
    } else for (const s of [1, -1]) {
      // Wie die rosigen in koerper.ts, nur größer und eine Haut weiter außen.
      const mitte = new Vector3(s * 0.56 * kx, -0.34 * ky, 0), r = kx * 0.27;
      mitte.z = Math.sqrt(Math.max(0.02, 1 - 0.56 ** 2 - 0.34 ** 2)) * kz;
      n.kugel(this.wangen, GRUENLICH, [0, 0, 0], [r * 1.1, r * 0.85, r], fein ? [5, 12] : [4, 9], {
        umriss: 0, form: (p) => { const vorn = p.dot(mitte) >= 0; p.add(mitte); p.set(p.x / kx, p.y / ky, p.z / kz).setLength(vorn ? 1.022 : 0.95).multiply(gross.set(kx, ky, kz)); },
      });
    }
    const form = n.fertig(), skelett = new Skeleton(n.knochen, n.bindelagen);
    this.netze = (['farbe', 'umriss'] as const).map((teil) => {
      const netz = new SkinnedMesh(form[teil], werkstoffe[teil]);
      netz.bind(skelett, new Matrix4());
      netz.boundingSphere = new Sphere(new Vector3(0, 0.6, 0), 1.8);
      netz.onBeforeRender = (_maler, _szene, kamera) => { kamera.getWorldQuaternion(this.blick); };
      this.gruppe.add(netz);
      return netz;
    });
  }

  /** Zeichenfolge wie beim Körper: siehe `vorn` dort. */
  folge(farbe: number, umriss: number): void { this.netze[0]!.renderOrder = farbe; this.netze[1]!.renderOrder = umriss; }

  stelle(p: Pose, kopfmatrix: Matrix4, kopfmitte: Vector3, dt: number): void {
    const soll = Math.ceil(klemme(p.sterne, 0, 1) * STERNE - 0.02);
    this.sterne.forEach((s, i) => { this.rege(s, i < soll, dt); });
    const da = p.schwindel > 0.02 || p.flau > 0.02 || this.sterne.some((s) => s.ist > 0);
    this.gruppe.visible = da;
    if (!da) { this.uhr = 0; return; }
    this.uhr += dt;
    this.kranz(kopfmitte);

    for (const s of ['L', 'R'] as const) {
      const g = stufe(0.05, 0.9, p.schwindel);
      if (g < 0.02) { this.setze(this.spiralen[s], NICHTS); continue; }
      // Sie drehen gegeneinander. Ungleich groß sieht es noch schlimmer aus.
      m.multiplyMatrices(kopfmatrix, this.augen[s]).multiply(turn.compose(ort.set(0, 0, 0.004), q.setFromAxisAngle(VORN, (s === 'L' ? -1 : 1) * this.uhr * SPIRALE.tempo), gross.setScalar(g * (s === 'L' ? 1.08 : 0.94))));
      this.setze(this.spiralen[s], m);
    }
    const flau = stufe(0, 1, p.flau);
    // Die Farbe steigt aus der Haut auf und sinkt wieder hinein; blass werden kann sie nicht.
    this.setze(this.wangen, flau < 0.02 ? NICHTS : m.copy(kopfmatrix).scale(gross.setScalar(mische(0.95, 1, flau))));
  }

  /** Springt mit Schwung auf, über seine Größe hinaus, und platzt am Ende. */
  private rege(s: Stern, an: boolean, dt: number): void {
    if (an) {
      if (s.weg !== null) Object.assign(s, { weg: null, ist: 0, tempo: 0 });
      for (let rest = dt; rest > 1e-6; rest -= 0.016) { const h = Math.min(rest, 0.016); s.tempo += ((1 - s.ist) * 300 - s.tempo * 13) * h; s.ist += s.tempo * h; }
      return;
    }
    if (s.ist <= 0) return;
    s.weg = (s.weg ?? 0) + dt / VERPUFFT;
    if (s.weg >= 1) Object.assign(s, { weg: null, ist: 0, tempo: 0 });
  }

  /** Die Bahn liegt schräg im Raum, gleich wie der Kopf gerade kippt: So liest man sie von der Seite und von oben. */
  private kranz(kopfmitte: Vector3): void {
    const ky = this.bau.kopf[1], halb = STERN.gross * this.sterngroesse, weit = this.umfang + STERN.abstand + halb;
    this.eltern.getWorldQuaternion(qk).invert().multiply(this.blick);
    this.sterne.forEach((s, i) => {
      if (s.ist <= 0) { this.setze(s.knochen, NICHTS); return; }
      const w = this.uhr * STERN.tempo + (i * Math.PI * 2) / STERNE, weg = s.weg ?? 0, r = weit * (0.35 + 0.65 * Math.min(1.25, s.ist)) * (1 + 0.45 * weg);
      ort.set(Math.cos(w) * r, ky * 0.75 + halb * 0.4 + Math.sin(w + 0.7) * r * STERN.schraeg, Math.sin(w) * r).add(kopfmitte);
      // Er dreht sich vor dem Zuschauer im Kreis und nickt dabei ein wenig: So sieht man, dass er dick ist.
      q.setFromAxisAngle(QUER, 0.5 * Math.sin(w * 1.7 + i)).premultiply(qk).multiply(qs.setFromAxisAngle(VORN, w * 1.3 + i));
      this.setze(s.knochen, m.compose(ort, q, gross.setScalar(Math.max(WINZIG, halb * s.ist * (1 + 0.7 * weg) * (1 - weg ** 3)))));
    });
  }

  private setze(k: number, lage: Matrix4): void {
    const b = this.netz.knochen[k]!;
    b.matrix.copy(lage);
    b.matrixWorldNeedsUpdate = true;
  }

  entsorgen(): void {
    for (const n of this.netze) n.geometry.dispose();
    this.netze[0]!.skeleton.dispose();
    this.gruppe.clear();
    this.gruppe.removeFromParent();
  }
}

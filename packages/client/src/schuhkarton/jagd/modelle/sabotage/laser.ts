/** Die Laserpistole des Alien in der Küche: Spielzeug für es, für einen Menschen eine Kanone. Dazu das Rohr im Spülenschrank, auf das sie zielt. */
import { AdditiveBlending, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, TorusGeometry, type Bone, type BufferGeometry } from 'three';

import { MASCHINEN, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, lage, type Anstrich, type P2 } from '../../../modelle/stil-haus';
import { kasten, kreis, type Abteil } from '../formen';
import { laserlage, rohrstueck, zeiten, LASER } from './ablauf';
import type { Maschine } from './maschinen';

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
const R = Math.PI / 2, { laser: L } = MASCHINEN, VIOLETT = '#7a5bb8', DUNKEL = '#4b3a7a', GRUEN = '#7dbd63', METALL = '#c3cfd2';
/** Gebaut wird sie mit der Mündung nach +z, der Drehpunkt ist oben am Griff. Die Mitte des Laufs liegt so hoch darüber. */
const LAUF = L.muendung.y - L.unten, HINTEN = L.von - L.griff.x, VORN = L.bis - L.griff.x, RINGE = [1.55, 2.05, 2.55] as const, HEISS = '#ff7ad9';

export function baueLaser({ k, fest, boden, oben }: Abteil): Maschine {
  const lauf = k.gelenk('sabotage-laser'), abzug = k.gelenk('sabotage-abzug'), rohr = k.gelenk('sabotage-rohrstueck'), wasser = k.gelenk('sabotage-wasser'), lache = k.gelenk('sabotage-lache');
  k.an(lauf, () => {
    // Bauch, Hals, Lauf und die Glocke vorn, in einem Stück gedreht.
    k.bei(lage(0, LAUF, HINTEN, 0, R), () => {
      k.drehkoerper([[0, 0], [0.24, 0.02], [0.42, 0.2], [0.52, 0.62], [0.52, 1.5], [0.42, 1.95], [0.27, 2.2], [0.24, 3.9], [0.27, 4.2]], 14, papp(VIOLETT, 1.8));
      k.drehkoerper([[0.27, 4.2], [0.42, 4.46], [0.46, 4.78], [0.36, 4.8], [0.2, 4.5]], 14, papp(GRUEN, 1.6));
      k.drehkoerper([[0.535, 0.7], [0.56, 0.78], [0.56, 0.94], [0.535, 1.02]], 14, papp(FARBE.senf, 1.2));
      k.drehkoerper([[0.1, -0.16], [0.17, -0.1], [0.17, 0.02], [0.1, 0.06]], 10, papp(FARBE.senf, 1.2));
    });
    // Drei Spulen auf dem Lauf. Wie sie leuchten, malt das Strahlbild darüber.
    for (const z of RINGE) k.bei(lage(0, LAUF, z, 0, R), () => k.drehkoerper([[0.26, -0.11], [0.4, -0.08], [0.4, 0.08], [0.26, 0.11]], 12, papp(FARBE.creme, 1.4)));
    // Flosse und Visier oben, das Auge an der Seite: So etwas baut sich nur ein Alien.
    k.bei(lage(0.06, LAUF + 0.42, -0.1, R), () => k.platte([[-0.9, 0], [0.5, 0], [0.1, 0.5], [-0.35, 0.62], [-1.05, 0.5]], 0.12, papp(GRUEN, 1.5), papp(GRUEN, 1.5), papp('#5b9a45', 1.2)));
    k.schlauch([[0, LAUF + 0.2, 3.2], [0, LAUF + 0.52, 3.2]], 0.035, 5, papp(DUNKEL, 1));
    k.bei(lage(0, LAUF + 0.58, 3.2), () => k.kugel(0.09, 8, { ...papp('#e2331c', 1.2), licht: [0.4, 0.8] }));
    for (const s of [-1, 1]) k.bei(lage(s * 0.525, LAUF, -0.02, s * R), () => { k.blatt(kreis(0.24, 14), { farbe: '#ffffff', linie: 1.5 }); k.blatt(kreis(0.14, 10), { farbe: GRUEN, linie: 1 }, [], 0.006); k.blatt(kasten(0.06, 0.22), { farbe: FARBE.tinte }, [], 0.012); });
    // Bügel um den Abzug und die Halterung für den Griff.
    k.bei(lage(0, -0.02, 0), () => k.quader(0.6, 0.2, 0.92, papp(DUNKEL, 1.4)));
    k.schlauch([[0, 0.05, 0.5], [0, -0.28, 0.62], [0, -0.36, 1.0], [0, -0.28, 1.36], [0, 0.12, 1.46]], 0.05, 6, papp(DUNKEL, 1.2));
  });
  k.an(abzug, () => {
    // Ein Blatt wie eine Sichel; unten der Querholm, an dem ein Mensch sich festhalten kann.
    const tief = L.unten - L.abzug.y, gelb = papp(FARBE.senf, 1.6);
    k.bei(lage(0.06, 0, 0, R), () => k.platte([[-0.12, 0.1], [0.12, 0.1], [0.16, -0.4], [0.06, -tief + 0.02], [-0.08, -tief + 0.02], [-0.02, -0.4]], 0.12, gelb, gelb, papp('#b98525', 1.2)));
    k.schlauch([[0.26, -tief, 0], [-0.94, -tief, 0]], 0.055, 7, papp('#e2331c', 1.4));
    for (const x of [0.26, -0.94]) k.bei(lage(x, -tief, 0), () => k.kugel(0.085, 8, papp(FARBE.creme, 1.2)));
  });
  k.an(fest, () => {
    const { griff: g, stuetze: s } = L;
    // Der Griff steht auf seinem breiten Fuß.
    k.bei(lage(g.x + 0.12, 0, L.z), () => {
      k.bei(lage(0, 0, 0.26), () => k.platte([[-0.5, 0], [0.32, 0], [0.42, L.unten], [-0.42, L.unten], [-0.34, 1.0]], 0.52, papp(DUNKEL, 1.7), papp(DUNKEL, 1.7), papp('#5d4a92', 1.4)));
      for (const y of [0.42, 0.72, 1.02, 1.32]) for (const [z, dreh] of [[0.268, 0], [-0.268, Math.PI]] as const) k.bei(lage(-0.04, y, z, dreh), () => k.blatt(kasten(0.56, 0.09), { farbe: GRUEN, linie: 1 }));
      k.bei(lage(-0.08, 0, 0), () => k.quader(1.0, 0.12, 0.74, papp('#3d3843', 1.3)));
    });
    // Vorn ruht der Lauf auf einer Garnrolle und zwei gekreuzten Stiften.
    for (const q of [-1, 1]) k.bei(lage(s.x, 0, L.z, 0, q * 0.24), () => k.bei(lage(0, 0, -q * 0.24), () => k.drehkoerper([[0.02, 0], [0.07, 0.16], [0.07, 2.12], [0, 2.14]], 6, papp(q < 0 ? FARBE.terrakotta : '#4f86a8', 1.3))));
    k.bei(lage(s.x, 1.98, L.z), () => k.quader(0.3, 0.12, 0.74, papp(FARBE.holz, 1.3)));
  });
  k.an(boden, () => k.bei(amBoden(L.abzug.x, 0.03, L.z), () => { for (let i = 0; i < 9; i++) k.blatt(kasten(0.42, 0.1).map(([x, y]): P2 => [x + 3.6 + i * 0.85, y]), { farbe: '#c65fa6', linie: 0 }); }));

  // Das Stück, das herausbricht. Ober- und unterhalb davon hängt das Rohr fest im Schrank (zimmer.ts).
  const zeile = L.ziel.x, z = STATIONEN.rohr.z;
  k.an(rohr, () => {
    k.drehkoerper([[0, -0.56], [0.26, -0.55], [0.26, 0.55], [0, 0.56]], 10, papp(METALL, 1.5));
    for (const y of [-0.5, 0.36]) k.bei(lage(0, y, 0), () => k.drehkoerper([[0.26, 0], [0.35, 0.02], [0.35, 0.13], [0.26, 0.15]], 10, papp(FARBE.senf, 1.1)));
  });
  k.an(oben, () => k.bei(lage(zeile - 0.03, 2.05, z, -R), () => k.blatt(kasten(0.9, 0.06), { farbe: '#33272a' })));
  k.an(wasser, () => {
    // Fächer aus blauem Papier, hintereinander: Jeder schlägt in seinem eigenen Takt (in `stelle` staucht sie dasselbe Gelenk).
    for (const [i, farbe] of ['#6fb1d0', '#9fd0e4', '#ffffff'].entries()) k.bei(lage(-0.06 * i, 0, 0, -R), () => {
      const g = 1 - 0.24 * i, form: P2[] = [[-0.16, 0], [0.16, 0], [0.62, 0.5], [0.96, 0.18], [1.24, -0.62], [1.0, -0.2], [0.72, 0.02], [0.4, 0.34], [0.24, 0.94], [0.02, 0.5], [-0.2, 1.02], [-0.36, 0.36], [-0.7, 0.06], [-1.0, -0.24], [-1.22, -0.7], [-0.94, 0.2], [-0.58, 0.54]];
      k.blatt(form.map(([a, b]): P2 => [a * g, b * g]), { farbe, linie: i ? 0.9 : 1.4 });
    });
  });
  k.an(lache, () => { k.blatt(Array.from({ length: 18 }, (_, i): P2 => { const w = (i / 18) * 2 * Math.PI, r = 1 - 0.13 * ((i * 7) % 5) / 4; return [Math.cos(w) * r, Math.sin(w) * r * 0.8]; }), { farbe: '#8fc6de', linie: 1.3 }); k.bogen(-0.2, 0.1, 0.42, '#ffffff', 1.6, 0.6, 2.4); });

  const strahl = new Strahlbild(), m = new Matrix4(), stand = lage(L.griff.x, L.unten, L.z, R);
  return {
    bones: [lauf, abzug, rohr, wasser, lache],
    saeulen: [[lauf, { x: 42.4, z: L.z, weit: 3.2, oben: 4 }], [abzug, { x: L.abzug.x, z: L.z, weit: 1.2, oben: 2.4 }], [rohr, { x: zeile - 1.2, z: L.z + 0.7, weit: 2.2, oben: 4.2 }], [wasser, { x: zeile - 0.5, z: L.z, weit: 2.2, oben: 4.2 }], [lache, { x: zeile - 1.8, z: L.z, weit: 2.4, oben: 0.3 }]],
    netz: strahl.gruppe,
    weg: (_t, kaputt) => (kaputt ? [] : [wasser, lache]),
    stelle(t, uhr, kaputt) {
      const l = laserlage(t), trifft = zeiten(LASER).trifft;
      lauf.matrix.copy(stand).multiply(lage(0, 0, -l.zurueck, 0, -l.hoch));
      abzug.matrix.copy(lauf.matrix).multiply(lage(0, 0.02, L.abzug.x - L.griff.x, 0, 0.3 * l.abzug));
      // Ist es repariert, sitzt das Stück wieder; ging es ohne Laser kaputt, liegt es schon unten.
      const s = rohrstueck(kaputt ? (t >= trifft ? t : 99) : Math.min(t, trifft - 0.001));
      rohr.matrix.copy(lage(s.x, s.y, s.z, s.dreh * 0.2, 0, s.dreh));
      const seit = kaputt ? (t >= trifft ? t - trifft : 9) : 0, druck = Math.min(1, seit * 6) * (0.62 + 0.55 * Math.exp(-seit * 0.9));
      wasser.matrix.copy(lage(zeile - 0.2, 2.62, z, 0, 0.05 * Math.sin(uhr * 13), 0.05 * Math.sin(uhr * 9))).multiply(m.makeScale(1, druck * (1 + 0.12 * Math.sin(uhr * 21)), druck * (1 + 0.1 * Math.sin(uhr * 17 + 1))));
      lache.matrix.copy(amBoden(zeile - 1.35, 0.045, z)).multiply(m.makeScale(1.5 * (1 - Math.exp(-seit * 0.9)), 1.9 * (1 - Math.exp(-seit * 0.9)), 1));
      strahl.stelle(l, lauf.matrix, uhr);
    },
    entsorgen() { strahl.entsorgen(); },
  };
}

/** Alles, was leuchtet: die Spulen, die Kugel in der Glocke, der Strahl mit seinem Hof und die Glut am Rohr. Nur da, solange er lädt oder feuert. */
class Strahlbild {
  readonly gruppe = new Group();
  private readonly formen: BufferGeometry[] = [];
  private readonly stoffe: MeshBasicMaterial[] = [];
  private readonly spulen: Mesh[];
  private readonly kern: Mesh;
  private readonly hof: Mesh;
  private readonly kugel: Mesh;
  private readonly kugelhof: Mesh;
  private readonly glut: Mesh;

  constructor() {
    this.gruppe.name = 'laserstrahl';
    const rund = new CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(R).translate(0, 0, 0.5), ball = new SphereGeometry(1, 14, 10), ring = new TorusGeometry(0.4, 0.085, 8, 18);
    this.formen.push(rund, ball, ring);
    const netz = (form: BufferGeometry, farbe: string, deckung: number, reihe: number): Mesh => {
      const stoff = new MeshBasicMaterial({ color: farbe, transparent: true, opacity: deckung, depthWrite: false, ...(deckung < 1 ? { blending: AdditiveBlending } : {}) }), n = new Mesh(form, stoff);
      Object.assign(n, { frustumCulled: false, matrixAutoUpdate: false, visible: false, renderOrder: reihe });
      this.stoffe.push(stoff);
      this.gruppe.add(n);
      return n;
    };
    this.spulen = RINGE.map(() => netz(ring, HEISS, 0.9, 3));
    this.hof = netz(rund, HEISS, 0.5, 3); this.kern = netz(rund, '#ffffff', 1, 4);
    this.kugelhof = netz(ball, HEISS, 0.5, 3); this.kugel = netz(ball, '#fff4fd', 1, 4);
    this.glut = netz(ball, '#ff8a3c', 0.75, 3);
  }

  stelle(l: ReturnType<typeof laserlage>, lauf: Matrix4, uhr: number): void {
    const an = l.ladung > 0.01 || l.strahl !== null || l.glut > 0.02;
    this.gruppe.visible = an;
    if (!an) return;
    const flackert = 1 + 0.12 * Math.sin(uhr * 61);
    this.spulen.forEach((s, i) => {
      // Eine nach der anderen, von hinten nach vorn.
      const voll = Math.max(0, Math.min(1, l.ladung * 3 - i));
      s.visible = voll > 0.01;
      s.matrix.copy(lauf).multiply(lage(0, LAUF, RINGE[i]!)).multiply(new Matrix4().makeScale(0.92 + 0.14 * voll * flackert, 0.92 + 0.14 * voll * flackert, voll * 1.5));
    });
    const vorn = lauf.clone().multiply(lage(0, LAUF, VORN - 0.05)), r = 0.34 * l.ladung * flackert;
    for (const [n, g] of [[this.kugel, r * 0.6], [this.kugelhof, r * 1.35]] as const) { n.visible = r > 0.01; n.matrix.copy(vorn).multiply(new Matrix4().makeScale(g, g, g)); }
    const da = l.strahl !== null && l.dick > 0.01;
    this.kern.visible = this.hof.visible = da;
    if (da) {
      // Er geht immer gerade zum Rohr, auch wenn der Lauf dabei hochschlägt.
      const weit = Math.max(0.1, (L.ziel.x - L.muendung.x) * l.strahl!), gerade = lage(L.muendung.x, L.muendung.y, L.z, R);
      for (const [n, g] of [[this.kern, 0.1], [this.hof, 0.26]] as const) n.matrix.copy(gerade).multiply(new Matrix4().makeScale(g * l.dick * flackert, g * l.dick * flackert, weit));
    }
    this.glut.visible = l.glut > 0.02;
    const g = 0.62 * l.glut * (1 + 0.1 * Math.sin(uhr * 47));
    this.glut.matrix.copy(lage(L.ziel.x - 0.1, L.ziel.y + 0.15, L.z)).multiply(new Matrix4().makeScale(g * 0.6, g * 1.3, g));
  }
  entsorgen(): void { for (const f of this.formen) f.dispose(); for (const s of this.stoffe) s.dispose(); }
}

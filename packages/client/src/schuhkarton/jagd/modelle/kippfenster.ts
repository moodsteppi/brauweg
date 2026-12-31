/**
 * Das schiefe Fenster oben im Bad, durch das man in den Wildgarten kommt, und der Weg dort hinauf: zwei Ablagen, das Brett und ein Handtuch, genau nach `FENSTERWEG` aus dem Kern.
 * Der Flügel steht gekippt offen und schwingt nach, wenn sich jemand darunter hindurchzwängt. Das Spalier auf der anderen Seite baut wildgarten/hauswand.ts.
 */
import { Matrix4, type Bone } from 'three';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { AUSSENWAND } from '@brauweg/schuhkarton-kern/jagd/grund';
import { FENSTERWEG, KIPPFENSTER } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { amBoden, FARBE, FLECK, lage, type Anstrich, type P2, type Saeule } from '../../modelle/stil-haus';
import { FENSTERLOCH, kasten, kreis, type Haus } from './formen';
import { nachfedern, NACHFEDERN } from './klappern';
import { stoffbahn } from './wannenbau';

const B = BAD, D = AUSSENWAND, SUED = B.z1 + D;

/** Schief, klein und ganz oben über der Wanne: links fast senkrecht, oben fast gerade, rechts schräg nach außen, unten erst flach und dann hinauf. Von drinnen gesehen. */
const ECKEN: readonly P2[] = [[397, 370], [545, 364], [888, 332], [785, 116], [383, 121]].map(([x, y]): P2 => [(x! - 620) * 0.0116, (235 - y!) * 0.0116]);
export const FENSTERORT = { x: KIPPFENSTER.x, y: 9.64 } as const;
/** So weit steht der Flügel gekippt: oben hängt er am Rahmen, unten schwingt er in den Garten hinaus. Unter ihm hindurch schlüpft man über das Brett. */
const GEKIPPT = 0.66;
/** So hoch über der Mitte liegt die Achse, um die er sich dreht. */
const KANTE = 1.3;
/** Jede Ecke etwas rund, um `r` von ihr weg. */
const gerundet = (p: readonly P2[], r: number): P2[] => p.flatMap(([x, y], i) => {
  const [ax, ay] = p[(i + p.length - 1) % p.length]!, [bx, by] = p[(i + 1) % p.length]!, zu = (qx: number, qy: number): P2 => { const l = Math.hypot(qx - x, qy - y); return [x + ((qx - x) / l) * r, y + ((qy - y) / l) * r]; }, a = zu(ax, ay), b = zu(bx, by);
  return [0, 0.25, 0.5, 0.75, 1].map((t): P2 => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * x + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * y + t * t * b[1]]);
});
/** Um die Mitte vergrößert. */
const weiter = (p: readonly P2[], um: number): P2[] => p.map(([x, y]): P2 => { const l = Math.hypot(x, y); return [x * (1 + um / l), y * (1 + um / l)]; });
const LOCH = gerundet(ECKEN, 0.32), RAHMENHOLZ: Anstrich = { farbe: '#f4ead2', muster: 'stift', linie: 1.5 };
/** Von draußen gesehen ist alles andersherum. */
const spiegel = (p: readonly P2[]): P2[] => p.map(([a, b]): P2 => [-a, b]).reverse();

/** Der Rahmen steht fest in der Wand, der Flügel ist gekippt: Man sieht hindurch, von drinnen in den Garten und von dort ins Bad. */
export function fensterrahmen(h: Haus): void {
  // Im eckigen Loch der Wand steckt ein Stück davon mit dem schiefen Ausschnitt.
  const loch = LOCH, rahmen = gerundet(weiter(ECKEN, 0.36), 0.42), holz = RAHMENHOLZ, { x, y } = FENSTERORT;
  const { k, oben, boden, fest } = h.badezimmer, g = h.garten;
  // Das Stück Wand mit dem Ausschnitt, von drinnen Fliesen, von draußen Pappe; seine Laibung ist hell gestrichen.
  k.an(h.badezimmer.wand, () => k.bei(lage(x, y, B.z1, Math.PI), () => k.platte(([[FENSTERLOCH.x0, FENSTERLOCH.unten], [FENSTERLOCH.x1, FENSTERLOCH.unten], [FENSTERLOCH.x1, FENSTERLOCH.oben], [FENSTERLOCH.x0, FENSTERLOCH.oben]] as const).map(([a, b]): P2 => [x - a, b - y]).reverse(), D, { muster: 'bad' }, { farbe: '#e2c79a', muster: 'pappe', gross: 3 }, holz, [loch])));
  k.an(oben, () => k.bei(lage(x, y, B.z1, Math.PI), () => k.bei(lage(0, 0, 0.16), () => k.stueck(() => k.platte(rahmen, 0.15, holz, holz, holz, [loch])))));
  g.k.an(g.wand, () => {
    const b = g.k;
    b.bei(lage(x, y, SUED + 0.16), () => b.stueck(() => b.platte(spiegel(rahmen), 0.15, holz, holz, holz, [spiegel(loch)])));
    // Zwei Ketten halten ihn.
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7; b.bei(lage(x + s * 1.9, y - 0.55 + 0.62 * t - 0.25 * Math.sin(t * Math.PI), SUED + 0.2 + 1.2 * t, i % 2 ? 0 : Math.PI / 2, 0.9), () => b.bogen(0, 0, 0.085, '#8d8478', 4, 0, 6.283, 7)); }
  });
  // Der Weg hinauf: zwei Ablagen, das Brett und ein Handtuch, das daran herunterhängt, genau nach den Flächen aus dem Kern.
  const { sims, ablagen, handtuch: t } = FENSTERWEG;
  k.an(fest, () => {
    k.stueck(() => k.bei(lage(sims.x, sims.y - sims.dicke, sims.z), () => { k.quader(sims.b + 0.24, sims.dicke, sims.t, { ...holz, farbe: '#fbf3df' }); for (const s of [-0.8, 0.8]) k.bei(lage(s, 0, 0.36), () => k.schlauch([[0, -0.7, 0], [0, -0.32, -0.14], [0, -0.02, -0.56]], 0.07, 6, { farbe: '#e8743b', muster: 'stift', linie: 1.2 })); }));
    for (const [i, a] of ablagen.entries()) k.bei(lage(a.x, a.y - a.dicke, a.z), () => {
      k.stueck(() => { k.quader(a.b, a.dicke, a.t, { farbe: '#f2b85c', muster: 'dielen', linie: 1.5 }); for (const s of [-1, 1]) k.bei(lage(s * (a.b / 2 - 0.2), 0, 0.36), () => k.schlauch([[0, -0.55, 0], [0, -0.26, -0.12], [0, -0.02, -0.52]], 0.06, 6, { farbe: '#4a9aa3', muster: 'stift', linie: 1.2 })); });
      // Vorn eine helle Kante: Daran erkennt man, worauf man springt. Hinten in der Ecke steht nur Kleinkram.
      k.bei(lage(0, a.dicke - 0.11, -a.t / 2, Math.PI), () => k.bei(lage(0, 0, 0.02), () => k.brett(a.b + 0.04, 0.12, 0.04, { farbe: FARBE.senf, muster: 'stift', linie: 1.2 })));
      k.bei(lage((i ? -1 : 1) * (a.b / 2 - 0.2), a.dicke, 0.2), () => k.stueck(() => (i ? k.polster(kreis(0.17, 9), [[0.9, 0], [1.05, 0.1], [0.9, 0.2], [0, 0.21]], { farbe: '#f3d36b', muster: 'flausch', linie: 1 }) : k.drehkoerper([[0.12, 0], [0.14, 0.24], [0.06, 0.3], [0.06, 0.38], [0, 0.38]], 8, { farbe: '#8f7fd0', muster: 'stift', linie: 1.1 }))));
    });
    // Vorn fällt es breit über das Brett, damit man es von unten schon sieht.
    k.stueck(() => {
      const x0 = t.x - 0.02, x1 = t.x + 0.86, vorn = t.z - t.t / 2 - 0.1, grund = t.y - t.dicke + 0.3;
      k.bei(lage(x0 + x1, 0, 2 * vorn, Math.PI), () => stoffbahn(k, x0, x1, [[vorn + 0.03, grund], [vorn, grund + 1.2], [vorn, t.y - 0.6], [vorn - 0.02, t.y + 0.02], [vorn - 0.3, t.y + 0.05]], { farbe: '#e8743b', muster: 'stoff', gross: 2, linie: 1.3 }, { falten: 2, wurf: 0.03 }));
      for (let i = 0; i < 6; i++) k.bei(lage((x0 + x1) / 2, grund + 0.3 + i * 0.56, vorn - 0.1, Math.PI), () => k.blatt(kasten(x1 - x0 - 0.03, i % 2 ? 0.14 : 0.22), { farbe: '#f4ead2', muster: 'stoff', gross: 2, linie: 1 }));
    });
    // An der Seite, wo man klettert, hängt es quer zur Wand; seine Streifen zählt man wie Griffe.
    k.stueck(() => {
      const n = 9, unten = t.y - t.dicke + 0.12, reihe = (s: number, yy: number, i: number): [number, number, number][] => Array.from({ length: n + 1 }, (_, j): [number, number, number] => { const u = j / n; return [t.x + s * 0.07 + 0.04 * Math.sin(u * 9.4 + i * 0.4), yy, t.z - t.t / 2 + 0.03 + u * (t.t - 0.06)]; });
      const bahn = [unten, unten + 0.9, unten + 1.9, unten + 2.9, t.y - 0.05, t.y + 0.05].map((yy, i) => [...reihe(1, yy, i), ...reihe(-1, yy, i).reverse()]);
      k.haut(bahn, { farbe: '#e8743b', muster: 'stoff', gross: 2, linie: 1.3 });
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.bei(lage(t.x + s * 0.13, unten + 0.35 + i * 0.6, t.z, (s * Math.PI) / 2), () => k.blatt(kasten(t.t - 0.05, i % 2 ? 0.16 : 0.24), { farbe: '#f4ead2', muster: 'stoff', gross: 2, linie: 1 }));
    });
  });
  // Das Licht fällt schräg herein und liegt als heller Fleck vor dem Teppich.
  k.an(boden, () => k.bei(amBoden(20.6, 0.037, 50.4, 0.5), () => k.fleck(FLECK.fenster, 2.6, 1.7, '#ffedbd', 0.12, 0.28)));
}

/** Der Flügel: hängt oben am Rahmen, unten schwingt er hinaus. */
export class Kippfenster {
  private readonly nr = DURCHGAENGE.find((d) => d.art === 'kippfenster')!.nr;
  private readonly bone: Bone;
  private seit = Infinity;
  private da = true;

  constructor(h: Haus, private readonly sanft: boolean) {
    const { k: b } = h.garten, holz = RAHMENHOLZ, blatt = spiegel(gerundet(weiter(ECKEN, 0.12), 0.36)), glas = spiegel(gerundet(weiter(ECKEN, -0.24), 0.26));
    this.bone = b.gelenk(`teil-${this.nr}`);
    b.an(this.bone, () => b.bei(lage(0, -KANTE, 0), () => b.stueck(() => {
      b.platte(blatt, 0.13, { ...holz, farbe: '#fbf3df' }, { ...holz, farbe: '#fbf3df' }, holz, [glas]);
      // Das Kreuz in der Mitte, auch das nicht ganz gerade.
      for (const [von, bis] of [[[2.5, -0.08], [-2.6, 0.12]], [[0.16, 1.24], [-0.1, -1.36]]] as const) b.schlauch([[von[0], von[1], -0.06], [bis[0], bis[1], -0.06]], 0.07, 5, holz);
      // Vom Glas sieht man nur einen Hauch und was darauf glänzt.
      b.bei(lage(0.1, 0, -0.065), () => { b.fleck(FLECK.kasten, 2.2, 1.05, '#cdeaf0', 0.2, 0.2); for (const [a, c, l] of [[-1.75, 0.35, 0.7], [-1.5, 0.35, 0.45], [0.75, 0.55, 0.5], [0.98, 0.55, 0.3]] as const) for (const q of [-0.008, 0.008]) b.zug([[a, c], [a + l * 0.6, c + l]], '#f4fcfd', 2.2, q); });
    })));
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> { yield [this.bone, { x: FENSTERORT.x, z: SUED + 1, weit: 3.6, oben: 12 }]; }
  /** Dem Alien sind die Wände abgeschnitten, und mit ihnen das Fenster. */
  *verborgen(tief: number): Generator<Bone> { if (tief > 0.3) yield this.bone; }
  schwinge(nr: number): void { if (nr === this.nr) this.seit = 0; }
  neu(): void { this.seit = Infinity; this.stelle(); }
  aktualisieren(dt: number, tief: number): boolean {
    if (this.seit < NACHFEDERN * 2.4) { this.seit += dt; this.stelle(); }
    const war = this.da;
    this.da = tief <= 0.3;
    return war !== this.da;
  }
  private stelle(): void {
    // Es ist schwer: Es schwingt langsamer nach als eine Klappe.
    const w = this.sanft ? 0 : 0.16 * nachfedern(this.seit / 2.4);
    this.bone.matrix.copy(lage(FENSTERORT.x, FENSTERORT.y + KANTE, SUED + 0.3)).multiply(new Matrix4().makeRotationX(-GEKIPPT - w));
  }
}

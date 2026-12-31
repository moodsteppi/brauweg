/**
 * Wer durch den Schaum in der Badewanne getaucht ist, trägt eine Weile eine Haube davon auf dem Kopf. Sie schrumpft und ist nach ein paar Sekunden zerplatzt.
 * Nur im Bild: Für die Regeln zählt allein, ob jemand gerade im Schaum steckt.
 */
import { BackSide, BufferAttribute, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshToonMaterial, SphereGeometry, Vector3, BufferGeometry } from 'three';

/** So lange (s) bleibt sie, nachdem er heraus ist; am Ende schrumpft sie. */
export const HAUBE = { dauer: 5, schrumpft: 2.2 } as const;
/** Wie groß sie dann noch ist. `seit`: Sekunden, seit er zuletzt im Schaum war. */
export const haubenweite = (seit: number): number => { const u = Math.min(1, Math.max(0, (HAUBE.dauer - seit) / HAUBE.schrumpft)); return u * u * (3 - 2 * u); };

/** Eine Handvoll Blasen, eine größer als die andere; eine sitzt keck obenauf. In Kopfbreiten. */
const BLASEN = [[0, 0.1, 0, 0.62], [0.5, 0.02, 0.16, 0.44], [-0.48, 0.06, 0.1, 0.48], [0.1, 0.04, 0.5, 0.42], [-0.12, 0.06, -0.5, 0.46], [0.42, 0.1, -0.36, 0.36], [0.12, 0.62, 0.06, 0.36], [-0.14, 0.92, 0.02, 0.2], [-0.82, -0.16, 0.2, 0.2], [0.84, -0.2, -0.04, 0.22]] as const;
const HOECHSTENS = 8;

function blasen(dicker: number): BufferGeometry {
  const ort: number[] = [], richtung: number[] = [], farben: number[] = [], ton = new Color();
  for (const [i, [x, y, z, r]] of BLASEN.entries()) {
    const kugel = new SphereGeometry(r + dicker, 9, 7), g = kugel.toNonIndexed().translate(x, y, z);
    ton.set(['#ffffff', '#f2fafb', '#e6f3f8'][i % 3]!);
    ort.push(...g.getAttribute('position').array); richtung.push(...g.getAttribute('normal').array);
    for (let j = 0; j < g.getAttribute('position').count; j++) farben.push(ton.r, ton.g, ton.b);
    kugel.dispose(); g.dispose();
  }
  const alle = new BufferGeometry();
  for (const [name, werte] of [['position', ort], ['normal', richtung], ['color', farben]] as const) alle.setAttribute(name, new BufferAttribute(new Float32Array(werte), 3));
  return alle;
}

export class Schaumhauben {
  readonly gruppe = new Group();
  private readonly netze: readonly InstancedMesh[];
  private zahl = 0;
  private readonly m = new Matrix4();
  private readonly hoch = new Matrix4();
  private readonly s = new Vector3();

  constructor() {
    this.gruppe.name = 'schaumhauben';
    const weiss = new InstancedMesh(blasen(0), new MeshToonMaterial({ vertexColors: true, emissive: '#5b6c74' }), HOECHSTENS), rand = new InstancedMesh(blasen(0.07), new MeshBasicMaterial({ color: '#2d2a32', side: BackSide }), HOECHSTENS);
    this.netze = [weiss, rand];
    for (const n of this.netze) { n.count = 0; n.visible = false; n.frustumCulled = false; this.gruppe.add(n); }
  }

  beginne(): void { this.zahl = 0; }
  /** `figur`: wo sie steht. `kopf`: wo ihr Kopf darin ist. `breit`, `hoch`: seine halben Maße. */
  setze(figur: Matrix4, kopf: Matrix4, breit: number, hoch: number, weite: number): void {
    if (weite <= 0 || this.zahl >= HOECHSTENS) return;
    this.m.multiplyMatrices(figur, kopf).multiply(this.hoch.makeTranslation(0, hoch * 0.82, 0)).scale(this.s.setScalar(breit * 1.05 * weite));
    for (const n of this.netze) n.setMatrixAt(this.zahl, this.m);
    this.zahl++;
  }
  fertig(): void { for (const n of this.netze) { n.visible = this.zahl > 0; n.count = this.zahl; if (this.zahl) n.instanceMatrix.needsUpdate = true; } }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); (n.material as MeshBasicMaterial).dispose(); n.dispose(); } }
}

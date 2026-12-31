/**
 * Wen die Farbe aus dem großen Eimer erwischt, dem läuft sie eine Weile vom Kopf. Gebaut wie die Schaumhaube (schaumhaube.ts), nur dass hier jede Haube ihre eigene Farbe hat
 * und in Nasen herunterhängt. Nur im Bild: Für die Regeln ist er bloß kurz benommen und hinterlässt bunte Spuren.
 */
import { BackSide, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshToonMaterial, SphereGeometry, Vector3 } from 'three';

import { FARBE } from '../../modelle/stil-haus';
import { eimerton } from './eimerfarben';

const HOECHSTENS = 8;
/** Wie tief die Nasen rundum hängen, in Kopfbreiten. Vorn, zwischen den Augen, bleibt es kurz. */
const NASEN = [0.34, 0.95, 0.62, 1.2, 0.5, 0.85, 1.3, 0.58, 1.05, 0.4] as const;

function haube(dicker: number): BufferGeometry {
  const ort: number[] = [], richtung: number[] = [], dazu = (g: BufferGeometry): void => { const n = g.toNonIndexed(); ort.push(...n.getAttribute('position').array); richtung.push(...n.getAttribute('normal').array); g.dispose(); n.dispose(); };
  dazu(new SphereGeometry(1.08 + dicker, 16, 7, 0, 2 * Math.PI, 0, Math.PI * 0.5).scale(1, 0.62, 1));
  dazu(new SphereGeometry(0.3 + dicker, 9, 6).translate(-0.2, 0.62, 0.1));
  for (const [i, lang] of NASEN.entries()) {
    const w = (i / NASEN.length) * 2 * Math.PI, x = Math.sin(w) * 1.03, z = Math.cos(w) * 1.03, r = 0.15 + (i % 3) * 0.035 + dicker;
    dazu(new CylinderGeometry(r, r * 0.9, lang, 7, 1, true).translate(x, -lang / 2 + 0.06, z));
    dazu(new SphereGeometry(r * 1.12, 8, 6).scale(1, 1.25, 1).translate(x, 0.06 - lang, z));
  }
  const alle = new BufferGeometry();
  alle.setAttribute('position', new Float32BufferAttribute(ort, 3)); alle.setAttribute('normal', new Float32BufferAttribute(richtung, 3));
  return alle;
}

export class Farbhauben {
  readonly gruppe = new Group();
  private readonly bunt = new InstancedMesh(haube(0), new MeshToonMaterial({ emissive: '#2a2530' }), HOECHSTENS);
  private readonly rand = new InstancedMesh(haube(0.06), new MeshBasicMaterial({ color: FARBE.tinte, side: BackSide }), HOECHSTENS);
  private readonly netze: readonly InstancedMesh[] = [this.bunt, this.rand];
  private zahl = 0;
  private readonly m = new Matrix4();
  private readonly hoch = new Matrix4();
  private readonly s = new Vector3();
  private readonly farbe = new Color();

  constructor() {
    this.gruppe.name = 'farbhauben';
    for (const n of this.netze) { n.count = 0; n.visible = false; n.frustumCulled = false; this.gruppe.add(n); }
  }
  beginne(): void { this.zahl = 0; }
  /** `figur`: wo sie steht. `kopf`: wo ihr Kopf darin ist. `breit`, `hoch`: seine halben Maße. `farbe`: 1 bis 4, null = sauber. */
  setze(figur: Matrix4, kopf: Matrix4, breit: number, hoch: number, farbe: number | null): void {
    if (farbe === null || this.zahl >= HOECHSTENS) return;
    this.m.multiplyMatrices(figur, kopf).multiply(this.hoch.makeTranslation(0, hoch * 0.46, 0)).scale(this.s.set(breit * 1.04, breit * 0.98, breit * 1.04));
    for (const n of this.netze) n.setMatrixAt(this.zahl, this.m);
    this.bunt.setColorAt(this.zahl, this.farbe.set(eimerton(farbe)));
    this.zahl++;
  }
  fertig(): void {
    for (const n of this.netze) { n.visible = this.zahl > 0; n.count = this.zahl; if (this.zahl) n.instanceMatrix.needsUpdate = true; }
    if (this.zahl && this.bunt.instanceColor) this.bunt.instanceColor.needsUpdate = true;
  }
  entsorgen(): void { for (const n of this.netze) { n.geometry.dispose(); (n.material as MeshBasicMaterial).dispose(); n.dispose(); } }
}

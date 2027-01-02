/**
 * Haar und Mützenzipfel hängen an einer gedämpften Feder. Angestoßen wird sie von der Bewegung des Kopfes
 * im Raum, also auch, wenn das Alien die Figur hochhebt oder das Haus kippt.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

const SCHRITT = 1 / 120;
/** Weiter bewegt sich in einem Bild niemand; mehr ist ein Umsetzen und soll das Haar nicht wegreißen. */
const SPRUNG = 0.6;

const auf = new Vector3();

export class Nachschwung {
  /** Auslenkung der Spitze in Maßen des Kopfes. */
  readonly weg = new Vector3();
  private readonly tempo = new Vector3();
  private readonly vorher = new Vector3();
  private readonly vorherV = new Vector3();
  private readonly ort = new Vector3();
  private readonly v = new Vector3();
  private readonly stoss = new Vector3();
  private readonly soll = new Vector3();
  private readonly kehr = new Quaternion();
  private neu = true;
  private uhr = 0;

  /** `haerte` in 1/s², `reib` in 1/s, `haengt`: wie weit die Spitze der Schwerkraft folgt, `grenze` in Metern. */
  constructor(private readonly haerte: number, private readonly reib: number, private readonly haengt: number, private readonly grenze: number) {}

  /** `treibt`: unter Wasser 1. Dann hebt es die Spitze an, sie folgt träger, und der Zug des Wassers zählt mehr als jeder Ruck. */
  schritt(kopfImRaum: Matrix4, dt: number, treibt = 0): void {
    const { ort, v, stoss, soll, weg, tempo, kehr } = this;
    ort.setFromMatrixPosition(kopfImRaum);
    if (dt <= 0) return;
    v.subVectors(ort, this.vorher);
    if (this.neu || v.length() > SPRUNG) { this.neu = false; v.set(0, 0, 0); this.vorherV.set(0, 0, 0); } else v.divideScalar(dt);
    // Der Kopf wird schneller, das Haar bleibt zurück.
    stoss.subVectors(this.vorherV, v).clampLength(0, 1.6);
    this.vorher.copy(ort);
    this.vorherV.copy(v);
    kehr.setFromRotationMatrix(kopfImRaum).invert();
    stoss.applyQuaternion(kehr);
    // Schwere im Kopfmaß, abzüglich der Ruhelage bei aufrechtem Kopf, dazu etwas Fahrtwind.
    soll.set(0, -1, 0).applyQuaternion(kehr);
    soll.y += 1;
    soll.multiplyScalar(this.haengt * (1 - treibt));
    if (treibt > 0) {
      this.uhr += dt;
      soll.add(auf.set(0.45 * Math.sin(this.uhr * 1.7), 0.8, 0.45 * Math.cos(this.uhr * 1.3)).applyQuaternion(kehr).multiplyScalar(this.grenze * 0.7 * treibt));
    }
    soll.addScaledVector(v.applyQuaternion(kehr), -0.012 - 0.03 * treibt);
    tempo.addScaledVector(stoss, 1 - 0.75 * treibt);
    const haerte = this.haerte * (1 - 0.86 * treibt), reib = this.reib * (1 - 0.5 * treibt);
    for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= SCHRITT) {
      const h = Math.min(rest, SCHRITT);
      tempo.addScaledVector(weg, -haerte * h).addScaledVector(soll, haerte * h).multiplyScalar(Math.exp(-reib * h));
      weg.addScaledVector(tempo, h).clampLength(0, this.grenze);
    }
  }
}

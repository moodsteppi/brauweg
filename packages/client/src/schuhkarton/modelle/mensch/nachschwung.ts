/**
 * Haar und Mützenzipfel hängen an einer gedämpften Feder. Angestoßen wird sie von der Bewegung des Kopfes
 * im Raum, also auch, wenn das Alien die Figur hochhebt oder das Haus kippt.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

const SCHRITT = 1 / 120;
/** Weiter bewegt sich in einem Bild niemand; mehr ist ein Umsetzen und soll das Haar nicht wegreißen. */
const SPRUNG = 0.6;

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

  /** `haerte` in 1/s², `reib` in 1/s, `haengt`: wie weit die Spitze der Schwerkraft folgt, `grenze` in Metern. */
  constructor(private readonly haerte: number, private readonly reib: number, private readonly haengt: number, private readonly grenze: number) {}

  schritt(kopfImRaum: Matrix4, dt: number): void {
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
    soll.multiplyScalar(this.haengt).addScaledVector(v.applyQuaternion(kehr), -0.012);
    tempo.add(stoss);
    for (let rest = Math.min(dt, 0.1); rest > 1e-6; rest -= SCHRITT) {
      const h = Math.min(rest, SCHRITT);
      tempo.addScaledVector(weg, -this.haerte * h).addScaledVector(soll, this.haerte * h).multiplyScalar(Math.exp(-this.reib * h));
      weg.addScaledVector(tempo, h).clampLength(0, this.grenze);
    }
  }
}

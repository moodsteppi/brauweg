/**
 * Das Werkfeld einer Reparatur als Szene für sich: Kulisse, Teile, Hand und Funken eines Spiels, mit eigenem Licht. Es liegt, wo lage.ts es hinlegt, und wird mit
 * der Kamera des Hauses über dessen Bild gezeichnet (werkbild.ts). Weil es getrennt ist, muss das Haus nicht mitgezeichnet werden, solange man repariert,
 * und seine zweihunderttausend Dreiecke kosten dann nichts.
 *
 * Es hat so viele Lichter wie das Haus; dadurch passen dessen Programme, und beim ersten Bild muss die Grafikkarte nichts neu übersetzen.
 */
import { DirectionalLight, Group, HemisphereLight, Matrix4, Scene, Vector3 } from 'three';

import type { SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Stoffsatz, type Guete } from '../../modelle/stil-haus';
import { werklage, type Werklage } from './lage';
import { JE, type Modell, type Schicht, type Teil } from './modell';

const v = (p: { x: number; y: number; z: number }): Vector3 => new Vector3(p.x, p.y, p.z);

export class Werkfeld {
  readonly szene = new Scene();
  readonly lage: Werklage;
  /** Hier hängt alles, in Hundertsteln der Einheiten (modell.ts). */
  readonly gruppe = new Group();
  /** Entsteht mit dem ersten, was aufgestellt wird: React verwirft manches Feld, bevor es je zu sehen war. */
  private satz: Stoffsatz | null = null;
  private readonly aufgestellt = new Map<Modell, Schicht>();
  private readonly licht = new DirectionalLight('#fff3da', 2.1);
  private readonly himmel = new HemisphereLight('#ffffff', '#d8c8ac', 1.45);

  /** `alien`: Wer hier repariert, dessen Hand ist zu sehen. */
  constructor(readonly spiel: SpielArt, readonly hoch: boolean, readonly guete: Guete, readonly alien = 0) {
    const l = (this.lage = werklage(spiel, hoch)), je = l.mass / JE, fein = guete === 'hoch', gross = (l.feld.h * l.mass) / 2, breit = (l.feld.b * l.mass) / 2;
    // Der Nullpunkt der Gruppe ist der Nullpunkt des Felds, nicht seine Mitte.
    this.gruppe.matrixAutoUpdate = false;
    this.gruppe.matrix.makeBasis(v(l.rechts), v(l.oben), v(l.vorn)).scale(new Vector3(je, je, je)).setPosition(v(l.mitte).addScaledVector(v(l.rechts), -l.um.x * l.mass).addScaledVector(v(l.oben), l.um.y * l.mass));
    // Von links oben vorn: So fällt jeder Schatten nach rechts unten, und was zum Betrachter zeigt, ist hell.
    this.licht.position.copy(v(l.mitte).addScaledVector(v(l.rechts), -3).addScaledVector(v(l.oben), 4.4).addScaledVector(v(l.vorn), 9));
    this.licht.target.position.copy(v(l.mitte));
    this.licht.castShadow = fein;
    this.licht.shadow.mapSize.setScalar(1024);
    Object.assign(this.licht.shadow, { bias: -0.0008, normalBias: 0.012 });
    const weit = Math.hypot(gross, breit) + 0.4;
    Object.assign(this.licht.shadow.camera, { left: -weit, right: weit, top: weit, bottom: -weit, near: 1, far: 22 });
    // Oben ist für das Feld seine eigene Oberkante, auch wenn es liegt.
    this.himmel.position.copy(v(l.oben).addScaledVector(v(l.vorn), 0.6));
    this.szene.add(this.himmel, this.licht, this.licht.target, this.gruppe);
  }

  stelleAuf(m: Modell): void { if (!this.aufgestellt.has(m)) this.aufgestellt.set(m, m.fertig(this.gruppe, this.guete, (this.satz ??= new Stoffsatz(this.guete)))); }
  raeumeAb(m: Modell): void { this.aufgestellt.get(m)?.entsorgen(); this.aufgestellt.delete(m); }
  /** Bewegliche Teile mit diesem Namen, in der Reihenfolge, in der sie gebaut wurden. */
  alle(name: string): Teil[] { return [...this.aufgestellt.keys()].flatMap((m) => m.namen.get(name) ?? []); }
  /** Wie hell es im Feld ist: 1 ist normal. Was selbst leuchtet, bleibt, wie es ist. */
  hell(k: number): void { this.licht.intensity = 2.1 * k; this.himmel.intensity = 1.45 * k; }
  zeit(t: number): void { if (this.satz) this.satz.uniformen.uZeit.value = t; }

  /** Verschiebt das ganze Feld um ein paar Einheiten: So ruckt es, wenn etwas danebenging. */
  ruecke(x: number, y: number): void { this.szene.matrixAutoUpdate = false; this.szene.matrix.copy(schub.setPosition(v(this.lage.rechts).multiplyScalar(x * this.lage.mass).addScaledVector(v(this.lage.oben), -y * this.lage.mass))); this.szene.matrixWorldNeedsUpdate = true; }

  entsorgen(): void {
    for (const m of [...this.aufgestellt.keys()]) this.raeumeAb(m);
    this.licht.dispose();
    this.satz?.entsorgen();
    this.satz = null;
  }
}
const schub = new Matrix4();

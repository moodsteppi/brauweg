/**
 * Die Kamera dessen, den das Alien gegen eine Wand geworfen hat (wandkleben.ts im Kern): Sie fliegt vor ihn in den Raum hinaus und schaut auf die Wand zurück. So sieht er sich ganz, wie
 * er in seiner Delle hängt, und wie er sich ablöst; am Boden geht sie zurück zur gewohnten. Etwas unter seiner Mitte und ein wenig von der Seite, sonst sähe man die Delle nicht.
 *
 * Nur Rechnen, wie kamera.ts. Wo sie steht, entscheidet sie einmal beim Einschlag; danach folgt nur noch ihr Blick. Wer weniger Bewegung will, sieht denselben Ausschnitt ohne den Flug dorthin.
 */
import { dingFlaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingStand, Flaeche, Punkt3, Wandhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { klebelage } from '@brauweg/schuhkarton-kern/jagd/wandkleben';
import { MENSCH, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { tiefe } from './ebene';
import { hochkant, kurz, type Kameralage } from './kamera';
import { freierArm, HAELT_AUF } from './kameraarm';

/** `weit`: so viele Meter von der Wand, quer und hochkant. `offen`: der senkrechte Bildwinkel dazu, `weitest`: weiter geht er auch dicht davor nicht auf. `tiefer`: so viel unter seiner Mitte steht sie, aber nie näher am Boden als `luft`. */
const BLICK = { weit: [3.5, 3.9], offen: [44, 60], weitest: 82, tiefer: 0.28, luft: 0.5 } as const;
/** Von diesen Seiten (Bogenmaß neben der Geraden aus der Wand heraus) sucht sie den ersten freien Platz; genau von vorn nie. */
const SEITEN = [0.4, 0.52, 0.3, 0.68, 0.2, 0.9] as const;
/** Steht dort überall etwas, versucht sie es weiter oben (Meter): Dann schaut sie über das Möbel hinweg auf ihn. */
const HOEHER = [0, 0.9, 1.8] as const;
/** So viel vom Weg dorthin muss frei sein, damit ein Platz gut ist; sonst nimmt sie den besten und kommt näher heran, aber nicht näher als `nah` Meter: So viel Platz lässt der Kern vor jeder Wand, an der man klebt. */
const FREI = 0.97, NAH = 1.6;
/** Sekunden hin und zurück, und so lange nach dem Aufkommen bleibt sie noch. Zurück ist sie, bevor er aufstehen kann. */
const HIN = 0.42, ZURUECK = 0.5, BLEIBT = 0.08;
/** So straff folgt der Blick, wenn er herunterfällt, und um so viel (Bogenmaß) treibt sie zur Seite, solange er hängt: Ein stehendes Bild sähe aus wie eingefroren. */
const FOLGT = 7, TREIBT = 0.07;
/** Mitte der Figur über den Füßen, stehend und liegend. */
const MITTE = [0.62, 0.3] as const;

const mische = (a: number, b: number, u: number): number => a + (b - a) * u;
const weich = (u: number): number => { const w = Math.max(0, Math.min(1, u)); return w * w * (3 - 2 * w); };

/** Wer hängt, kippt oder liegt, und wo er im Maß des Kerns gerade ist. */
export interface Wandlage extends Punkt3 { halt: Wandhalt; liegt: number }

export class Wandkamera {
  private seite = 0;
  private hoeher = 0;
  private arm = 1;
  private halt: Wandhalt | null = null;
  private ziel: Punkt3 = { x: 0, y: 0, z: 0 };
  private von: Kameralage | null = null;
  private zuletzt: Kameralage | null = null;
  private seit = 0;
  private zurueck = Infinity;
  /** `ruhig`: weniger Bewegung. */
  constructor(private readonly ruhig = false) {}

  neu(): void { this.halt = this.von = this.zuletzt = null; this.zurueck = Infinity; }
  /** Zeigt sie gerade ihren Blick und nicht den gewohnten? So lange dreht der Finger nichts. */
  get an(): boolean { return this.halt !== null; }

  /** `sonst`: was die gewohnte Kamera zeigt. `zuletzt`: was eben auf dem Bild war. */
  bild(dt: number, l: Wandlage | null, sonst: Kameralage, zuletzt: Kameralage | null, seiten: number, dinge: readonly DingStand[] = []): Kameralage {
    const lage = l && klebelage(l.liegt), dran = l !== null && lage!.seit < WURF.klebt + WURF.loest + BLEIBT;
    if (dran && !this.halt) {
      Object.assign(this, { halt: l.halt, von: zuletzt, seit: 0 });
      this.ziel = this.mitte(l, 0);
      this.suche(l.halt, zuletzt, seiten, dinge);
    } else if (!dran && this.halt) { this.halt = null; this.zurueck = 0; }
    if (this.halt && l) {
      this.seit += dt;
      const soll = this.mitte(l, lage!.kippt), k = 1 - Math.exp(-FOLGT * dt), z = this.ziel;
      z.x += (soll.x - z.x) * k; z.y += (soll.y - z.y) * k; z.z += (soll.z - z.z) * k;
      const da = this.blick(this.halt, lage!.haengt, seiten);
      return this.zuletzt = this.ruhig ? da : zwischen(this.von ?? da, da, weich(this.seit / HIN));
    }
    if (this.zurueck >= ZURUECK || !this.zuletzt || this.ruhig) { this.zurueck = Infinity; return sonst; }
    this.zurueck += dt;
    return zwischen(this.zuletzt, sonst, weich(this.zurueck / ZURUECK));
  }

  private mitte(f: Punkt3, kippt: number): Punkt3 { return { x: f.x, y: f.y + mische(MITTE[0], MITTE[1], weich((kippt - 0.4) / 0.6)), z: f.z }; }

  /** Wo sie bei dieser Seite stünde, im Maß des Kerns. */
  private platz(h: Wandhalt, seite: number, arm: number, seiten: number, hoeher = this.hoeher): { auge: Punkt3; ort: Punkt3 } {
    const weit = mische(BLICK.weit[0], BLICK.weit[1], hochkant(seiten)), gier = Math.atan2(h.nx, h.nz) + seite, auge = { x: h.x + h.nx * MENSCH.radius, y: h.y + MITTE[0], z: h.z + h.nz * MENSCH.radius };
    return { auge, ort: { x: auge.x + Math.sin(gier) * weit * arm, y: Math.max(BLICK.luft, auge.y + (hoeher - BLICK.tiefer) * arm), z: auge.z + Math.cos(gier) * weit * arm } };
  }
  /** Der erste Platz ohne etwas dazwischen, von zwei gleich guten der, der näher an dem liegt, was sie eben zeigte. */
  private suche(h: Wandhalt, zuletzt: Kameralage | null, seiten: number, dinge: readonly DingStand[]): void {
    const gerade = Math.atan2(h.nx, h.nz), war = zuletzt ? kurz(Math.atan2(zuletzt.ort.x - h.x, zuletzt.ort.z - h.z) - gerade) : 1, erst = war < 0 ? -1 : 1;
    // Was auf dem Boden steht, hält die gewohnte Kamera nicht auf; hier stünde es mitten im Bild.
    const was: Flaeche[] = [...HAELT_AUF, ...dinge.filter((d) => d.lage === 'steht').map((d) => dingFlaeche(d.nr, d))];
    let best = -1;
    for (const hoeher of HOEHER) for (const s of SEITEN) for (const seite of [s * erst, -s * erst]) {
      // Auch dort, wohin sie inzwischen treibt, muss frei sein.
      const arm = Math.min(...[seite, seite - Math.sign(seite) * TREIBT].map((s) => { const { auge, ort } = this.platz(h, s, 1, seiten, hoeher); return freierArm(auge, ort, was); }));
      if (arm > best + 0.02) Object.assign(this, { seite, hoeher, arm: best = arm });
      if (best >= FREI) return;
    }
    this.arm = Math.max(this.arm, NAH / mische(BLICK.weit[0], BLICK.weit[1], hochkant(seiten)));
  }
  private blick(h: Wandhalt, haengt: number, seiten: number): Kameralage {
    const { ort } = this.platz(h, this.seite - (this.ruhig ? 0 : Math.sign(this.seite) * TREIBT * haengt), this.arm, seiten), ab = tiefe({ x: h.x + h.nx, z: h.z + h.nz }), dx = this.ziel.x - ort.x, dy = this.ziel.y - ort.y, dz = this.ziel.z - ort.z, hoch = hochkant(seiten);
    // Hochkant liegen unten die Knöpfe: Er soll darüber hängen. Kommt sie nicht weit genug weg, geht das Bild dafür weiter auf.
    const offen = Math.min(BLICK.weitest, (Math.atan(Math.tan((mische(BLICK.offen[0], BLICK.offen[1], hoch) * Math.PI) / 360) / this.arm) * 360) / Math.PI);
    return { ort: { ...ort, y: ort.y - ab }, gier: Math.atan2(dx, dz), neigung: -Math.atan2(dy, Math.hypot(dx, dz)) + 0.06 * hoch, oeffnung: offen };
  }
}

export function zwischen(a: Kameralage, b: Kameralage, u: number): Kameralage {
  return {
    ort: { x: mische(a.ort.x, b.ort.x, u), y: mische(a.ort.y, b.ort.y, u), z: mische(a.ort.z, b.ort.z, u) }, gier: kurz(a.gier + kurz(b.gier - a.gier) * u), neigung: mische(a.neigung, b.neigung, u),
    oeffnung: mische(a.oeffnung, b.oeffnung, u), ...((a.kippen || b.kippen) && { kippen: mische(a.kippen ?? 0, b.kippen ?? 0, u) }),
  };
}

/**
 * Nachfedern beim Landen. Das liegt über jeder Haltung: Wer aus dem Sprung weiterläuft, federt im Laufen ein,
 * wer stehen bleibt, im Stehen. Wie tief, entscheidet das gemessene Falltempo.
 */
import type { Pose } from './pose';
import { klemme } from './rechnen';

/** Falltempo nach einem Sprung aus dem Stand (1,1 m hoch, Schwerkraft 22). Darauf ist „1“ geeicht. */
const NORMAL = 7;
const FREQUENZ = 21;
const DAEMPFUNG = 8.5;

export class Landung {
  private kraft = 0;
  private t = 0;

  /** `tempo`: Falltempo in m/s; `laeuft`: Wer weiterrennt, geht weniger tief in die Knie. */
  lande(tempo: number, laeuft: boolean): void {
    this.kraft = klemme(tempo / NORMAL, 0, 1.7) * (laeuft ? 0.55 : 1);
    this.t = 0;
  }

  /** 1 = tief eingefedert, darunter wieder hoch, leicht über die Ruhelage hinaus. */
  get wert(): number { return this.kraft * Math.exp(-DAEMPFUNG * this.t) * Math.sin(FREQUENZ * this.t) * 1.75; }

  schritt(p: Pose, dt: number): void {
    if (this.kraft === 0) return;
    this.t += dt;
    if (this.t > 0.9) { this.kraft = 0; return; }
    const x = this.wert, tief = Math.max(0, x);
    p.beckenY = Math.max(0.42, p.beckenY - x * 0.34);
    p.beckenZ -= tief * 0.12;
    p.stauch -= x * 0.13;
    p.beuge += tief * 0.3;
    p.kopfNick += x * 0.12;
    // Die Arme fangen das Gleichgewicht zur Seite ab.
    for (const s of ['L', 'R'] as const) {
      const frei = 1 - Math.max(p[`hand${s}raum`], p[`hand${s}kopf`]);
      p[`hand${s}x`] += tief * 0.4 * frei;
      p[`hand${s}y`] += tief * 0.3 * frei;
      p[`fuss${s}x`] += tief * 0.18;
    }
  }
}

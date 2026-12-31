/**
 * Was ein Aufprall mit der Figur macht, über jeder Haltung: Sie wird platt gedrückt und federt zurück. Und danach, wenn sie schon wieder
 * steht und laufen darf, schwankt sie noch einen Augenblick. Beides ist nur Bild; wie lange sie liegt, sagen die Regeln.
 */
import { WURF } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { Vector3 } from 'three';

import type { Pose } from './pose';
import { mische, stufe } from './rechnen';

const FREQUENZ = 26, DAEMPFUNG = 9.5, ENDE = 0.6;
/** So viel verliert sie bei voller Wucht an Höhe, und so viel gewinnt sie an Breite. */
const FLACH = 0.5, BREIT = 0.34;

export class Quetschung {
  private kraft = 0;
  private t = 0;
  private wand = false;

  /** `kraft` 0 bis 1. `wand`: Sie prallt mit dem Rücken gegen etwas, statt auf den Boden. */
  pralle(kraft: number, wand: boolean): void { Object.assign(this, { kraft, wand, t: 0 }); }
  /** Jemand anders bestimmt ab jetzt ihre Größe, etwa die Hand, die sie hält. */
  vergiss(): void { this.kraft = 0; }
  /** Stellt die Größe der Gruppe, solange etwas zu sehen ist, und am Ende wieder auf 1. */
  schritt(groesse: Vector3, dt: number): void {
    if (this.kraft === 0) return;
    const w = this.kraft * Math.exp(-DAEMPFUNG * this.t) * Math.cos(FREQUENZ * this.t), platt = 1 - FLACH * w, breit = 1 + BREIT * w;
    this.t += dt;
    if (this.t > ENDE) { this.kraft = 0; groesse.setScalar(1); return; }
    if (this.wand) groesse.set(breit, breit, platt); else groesse.set(breit, platt, breit);
  }
}

/** So viel mehr als die Zeit muss vergangen sein (s), damit es kein Ruckeln der Leitung ist; so viel hebt sie jeder Druck, und so schnell (1/s) sackt sie wieder zurück. */
const DRUCK = 0.12, STEMMT = 0.42, SACKT = 1.7;
const ALLES = WURF.liegen - WURF.aufrappeln.schnellstens - DRUCK;

/** Rappelt sie sich auf, wird die Zeit, die sie noch liegt, ruckweise kürzer. Bei jedem Ruck stemmt sie sich ein Stück hoch, und lässt sie nach, sackt sie zurück. */
export class Aufrappeln {
  private rest = 0;
  private gespart = 0;
  muehe = 0;

  beginne(rest: number): void { Object.assign(this, { rest, gespart: 0, muehe: 0 }); }
  schritt(rest: number, dt: number): void {
    this.rest -= dt;
    // Wer alles gespart hat, bleibt oben, bis er steht: Mehr kann er nicht tun, und zurückzusacken sähe aus, als hätte es nichts genützt.
    if (this.gespart < ALLES) this.muehe *= Math.exp(-SACKT * dt);
    const ruck = this.rest - rest;
    if (ruck > DRUCK) { this.gespart += ruck; this.muehe = Math.min(1, this.muehe + STEMMT * (1 - 0.35 * this.muehe)); }
    if (Math.abs(ruck) > DRUCK) this.rest = rest;
  }
}

/** So lange (s) schwankt sie nach dem Aufstehen, und so lange drehen sich ihr die Augen noch. */
const TAUMELT = 1.3, AUGEN = 0.45;

export class Taumel {
  private t = Infinity;

  beginne(): void { this.t = 0; }
  vergiss(): void { this.t = Infinity; }
  schritt(p: Pose, dt: number): void {
    if (this.t > TAUMELT) return;
    this.t += dt;
    const k = 1 - stufe(0.25, TAUMELT, this.t), a = Math.sin(this.t * 8.2), b = Math.sin(this.t * 6.1 + 0.8);
    // Nur von der Hüfte aufwärts: Die Füße bleiben, wo der Gang sie hinsetzt.
    p.neige += a * 0.2 * k;
    p.beuge += (0.1 + b * 0.08) * k;
    p.brustGier += b * 0.16 * k;
    p.kopfRoll -= a * 0.34 * k;
    p.kopfNick += (0.1 + b * 0.16) * k;
    for (const s of ['L', 'R'] as const) p[`hand${s}x`] += 0.24 * k * (1 - Math.max(p[`hand${s}raum`], p[`hand${s}kopf`]));
    p.flau = Math.max(p.flau, k);
    p.schwindel = Math.max(p.schwindel, 1 - stufe(AUGEN * 0.5, AUGEN, this.t));
    p.auge *= mische(1, 0.72, k);
  }
}

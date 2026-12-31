/**
 * Der Schritt der Kamera ans Terrarium: Wer daran arbeitet, sieht seine Aufgabe groß vor sich, und zwischen zweien geht sie von der Scheibe hinauf zum Deckel. Anders als beim Reparieren
 * (anflug.ts) steht das Haus dabei nicht still: Hinter der Scheibe schaut die Kreatur zu, und die Hand muss man kommen sehen. Nur Rechnen: kein three.js, kein Browser.
 */
import type { TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Kameralage } from '../kamera';
import { zwischen } from '../sabotagefilm';
import { endlage } from '../werkfeld/lage';

/** Sekunden heran, zurück und von einer Aufgabe zur nächsten. */
export const NAHBLICK = { hin: 0.55, zurueck: 0.4, weiter: 0.5 } as const;
/** Ab hier stünde die Kamera in der eigenen Figur. */
const OHNE_FIGUR = 0.3;
const weich = (t: number): number => t * t * (3 - 2 * t);

/** Merkt sich, wo sie gerade ist. Einmal je Bild gefragt. */
export class Nahblick {
  /** 0 bei der Spielkamera, 1 an der Scheibe. */
  private t = 0;
  private art: TerrariumArt | null = null;
  /** Auf dem Weg zur nächsten Aufgabe: von wo, und wie weit schon. */
  private weiter: { von: Kameralage; t: number } | null = null;
  private zuletzt: Kameralage | null = null;

  constructor(/** Am Gerät ist weniger Bewegung eingestellt: Sie steht sofort dort, die Szene blendet über. */ private readonly ruhig = false) {}

  /** So nah, dass man sich selbst nicht mehr sieht. */
  get nah(): boolean { return this.t > OHNE_FIGUR; }
  /** Wechselt gleich die Ansicht, ohne zu fahren? Dann braucht es vorher ein Bild von der alten. */
  blendet(art: TerrariumArt | null): boolean { return this.ruhig && art !== (this.t > 0 ? this.art : null); }
  /** `art`: woran die eigene Figur gerade arbeitet. `null` kommt zurück, solange die Spielkamera dran ist. */
  bild(dt: number, art: TerrariumArt | null, spielkamera: Kameralage, seiten: number): Kameralage | null {
    if (art !== null && art !== this.art) {
      this.weiter = this.t > 0 && this.zuletzt && !this.ruhig ? { von: this.zuletzt, t: 0 } : null;
      this.art = art;
    }
    this.t = this.ruhig ? Number(art !== null) : art !== null ? Math.min(1, this.t + dt / NAHBLICK.hin) : Math.max(0, this.t - dt / NAHBLICK.zurueck);
    if (this.t === 0) { this.art = null; this.weiter = this.zuletzt = null; return null; }
    if (this.weiter && (this.weiter.t += dt / NAHBLICK.weiter) >= 1) this.weiter = null;
    const ziel = endlage(this.art!, seiten), dort = this.weiter ? zwischen(this.weiter.von, ziel, weich(this.weiter.t)) : ziel;
    return (this.zuletzt = zwischen(spielkamera, dort, weich(this.t)));
  }
  neu(): void { this.t = 0; this.art = null; this.weiter = this.zuletzt = null; }
}

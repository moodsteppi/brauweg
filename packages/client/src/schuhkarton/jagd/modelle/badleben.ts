/** Was sich im Bad und nebenan im Heizraum rührt: die beiden Türen zum Wohnzimmer, das gekippte Fenster, das Wasser und was darin schwimmt, das Bild im Spiegel und der Strudel im Klo. Jedes Teil sagt selbst, wo es ist und wann man es nicht sieht. */
import type { Bone, Mesh } from 'three';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschId, MenschSicht, Punkt, Punkt3, Wannenstand } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Saeule } from '../../modelle/stil-haus';
import { Badtuer, Heiztuer } from './badtuer';
import type { Haus } from './formen';
import { Kippfenster } from './kippfenster';
import { Klostrudel } from './kloausgang';
import { Lasernetz, type Netzgast } from './lasernetz';
import { Lianenleben, type Blattgast } from './lianenleben';
import { Spiegelglas } from './spiegel';
import { TUERBIT } from './raumblick';
import { Wannenleben } from './wannenleben';

export class Badleben {
  private readonly tuer: Badtuer;
  private readonly heiztuer: Heiztuer;
  private readonly wanne: Wannenleben;
  readonly spiegel = new Spiegelglas();
  private readonly strudel: Klostrudel;
  private readonly liane: Lianenleben;
  private readonly fenster: Kippfenster;
  private readonly laser: Lasernetz;
  private tief = false;
  constructor(h: Haus, ecken: number, sanft = false) {
    this.tuer = new Badtuer(h, sanft);
    this.heiztuer = new Heiztuer(h, sanft);
    this.wanne = new Wannenleben(h, ecken);
    this.strudel = new Klostrudel(h, sanft);
    this.liane = new Lianenleben(h);
    this.fenster = new Kippfenster(h, sanft);
    this.laser = new Lasernetz(sanft);
  }
  /** Das Wasser und das Glas im Spiegel: eigene Netze neben dem des Zimmers. */
  get netze(): readonly Mesh[] { return [this.wanne.netz, this.spiegel.netz]; }
  /** Und eines im Heizraum, zu dem der Spinnentunnel gehört. */
  get heiznetze(): readonly Mesh[] { return [this.laser.netz]; }
  *bereiche(): Generator<readonly [Bone, Saeule]> { yield* this.tuer.bereiche(); yield* this.heiztuer.bereiche(); yield* this.wanne.bereiche(); yield* this.strudel.bereiche(); yield* this.liane.bereiche(); yield* this.fenster.bereiche(); }
  *verborgen(tief: number): Generator<Bone> { yield* this.tuer.verborgen(tief); yield* this.heiztuer.verborgen(tief); yield* this.fenster.verborgen(tief); }
  setzeTuer(auf: boolean): void { this.tuer.setze(auf); }
  /** Welche der beiden Türen nicht ganz zu sind (`TUERBIT`). */
  get offen(): number { return (this.tuer.zu ? 0 : TUERBIT.bad) + (this.heiztuer.zu ? 0 : TUERBIT.heiz); }
  setzeHeiztuer(auf: boolean): void { this.heiztuer.setze(auf); }
  setzeWanne(w: Wannenstand, zeit: number, leute: readonly (Punkt3 & Partial<Pick<MenschSicht, 'zustand' | 'tempo'>>)[]): void { this.wanne.setze(w, zeit, leute); }
  /** Wer in welchem Blatt der Liane steht und wo man ihn sieht. */
  setzeLiane(gaeste: readonly Blattgast[]): void { this.liane.setze(gaeste); }
  /** Wer wo im Lasernetz steckt, wo gerade etwas Großes ist, dem es ausweicht, und wer man selbst ist. */
  setzeLasernetz(gaeste: readonly Netzgast[], grosse: readonly Punkt[], ich: MenschId | null): void { this.laser.setze(gaeste, grosse, ich); }
  /** Eben ist jemand durch diesen Durchgang. */
  schwinge(nr: number): void { if (DURCHGAENGE[nr]?.art === 'toilette') this.strudel.spuele(); this.fenster.schwinge(nr); }
  neu(): void { this.tuer.neu(); this.heiztuer.neu(); this.wanne.neu(); this.strudel.neu(); this.liane.neu(); this.fenster.neu(); this.laser.neu(); }
  /** Liefert, ob die Liste des Verborgenen neu gerechnet werden muss. */
  aktualisieren(dt: number, tief: number): boolean {
    this.tuer.aktualisieren(dt);
    this.heiztuer.aktualisieren(dt);
    this.wanne.aktualisieren(dt);
    this.strudel.aktualisieren(dt);
    this.liane.aktualisieren(dt);
    const fenster = this.fenster.aktualisieren(dt, tief), war = this.tief;
    this.tief = tief > 0.3;
    this.spiegel.zeige(!this.tief);
    this.laser.zeige(!this.tief);
    this.laser.aktualisieren(dt);
    return fenster || war !== this.tief;
  }
  entsorgen(): void { this.laser.entsorgen(); this.wanne.entsorgen(); this.spiegel.entsorgen(); }
}

/**
 * Alle Modelle einer Jagd, gebaut bevor sie gebraucht werden: im Warteraum je freiem Augenblick ein Stück, der Rest beim
 * Start. Danach baut niemand mehr im Bildtakt.
 */
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';

import type { Guete } from '../../modelle/schnittstellen';
import { JAGDMODELLE, type Alien, type Ameisenmodell, type Dingmodell, type Flitzermodell, type Hausmodell, type Menschfigur, type Requisiten, type Rohrmodell, type Spurenmodell, type Stadtmodell, type Terrariummodell, type Tunnelmodell, type Waffenmodell, type Wirkungsmodell } from './auswahl';

export class Jagdvorrat {
  haus!: Hausmodell;
  dinge!: Dingmodell;
  spuren!: Spurenmodell;
  /** Zwei, auch wenn diesmal nur eines mitspielt: Wie viele Plätze es werden, steht erst beim Start fest. */
  readonly aliens: Alien[] = [];
  wirkung!: Wirkungsmodell;
  tunnel!: Tunnelmodell;
  rohre!: Rohrmodell;
  stadt!: Stadtmodell;
  flitzer!: Flitzermodell;
  /** Was nur in den Fluchtfilmen vorkommt. */
  requisiten!: Requisiten;
  waffen!: Waffenmodell;
  terrarium!: Terrariummodell;
  /** Die Ameisen im Riesenbaum und ihre Straße im Garten. */
  ameisen!: Ameisenmodell;
  /** Je Skin eine Figur, auch die, die diesmal niemand trägt: Gebaut wird, bevor alle ausgesucht haben. */
  readonly menschen = new Map<number, Menschfigur>();
  private readonly offen: (() => { entsorgen: () => void })[];
  private readonly fertig: { entsorgen: () => void }[] = [];
  private weg = false;

  constructor(readonly guete: Guete) {
    const a = { guete };
    this.offen = [
      () => (this.haus = JAGDMODELLE.haus(a)),
      () => (this.dinge = JAGDMODELLE.dinge(a)),
      () => (this.spuren = JAGDMODELLE.spuren()),
      ...[0, 1].map((nr) => () => (this.aliens[nr] = JAGDMODELLE.alien({ ...a, nr }))),
      () => (this.wirkung = JAGDMODELLE.wirkung(a)),
      () => (this.tunnel = JAGDMODELLE.tunnel(a)),
      () => (this.rohre = JAGDMODELLE.rohre(a)),
      () => (this.stadt = JAGDMODELLE.stadt(a)),
      () => (this.flitzer = JAGDMODELLE.flitzer(a)),
      () => (this.requisiten = JAGDMODELLE.requisiten(a)),
      () => (this.waffen = JAGDMODELLE.waffen(a)),
      () => (this.terrarium = JAGDMODELLE.terrarium(a)),
      () => (this.ameisen = JAGDMODELLE.ameisen(a)),
      ...SKINS.map((farbe) => () => { const m = JAGDMODELLE.mensch({ ...a, farbe }); this.menschen.set(farbe, m); return m; }),
    ];
  }

  /** Wie viel schon steht, 0 bis 1. */
  get anteil(): number { return this.fertig.length / (this.fertig.length + this.offen.length); }

  /** Baut das nächste Stück; `false`, wenn alles steht. */
  schritt(): boolean {
    const bau = this.weg ? undefined : this.offen.shift();
    if (bau) this.fertig.push(bau());
    return this.offen.length > 0 && !this.weg;
  }
  alles(): this { while (this.schritt()); return this; }

  entsorgen(): void {
    if (this.weg) return;
    this.weg = true;
    for (const m of this.fertig) m.entsorgen();
  }
}

let bereit: Jagdvorrat | null = null;

/** Im Warteraum rufen. `melde` erfährt nach jedem Stück, wie viel steht (0 bis 1). Der Rückgabewert räumt auf, was bis dahin keine Szene genommen hat. */
export function bereiteVor(guete: Guete, melde: (anteil: number) => void = () => undefined): () => void {
  if (!('WebGLRenderingContext' in globalThis)) { melde(1); return () => undefined; }
  if (bereit?.guete !== guete) { bereit?.entsorgen(); bereit = new Jagdvorrat(guete); }
  const meiner = bereit;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  // Zwischen zwei Stücken kommt der Browser zum Zeichnen.
  const weiter = (): void => {
    if (bereit !== meiner) return;
    const mehr = meiner.schritt();
    melde(meiner.anteil);
    if (mehr) uhr = setTimeout(weiter, 30);
  };
  uhr = setTimeout(weiter, 300);
  return () => {
    clearTimeout(uhr);
    if (bereit === meiner) { bereit = null; meiner.entsorgen(); }
  };
}

/** Der ganze Vorrat für eine Szene. Sie besitzt ihn danach allein und entsorgt ihn. */
export function nimmVorrat(guete: Guete): Jagdvorrat {
  const v = bereit?.guete === guete ? bereit : new Jagdvorrat(guete);
  if (v === bereit) bereit = null;
  return v.alles();
}

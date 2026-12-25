/**
 * Alle Modelle einer Jagd, gebaut bevor sie gebraucht werden: im Warteraum je freiem Augenblick ein Stück, der Rest beim
 * Start. Danach baut niemand mehr im Bildtakt. Von jedem Bauwerk steht ein Muster bereit; ein zweites derselben Art
 * entsteht erst, wenn es gebraucht wird, und nimmt dann Stoff und Programm vom Muster.
 */
import { EBENE, GLAESER } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { BauwerkArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUWERKE } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Guete, Modell } from '../../modelle/schnittstellen';
import { JAGDMODELLE, type Alien, type Arenamodell, type Bauwerkmodell, type Glasmodell, type Menschfigur, type Nachschubmodell, type Teilemodell } from './auswahl';

export class Jagdvorrat {
  arena!: Arenamodell;
  tisch!: Modell;
  nachschub!: Nachschubmodell;
  teile!: Teilemodell;
  alien!: Alien;
  readonly glaeser: Glasmodell[] = [];
  readonly menschen = new Map<number, Menschfigur>();
  private readonly muster = new Map<string, Bauwerkmodell[]>();
  private readonly offen: (() => { entsorgen: () => void })[];
  private readonly fertig: { entsorgen: () => void }[] = [];
  private weg = false;

  constructor(readonly guete: Guete) {
    const a = { guete };
    this.offen = [
      () => (this.arena = JAGDMODELLE.arena(a)),
      () => (this.tisch = JAGDMODELLE.tisch(a)),
      () => (this.nachschub = JAGDMODELLE.nachschub(a)),
      () => (this.alien = JAGDMODELLE.alien(a)),
      ...([0, 1, 2] as const).map((farbe) => () => { const m = JAGDMODELLE.mensch({ ...a, farbe }); this.menschen.set(farbe, m); return m; }),
      () => (this.teile = JAGDMODELLE.teile(a)),
      ...GLAESER.map(() => () => { const g = JAGDMODELLE.glas(a); this.glaeser.push(g); return g; }),
      ...BAUWERKE.map((art) => () => { const m = this.baue(art); this.gib(art, undefined, m); return { entsorgen: () => undefined }; }),
    ];
  }

  /** Baut das nächste Stück; `false`, wenn alles steht. */
  schritt(): boolean {
    const bau = this.weg ? undefined : this.offen.shift();
    if (bau) this.fertig.push(bau());
    return this.offen.length > 0 && !this.weg;
  }
  alles(): this { while (this.schritt()); return this; }

  /** Ein Bauwerk zum Hinstellen. Was abgerissen wurde, kommt über `gib` zurück und dient dem nächsten. */
  nimm(art: BauwerkArt, hoehe?: number): Bauwerkmodell { return this.muster.get(platz(art, hoehe))?.pop() ?? this.baue(art, hoehe); }
  gib(art: BauwerkArt, hoehe: number | undefined, m: Bauwerkmodell): void {
    const l = this.muster.get(platz(art, hoehe)) ?? [];
    l.push(m);
    this.muster.set(platz(art, hoehe), l);
  }
  get bauwerkmuster(): Bauwerkmodell[] { return [...this.muster.values()].flat(); }

  private baue(art: BauwerkArt, hoehe?: number): Bauwerkmodell {
    const m = JAGDMODELLE.bauwerk(art, { guete: this.guete, ...(hoehe === undefined ? {} : { hoehe }) });
    this.fertig.push(m);
    return m;
  }

  entsorgen(): void {
    if (this.weg) return;
    this.weg = true;
    for (const m of this.fertig) m.entsorgen();
  }
}

/** Alle Ebenen liegen gleich weit auseinander; nur wer davon abweicht, braucht ein eigenes Muster. */
const platz = (art: BauwerkArt, hoehe?: number): string => (hoehe === undefined || Math.abs(hoehe - EBENE.e1) < 0.01 ? art : `${art}/${hoehe.toFixed(2)}`);

let bereit: Jagdvorrat | null = null;

/** Im Warteraum rufen. Der Rückgabewert räumt auf, was bis dahin keine Szene genommen hat. */
export function bereiteVor(guete: Guete): () => void {
  if (!('WebGLRenderingContext' in globalThis)) return () => undefined;
  if (bereit?.guete !== guete) { bereit?.entsorgen(); bereit = new Jagdvorrat(guete); }
  const meiner = bereit;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  // Zwischen zwei Stücken kommt der Browser zum Zeichnen.
  const weiter = (): void => { if (bereit === meiner && meiner.schritt()) uhr = setTimeout(weiter, 30); };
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

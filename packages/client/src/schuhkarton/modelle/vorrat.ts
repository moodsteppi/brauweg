/**
 * Alle Modelle einer Runde, gebaut bevor sie gebraucht werden. Im Warteraum entsteht je freiem Augenblick ein
 * Stück; was beim Rundenstart noch fehlt, baut `nimmVorrat` auf einmal. Danach baut niemand mehr im Bildtakt:
 * Von jeder Möbelart bleibt ein Muster stehen, und weitere Stücke teilen sich dessen Geometrie.
 */
import type { MenschId } from '@brauweg/schuhkarton-kern/typen';

import { MODELLE } from './auswahl';
import type { Alienmodell, Guete, Hausmodell, Menschmodell, Modell, Modellart, Moebelmodell, Tischmodell } from './schnittstellen';

/** Was im Spiel vorkommt. Reihenfolge = Baureihenfolge: Was gleich zu Beginn dasteht, kommt zuerst. */
export const SPIELARTEN: readonly Modellart[] = [
  'bett', 'tisch', 'stuhl', 'schrank', 'kommode', 'hocker', 'vorhang', 'kiste',
  'decke', 'sofa', 'suppe', 'fernseher', 'ball', 'teppich', 'wecker', 'pappfigur', 'bodenloch', 'turmseil',
];
const MENSCHEN: readonly MenschId[] = [0, 1, 2];

export class Vorrat {
  haus!: Hausmodell;
  tisch!: Tischmodell;
  alien!: Alienmodell;
  becher!: Modell;
  readonly menschen = new Map<MenschId, Menschmodell>();
  readonly muster = new Map<Modellart, Moebelmodell>();
  private readonly offen: (() => Modell)[];
  private readonly fertig: Modell[] = [];
  private weg = false;

  constructor(readonly guete: Guete) {
    const a = { guete };
    this.offen = [
      () => (this.haus = MODELLE.haus(a)),
      () => (this.tisch = MODELLE.tisch(a)),
      () => (this.alien = MODELLE.alien(a)),
      ...MENSCHEN.map((farbe) => () => { const m = MODELLE.mensch({ ...a, farbe }); this.menschen.set(farbe, m); return m; }),
      ...SPIELARTEN.map((art) => () => { const m = MODELLE.moebel(art, a); this.muster.set(art, m); return m; }),
      () => (this.becher = MODELLE.becher(a)),
    ];
  }

  /** Baut das nächste Stück; `false`, wenn alles steht. */
  schritt(): boolean {
    const bau = this.weg ? undefined : this.offen.shift();
    if (bau) this.fertig.push(bau());
    return this.offen.length > 0 && !this.weg;
  }
  alles(): this { while (this.schritt()); return this; }
  /** Haus, Tisch, Alien und die drei Menschen; für die Übungsrunde reicht das. */
  nurGrund(): this { for (let i = 0; i < 3 + MENSCHEN.length; i++) this.schritt(); return this; }

  entsorgen(): void {
    if (this.weg) return;
    this.weg = true;
    for (const m of this.fertig) m.entsorgen();
  }
}

let bereit: Vorrat | null = null;

/** Im Warteraum rufen. Der Rückgabewert räumt auf, was bis dahin keine Szene genommen hat. */
export function bereiteVor(guete: Guete): () => void {
  // Ohne WebGL gibt es nachher kein Bild, für das man bauen müsste.
  if (!('WebGLRenderingContext' in globalThis)) return () => undefined;
  if (bereit?.guete !== guete) { bereit?.entsorgen(); bereit = new Vorrat(guete); }
  const meiner = bereit;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  // Zwischen zwei Stücken kommt der Browser zum Zeichnen; das größte Stück dauert so lange wie ein Seitenwechsel.
  const weiter = (): void => { if (bereit === meiner && meiner.schritt()) uhr = setTimeout(weiter, 30); };
  uhr = setTimeout(weiter, 300);
  return () => {
    clearTimeout(uhr);
    if (bereit === meiner) { bereit = null; meiner.entsorgen(); }
  };
}

/** Der ganze Vorrat für eine Szene. Sie besitzt ihn danach allein und entsorgt ihn. */
export function nimmVorrat(guete: Guete): Vorrat {
  const v = bereit?.guete === guete ? bereit : new Vorrat(guete);
  if (v === bereit) bereit = null;
  return v.alles();
}

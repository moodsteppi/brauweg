/**
 * Was sich regt, wenn jemand durch Gras, Busch oder Hecke läuft: Das Gras biegt sich (modelle/gras.ts), und aus dem Laub fliegen Blätter. Wer steht oder schleicht, bei dem rührt
 * sich nichts.
 *
 * Gerechnet wird nur mit Füßen, die in der Sicht stehen. Dem Alien fehlen die Gedeckten darin, also regt sich bei ihm auch nichts.
 */
import { gruenBei } from '@brauweg/schuhkarton-kern/jagd/gruen';
import type { Blattsprung, MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../modelle/stil-haus';
import type { Netzlage } from './netzbild';
import type { Wirkungsmodell } from './modelle/wirkung';

export interface Fuesse extends Punkt3 { /** Wohin er schaut. */ winkel?: number; mensch: MenschId; tempo: number; /** In welchem Blatt der Liane (modelle/lianenleben.ts). */ blatt?: Pick<Blattsprung, 'nr' | 'lage'> | null; /** Wo im Lasernetz (modelle/lasernetz.ts). */ netz?: Netzlage | null }

/** Alle so viele Sekunden lösen sich ein paar Blätter. */
const TAKT = 0.26;
export const LAUB = { zahl: 3, farben: [FARBE.laub, FARBE.laubTief, FARBE.blattgruen], wucht: 0.22, gross: 0.15 } as const;
/** Im Heckengang steht die Kamera dicht dahinter: Große Blätter flögen ihr vor die Linse. */
const IM_GANG = { ...LAUB, zahl: 2, wucht: 0.12, gross: 0.06 } as const;

export class Laubregung {
  private readonly warte = new Map<MenschId, number>();

  constructor(private readonly gras: (fuesse: readonly Fuesse[], dt: number) => void, private readonly wirkung: Pick<Wirkungsmodell, 'spritzt'>) {}

  bild(fuesse: readonly Fuesse[], dt: number): void {
    const gruen = fuesse.map((f) => ({ f, art: gruenBei(f)?.art ?? null }));
    // Wer mitten darin ist, zuerst: Das Gras weicht nur so vielen aus, wie auf die Grafikkarte passen.
    this.gras([...gruen.filter((g) => g.art === 'gras'), ...gruen.filter((g) => g.art !== 'gras')].map((g) => g.f), dt);
    for (const { f, art } of gruen) {
      if (art === null || art === 'gras' || f.tempo <= MENSCH.leise) { this.warte.delete(f.mensch); continue; }
      const rest = (this.warte.get(f.mensch) ?? 0) - dt;
      if (rest <= 0) this.wirkung.spritzt({ x: f.x, y: f.y + (art === 'heckengang' ? 1 : 1.5), z: f.z }, art === 'heckengang' ? IM_GANG : LAUB);
      this.warte.set(f.mensch, rest <= 0 ? TAKT : rest);
    }
  }
}

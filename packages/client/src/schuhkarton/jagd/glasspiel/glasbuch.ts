/**
 * Was das Gerät beim Spiel im Glas schon zeigt, bevor der Server geantwortet hat. Der ganze Plan liegt von Anfang an hier, gewertet wird mit
 * denselben Regeln (schuhkarton-kern/jagd/glasspiel). Ein eigener Schlag gilt sofort und so lange, bis die Sicht zu dieser Stelle etwas sagt.
 *
 * Reine Rechnung: `zeit` ist die Serverzeit, wie sie gerade auf der Karte steht.
 */
import { anteilImGlas, schlageGlas, schlagUm, zeigtStelle, type Schlagurteil } from '@brauweg/schuhkarton-kern/jagd/glasspiel';
import type { Glasspiel, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { GLASSPIEL, GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { wasTutTun } from '../oberflaeche/tun';

export interface Glasstelle { spiel: Glasspiel; /** Wann das Glas von selbst aufgeht (Spielzeit). */ offenUm: number | null }
/** Hilft draußen gerade jemand, tippt man stattdessen mit: Dann gibt es hier nichts. */
export function glasstelle(s: Sicht): Glasstelle | null {
  const { glasspiel: spiel, mensch } = s.ich, ich = s.menschen.find((m) => m.id === mensch);
  if (!spiel || !ich || ich.imGlas === null || s.ergebnis || wasTutTun(s, ich).art === 'helfen') return null;
  const um = s.zusatz.glas?.offenUm, offen = Array.isArray(um) ? um[ich.imGlas] : null;
  return { spiel, offenUm: typeof offen === 'number' ? offen : null };
}

export interface Ziel { nr: number; x: number; y: number; /** 1, wenn der Ring erscheint, 0, wenn er zu ist, darunter ist er schon durch. */ rest: number; /** Jetzt zählt ein Schlag. */ jetzt: boolean }
/** Antwortet der Server so lange nicht, ist der Schlag verloren. */
const VERLOREN = 1.5;

export class Glasbuch {
  private stelle: Glasstelle | null = null;
  private eigene = new Map<number, { wert: number; zeit: number }>();

  constructor(private readonly schicke: (stelle: number, um: number) => void) {}

  sicht(stelle: Glasstelle, zeit: number): void {
    if (stelle.spiel.seit !== this.stelle?.spiel.seit) this.eigene.clear();
    this.stelle = stelle;
    for (const [nr, { zeit: um }] of this.eigene) if (stelle.spiel.schlaege[nr] !== null || zeit - um > VERLOREN) this.eigene.delete(nr);
  }
  /** Der Plan mit allem, was schon geschlagen ist. */
  spiel(): Glasspiel | null {
    const g = this.stelle?.spiel;
    return g ? { ...g, schlaege: g.schlaege.map((s, nr) => s ?? this.eigene.get(nr)?.wert ?? null) } : null;
  }
  ziele(zeit: number): Ziel[] {
    const g = this.spiel();
    return g ? g.stellen.flatMap(([x, y], nr) => { const bis = schlagUm(g, nr) - zeit; return zeigtStelle(g, nr, zeit) ? [{ nr, x, y, rest: bis / GLASSPIEL.zeigt, jetzt: Math.abs(bis) <= GLASSPIEL.gut }] : []; }) : [];
  }
  /** Schlägt auf die Stelle `nr`, ohne Angabe auf die, die als Nächstes dran ist. */
  schlage(zeit: number, nr = this.ziele(zeit)[0]?.nr): Schlagurteil {
    const g = this.spiel();
    if (!g || nr === undefined) return 'nichts';
    const urteil = schlageGlas(g, nr, zeit);
    if (urteil !== 'nichts') { this.eigene.set(nr, { wert: g.schlaege[nr]!, zeit }); this.schicke(nr, zeit); }
    return urteil;
  }
  /** So viele Sekunden hat man sich schon erspielt. Sitzen alle fest, geht das Glas ohnehin früher auf, und alles zählt weniger. */
  gespart(): number {
    const g = this.spiel();
    return g ? anteilImGlas(g) * GLASWERTE.spart * (g.stellen.length <= GLASSPIEL.stellenAllein ? GLASWERTE.alleDrin : GLASWERTE.dauer) : 0;
  }
  /** Es kommt keine Stelle mehr. */
  vorbei(zeit: number): boolean { const g = this.stelle?.spiel; return !g || zeit > schlagUm(g, g.stellen.length - 1) + GLASSPIEL.gut; }
}

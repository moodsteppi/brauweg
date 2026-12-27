/**
 * Was `GET /api/cup` liefert (Server: src/cup-dienst.ts, `CupStand`).
 * Der Client rechnet keine Pokale nach — er zeigt nur, was der Server bucht.
 */

export type CupPhase = 'vorher' | 'laeuft' | 'vorbei' | 'aus';

export interface CupBoost {
  readonly spiel: string;
  readonly faktor: number;
}

export interface CupZeile {
  readonly platz: number;
  readonly accountId: string;
  readonly name: string;
  readonly skin: string | null;
  readonly pokale: number;
  readonly runden: number;
}

export interface CupSpielPlatz {
  readonly spiel: string;
  readonly platz: number;
  readonly von: number;
  readonly pokale: number;
}

export interface CupHeuteSpiel {
  readonly spiel: string;
  readonly pokale: number;
  /** Nur die zählenden Runden, die beste zuerst. */
  readonly runden: readonly { pokale: number; platz: number; boost: number }[];
}

/** Ein wählbares Cup-Spiel mit eigenem Tagesstand (auch ungespielt). */
export interface CupSpielHeute {
  readonly spiel: string;
  readonly boost: number;
  /** Heute gewertete Runden, 0 bis `rundenJeSpiel`. */
  readonly runden: number;
  readonly pokale: number;
  /** Bei vollen Plätzen die schwächste zählende Runde, sonst null. */
  readonly zuSchlagen: number | null;
  readonly platz: number | null;
  readonly von: number;
}

/** Eine Zeile aus `GET /api/cup/verlauf` — nur eigene Runden, neueste zuerst. */
export interface CupVerlaufEintrag {
  readonly zeit: string;
  readonly tag: string;
  readonly spiel: string;
  readonly platz: number;
  readonly sitze: number;
  readonly pokale: number;
  readonly boost: number;
  readonly zaehlt: boolean;
}

export interface CupVerlauf {
  readonly runden: readonly CupVerlaufEintrag[];
  /** Als `vor` mitgeben für die älteren; null am Ende. */
  readonly weiter: string | null;
}

export interface CupStand {
  readonly phase: CupPhase;
  readonly heute: string;
  readonly start: string;
  readonly ende: string;
  readonly sichtbarBis: string;
  readonly probeTag: string | null;
  readonly plan: readonly { tag: string; boosts: readonly CupBoost[]; heute: boolean }[];
  readonly teilnehmer: number;
  readonly rangliste: readonly CupZeile[];
  readonly rundenJeSpiel: number;
  readonly cupSpiele: readonly CupSpielHeute[];
  readonly ich: {
    readonly gast: boolean;
    readonly platz: number | null;
    readonly pokale: number;
    readonly runden: number;
    readonly heute: number;
    readonly heuteSpiele: readonly CupHeuteSpiel[];
    readonly spiele: readonly CupSpielPlatz[];
  };
}

/**
 * Der Reiter steht ab sofort bis einschließlich 11.01.2027 (Berliner Zeit) da:
 * vier Tage Endstand nach dem Neujahrscup (Tom, 27.12.2026). Vorher war es der
 * 04.01. — verschoben, weil der Cup zum 24.12. nicht in der Produktion war. Am
 * Gerät entschieden und nicht erst nach `/api/cup`, damit die Leiste beim
 * Start nicht springt.
 */
export const CUP_REITER_BIS = Date.parse('2027-01-12T00:00:00+01:00');

export function cupReiterSichtbar(jetzt: number = Date.now()): boolean {
  return jetzt < CUP_REITER_BIS;
}

/** Boost des Spiels am heutigen Cup-Tag, 1 ohne und außerhalb der Cup-Tage. */
export function cupBoostHeute(stand: CupStand | null, spiel: string): number {
  if (stand?.phase !== 'laeuft') return 1;
  return stand.plan.find((p) => p.tag === stand.heute)?.boosts.find((b) => b.spiel === spiel)?.faktor ?? 1;
}

export type LeistenReiter = 'shop' | 'spiele' | 'spielen' | 'cup' | 'blatt' | 'clan';

/**
 * Reihenfolge der unteren Leiste. Während des Cups nimmt er den Platz von
 * BroRemote ein (Tom, 20.12.2026: „Cup ersetzt BroRemote, nur 5 Tabs"), damit
 * es bei den fünf Plätzen aus DESIGN.md bleibt. Nur mit der neuen Startseite
 * ist der zweite Platz BroRemote; ohne sie ist er die Spieleliste, die nicht
 * wegfallen darf — dort steht der Cup als sechster Reiter rechts neben Start.
 */
export function reiterFolge(cupSichtbar: boolean, neueStartseite: boolean): LeistenReiter[] {
  if (!cupSichtbar) return ['shop', 'spiele', 'spielen', 'blatt', 'clan'];
  return neueStartseite
    ? ['shop', 'cup', 'spielen', 'blatt', 'clan']
    : ['shop', 'spiele', 'spielen', 'cup', 'blatt', 'clan'];
}

/** Start des Cups: 1.1.2027, 0 Uhr Berlin (`CUP_START` in server/src/cup.ts). */
export const CUP_START_MS = Date.parse('2027-01-01T00:00:00+01:00');

/**
 * Was ein Sitz von Schwimmen sieht: die eigene Hand und die Mitte. Fremde
 * Hände bleiben verdeckt, bis aufgedeckt wird — in der Abrechnung liegen
 * alle offen (`wertung.haende`).
 */

import { type Karte, type LetzterZug, type Partie, type Phase, type Regeln, type Wertung, amZug, karteZu, pauseSitze, punkte } from './partie.js';

export interface WertungSicht extends Omit<Wertung, 'haende'> {
  readonly haende: readonly (readonly Karte[])[];
}

export interface SchwimmenSicht {
  readonly ich: number | null;
  readonly sitze: number;
  readonly phase: Phase;
  readonly runde: number;
  readonly geber: number;
  readonly amZug: number | null;
  readonly hand: readonly Karte[];
  /** Punkte der eigenen Hand — dieselbe Zählung wie beim Aufdecken. */
  readonly handPunkte: number;
  /**
   * Die offene Mitte. Während der Geberwahl leer: Dann liegt dort die zweite
   * Hand des Gebers verdeckt, und die sieht niemand — auch der Geber nicht
   * (Tom, 06.12.2026: „Die 3 anderen sind aber verdeckt“).
   */
  readonly mitte: readonly Karte[];
  /** Wie viele Karten verdeckt in der Mitte liegen (3 während der Geberwahl, sonst 0). */
  readonly mitteVerdeckt: number;
  readonly leben: readonly number[];
  readonly klopfer: number | null;
  readonly letzterZug: LetzterZug | null;
  /** Züge in dieser Runde — damit ein Bot an einem eingefahrenen Tisch aufdeckt. */
  readonly zuege: number;
  /** Darf ich gerade ziehen (tauschen, schieben, klopfen bzw. als Geber wählen)? */
  readonly dran: boolean;
  readonly kannKlopfen: boolean;
  readonly wertung: WertungSicht | null;
  readonly weiterOffen: readonly number[];
  readonly regeln: Regeln;
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
  readonly zuschauer: boolean;
}

export function sichtFuer(p: Partie, ich: number | null): SchwimmenSicht {
  const zug = amZug(p);
  const dran = ich !== null && zug === ich;
  const hand = ich !== null ? (p.haende[ich] ?? []) : [];
  return {
    ich,
    sitze: p.sitze,
    phase: p.phase,
    runde: p.runde,
    geber: p.geber,
    amZug: zug,
    hand: hand.map(karteZu),
    handPunkte: hand.length === 3 ? punkte(hand, p.regeln.asse) : 0,
    mitte: p.phase === 'geberwahl' ? [] : p.mitte.map(karteZu),
    mitteVerdeckt: p.phase === 'geberwahl' ? p.mitte.length : 0,
    leben: [...p.leben],
    klopfer: p.klopfer,
    letzterZug: p.letzterZug,
    zuege: p.zuege,
    dran,
    kannKlopfen: dran && p.phase === 'zug' && p.klopfer === null,
    wertung: p.wertung ? { ...p.wertung, haende: p.wertung.haende.map((h) => h.map(karteZu)) } : null,
    weiterOffen:
      p.phase === 'wertung' ? pauseSitze(p).filter((s) => !p.weiter.includes(s)) : [],
    regeln: p.regeln,
    botSitze: p.botSitze,
    verlassen: p.verlassen,
    fertig: p.fertig,
    zuschauer: ich === null,
  };
}

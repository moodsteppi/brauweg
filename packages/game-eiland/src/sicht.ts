/**
 * Die Sicht — seit dem 06.12.2026 ohne Nebel.
 *
 * Bis dahin war sie der halbe Reiz dieses Spiels: Sichtbar war das eigene
 * Gebiet und `sichtweite` Schritte darueber hinaus, der Rest ging als `null`
 * ueber die Leitung. Seit die Karte frei gewuerfelt und auf Fairness geprueft
 * wird (fairness.ts), sehen beide alles — eine faire Karte, die keiner sieht,
 * ist keine Taktik, sondern Glueck (docs/EILAND-UEBERARBEITUNG-2026-12-06.md,
 * E1).
 *
 * Was trotzdem NICHT mitgeht (game-api, Grundsatz 2 gilt weiter):
 *
 *   - die Zettel des Gegners (`wahl`): Gleichzeitigkeit lebt davon, dass man
 *     sie nicht kennt. Nur die eigene Auswahl steht hier.
 *   - der Hausnachschub (`nachschub` in partie.ts): Wer ihn haette, wuesste,
 *     wo das naechste Haus erscheint.
 *
 * Was ABSICHTLICH mitgeht: `punkte`, `gesammelt`, `kontingent` und `bereit`
 * je Sitz — wie viel der andere haelt, wie schnell er waechst und dass er
 * abgegeben hat, sieht man bei einem gleichzeitigen Zug auch am Tisch.
 */

import {
  type EilandAusgang,
  type EilandPartie,
  istBereit,
  kontingent,
  sieger,
  sitzeVon,
  waehlbare,
} from './partie.js';
import type { EilandVariante } from './regeln.js';

/*
 * Den Ausgang der letzten Runde gibt es seit dem 06.12.2026 ungekuerzt: Ohne
 * Nebel gibt es nichts mehr zu verbergen, was der Gegner genommen hat.
 */

export interface EilandSicht {
  /**
   * Der eigene Sitz, oder null fuer Zuschauer.
   *
   * Steht in der Sicht und nicht nur in der Nachrichtenhuelle, weil der BOT
   * nichts als die Sicht bekommt (`botAction` in game-api). Ohne diese Zahl
   * wuesste er nicht, welche Felder seine sind. Ein Leck ist es nicht: Die
   * eigene Sitznummer kennt man ohnehin.
   */
  readonly ich: number | null;
  readonly spalten: number;
  readonly zeilen: number;
  /**
   * Spielart dieses Tisches — seit dem 06.12.2026 immer `klar`. Bleibt in der
   * Sicht, weil ein Client von vorher es liest; die Kennung ist dieselbe wie
   * in der Spielart-Liste (spielarten.ts).
   */
  readonly variante: EilandVariante;
  /**
   * Gelaende je Platz: 0 Gras, 1 Wasser, 2 Berg, 3 Fluss (karte.ts). Seit
   * dem 06.12.2026 nie mehr null — es gibt keinen Nebel.
   */
  readonly gelaende: readonly number[];
  /**
   * Flussrichtungen je Platz als Bitmaske: 1 oben, 2 rechts, 4 unten,
   * 8 links (`OBEN`/`RECHTS`/`UNTEN`/`LINKS` in karte.ts); 0 auf jedem Feld,
   * das kein Fluss ist. Ein Bit sagt: Das Flussband laeuft von hier zu
   * diesem Nachbarn weiter. Zeigt es ueber den Kartenrand oder auf einen
   * See, muendet der Fluss dort. Steht in der Sicht, damit der Client das
   * Band zeichnet, ohne die Kette selbst zu erraten.
   */
  readonly flussRichtungen: readonly number[];
  /** Ornamentart je Platz, null wenn keins da ist. */
  readonly ornament: readonly (number | null)[];
  /**
   * Eingesammelte Ornamente, die als Bauwerk auf dem Feld stehen geblieben
   * sind. Ein Bauwerk steht immer auf besetztem Land.
   */
  readonly bauwerk: readonly (number | null)[];
  /** Wem ein Platz gehoert, sonst null. */
  readonly besitzer: readonly (number | null)[];
  readonly punkte: Readonly<Record<number, number>>;
  readonly gesammelt: Readonly<Record<number, number>>;
  /** Felder je Runde, je Sitz. Oeffentlich, siehe oben. */
  readonly kontingent: Readonly<Record<number, number>>;
  readonly bereit: Readonly<Record<number, boolean>>;
  /** Die eigene, noch geheime Auswahl. Bei Zuschauern leer. */
  readonly wahl: readonly number[];
  /** Was jetzt anwaehlbar waere. Der Client rechnet das nicht selbst aus. */
  readonly waehlbar: readonly number[];
  readonly runde: number;
  /** Ausgang der letzten Runde. */
  readonly letzte: EilandAusgang | null;
  readonly fertig: boolean;
  readonly sieger: number | null;
  readonly leftSeats: readonly number[];
  /** true = neutrale Zuschauersicht. */
  readonly zuschauer: boolean;
}

function grundsicht(
  partie: EilandPartie,
  ich: number | null,
): Omit<
  EilandSicht,
  'wahl' | 'waehlbar'
> {
  const kontingente: Record<number, number> = {};
  const bereit: Record<number, boolean> = {};
  for (const sitz of sitzeVon(partie)) {
    kontingente[sitz] = kontingent(partie, sitz);
    bereit[sitz] = istBereit(partie, sitz);
  }
  return {
    ich,
    spalten: partie.regeln.spalten,
    zeilen: partie.regeln.zeilen,
    variante: partie.regeln.variante,
    gelaende: partie.gelaende,
    flussRichtungen: partie.flussRichtungen,
    ornament: partie.ornament,
    bauwerk: partie.bauwerk,
    besitzer: partie.besitzer,
    letzte: partie.letzte,
    punkte: partie.punkte,
    gesammelt: partie.gesammelt,
    kontingent: kontingente,
    bereit,
    runde: partie.runde,
    fertig: partie.fertig,
    sieger: sieger(partie),
    leftSeats: partie.leftSeats,
    zuschauer: ich === null,
  };
}

/** Sicht eines Sitzes: die ganze Karte, dazu der eigene Zettel. */
export function sichtFuer(partie: EilandPartie, sitz: number): EilandSicht {
  return {
    ...grundsicht(partie, sitz),
    wahl: partie.wahl[sitz] ?? [],
    waehlbar: waehlbare(partie, sitz),
  };
}

/**
 * Zuschauersicht: dieselbe Karte, kein Zettel. Seit es keinen Nebel gibt,
 * erfaehrt ein Zuschauer nichts, was nicht beide Spieler ohnehin sehen —
 * ausser den Zetteln, und die bekommt er nicht.
 */
export function zuschauerSicht(partie: EilandPartie): EilandSicht {
  return {
    ...grundsicht(partie, null),
    wahl: [],
    waehlbar: [],
  };
}

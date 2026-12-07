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
  type EilandAutoEndeFeld,
  type EilandPartie,
  istBereit,
  kontingent,
  preis,
  sieger,
  sitzeVon,
  waehlbare,
  ziele,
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
  /**
   * Stufe je Platz: 0 frei, 1 eingenommen, 2 verstaerkt (fuer immer eigen).
   * Seit dem 06.12.2026.
   */
  readonly stufe: readonly number[];
  /** Umkaempft (halb/halb) je Platz, nur bei freien Feldern wahr. */
  readonly umkaempft: readonly boolean[];
  /** Bruecke je Platz: ein eingenommenes Flussfeld. */
  readonly bruecke: readonly boolean[];
  /**
   * Halbe Bruecke je Platz: der Sitz, der auf diesem Fluss schon eine Kachel
   * Baufortschritt liegen hat, sonst null (zweite Regelrunde, 06.12.2026).
   * Beide sehen ihn — er liegt offen auf der Karte, wie jede Bruecke.
   */
  readonly bau: readonly (number | null)[];
  readonly punkte: Readonly<Record<number, number>>;
  readonly gesammelt: Readonly<Record<number, number>>;
  /** Felder je Runde, je Sitz. Oeffentlich, siehe oben. */
  readonly kontingent: Readonly<Record<number, number>>;
  readonly bereit: Readonly<Record<number, boolean>>;
  /** Die eigene, noch geheime Auswahl. Bei Zuschauern leer. */
  readonly wahl: readonly number[];
  /**
   * Freie oder umkaempfte Felder am eigenen Rand: Einnehmen. Der Client
   * rechnet das nicht selbst aus. Leer nach der Abgabe und fuer Zuschauer.
   */
  readonly waehlbar: readonly number[];
  /** Gegnerische Stufe-1-Felder am eigenen Rand: Erobern (Bruecken eingeschlossen). */
  readonly angreifbar: readonly number[];
  /**
   * Eigene Stufe-1-Felder: Kacheln darauf verteidigen, ab zwei verstaerken
   * sie (ausser auf einer Bruecke — dort nur Verteidigung).
   */
  readonly verstaerkbar: readonly number[];
  /**
   * KETTE: freies Land eine Reihe hinter dem Rand, je Feld die Randziele, an
   * denen es haengt (siehe `ziele` in partie.ts). Ein Kettenfeld ist Ziel,
   * sobald eines seiner vorderen Felder auf dem Zettel steht — der
   * Bildschirm schlaegt das hier nach, statt Nachbarn zu zaehlen. Leer nach
   * der Abgabe und fuer Zuschauer.
   */
  readonly kette: Readonly<Record<number, readonly number[]>>;
  /**
   * Was ein Feld den eigenen Sitz ohne Gegenwehr kostet, damit etwas geschieht
   * (Einnehmen 1, Fluss ohne Bruecke 2, Erobern 2, Bruecke 1, Verstaerken 2),
   * 0 wo man nichts bewirkt. Je Platz; bei Zuschauern ueberall 0.
   */
  readonly preis: readonly number[];
  readonly runde: number;
  /** Ausgang der letzten Runde. */
  readonly letzte: EilandAusgang | null;
  readonly fertig: boolean;
  readonly sieger: number | null;
  readonly leftSeats: readonly number[];
  /**
   * Was das automatische Ende verteilt hat, in Wellen (E2) — nur nach einem
   * solchen Ende, sonst null. Wie bei Filler: Die Partie ist entschieden, der
   * Rest wird abgeholt, und der Bildschirm spielt das als Welle ab.
   */
  readonly autoEnde: readonly EilandAutoEndeFeld[] | null;
  /** Freie Felder, die nach dem automatischen Ende niemandem gehoeren; sonst null. */
  readonly autoEndeNeutral: readonly number[] | null;
  /** true = neutrale Zuschauersicht. */
  readonly zuschauer: boolean;
}

function grundsicht(
  partie: EilandPartie,
  ich: number | null,
): Omit<
  EilandSicht,
  'wahl' | 'waehlbar' | 'angreifbar' | 'verstaerkbar' | 'kette' | 'preis'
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
    stufe: partie.stufe,
    umkaempft: partie.umkaempft,
    bruecke: partie.bruecke,
    bau: partie.bau ?? partie.besitzer.map(() => null),
    letzte: partie.letzte,
    punkte: partie.punkte,
    gesammelt: partie.gesammelt,
    kontingent: kontingente,
    bereit,
    runde: partie.runde,
    fertig: partie.fertig,
    sieger: sieger(partie),
    leftSeats: partie.leftSeats,
    /*
     * Nach dem Ende ohne Filter: Die Verteilung betrifft das Brett, das ab
     * jetzt ohnehin jeder sieht, und eine halbe Welle ergaebe kein Bild.
     */
    autoEnde: partie.autoEnde ?? null,
    autoEndeNeutral: partie.autoEndeNeutral ?? null,
    zuschauer: ich === null,
  };
}

/** Sicht eines Sitzes: die ganze Karte, dazu der eigene Zettel. */
export function sichtFuer(partie: EilandPartie, sitz: number): EilandSicht {
  return {
    ...grundsicht(partie, sitz),
    wahl: partie.wahl[sitz] ?? [],
    waehlbar: waehlbare(partie, sitz),
    angreifbar: partie.bereit[sitz] ? [] : [...ziele(partie, sitz).angreifen],
    verstaerkbar: partie.bereit[sitz] ? [] : [...ziele(partie, sitz).eigene],
    kette: partie.bereit[sitz] ? {} : ziele(partie, sitz).kette,
    preis: partie.gelaende.map((_, platz) => preis(partie, sitz, platz)),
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
    angreifbar: [],
    verstaerkbar: [],
    kette: {},
    preis: partie.gelaende.map(() => 0),
  };
}

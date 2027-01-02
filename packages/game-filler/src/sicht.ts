/**
 * Die gefilterte Sicht — und damit die ganze Abwandlung dieses Spiels.
 *
 * Im Vorbild liegt das Brett offen. Hier sieht ein Spieler nur das EIGENE
 * Gebiet und die Felder, die daran grenzen; alles andere bleibt grau. Das ist
 * kein Anzeigetrick: Die Farben stehen gar nicht erst in der Nachricht, die
 * an den Client geht (game-api, Grundsatz 2). Wer die Entwicklerkonsole
 * aufmacht, findet dort `null` — sonst waere die Abwandlung an dem Tag
 * erledigt, an dem der Erste nachsieht.
 *
 * Was ABSICHTLICH mitgeht:
 *
 *   - `grau`: der Farbton, in dem ein verdecktes Feld gezeichnet wird. Er ist
 *     unabhaengig aus der Saat gezogen (siehe partie.ts) und verraet nichts.
 *     Ohne ihn waere der Nebel eine Flaeche statt eines Rasters.
 *   - `farbe` je Sitz: Die Regel "die Farbe des Gegners ist gesperrt" laesst
 *     sich nicht befolgen, ohne sie zu kennen. Im Vorbild steht sie als
 *     ausgegrautes Feld unter dem Brett, hier genauso.
 *   - `punkte` je Sitz: Der Punktestand steht im Vorbild oben ueber dem
 *     Brett. Er sagt, WIE VIELE Felder der Gegner haelt, nicht welche.
 */

import type { AutoEndeFeld, FillerPartie } from './partie.js';
import { gesperrteFarben, mauerSperre, moeglicheBarrieren, nachbarn, sieger, sitzeVon } from './partie.js';
import {
  type FillerVariante,
  liegtOffen,
  mauernJeZug,
  mitBarrieren,
  punkteZuschlagSitz1,
} from './regeln.js';

export interface FillerSicht {
  /**
   * Der eigene Sitz, oder null fuer Zuschauer.
   *
   * Steht in der Sicht und nicht nur in der Nachrichtenhuelle
   * (`ViewMessage.seat`), weil der BOT nichts als die Sicht bekommt
   * (`botAction` in game-api). Ohne diese Zahl wuesste er nicht, welche
   * Felder seine sind, und koennte nicht einmal anfangen zu rechnen. Ein Leck
   * ist es nicht: Die eigene Sitznummer kennt man ohnehin.
   */
  readonly ich: number | null;
  readonly spalten: number;
  readonly zeilen: number;
  readonly farbzahl: number;
  /**
   * Spielart dieses Tisches.
   *
   * Der Client zeichnet in beiden Faellen dasselbe — was er nicht weiss,
   * malt er grau —, aber er soll es BENENNEN koennen ("Nebel" am Kopf des
   * Bretts). Und ohne dieses Feld liesse sich nach einem Neuladen nicht mehr
   * sagen, an welchem Tisch man eigentlich sitzt.
   */
  readonly variante: FillerVariante;
  /** Farbnummer je Platz — nur fuer sichtbare Plaetze, sonst null. */
  readonly feld: readonly (number | null)[];
  /** Grauton je Platz, fuer die Zeichnung verdeckter Felder. */
  readonly grau: readonly number[];
  /** Wem ein Platz gehoert — nur fuer sichtbare Plaetze, sonst null. */
  readonly besitzer: readonly (number | null)[];
  /** Gebietsfarbe je Sitz. Oeffentlich, siehe oben. */
  readonly farbe: Readonly<Record<number, number>>;
  readonly punkte: Readonly<Record<number, number>>;
  /**
   * So viele Punkte bekommt Sitz 1 (der Nachziehende) in der Wertung dazu —
   * 0, wo der Regelsatz keinen Zuschlag kennt (seit dem 07.11.2026, Klar:
   * 2). `punkte` bleibt das Brett; wer gewonnen hat, steht schon in
   * `sieger`. Die Zahl steht trotzdem hier, damit der Bildschirm einen Stand
   * wie 28 : 28 erklaeren KANN ("Verloren" bei Gleichstand auf dem Brett),
   * ohne den Zuschlag aus dem Regelsatz nachzurechnen.
   */
  readonly punkteZuschlagSitz1: number;
  /**
   * Wer den Zuschlag bekommt: der Nachziehende. Bis zum 07.12.2026 immer
   * Sitz 1 (daher der Name oben); seitdem lost die Saat, wer anfaengt.
   */
  readonly nachziehender: number;
  readonly dran: number;
  readonly zug: number;
  readonly fertig: boolean;
  readonly sieger: number | null;
  readonly leftSeats: readonly number[];
  /** true = neutrale Zuschauersicht. */
  readonly zuschauer: boolean;
  /**
   * Gesetzte Barrieren als Plaetzepaare. Oeffentlich in jeder Sicht: Eine Wand
   * steht sichtbar auf dem Brett, sie zu verstecken waere kein Geheimnis,
   * sondern eine Falle.
   *
   * Auch in der Spielart `nebel` ginge das — dort gibt es nur keine.
   */
  readonly barrieren: readonly (readonly [number, number])[];
  /** Wie viele Barrieren jedem Sitz noch bleiben. */
  readonly barrierenUebrig: Readonly<Record<number, number>>;
  /**
   * Wohin DIESER Sitz gerade eine Barriere setzen duerfte.
   *
   * Sie steht in der Sicht, damit der Client die Einsperr-Regel nicht
   * nachbaut (CLAUDE.md: "Der Client bildet keine Regel nach"). Sie zu
   * rechnen heisst, je Kante einmal ueber das Brett zu laufen — deshalb steht
   * sie nur da, wenn sie gebraucht wird: in der Spielart `build`, beim Sitz
   * am Zug, solange er noch Barrieren hat.
   */
  readonly barrierenMoeglich?: readonly (readonly [number, number])[];
  /**
   * Plaetze der Sternfelder. Oeffentlich in jeder Sicht, auch im Nebel —
   * dort gibt es nur keine. Der Client malt den Stern auf das Feld; was das
   * Feld bringt, rechnet das Modul (siehe STERN_BONUS in partie.ts).
   */
  readonly sterne: readonly number[];
  /**
   * Wie viele Zuege der Eroeffnung noch mauerfrei sind, ueber beide Sitze
   * gezaehlt. 0, sobald gebaut werden darf — und immer 0 ohne Mauern.
   *
   * Steht in der Sicht, damit der Client die Zahl auf das Schloss schreibt,
   * statt sie aus `zug` nachzurechnen: Die Drei ist eine Regel des Moduls.
   */
  readonly mauerSperre: number;
  /**
   * Wie viele Mauern ein Zug hoechstens setzen darf: 1, in Extreme seit dem
   * 05.11.2026 2 — und 0 ohne Mauern. Aus dem Regelsatz des TISCHES, nicht
   * aus der Vorgabe: Ein Extreme-Tisch von vorher bleibt bei einer.
   */
  readonly mauernJeZug: number;
  /**
   * Wie viele Mauern der Sitz am Zug in diesem Zug schon gesetzt hat. Mit
   * `mauernJeZug` zusammen ergibt das die Anzeige "noch eine Mauer in diesem
   * Zug" — gerechnet wird beides im Modul.
   */
  readonly mauernDiesenZug: number;
  /**
   * Wie viele Mauern ein Feld hoechstens tragen darf, der Spielfeldrand
   * zaehlt mit (Regelsatz `mauernJeFeld`, Extreme seit dem 06.11.2026) — 0,
   * wo es keine Grenze gibt. Aus dem Regelsatz des TISCHES wie `mauernJeZug`.
   *
   * Der Bot braucht die Zahl, um abzuwaegen, ob eine Mauer dem Gegner die
   * Plaetze nimmt, an denen er IHN spaeter versperren koennte (bot.ts). Welche
   * Kanten erlaubt sind, rechnet trotzdem nur das Modul (`barrierenMoeglich`).
   */
  readonly mauernJeFeld: number;
  /**
   * Sitze, die in ihrem naechsten (oder gerade laufenden) Zug keine Mauer
   * setzen duerfen, weil sie im Zug davor die volle Zahl gebaut haben.
   * Oeffentlich: Man sieht dem Gegner an, dass er gerade nicht bauen kann,
   * genau wie man seine Mauern sieht. Leer, wo es nur eine Mauer je Zug gibt.
   */
  readonly mauerPause: readonly number[];
  /**
   * Wer aufgegeben hat, oder null. Steht da, damit der Bildschirm das Ende
   * BENENNEN kann ("aufgegeben" statt eines Punktestands, der zum Sieger
   * nicht passt) — wer gewonnen hat, steht schon in `sieger`.
   */
  readonly aufgegeben: number | null;
  /**
   * Wer zu viert aufgegeben hat und ausgeschieden ist, in der Reihenfolge des
   * Ausstiegs (seit dem 26.11.2026) — leer, solange alle mitspielen, und zu
   * zweit immer. Der Bildschirm streicht diese Sitze im Kopf durch und
   * bietet ihnen kein Aufgeben mehr an; der Bot laesst sie als Gegner weg.
   */
  readonly ausgeschieden: readonly number[];
  /**
   * Die Farben, die gerade niemand waehlen darf: die Gebietsfarben der Sitze,
   * die noch mitspielen (`gesperrteFarben` in partie.ts).
   *
   * Steht hier, seit ein Ausgeschiedener seine Farbe freigibt (26.11.2026):
   * Bis dahin war "alle Werte aus `farbe`" dasselbe, und Bildschirm wie Bot
   * rechneten es selbst. Mit dem Ausscheiden waere das eine zweite Fassung
   * der Regel gewesen — der Knopf einer erlaubten Farbe bliebe grau.
   */
  readonly gesperrt: readonly number[];
  /**
   * Die Felder, die das automatische Ende verteilt hat, in Abspielreihenfolge
   * (ringweise vom jeweiligen Gebiet aus) — nur in einer Partie, die so zu
   * Ende ging, und erst, wenn sie zu Ende IST.
   *
   * Erst dann, weil die Liste Plaetze und Besitzer nennt: Im Nebel verriete
   * sie vorher, wo der Gegner sein Revier hat. Nach dem Ende ist das kein
   * Geheimnis mehr. Der Bildschirm spielt sie als Welle ab; welche Felder
   * dazugehoeren, rechnet allein das Modul.
   */
  readonly autoEnde?: readonly AutoEndeFeld[];
  /**
   * Die freien Felder, die nach dem automatischen Ende niemandem gehoeren,
   * aufsteigend (seit dem 06.12.2026) — nur neben `autoEnde`, nur an Tischen
   * mit dem Ende "sobald der Sieg feststeht" und erst nach dem Ende.
   *
   * Seitdem bleiben umkaempfte Felder liegen (Niklas: sie werden nicht
   * verteilt), dazu die Loecher, die niemand mehr erreichte. Der Bildschirm
   * zeichnet sie grau. Er koennte sie auch aus `besitzer` lesen — aber nur,
   * weil am Ende zufaellig der Nebel faellt; welche Felder als neutral
   * gelten, sagt das Modul.
   */
  readonly autoEndeNeutral?: readonly number[];
}

/**
 * Sichtbar ist ein Platz, wenn er mir gehoert oder an eines meiner Felder
 * grenzt.
 *
 * "Grenzt" heisst orthogonal, genau wie beim Schlucken. Diagonal mitzuzeigen
 * waere kein Fehler in der Anzeige, sondern in der Regel: Man saehe Felder,
 * die man in diesem Zug gar nicht erreichen kann.
 */
function sichtbareplaetze(partie: FillerPartie, sitz: number): boolean[] {
  const { spalten, zeilen } = partie.regeln;
  /*
   * Offene Spielart: alles sichtbar. Das ist der EINZIGE Unterschied zwischen
   * den beiden Modi — Regeln, Zuege, Bot und Brettaufbau sind identisch. Wer
   * hier einen zweiten Unterschied einbaut, hat zwei Spiele statt einem.
   *
   * Nach dem Ende liegt auch im Nebel alles offen: Zu verbergen gibt es dann
   * nichts mehr, und man will sehen, wie der andere stand.
   */
  if (partie.fertig || liegtOffen(partie.regeln.variante)) return partie.besitzer.map(() => true);
  const sichtbar = partie.besitzer.map((b) => b === sitz);
  for (let platz = 0; platz < partie.besitzer.length; platz++) {
    if (partie.besitzer[platz] !== sitz) continue;
    for (const n of nachbarn(platz, spalten, zeilen)) sichtbar[n] = true;
  }
  return sichtbar;
}

function grundsicht(
  partie: FillerPartie,
  ich: number | null,
): Omit<FillerSicht, 'feld' | 'besitzer'> {
  return {
    ich,
    spalten: partie.regeln.spalten,
    zeilen: partie.regeln.zeilen,
    farbzahl: partie.regeln.farben,
    variante: partie.regeln.variante,
    grau: partie.grau,
    farbe: partie.farbe,
    punkte: partie.punkte,
    punkteZuschlagSitz1: punkteZuschlagSitz1(partie.regeln),
    nachziehender: partie.nachziehender ?? sitzeVon(partie)[1] ?? 1,
    dran: partie.dran,
    zug: partie.zug,
    fertig: partie.fertig,
    sieger: sieger(partie),
    leftSeats: partie.leftSeats,
    zuschauer: ich === null,
    barrieren: partie.barrieren.map((k) => {
      const [a, b] = k.split(':');
      return [Number(a), Number(b)] as const;
    }),
    barrierenUebrig: partie.barrierenUebrig,
    sterne: partie.sterne,
    mauerSperre: mitBarrieren(partie.regeln.variante) ? mauerSperre(partie) : 0,
    mauernJeZug: mitBarrieren(partie.regeln.variante) ? mauernJeZug(partie.regeln) : 0,
    mauernDiesenZug: partie.mauernDiesenZug,
    mauernJeFeld: mitBarrieren(partie.regeln.variante) ? (partie.regeln.mauernJeFeld ?? 0) : 0,
    mauerPause: partie.mauerPause,
    aufgegeben: partie.aufgegeben,
    ausgeschieden: partie.ausgeschieden ?? [],
    gesperrt: gesperrteFarben(partie),
    // Nie vor dem Ende, auch wenn das Feld nur am fertigen Zustand haengt:
    // Die Sicht ist die einzige Stelle, an der der Nebel gehalten wird.
    ...(partie.fertig && partie.autoEnde !== undefined ? { autoEnde: partie.autoEnde } : {}),
    ...(partie.fertig && partie.autoEndeNeutral !== undefined
      ? { autoEndeNeutral: partie.autoEndeNeutral }
      : {}),
  };
}

/**
 * Sicht eines Sitzes.
 *
 * Anders als bei einem Kartenspiel unterscheiden sich die beiden Sichten
 * nicht in der Hand, sondern im AUSSCHNITT: Jeder sieht seinen eigenen Rand.
 * Am Ende der Partie faellt der Nebel (`sichtbareplaetze`).
 */
export function sichtFuer(partie: FillerPartie, sitz: number): FillerSicht {
  const sichtbar = sichtbareplaetze(partie, sitz);
  const moeglich =
    !partie.fertig && partie.dran === sitz ? moeglicheBarrieren(partie, sitz) : [];
  return {
    ...grundsicht(partie, sitz),
    feld: partie.feld.map((f, platz) => (sichtbar[platz] ? f : null)),
    besitzer: partie.besitzer.map((b, platz) => (sichtbar[platz] ? b : null)),
    // Leere Liste weglassen statt mitschicken: Ein Feld, das in den meisten
    // Sichten nie etwas bedeutet, laedt zum Fehlschluss "es gibt hier keine
    // Barrieren" ein — dabei heisst es nur "du kannst gerade keine setzen".
    ...(moeglich.length > 0 ? { barrierenMoeglich: moeglich } : {}),
  };
}

/**
 * Zuschauersicht.
 *
 * Sie zeigt die BESITZVERHAELTNISSE vollstaendig — man soll den Gebieten beim
 * Wachsen zusehen koennen —, aber von keinem freien Feld die Farbe. Genau die
 * ist das Geheimnis der Partie, und ein Zuschauer mit Fernblick waere ein
 * perfekter Komplize: Er muesste einem Spieler nur sagen, welche Farbe hinter
 * seinem Rand liegt.
 *
 * Dass die Gebietsformen dabei sichtbar werden, ist der bewusst in Kauf
 * genommene Rest. Sie sagen nur, wo nichts mehr zu holen ist — und wie gross
 * sie sind, steht ohnehin als Punktzahl ueber dem Brett.
 */
export function zuschauerSicht(partie: FillerPartie): FillerSicht {
  // In der offenen Spielart gibt es nichts zu verbergen: Dort liegt das Brett
  // fuer die Spieler ohnehin offen, ein Zuschauer erfaehrt also nichts, was
  // nicht schon beide wissen. Nach dem Ende gilt das fuer jede Spielart.
  const offen = partie.fertig || liegtOffen(partie.regeln.variante);
  return {
    ...grundsicht(partie, null),
    feld: partie.feld.map((f, platz) =>
      offen || partie.besitzer[platz] !== null ? f : null,
    ),
    besitzer: partie.besitzer,
  };
}

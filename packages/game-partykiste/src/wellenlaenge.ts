/**
 * Wellenlaenge — seit dem 06.12.2026 (Robins Entscheidung).
 *
 * Eine Skala mit zwei Polen („Unterschaetzt – Ueberschaetzt"), ein geheimes
 * Ziel darauf (5 bis 95). Ein Hinweisgeber kennt das Ziel und nennt laut ein
 * Beispiel, das seiner Meinung nach genau dort liegt; alle anderen stellen
 * gleichzeitig ihren Zeiger. Je naeher, desto mehr Punkte — und der Geber
 * bekommt den gerundeten Schnitt seiner Rater, also lohnt sich ein Hinweis,
 * den der ganze Tisch versteht.
 *
 * ZWEI SCHRITTE:
 *
 *   hinweis — nur der Geber ist dran, nur ER sieht das Ziel (sicht.ts). Er
 *             sagt den Hinweis laut und tippt `hinweisGesagt`. Getippt wird
 *             der Hinweis nicht: Am Tisch wird geredet, und ein Textfeld
 *             machte aus einem Partyspiel eine Chatrunde.
 *   raten   — alle ausser dem Geber gleichzeitig (`zeiger`). Wie beim
 *             Schaetzen ist die Aktion nicht aufzaehlbar: `legalActions` bleibt
 *             leer, der Bildschirm baut sie aus dem Regler.
 *
 * Der Geber geht reihum, und zwar unter den MENSCHEN (`zehnSprecher` wie bei
 * „10 Sekunden"): Ein Bot kann keinen Hinweis sagen. Nur an einem Tisch ganz
 * ohne Menschen gibt ein Bot — dann ist es eine Runde, die nur noch zaehlt.
 * Im Team-Abend wechseln dabei die Lager.
 *
 * Wie zeitdruck.ts: Die Funktionen hier werfen nicht. Ein Regelverstoss kommt
 * als Zeichenkette zurueck, dasselbe Objekt heisst wirkungslos; aus
 * `partie.ts` kommen nur Typen.
 */

import type { PartykistePartie, RundenBasis } from './partie.js';
import { PUNKTE, SCHLUECKE, WELLE_FERN, WELLE_MITTEL, WELLE_NAH, type PartykisteAktion } from './regeln.js';

export interface WellenlaengeRunde extends RundenBasis {
  readonly art: 'wellenlaenge';
  readonly skalaId: string;
  readonly links: string;
  readonly rechts: string;
  /** 5 bis 95, aus der Saat. Bis zum Ergebnis sieht es nur der Geber. */
  readonly ziel: number;
  readonly geber: number;
  readonly schritt: 'hinweis' | 'raten';
  /** Je Sitz der Zeiger 0–100, null = keiner. Der Geber hat nie einen. */
  readonly zeiger: readonly (number | null)[];
}

export interface WellenlaengeSicht {
  readonly art: 'wellenlaenge';
  readonly links: string;
  readonly rechts: string;
  readonly geber: number;
  readonly schritt: 'hinweis' | 'raten';
  /** Das Ziel — fuer den Geber, und fuer alle erst im Ergebnis. Sonst null. */
  readonly ziel: number | null;
  /** Der eigene Zeiger, null solange keiner (und immer beim Zuschauer). */
  readonly meinZeiger: number | null;
  /** Wer schon gezeigt hat — nicht, wohin. */
  readonly abgegeben: readonly number[];
  /** Erst im Ergebnis: alle Zeiger. */
  readonly zeiger: readonly (number | null)[] | null;
}

/** Die Rater dieser Runde: alle Anwesenden ausser dem Geber. */
export function wellenRater(partie: PartykistePartie, runde: WellenlaengeRunde): number[] {
  const raus = new Set(partie.ausgestiegen);
  const liste: number[] = [];
  for (let s = 0; s < partie.sitze; s++) if (s !== runde.geber && !raus.has(s)) liste.push(s);
  return liste;
}

export function wellenAmZug(partie: PartykistePartie, runde: WellenlaengeRunde): number | null {
  if (runde.schritt === 'hinweis') return partie.ausgestiegen.includes(runde.geber) ? null : runde.geber;
  return wellenRater(partie, runde).find((s) => runde.zeiger[s] === null) ?? null;
}

/**
 * Was `weiter()` tun soll. Ist der Geber im Hinweisschritt weg, gibt es
 * keinen Hinweis mehr, auf den jemand zeigen koennte — die Runde wird
 * abgerechnet, ohne dass jemand etwas bekommt oder trinkt (`werteWelle`).
 */
export function wellenSchritt(partie: PartykistePartie, runde: WellenlaengeRunde): 'werten' | 'ruhe' {
  if (runde.schritt === 'hinweis') return partie.ausgestiegen.includes(runde.geber) ? 'werten' : 'ruhe';
  return wellenAmZug(partie, runde) === null ? 'werten' : 'ruhe';
}

export function wellenZug(
  partie: PartykistePartie,
  runde: WellenlaengeRunde,
  sitz: number,
  aktion: PartykisteAktion,
): PartykistePartie | string {
  if (runde.schritt === 'hinweis') {
    if (aktion.art !== 'hinweisGesagt') return 'erst sagt der Hinweisgeber seinen Hinweis';
    if (sitz !== runde.geber) return 'den Hinweis gibt der Hinweisgeber';
    return { ...partie, runde: { ...runde, schritt: 'raten', fertig: [] } };
  }
  if (aktion.art !== 'zeiger') return 'jetzt wird gezeigt';
  if (sitz === runde.geber) return 'der Hinweisgeber zeigt nicht mit';
  if (typeof aktion.wert !== 'number' || !Number.isFinite(aktion.wert) || aktion.wert < 0 || aktion.wert > 100) {
    return 'der Zeiger steht zwischen 0 und 100';
  }
  if (runde.zeiger[sitz] !== null) return partie;
  const zeiger = [...runde.zeiger];
  zeiger[sitz] = aktion.wert;
  return { ...partie, runde: { ...runde, zeiger, fertig: [...runde.fertig, sitz] } };
}

/** Die Punkte fuer einen Abstand zum Ziel. */
export function wellenPunkte(abstand: number): number {
  if (abstand <= WELLE_NAH) return PUNKTE.wellenNah;
  if (abstand <= WELLE_MITTEL) return PUNKTE.wellenMittel;
  if (abstand <= WELLE_FERN) return PUNKTE.wellenFern;
  return 0;
}

/**
 * Rechnet ab. Ein Rater ohne Zeiger gilt als unendlich weit weg — wie beim
 * Schaetzen: Er bekommt nichts und trinkt mit den Weitesten, sonst waere
 * Nichtstun bei einem schlechten Hinweis die sichere Wahl. Liegt kein
 * einziger Rater innerhalb von WELLE_FERN, war der Hinweis daneben, und der
 * Geber trinkt mit.
 */
export function werteWelle(
  runde: WellenlaengeRunde,
  dabei: readonly number[],
  schluck: (wert: number) => number,
  punkte: number[],
  schlucke: number[],
): void {
  /* Kein Hinweis (der Geber ging vorher): Niemand konnte zeigen, also zaehlt die Runde nicht. */
  if (runde.schritt === 'hinweis') return;
  const rater = dabei.filter((s) => s !== runde.geber);
  if (rater.length === 0) return;
  const abstand = rater.map((s) => {
    const z = runde.zeiger[s];
    return z === null || z === undefined ? Number.POSITIVE_INFINITY : Math.abs(z - runde.ziel);
  });
  let summe = 0;
  rater.forEach((s, i) => {
    const p = wellenPunkte(abstand[i]!);
    punkte[s] = p;
    summe += p;
  });
  const weitester = Math.max(...abstand);
  rater.forEach((s, i) => {
    if (abstand[i] === weitester) schlucke[s] = schluck(SCHLUECKE.wellenWeitester);
  });
  if (dabei.includes(runde.geber)) {
    punkte[runde.geber] = Math.round(summe / rater.length);
    if (!abstand.some((a) => a <= WELLE_FERN)) schlucke[runde.geber] = schluck(SCHLUECKE.wellenGeberDaneben);
  }
}

export function wellenSicht(runde: WellenlaengeRunde, sitz: number, auf: boolean): WellenlaengeSicht {
  const zuschauer = sitz < 0;
  return {
    art: 'wellenlaenge',
    links: runde.links,
    rechts: runde.rechts,
    geber: runde.geber,
    schritt: runde.schritt,
    /* Das Ziel ist das Geheimnis der Runde: nur der Geber, und alle erst im Ergebnis. */
    ziel: auf || (!zuschauer && sitz === runde.geber) ? runde.ziel : null,
    meinZeiger: zuschauer ? null : (runde.zeiger[sitz] ?? null),
    abgegeben: runde.schritt === 'raten' ? runde.fertig : [],
    zeiger: auf ? runde.zeiger : null,
  };
}

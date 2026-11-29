/**
 * Die Partie am echten Tisch als `Buehnenquelle` — die Brücke zwischen der
 * 3D-Bühne und dem Gleichschritt (`Golfnetz`, `Gleichschritt`).
 *
 * Die Bühne weiß nicht, ob hinter ihr ein örtlicher Lauf (lauf.ts) oder ein
 * Tisch mit acht Geräten steht. Diese Klasse rechnet deshalb NICHTS selbst:
 *  - der Zustand ist der lebende Zustand des Kerns (`Golfnetz.kern`);
 *  - die Zeit ist die Wanduhr des Netzes (`taktJetzt`) — `vor()` rechnet den
 *    Kern nur bis dorthin vor, wie es bisher die Bildschleife in
 *    screens/Golf.tsx tat;
 *  - ein Schlag geht über `Golfnetz.schlage`, also erst in den eigenen Kern
 *    und dann auf die Leitung, gerundet wie eh und je.
 *
 * **Der Kern kann wechseln.** Nach einer Abweisung baut `Golfnetz` ihn aus
 * der Serverliste neu auf (`baueKern`). Deshalb hält diese Klasse nie den
 * Kern fest, sondern fragt ihn bei jedem Aufruf neu ab. Gibt es gerade
 * keinen (unbekannte Bahnen), bleibt der letzte bekannte Zustand stehen —
 * die Bühne friert ein, statt abzustürzen.
 *
 * **Weiche Ballorte** wie im örtlichen Lauf: zwischen dem Zustand des
 * Vortakts (`Gleichschritt.vorher`, kommt aus dem Ringpuffer) und dem
 * aktuellen, mit dem Bruchteil des laufenden Takts (`Golfnetz.taktBruch`).
 * Springt ein Ball weiter, als er in einem Takt rollen kann (Wasser, Portal,
 * Tausch, neues Loch), wird nicht überblendet — sonst flöge er als Strich
 * quer über die Bahn.
 */

import { einsetzenErlaubt } from '../faehigkeit';
import type { Karte } from '../karte';
import type { Golfnetz } from '../netz';
import { type Effektereignis, type Partiezustand, ballHoehe, schlagErlaubt } from '../physik';
import type { Buehnenquelle } from './quelle';

/** Springt ein Ball weiter als das je Takt, wird nicht überblendet (wie lauf.ts). */
export const SPRUNG = 2.5;

/**
 * So viele Takte werden je Bild EINZELN gerechnet, damit die Effekte jedes
 * Takts (Funken, Wasserplatscher, Einlochen) bei der Bühne ankommen. Wer
 * mehr aufzuholen hat (verdeckter Tab), rechnet den Rest am Stück — dort
 * geht Tempo vor Zierrat. Dieselbe Zahl wie in der alten Bildschleife.
 */
export const EINZELTAKTE = 30;

export class Tischquelle implements Buehnenquelle {
  /** Effekte der seit dem letzten `vor` gerechneten Takte, für Bild und Ton. */
  effekte: Effektereignis[] = [];
  private letzter: Partiezustand;
  /** Wann zuletzt gerechnet wurde (Uhr dieses Geräts) — für `halteWach`. */
  private zuletztGerechnet = -Infinity;

  private constructor(
    private readonly netz: Golfnetz,
    start: Partiezustand,
    private readonly jetzt: () => number,
  ) {
    this.letzter = start;
  }

  /**
   * Eine Quelle für dieses Netz — oder `null`, solange es keinen Kern gibt
   * (noch keine Sicht, oder Bahnen, die dieser Stand nicht kennt). Der
   * Bildschirm zeigt dann das Ladebild bzw. den Hinweis „neu laden", keine
   * leere Bühne.
   */
  static fuer(netz: Golfnetz, jetzt: () => number = () => performance.now()): Tischquelle | null {
    const kern = netz.kern;
    return kern === null ? null : new Tischquelle(netz, kern.zustand(), jetzt);
  }

  get karten(): readonly Karte[] {
    return this.netz.karten;
  }

  zustand(): Partiezustand {
    const kern = this.netz.kern;
    if (kern !== null) this.letzter = kern.zustand();
    return this.letzter;
  }

  /**
   * Rechnet den Kern bis zur Wanduhr des Netzes vor.
   *
   * `dtMs` wird nicht gebraucht: Am Tisch ist die Zeit die gemeinsame Uhr,
   * nicht die Bildrate dieses Geräts. Der Aufruf ist deshalb auch aus einem
   * Zeitgeber heraus richtig (verdeckter Tab, siehe Partie.tsx).
   */
  vor(_dtMs: number): void {
    this.effekte.length = 0;
    this.zuletztGerechnet = this.jetzt();
    const kern = this.netz.kern;
    if (kern === null) return;
    const ziel = this.netz.taktJetzt();
    let einzeln = 0;
    while (kern.takt < ziel && einzeln < EINZELTAKTE) {
      kern.rechneBis(kern.takt + 1);
      for (const e of kern.zustand().letzteEreignisse) this.effekte.push(e);
      einzeln += 1;
    }
    if (kern.takt < ziel) kern.rechneBis(ziel);
    this.letzter = kern.zustand();
  }

  /**
   * Rechnet weiter, wenn die Bühne es gerade nicht tut — aus einem Zeitgeber
   * gerufen. Im verdeckten Tab liefert der Browser keine Bilder, die Bühne
   * ruft `vor` also nicht; ohne diesen Rückfall bliebe der Zustand stehen,
   * und wer beim Matchende gerade in einer anderen App war, meldete sein
   * Ergebnis nie (dieselbe Lehre wie in der alten Bildschleife).
   *
   * Solange die Bühne läuft, tut der Aufruf nichts: Sonst rechnete er
   * zwischen zwei Bildern Takte weg, deren Effekte die Bühne nie sähe.
   */
  halteWach(schwelleMs = 300): void {
    if (this.jetzt() - this.zuletztGerechnet > schwelleMs) this.vor(0);
  }

  ort(sitz: number, ziel: [number, number]): [number, number] {
    const z = this.zustand();
    const b = z.baelle[sitz];
    if (b === undefined) return ziel;
    const v = this.vorher(z).baelle[sitz] ?? b;
    const dx = b.x - v.x;
    const dy = b.y - v.y;
    if (dx * dx + dy * dy > SPRUNG * SPRUNG) {
      ziel[0] = b.x;
      ziel[1] = b.y;
      return ziel;
    }
    const t = this.netz.taktBruch();
    ziel[0] = v.x + dx * t;
    ziel[1] = v.y + dy * t;
    return ziel;
  }

  /**
   * Höhe der Ballunterseite, überblendet wie der Ort. Was die Höhe eines
   * Balls IST, sagt der Kern (`ballHoehe`: die Höhe am Ball, wo die Bahn
   * eine führt — im Flug über dem Boden —, sonst die Bodenhöhe; auf flachen
   * Bahnen 0). Hier wird nur zwischen zwei Takten gemischt.
   */
  hoch(sitz: number): number {
    const z = this.zustand();
    const b = z.baelle[sitz];
    const karte = this.netz.karten[z.aktuell.karte];
    if (b === undefined || karte === undefined) return 0;
    const jetzt = ballHoehe(b, karte);
    const v = this.vorher(z).baelle[sitz] ?? b;
    const dx = b.x - v.x;
    const dy = b.y - v.y;
    if (dx * dx + dy * dy > SPRUNG * SPRUNG) return jetzt;
    const davor = ballHoehe(v, karte);
    return davor + (jetzt - davor) * this.netz.taktBruch();
  }

  /** Ob geschlagen werden darf, sagt der Kern (`schlagErlaubt`) — nicht die Bühne. */
  darfSchlagen(sitz: number): boolean {
    if (sitz < 0 || this.netz.kern === null) return false;
    return schlagErlaubt(this.zustand(), sitz);
  }

  schlage(sitz: number, rx: number, ry: number, kraft: number): boolean {
    if (!this.darfSchlagen(sitz)) return false;
    return this.netz.schlage(sitz, rx, ry, kraft);
  }

  /**
   * Darf dieser Sitz JETZT die Fähigkeit in seiner Hand einsetzen? Die
   * Antwort gibt der Kern (`einsetzenErlaubt`); an Bahnen ohne Kisten immer
   * `false`. (Die Störschläge der alten Bahnen laufen nicht hierüber — die
   * Oberfläche fragt für beide Welten `faehigkeit-anbindung.ts`.)
   */
  darfEinsetzen(sitz: number): boolean {
    if (sitz < 0 || this.netz.kern === null) return false;
    return einsetzenErlaubt(this.zustand(), sitz);
  }

  /**
   * Setzt die Fähigkeit in der Hand ein: der Zug `ausloesen` über
   * `Golfnetz.loeseAus` — erst in den eigenen Kern, dann auf die Leitung,
   * gerundet und mit Vorlauf wie ein Schlag.
   */
  setzeEin(sitz: number, rx: number, ry: number, kraft: number): boolean {
    if (!this.darfEinsetzen(sitz)) return false;
    return this.netz.loeseAus(sitz, rx, ry, kraft);
  }

  /** Wie weit der laufende Takt vorbei ist — derselbe Bruchteil, mit dem `ort` überblendet. */
  anteil(): number {
    return this.netz.taktBruch();
  }

  /**
   * Der Zustand des Vortakts — aber nur, wenn er zum selben Loch gehört.
   * Am Lochwechsel liegen die Bälle des alten Lochs im Vortakt noch am Loch
   * und die neuen am Abschlag; dazwischen gibt es nichts zu überblenden.
   */
  private vorher(z: Partiezustand): Partiezustand {
    const kern = this.netz.kern;
    if (kern === null) return z;
    const v = kern.vorher();
    return v.aktuell.loch === z.aktuell.loch ? v : z;
  }
}

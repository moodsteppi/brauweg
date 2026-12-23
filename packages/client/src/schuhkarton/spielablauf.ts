/**
 * Verbindet Sichten, Zeitabgleich und Vorhersage zu dem, was die Szene in jedem Bild zeigt. Kennt weder
 * WebSocket noch three.js: netz.ts speist ihn aus der Leitung, proben/runde.ts aus einer Runde im Browser.
 */
import type { Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/typen';

import { Verlauf, VERSATZ, Zeitabgleich, type Zwischenbild } from './abgleich';
import { Handfuehrung, Vorhersage, type EigeneFigur, type Senden } from './vorhersage';

export interface Bild extends Zwischenbild {
  /** Die eigene Figur, vorausgesagt; null beim Alien. */
  eigen: EigeneFigur | null;
  /** Hand, Blick und Drehung des eigenen Alien; null bei den Menschen. */
  alien: { hand: Punkt3; blick: Punkt; drehung: number } | null;
}

export class Spielablauf {
  readonly verlauf = new Verlauf();
  readonly hand = new Handfuehrung();
  /** Setzt die Eingabe; in Weltachsen, Länge höchstens 1. */
  richtung: () => Punkt = () => ({ x: 0, z: 0 });
  private readonly uhr = new Zeitabgleich();
  private readonly vorhersage = new Vorhersage();
  private drehung = 0;
  private drehungGesendet = 0;
  private drehungUm = 0;
  private zuletzt: number | null = null;

  constructor(private readonly senden: Senden) {}

  get sicht(): Sicht | null { return this.verlauf.letzte; }

  /** Eine neue Sicht vom Server. `jetzt` in Sekunden der Geräteuhr. */
  empfange(s: Sicht, jetzt: number): void {
    const alt = this.sicht;
    if (alt && s.takt < alt.takt) this.neu();
    if (!this.sicht) this.drehung = this.drehungGesendet = s.alien.drehung;
    this.verlauf.lege(s);
    this.uhr.melde(s.zeit, jetzt);
    this.vorhersage.abgleich(s);
  }

  /** Neue Leitung oder neue Runde. */
  neu(): void {
    this.verlauf.leeren();
    this.uhr.neu();
    this.vorhersage.neu();
    this.hand.neu();
    this.zuletzt = null;
  }

  /** Dreht das Haus vor dem eigenen Alien; gezeigt wird es sofort. */
  drehen(um: number): void {
    const w = this.drehung + um;
    this.drehung = Math.atan2(Math.sin(w), Math.cos(w));
  }

  bild(jetzt: number): Bild | null {
    const s = this.sicht;
    const dt = this.zuletzt === null ? 0 : Math.max(0, jetzt - this.zuletzt);
    this.zuletzt = jetzt;
    const paar = s && this.verlauf.bild(this.uhr.serverzeit(jetzt) - VERSATZ);
    if (!s || !paar) return null;
    if (s.ich.rolle === 'mensch') {
      return { ...paar, eigen: this.vorhersage.bild(dt, this.richtung(), s, this.senden), alien: null };
    }
    this.hand.bild(dt, s, this.senden);
    if (this.drehung !== this.drehungGesendet && jetzt - this.drehungUm > 0.05) {
      this.drehungGesendet = this.drehung;
      this.drehungUm = jetzt;
      this.senden({ art: 'drehen', winkel: this.drehung });
    }
    return { ...paar, eigen: null, alien: { hand: this.hand.hand!, blick: this.hand.blick!, drehung: this.drehung } };
  }
}

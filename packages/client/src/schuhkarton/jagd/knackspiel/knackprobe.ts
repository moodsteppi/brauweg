/**
 * Eine echte Runde für die Tests und die Probeseite: Ein Mensch sitzt vor einem Kästchen, dem die Riegel nie ausgehen, und niemand kommt
 * ihn holen. Züge gehen durch `leseAktion` wie über die Leitung. Wie lange sie unterwegs sind, bestimmt, wer die Probe benutzt.
 */
import { KAESTEN, KASTENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { KnackArt, KnackZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { KNACKSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { knackstelle, type Knackstelle } from './knackbuch';

/** Einen Riegel mehr, als es Spiele gibt: So bleibt immer eines übrig, das noch nicht dran war. Auf der Karte stehen drei wie im Spiel. */
const KASTEN = 1, SITZ = 1, RIEGEL = KNACKSPIELE.length + 1, GEZEIGT = 3;

export class Knackprobe {
  readonly runde: Runde;
  /** Je aufgesprungenem Riegel: wie lange es dauerte und wie viele Fehler der Server dabei gab. */
  readonly zeiten: { spiel: KnackArt; sekunden: number; fehler: number }[] = [];
  /** Alle Fehler, die der Server gab. */
  gewertet = 0;
  private zahl: number;
  private seit = 0; private fehler = 0; private sperre = 0; private auf = 0;
  private dieser: unknown = null;

  /** `alle`: der Reihe nach, wie der Server sie auslost. */
  constructor(private readonly art: KnackArt | 'alle', saat = 1) {
    this.zahl = Math.max(1, Math.floor(saat));
    const r = this.runde = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'Alien', bot: false }, { rolle: 'mensch', name: 'Mensch', bot: false }] }), k = KAESTEN[KASTEN]!;
    Object.assign(this.kasten, { zustand: 'zu', riegel: RIEGEL, auf: 0, fortschritt: 0 });
    versetze(this.mensch, { x: k.x, y: k.y, z: k.z + KASTENMASS.t / 2 + 0.5 });
    r.handeln(SITZ, { art: 'tun' });
  }
  private get mensch() { return this.runde.welt.menschen[0]!; }
  private get kasten() { return this.runde.welt.kaesten[KASTEN]!; }
  private readonly zufall = (): number => (this.zahl = (this.zahl * 48271 + 11) % 2147483647) / 2147483647;

  nimm(nr: number, zug: KnackZug): void {
    const a = leseAktion(JSON.parse(JSON.stringify({ art: 'knack', nr, zug })));
    if (!a) throw new Error(`Diesen Zug nimmt die Leitung nicht: ${JSON.stringify(zug)}`);
    this.runde.handeln(SITZ, a);
    this.zaehle();
  }
  /** Ein Takt des Servers. Zurück kommt, was das Gerät davon erfährt. */
  schritt(): { zeit: number; stelle: Knackstelle | null } {
    const { runde: r } = this;
    this.pruefe();
    r.schritt();
    this.zaehle();
    this.pruefe();
    const { knack } = this.mensch;
    if (knack && knack.aufgabe !== this.dieser) {
      if (this.art !== 'alle' && knack.aufgabe.art !== this.art) knack.aufgabe = neueKnackaufgabe(this.art, this.zufall, r.welt.zeit);
      this.dieser = knack.aufgabe;
      this.seit = r.welt.zeit;
    }
    const s = structuredClone(r.sichtFuer(SITZ, r.letztesEreignis)), da = knackstelle(s);
    return { zeit: s.zeit, stelle: da && { ...da, riegel: GEZEIGT, auf: da.auf % GEZEIGT } };
  }

  /** Jede neue Sperre ist ein Fehler. */
  private zaehle(): void {
    const bis = this.mensch.knack?.gesperrtBis ?? 0;
    if (bis > this.sperre) { this.sperre = bis; this.fehler++; this.gewertet++; }
  }
  /** Ist ein Riegel aufgesprungen? Vor dem letzten fängt das Kästchen wieder von vorn an, sonst wäre es irgendwann offen. */
  private pruefe(): void {
    const { kasten, mensch: { knack } } = this;
    if (kasten.auf === this.auf) return;
    this.zeiten.push({ spiel: knack!.aufgabe.art, sekunden: Math.round((this.runde.welt.zeit - this.seit) * 100) / 100, fehler: this.fehler });
    this.fehler = 0;
    if (kasten.auf === RIEGEL - 1) kasten.auf = 0;
    this.auf = kasten.auf;
  }
}

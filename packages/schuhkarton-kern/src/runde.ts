/**
 * Eine Runde Schuhkarton: Welt, Takt und die feste Reihenfolge der Regelteile.
 *
 * Kennt weder Netz noch Uhr noch Browser. Der Server ruft 20-mal je Sekunde `schritt()` und reicht
 * geprüfte Aktionen über `handeln()` herein; hinaus geht nur `sichtFuer()`. Gleicher Startwert, gleiche
 * Sitze und gleiche Aktionen im selben Takt ergeben dieselbe Runde.
 */
import { alienBewegen, alienWach, menschBewegen, Eingabepuffer } from './bewegung.js';
import { klemme } from './haus.js';
import { rolleVon } from './protokoll.js';
import { baueSicht, type Gemerkt } from './sicht.js';
import type {
  Aktion, BotKontext, EreignisInhalt, Kontext, Menschenzahl, MenschId, Regelteil, RegelteilFabrik, Sicht, Sitz,
  SitzVorgabe, Welt, Zahlen,
} from './typen.js';
import { menschAnSitz, neueWelt } from './welt.js';
import { ALIEN, DT, EREIGNISSE_MERKEN, LAERM, zahlenFuer } from './werte.js';
import { startwertFuer, zufallAus } from './zufall.js';

import { alienBlick } from './alien-blick.js';
import { alienHand } from './alien-hand.js';
import { botAlien } from './bots/alien.js';
import { botMensch } from './bots/mensch.js';
import { geschenke } from './geschenke.js';
import { handelnMensch } from './handeln-mensch.js';
import { hochheben } from './hochheben.js';
import { kippen } from './kippen.js';
import { laerm } from './laerm.js';
import { moebel } from './moebel.js';
import { paket } from './paket.js';
import { phasen } from './phasen.js';
import { pruefen } from './pruefen.js';
import { tischflucht } from './tischflucht.js';
import { tunnel } from './tunnel.js';
import { turm } from './turm.js';
import { wertung } from './wertung.js';
import { wuensche } from './wuensche.js';

/** Vor der Bewegung: die Uhr und was am Morgen feststeht. Zwischen beiden denken die Bots. */
const VOR_BEWEGUNG: readonly RegelteilFabrik[] = [phasen, wuensche, geschenke];
const BOTS: readonly RegelteilFabrik<BotKontext>[] = [botMensch, botAlien];
/**
 * Nach der Bewegung. Erst handeln die Menschen, dann das Alien, dann wirken die Wege; der Lärm hört alles
 * aus diesem Takt, und die Wertung sieht das Ergebnis.
 */
const NACH_BEWEGUNG: readonly RegelteilFabrik[] = [
  handelnMensch, moebel, alienHand, pruefen, hochheben, kippen, turm, tunnel, paket, tischflucht, alienBlick, laerm, wertung,
];
/**
 * Wer bei einer Aktion zuerst gefragt wird. Anders als im Takt kommt hier das Besondere vor dem
 * Allgemeinen: Derselbe Knopf gräbt an der Grabstelle, klettert am Turm und zieht sonst am Möbel.
 */
const HANDELN: readonly string[] = [
  'wuensche', 'geschenke', 'tischflucht', 'turm', 'tunnel', 'paket', 'hochheben', 'pruefen', 'kippen',
  'alien-hand', 'handeln-mensch', 'moebel',
];

export interface RundenVorgabe { startwert: number; sitze: readonly SitzVorgabe[] }

interface Angemeldet { teil: Regelteil; k: Kontext }

export class Runde {
  /** Nur für Tests und Regelteile. Der Server gibt nie etwas daraus weiter, sondern ruft sichtFuer(). */
  readonly welt: Welt;
  readonly zahlen: Zahlen;
  readonly sitze: readonly Sitz[];
  /** Nummer des jüngsten Ereignisses; der Server merkt sie sich je Leitung und gibt sie an sichtFuer(). */
  letztesEreignis = 0;

  private readonly vor: Angemeldet[];
  private readonly nach: Angemeldet[];
  private readonly bots: { teil: Regelteil<BotKontext>; k: BotKontext }[];
  private readonly handelnde: Angemeldet[];
  private readonly puffer = new Map<number, Eingabepuffer>();
  private gemerkt: Gemerkt[] = [];
  private naechstesGeraeusch = 1;
  private beendet = false;

  constructor({ startwert, sitze }: RundenVorgabe) {
    const menschen = sitze.filter((s) => s.rolle === 'mensch').length;
    if (sitze.length - menschen !== 1 || menschen < 1 || menschen > 3) {
      throw new Error('Eine Runde braucht genau ein Alien und ein bis drei Menschen.');
    }
    let figur = 0;
    this.sitze = sitze.map((s, nr) => ({ nr, rolle: s.rolle, mensch: s.rolle === 'mensch' ? (figur++ as MenschId) : null, name: s.name, bot: s.bot }));
    this.zahlen = zahlenFuer(menschen as Menschenzahl);
    this.welt = neueWelt(this.sitze);
    for (const s of this.sitze) if (s.rolle === 'mensch') this.puffer.set(s.nr, new Eingabepuffer());

    const anmelden = (fabrik: RegelteilFabrik): Angemeldet => {
      const teil = fabrik();
      return { teil, k: this.kontextFuer(zufallAus(startwertFuer(startwert, teil.name))) };
    };
    this.vor = VOR_BEWEGUNG.map(anmelden);
    this.bots = BOTS.map((fabrik) => {
      const teil = fabrik();
      return { teil, k: this.botKontextFuer(zufallAus(startwertFuer(startwert, teil.name))) };
    });
    this.nach = NACH_BEWEGUNG.map(anmelden);
    const alle = [...this.vor, ...this.nach];
    this.handelnde = HANDELN.map((name) => alle.find((a) => a.teil.name === name)!);
    for (const { teil, k } of this.vor) teil.start(k);
    for (const { teil, k } of this.bots) teil.start(k);
    for (const { teil, k } of this.nach) teil.start(k);
  }

  /** Zu Ende gespielt. Die Welt steht dann still, die letzte Sicht bleibt abrufbar. */
  get vorbei(): boolean { return this.beendet; }

  /** Ein Takt. Nach dem Ende geschieht nichts mehr. */
  schritt(dt: number = DT): void {
    if (this.beendet) return;
    const { welt } = this;
    welt.takt++;
    welt.zeit += dt;
    welt.laerm.geraeusche = welt.laerm.geraeusche.filter((g) => g.um > welt.zeit - LAERM.merken);
    for (const { teil, k } of this.vor) teil.schritt(k, dt);
    for (const { teil, k } of this.bots) teil.schritt(k, dt);
    for (const f of welt.menschen) menschBewegen(welt, f, this.puffer.get(f.sitz)!.naechste(), dt);
    alienBewegen(welt, dt);
    for (const { teil, k } of this.nach) teil.schritt(k, dt);
    if (welt.uhr.phase === 'ende') {
      this.beendet = true;
      this.melde({ art: 'ende', ergebnis: welt.ergebnis ? { ...welt.ergebnis } : null });
    }
  }

  /**
   * Eine Aktion eines Sitzes. Form und Wertebereich hat protokoll.ts schon geprüft (leseAktion), hier
   * geht es darum, ob dieser Sitz das gerade darf. false = ohne Wirkung.
   */
  handeln(sitz: number, aktion: Aktion): boolean {
    const s = this.sitze[sitz];
    if (this.beendet || !s || rolleVon(aktion) !== s.rolle) return false;
    if (s.rolle === 'mensch') {
      const f = menschAnSitz(this.welt, sitz);
      if (!f || f.ort === 'frei') return false;
      if (aktion.art === 'laufen') { this.puffer.get(sitz)!.lege(aktion.x, aktion.z, aktion.folge); return true; }
      if (aktion.art === 'halten') f.haelt = aktion.an;
    } else {
      const a = this.welt.alien;
      if (aktion.art === 'hand') {
        a.handZiel = { x: aktion.x, y: klemme(aktion.y, 0, ALIEN.handHoeheMax), z: aktion.z };
        a.greift = aktion.greift && alienWach(this.welt);
        return true;
      }
      if (aktion.art === 'blick') { a.blickZiel = { x: aktion.x, z: aktion.z }; return true; }
      if (aktion.art === 'drehen') { a.drehung = aktion.winkel; return true; }
    }
    for (const { teil, k } of this.handelnde) if (teil.handeln(k, sitz, aktion)) return true;
    // Losgelassen wird immer, auch wenn gerade kein Regelteil zuhört.
    return aktion.art === 'halten';
  }

  /** Die gefilterte Sicht eines Sitzes, mit allen Ereignissen nach `seitEreignis`. Verändert nichts. */
  sichtFuer(sitz: number, seitEreignis = 0): Sicht {
    const s = this.sitze[sitz];
    if (!s) throw new Error(`Sitz ${sitz} gibt es nicht.`);
    return baueSicht({
      welt: this.welt, zahlen: this.zahlen, sitze: this.sitze, sitz: s, ack: this.puffer.get(sitz)?.ack ?? 0,
      ereignisse: this.gemerkt.filter((g) => g.ereignis.nr > seitEreignis),
      teile: [...this.vor, ...this.nach].map(({ teil, k }) => ({ name: teil.name, sicht: teil.sicht(k) })),
    });
  }

  /** Ein Bot übernimmt den Sitz oder gibt ihn zurück. */
  setzeBot(sitz: number, bot: boolean): void {
    const s = this.sitze[sitz];
    if (!s) return;
    s.bot = bot;
    this.ruhen(sitz);
  }

  /**
   * Alle Tasten los. Für eine getrennte oder neue Leitung: Sonst liefe die Figur gegen die Wand weiter,
   * und ein neu geladenes Gerät, das seine Schritte wieder ab 1 zählt, käme nicht mehr vom Fleck.
   */
  ruhen(sitz: number): void {
    this.puffer.get(sitz)?.leeren();
    const f = menschAnSitz(this.welt, sitz);
    // Über handeln(), damit der Regelteil, der gerade zieht oder gräbt, das Loslassen mitbekommt.
    if (f?.haelt) this.handeln(sitz, { art: 'halten', an: false });
    if (this.sitze[sitz]?.rolle === 'alien') this.welt.alien.greift = false;
  }

  private melde(inhalt: EreignisInhalt): void {
    this.gemerkt.push({ ereignis: { ...inhalt, nr: ++this.letztesEreignis, um: this.welt.zeit }, blind: !alienWach(this.welt) });
    if (this.gemerkt.length > EREIGNISSE_MERKEN) this.gemerkt.shift();
  }

  private kontextFuer(zufall: () => number): Kontext {
    const { welt, zahlen, sitze } = this;
    return {
      welt, zahlen, sitze, zufall,
      melde: (e) => this.melde(e),
      ereignisseSeit: (nr) => this.gemerkt.filter((g) => g.ereignis.nr > nr).map((g) => g.ereignis),
      geraeusch: (art, x, z, staerke, von = null) => {
        const s = klemme(staerke, 0, 1);
        welt.laerm.geraeusche.push({ id: this.naechstesGeraeusch++, art, x, z, staerke: s, um: welt.zeit, von });
        this.melde({ art: 'geraeusch', geraeusch: art, x, z, staerke: s });
      },
    };
  }

  private botKontextFuer(zufall: () => number): BotKontext {
    const runde = this;
    // Wie bei einem Gerät kommt jedes Ereignis genau einmal, auch wenn der Bot nicht in jedem Takt hinsieht.
    const gelesen = new Map<number, number>();
    return {
      get takt() { return runde.welt.takt; },
      get zeit() { return runde.welt.zeit; },
      zahlen: this.zahlen,
      zufall,
      botSitze: (rolle) => this.sitze.filter((s) => s.bot && s.rolle === rolle).map((s) => s.nr),
      // Ein Bot liest nur Sitze, die er spielt; der Alien-Bot kommt so nicht an die Sicht der Menschen.
      sichtFuer: (sitz) => {
        if (!this.sitze[sitz]?.bot) throw new Error(`Sitz ${sitz} spielt kein Bot.`);
        const seit = gelesen.get(sitz) ?? this.letztesEreignis;
        gelesen.set(sitz, this.letztesEreignis);
        return this.sichtFuer(sitz, seit);
      },
      handeln: (sitz, aktion) => (this.sitze[sitz]?.bot ? this.handeln(sitz, aktion) : false),
    };
  }
}

/** Alle Regelteile in der Reihenfolge des Taktes, für Anleitung und Tests. */
export const TAKTFOLGE: readonly string[] = [
  ...VOR_BEWEGUNG.map((f) => f().name), ...BOTS.map((f) => f().name), 'bewegung', ...NACH_BEWEGUNG.map((f) => f().name),
];
export { HANDELN };

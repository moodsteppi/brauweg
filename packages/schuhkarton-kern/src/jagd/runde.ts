/**
 * Eine Runde Fangjagd: Welt, Takt, Uhr und die feste Reihenfolge der Regelteile.
 *
 * Kennt weder Netz noch Uhr noch Browser. Der Server ruft 20-mal je Sekunde `schritt()` und reicht geprüfte Aktionen über
 * `handeln()` herein; hinaus geht nur `sichtFuer()`. Gleicher Startwert, gleiche Sitze und gleiche Aktionen im selben Takt
 * ergeben dieselbe Runde.
 *
 * Selbst erledigt sie, was keinem Regelteil allein gehört: Uhr und Endspurt, die Bewegung, `verdeckt`, den Knopf „Tun“, die
 * Zeichen und wohin die Hand soll.
 */
import { Eingabepuffer, menschSchritt, umfeldFuer, wirdGefuehrt } from './bewegung.js';
import { rolleVon } from './protokoll.js';
import { baueSicht, istVerborgen, istWeg, type Gemerkt } from './sicht.js';
import type {
  Aktion, BotKontext, EreignisInhalt, Kontext, Mensch, Menschenzahl, MenschId, Regelteil, RegelteilFabrik, Sicht, Sitz, SitzVorgabe,
  Welt, Zahlen,
} from './typen.js';
import { beweglicheFlaechen, menschAnSitz, neueWelt, verdecktIn } from './welt.js';
import { DT, EREIGNISSE_MERKEN, MENSCH, RUNDE, zahlenFuer } from './werte.js';
import { startwertFuer, zufallAus } from '../zufall.js';

import { alienHand } from './alien-hand.js';
import { bauen } from './bauen.js';
import { bauwerke } from './bauwerke.js';
import { botAlien } from './bots/alien.js';
import { botMensch } from './bots/mensch.js';
import { fangen } from './fangen.js';
import { glas } from './glas.js';
import { klopfen } from './klopfen.js';
import { automat } from './nachschub/automat.js';
import { klappen } from './nachschub/klappen.js';
import { lager } from './nachschub/lager.js';
import { tasche } from './nachschub/tasche.js';
import { zug } from './nachschub/zug.js';
import { pflicht } from './pflicht.js';
import { schuetteln } from './schuetteln.js';
import { wertung } from './wertung.js';

/**
 * Vor der Bewegung steht alles, was sich unter den Füßen bewegt oder Boden ist: Der Zug und der Korb müssen in diesem Takt
 * schon gefahren sein, wenn die Figuren mitfahren, sonst hinkten sie einen Takt hinterher und rutschten vom Wagen.
 * Ganz vorn steht `pflicht`: Geht das Alien, gilt das für den ganzen Takt, und niemand rechnet noch mit einer vollen Hand.
 * Das Lager kommt vor den Wegen, weil sie daraus nehmen. Danach denken die Bots, mit dem, was ein Gerät jetzt sähe.
 */
const VOR_BEWEGUNG: readonly RegelteilFabrik[] = [pflicht, lager, klappen, zug, automat, bauwerke];
const BOTS: readonly RegelteilFabrik<BotKontext>[] = [botMensch, botAlien];
/**
 * Nach der Bewegung. Die Menschen bauen, dann handelt das Alien: Was in diesem Takt fertig wird, trägt schon, und im
 * Gleichstand gewinnt, wer baut. Die Hand kommt vor Klopfen und Schütteln, weil beide fragen, ob sie frei ist. `fangen` liest,
 * was die Hand gepackt hat, `glas`, wen `fangen` hineinsteckt. Die Tasche hört auf Fehlgriff und Befreiung, also danach.
 * Die Wertung kommt zuletzt und sieht den fertigen Takt: Wer im selben Takt gepackt wird, steigt nicht mehr aus.
 */
const NACH_BEWEGUNG: readonly RegelteilFabrik[] = [bauen, alienHand, klopfen, schuetteln, fangen, glas, tasche, wertung];
/**
 * Wer bei einer Aktion zuerst gefragt wird; wer true liefert, bekommt sie. Derselbe Knopf „Tun“ tut vieles, deshalb kommt das
 * Seltene und an einen Ort Gebundene vor dem Allgemeinen: aussteigen auf dem Sims, befreien am Glas, bauen und einlegen an der
 * Baustelle, Klappe öffnen. Aufheben und Ablegen (`lager`) gehen überall und stehen deshalb hinter allen anderen, sonst legte
 * man das Brett neben die Baustelle statt hinein. Beim Zappeln fragt `fangen` (in der Hand) vor `glas` (darin): Beides zugleich
 * gibt es nicht.
 */
const HANDELN: readonly string[] = [
  'pflicht', 'wertung', 'fangen', 'glas', 'bauen', 'klappen', 'automat', 'zug', 'bauwerke', 'alien-hand', 'klopfen', 'schuetteln', 'tasche', 'lager',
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
    // Auf Millisekunden: Die aufgelaufene Rundung käme sonst als andere Zahl beim Gerät an, als der Server rechnet.
    welt.zeit = Math.round((welt.zeit + dt) * 1000) / 1000;
    this.uhrStellen();
    for (const { teil, k } of this.vor) teil.schritt(k, dt);
    for (const { teil, k } of this.bots) teil.schritt(k, dt);
    for (const f of welt.menschen) this.bewegen(f, dt);
    this.verdeckungPruefen();
    for (const { teil, k } of this.nach) teil.schritt(k, dt);
    // Noch einmal: Das Alien kann eben ein Dach abgerissen oder eine Figur ins Glas gesetzt haben.
    this.verdeckungPruefen();
    if (!welt.ergebnis && welt.uhr.rest <= 0) welt.ergebnis = { sieger: 'alien', grund: 'zeitUm' };
    if (!welt.ergebnis) return;
    welt.uhr.frisch = welt.uhr.phase !== 'ende';
    welt.uhr.phase = 'ende';
    this.beendet = true;
    this.melde({ art: 'ende', ergebnis: { ...welt.ergebnis } });
  }

  /**
   * Eine Aktion eines Sitzes. Form und Wertebereich hat protokoll.ts schon geprüft (leseAktion), hier geht es darum, ob dieser
   * Sitz das gerade darf. false = ohne Wirkung.
   */
  handeln(sitz: number, aktion: Aktion): boolean {
    const s = this.sitze[sitz];
    if (this.beendet || !s || rolleVon(aktion) !== s.rolle) return false;
    // Die eine Stelle, an der das Alien nichts tun kann, solange es weg ist. Beim Ruf darf die Hand noch fertig werden, nur ein
    // neues Schütteln ginge nicht mehr rechtzeitig zu Ende.
    if (s.rolle === 'alien' && aktion.art !== 'spiel' && (istWeg(this.welt) || (aktion.art === 'schuetteln' && this.welt.alien.pflicht))) return false;
    if (aktion.art === 'hand') {
      this.welt.alien.handZiel = { x: aktion.x, z: aktion.z };
      this.welt.alien.greift = aktion.greift;
      return true;
    }
    if (s.rolle === 'mensch') {
      const f = menschAnSitz(this.welt, sitz);
      if (!f || f.ort === 'frei') return false;
      if (aktion.art === 'laufen') { this.puffer.get(sitz)!.lege(aktion, aktion.folge); return true; }
      if (aktion.art === 'zeichen') { f.zeichen = { art: aktion.zeichen, bis: this.welt.zeit + MENSCH.zeichenDauer }; return true; }
      if (aktion.art === 'tun') {
        // Losgelassen wird hier für alle: Kein Regelteil kann es vergessen, und keiner muss es wissen.
        if (!aktion.an) { f.tut = false; f.tutAn = null; return true; }
        // Zweimal „an“ ohne „aus“ ist ein Nachzügler und kein zweiter Druck.
        if (f.tut) return false;
        f.tut = true;
      }
      // In der Hand, im Glas und benommen bleibt nur das Zappeln.
      if (aktion.art !== 'zappeln' && (wirdGefuehrt(f) || f.benommen > 0)) return false;
    }
    for (const { teil, k } of this.handelnde) if (teil.handeln(k, sitz, aktion)) return true;
    return false;
  }

  /** Die gefilterte Sicht eines Sitzes, mit allen Ereignissen nach `seitEreignis`. Verändert nichts. */
  sichtFuer(sitz: number, seitEreignis = 0): Sicht {
    const s = this.sitze[sitz];
    if (!s) throw new Error(`Sitz ${sitz} gibt es nicht.`);
    return baueSicht({
      welt: this.welt, zahlen: this.zahlen, sitze: this.sitze, sitz: s, ack: this.puffer.get(sitz)?.ack ?? 0,
      ereignisse: this.gemerkt.filter((g) => g.ereignis.nr > seitEreignis),
      zusaetze: [...this.vor, ...this.nach].map(({ teil, k }) => ({ name: teil.name, sicht: teil.sicht(k) })),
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
   * Alle Tasten los. Für eine getrennte oder neue Leitung: Sonst liefe die Figur gegen die Wand weiter, und ein neu geladenes
   * Gerät, das seine Schritte wieder ab 1 zählt, käme nicht mehr vom Fleck.
   */
  ruhen(sitz: number): void {
    this.puffer.get(sitz)?.leeren();
    const f = menschAnSitz(this.welt, sitz);
    if (f) { f.tut = false; f.tutAn = null; }
    if (this.sitze[sitz]?.rolle === 'alien') this.welt.alien.greift = false;
  }

  private uhrStellen(): void {
    const { welt } = this, { uhr } = welt;
    // Aus der Zeit gerechnet statt abgezogen, damit die Runde auf den Takt genau endet.
    uhr.rest = Math.max(0, Math.round((uhr.dauer - welt.zeit) * 1000) / 1000);
    const vorher = uhr.phase;
    uhr.phase = uhr.rest <= RUNDE.endspurt ? 'endspurt' : 'spiel';
    uhr.frisch = welt.takt === 1 || uhr.phase !== vorher;
    if (uhr.phase === 'endspurt' && vorher === 'spiel') this.melde({ art: 'endspurt' });
  }

  private bewegen(f: Mensch, dt: number): void {
    // Den Puffer auch für Gefangene leeren, sonst liefen nach dem Befreien alte Schritte nach.
    const eingabe = this.puffer.get(f.sitz)!.naechste();
    if (f.ort === 'frei') return;
    const { figur, vorfaelle } = menschSchritt(f, eingabe, umfeldFuer(this.welt, f.id), dt);
    Object.assign(f, figur);
    for (const v of vorfaelle) {
      const ort = { x: f.x, y: f.y, z: f.z };
      if (v.art === 'sprung') this.melde({ art: 'sprung', mensch: f.id, ...ort });
      else if (v.art === 'landung') this.melde({ art: 'landung', mensch: f.id, hoehe: Math.max(0, v.hoehe), ...ort });
      else this.melde({ art: 'bauwerkBenutzt', id: v.bauwerk, mensch: f.id, ...ort });
    }
  }

  private verdeckungPruefen(): void {
    const flaechen = beweglicheFlaechen(this.welt);
    for (const f of this.welt.menschen) f.verdeckt = verdecktIn(this.welt, f, flaechen);
  }

  private melde(inhalt: EreignisInhalt): void {
    this.gemerkt.push({ ereignis: { ...inhalt, nr: ++this.letztesEreignis, um: this.welt.zeit }, verborgen: istVerborgen(this.welt, inhalt) });
    if (this.gemerkt.length > EREIGNISSE_MERKEN) this.gemerkt.shift();
  }

  private kontextFuer(zufall: () => number): Kontext {
    const runde = this;
    return {
      welt: this.welt, zahlen: this.zahlen, sitze: this.sitze, zufall,
      get letztesEreignis() { return runde.letztesEreignis; },
      melde: (e) => this.melde(e),
      ereignisseSeit: (nr) => this.gemerkt.filter((g) => g.ereignis.nr > nr).map((g) => g.ereignis),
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

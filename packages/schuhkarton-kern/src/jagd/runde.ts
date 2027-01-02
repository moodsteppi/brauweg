/**
 * Eine Runde Fangjagd: Welt, Takt, Uhr und die feste Reihenfolge der Regelteile.
 *
 * Kennt weder Netz noch Uhr noch Browser. Der Server ruft 20-mal je Sekunde `schritt()` und reicht geprüfte Aktionen über
 * `handeln()` herein; hinaus geht nur `sichtFuer()`. Gleicher Startwert, gleiche Sitze und gleiche Aktionen im selben Takt
 * ergeben dieselbe Runde.
 *
 * Selbst erledigt sie, was keinem Regelteil allein gehört: Uhr und Endspurt, die Bewegung, wer in den Garten ausbricht und wer durch ein Tor
 * entkommt, `verdeckt` und wohin die Hand soll.
 */
import { DURCHGAENGE, FLIEGERWEG, HAUSTUERKLAPPE, festmacher, istWildweg } from './arena.js';
import { aufprallVon, Eingabepuffer, menschSchritt, wirdGefuehrt } from './bewegung.js';
import { rolleVon } from './protokoll.js';
import { baueSicht, istVerborgen, istWeg, type Gemerkt } from './sicht.js';
import type {
  Aktion, Alien, AlienteilFabrik, BotKontext, EreignisInhalt, Kontext, Mensch, Menschenzahl, MenschId, Regelteil, RegelteilFabrik, Sicht, Sitz, SitzVorgabe,
  Welt, Zahlen,
} from './typen.js';
import { drinnen, torBei, vorDerWand } from './grund.js';
import { bisEnde, uhrstand } from './uhr.js';
import { alsAlien, deckungPruefen, entkommen, imGarten, menschAnSitz, neueWelt } from './welt.js';
import { DT, EREIGNISSE_MERKEN, FLITZER, GARTENWERTE, aliensFuer, zahlenFuer } from './werte.js';
import { startwertFuer, zufallAus } from '../zufall.js';

import { alienHand } from './alien-hand.js';
import { botAlien } from './bots/alien.js';
import { botMensch } from './bots/mensch.js';
import { dinge } from './dinge.js';
import { fehlstart } from './fehlstart.js';
import { flieger } from './flieger.js';
import { DARUEBER } from './fliegerlage.js';
import { zielstelle } from './fliegerplatz.js';
import { durchgang, unterwegsHinaus } from './durchgang.js';
import { erkunden } from './erkunden.js';
import { fangen } from './fangen.js';
import { flitzer } from './flitzer.js';
import { horchen } from './horchen.js';
import { karton } from './karton.js';
import { kasten } from './kasten.js';
import { knacken } from './knacken.js';
import { krach } from './krach.js';
import { kreatur } from './kreatur.js';
import { pflicht } from './pflicht.js';
import { rascheln } from './rascheln.js';
import { schlag } from './schlag.js';
import { verteileSkins } from './skins.js';
import { spuren } from './spuren.js';
import { dach } from './dach.js';
import { eimer } from './eimer.js';
import { damm } from './damm.js';
import { streich } from './streich.js';
import { stadt } from './stadtleben.js';
import { tanz } from './tanz.js';
import { pflanze } from './pflanze.js';
import { post } from './post.js';
import { waffen } from './waffen.js';
import { terrarium } from './terrarium.js';
import { siegerVon, wertung } from './wertung.js';
import { bad } from './bad.js';
import { becken } from './becken.js';
import { badlage, nahWanne } from './wanne.js';
import { merkeDelle } from './wandkleben.js';

/** Ein Regelteil, der einmal da ist, oder einer, den jedes Alien für sich hat. */
type Eintrag = { einmal: RegelteilFabrik } | { jeAlien: AlienteilFabrik };
const einmal = (fabrik: RegelteilFabrik): Eintrag => ({ einmal: fabrik });
/** Für jedes Alien ein eigener, der mit den anderen nichts teilt. */
const jeAlien = (fabrik: RegelteilFabrik): Eintrag => ({ jeAlien: () => fabrik });
/**
 * Ganz vorn steht `pflicht`: Geht das Alien, gilt das für den ganzen Takt, und niemand rechnet noch mit einer vollen Hand.
 * Danach denken die Bots, mit dem, was ein Gerät jetzt sähe.
 */
const VOR_BEWEGUNG: readonly Eintrag[] = [{ jeAlien: pflicht }];
const BOTS: readonly RegelteilFabrik<BotKontext>[] = [botMensch, botAlien];
/**
 * Nach der Bewegung. `dinge` lässt landen, was fliegt. `knacken` sieht, wer noch dabei ist, `kasten` und `durchgang` öffnen, was geknackt ist. Alle
 * vor dem Alien: Im Gleichstand gewinnt, wer hindurchwill. `fangen` liest, was die Hand gepackt hat.
 * `waffen` steht gleich dahinter: Kaum ist ein Ausgang offen, liegt schon bereit, womit das Alien ihn wieder zumacht.
 * `erkunden` steht hinter `durchgang`, weil der erst auslost, welche Ausgänge gehen und welches Werkzeug es dafür braucht.
 * `schlag` kommt vor der Hand: Wen die Welle umwirft, den bekommt sie frühestens im nächsten Takt.
 * `flitzer` kommt nach Faust und Hand: Erst dann steht fest, wer noch darin sitzt und wohin er gehört.
 * `fehlstart` steht hinter `streich`: Erst dann steht fest, ob der Motor zum zweiten Mal lief. `flieger` kommt gleich danach und wirft mit ab, was oben sitzt.
 * `eimer` fällt nach der Hand: Er trifft sie dort, wo sie in diesem Takt ist.
 * `kreatur` läuft nach der Hand: Was die gepackt hat, hängt noch im selben Takt daran.
 * `krach` und `rascheln` hören auf die Füße, vor `horchen`: Wer eben auf die Ente trat, ist für die Welle schon laut.
 * `horchen` läuft über alle hinweg, wenn feststeht, wer sich bewegt und wer versteckt ist. Die Wertung kommt zuletzt und sieht den fertigen Takt.
 */
const NACH_BEWEGUNG: readonly Eintrag[] = [
  ...[dinge, tanz, krach, knacken, kasten, pflanze, terrarium, durchgang, damm, waffen, erkunden].map(einmal), ...[schlag, alienHand, fangen].map(jeAlien), ...[flitzer, kreatur, karton, spuren, streich, dach, eimer, fehlstart, flieger, stadt, bad, becken, rascheln, post].map(einmal), jeAlien(horchen), einmal(wertung),
];
/**
 * Wer bei einer Aktion zuerst gefragt wird; wer true liefert, bekommt sie. Der große Knopf gilt zuerst der Kreatur und den großen Fischen, die sind sonst weg, dann Hakenkanone, Seil und Papierflugzeug, dann dem Kästchen, dann dem Terrarium, dann dem Durchgang, dann einem Streich, dem Dach oder dem Farbeimer, zuletzt dem Flitzer.
 */
const HANDELN: readonly string[] = ['pflicht', 'alien-hand', 'schlag', 'horchen', 'knacken', 'fangen', 'kreatur', 'becken', 'flieger', 'kasten', 'terrarium', 'durchgang', 'streich', 'dach', 'eimer', 'pflanze', 'flitzer', 'tanz'];

export interface RundenVorgabe { startwert: number; sitze: readonly SitzVorgabe[] }

/** `alien`: Nur für dieses läuft er. */
interface Angemeldet { teil: Regelteil; k: Kontext; alien: Alien | null }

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
  private readonly festFuer = festmacher();
  private gemerkt: Gemerkt[] = [];
  private beendet = false;

  constructor({ startwert, sitze }: RundenVorgabe) {
    const menschen = sitze.filter((s) => s.rolle === 'mensch').length;
    if (menschen < 1 || menschen > 6 || sitze.length - menschen !== aliensFuer(sitze.length)) {
      throw new Error('Eine Runde hat zwei bis acht Sitze, ab sechs davon zwei Aliens, darunter eines.');
    }
    let figur = 0;
    const skins = verteileSkins(sitze.flatMap((s) => (s.rolle === 'mensch' ? [s.skin ?? null] : [])));
    this.sitze = sitze.map((s, nr) => {
      const mensch = s.rolle === 'mensch' ? (figur++ as MenschId) : null;
      return { nr, rolle: s.rolle, mensch, skin: mensch === null ? null : skins[mensch]!, name: s.name, bot: s.bot };
    });
    this.zahlen = zahlenFuer(menschen as Menschenzahl, sitze.length - menschen);
    this.welt = neueWelt(this.sitze);
    for (const s of this.sitze) if (s.rolle === 'mensch') this.puffer.set(s.nr, new Eingabepuffer());

    const anmelden = (fabrik: RegelteilFabrik, alien: Alien | null): Angemeldet => {
      const teil = fabrik();
      // Das erste Alien würfelt mit derselben Folge, mit der es allein würfelt.
      return { teil, alien, k: this.kontextFuer(zufallAus(startwertFuer(startwert, alien?.nr ? `${teil.name}-${alien.nr}` : teil.name)), alien) };
    };
    const alleAnmelden = (e: Eintrag): Angemeldet[] => {
      if ('einmal' in e) return [anmelden(e.einmal, null)];
      const je = e.jeAlien();
      return this.welt.aliens.map((a) => anmelden(je, a));
    };
    this.vor = VOR_BEWEGUNG.flatMap(alleAnmelden);
    this.bots = BOTS.map((fabrik) => {
      const teil = fabrik();
      return { teil, k: this.botKontextFuer(zufallAus(startwertFuer(startwert, teil.name))) };
    });
    this.nach = NACH_BEWEGUNG.flatMap(alleAnmelden);
    const alle = [...this.vor, ...this.nach];
    this.handelnde = HANDELN.flatMap((name) => alle.filter((a) => a.teil.name === name));
    for (const a of this.vor) this.mit(a, () => a.teil.start(a.k));
    for (const { teil, k } of this.bots) teil.start(k);
    for (const a of this.nach) this.mit(a, () => a.teil.start(a.k));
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
    for (const a of this.vor) this.mit(a, () => a.teil.schritt(a.k, dt));
    for (const { teil, k } of this.bots) teil.schritt(k, dt);
    for (const f of welt.menschen) this.bewegen(f, dt);
    this.verdeckungPruefen();
    for (const a of this.nach) this.mit(a, () => a.teil.schritt(a.k, dt));
    // Noch einmal: Das Alien kann eben das Versteck hochgehoben oder jemanden in den Schuhkarton gesetzt haben.
    this.verdeckungPruefen();
    // Wer beim Abpfiff schon im Fenster hängt oder im Garten ist, hat noch einen Augenblick bis zum Tor.
    const fastDraussen = bisEnde(welt) > -GARTENWERTE.nachspiel && welt.menschen.some((f) => (f.gang !== null && DURCHGAENGE[f.gang.nr]!.hinaus) || (imGarten(f) && !wirdGefuehrt(f)));
    if (!welt.ergebnis && welt.uhr.rest <= 0 && !fastDraussen) welt.ergebnis = { sieger: siegerVon(welt.menschen), grund: 'zeitUm' };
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
    const s = this.sitze[sitz], alien = this.alienAn(sitz);
    if (this.beendet || !s || rolleVon(aktion) !== s.rolle) return false;
    // Die eine Stelle, an der ein Alien nichts tun kann, solange es weg ist.
    if (alien && aktion.art !== 'spiel' && aktion.art !== 'aufhoeren' && istWeg({ alien })) return false;
    if (alien && aktion.art === 'hand') {
      alien.handZiel = { x: aktion.x, z: aktion.z };
      return true;
    }
    if (!alien) {
      const f = menschAnSitz(this.welt, sitz);
      if (!f || f.ort !== 'haus') return false;
      if (aktion.art === 'laufen') { this.puffer.get(sitz)!.lege(aktion, aktion.folge); return true; }
      // In der Hand, im Durchgang, am Seil oder im Flug, halb im Versteck und auf der Nase bleibt nur das Zappeln; wer geschleudert wurde, rappelt sich damit auf.
      if (aktion.art !== 'zappeln' && (wirdGefuehrt(f) || f.gang || f.schlupf || f.luftweg || f.liegt > 0)) return false;
    }
    // Ein Alien fragt nur seine eigenen Teile. Ein Mensch fragt alle: Welches ihn in der Hand hat, weiß erst der Teil.
    return this.handelnde.some((a) => (!alien || !a.alien || a.alien === alien) && this.mit(a, () => a.teil.handeln(a.k, sitz, aktion)));
  }

  /** Die gefilterte Sicht eines Sitzes, mit allen Ereignissen nach `seitEreignis`. Verändert nichts. */
  sichtFuer(sitz: number, seitEreignis = 0): Sicht {
    const s = this.sitze[sitz];
    if (!s) throw new Error(`Sitz ${sitz} gibt es nicht.`);
    return alsAlien(this.welt, this.alienAn(sitz) ?? this.welt.aliens[0]!, () => baueSicht({
      welt: this.welt, sitze: this.sitze, sitz: s, ack: this.puffer.get(sitz)?.ack ?? 0,
      ereignisse: this.gemerkt.filter((g) => g.ereignis.nr > seitEreignis),
      zusaetze: [...this.vor, ...this.nach].map(({ teil, k }) => ({ name: teil.name, sicht: teil.sicht(k) })),
    }));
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
    if (f) f.tutAn = null;
    const alien = this.alienAn(sitz);
    if (alien) alien.griff = null;
  }

  private alienAn(sitz: number): Alien | undefined { return this.welt.aliens.find((a) => a.sitz === sitz); }
  /** Läuft er für ein Alien, ist das so lange `welt.alien`. */
  private mit<T>({ alien }: Angemeldet, tu: () => T): T { return alien ? alsAlien(this.welt, alien, tu) : tu(); }

  private uhrStellen(): void {
    const { welt } = this, { uhr } = welt;
    const vorher = uhr.phase;
    // Aus der Zeit gerechnet statt abgezogen, damit die Runde auf den Takt genau endet.
    Object.assign(uhr, uhrstand(uhr, welt.zeit));
    uhr.frisch = welt.takt === 1 || uhr.phase !== vorher;
    if (uhr.phase !== vorher && (uhr.phase === 'endspurt' || uhr.phase === 'verlaengerung')) this.melde({ art: uhr.phase });
  }

  private bewegen(f: Mensch, dt: number): void {
    // Den Puffer auch für Gefangene leeren, sonst liefen nach dem Befreien alte Schritte nach.
    const eingabe = this.puffer.get(f.sitz)!.naechste();
    if (f.ort !== 'haus') return;
    const { figur, vorfaelle } = menschSchritt(f, eingabe, dt, this.festFuer(this.welt), this.welt.dinge, nahWanne(f) ? badlage(this.welt.wanne, this.welt.zeit, this.welt.menschen) : undefined, this.welt);
    Object.assign(f, figur);
    for (const v of vorfaelle) {
      const ort = { x: f.x, y: f.y, z: f.z };
      if (v.art === 'sprung') this.melde({ art: 'sprung', mensch: f.id, ...ort });
      else if (v.art === 'landung') this.melde({ art: 'landung', mensch: f.id, hoehe: Math.max(0, v.hoehe), ...aufprallVon(v), ...ort });
      else if (v.art === 'schlupf') this.melde({ art: 'schlupf', mensch: f.id, ding: v.ding, raus: v.raus, ...v.aussen, y: 0 });
      else if (v.art === 'platsch') this.melde({ art: 'platsch', mensch: f.id, laut: v.laut, hinein: v.hinein, ...ort });
      else if (v.art === 'blatt') this.melde({ art: 'blatt', was: v.was, mensch: f.id, nr: v.nr, folge: v.folge, genau: v.genau, ...ort });
      else if (v.art === 'netz') this.melde({ art: 'netz', was: v.was, mensch: f.id, nr: v.nr, hin: v.hin, folge: v.folge, genau: v.genau, ...ort });
      else if (v.art === 'wasserhaut') { f.tutAn = null; f.knack = null; this.melde({ art: 'wasserhaut', mensch: f.id, hinein: v.hinein, ...ort }); }
      else if (v.art === 'fisch') this.melde({ art: 'fisch', was: 'ab', mensch: f.id, fisch: v.fisch, ...ort });
      else if (v.art === 'ritt') this.melde({ art: 'ritt', was: v.was, mensch: f.id, wucht: v.wucht, ...ort });
      else if (v.art === 'rumms') this.melde({ art: 'rumms', mensch: f.id, wucht: v.wucht, ...ort });
      else if (v.art === 'gang') { f.tutAn = null; f.knack = null; this.melde({ art: 'durchgang', mensch: f.id, durchgang: v.nr, rueck: v.rueck, gelaufen: true, ...ort }); if (DURCHGAENGE[v.nr]!.karton) unterwegsHinaus(f, v.nr, this.welt.zeit); }
      else if (v.art === 'schuss') this.melde({ art: 'haken', mensch: f.id, trifft: v.trifft, ...(v.gummi && { gummi: true as const }), ...zielstelle(v.daneben, v.gummi) });
      else if (v.art === 'seilkrach' || v.art === 'gelandet') this.melde({ art: v.art, mensch: f.id, ...ort });
      else if (v.art === 'absturz') this.melde({ art: 'absturz', mensch: f.id, wucht: v.wucht, wand: v.wand, ...ort });
      else if (v.art === 'hindurch') { f.draussenSeit = this.welt.zeit; this.melde({ art: 'ausbruch', mensch: f.id, durchgang: FLIEGERWEG.nr, ...ort }); }
      else if (v.art === 'klebt') { this.melde({ art: 'klebt', mensch: f.id, wucht: v.wucht, pappe: !!v.halt.pappe, ...ort }); merkeDelle(this.welt, v.halt); }
      else if (v.art === 'pelltAb') this.melde({ art: 'pelltAb', mensch: f.id, pappe: !!v.halt.pappe, ...ort });
      else if (v.art === 'frei') entkommen({ melde: (e) => this.melde(e) }, f, DARUEBER);
    }
    const durch = vorfaelle.find((v) => v.art === 'durch')?.nr;
    // Gefahren geht es ohne Knopf und ohne Klettern hinaus, und das nur durch die Katzenklappe.
    this.ausbruchPruefen(f, durch ?? f.gang?.nr ?? (f.fahrt && vorDerWand(f) ? HAUSTUERKLAPPE : undefined));
    // Eichhörnchen, Mäher und Boot tragen ihn bis in die Freiheit, ohne Umweg über ein Gartentor.
    if (durch !== undefined && istWildweg(durch)) {
      // Das Wurmloch hört mitten im Zimmer auf, an keiner Hauswand. Ohne diese Meldung wüsste niemand, wodurch er weg ist, und der Film bliebe aus.
      if (f.draussenSeit === null) this.hinausGemeldet(f, durch);
      entkommen({ melde: (e) => this.melde(e) }, f, DARUEBER);
    }
    const tor = imGarten(f) && !wirdGefuehrt(f) && f.liegt === 0 ? torBei(f, (f.fahrt?.wartet ?? 0) >= FLITZER.schranke - 1e-6) : null;
    if (tor !== null) entkommen({ melde: (e) => this.melde(e) }, f, tor);
  }

  /** Die feste Grenze ist die Hauswand, im Wildgarten die Hecke: Gemeldet wird, sobald er sie im Ausgang `nr` hinter sich hat, nicht erst, wenn er draußen steht. Noch einmal erst, wenn er wieder drinnen war. */
  private ausbruchPruefen(f: Mensch, nr: number | undefined): void {
    if (drinnen(f)) f.draussenSeit = null;
    else if (f.draussenSeit === null && nr !== undefined && DURCHGAENGE[nr]!.hinaus && vorDerWand(f)) this.hinausGemeldet(f, nr);
  }
  private hinausGemeldet(f: Mensch, nr: number): void {
    f.draussenSeit = this.welt.zeit;
    this.melde({ art: 'ausbruch', mensch: f.id, durchgang: nr, x: f.x, y: f.y, z: f.z });
  }

  private verdeckungPruefen(): void {
    for (const f of this.welt.menschen) deckungPruefen(this.welt, f);
  }

  private melde(inhalt: EreignisInhalt, alien?: number): void {
    const { welt } = this, { aliens } = welt;
    this.gemerkt.push({
      ereignis: { ...inhalt, nr: ++this.letztesEreignis, um: welt.zeit, ...(alien !== undefined && aliens.length > 1 ? { alien } : {}) },
      verborgen: aliens.map((a) => alsAlien(welt, a, () => istVerborgen(welt, inhalt))),
    });
    if (this.gemerkt.length > EREIGNISSE_MERKEN) this.gemerkt.shift();
  }

  private kontextFuer(zufall: () => number, alien: Alien | null): Kontext {
    const runde = this;
    return {
      welt: this.welt, zahlen: this.zahlen, sitze: this.sitze, zufall,
      get letztesEreignis() { return runde.letztesEreignis; },
      get fest() { return runde.festFuer(runde.welt); },
      melde: (e, von) => this.melde(e, von ?? alien?.nr),
      ereignisseSeit: (nr) => this.gemerkt.map((g) => g.ereignis).filter((e) => e.nr > nr && (!alien || e.alien === undefined || e.alien === alien.nr)),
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
const nameVon = (e: Eintrag): string => ('einmal' in e ? e.einmal() : e.jeAlien()()).name;
export const TAKTFOLGE: readonly string[] = [
  ...VOR_BEWEGUNG.map(nameVon), ...BOTS.map((f) => f().name), 'bewegung', ...NACH_BEWEGUNG.map(nameVon),
];
export { HANDELN };

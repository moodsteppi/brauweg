// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/raum.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Eine Runde mit bis zu 24 Plätzen: Spieler, Bots, Teams. Läuft auf dem Server und offline im Client.
import { luecken, wegDurchLuecken } from './innenweg.js';
import { ABSPRUNG_HOEHE, BESCHL, DACH_LUFT, bewegen, neuerKoerper, type Absicht, type Koerper } from './bewegung.js';
import type { Grundrisse } from './kollision.js';
import { autosRollen, eindellen, GEGENSTAND, motorKraft, prallSchaden, zoneVon, type Aufprall } from './rammen.js';
import { FORMEN, FZ, ausstiegsPunkt, fahren, fahrzeugZeile, fuhrparkAus, fuhrparkVerteilen, sitzPunkt, type Fahrzeug, type FahrzeugZeile } from './fahrzeuge.js';
import { FENSTER_HP, FENSTER_JE, eingangName, fensterFinden, type Eingang } from './verteidigung.js';
import { AUSBAU, AUSBAU_BIT, WERKBANK_PLAETZE, type AusbauId } from './versteck.js';
import { BIT, PLAETZE, SKINS, TAKT, TEAMGROESSE, type Eingabe, type Modus, type SpielerZeile, type Steckbrief, type BarrikadeZeile, type VersteckZeile, type ZombieZeile } from './protokoll.js';
import {
  DINGE, KISTE_ABWURF, ABWURF_FALL, waffenWert, GRANATE_R, ZUENDUNG, MOLOTOW_R, BRAND_DAUER, wurfStart, wurfSchritt, artInHand, kampfArt, waffeInHand, fernHand, inHand, zahlVon, vorrat, besteFern, rueckenWaffe, waehlen, naechsterPlatz, verbrauchen, umsetzen, stapelFrei, STAPEL_MAX, kisteMass, kisteFestSetzen, stufeGeben, artNr, aufheben, beuteInHaeusern, beuteVerteilen, inKisten, kisteDrehung, kisteHoehe, kisteKlein, kisteSorte, dingZeile, fallenLassen, heilenFertig, heilenStarten, nahTreffer, neuesInventar, strahlTreffer,
  type Art, type Ding, type DingZeile, type HausQuelle, type Inventar, type Ort, type Ziel,
} from './kampf.js';
import { rutscht } from './rutschen.js';
import { einlegen, entnehmen, type FachStueck, LAGER_MAX } from './umlagern.js';
import { Z, artVon, BLAEHER, PLATZ_R, PLATZ_Z, PLATZ_S, ZOMBIE_ARTEN, RIESE, STAMPF_R, WURF_R } from './zombies.js';
/** Koloss = Zombie-Art 3 */
const KOLOSS = 3;
export { GRANATE_R } from './kampf.js';
import { Nahweg, type Punkt, type Wegenetz } from './wegnetz.js';
import { BISS_HOEHE, Horde, type Beute, type ZombieGedaechtnis, type ZombieNeues } from './zombies.js';
import { SPIELGEBIET } from './welt.js';
import { FLUG_TEMPO, flugLage, flugPlanen, ueberGebiet, type Flug } from './flug.js';
import { AUSGAENGE, AUSZIEHEN, PHASEN, Runde, SEUCHE_SCHADEN, imKreis, type Ausgang, type SzenarioId } from './runde.js';
import { ARTEN, MAX_BRETTER, type HeilArt, herausnehmen, kugelWeg, schussUrsprung, SCHUSS_H, RUCKSACK, rucksackWert, schildAbfangen, RAKETE_V, RAKETE_R } from './kampf.js';
/** Trefferrechteck der Autos (halbe Maße): Achskreise ±1,3 m mit Radius 0,9 → 4,4 × 1,8 m */
import { MAX_STUFE } from './seltenheit.js';
import { Pingbuch, type PingAnfrage, type PingErgebnis } from './pings.js';

export interface Teilnehmer extends Steckbrief {
  k: Koerper;
  /** 21.12.: Bot – Landeplatz, zu dem er aus dem Flieger springt, und sein Versatz im Team (s) */
  landung?: { x: number; y: number; nach: number };
  absicht: Absicht;
  warteschlange: Eingabe[];
  ack: number;
  /** 21.12.: Kennung des Tabs (nie an andere senden) und Tick des Verbindungsabbruchs, solange die Figur auf ihn wartet */
  platz?: string; weg?: number;
  /** 25.12.: Kennung, unter der er in dieser Runde umfiel, starb oder gerettet wurde – bleibt auch nach „Zur Lobby“, das platz löscht */
  kennung?: string;
  /** Takte in Folge ohne Eingabe; angesparte Schritte (Figur stand) und Handlungen (Figur lief nur weiter), siehe schritt */
  ohne?: number; guthaben?: number; tatGuthaben?: number;
  /** letzte wirklich gelesene Eingabe; ack läuft ihr voraus, solange die Figur ohne Eingabe weiterläuft */
  gelesen?: number;
  leben: number;
  /** Bot: aktueller und vorheriger Wegknoten */
  ziel?: number; vorher?: number; pause?: number; merk?: { x: number; y: number; haenger: number; zk?: string; budget?: number; neuFuer?: string }; /** 25.12.: Zwischenpunkte zum Ziel (zx, zy) um Hindernisse; ende = Ziel nicht erreichbar, steht an der nächstgelegenen Stelle */ nahweg?: { zx: number; zy: number; punkte: Punkt[]; i: number; bis: number; da: boolean }; nahEnde?: { zx: number; zy: number }; nahAus?: { zx: number; zy: number; bis: number }; /** zuletzt gestreunt (Takt) */ streunt?: number;
  /** 25.12.: Lage gegenüber Zombies (botLage): Jäger näher als 3,2 / 8 m, Abstand des nächsten, freieste Richtung; flieht bis (Takt) */ lage?: { ab: number; nah: number; mittel: number; d: number; w: number; bis: number };
  /** Bot durchsucht ein Haus: Punkte der Reihe nach, zuletzt wieder hinaus */
  /** 19.12. Abend: Bot holt sich eine bewachte Truhe – Ziel-Kiste, Hängerprüfung, ausgelassene Kisten */
  wache?: { id: number; mx: number; my: number; haenger: number; seit: number; knoten: number[]; i: number }; wacheAus?: Set<number>;
  besuch?: { punkte: { x: number; y: number; nehmen: boolean }[]; i: number; zeit: number; mx: number; my: number; haenger: number; haus: number; raus?: boolean };
  /** Bot unterwegs zum eigenen Versteck */
  heim?: { zweck: 'lagern' | 'nacht' | 'holen'; knoten: number[]; i: number; innen: number; zeit: number };
  besucht?: Set<number>;
  /** Spur für Zombies, die den Sichtkontakt verloren haben */
  spur: { x: number; y: number }[];
  /** tot bis zu diesem Takt (dann neu am Start) */
  totBis: number;
  inv: Inventar;
  /** Tasten im letzten Takt (für Flanken) */
  alt: { nutzen: boolean; wechseln: boolean; nachladen: boolean; heilen: boolean; lager: boolean; versteck?: boolean; werfen?: boolean };
  /** zuletzt gedrückter Hotbar-Platz (Flanke) */
  altPlatz?: number; altUmsetzen?: number; altLagern?: number;
  altBauen?: number;
  /** Nr. des letzten Ablegens aus dem Rucksack */ altAblegen?: number;
  /** Hupe (12.12.): Tick, ab dem wieder gehupt werden darf */
  hupeAb?: number;
  /** 19.12.: Salve – Schüsse in Folge ohne Absetzen (Streuung wächst bei Dauerfeuer), letzter Schuss-Tick */
  salve?: number; salveTick?: number;
  /** 23.12.: Bot hängt fest, ein Mensch sieht aber hin – seit welchem Takt, zuletzt versucht */
  setzAb?: { seit: number; zuletzt: number };
  /** 19.12.: Bot wirft frühestens ab diesem Tick wieder */
  wurfAb?: number;
  /** 23.12.: Bot beobachtet einen Gegner für den Wurf: wo er zu Beginn stand, zuletzt gesehen */
  wurfZiel?: { id: number; x: number; y: number; ab: number; zuletzt: number };
  /** 20.12. abends (Robin: „Bots greifen nicht zurück an“): wer zuletzt getroffen hat und bis wann der Bot sich wehrt; gesehener Gegner seit Tick */
  angreifer?: number; angriffBis?: number; /** nächstes Flicken ohne Bretter frühestens */ flickAb?: number; /** Bot zielt auf Spieler id: seit wann, zuletzt */ zielt?: { id: number; seit: number; zuletzt: number }; /** Bot: Ort vor 5 s und wie oft er seitdem nicht wegkam */ anker?: { x: number; y: number; n: number }; /** Bot: Weg zum Ausgang war noch verseucht, frühestens dann neu prüfen */ ausgangAb?: number; /** Bot läuft in Deckung (bis Tick) */ deckung?: { x: number; y: number; bis: number }; gegnerSicht?: { id: number; seit: number };
  erledigt: number;
  /** Runde: ausgezogen (gerettet), Sekunden im Ausgang, Bot-Route zum Ausgang */
  draussen?: boolean; rausZeit?: number; route?: { knoten: number[]; i: number; ausgang: number };
  /** Punkte beim Ausziehen */
  gerettet?: number;
  /** 22.12.: umgehauen – wer (−1 Zombies/Seuche) mit welcher Waffe, Fortschritt der Hilfe (s), letzter Takt mit Helfer */
  unten?: { von: number; mit: number; hilfe: number; helferTick: number };
  /** wie oft in dieser Runde schon umgehauen */
  gefallen?: number;
  /** Bot: unterwegs zu einem umgehauenen Kollegen */
  helfen?: { id: number; knoten: number[]; i: number; ab: number; mx: number; my: number; haenger: number };
  /** 23.12.: Bot plündert einen Gefallenen – Nr. der Leiche, Weg dorthin, seit (s), Hängerprüfung; schon geplünderte Leichen */
  pluendern?: { nr: number; knoten: number[]; i: number; seit: number; mx: number; my: number; haenger: number; aus?: Set<number> }; gepluendert?: Set<number>;
}

export interface Versteck { team: number; haus: number; lager: Art[]; /** 22.12.: Ausrüstung im Lager (umlagern.ts) */ fach: FachStueck[]; hp: number; hpMax: number; ausbau: number;
  /** 22.12.: Fenster-Eingänge (Nr. ab 1; die Tür ist Nr. 0 mit hp oben) */ fenster: Eingang[]; /** letzter Takt, in dem an der Tür gerüttelt wurde */ ruetteln: number;
  /** 23.12.: Ansturm dieser Nacht (Phase, wie viele schon kamen, läuft seit Takt, zuletzt angegriffener Eingang) */ welle?: { phase: number; nr: number; seit: number; eingang: number } }
/** 22.12. (Robin: „Mitspieler reviven können wie in Fortnite fehlt auch“): umgehauen statt tot, solange noch jemand aus dem Team steht.
 *  Restkraft läuft in UNTEN_SEK ab (jedes weitere Mal schneller), ein Kollege hält HILFE_SEK lang E daneben */
export const UNTEN_SEK = 60, HILFE_SEK = 5, HILFE_WEIT = 1.9, HOCH_LEBEN = 30;
export { LAGER_MAX };
export const BARRIKADE_HP = 300, BRETTER_JE = 2;

export interface Wertung { team: number; punkte: number; gerettet: number; namen: string[]; /** je Name, gleiche Reihenfolge */ kills: number[] }

const BOTNAMEN = ['Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7', 'Bot 8', 'Bot 9', 'Bot 10', 'Bot 11', 'Bot 12',
  'Bot 13', 'Bot 14', 'Bot 15', 'Bot 16', 'Bot 17', 'Bot 18', 'Bot 19', 'Bot 20', 'Bot 21', 'Bot 22', 'Bot 23', 'Bot 24'];
/** 20.12.: Verzögerungsausgleich beim Schuss – so viele Takte darf der gezeigte Takt des Schützen zurückliegen */
export const AUSGLEICH_TAKTE = 20;
/** 25.12.: so viele Takte (0,5 s) läuft die letzte Eingabe weiter, wenn keine neue kommt; danach bleibt die Figur stehen (vorher lief sie endlos) */
export const OHNE_EINGABE = 15;
/** Eine Eingabe, die nicht mehr gerechnet wird, gibt ihre Tastendrücke an die nächste weiter – sonst ginge ein kurzer Sprung oder Schuss verloren */
function tastenWeiter(von: Eingabe, auf: Eingabe, sprung: boolean, tat: boolean) {
  if (sprung && von.springen) auf.springen = true;
  if (!tat) return;
  if ((von.schuss && !auf.schuss) || (von.werfen && !auf.werfen)) for (const k of ['zielen', 'zielA', 'zielS', 'zielG', 'zielK', 'zielSeite', 'sicht', 'zsicht', 'wurfArt', 'blick'] as const) if (von[k] !== undefined) (auf as unknown as Record<string, unknown>)[k] = von[k];
  for (const k of ['schuss', 'nutzen', 'wechseln', 'nachladen', 'heilen', 'werfen', 'versteck', 'lager'] as const) if (von[k]) auf[k] = true;
  for (const k of ['platz', 'bauen', 'ablegen', 'umsetzen', 'lagern'] as const) if (von[k] && !auf[k]) (auf as unknown as Record<string, unknown>)[k] = von[k];
}
const RUHE: Absicht = { vor: 0, seit: 0, rennen: false, springen: false, blick: 0 };

/** Absprung-/Lobby-Mitte (Markt) */
export const START_STANDARD = { x: -127, y: 498, streuung: 120 };
/** 20.12.: Zombie-Ecken der Warte-Lobby (nächster Wegpunkt zu zwei festen Versätzen vom Start) – Server und Client (Markierung) */
export function warteEcken(wege: { naechster(x: number, y: number): number; x: ArrayLike<number>; y: ArrayLike<number> }, sx: number, sy: number): [number, number][] {
  const aus: [number, number][] = [];
  for (const [dx, dy] of [[28, 18], [-26, -22]]) { const k = wege.naechster(sx + dx, sy + dy); if (k >= 0) aus.push([wege.x[k], wege.y[k]]); }
  return aus;
}

export class Raum {
  readonly teilnehmer = new Map<number, Teilnehmer>();
  tick = 0;
  private naechsteId = 1;
  /** Broweg-Gruppe → Team: Freunde aus der Lobby spielen zusammen (12.12.) */
  /** Gruppe aus der Lobby → ihre Teams (20.12. abends, Robin „Solo/Duo/Trio/Squads … mit Freunden testen“: ist die Gruppe größer als ein Team,
   *  füllen die Übrigen zusammen das nächste Team, statt einzeln in fremde Teams zu fallen) */
  private gruppenTeams = new Map<string, number[]>();
  private saat = 12345;
  private readonly nahweg: Nahweg;
  private nahTick = -1;
  readonly horde: Horde;
  readonly dinge = new Map<number, Ding>();
  /** Inhalt geschlossener Kisten (Kiste = Ding mit art 'kiste'), erscheint beim Öffnen als lose Dinge */
  readonly kistenInhalt = new Map<number, Ding[]>();
  /** fahrbare Autos (12.12.); Index = Id */
  fuhrpark: Fahrzeug[] = [];
  private naechstesDing = 1;
  /** Raster 8 m für Dinge */
  private dingRaster = new Map<number, Set<number>>();
  /** Ereignisse dieses Takts an alle: [art, ...]. Was zwischen zwei Takten dazukommt (jemand geht und lässt seine Beute fallen), steht im nächsten
   *  Takt vorn; verteilt = so viele davon hat der letzte Takt schon gemeldet (25.12., vorher gingen sie verloren und die Beute blieb unsichtbar) */
  ereignisse: (string | number)[][] = [];
  private verteilt = 0;
  /** Ablauf mit Tag/Nacht, Seuche und Ausgängen; null = freies Spiel (Tot = neu am Start) */
  runde: Runde | null = null;
  ende: Wertung[] | null = null;
  private phaseAlt = -1;
  private kofferDa = false;
  /** 19.12. Nacht: Versorgungsabwurf – wie viele angekündigt, welche schweben noch (Landung in Rundenzeit) */
  private abwurfNr = 0;
  private abwuerfe: { x: number; y: number; z: number; landet: number; dreh: number }[] = [];
  private menschenWaren = false;
  private leerSeit = 0;
  /** Verstecke je Team */
  readonly verstecke = new Map<number, Versteck>();
  /** aufgegebene Verstecke (Seuche): Lager liegt noch da, für jeden zu holen */
  readonly verlassene: Versteck[] = [];
  /** zählt hoch, wenn sich Verstecke ändern (für das Senden) */
  versteckVersion = 0;
  /** gemeinsame Welt mit eigenen Barrikaden (kollision.ts fuerRaum) */
  readonly welt: Grundrisse;

  constructor(
    readonly modus: Modus,
    welt: Grundrisse,
    private hoehe: (x: number, y: number) => number,
    private wege: Wegenetz,
    readonly start = { ...START_STANDARD },
    zombieAnzahl = 600,
    orte: Ort[] = [],
    private haeuser?: HausQuelle,
  ) {
    welt = this.welt = welt.fuerRaum(); this.nahweg = new Nahweg(welt, hoehe);
    welt.strasseBei = (x, y) => { const k = wege.naechster(x, y); return k >= 0 ? { x: wege.x[k], y: wege.y[k] } : null; };
    wege.pruefen((ax, ay, bx, by) => welt.strahl(ax, ay, bx, by, hoehe(ax, ay) + 1) >= 0.999 && welt.strahl(bx, by, ax, ay, hoehe(bx, by) + 1) >= 0.999);
    // ein Teil der Zombies wartet in Häusern
    const innen: { x: number; y: number }[] = [];
    // 20.12.: nur Plätze, die wirklich im Haus liegen (vorher lag gut ein Viertel draußen – „Hinterhalt“ auf der Straße)
    if (haeuser) for (let h = 0; h < haeuser.anzahl; h += 3) { const drin = (x: number, y: number) => haeuser.bei(x, y) === h;
      // (eingeklemmt hinter einer Theke: Platzfilter über freie Kniehöhen-Strahlen ließ nur 7–10 Plätze übrig – stattdessen springt der
      // Lauerer beim Ausbruch über Möbel bis ~1 m, siehe HECHT_HUB in zombies.ts)
      const p = haeuser.einrichtung(h).plaetze.find((q) => drin(q.x, q.y) && drin(q.x + 1, q.y) && drin(q.x - 1, q.y) && drin(q.x, q.y + 1) && drin(q.x, q.y - 1)); if (p) innen.push(p); }
    this.horde = new Horde(welt, hoehe, wege, () => this.zufall(), zombieAnzahl, SPIELGEBIET, innen);
    const beute: Ding[] = [];
    if (haeuser) {
      beute.push(...beuteInHaeusern(haeuser, this.zufall, 1));
      beute.push(...beuteVerteilen([], welt, wege, hoehe, this.zufall, SPIELGEBIET, 380));
    } else beute.push(...beuteVerteilen(orte, welt, wege, hoehe, this.zufall, SPIELGEBIET, orte.length ? 650 : 0));
    // 13.12. (Robin): Beute liegt in Kisten, die man öffnet – eigener Zufall, damit die Raumfolge für Proben/Tests gleich bleibt
    let ks = 1213;
    const { lose, kisten: alleKisten } = inKisten(beute, () => ((ks = (ks * 16807) % 2147483647) / 2147483647), (d) => !!haeuser && haeuser.bei(d.x, d.y) >= 0);
    // 20.12. (Robin: „sehr viele Kisten und sehr wenig Waffen im Verhältnis“; waffenbestand.ts: 6.764 Kisten, davon 4.573 Lattenkisten
    // ohne jede Waffe, nur 15 % mit Waffe): 55 % der Lattenkisten fallen weg – ihr Inhalt liegt lose (Bodenbeute wie im BR) –, und
    // 35 % der übrigen bekommen eine Waffe samt Munition (werden Munitionskiste). Eigener Zufall, die Raumfolge bleibt gleich.
    let lsaat = 2020;
    const lz = () => ((lsaat = (lsaat * 16807) % 2147483647) / 2147483647);
    const LATTEN_WAFFEN: Art[] = ['pistole', 'pistole', 'mp', 'schrot', 'revolver', 'mp', 'sturm'];
    const kisten: typeof alleKisten = [];
    for (const e of alleKisten) {
      if (Raum.ohneTruhenWaffen || kisteSorte(e.kiste.n) !== 0) { kisten.push(e); continue; }
      if (lz() < 0.55) { for (const d of e.inhalt) { d.x = e.kiste.x; d.y = e.kiste.y; d.z = e.kiste.z; lose.push(d); } continue; }
      if (lz() < 0.35) {
        const art = LATTEN_WAFFEN[Math.floor(lz() * LATTEN_WAFFEN.length)], muni = DINGE[art].waffe!.muni!;
        e.inhalt.push({ id: 0, art, n: 1, x: e.kiste.x, y: e.kiste.y, z: e.kiste.z }, { id: 0, art: muni, n: muni === 'muni_s' ? 12 : muni === 'muni_g' ? 20 : 24, x: e.kiste.x, y: e.kiste.y, z: e.kiste.z });
        e.kiste.n = (e.kiste.n & ~6) | (1 << 1); // Sorte 1: Munitionskiste
      }
      kisten.push(e);
    }
    for (const d of lose) this.dingDazu(d, false);
    for (const { kiste, inhalt } of kisten) { this.dingDazu(kiste, false); this.kistenInhalt.set(kiste.id, inhalt); }
    // 19.12. (Robin: „stärkere Zombies einkalkuliert“): an gut 40 % der beschlagenen Truhen draußen döst ein Koloss als Wächter
    // vor der Vorderseite – eigener Zufall, gesetzt aus dösenden Zombies der Horde (Anzahl bleibt gleich)
    let wsaat = 1912;
    const wz = () => ((wsaat = (wsaat * 16807) % 2147483647) / 2147483647);
    const frei = this.horde.zombies.filter((z) => (z.art ?? 0) !== KOLOSS && z.zustand === Z.DOESEN);
    const lohn: Art[] = ['sturm', 'mp', 'schrot', 'gewehr', 'sturm'];
    for (const { kiste, inhalt } of kisten) {
      // Munitionskiste oder Truhe, groß und draußen (drinnen passt der Koloss nicht durch die Türen)
      if (kisteSorte(kiste.n) === 0 || kisteSorte(kiste.n) === 3 || kisteKlein(kiste.n) || (haeuser && haeuser.bei(kiste.x, kiste.y) >= 0) || wz() > 0.45 || !frei.length) continue;
      const w = ((kiste.n >> 3) & 15) * Math.PI / 8, fx = Math.sin(w), fy = -Math.cos(w);
      const x = kiste.x + fx * 2.6, y = kiste.y + fy * 2.6;
      if (welt.strahl(kiste.x, kiste.y, x, y, kiste.z + 1) < 1) continue;
      const z = frei.pop()!;
      Object.assign(z, { x, y, z: hoehe(x, y), vx: 0, vy: 0, art: KOLOSS, leben: ZOMBIE_ARTEN[KOLOSS].leben, zielX: x, lauer: false, zielY: y, heimX: x, heimY: y, blick: Math.atan2(fx, fy) });
      this.waechter++; this.bewacht.add(kiste.id); kiste.n |= 128; // Bit 7: bewacht (Client glimmt sie stärker)
      inhalt.push({ id: 0, art: lohn[Math.floor(wz() * lohn.length)], n: 1, x: kiste.x, y: kiste.y, z: kiste.z }); // Lohn: eine Waffe dazu
    }
    // 19.12. Nacht (Robin: „Spieler sollen alle Waffen haben“; Messung waffenbestand.ts: 77 Fernwaffen in 6.764 Kisten, nach 3 min
    // 5 von 22 Bots bewaffnet): wie im BR hat fast jede Truhe eine Fernwaffe samt passender Munition, ein Teil der Spinde auch.
    // Eigener Zufall – die Raumfolge bleibt für Proben und Tests gleich.
    let tsaat = 2012;
    const tz = () => ((tsaat = (tsaat * 16807) % 2147483647) / 2147483647);
    const TRUHEN_WAFFEN: [Art, number][] = [['pistole', 30], ['schrot', 20], ['mp', 18], ['revolver', 12], ['gewehr', 10], ['sturm', 10]];
    const summe = TRUHEN_WAFFEN.reduce((s, [, g]) => s + g, 0);
    for (const { kiste, inhalt } of kisten) {
      const s = kisteSorte(kiste.n);
      if (Raum.ohneTruhenWaffen || (s !== 2 && s !== 3) || inhalt.some((d) => DINGE[d.art].typ === 'fern') || tz() > (s === 2 ? 0.75 : 0.3)) continue;
      let r = tz() * summe, art: Art = 'pistole';
      for (const [a, g] of TRUHEN_WAFFEN) { r -= g; if (r < 0) { art = a; break; } }
      const muni = DINGE[art].waffe!.muni!;
      inhalt.push({ id: 0, art, n: 1, x: kiste.x, y: kiste.y, z: kiste.z }, { id: 0, art: muni, n: muni === 'muni_s' ? 12 : muni === 'muni_g' ? 20 : 24, x: kiste.x, y: kiste.y, z: kiste.z });
      this.truhenWaffen++;
    }
    // 20.12. (BR-Gefühl: Schild): in einem Drittel der Truhen eine Schutzweste – eigener Durchgang, damit die Waffenwahl oben gleich bleibt
    for (const { kiste, inhalt } of kisten) if (kisteSorte(kiste.n) === 2 && tz() < 0.35) inhalt.push({ id: 0, art: 'weste', n: 1, x: kiste.x, y: kiste.y, z: kiste.z });
    // 19.12. Abend (Robin: BR-Gefühl, starke Zombies): ein Riese als Boss auf dem Bahnhofsplatz – erster freie Platz der Liste
    // (nicht im Haus, Wand frei), gesetzt aus einem dösenden Zombie. Ohne Häuser (Tests mit Testwelt) nur, wenn der Platz frei ist.
    for (const [x, y] of [[-700, 893], [-706, 884], [-692, 900], [-712, 896]] as const) {
      if (!frei.length || (haeuser && haeuser.bei(x, y) >= 0) || welt.strahl(x - 1.5, y, x + 1.5, y, hoehe(x, y) + 1) < 1 || welt.strahl(x, y - 1.5, x, y + 1.5, hoehe(x, y) + 1) < 1) continue;
      const z = frei.pop()!;
      Object.assign(z, { x, y, z: hoehe(x, y), vx: 0, vy: 0, art: RIESE, leben: ZOMBIE_ARTEN[RIESE].leben, zielX: x, lauer: false, zielY: y, heimX: x, heimY: y, blick: Math.PI, zustand: Z.DOESEN, opfer: -1 });
      this.riese = { x, y };
      break;
    }
    // Autos mit eigenem Zufall: der Raumzufall bleibt für alles andere unverändert (Proben und Tests rechnen mit seiner Folge)
    let saat = 4711;
    const zf = () => ((saat = (saat * 16807) % 2147483647) / 2147483647);
    // 22.12.: alle parkenden Autos der Stadt (parkplaetze.ts); Testwelten ohne solche Plätze verteilen wie früher
    if (welt.autoPlaetze.length) this.fuhrpark = fuhrparkAus(welt.autoPlaetze);
    else { this.fuhrpark = fuhrparkVerteilen(welt, wege, hoehe, zf, SPIELGEBIET, 36, 90, start); for (const f of this.fuhrpark) { f.bewegt = true; this.autoHinstellen(f); } }
  }

  /** nur Wagen, die nicht mehr so dastehen wie am Anfang – den Rest kennt der Client aus denselben Weltdaten */
  fahrzeugZeilen(): FahrzeugZeile[] { return this.fuhrpark.filter((f) => f.bewegt).map(fahrzeugZeile); }
  /** abgerissene Gegenstände (Index in welt.gegenstaende), für Nachzügler und den Rundenstart */
  umgerissen = new Set<number>();
  private autoHinstellen(f: Fahrzeug) { const m = FORMEN[f.form] ?? FORMEN[0]; this.welt.autoFest(f.id, f.x, f.y, f.z, f.kurs, m.lang, m.breit, m.hoch); }
  private fzStand = { tick: -1, zeilen: [] as { z: FahrzeugZeile; s: string; seit: number }[] };
  private fzGesendet = new Map<number, number>();
  /** 23.12. (`vollerserver.mjs`): nur Autos, die sich seit der letzten Meldung an diesen Spieler geändert haben (vorher 15-mal je Sekunde alle,
   *  ein Viertel der Datenmenge). Abgleich 23.12.: wie fahrzeugZeilen nur bewegte Wagen. Der Client führt sie zusammen; beim ersten Mal und nach dem Wiederkommen kommen alle. */
  fahrzeugNeues(id: number): FahrzeugZeile[] | undefined {
    const f = this.fzStand;
    if (f.tick !== this.tick) {
      f.tick = this.tick;
      this.fuhrpark.forEach((w, i) => { if (!w.bewegt) return; const z = fahrzeugZeile(w), s = z.join(), a = f.zeilen[i]; if (!a || a.s !== s) f.zeilen[i] = { z, s, seit: this.tick }; });
    }
    const ab = this.fzGesendet.get(id) ?? -1, neu = f.zeilen.filter((e) => e.seit > ab).map((e) => e.z);
    this.fzGesendet.set(id, this.tick);
    return neu.length ? neu : undefined;
  }
  /** neue Verbindung für dieselbe Figur: wieder alle Autos schicken */
  fahrzeugeVergessen(id: number) { this.fzGesendet.delete(id); }

  /** E: im Auto aussteigen; sonst ins nächste Auto in Reichweite (Fahrer, wenn frei, sonst der erste freie Platz), außer ein Ding liegt deutlich näher */
  private autoNutzen(t: Teilnehmer): boolean {
    if (t.k.fz !== undefined && t.k.fz >= 0) { this.aussteigen(t); return true; }
    let best: Fahrzeug | null = null, bd = FZ.REICHWEITE;
    for (const f of this.fuhrpark) { if (f.wrack) continue; const d = Math.hypot(f.x - t.k.x, f.y - t.k.y); if (d < bd && Math.abs(f.z - t.k.z) < 2) { bd = d; best = f; } }
    if (!best) return false;
    const ding = this.naechstesDingBei(t.k.x, t.k.y, t.k.z);
    if (ding && Math.hypot(ding.x - t.k.x, ding.y - t.k.y) < bd - 1) return false;
    const platz = best.sitze.indexOf(-1);
    if (platz < 0) return false;
    this.einsteigen(t, best, platz);
    return true;
  }

  private einsteigen(t: Teilnehmer, best: Fahrzeug, platz: number) {
    best.sitze[platz] = t.id; best.bewegt = true;
    const v = platz === 0 ? best.tempo : 0;
    Object.assign(t.k, { fz: best.id, platz, form: best.form, schub: best.schub ? { ...best.schub, an: false, k: 0 } : undefined, kurs: best.kurs, vx: Math.sin(best.kurs) * v, vy: Math.cos(best.kurs) * v, vz: 0, luft: 0, amBoden: true, z: best.z });
    Object.assign(t.k, platz === 0 ? { x: best.x, y: best.y } : sitzPunkt(best, platz));
    this.heilenAbbrechen(t);
    this.ereignisse.push(['einsteigen', t.id, best.id, platz]);
  }

  /**
   * Bots im Team eines Menschen fahren mit (12.12. abends): fährt ein Mensch aus ihrem Team einen Wagen, der fast steht, und sie sind
   * bis 12 m dran, steigen sie als Mitfahrer ein (fahren selbst nie). Ohne Fahrer aus dem Team steigen sie wieder aus.
   * true: sitzt im Auto (Bewegung macht dann der Wagen, schießen darf er weiter)
   */
  private botMitfahren(t: Teilnehmer): boolean {
    if (t.k.fz !== undefined && t.k.fz >= 0) {
      const f = this.fuhrpark[t.k.fz], fahrer = f && f.sitze[0] >= 0 ? this.teilnehmer.get(f.sitze[0]) : undefined;
      if (!fahrer || fahrer.bot || fahrer.team !== t.team) { this.aussteigen(t); return false; }
      return true;
    }
    if (this.tick % 6 !== t.id % 6) return false;
    for (const f of this.fuhrpark) {
      if (Math.abs(f.tempo) > 3 || f.wrack || f.brennt > 0) continue;
      const fahrer = f.sitze[0] >= 0 ? this.teilnehmer.get(f.sitze[0]) : undefined;
      if (!fahrer || fahrer.bot || fahrer.team !== t.team) continue;
      if (Math.hypot(f.x - t.k.x, f.y - t.k.y) > 12 || Math.abs(f.z - t.k.z) > 3) continue;
      const platz = f.sitze.indexOf(-1);
      if (platz < 1) continue;
      this.einsteigen(t, f, platz);
      return true;
    }
    return false;
  }

  aussteigen(t: Teilnehmer) {
    const f = this.fuhrpark[t.k.fz ?? -1], platz = t.k.platz ?? 0;
    if (f) {
      if (f.sitze[platz] === t.id) f.sitze[platz] = -1;
      const p = ausstiegsPunkt(f, platz, this.welt, this.hoehe);
      Object.assign(t.k, { x: p.x, y: p.y, z: this.hoehe(p.x, p.y), vx: 0, vy: 0, vz: 0, amBoden: true });
      this.ereignisse.push(['aussteigen', t.id, f.id]);
    }
    t.k.fz = -1; t.k.platz = undefined; t.k.kurs = undefined; t.k.rumms = 0; t.k.schub = undefined; t.k.form = undefined;
    // rollt ohne Fahrer aus. Rückweg 23.12.: Schwung aus dem Wagen, nicht aus t.k – das steht oben schon auf 0 (in brauweg blieb der Wagen
    // dadurch beim Aussteigen stehen und meldete weiter sein altes Tempo)
    if (f && platz === 0 && Math.abs(f.tempo) > 0.3) { f.stoss = { vx: Math.sin(f.kurs) * f.tempo, vy: Math.cos(f.kurs) * f.tempo, w: 0 }; this.welt.autoStoss.set(f.id, f.stoss); }
    if (f && platz === 0) { f.lenk = 0; if (f.schub) f.schub = { ...f.schub, an: false, k: 0 }; }
  }

  /** nach den Teilnehmern: Fahrerkörper ins Auto übernehmen, ohne Fahrer ausrollen, Mitfahrer auf ihre Plätze, Zombies umfahren */
  private fuhrparkSchritt(dt: number) {
    const stoesse: Aufprall[] = [], amSteuer = new Set<number>();
    for (const f of this.fuhrpark) { const t = f.bewegt && f.sitze[0] >= 0 ? this.teilnehmer.get(f.sitze[0]) : undefined; if (t && t.k.fz === f.id && t.k.platz === 0) { amSteuer.add(f.id); if (t.k.stoesse?.length) { stoesse.push(...t.k.stoesse); t.k.stoesse = undefined; } } }
    stoesse.push(...autosRollen(this.welt, this.hoehe, dt, (id) => amSteuer.has(id)));
    this.stoesseUebernehmen(amSteuer);
    for (const f of this.fuhrpark) {
      if (!f.bewegt) continue;
      if (f.brennt > 0) { f.brennt -= dt; if (f.brennt <= 0) { this.bumm(f); continue; } }
      if (f.wrack) { if (f.stoss && Math.abs(f.tempo) > FZ.UMFAHREN) this.umfahren(f); continue; }
      for (let p = 0; p < FZ.SITZE; p++) {
        const id = f.sitze[p]; if (id < 0) continue;
        const t = this.teilnehmer.get(id);
        if (!t || t.k.fz !== f.id || t.k.platz !== p) { f.sitze[p] = -1; continue; }
        if (t.leben <= 0 || t.draussen) this.aussteigen(t);
      }
      const fahrer = f.sitze[0] >= 0 ? this.teilnehmer.get(f.sitze[0]) : undefined;
      if (fahrer) {
        const k = fahrer.k; k.motor = motorKraft(f.lp / FZ.LP); if (f.kratz) f.kratz = Math.max(0, f.kratz - dt);
        f.x = k.x; f.y = k.y; f.z = k.z; f.kurs = k.kurs ?? f.kurs;
        f.tempo = k.vx * Math.sin(f.kurs) + k.vy * Math.cos(f.kurs); f.quer = k.vx * Math.cos(f.kurs) - k.vy * Math.sin(f.kurs); if (Math.abs(f.quer) < 0.4) f.quer = 0;
        f.schub = k.schub; f.lenk = Math.max(-1, Math.min(1, fahrer.absicht?.seit ?? 0)); this.autoHinstellen(f);
        const r = k.rumms ?? 0;
        if (r > 0) {
          // harter Aufprall tut weh, tötet aber nie (sonst wäre jede Hauswand eine Falle)
          if (r > 12) for (const id of f.sitze) { const o = this.teilnehmer.get(id); if (o && o.leben > 0) o.leben = Math.max(1, o.leben - (r - 12) * 2.5); }
          this.horde.laerm(f.x, f.y, 45);
          k.rumms = 0;
        }
        // Motor läuft: lockt im Umkreis 25 m (stehend) bis ~60 m (Vollgas) – der Preis fürs schnelle Fortkommen
        this.horde.laerm(f.x, f.y, 25 + Math.abs(f.tempo) * 1.5 + (f.schub?.an ? 25 : 0) + Math.min(15, Math.abs(f.quer ?? 0) * 3)); // quietschende Reifen hört man weit
      } else if (f.quer) f.quer = 0;
      for (let p = 1; p < FZ.SITZE; p++) {
        const t = f.sitze[p] >= 0 ? this.teilnehmer.get(f.sitze[p]) : undefined;
        if (t) Object.assign(t.k, sitzPunkt(f, p), { z: f.z, vx: Math.sin(f.kurs) * f.tempo, vy: Math.cos(f.kurs) * f.tempo, vz: 0, kurs: f.kurs });
      }
      if (Math.hypot(f.tempo, f.quer ?? 0) > FZ.UMFAHREN) { this.umfahren(f, fahrer); if (fahrer && this.warte <= 0) this.kistenRammen(f, fahrer); }
    }
    for (const s of stoesse) this.aufprall(s);
  }

  /** 22.12.: weggestoßene Wagen aus der Kollision in den Fuhrpark holen. Sitzt dort selbst jemand am Steuer, bekommt er den Stoß ab */
  private stoesseUebernehmen(amSteuer: ReadonlySet<number>) {
    for (const id of this.welt.beruehrt) {
      if (id >= GEGENSTAND) continue;
      const f = this.fuhrpark[id], q = this.welt.autoVon(id); if (!f || !q) continue;
      const s = this.welt.autoStoss.get(id), kurs = Math.atan2(q.nx, q.ny); f.bewegt = true;
      if (amSteuer.has(id)) {
        const k = this.teilnehmer.get(f.sitze[0])!.k, dk = Math.atan2(Math.sin(kurs - f.kurs), Math.cos(kurs - f.kurs)); k.x += q.x - f.x; k.y += q.y - f.y; k.kurs = (k.kurs ?? f.kurs) + dk + (s ? Math.max(-0.2, Math.min(0.2, s.w * 0.1)) : 0);
        if (s) { const nx = Math.sin(k.kurs), ny = Math.cos(k.kurs), dazu = s.vx * nx + s.vy * ny; k.vx += nx * dazu; k.vy += ny * dazu; this.welt.autoStoss.delete(id); }
        continue;
      }
      f.x = q.x; f.y = q.y; f.z = q.z; f.kurs = kurs; f.stoss = s; f.tempo = s ? s.vx * q.nx + s.vy * q.ny : 0;
    }
    this.welt.beruehrt.clear();
    // Rückweg 23.12.: ausgerollt (autosRollen hat den Stoß gelöscht, ohne den Wagen zu melden) – sonst bliebe das letzte Tempo stehen,
    // und ein Wrack mit altem Stoß führe in umfahren() immer weiter Zombies um
    for (const f of this.fuhrpark) if (f.stoss && !amSteuer.has(f.id) && !this.welt.autoStoss.has(f.id)) { f.stoss = undefined; f.tempo = 0; }
  }

  /** Aufprall verbuchen: Delle an der Stelle, Lebenspunkte, Lärm; abgerissene Gegenstände merken */
  private aufprall(s: Aufprall) {
    const r1 = (v: number) => Math.round(v * 10) / 10;
    if (s.id >= GEGENSTAND) {
      const i = s.id - GEGENSTAND, g = this.welt.gegenstaende[i], f = this.fuhrpark[s.gegen]; if (!g || this.umgerissen.has(i)) return;
      this.umgerissen.add(i); const von = f?.sitze[0] ?? -1, t = this.teilnehmer.get(von), vx = f?.stoss?.vx ?? t?.k.vx ?? 0, vy = f?.stoss?.vy ?? t?.k.vy ?? 0;
      this.ereignisse.push(['umgefahren', i, r1(vx), r1(vy), r1(s.x), r1(s.y), s.gegen]); this.horde.laerm(g.x, g.y, 40);
      if (f) { // schwere Teile hinterlassen eine kleine Delle
        const m = FORMEN[f.form], w = s.wucht * Math.min(0.5, g.masse / 260); f.dellen = eindellen(f.dellen ?? 0, zoneVon(f, m.lang / 2, m.breit / 2, s.x, s.y), w); if (w > 4) this.autoSchaden(f, prallSchaden(w), von);
      }
      return;
    }
    const f = this.fuhrpark[s.id]; if (!f) return;
    if (s.gegen === -2) { if (f.kratz) return; f.kratz = 0.35; } // Schrammen an der Wand nicht dreißigmal je Sekunde
    const m = FORMEN[f.form], taeter = s.gegen >= 0 && s.gegen < GEGENSTAND ? this.fuhrpark[s.gegen]?.sitze[0] ?? -1 : f.sitze[0], wucht = s.gegen === -2 ? s.wucht * 0.6 : s.wucht, zone = zoneVon(f, m.lang / 2, m.breit / 2, s.x, s.y);
    f.dellen = eindellen(f.dellen ?? 0, zone, wucht); f.bewegt = true;
    this.ereignisse.push(['prall', f.id, r1(wucht), zone, r1(s.x), r1(s.y)]); this.horde.laerm(f.x, f.y, 45);
    // an der Wand meldet der Fahrer den Rumms schon selbst (fuhrparkSchritt); beim Zusammenstoß tut es den Insassen beider Wagen weh, tötet aber nie
    if (s.gegen >= 0 && wucht > 12) for (const id of f.sitze) { const o = this.teilnehmer.get(id); if (o && o.leben > 0) o.leben = Math.max(1, o.leben - (wucht - 12) * 2.5); }
    const lp = prallSchaden(wucht); if (lp > 0) this.autoSchaden(f, lp, taeter);
  }

  /** 21.12.: große Kisten zerbrechen unterm Auto (vorher fuhr es mitten hindurch) – der Inhalt fliegt heraus, der Wagen verliert etwas Schwung */
  private kistenRammen(f: Fahrzeug, fahrer: Teilnehmer) {
    for (const id of this.welt.kistenUnter(f.x, f.y, Math.sin(f.kurs), Math.cos(f.kurs), FORMEN[f.form].lang / 2, FORMEN[f.form].breit / 2 + 0.05, f.z)) {
      const d = this.dinge.get(id); if (!d) continue;
      if (d.art === 'kiste') this.kisteOeffnen(fahrer, d, true); else this.dingWeg(d);
      fahrer.k.vx *= 0.8; fahrer.k.vy *= 0.8;
      this.ereignisse.push(['splitter', Math.round(d.x * 10) / 10, Math.round(d.y * 10) / 10, Math.round(d.z * 10) / 10], ['rumms', f.id, 6]);
      this.horde.laerm(d.x, d.y, 40);
    }
  }

  /** Treffer am Auto: Lebenspunkte runter, bei 0 fängt er Feuer (Explosion nach FZ.BRENNT s) */
  private autoSchaden(f: Fahrzeug, schaden: number, von: number) {
    if (f.wrack || this.warte > 0) return;
    f.lp -= schaden; f.zuletzt = von; f.bewegt = true;
    if (f.lp <= 0 && f.brennt <= 0) { f.lp = 0; f.brennt = FZ.BRENNT; this.ereignisse.push(['brennt', f.id]); this.horde.laerm(f.x, f.y, 40); }
  }

  /** Explosion: Insassen raus, Schaden im Umkreis (Zombies, alle Spieler, andere Autos – Kettenreaktion), Wrack bleibt stehen */
  private bumm(f: Fahrzeug) {
    f.brennt = 0; f.wrack = true; f.tempo = 0; f.lp = 0; f.bewegt = true; this.welt.autoFelge.add(f.id);
    const taeter = f.zuletzt !== undefined ? this.teilnehmer.get(f.zuletzt) ?? null : null;
    for (const id of f.sitze) { const o = id >= 0 ? this.teilnehmer.get(id) : undefined; if (o) this.aussteigen(o); }
    this.ereignisse.push(['bumm', f.id, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10, Math.round(f.z * 10) / 10]);
    const R = FZ.BUMM_R;
    for (const z of this.horde.zombies) {
      if (z.zustand === Z.TOT || Math.abs(z.x - f.x) > R || Math.abs(z.y - f.y) > R || Math.abs(z.z - f.z) > 4) continue;
      const d = Math.hypot(z.x - f.x, z.y - f.y); if (d >= R) continue;
      const tot = this.horde.verletzen(z, FZ.BUMM_Z * (1 - d / R), f.x, f.y, taeter?.id ?? -1);
      if (tot && taeter) taeter.erledigt++;
      const a = d || 1, w = (1 - d / R) * 2.5 * (1 - artVon(z).stossFest);
      if (!tot && w > 0.05) { this.welt.schieben(z, ((z.x - f.x) / a) * w, ((z.y - f.y) / a) * w, 0.3, z.z); z.vx = 0; z.vy = 0; z.angriff = Math.max(z.angriff, 1.5); }
    }
    for (const o of this.teilnehmer.values()) {
      if (o.leben <= 0 || o.draussen || Math.abs(o.k.z - f.z) > 4 || this.warte > 0) continue;
      const d = Math.hypot(o.k.x - f.x, o.k.y - f.y); if (d >= R) continue;
      o.leben = Math.max(0, o.leben - schildAbfangen(o.inv, FZ.BUMM_S * (1 - d / R)));
      this.heilenAbbrechen(o);
      this.ereignisse.push(['treffer', 's', o.id, taeter?.id ?? -1, Math.round(o.k.x * 10) / 10, Math.round(o.k.y * 10) / 10, Math.round((o.k.z + 1.1) * 10) / 10, this.totBit(o), 0]);
      if (o.leben <= 0) this.sterben(o, taeter && taeter !== o ? taeter : null);
    }
    for (const g of this.fuhrpark) {
      if (g === f || g.wrack) continue;
      const d = Math.hypot(g.x - f.x, g.y - f.y); if (d < R) this.autoSchaden(g, 200 * (1 - d / R), f.zuletzt ?? -1);
    }
    this.horde.laerm(f.x, f.y, 150);
  }

  /** Zombies vor dem Bug (bzw. hinter dem Heck beim Zurücksetzen) fallen um oder werden schwer verletzt und zur Seite geschleudert */
  private umfahren(f: Fahrzeug, fahrer?: Teilnehmer) {
    const nx = Math.sin(f.kurs), ny = Math.cos(f.kurs), s = Math.sign(f.tempo), v = Math.hypot(f.tempo, f.quer ?? 0), breit = Math.abs(f.quer ?? 0) > 2 ? 2.1 : 1.2; // im Drift räumt die ganze Flanke ab
    const vorn = FORMEN[f.form].lang / 2 - 0.4, bx = f.x + nx * vorn * s, by = f.y + ny * vorn * s;
    for (const z of this.horde.zombies) {
      if (z.zustand === Z.TOT || Math.abs(z.x - f.x) > 4 || Math.abs(z.y - f.y) > 4) continue;
      if (Math.hypot(z.x - bx, z.y - by) > 1.3 && Math.hypot(z.x - f.x, z.y - f.y) > breit) continue;
      const tot = this.horde.verletzen(z, 60 + v * 8, f.x, f.y, fahrer?.id ?? -1);
      // seitlich weg: auf die Seite, auf der er steht
      const q = (z.x - f.x) * ny - (z.y - f.y) * nx >= 0 ? 1 : -1;
      this.welt.schieben(z, (ny * q * 1.5 + nx * s) * 1.2, (-nx * q * 1.5 + ny * s) * 1.2, 0.3, z.z);
      z.vx = 0; z.vy = 0; z.angriff = Math.max(z.angriff, 1.2);
      f.tempo *= 0.93;
      if (fahrer) { fahrer.k.vx *= 0.93; fahrer.k.vy *= 0.93; if (tot) fahrer.erledigt++; }
      this.ereignisse.push(['treffer', 'z', z.id, fahrer?.id ?? -1, Math.round(z.x * 10) / 10, Math.round(z.y * 10) / 10, Math.round((z.z + 1.2) * 10) / 10, tot ? 1 : 0, 0]);
    }
  }

  /** 19.12. Nacht (Robin: Truhen und Waffen wie im Battle Royale): Versorgungsabwurf. Zu festen Zeiten wird ein freier Platz draußen
   *  (sauber, fällt spät, 3 m rundum frei, nicht an Ausgängen) angekündigt; ABWURF_FALL s später landet dort eine Truhe (Bit KISTE_ABWURF)
   *  mit epischer/legendärer Waffe, Munition dafür, Granate und Medkit. Die Landung macht Lärm und holt Zombies her. */
  private abwurfSchritt(r: Runde) {
    const zeiten = r.abwurfZeiten;
    if (this.abwurfNr < zeiten.length && r.zeit >= zeiten[this.abwurfNr]) {
      this.abwurfNr++;
      const p = this.abwurfPlatz(r);
      if (p) {
        const landet = r.zeit + ABWURF_FALL * Math.max(r.tempo, 0.25);
        this.abwuerfe.push({ ...p, landet });
        this.ereignisse.push(['abwurf', Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 100) / 100, Math.round((landet - r.zeit) * 10) / 10, p.dreh]);
      }
    }
    for (let i = this.abwuerfe.length - 1; i >= 0; i--) {
      const a = this.abwuerfe[i];
      if (r.zeit < a.landet) continue;
      this.abwuerfe.splice(i, 1);
      const kiste: Ding = { id: 0, art: 'kiste', n: (2 << 1) | (a.dreh << 3) | KISTE_ABWURF, x: a.x, y: a.y, z: a.z };
      this.dingDazu(kiste);
      const waffen: Art[] = ['sturm', 'gewehr', 'schrot', 'mp', 'revolver'];
      const w = waffen[Math.floor(this.zufall() * waffen.length)];
      const muni = DINGE[w].waffe!.muni as Art;
      const inhalt: Ding[] = [
        { id: 0, art: w, n: 1, x: a.x, y: a.y, z: a.z, stufe: this.zufall() < 0.4 ? 4 : 3 },
        { id: 0, art: muni, n: muni === 'muni_s' ? 12 : muni === 'muni_g' ? 30 : 36, x: a.x, y: a.y, z: a.z },
        { id: 0, art: 'granate', n: 2, x: a.x, y: a.y, z: a.z },
        { id: 0, art: 'medkit', n: 1, x: a.x, y: a.y, z: a.z },
      ];
      // 20.12.: jeder erste, dritte … Abwurf bringt zusätzlich einen Raketenwerfer mit 3 Raketen (ohne Zufall, die Raumfolge bleibt)
      if ((this.abwurfZahl = (this.abwurfZahl ?? 0) + 1) % 2 === 1) inhalt.push({ id: 0, art: 'werfer', n: 1, x: a.x, y: a.y, z: a.z }, // ohne Stufe: Sonderwaffe (Gold-Schimmer überdeckte das Oliv)
         { id: 0, art: 'muni_r', n: 3, x: a.x, y: a.y, z: a.z });
      this.kistenInhalt.set(kiste.id, inhalt);
      this.bewacht.add(kiste.id); // bewaffnete Bots laufen ihn an wie eine bewachte Truhe (Wettlauf um den Abwurf)
      this.abwurfKisten.add(kiste.id); // … und aus größerer Entfernung, auch unbewaffnete (botWache)
      this.ereignisse.push(['abwurf_da', kiste.id, Math.round(a.x), Math.round(a.y)]);
      this.horde.laerm(a.x, a.y, 70);
      this.horde.herholen(a.x, a.y, 5, 14, 40);
    }
  }

  private abwurfPlatz(r: Runde): { x: number; y: number; z: number; dreh: number } | null {
    if (!this.wege.x.length) return null;
    // zuerst 120–280 m neben einem zufälligen Lebenden (Menschen zu 70 % bevorzugt), dann irgendwo im nächsten Kreis – immer dort, wo es
    // sicher bleibt (22.12.): so zieht der Abwurf die Teams in die neue Zone. Proben über den nächsten Wegknoten
    const zk = r.ziel;
    const lebend = [...this.teilnehmer.values()].filter((t) => t.leben > 0 && !t.draussen), menschen = lebend.filter((t) => !t.bot);
    const kreis = menschen.length && this.zufall() < 0.7 ? menschen : lebend, um = kreis[Math.floor(this.zufall() * kreis.length)];
    for (let v = 0; v < 400; v++) {
      let k: number;
      if (v < 200 && um) { const w = this.zufall() * Math.PI * 2, d = 120 + this.zufall() * 160; k = this.wege.naechster(um.k.x + Math.sin(w) * d, um.k.y + Math.cos(w) * d); }
      else { const w = this.zufall() * Math.PI * 2, d = Math.sqrt(this.zufall()) * zk.r * 0.9; k = this.wege.naechster(zk.x + Math.sin(w) * d, zk.y + Math.cos(w) * d); }
      if (k < 0) continue;
      const x = this.wege.x[k] + (this.zufall() - 0.5) * 4, y = this.wege.y[k] + (this.zufall() - 0.5) * 4;
      if (r.verseucht(x, y) || !imKreis(zk, x, y)) continue;
      if (this.haeuser && this.haeuser.bei(x, y) >= 0) continue;
      if (Math.hypot(r.ausgang.x - x, r.ausgang.y - y) < 25) continue;
      const z = this.hoehe(x, y);
      let frei = true;
      for (let j = 0; j < 8 && frei; j++) { const w = (j / 8) * Math.PI * 2; if (this.welt.strahl(x, y, x + Math.sin(w) * 3, y + Math.cos(w) * 3, z + 1) < 1 || Math.abs(this.hoehe(x + Math.sin(w) * 2, y + Math.cos(w) * 2) - z) > 0.5) frei = false; }
      if (!frei) continue;
      return { x, y, z, dreh: Math.floor(this.zufall() * 16) };
    }
    return null;
  }

  /** Runde starten: Ausgänge auf den Weg setzen, Szenario und Kreise auswürfeln. tempo < 1 = kürzere Runde */
  rundeStarten(tempo = 1, szenario?: SzenarioId) {
    const aus: Ausgang[] = AUSGAENGE.map((a) => {
      const k = this.wege.naechster(a.x, a.y);
      return k >= 0 ? { ...a, x: this.wege.x[k], y: this.wege.y[k] } : { ...a };
    });
    this.runde = new Runde(tempo, aus, Math.floor(this.zufall() * 1e9), szenario);
    if (this.absprung) {
      // eigener Zufall aus dem Rundenplan – die Raumfolge bleibt für Proben und Tests gleich
      let s = 1 + Math.floor(Math.abs(this.runde.kreise[1].x * 7919 + this.runde.kreise[2].y * 104729)) % 2147483646;
      this.flug = flugPlanen(() => ((s = (s * 16807) % 2147483647) / 2147483647), { x: this.start.x * 0.5, y: 500 }, this.hoehe);
    }
    for (const t of this.teilnehmer.values()) t.totBis = 0;
  }

  /** Was der Client zur Runde braucht: Zeit, Seuche, Koffer, offene Ausgänge */
  rundeZeile(): (number | string)[] | undefined {
    const r = this.runde;
    if (!r) return undefined;
    let kx = 0, ky = 0, traeger = -1;
    for (const d of this.dinge.values()) if (d.art === 'koffer') { kx = d.x; ky = d.y; }
    for (const t of this.teilnehmer.values()) if (t.leben > 0 && !t.draussen && t.inv.rucksack.includes('koffer')) { kx = t.k.x; ky = t.k.y; traeger = t.id; }
    // [1] = Kreis jetzt und angekündigter Kreis, [5] = Ausgang (-1 = noch geheim), [7] = Warte-Lobby (s), [8] = Ausgang offen
    const k = (q: { x: number; y: number; r: number }) => `${q.x.toFixed(1)},${q.y.toFixed(1)},${q.r.toFixed(1)}`;
    return [Math.round(r.zeit * 10) / 10, `${k(r.kreis())};${k(r.ziel)}`, Math.round(kx), Math.round(ky), traeger, r.bekannt, this.kofferDa ? 1 : 0, Math.ceil(this.warte), r.offen ? 1 : 0];
  }
  rundeInfo() {
    const r = this.runde;
    const fall = ABWURF_FALL * Math.max(r?.tempo ?? 1, 0.25);
    const abwuerfe = r ? this.abwuerfe.filter((a) => a.landet > r.zeit).map((a) => [a.x, a.y, a.z, fall, Math.max(0, fall - (a.landet - r.zeit)), a.dreh] as [number, number, number, number, number, number]) : [];
    return r ? { tempo: r.tempo, ausgaenge: r.ausgaenge, lage: r.lagebericht, wechsel: r.wechsel, ...(this.riese ? { riese: [this.riese.x, this.riese.y] as [number, number] } : {}), ...(abwuerfe.length ? { abwuerfe } : {}), ...(this.flug ? { flug: this.flug } : {}), ...(this.ende ? { ende: this.ende } : {}) } : null;
  }

  private imVersteck(t: Teilnehmer) { const v = this.verstecke.get(t.team); return !!v && !!this.haeuser && this.haeuser.bei(t.k.x, t.k.y) === v.haus; }
  /** Sekunden nach Einbruch der Nacht, zu denen ein Ansturm kommt (Nacht 1, Nacht 2) */
  static wellen: [number[], number[]] = [[12, 56, 100], [8, 42, 76]];
  /** 23.12.: Nachts kommen drei Anstürme auf jedes Versteck mit Menschen darin, jeder größer, mit Pause zum Reparieren. Vorher vier Zombies alle 40 s:
   *  in der ganzen Nacht 10–23 Tote, kein Biss, Eingänge verloren 50 von 300 (`nachtwache.ts`) */
  private ansturm(r: Runde, phase: number) {
    if (!this.haeuser) return;
    const sek = (r.zeit - r.start[phase]!) / r.tempo, zeiten = Raum.wellen[phase === 1 ? 0 : 1];
    for (const v of this.verstecke.values()) {
      const team = [...this.teilnehmer.values()].filter((t) => t.team === v.team && this.steht(t));
      if (!team.some((t) => !t.bot)) continue;
      if (v.welle?.phase !== phase) v.welle = { phase, nr: 0, seit: -1, eingang: -1 };
      const w = v.welle, es = this.eingaenge(v), drin = team.filter((t) => this.imVersteck(t));
      if (w.seit >= 0 && this.tick - w.seit > 12 * TAKT) {
        let da = 0; for (const z of this.horde.zombies) if (z.zustand !== Z.TOT && z.zustand !== Z.DOESEN && Math.abs(z.x - es[0]!.x) < 45 && Math.abs(z.y - es[0]!.y) < 45) da++;
        if (da <= 1) { // abgewehrt: Bretter für die Pause
          w.seit = -1; for (const t of drin) { t.inv.bretter = Math.min(MAX_BRETTER, t.inv.bretter + 2); t.inv.version++; this.ereignisse.push(['sagt', t.id, `Ansturm ${w.nr} abgewehrt · +2 Bretter`, 1]); }
        }
      }
      if (w.nr >= zeiten.length || sek < zeiten[w.nr]! + (v.team % 6) * 0.9 /* nicht alle im selben Takt rechnen */ || r.restPhase < 14 * r.tempo) continue;
      if (!drin.length) { if (sek > zeiten[w.nr]! + 15) w.nr++; continue; } // keiner zu Hause: der Ansturm fällt aus
      const leute = team.filter((t) => Math.hypot(t.k.x - es[0]!.x, t.k.y - es[0]!.y) < 60).length, n = Math.round((3 + 2 * leute) * (1 + 0.25 * w.nr) * (phase === 3 ? 1.3 : 1));
      // Hauptstoß auf einen anderen Eingang als zuletzt, ab dem zweiten Ansturm ein Drittel zugleich auf einen weiteren
      const wahl = es.filter((o) => o.nr !== w.eingang), ziel = (wahl.length ? wahl : es)[Math.floor(this.zufall() * (wahl.length || es.length))]!;
      const neben = w.nr > 0 && es.length > 1 ? es.filter((o) => o !== ziel)[Math.floor(this.zufall() * (es.length - 1))] : undefined, vor = (o: typeof ziel) => ({ x: o.x - o.nx * 1.2, y: o.y - o.ny * 1.2 });
      const schicken = (o: typeof ziel, k: number) => { const q = vor(o), da = this.horde.ansturm(q.x, q.y, k); return [da, this.horde.letzteRichtung] as const; };
      let [da, richtung] = schicken(ziel, neben ? Math.ceil(n * 0.67) : n); if (!da) for (const o of es) if (o !== ziel && !da) [da, richtung] = schicken(o, n);
      const da2 = neben ? schicken(neben, Math.floor(n * 0.33))[0] : 0;
      w.nr++; w.seit = this.tick; w.eingang = ziel.nr;
      for (const t of team) if (!t.bot) this.ereignisse.push(['pulk', t.id, Math.round(richtung * 100) / 100, da + da2, w.nr, zeiten.length]);
    }
  }

  static kesselAn = true; // für A/B
  /** 25.12.: Kessel je Team (nächster ab Takt, Zombies, letzte Stelle) */
  private kessel = new Map<number, { ab: number; ids: number[]; x: number; y: number; nach: number }>();
  /** 25.12. (Messung klueger.ts: 11 von 94 Toten durch Zombies, kein Bot je umringt): Zombies kommen auch am Tag und auch zu Bots – alle KESSEL_PAUSE s je Team
   *  im Freien von vorn und von beiden Seiten, möglichst aus Haustüren, und setzen nach. Menschen sind nachts ausgenommen: sie haben den Nachtpulk und die Anstürme */
  private kesselSchritt(r: Runde, phase: number) {
    if (!Raum.kesselAn) return;
    if (this.kesselArbeit.length && this.kesselArbeit[0]!.next().done) this.kesselArbeit.shift();
    if (this.tick % 10) return;
    const nacht = PHASEN[Math.min(phase, 4)]!.nacht;
    // je Durchgang ein Team: die Wegsuchen verteilen sich über die Takte
    const team = Math.floor(this.tick / 10) % PLAETZE, leute = [...this.teilnehmer.values()].filter((t) => t.team === team && this.steht(t));
    if (!leute.length) { this.kessel.delete(team); return; }
    const mensch = leute.find((t) => !t.bot), t = mensch ?? leute[0]!;
    let k = this.kessel.get(team);
    if (!k) { k = { ab: this.tick + Math.round((40 + (team % 6) * 7) * TAKT), ids: [], x: t.k.x, y: t.k.y, nach: 0 }; this.kessel.set(team, k); return; }
    const dx = t.k.x - k.x, dy = t.k.y - k.y;
    if (t.k.luft || (t.k.fz ?? -1) >= 0 || this.imVersteck(t) || r.verseucht(t.k.x, t.k.y)) return;
    if (k.nach > 0 && Math.hypot(dx, dy) > 14) { k.nach = k.ids.length ? k.nach - 1 : 0; if (k.ids.length) this.kesselArbeit.push(this.horde.nachsetzen(k.ids, t.k.x, t.k.y)); k.x = t.k.x; k.y = t.k.y; }
    if (this.tick < k.ab || (nacht && mensch)) return;
    const nah = leute.filter((o) => Math.hypot(o.k.x - t.k.x, o.k.y - t.k.y) < 40).length, voraus = Math.hypot(t.k.vx, t.k.vy) > 1 ? Math.atan2(t.k.vx, t.k.vy) : t.k.blick;
    k.ids = []; k.x = t.k.x; k.y = t.k.y; k.nach = 6;
    this.kesselArbeit.push(this.kesselBauen(t, k.ids, Math.min(12, 3 + 2 * nah + phase), voraus));
    k.ab = this.tick + Math.round(Raum.kesselPause[nacht ? 1 : 0]! * TAKT);
  }
  /** in Häppchen (ein Zombie je Takt): Haustüren der Umgebung sammeln, Zombies aufstellen, Menschen im Team warnen (Meldung und Stöhnen wie beim Nachtpulk) */
  private *kesselBauen(t: Teilnehmer, ids: number[], n: number, voraus: number): Generator<void> {
    const hs = this.haeuser, tueren: { innen: { x: number; y: number }; vor: { x: number; y: number } }[] = [], { x, y } = t.k;
    if (hs) for (const h of [...hs.nahe(x, y, 45)]) {
      yield; // je Takt ein Haus: beim ersten Mal wird seine Einrichtung erst gebaut
      if (this.welt.sperre[h] !== -2 || this.versteckVon(h)) continue;
      const tu = hs.tuerVon(h), innen = { x: tu.x + tu.nx * 1.6, y: tu.y + tu.ny * 1.6 }, vor = { x: tu.x - tu.nx * 1.2, y: tu.y - tu.ny * 1.2 };
      if (hs.bei(vor.x, vor.y) < 0 && this.welt.strahl(innen.x, innen.y, vor.x, vor.y, hs.boden[h]! + 0.5) >= 1) tueren.push({ innen, vor });
    }
    yield* this.horde.kessel(x, y, n, voraus, tueren, ids);
    if (ids.length) for (const o of this.teilnehmer.values()) if (o.team === t.team && !o.bot && this.steht(o)) this.ereignisse.push(['pulk', o.id, Math.round((((voraus % 6.2832) + 6.2832) % 6.2832) * 100) / 100, ids.length]);
  }
  private kesselArbeit: Generator<void>[] = [];
  static kesselPause = [60, 45]; // s je Team: Tag, Nacht

  private rundeSchritt(dt: number) {
    const r = this.runde!;
    if (this.ende) return;
    r.zeit += dt;
    const phase = r.phase;
    if (phase !== this.phaseAlt) { this.phaseAlt = phase; if (phase < PHASEN.length) this.ereignisse.push(['phase', phase]); }
    this.horde.wut = r.dunkel;
    // 19.12.: Nachrücker werden mit der Runde härter. 19.12. Nacht (Truhen mit Waffe, Messung rundenausgang.ts: Tode durch Zombies
    // 2/4 statt 9/12 je Runde): Kurve angehoben – mehr Koloss, Polizist, Axt und Läufer unter den Nachrückern
    this.horde.haerte = Raum.haerteKurve[Math.min(phase, 4)];
    // nachts kommen Horden zu den Lebenden
    if (PHASEN[Math.min(phase, 4)].nacht && this.tick % (TAKT * 40) === 0) {
      // 20.12.: als Pulk aus einer Richtung und suchend auf den Spieler zu (vorher rundum verteilt und dösend – sie kamen einzeln oder gar
      // nicht; Messung rundenausgang: bewaffnete Spieler erschießen einzelne Zombies der Reihe nach)
      for (const t of this.teilnehmer.values()) if (!t.bot && t.leben > 0 && !t.draussen && !this.imVersteck(t)) { // im eigenen Versteck kommen stattdessen die Anstürme
        const k = this.horde.herholen(t.k.x, t.k.y, 7, 35, 60, Raum.nachtPulk ? { x: t.k.x, y: t.k.y } : undefined, Raum.nachtPulk);
        // Vorwarnung an diesen Spieler: aus welcher Richtung (Stöhnen + Meldung im Client)
        if (k > 0 && Raum.nachtPulk) this.ereignisse.push(['pulk', t.id, Math.round(this.horde.letzteRichtung * 100) / 100, k]);
      }
    }
    if (PHASEN[Math.min(phase, 4)].nacht && this.tick % TAKT === 0) this.ansturm(r, phase);
    this.kesselSchritt(r, phase);
    // Fährte: ab der ersten Nacht alle zwei Minuten (Tempo) taucht das Team mit der meisten Beute am Mann kurz auf der Karte auf
    const takt = Math.max(1, Math.round(120 * r.tempo * TAKT));
    if (phase >= 1 && phase < PHASEN.length && this.tick % takt === 0) {
      const wert = new Map<number, number>();
      for (const t of this.teilnehmer.values()) if (t.leben > 0 && !t.draussen) wert.set(t.team, (wert.get(t.team) ?? 0) + rucksackWert(t.inv));
      let best = -1, bw = 299;
      for (const [team, w] of wert) if (w > bw) { bw = w; best = team; }
      if (best >= 0) {
        const pos = [...this.teilnehmer.values()].filter((t) => t.team === best && t.leben > 0 && !t.draussen).map((t) => `${Math.round(t.k.x)},${Math.round(t.k.y)}`).join(';');
        this.ereignisse.push(['faehrte', best, pos, bw]);
      }
    }
    // Impfstoff-Koffer erscheint zu Beginn der ersten Nacht in einem Haus nahe der Mitte der nächsten Zone
    if (!this.kofferDa && r.zeit >= r.kofferZeit) {
      this.kofferDa = true;
      const m = r.ziel; // Mitte der nächsten Zone
      let p = { x: m.x, y: m.y, z: this.hoehe(m.x, m.y) };
      if (this.haeuser) {
        const nah = [...this.haeuser.nahe(m.x, m.y, 120)];
        for (let v = 0; v < 20 && nah.length; v++) {
          const h = nah[Math.floor(this.zufall() * nah.length)], pl = this.haeuser.einrichtung(h).plaetze;
          if (pl.length) { const q = pl[Math.floor(this.zufall() * pl.length)]; p = { x: q.x, y: q.y, z: this.haeuser.boden[h] + q.z }; break; }
        }
      } else { const k = this.wege.naechster(m.x, m.y); if (k >= 0) p = { x: this.wege.x[k], y: this.wege.y[k], z: this.hoehe(this.wege.x[k], this.wege.y[k]) }; }
      this.dingDazu({ id: 0, art: 'koffer', n: 1, ...p });
      this.ereignisse.push(['koffer', Math.round(p.x), Math.round(p.y)]);
      // Wachen um den Koffer
      this.horde.herholen(p.x, p.y, 10, 4, 18);
    }
    this.abwurfSchritt(r);
    for (const t of this.teilnehmer.values()) {
      if (t.leben <= 0 || t.draussen) continue;
      if (!t.bot) this.menschenWaren = true;
      // Seuche frisst Leben
      if (!t.k.luft && r.verseucht(t.k.x, t.k.y)) { // im Flieger und in der Luft nicht (die Linie beginnt außerhalb)
        t.leben = Math.max(0, t.leben - SEUCHE_SCHADEN[Math.min(phase, 4)] * dt);
        if (t.leben <= 0) { this.sterben(t, null); continue; }
      }
      // im offenen Ausgang stehen bleiben = ausziehen
      const a = r.ausgang, drin = r.offen && Math.hypot(a.x - t.k.x, a.y - t.k.y) < a.r;
      t.rausZeit = drin ? (t.rausZeit ?? 0) + dt : 0;
      if (t.rausZeit >= AUSZIEHEN) {
        t.draussen = true; t.kennung = t.platz ?? t.kennung;
        t.gerettet = rucksackWert(t.inv);
        this.ereignisse.push(['raus', t.id, t.gerettet]);
      }
    }
    // Ende: Zeit um, oder kein Mensch mehr im Spiel (nachdem welche da waren)
    const menschDrin = [...this.teilnehmer.values()].some((t) => !t.bot && t.leben > 0 && !t.draussen);
    const irgendwerDrin = [...this.teilnehmer.values()].some((t) => t.leben > 0 && !t.draussen);
    // 21.12.: niemand mehr verbunden (Abbruch, Neuladen) → 30 s warten, ob jemand wiederkommt; sonst war die Runde beim Neuladen vorbei
    this.leerSeit = this.menschen ? 0 : this.leerSeit + dt;
    if (r.vorbei || !irgendwerDrin || (this.menschenWaren && !menschDrin && (this.menschen > 0 || this.leerSeit > 30))) {
      this.ende = this.wertung();
      this.ereignisse.push(['ende', JSON.stringify(this.ende)]);
    }
  }

  // ---------- Versteck ----------

  /** Haus, an dessen Tür (außen, ≤ 2,5 m) oder in dem der Punkt liegt */
  private hausAn(x: number, y: number): number {
    const hs = this.haeuser;
    if (!hs) return -1;
    const h = hs.bei(x, y);
    if (h >= 0) return h;
    for (const k of hs.nahe(x, y, 4)) { const tu = hs.tuerVon(k); if (Math.hypot(tu.x - x, tu.y - y) < 2.5) return k; }
    return -1;
  }
  private versteckVon(haus: number) { for (const v of this.verstecke.values()) if (v.haus === haus) return v; return this.verlassene.find((v) => v.haus === haus) ?? null; }
  hat(team: number, id: AusbauId) { return !!((this.verstecke.get(team)?.ausbau ?? 0) & AUSBAU_BIT(id)); }
  /** Leeres Inventar mit den Plätzen, die das Team hat – 25.12.: wer nach dem Bau der Werkbank beitrat, bekam die drei zusätzlichen nicht */
  private inventarFuer(team: number): Inventar { const i = neuesInventar(); if (this.hat(team, 'werkbank')) i.platz = RUCKSACK + WERKBANK_PLAETZE; return i; }
  private teamGeaendert(team: number) {
    this.versteckVersion++;
    for (const o of this.teilnehmer.values()) if (o.team === team) o.inv.version++;
  }
  /** Versteck wird aufgegeben: Barrikade weg, Fenster wieder Wand */
  private aufgeben(v: Versteck) { this.welt.sperre[v.haus] = -2; this.welt.fensterWeg(v.haus); v.hp = 0; v.fenster = []; }
  /** Versteck einrichten oder übernehmen */
  versteckEinrichten(team: number, haus: number): boolean {
    if (this.versteckVon(haus) || !this.haeuser || this.warte > 0) return false; // nie in der Warte-Lobby
    { const tu = this.haeuser.tuerVon(haus); if (this.haeuser.bei(tu.x - tu.nx * 1.2, tu.y - tu.ny * 1.2) === haus) return false; } // 23.12.: Tür geht in einen Innenhof, der zum Haus zählt – dort käme nie ein Ansturm an die Tür
    if (this.runde?.verseucht(this.haeuser.tuerVon(haus).x, this.haeuser.tuerVon(haus).y)) return false; // vor dem Umzug prüfen, sonst war das alte Versteck schon weg
    const alt = this.verstecke.get(team);
    if (alt) {
      // umziehen geht, sobald das alte Versteck in der nächsten Zone nicht mehr liegt (22.12.: jeden Tag wandert die Zone). Ausbauten ziehen mit um
      const tu = this.haeuser.tuerVon(alt.haus);
      if (!this.runde || this.runde.bleibt(tu.x, tu.y)) return false;
      this.aufgeben(alt);
      if (alt.lager.length || alt.fach.length) this.verlassene.push({ ...alt, team: -1 });
      this.verstecke.delete(team);
    }
    const fest = alt && alt.ausbau & AUSBAU_BIT('tuer') ? 2 : 1; // 25.12.: verstärkte Eingänge ziehen mit um (hpMax fiel vorher auf 300 zurück)
    const fenster = fensterFinden(this.haeuser as unknown as Parameters<typeof fensterFinden>[0], this.welt, haus, FENSTER_JE[this.modus], this.hoehe).map((o): Eingang => ({ ...o, hp: FENSTER_HP * fest, ruetteln: -999 }));
    fenster.forEach((o, i) => this.welt.fensterSetzen(haus, i + 1, team, false, o));
    this.verstecke.set(team, { team, haus, lager: [], fach: [], hp: 0, hpMax: BARRIKADE_HP * fest, ausbau: alt?.ausbau ?? 0, fenster, ruetteln: -999 });
    this.ereignisse.push(['versteck', team, haus]);
    this.teamGeaendert(team);
    return true;
  }
  /** Treffer bricht das Heilen ab (version: sonst lief der Balken beim Client weiter) */
  private heilenAbbrechen(t: Teilnehmer) { if (t.inv.heilen > 0) { t.inv.heilen = 0; t.inv.heilArt = null; t.inv.version++; } }
  /** Eingänge eines Verstecks: Nr. 0 Tür, dann Fenster */
  eingaenge(v: Versteck): { nr: number; x: number; y: number; nx: number; ny: number; hp: number }[] {
    const tu = this.haeuser!.tuerVon(v.haus);
    return [{ nr: 0, x: tu.x, y: tu.y, nx: tu.nx, ny: tu.ny, hp: v.hp }, ...v.fenster.map((f, i) => ({ nr: i + 1, x: f.x, y: f.y, nx: f.nx, ny: f.ny, hp: f.hp }))];
  }
  private barrikadeSetzen(v: Versteck, hp: number, nr = 0) {
    hp = Math.max(0, Math.min(v.hpMax, hp));
    if (nr === 0) { v.hp = hp; this.welt.sperre[v.haus] = hp > 0 ? v.team : -2; }
    else {
      const f = v.fenster[nr - 1], brach = f.hp > 0 && hp <= 0;
      f.hp = hp; this.welt.fensterSetzen(v.haus, nr, v.team, hp <= 0, f);
      if (brach) this.horde.laerm(f.x, f.y, 25);
    }
    this.ereignisse.push(['barrikade', v.haus, Math.round(hp), v.team, nr]);
    this.teamGeaendert(v.team);
  }

  /** X (21.12., vorher E – das wählte beim Aufsammeln aus Versehen ein Versteck): Versteck einrichten, Barrikade bauen, einlagern */
  private versteckNutzen(t: Teilnehmer) {
    const hs = this.haeuser;
    if (!hs) return;
    if (this.warte > 0) { this.ereignisse.push(['sagt', t.id, 'Ein Versteck könnt ihr erst nach dem Absprung wählen', 0]); return; }
    const eigen = this.verstecke.get(t.team), nahEingang = eigen ? this.eingangBei(t, eigen) : null;
    const haus = nahEingang ? eigen!.haus : this.hausAn(t.k.x, t.k.y);
    if (haus < 0) return;
    if (!eigen || eigen.haus !== haus) {
      if (this.versteckVon(haus)) { this.ereignisse.push(['sagt', t.id, 'Hier wohnt schon wer', 0]); return; }
      if (eigen) {
        if (!this.versteckEinrichten(t.team, haus)) this.ereignisse.push(['sagt', t.id, 'Umziehen geht erst, wenn euer Versteck nicht mehr in der nächsten Zone liegt', 0]);
        else this.ereignisse.push(['sagt', t.id, 'Umgezogen', 1]);
        return;
      }
      if (this.versteckEinrichten(t.team, haus)) this.ereignisse.push(['sagt', t.id, 'Versteck eingerichtet', 1]);
      else this.ereignisse.push(['sagt', t.id, 'Hier geht kein Versteck', 0]);
      return;
    }
    // mit Brettern an einem beschädigten Eingang: zunageln (geht vor, sonst lagerte man mitten im Angriff ein); drinnen mit Beute: einlagern
    const drin = hs.bei(t.k.x, t.k.y) === haus;
    if (nahEingang && nahEingang.hp < eigen.hpMax && t.inv.bretter >= BRETTER_JE) { this.barrikadeBauen(t, eigen, nahEingang.nr); return; }
    if (drin && t.inv.rucksack.some((a) => a !== 'koffer')) { this.einlagern(t, eigen); return; }
    if (nahEingang) { this.barrikadeBauen(t, eigen, nahEingang.nr); return; }
    if (drin) this.einlagern(t, eigen);
  }

  /** nächster eigener Eingang in Reichweite (Tür 2,4 m, Fenster 2 m; nicht durch die Wand eines Nachbarraums) */
  private eingangBei(t: Teilnehmer, v: Versteck) {
    let best: ReturnType<Raum['eingaenge']>[0] | null = null, bd = 1;
    for (const o of this.eingaenge(v)) { const d = Math.hypot(o.x - t.k.x, o.y - t.k.y) / (o.nr ? 2 : 2.4); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  private barrikadeBauen(t: Teilnehmer, eigen: Versteck, nr = 0): boolean {
    const o = this.eingaenge(eigen)[nr];
    if (t.inv.bretter < BRETTER_JE && o.hp > 0 && o.hp < eigen.hpMax * 0.5) { // 23.12.: ohne Bretter notdürftig flicken, bis zur Hälfte, alle 1,2 s
      if (this.tick < (t.flickAb ?? 0)) return false;
      t.flickAb = this.tick + Math.round(1.2 * TAKT); this.barrikadeSetzen(eigen, Math.min(eigen.hpMax * 0.5, o.hp + 35), nr);
      this.ereignisse.push(['sagt', t.id, `${eingangName(o, nr)} geflickt (${BRETTER_JE} Bretter halten mehr)`, 1]); return true;
    }
    if (t.inv.bretter < BRETTER_JE) { this.ereignisse.push(['sagt', t.id, `Mehr geht nur mit ${BRETTER_JE} Brettern`, 0]); return false; }
    if (o.hp >= eigen.hpMax) { this.ereignisse.push(['sagt', t.id, `${eingangName(o, nr)} ist dicht`, 0]); return false; }
    t.inv.bretter -= BRETTER_JE;
    this.barrikadeSetzen(eigen, o.hp + eigen.hpMax / 2, nr);
    this.ereignisse.push(['sagt', t.id, `${eingangName(o, nr)} vernagelt`, 1]);
    return true;
  }

  /** alle Wertsachen ins Lager (Koffer bleibt am Mann, der muss raus) */
  private einlagern(t: Teilnehmer, eigen: Versteck) {
    let n = 0;
    for (let k = t.inv.rucksack.length - 1; k >= 0 && eigen.lager.length < LAGER_MAX; k--) {
      const a = t.inv.rucksack[k];
      if (a === 'koffer') continue;
      eigen.lager.push(a); t.inv.rucksack.splice(k, 1); n++;
    }
    t.inv.marken = t.inv.marken.slice(0, t.inv.rucksack.filter((a) => a === 'marke').length);
    this.ereignisse.push(['sagt', t.id, n ? `${n} Sachen eingelagert` : eigen.lager.length >= LAGER_MAX ? 'Lager voll' : 'Nichts zum Einlagern', n ? 1 : 0]);
    if (n) this.teamGeaendert(t.team);
  }

  /** G im Versteck: Lager leeren (eigenes; fremdes = Überfall) */
  private lagerHolen(t: Teilnehmer) {
    const hs = this.haeuser;
    if (!hs) return;
    const haus = hs.bei(t.k.x, t.k.y);
    const v = haus >= 0 ? this.versteckVon(haus) : null;
    if (!v) return;
    this.holen(t, v);
  }
  private holen(t: Teilnehmer, v: Versteck) {
    let n = 0;
    while (v.lager.length && t.inv.rucksack.length < t.inv.platz) { const a = v.lager.pop()!; t.inv.rucksack.push(a); if (a === 'marke') t.inv.marken.push('?'); n++; }
    // fremdes oder verlassenes Versteck: auch Ausrüstung mitnehmen, was auf die Plätze passt (im eigenen wählt man sie einzeln)
    if (v.team !== t.team) for (const f of [...v.fach]) if (entnehmen(t.inv, v, f.art, f.n, v.fach.indexOf(f)).ok) n++;
    if (!n) { this.ereignisse.push(['sagt', t.id, v.lager.length || (v.team !== t.team && v.fach.length) ? 'Rucksack voll' : 'Lager leer', 0]); return; }
    this.ereignisse.push(['sagt', t.id, `${n} Sachen aus dem Lager`, 1]);
    if (v.team !== t.team && v.team >= 0) this.ereignisse.push(['ueberfall', v.team, t.id, n]);
    this.teamGeaendert(v.team);
    t.inv.version++;
  }

  private barrikadeSchlagen(t: Teilnehmer, blick: number, schaden: number) {
    const hs = this.haeuser;
    if (!hs) return;
    for (const v of this.verstecke.values()) {
      if (v.team === t.team) continue;
      for (const tu of this.eingaenge(v)) {
        const dx = tu.x - t.k.x, dy = tu.y - t.k.y;
        if (tu.hp <= 0 || Math.hypot(dx, dy) > 1.9) continue;
        let w = Math.atan2(dx, dy) - blick; w = Math.atan2(Math.sin(w), Math.cos(w));
        if (Math.abs(w) > 1.1) continue;
        this.barrikadeSetzen(v, tu.hp - schaden, tu.nr);
        this.horde.laerm(tu.x, tu.y, 12);
        break;
      }
    }
  }

  /** Zombies vor einer Barrikade rütteln daran */
  private barrikadenSchritt(dt: number) {
    const hs = this.haeuser;
    if (!hs || !this.verstecke.size || this.tick % 6) return;
    for (const v of this.verstecke.values()) {
      const es = this.eingaenge(v), n = es.map(() => 0), mx = es[0].x, my = es[0].y;
      if (!es.some((o) => o.hp > 0)) continue;
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT || z.zustand === Z.DOESEN || Math.abs(z.x - mx) > 45 || Math.abs(z.y - my) > 45 || hs.bei(z.x, z.y) === v.haus) continue;
        // jeder Zombie rüttelt nur am nächsten Eingang
        let best = -1, bd = 2.2;
        for (const o of es) { const d = Math.hypot(z.x - o.x, z.y - o.y); if (d < bd) { bd = d; best = o.nr; } }
        if (best >= 0) n[best] += z.art === KOLOSS ? 3 : z.art === 2 /* Axt */ ? 2 : 1;
      }
      // 23.12.: je Zombie 2 hp/s (Axt 4, Koloss 6), höchstens 20 hp/s je Eingang: unverteidigt halten 300 hp rund 15 bis 40 s (vorher höchstens 6 hp/s)
      for (const o of es) if (n[o.nr] && o.hp > 0) {
        const e = o.nr ? v.fenster[o.nr - 1] : v;
        if (this.tick - e.ruetteln > 8 * TAKT) this.ereignisse.push(['alarm', v.team, o.nr, v.haus]);
        e.ruetteln = this.tick;
        this.barrikadeSetzen(v, o.hp - Math.min(10, n[o.nr]) * 2 * dt * 6, o.nr);
      }
    }
  }

  /** 22.12.: ein Stück umlagern – holen = aus dem Lager, sonst hinein; nur im eigenen Versteck */
  private umlagern(t: Teilnehmer, holen: boolean, nr: number, n: number, feld?: number, platz?: number) {
    const v = this.verstecke.get(t.team), art = ARTEN[nr];
    if (!art || !v || !this.haeuser || this.haeuser.bei(t.k.x, t.k.y) !== v.haus || (t.k.fz ?? -1) >= 0) return;
    const r = holen ? entnehmen(t.inv, v, art, n, feld, platz) : einlegen(t.inv, v, art, n, platz);
    if (r.text) this.ereignisse.push(['sagt', t.id, r.text, r.ok ? 1 : 0]);
    if (r.ok) this.teamGeaendert(t.team);
  }

  /** Ausbau im eigenen Versteck (man muss drin sein) */
  ausbauen(t: Teilnehmer, id: AusbauId | undefined): boolean {
    const v = this.verstecke.get(t.team), a = AUSBAU.find((x) => x.id === id);
    if (!v || !a || !this.haeuser || this.haeuser.bei(t.k.x, t.k.y) !== v.haus) return false;
    if (v.ausbau & AUSBAU_BIT(a.id)) { this.ereignisse.push(['sagt', t.id, `${a.name} steht schon`, 0]); return false; }
    if (t.inv.bretter < a.bretter) { this.ereignisse.push(['sagt', t.id, `${a.name}: ${a.bretter} Bretter nötig`, 0]); return false; }
    for (const [k, n] of Object.entries(a.teile) as [Art, number][]) {
      if (v.lager.filter((x) => x === k).length < n) { this.ereignisse.push(['sagt', t.id, `${a.name}: ${n}× ${DINGE[k].name} ins Lager legen`, 0]); return false; }
    }
    t.inv.bretter -= a.bretter;
    for (const [k, n] of Object.entries(a.teile) as [Art, number][]) for (let i = 0; i < n; i++) v.lager.splice(v.lager.indexOf(k), 1);
    v.ausbau |= AUSBAU_BIT(a.id);
    if (a.id === 'tuer') { v.hpMax = BARRIKADE_HP * 2; for (const o of this.eingaenge(v)) if (o.hp > 0) this.barrikadeSetzen(v, o.hp * 2, o.nr); }
    if (a.id === 'werkbank') for (const o of this.teilnehmer.values()) if (o.team === t.team) { o.inv.platz = RUCKSACK + WERKBANK_PLAETZE; o.inv.version++; }
    this.ereignisse.push(['ausbau', t.team, a.id, t.id]);
    this.ereignisse.push(['sagt', t.id, `${a.name} gebaut`, 1]);
    this.teamGeaendert(t.team);
    return true;
  }

  /** Feldbett: wer im eigenen Versteck ist, heilt langsam */
  private bettSchritt(dt: number) {
    const hs = this.haeuser;
    if (!hs) return;
    for (const v of this.verstecke.values()) {
      if (!(v.ausbau & AUSBAU_BIT('bett'))) continue;
      for (const t of this.teilnehmer.values()) {
        if (t.team !== v.team || t.unten || t.leben <= 0 || t.leben >= 100 || t.draussen || hs.bei(t.k.x, t.k.y) !== v.haus) continue;
        t.leben = Math.min(100, t.leben + 2.5 * dt);
      }
    }
  }

  /** alle Barrikaden: haus, hp, team (sieht jeder an der Tür) */
  barrikaden(): BarrikadeZeile[] {
    const aus: BarrikadeZeile[] = [];
    for (const v of this.verstecke.values()) {
      if (v.hp > 0) aus.push([v.haus, Math.round(v.hp), v.team]);
      v.fenster.forEach((f, i) => aus.push([v.haus, Math.round(f.hp), v.team, i + 1, f.x, f.y, f.nx, f.ny, v.hpMax]));
    }
    return aus;
  }
  /** Verstecke, die ein Team sehen darf: das eigene, mit Funkgerät alle */
  versteckZeilen(team = -1): VersteckZeile[] {
    const alle = team < 0 || this.hat(team, 'funk');
    return [...this.verstecke.values()].filter((v) => alle || v.team === team)
      .map((v) => [v.team, v.haus, Math.round(v.hp), v.hpMax, v.team === team || team < 0 ? v.lager.length : -1, v.team === team || team < 0 ? v.lager.reduce((s, a) => s + DINGE[a].wert, 0) : -1, v.ausbau]);
  }
  /** Inventar-Sicht mit Lager des eigenen Teams */
  lagerVon(team: number): Art[] | undefined { return this.verstecke.get(team)?.lager; }
  /** Ausrüstung im Lager des eigenen Teams */
  fachVon(team: number): FachStueck[] | undefined { return this.verstecke.get(team)?.fach; }

  /** Teams nach geretteter Beute (Rucksack inkl. Marken und Koffer) */
  wertung(): Wertung[] {
    const teams = new Map<number, Wertung>();
    for (const t of this.teilnehmer.values()) {
      const w = teams.get(t.team) ?? { team: t.team, punkte: 0, gerettet: 0, namen: [], kills: [] };
      w.namen.push(t.name + (t.draussen ? '' : ' †')); w.kills.push(t.kills ?? 0);
      if (t.draussen) { w.punkte += t.gerettet ?? 0; w.gerettet++; }
      teams.set(t.team, w);
    }
    for (const g of this.gegangen) {
      const w = teams.get(g.team) ?? { team: g.team, punkte: 0, gerettet: 0, namen: [], kills: [] };
      w.namen.push(g.name); w.kills.push(g.kills); w.punkte += g.punkte; w.gerettet++; teams.set(g.team, w);
    }
    return [...teams.values()].sort((a, b) => b.punkte - a.punkte || b.gerettet - a.gerettet);
  }

  /** 25.12.: lohnt ein Ziel dort noch, oder müsste der Bot gleich wieder weg? Nicht am Rand der Zone, und sobald umgezogen wird, nur im nächsten Kreis */
  private lohntNoch(x: number, y: number): boolean {
    const r = this.runde; if (!r || !Raum.botNahweg) return true;
    const kr = r.kreis(); if (!imKreis(kr, x, y, Math.min(40, kr.r * 0.35))) return false;
    if (PHASEN[Math.min(r.phase, 4)].nacht || r.phase >= 4) return true;
    const weit = Math.hypot(r.ziel.x - x, r.ziel.y - y) - r.ziel.r * 0.88;
    return weit <= 0 || r.zeit < r.wechsel[Math.min(2, r.phase >> 1)][1] - (weit * 1.5) / 5 - 150 * r.tempo;
  }
  /** Bot in der Runde: zum Ausgang, aus der Seuche heraus und tagsüber in den nächsten Kreis. true = beschäftigt */
  private botRunde(t: Teilnehmer): boolean {
    const r = this.runde;
    if (!r) return false;
    // Ausgang offen oder bald offen: dann schon hinlaufen und warten
    // liegt er noch draußen, erst mit der Wand hin: er muss bei der Ankunft in der Zone liegen (22.12., vorher starben viele davor in der Seuche)
    const zumAusgang = (Math.hypot(r.ausgang.x - t.k.x, r.ausgang.y - t.k.y) * 1.2) / 5;
    // … und der Weg dorthin auch: an drei Zwischenpunkten zur Zeit, zu der er dort ist
    const wegFrei = () => [0.3, 0.6, 1].every((f) => imKreis(r.kreis(r.zeit + zumAusgang * f), t.k.x + (r.ausgang.x - t.k.x) * f, t.k.y + (r.ausgang.y - t.k.y) * f));
    let will = r.bekannt >= 0 && this.tick >= (t.ausgangAb ?? 0) && (t.route?.ausgang === r.ausgangNr || wegFrei()) && r.zeit > r.ausgangZeit - 20 - zumAusgang * 1.25;
    // Bots halten 35 m Abstand zur Wand; wer schon auf dem Weg ist, läuft bis 90 m hinein (sonst pendelten sie an der Grenze hin und her)
    const kr = r.kreis(), inSeuche = r.verseucht(t.k.x, t.k.y) || !imKreis(kr, t.k.x, t.k.y, t.route ? Math.min(90, kr.r * 0.55) : Math.min(35, kr.r * 0.3));
    // 20.12.: der Abwurf in Nacht 2 landet, wenn alle schon zum Ausgang laufen – er blieb in 2 von 3 Runden liegen.
    // Zwei von drei Bots holen ihn vorher, wenn er nah genug liegt und bis zum Rundenende noch Zeit ist (Kampf um den letzten Abwurf).
    if (will && !inSeuche && t.id % 3 !== 0 && r.gesamt - r.zeit > 170 * r.tempo && this.abwurfKisten.size) {
      for (const id of this.abwurfKisten) { const k = this.dinge.get(id); if (k && Math.hypot(k.x - t.k.x, k.y - t.k.y) < 450) { will = false; break; } }
    }
    // 22.12.: tagsüber ziehen sie in den nächsten Kreis um, rechtzeitig nach Weg (Umwege 1,5-fach) und 45–93 s Luft
    const zk = r.ziel, tag = !PHASEN[Math.min(r.phase, 4)].nacht, da = r.wechsel[Math.min(2, r.phase >> 1)][1];
    const weit = Math.hypot(zk.x - t.k.x, zk.y - t.k.y) - zk.r * 0.88, zieht = tag && r.phase < 4 && weit > (t.route && t.route.ausgang < 0 ? -zk.r * 0.2 : 0) /* 25.12.: wer umzieht, geht ein Stück hinein – an der Grenze pendelte er zwischen Umzug und Truhe */ && r.zeit > da - (weit * 1.5) / 5 - (60 + (t.id % 9) * 6) * r.tempo;
    if (!will && !inSeuche && !zieht) { t.route = undefined; return false; }
    // erst aus dem Haus: Besuch auf den Rückweg kürzen und zu Ende laufen lassen
    if (t.besuch) {
      const b = t.besuch, rueck = b.punkte.length - 3;
      if (!b.raus && b.i < rueck) {
        // 13.12.: Rückweg vom jetzigen Platz neu legen, durch die Türlücken (vorher geradeaus gegen die Trennwand)
        b.raus = true;
        const rest = b.punkte.slice(rueck), hs = this.haeuser;
        b.punkte = hs ? wegDurchLuecken(this.welt, luecken(hs, b.haus), [{ x: t.k.x, y: t.k.y, nehmen: false }, ...rest], hs.boden[b.haus] + 1, (x, y) => ({ x, y, nehmen: false })).slice(1) : rest;
        b.i = 0;
      }
      return false;
    }
    const strafe = (k: number) => (r.verseucht(this.wege.x[k], this.wege.y[k]) ? 30 : 1);
    if (!t.route || (t.route.ausgang < 0 && will)) {
      // Planen ist teuer: je Bot nur jeden halben Takt-Zyklus
      if (this.tick % 15 !== t.id % 15) return !!t.route;
      const von = this.wege.naechster(t.k.x, t.k.y);
      let best: number[] | null = null, ba = -1;
      if (will) {
        ba = r.ausgangNr;
        best = this.wege.route(von, this.wege.naechster(r.ausgang.x, r.ausgang.y), strafe);
        // liegt der Straßenweg unterwegs noch in der Seuche: 4 s warten und neu prüfen (kurz vor der Öffnung nicht mehr)
        if (best && r.zeit < r.ausgangZeit - 15 * r.tempo) {
          let weg = 0, x = t.k.x, y = t.k.y;
          for (const k of best) { const nx = this.wege.x[k], ny = this.wege.y[k]; weg += Math.hypot(nx - x, ny - y); x = nx; y = ny; if (!imKreis(r.kreis(r.zeit + weg / 5), x, y, -3)) { t.ausgangAb = this.tick + 4 * TAKT; return false; } }
        }
      } else {
        // jeder Bot auf einen eigenen Platz im Kreis, sonst stünden alle in der Mitte
        // (nachts und bei der Flucht vor der Wand reicht der jetzige Kreis)
        const q = zieht ? zk : kr, w = t.id * 2.4 + r.phase, d = q.r * (0.2 + 0.5 * ((t.id * 7) % 10) / 10);
        best = this.wege.route(von, this.wege.naechster(q.x + Math.sin(w) * d, q.y + Math.cos(w) * d), strafe);
      }
      if (!best) return false;
      t.route = { knoten: best, i: this.ersterKnoten(t, best), ausgang: ba };
    }
    const ro = t.route;
    let zx: number, zy: number;
    if (ro.i >= ro.knoten.length) {
      if (ro.ausgang < 0) { t.route = undefined; return false; } // 22.12. Nacht: blieb am Zonenrand liegen, dann plante der Bot nie neu und lief in die Seuche
      const a = r.ausgang; zx = a.x; zy = a.y;
      if (Math.hypot(zx - t.k.x, zy - t.k.y) < 2) { t.absicht = { ...RUHE, blick: t.k.blick }; return true; }
    } else {
      const k = ro.knoten[ro.i]; zx = this.wege.x[k]; zy = this.wege.y[k];
      if (Math.hypot(zx - t.k.x, zy - t.k.y) < 2 || this.unerreichbar(t, zx, zy)) { ro.i++; return true; }
    }
    // 20.12.: niedrige Hindernisse (Palmenkübel am Bahnhofsplatz, 1,1 m) sah kein Strahl in Hüfthöhe; seit 25.12. prüft nahziel mit der Kollision selbst
    this.lenken(t, zx, zy, 1, 0);
    // festgefahren: neu planen
    if (this.tick % 30 === t.id % 30) {
      const m = t.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
      // 20.12.: Zeitbudget je Routenziel (Länge / 3 m/s + 4 s, gilt über Neuplanungen hinweg) – im Pulk vor einem 1,1 m hohen
      // Kübel am Bahnhofsplatz schoben sich 18 Bots gegenseitig je Sekunde um > 1 m, der Zähler fiel immer wieder auf 0, das
      // Neuplanen nach 3 s legte dieselbe Route, und keiner kam je raus (Messung abwurfbots Lauf 1: 17 Bots bis Rundenende drin)
      const zk = `${Math.round(zx)},${Math.round(zy)}`;
      if (m.zk !== zk) { m.zk = zk; m.budget = Math.hypot(zx - t.k.x, zy - t.k.y) / 3 + 4; }
      m.budget = (m.budget ?? 10) - 1;
      if (m.budget < 0 && Math.hypot(zx - t.k.x, zy - t.k.y) > 2) { if (this.botSetzen(t, zx, zy)) { m.zk = undefined; Raum.zaehler.routeGesetzt++; } }
      if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 1) {
        m.haenger++;
        // nach 3 s neu planen, nach 6 s auf den nächsten Routenknoten setzen; 20.12.: hängt er nach dem Neuplanen wieder am selben
        // Ziel (neue Route beginnt mit dem Knoten hinter ihm, er läuft zurück und wieder vor – Kreislauf), gleich aufs Ziel setzen
        if (m.haenger === 3 && m.neuFuer === zk) { if (this.botSetzen(t, zx, zy)) { m.haenger = 0; m.neuFuer = undefined; Raum.zaehler.routeGesetzt++; } else m.haenger = 2; }
        else if (m.haenger === 3) { t.route = undefined; m.neuFuer = zk; }
        if (m.haenger >= 6 && ro.i < ro.knoten.length) { const k = ro.knoten[ro.i]; if (this.botSetzen(t, this.wege.x[k], this.wege.y[k])) m.haenger = 0; }
      } else m.haenger = 0;
      m.x = t.k.x; m.y = t.k.y; t.merk = m;
    }
    return true;
  }

  private rasterKey = (x: number, y: number) => (Math.floor(x / 8) + 4096) * 8192 + Math.floor(y / 8) + 4096;
  dingDazu(d: Ding, melden = true) {
    d.id = this.naechstesDing++;
    stufeGeben(d, this.zufall); // neue Funde würfeln ihre Seltenheit, abgelegte behalten sie
    this.dinge.set(d.id, d);
    if (d.art === 'kiste' || d.art === 'kiste_offen') kisteFestSetzen(this.welt, d.id, d.n, d.x, d.y, d.z);
    const k = this.rasterKey(d.x, d.y);
    (this.dingRaster.get(k) ?? (this.dingRaster.set(k, new Set()), this.dingRaster.get(k)!)).add(d.id);
    if (this.warte > 0) this.warteDinge.add(d.id); // alles, was in der Lobby entsteht, verschwindet mit ihr
    if (melden) this.ereignisse.push(['ding+', ...dingZeile(d)]);
  }
  private dingWeg(d: Ding) {
    if (this.warte > 0 && !this.warteDinge.has(d.id)) this.warteWeg.push({ d: { ...d }, bewacht: this.bewacht.has(d.id) });
    this.dinge.delete(d.id); this.welt.kisteFrei(d.id);
    this.dingRaster.get(this.rasterKey(d.x, d.y))?.delete(d.id);
    this.ereignisse.push(['ding-', d.id]);
  }
  naechstesDingBei(x: number, y: number, z: number, r = 1.8): Ding | null {
    let best: Ding | null = null, bd = Infinity;
    const cx = Math.floor(x / 8), cy = Math.floor(y / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const id of this.dingRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) {
        const d = this.dinge.get(id)!;
        if (d.art === 'kiste_offen') continue; // offene Kiste ist nur Bild – Inhalt daneben bleibt greifbar
        const ab = Math.hypot(d.x - x, d.y - y);
        if (ab >= r || Math.abs(d.z - z) >= 2) continue;
        const a = ab + (d.art === 'kiste' ? 0.5 : 0); // lose Dinge vor der Kiste nehmen (Reichweite bleibt r)
        if (a < bd) { bd = a; best = d; }
      }
    }
    return best;
  }
  dingZeilen(): DingZeile[] { return [...this.dinge.values()].map(dingZeile); }

  zufall = () => ((this.saat = (this.saat * 16807) % 2147483647) / 2147483647);

  get teamgroesse() { return TEAMGROESSE[this.modus]; }
  get menschen() { return [...this.teilnehmer.values()].filter((t) => !t.bot && t.weg === undefined).length; }

  private freiesTeam(): number {
    const g = this.teamgroesse, teams = PLAETZE / g;
    const belegt = new Map<number, number>();
    for (const t of this.teilnehmer.values()) belegt.set(t.team, (belegt.get(t.team) ?? 0) + 1);
    for (let i = 0; i < teams; i++) if ((belegt.get(i) ?? 0) < g) return i;
    return -1;
  }

  /** 20.12. Warte-Lobby (Robin: „wie Fortnite – Waffen liegen, Zombies zum Warmschießen, kein Schaden an Spielern; alle laden vor,
   *  dann mit vollen FPS rein“): solange warte > 0 steht die Rundenzeit, alle sind am Markt am Boden, Spieler verletzen sich nicht,
   *  Tote sind nach 2 s wieder da. Danach: Lobby-Dinge weg, Inventar leer, alle springen vom Startpunkt ab. */
  warte = 0;
  private warteDinge = new Set<number>();
  private warteNachfuellen = 0;
  /** 21.12.: in der Lobby aufgehobene Dinge, geöffnete Kisten und bewegte Autos – alles steht zum Absprung wieder da (vorher war der Markt
   *  schon leer geräumt, bevor die Runde begann) */
  private warteWeg: { d: Ding; bewacht: boolean; inhalt?: Ding[] }[] = [];
  private warteAutos: Fahrzeug[] = [];
  /** 20.12. (Robin: „alle richtig vernünftig vorladen“): wer fertig geladen hat, bekommt noch mindestens 20 s Lobby – die ganze
   *  Lobby dauert aber höchstens WARTE_MAX s (sonst hielte ein langsamer Nachzügler alle fest) */
  static WARTE_MAX = 120;
  private warteGesamt = 0;
  geladenMelden(id: number) {
    if (this.warte <= 0 || !this.teilnehmer.has(id)) return;
    this.warte = Math.max(this.warte, Math.min(20, Raum.WARTE_MAX - this.warteGesamt));
  }
  warteStarten(sek: number) {
    this.warte = sek; this.warteGesamt = 0;
    this.warteAutos = this.fuhrpark.map((f) => ({ ...f, sitze: f.sitze.map(() => -1) }));
    const arten: [Art, number][] = [['pistole', 36], ['revolver', 36], ['mp', 60], ['schrot', 24], ['sturm', 60], ['gewehr', 20], ['werfer', 4]];
    let n = 0;
    const legen = (art: Art, anz: number, stufe?: number) => {
      const a = n * 2.399, r = 5 + (n % 5) * 3.2; n++;
      const k = this.wege.naechster(this.start.x + Math.sin(a) * r, this.start.y + Math.cos(a) * r); if (k < 0) return;
      const x = this.wege.x[k] + Math.sin(a * 3) * 1.2, y = this.wege.y[k] + Math.cos(a * 3) * 1.2;
      const d: Ding = { id: 0, art, n: anz, x, y, z: this.hoehe(x, y), ...(stufe ? { stufe } : {}) };
      this.dingDazu(d);
    };
    for (let runde = 0; runde < 3; runde++) for (const [w, m] of arten) {
      legen(w, 1, w === 'werfer' ? undefined : runde + 1);
      legen(DINGE[w].waffe!.muni as Art, m);
    }
    for (let i = 0; i < 6; i++) { legen('granate', 3); legen('weste', 1); }
    for (const t of this.teilnehmer.values()) { const p = this.startpunkt(t.team); Object.assign(t.k, neuerKoerper(p.x, p.y, this.hoehe(p.x, p.y))); }
    this.warteZombies();
  }
  /** zwei Ecken mit Zombies zum Einschießen (je ~30 m vom Markt), alle 4 s auffüllen: nächste lebende von weiter weg herholen */
  private warteZombies() {
    for (const [cx, cy] of warteEcken(this.wege, this.start.x, this.start.y)) {
      let da = 0; for (const z of this.horde.zombies) if (z.zustand !== Z.TOT && Math.abs(z.x - cx) < 14 && Math.abs(z.y - cy) < 14) da++;
      const kandidaten = this.horde.zombies.filter((z) => z.zustand !== Z.TOT && Math.hypot(z.x - this.start.x, z.y - this.start.y) > 90 && z.heimX === undefined)
        .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
      for (let i = 0; da < 6 && i < kandidaten.length; i++, da++) {
        const z = kandidaten[i], w = i * 1.7;
        z.x = cx + Math.sin(w) * 2.5; z.y = cy + Math.cos(w) * 2.5; z.z = this.hoehe(z.x, z.y); z.vx = 0; z.vy = 0; z.lauer = false; // Lobby-Ecke: draußen, kein Hinterhalt
      }
    }
  }
  private warteSchritt(dt: number) {
    this.warte -= dt; this.warteGesamt += dt;
    this.warteNachfuellen -= dt;
    if (this.warteNachfuellen <= 0) { this.warteNachfuellen = 4; this.warteZombies(); }
    if (this.warte > 0) return;
    this.warte = 0;
    for (const id of this.warteDinge) { const d = this.dinge.get(id); if (d) this.dingWeg(d); }
    this.warteDinge.clear();
    for (const w of this.warteWeg) {
      this.bewacht.delete(w.d.id); this.dingDazu(w.d); // neue Nummer
      if (w.bewacht) this.bewacht.add(w.d.id);
      if (w.inhalt) this.kistenInhalt.set(w.d.id, w.inhalt);
    }
    this.warteWeg.length = 0;
    // einmal bewegt heißt weiter melden, sonst sähe man den Wagen dort, wo er im Warteraum stand
    this.warteAutos.forEach((f, i) => { const g = this.fuhrpark[i], b = g.bewegt; if (!b) return; Object.assign(g, f, { bewegt: true, schub: undefined, lenk: 0, dellen: f.dellen ?? 0, stoss: undefined, tempo: 0 }); this.autoHinstellen(g); if (!g.wrack) this.welt.autoFelge.delete(g.id); });
    this.welt.autoStoss.clear(); this.welt.beruehrt.clear();
    if (this.umgerissen.size) { for (const i of this.umgerissen) this.welt.gegenstandFest(GEGENSTAND + i, i); this.umgerissen.clear(); this.ereignisse.push(['aufgestellt']); }
    for (const t of this.teilnehmer.values()) {
      const v = t.inv.version; t.inv = neuesInventar(); t.inv.version = v + 1; // Version weiterzählen, sonst schickt der Stand das leere Inventar nicht
      t.leben = 100; t.totBis = 0; t.spur.length = 0; t.erledigt = 0;
      const p = this.startpunkt(t.team); t.k = this.startKoerper(p.x, p.y);
      // Bots haben sich in der Lobby Wege gemerkt – vom Landeplatz aus neu suchen
      t.ziel = t.vorher = undefined; t.besuch = undefined; t.wache = undefined; t.heim = undefined; t.merk = undefined; t.landung = undefined;
      this.ereignisse.push(['zurueck', t.id]);
    }
  }

  /** 25.12.: 312 Wegknoten liegen in Gebäuden ohne Tür oder in Möbeln (Bot und Mensch starteten in einem geschlossenen Kasten bei −227, 478) –
   *  der nächste Knoten (über die Wege), von dem aus man zu Fuß weiterkommt */
  private zugang(k: number): number {
    const weg = [k];
    for (let i = 0; i < weg.length && i < 40; i++) {
      const a = weg[i]!, x = this.wege.x[a]!, y = this.wege.y[a]!;
      if (this.nahweg.gerade(x, y, x, y) && this.wege.nachbarn[a]!.some((b) => this.nahweg.gerade(x, y, this.wege.x[b]!, this.wege.y[b]!, -1, 0.3))) return a;
      for (const b of this.wege.nachbarn[a]!) if (!weg.includes(b)) weg.push(b);
    }
    return k;
  }
  /** neben dem Knoten starten, aber nie hinter einer Wand */
  private neben(k: number, dx: number, dy: number): { x: number; y: number } {
    k = this.zugang(k); const x = this.wege.x[k]!, y = this.wege.y[k]!;
    return this.nahweg.gerade(x, y, x + dx, y + dy) ? { x: x + dx, y: y + dy } : { x, y };
  }

  private startpunkt(team: number): { x: number; y: number } {
    if (this.warte > 0) {
      // Lobby: jeder einzeln, zufällig 6–30 m um den Markt, am nächsten Wegpunkt ±1,5 m (sonst standen alle 24 auf einem Haufen)
      const a = this.zufall() * Math.PI * 2, r = 6 + this.zufall() * 24;
      const k = this.wege.naechster(this.start.x + Math.sin(a) * r, this.start.y + Math.cos(a) * r);
      if (k >= 0) return this.neben(k, (this.zufall() - 0.5) * 3, (this.zufall() - 0.5) * 3);
    }
    // Teams starten verteilt um den Startort, Mitglieder dicht beieinander; in der Warte-Lobby alle eng um den Markt (≤ 14 m)
    const w = (team / (PLAETZE / this.teamgroesse)) * Math.PI * 2;
    const r = team === 0 ? 0 : (this.warte > 0 ? 14 : this.start.streuung) * (0.5 + 0.5 * this.zufall());
    const k = this.wege.naechster(this.start.x + Math.sin(w) * r, this.start.y + Math.cos(w) * r);
    // Mitglieder im Kreis von 1,3 m um den Wegpunkt (Gassen ab ~3,4 m breit) (vorher ±1 m Zufall: Figuren und Namensschilder lagen übereinander – Test mit Tom 12.12.)
    const n = [...this.teilnehmer.values()].filter((t) => t.team === team).length, a = n * (Math.PI / 2) + this.zufall() * 0.4, rr = n === 0 ? 0.3 : 1.3;
    return k >= 0 ? this.neben(k, Math.sin(a) * rr, Math.cos(a) * rr) : { x: this.start.x, y: this.start.y };
  }

  beitreten(name: string, skin: string, bot = false, gruppe?: string): Teilnehmer | null {
    // 20.12.: Namen landen im Client teils in innerHTML (Endtabelle, Abschuss-Feld) – spitze Klammern, & und Anführungszeichen raus
    name = String(name).replace(/[<>&"'`]/g, '').trim().slice(0, 20) || 'Bro';
    let team = -1;
    // Gruppe aus der Lobby: ins Team der Gruppe, sonst in ein Team ohne Menschen (Bots darin weichen)
    if (!bot && gruppe) {
      const g = this.teamgroesse, alle = [...this.teilnehmer.values()], leute = (k: number) => alle.filter((t) => t.team === k);
      const bekannt = this.gruppenTeams.get(gruppe) ?? [], kandidaten: number[] = [...bekannt];
      for (let i = 0; i < PLAETZE / g; i++) if (!bekannt.includes(i) && !leute(i).some((t) => !t.bot)) { kandidaten.push(i); break; }
      for (const k of kandidaten) {
        const drin = leute(k);
        if (drin.filter((t) => !t.bot).length >= g) continue;
        if (drin.length >= g || this.teilnehmer.size >= PLAETZE) {
          const b = drin.find((t) => t.bot) ?? alle.find((t) => t.bot);
          if (!b) continue;
          this.verlassen(b.id);
        }
        team = k; break;
      }
    }
    if (team < 0) {
      if (this.teilnehmer.size >= PLAETZE) {
        if (bot) return null;
        // Mensch verdrängt einen Bot
        const b = [...this.teilnehmer.values()].find((t) => t.bot);
        if (!b) return null;
        this.verlassen(b.id);
      }
      team = this.freiesTeam();
    }
    if (team < 0) return null;
    if (gruppe && !bot) { const l = this.gruppenTeams.get(gruppe) ?? []; if (!l.includes(team)) l.push(team); this.gruppenTeams.set(gruppe, l); }
    // 21.12.: der erste Mensch in einem Bot-Team erbt dessen Versteck nicht (Robin: „kein Versteck gewählt und hatte trotzdem eins“)
    if (!bot && !this.mitMensch(team)) {
      const v = this.verstecke.get(team);
      if (v) { this.verstecke.delete(team); this.aufgeben(v); if (v.lager.length || v.fach.length) this.verlassene.push({ ...v, team: -1, hp: 0 }); this.teamGeaendert(team); }
    }
    // Neue Menschen gehen ins Team, in dem schon jemand ist (Auffüllen), sonst neues Team
    const p = this.startpunkt(team);
    const t: Teilnehmer = {
      id: this.naechsteId++, name, skin: SKINS.includes(skin as (typeof SKINS)[number]) ? skin : 'basis', team, bot,
      k: this.startKoerper(p.x, p.y), absicht: { ...RUHE }, warteschlange: [], ack: 0, leben: 100, spur: [], totBis: 0,
      inv: this.inventarFuer(team), alt: { nutzen: false, wechseln: false, nachladen: false, heilen: false, lager: false }, erledigt: 0,
    };
    t.k.blick = this.zufall() * Math.PI * 2;
    this.teilnehmer.set(t.id, t);
    return t;
  }

  /** 21.12.: Verbindung weg, aber nicht verabschiedet: Figur bleibt WEG_SEKUNDEN stehen (Zombies und Bots lassen sie in Ruhe, gegen Menschen wehrt sie sich, abwesendWehren),
   *  damit man nach dem Neuladen mit Beute, Team und Leben weiterspielt. false = nichts aufzuheben, ganz gegangen. */
  static WEG_SEKUNDEN = 90;
  /** Ids, deren Frist abgelaufen ist – der Server meldet sie ab und füllt auf */
  readonly abgelaufen: number[] = [];
  trennen(id: number): boolean {
    const t = this.teilnehmer.get(id);
    if (!t) return false;
    if (!t.platz || !this.runde || this.ende) { this.verlassen(id); return false; }
    if (t.k.fz !== undefined && t.k.fz >= 0) this.aussteigen(t);
    this.heilenAbbrechen(t);
    t.weg = this.tick; t.warteschlange.length = 0; t.absicht = { ...RUHE, blick: t.k.blick };
    return true;
  }
  /** 23.12. (ABHAKLISTE: „Figur steht solange schutzlos gegen Menschen“): greift ein Mensch die verlassene Figur an, wehrt sie sich wie ein Bot – Deckung,
   *  Verbinden, Zurückschießen, solange der Angriff läuft (10 s nach dem letzten Treffer). Nicht unverwundbar, sonst zöge man im Gefecht den Stecker.
   *  Wirft nichts, sammelt nichts ein, lässt Zombies in Ruhe. false = steht still */
  private abwesendWehren(t: Teilnehmer): boolean {
    const a = t.angreifer !== undefined && (t.angriffBis ?? 0) > this.tick ? this.teilnehmer.get(t.angreifer) : undefined;
    return !!a && !a.bot && !t.unten && !t.k.luft && this.botKaempfen(t);
  }
  /** Mit der Kennung zurück: dieselbe Figur (auch wenn die alte Verbindung noch als offen gilt), sonst null */
  wiederkommen(platz: string): Teilnehmer | null {
    for (const t of this.teilnehmer.values()) if (t.platz === platz && !t.bot) {
      t.weg = undefined; t.absicht = { ...RUHE, blick: t.k.blick }; t.ack = t.gelesen = 0; t.warteschlange.length = 0; t.guthaben = t.tatGuthaben = 0;
      if (t.draussen) t.leben = 0; // der Client erfährt von der Rettung sonst nichts mehr und hielte die Figur für spielbar; mit 0 schaut er zu
      return t;
    }
    return this.nurZuschauen(platz);
  }
  /** 25.12.: Kennung → Figur, die in dieser Runde tot, gerettet oder am Boden liegend gegangen ist. Vorher gab es über „Zur Lobby“ und neu
   *  beitreten eine frische Figur in derselben Runde, und die alte Rettung zählte weiter (1500, 3000, 4500 …) */
  private ausgeschieden = new Map<string, Teilnehmer>();
  /** Zurück in eine Runde, in der man schon ausgeschieden ist: dieselbe Figur im selben Team, tot oder gerettet – bis zur nächsten Runde nur ansehen */
  private nurZuschauen(platz: string): Teilnehmer | null {
    const t = this.ausgeschieden.get(platz);
    if (!t || !this.runde || this.ende) return null;
    if (this.teilnehmer.size >= PLAETZE) {
      // wie beim Beitreten weicht ein Bot – am liebsten einer, der selbst schon ausgeschieden ist oder zu keinem Menschen gehört
      const bots = [...this.teilnehmer.values()].filter((o) => o.bot), b = bots.find((o) => o.leben <= 0 || o.draussen) ?? bots.find((o) => !this.mitMensch(o.team)) ?? bots[0];
      if (!b) return null;
      this.verlassen(b.id);
    }
    this.ausgeschieden.delete(platz);
    this.gegangen = this.gegangen.filter((g) => g.id !== t.id); // die Rettung zählt wieder über die Figur, nicht doppelt
    if (t.unten) { t.unten = undefined; t.k.kriecht = false; }
    if (!t.draussen) { const v = t.inv.version; t.inv = neuesInventar(); t.inv.version = v + 1; } // seine Beute liegt da, wo er ging
    Object.assign(t, { leben: 0, totBis: Infinity, weg: undefined, absicht: { ...RUHE, blick: t.k.blick }, ack: 0, gelesen: 0, warteschlange: [], guthaben: 0, tatGuthaben: 0 });
    this.teilnehmer.set(t.id, t);
    return t;
  }

  /** 21.12.: Gerettetes zählt weiter fürs Team; wer mitten in der Runde geht, lässt fallen, was er trug (sonst war der Koffer weg) */
  private gegangen: { id: number; team: number; name: string; punkte: number; kills: number }[] = [];
  verlassen(id: number) {
    const t = this.teilnehmer.get(id);
    if (!t) return;
    if (t.draussen) this.gegangen.push({ id: t.id, team: t.team, name: t.name, punkte: t.gerettet ?? 0, kills: t.kills ?? 0 });
    else if (this.runde && !this.ende && this.warte <= 0 && t.leben > 0) {
      if (t.k.fz !== undefined && t.k.fz >= 0) this.aussteigen(t);
      const z = t.k.luft ? this.hoehe(t.k.x, t.k.y) : t.k.z;
      if (t.k.luft !== 4) for (const d of fallenLassen(t.inv, t.k.x, t.k.y, z, t.name, this.zufall)) this.dingDazu(d);
    }
    if (t.kennung && this.runde && !this.ende && this.warte <= 0 && (t.draussen || t.unten || t.leben <= 0)) this.ausgeschieden.set(t.kennung, t);
    this.teilnehmer.delete(id);
    this.pings.vergessen(id);
  }

  /** Absprung (12.12., Robin nach dem Test mit Tom): in den ersten 60 s einer Runde startet man 200 m über dem Startpunkt,
   *  fällt und gleitet zum selbst gewählten Landeplatz. Ohne Runde (Proben, Übungsplatz) oder mit absprung=false am Boden. */
  absprung = true;
  /** 21.12.: Linie des Fliegers dieser Runde (flug.ts), null = ohne Absprung */
  flug: Flug | null = null;
  private mitMensch(team: number) { for (const t of this.teilnehmer.values()) if (t.team === team && !t.bot) return true; return false; }
  private startKoerper(x: number, y: number) {
    const k = neuerKoerper(x, y, this.hoehe(x, y));
    const f = this.flug;
    if (this.absprung && f && this.runde && this.warte <= 0 && this.runde.zeit < f.zu) {
      // im Flieger, an der Stelle, an der er gerade ist
      const l = flugLage(f, this.runde.zeit);
      return { ...k, x: l.x, y: l.y, z: f.z, vx: f.dx * FLUG_TEMPO, vy: f.dy * FLUG_TEMPO, blick: Math.atan2(f.dx, f.dy), luft: 4, weit: true, amBoden: false };
    }
    if (this.absprung && this.runde && this.runde.zeit < 60 && this.warte <= 0) { k.weit = true; k.z += ABSPRUNG_HOEHE; k.luft = 1; k.amBoden = false; }
    return k;
  }

  /** 21.12. (Robin: „alle sind praktisch rund um die Mitte“): jedes Bot-Team sucht sich einen eigenen Landeplatz entlang der Fluglinie –
   *  Straßenpunkt bis 380 m daneben, viele Häuser, weit weg von den Plätzen der anderen Teams */
  private landeplatzSuchen(team: number): { x: number; y: number } {
    const f = this.flug!, andere = [...this.teilnehmer.values()].filter((o) => o.landung && o.team !== team).map((o) => o.landung!);
    let best = { x: this.start.x, y: this.start.y }, bw = -1e9;
    for (let v = 0; v < 24; v++) {
      const s = f.auf + (0.06 + 0.88 * this.zufall()) * (f.zu - f.auf), l = flugLage(f, s), q = (this.zufall() - 0.5) * 760;
      const k = this.wege.naechster(l.x + f.dy * q, l.y - f.dx * q);
      if (k < 0 || !ueberGebiet(this.wege.x[k], this.wege.y[k], 120)) continue;
      const p = { x: this.wege.x[k], y: this.wege.y[k] };
      let abstand = 300; for (const a of andere) abstand = Math.min(abstand, Math.hypot(a.x - p.x, a.y - p.y));
      let haeuser = 0; if (this.haeuser) for (const _ of this.haeuser.nahe(p.x, p.y, 45)) if (++haeuser >= 8) break;
      const w = abstand + haeuser * 22;
      if (w > bw) { bw = w; best = p; }
    }
    { const k = this.wege.naechster(best.x, best.y); if (k >= 0) return this.neben(k, 0, 0); }
    return best;
  }
  /** Bot im Flieger oder in der Luft: zum Landeplatz abspringen und hinsteuern; mit Menschen im Team springt er ihnen nach */
  private botFliegen(t: Teilnehmer, dt: number): Eingabe {
    const k = t.k, f = this.flug;
    const mensch = [...this.teilnehmer.values()].find((o) => o.team === t.team && !o.bot && o.leben > 0 && !o.draussen);
    if (!t.landung) {
      const kollege = [...this.teilnehmer.values()].find((o) => o.team === t.team && o.landung);
      const p = kollege ? kollege.landung! : f ? this.landeplatzSuchen(t.team) : { x: k.x, y: k.y };
      const i = [...this.teilnehmer.values()].filter((o) => o.team === t.team && o.id < t.id).length;
      t.landung = { x: p.x, y: p.y, nach: 0.25 + i * 0.35 };
    }
    const l = t.landung;
    if (mensch && mensch.k.luft !== 4) { l.x = mensch.k.x; l.y = mensch.k.y; }
    const dx = l.x - k.x, dy = l.y - k.y, d = Math.hypot(dx, dy), zu = Math.atan2(dx, dy);
    if (k.luft === 4) {
      let raus: boolean;
      if (mensch) { raus = mensch.k.luft !== 4 && (l.nach -= dt) <= 0; } // kurz nach dem Menschen
      else raus = dx * k.vx + dy * k.vy < (110 - l.nach * FLUG_TEMPO) * FLUG_TEMPO; // ~110 m vor der Höhe des Landeplatzes
      return { ...RUHE, seq: 0, springen: raus, blick: zu };
    }
    if (k.luft === 1) return { ...RUHE, seq: 0, vor: d > 12 ? 1 : 0, blick: zu };
    // über einem Dach geradeaus, sonst kreist er dort ewig (der Gleiter trägt über Dächern)
    const ueberDach = k.luft === 2 && (this.welt.dachBei(k.x, k.y, k.z)?.h ?? -1e9) >= k.z - DACH_LUFT - 0.1;
    if (d > 25) { let w = zu - k.blick; w = Math.atan2(Math.sin(w), Math.cos(w)); return { ...RUHE, seq: 0, vor: d > 70 ? 1 : 0, blick: k.blick + Math.max(-2.5 * dt, Math.min(2.5 * dt, w)) }; }
    return { ...RUHE, seq: 0, vor: ueberDach ? 0 : -1, blick: k.blick + (k.luft === 2 && !ueberDach ? dt * 1.2 : 0) };
  }

  /** Freie Plätze mit Bots füllen */
  auffuellen() {
    let n = 0;
    while (this.teilnehmer.size < PLAETZE) {
      const t = this.beitreten(BOTNAMEN[n++ % BOTNAMEN.length], SKINS[Math.floor(this.zufall() * SKINS.length)], true);
      if (!t) break;
    }
  }

  eingabe(id: number, e: Eingabe[]) {
    const t = this.teilnehmer.get(id);
    if (!t) return;
    // 21.12.: nichts vom Netz ungeprüft rechnen – fehlende Zahlen machten Autos und Zombies zu NaN, vor = −1000 ließ den Gleiter steigen
    const eins = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
    for (const x of e) {
      if (!x || typeof x !== 'object' || !Number.isFinite(x.seq) || !Number.isFinite(x.blick)) continue;
      if (x.seq > (t.gelesen ?? 0) && t.warteschlange.length < 30) t.warteschlange.push({ ...x, vor: eins(x.vor), seit: eins(x.seit) });
    }
  }

  /** Haus in der Nähe aussuchen und Besuch planen: vor die Tür, hinein, an Möbeln mit Beute vorbei, wieder hinaus */
  private hausBesuchPlanen(t: Teilnehmer) {
    const hs = this.haeuser;
    if (!hs) return;
    let best = -1, bd = 22;
    for (const h of hs.nahe(t.k.x, t.k.y, 22)) {
      if (t.besucht?.has(h)) continue;
      const tu = hs.tuerVon(h), d = Math.hypot(tu.x - t.k.x, tu.y - t.k.y);
      if (d < bd && this.lohntNoch(tu.x, tu.y)) { bd = d; best = h; }
    }
    if (best < 0) return;
    const tu = hs.tuerVon(best);
    const punkte: { x: number; y: number; nehmen: boolean }[] = [
      { x: tu.x - tu.nx * 1.8, y: tu.y - tu.ny * 1.8, nehmen: false }, { x: tu.x, y: tu.y, nehmen: false }, { x: tu.x + tu.nx * 1.6, y: tu.y + tu.ny * 1.6, nehmen: false }];
    // Dinge im Haus, die nächsten zuerst
    const innen: { x: number; y: number; d: number }[] = [];
    for (const d of this.dinge.values()) {
      if (Math.abs(d.x - tu.x) > 30 || Math.abs(d.y - tu.y) > 30) continue;
      if (hs.bei(d.x, d.y) === best) innen.push({ x: d.x, y: d.y, d: Math.hypot(d.x - tu.x, d.y - tu.y) });
    }
    innen.sort((a, b) => a.d - b.d);
    for (const p of innen.slice(0, 4)) punkte.push({ x: p.x, y: p.y, nehmen: true });
    const n = punkte.length;
    if (n === 3) return;
    punkte.push({ x: punkte[2].x, y: punkte[2].y, nehmen: false }, { x: punkte[1].x, y: punkte[1].y, nehmen: false }, { x: punkte[0].x, y: punkte[0].y, nehmen: false });
    // 13.12.: Beute hinter einer Trennwand – Route durch die Türlücke statt gegen die Wand (die letzten drei bleiben der Ausgang)
    const route = wegDurchLuecken(this.welt, luecken(hs, best), punkte, hs.boden[best] + 1, (x, y) => ({ x, y, nehmen: false }));
    (t.besucht ??= new Set()).add(best);
    t.besuch = { punkte: route, i: 0, zeit: 0, mx: t.k.x, my: t.k.y, haenger: 0, haus: best };
  }

  /** true, solange der Bot im Haus unterwegs ist */
  private botBesuch(t: Teilnehmer): boolean {
    const b = t.besuch;
    if (!b) return false;
    b.zeit += 1 / TAKT;
    const p = b.punkte[b.i];
    const d = Math.hypot(p.x - t.k.x, p.y - t.k.y);
    // Beute auf Möbeln: aus der Nähe greifen
    if (p.nehmen && d < 1.7) {
      const ding = this.naechstesDingBei(p.x, p.y, t.k.z, 0.6);
      if (ding) this.nehmen(t, ding);
      b.i++;
    } else if ((!p.nehmen && d < 0.7) || this.unerreichbar(t, p.x, p.y)) { b.i++; t.nahEnde = undefined; }
    // hängt fest (Möbel im Weg): Punkt auslassen
    if (this.tick % 15 === t.id % 15) {
      if (Math.hypot(t.k.x - b.mx, t.k.y - b.my) < 0.4) { if (++b.haenger >= 3) { b.i++; b.haenger = 0; } } else b.haenger = 0;
      b.mx = t.k.x; b.my = t.k.y;
    }
    if (b.i >= b.punkte.length || b.zeit > 45) {
      // erstes gutes Haus am ersten Tag wird das Versteck des Teams – nur reine Bot-Teams (21.12., Robin: „kein Versteck gewählt und hatte trotzdem eins“)
      const r = this.runde;
      if (r && (r.phase === 0 || r.phase === 2) && !this.mitMensch(t.team) && b.i >= b.punkte.length && r.bleibt(t.k.x, t.k.y) && this.versteckEinrichten(t.team, b.haus))
        this.ereignisse.push(['sagt', t.id, 'Versteck eingerichtet', 1]);
      t.besuch = undefined; t.ziel = this.wege.naechster(t.k.x, t.k.y); t.vorher = -1;
      return false;
    }
    const q = b.punkte[b.i];
    this.lenken(t, q.x, q.y, 0.8, 0);
    return true;
  }

  /** 19.12. Abend (Messung mess_runde_riese: Bots nahmen in 8 min 1 von 29 Wächter-Truhen): bewaffnete Bots (Fernwaffe + Munition,
   *  mindestens 60 Leben) laufen eine geschlossene bewachte Truhe in bis zu 90 m Luftlinie direkt an – den Koloss davor übernimmt
   *  botKaempfen, die Kiste öffnet das Beutegreifen im Vorbeigehen. Hängt der Bot 3 s fest oder dauert es über 60 s, lässt er die Kiste aus. */
  private botWache(t: Teilnehmer): boolean {
    const bf = besteFern(t.inv), bereit = !!bf && t.leben >= 60 && (bf.p.magazin > 0 || vorrat(t.inv, bf.p.art) > 15);
    // ohne Fernwaffe (19.12. Abend, Messung: nach 6 min nur 3 von 24 Bots mit Fernwaffe): freie Waffenkiste (Sorte 1, draußen, unbewacht)
    // in bis zu 80 m anlaufen; mit Fernwaffe wie bisher die bewachten Truhen. Ein laufender Weg zu einer Waffenkiste endet, sobald er eine hat.
    const waffeSuchen = !bf;
    if (!bereit && !waffeSuchen) { t.wache = undefined; return false; }
    if (t.wache && !this.abwurfKisten.has(t.wache.id) && waffeSuchen !== !this.bewacht.has(t.wache.id)) t.wache = undefined;
    // ein neuer Abwurf lenkt auch Bots um, die schon zu einer anderen Kiste unterwegs sind (Messung: sonst blieb er oft liegen)
    const umlenken = !!t.wache && this.abwurfKisten.size > 0 && !this.abwurfKisten.has(t.wache.id);
    if ((!t.wache || umlenken) && this.tick % TAKT === t.id % TAKT) {
      let best: Ding | undefined, bd = waffeSuchen ? 80 : 160;
      // Versorgungsabwurf geht vor (19.12. Nacht, Messung: vorher öffnete kein Bot einen von 6 Abwürfen)
      for (const id of this.abwurfKisten) {
        const k = this.dinge.get(id); if (!k || k.art !== 'kiste') { this.abwurfKisten.delete(id); continue; }
        if (t.wacheAus?.has(id) || this.runde?.verseucht(k.x, k.y)) continue;
        const d = Math.hypot(k.x - t.k.x, k.y - t.k.y); if (d < (waffeSuchen ? 300 : 600) && d < (best ? bd : Infinity)) { bd = d; best = k; }
      }
      if (umlenken && !best) { /* kein Abwurf in Reichweite: beim bisherigen Ziel bleiben */ }
      else if (best) { /* Abwurf gewählt */ } else if (waffeSuchen) {
        // Liste der freien Waffenkisten draußen, alle 5 s neu (vorher je Bot und Sekunde über alle ~7.000 Dinge: +0,09 ms je Takt)
        if (!this.waffenKisten || this.tick >= this.waffenKistenAb) {
          this.waffenKistenAb = this.tick + TAKT * 5;
          this.waffenKisten = [...this.dinge.values()].filter((k) => k.art === 'kiste' && (kisteSorte(k.n) === 1 || kisteSorte(k.n) === 2) && !kisteKlein(k.n) && !this.bewacht.has(k.id)); // Truhen haben seit 19.12. Nacht meist eine Waffe
        }
        for (const k of this.waffenKisten) {
          if (k.art !== 'kiste' || !this.dinge.has(k.id) || t.wacheAus?.has(k.id)) continue;
          if (Math.abs(k.x - t.k.x) > bd || Math.abs(k.y - t.k.y) > bd) continue;
          const d = Math.hypot(k.x - t.k.x, k.y - t.k.y); if (d < bd && this.lohntNoch(k.x, k.y)) { bd = d; best = k; }
        }
      } else for (const id of this.bewacht) {
        const k = this.dinge.get(id); if (!k || k.art !== 'kiste' || t.wacheAus?.has(id)) continue;
        const d = Math.hypot(k.x - t.k.x, k.y - t.k.y); if (d < bd && this.lohntNoch(k.x, k.y)) { bd = d; best = k; }
      }
      // über das Wegenetz bis zum Knoten nächst der Truhe, das letzte Stück geradeaus (Truhen stehen draußen, Platz davor frei)
      const knoten = best ? this.wege.route(this.wege.naechster(t.k.x, t.k.y), this.wege.naechster(best.x, best.y)) : null;
      if (best && knoten) { t.wache = { id: best.id, mx: t.k.x, my: t.k.y, haenger: 0, seit: 0, knoten, i: this.ersterKnoten(t, knoten) }; }
      else if (best) (t.wacheAus ??= new Set()).add(best.id);
    }
    const w = t.wache; if (!w) return false;
    const k = this.dinge.get(w.id);
    if (!k || k.art !== 'kiste' || (this.tick % TAKT === t.id % TAKT && !this.abwurfKisten.has(w.id) && !this.lohntNoch(k.x, k.y))) { t.wache = undefined; return false; } // geöffnet (von wem auch immer)
    w.seit += 1 / TAKT;
    if (this.tick % TAKT === t.id % TAKT) {
      if (Math.hypot(t.k.x - w.mx, t.k.y - w.my) < 1.2) w.haenger++; else w.haenger = 0;
      w.mx = t.k.x; w.my = t.k.y;
    }
    if (w.haenger >= 4 || w.seit > (this.abwurfKisten.has(w.id) ? 200 : 120)) { (t.wacheAus ??= new Set()).add(w.id); t.wache = undefined; t.ziel = this.wege.naechster(t.k.x, t.k.y); t.vorher = -1; return false; }
    if (w.i < w.knoten.length) {
      const n = w.knoten[w.i];
      if (this.zumKnoten(t, n, 2)) w.i++;
      return true;
    }
    if (this.lenken(t, k.x, k.y, 0.9, 1.6)) { const ding = this.naechstesDingBei(k.x, k.y, k.z, 1.0); if (ding) this.nehmen(t, ding); }
    return true;
  }

  /** 25.12.: Bots gehen um Ecken, Möbel, Kübel, Autos und Kisten herum (false = alt: geradeaus; für A/B) */
  static botNahweg = true;
  /** Wohin der Bot jetzt steuert, um nach (zx, zy) zu kommen: das Ziel selbst, solange der Körper geradeaus durchpasst, sonst der nächste
   *  Zwischenpunkt eines kurzen Wegs. Geprüft dreimal je Sekunde 6 m voraus; höchstens eine Wegsuche je Takt für alle Bots */
  private nahziel(t: Teilnehmer, zx: number, zy: number, haus = -1): Punkt {
    const ziel = { x: zx, y: zy };
    if (!Raum.botNahweg) return ziel;
    const gleich = (q: { zx: number; zy: number } | undefined) => !!q && Math.abs(q.zx - zx) < 1 && Math.abs(q.zy - zy) < 1, kx = t.k.x, ky = t.k.y;
    if (t.nahEnde && !gleich(t.nahEnde)) t.nahEnde = undefined;
    const dran = (this.tick + t.id) % 10 === 0;
    let w = t.nahweg;
    if (w && (!gleich(w) || this.tick > w.bis)) w = t.nahweg = undefined;
    if (w) {
      let p = w.punkte[w.i]!;
      const n = w.punkte[w.i + 1], d = Math.hypot(p.x - kx, p.y - ky);
      if (d < 0.35 || (n && d < 1.5 && dran && this.nahweg.gerade(kx, ky, n.x, n.y, t.team))) {
        if (++w.i >= w.punkte.length) { if (!w.da) t.nahEnde = { zx, zy }; t.nahweg = undefined; return ziel; }
        p = w.punkte[w.i]!;
      } else if (dran && !this.nahweg.gerade(kx, ky, p.x, p.y, t.team, 0.35)) { t.nahweg = undefined; return p; } // abgedrängt: gleich neu suchen
      return p;
    }
    const d = Math.hypot(zx - kx, zy - ky);
    if (d < 0.3 || (!dran && t.nahAus) || (gleich(t.nahAus) && this.tick < t.nahAus!.bis)) return ziel;
    if (!dran && (this.tick + t.id) % 10 !== 5) return ziel;
    t.nahAus = undefined;
    const l = Math.min(1, 6 / d);
    if (this.nahweg.gerade(kx, ky, kx + (zx - kx) * l, ky + (zy - ky) * l, t.team) || this.nahTick === this.tick) return ziel;
    this.nahTick = this.tick;
    // weit weg: erst ein freier Platz auf der Strecke dorthin
    let gx = zx, gy = zy, nah = 0.45, ganz = true;
    if (d > 21) { ganz = false; nah = 1.2; for (const s of [18, 14, 20, 10]) { gx = kx + ((zx - kx) * s) / d; gy = ky + ((zy - ky) * s) / d; if (this.nahweg.gerade(gx, gy, gx, gy, t.team)) break; } }
    const q = this.nahweg.suchen(kx, ky, gx, gy, nah, t.team, haus >= 0 ? (x, y) => this.haeuser!.bei(x, y) === haus : undefined);
    if (!q) { t.nahAus = { zx, zy, bis: this.tick + 2 * TAKT }; if (ganz) t.nahEnde = { zx, zy }; return ziel; }
    if (!q.punkte.length) { t.nahEnde = { zx, zy }; return ziel; } // keinen halben Meter weg, aber an der Wand: näher geht es nicht
    let laenge = 0, x = kx, y = ky; for (const p of q.punkte) { laenge += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; }
    t.nahweg = { zx, zy, punkte: q.punkte, i: 0, bis: this.tick + Math.ceil((laenge / 2.5 + 2) * TAKT), da: q.da || !ganz };
    return q.punkte[0]!;
  }
  /** steht so nah am Punkt, wie es geht (Knoten im Haus oder hinter einer Wand) – weiter zum nächsten */
  private unerreichbar(t: Teilnehmer, x: number, y: number) { const e = t.nahEnde; return !!e && Math.abs(e.zx - x) < 1 && Math.abs(e.zy - y) < 1 && Math.hypot(x - t.k.x, y - t.k.y) < 8; }
  /** Wege beginnen am nächsten Knoten, der liegt oft hinter dem Bot oder hinter einer Wand: gleich beim weitesten der ersten Knoten anfangen, den er
   *  geradeaus erreicht (vorher lief er zurück, wieder vor und wurde versetzt) */
  private ersterKnoten(t: Teilnehmer, knoten: number[]): number {
    if (Raum.botNahweg) for (let i = Math.min(4, knoten.length - 1); i > 0; i--) { const x = this.wege.x[knoten[i]!]!, y = this.wege.y[knoten[i]!]!; if (Math.hypot(x - t.k.x, y - t.k.y) < 30 && this.nahweg.gerade(t.k.x, t.k.y, x, y, t.team)) return i; }
    return 0;
  }
  /** Knoten n anlaufen; true = da oder nicht näher heranzukommen */
  private zumKnoten(t: Teilnehmer, n: number, nah: number): boolean { return this.lenken(t, this.wege.x[n]!, this.wege.y[n]!, 1, nah) || this.unerreichbar(t, this.wege.x[n]!, this.wege.y[n]!); }

  /** Bot fährt einen Punkt an; true = angekommen. haus = der Weg dorthin bleibt in diesem Haus */
  private lenken(t: Teilnehmer, zx: number, zy: number, tempo: number, nah: number, haus = -1): boolean {
    if (Math.hypot(zx - t.k.x, zy - t.k.y) < nah) return true;
    const q = this.nahziel(t, zx, zy, haus), um = !!t.nahweg;
    const soll = Math.atan2(q.x - t.k.x, q.y - t.k.y);
    let dw = soll - t.k.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
    const eng = Math.abs(dw) > 0.8;
    t.absicht = { vor: eng ? 0.2 : tempo, seit: 0, rennen: tempo >= 1 && Math.abs(dw) < 0.4 && !(um && Math.hypot(q.x - t.k.x, q.y - t.k.y) < 2), springen: false, blick: t.k.blick + Math.max(-0.35, Math.min(0.35, dw)) };
    return false;
  }

  /** Bleibt das Team nachts im Versteck? In Nacht 2 nur, bis es Zeit für den Weg zum Ausgang ist */
  private nachtDrin(v: Versteck): boolean {
    const r = this.runde!;
    if (r.phase === 1) return true;
    if (r.phase !== 3 || !this.haeuser) return false;
    const tu = this.haeuser.tuerVon(v.haus);
    return r.ausgangZeit - r.zeit > (Math.hypot(r.ausgang.x - tu.x, r.ausgang.y - tu.y) * 1.4) / 5 + 25;
  }

  /** liegt das ganze Haus in der Zone? Tür und die Punkte 4/9 m dahinter */
  private hausSicher(haus: number, rand: number): boolean {
    const r = this.runde, hs = this.haeuser; if (!r || !hs) return true;
    const tu = hs.tuerVon(haus), k = r.kreis();
    return imKreis(k, tu.x, tu.y, rand) && [4, 9].every((d) => { let ok = true; for (let i = 0; i < 8; i++) { const x = tu.x + Math.sin(i * 0.785) * d, y = tu.y + Math.cos(i * 0.785) * d; if (hs.bei(x, y) === haus && !imKreis(k, x, y, rand)) ok = false; } return ok; });
  }
  /** Bots und ihr Versteck: Beute einlagern, nachts verschanzen, vor der Flucht abholen */
  private botHeim(t: Teilnehmer): boolean {
    const r = this.runde, hs = this.haeuser, v = this.verstecke.get(t.team);
    if (!r || !hs || !v) { t.heim = undefined; return false; }
    const tu = hs.tuerVon(v.haus);
    if (r.verseucht(tu.x, tu.y) || (this.tick % 15 === t.id % 15 && !this.hausSicher(v.haus, 1))) {
      if (t.heim && t.heim.innen >= 3) t.besuch = { punkte: [{ x: tu.x + tu.nx * 1.2, y: tu.y + tu.ny * 1.2, nehmen: false }, { x: tu.x, y: tu.y, nehmen: false }, { x: tu.x - tu.nx * 1.8, y: tu.y - tu.ny * 1.8, nehmen: false }], i: 0, zeit: 0, mx: t.k.x, my: t.k.y, haenger: 0, haus: v.haus };
      t.heim = undefined; return false;
    } // 22.12. Nacht: Tür in der Zone, Zimmer draußen – das ganze Team saß drin und starb
    const aussen = { x: tu.x - tu.nx * 1.8, y: tu.y - tu.ny * 1.8 };
    let tief = 2.6;
    while (tief > 1.2 && this.welt.strahl(tu.x, tu.y, tu.x + tu.nx * tief, tu.y + tu.ny * tief, hs.boden[v.haus] + 1) < 1) tief -= 0.4;
    const innen = { x: tu.x + tu.nx * tief, y: tu.y + tu.ny * tief };
    if (!t.heim) {
      if (t.besuch || this.tick % 30 !== t.id % 30) return false;
      const d = Math.hypot(tu.x - t.k.x, tu.y - t.k.y);
      const sachen = t.inv.rucksack.filter((a) => a !== 'koffer').length;
      let zweck: 'lagern' | 'nacht' | 'holen' | null = null;
      const nacht = this.nachtDrin(v), bleibt = r.bleibt(tu.x, tu.y); // liegt es morgen nicht mehr in der Zone: mitnehmen, was geht, und umziehen
      if (v.lager.length && t.inv.rucksack.length < t.inv.platz && d < 600 && !nacht && (r.phase >= 3 || (r.phase === 2 && !bleibt && d < 60))) zweck = 'holen';
      else if (nacht && d < 450) zweck = 'nacht';
      else if (bleibt && (r.phase === 0 || (r.phase === 2 && r.restPhase > 60)) && sachen >= 5 && d < 260 && v.lager.length < LAGER_MAX) zweck = 'lagern';
      if (!zweck) return false;
      const von = this.wege.naechster(t.k.x, t.k.y), nach = this.wege.naechster(aussen.x, aussen.y);
      const knoten = von >= 0 && nach >= 0 ? this.wege.route(von, nach, (k) => (r.verseucht(this.wege.x[k], this.wege.y[k]) ? 30 : 1)) : null;
      if (!knoten) return false;
      t.heim = { zweck, knoten, i: this.ersterKnoten(t, knoten), innen: 0, zeit: 0 };
      t.route = undefined;
    }
    const h = t.heim;
    h.zeit += 1 / TAKT;
    if (h.zeit > 150 && h.zweck !== 'nacht') { t.heim = undefined; return false; }
    if (h.i < h.knoten.length) {
      const k = h.knoten[h.i];
      if (this.zumKnoten(t, k, 2)) h.i++;
      if (this.tick % 30 === t.id % 30) {
        const m = t.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
        if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 1) { if (++m.haenger >= 6 && this.botSetzen(t, this.wege.x[k], this.wege.y[k])) m.haenger = 0; } else m.haenger = 0;
        m.x = t.k.x; m.y = t.k.y; t.merk = m;
      }
      return true;
    }
    const pfad = [aussen, tu, innen];
    if (h.innen < 3) {
      if (this.lenken(t, pfad[h.innen].x, pfad[h.innen].y, 0.7, h.innen === 2 ? 0.8 : 0.6)) h.innen++;
      // hängt an der Tür: hineinsetzen
      if (this.tick % 30 === t.id % 30) {
        const m = t.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
        if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 0.3) { if (++m.haenger >= 4) { const p = pfad[Math.min(2, h.innen)]; if (this.botSetzen(t, p.x, p.y)) m.haenger = 0; } } else m.haenger = 0;
        m.x = t.k.x; m.y = t.k.y; t.merk = m;
      }
      return true;
    }
    // drinnen angekommen
    const raus = () => {
      t.heim = undefined;
      t.besuch = { punkte: [{ ...innen, nehmen: false }, { x: tu.x, y: tu.y, nehmen: false }, { ...aussen, nehmen: false }], i: 0, zeit: 0, mx: t.k.x, my: t.k.y, haenger: 0, haus: v.haus };
    };
    if (h.zweck === 'lagern') { this.einlagern(t, v); this.botAusbauen(t, v); raus(); return false; }
    if (h.zweck === 'holen') { this.botAusbauen(t, v); this.holen(t, v); raus(); return false; }
    // Nacht: Tür im Blick, Barrikade hochziehen, warten bis zum Morgen
    // 22.12.: jeder Bot an einen anderen Eingang – zuerst die, an denen kein Mensch steht; reihum nach Nummer
    const es = this.eingaenge(v), team = [...this.teilnehmer.values()].filter((o) => o.team === t.team && this.steht(o));
    const besetzt = new Set(team.filter((o) => !o.bot && hs.bei(o.k.x, o.k.y) === v.haus).map((o) => es.reduce((a, b) => (Math.hypot(b.x - o.k.x, b.y - o.k.y) < Math.hypot(a.x - o.k.x, a.y - o.k.y) ? b : a)).nr));
    const frei = es.filter((o) => !besetzt.has(o.nr)), wahl = frei.length ? frei : es;
    const platz = wahl[team.filter((o) => o.bot && o.heim?.zweck === 'nacht').findIndex((o) => o === t) % wahl.length] ?? es[0];
    // 25.12.: steht am Posten etwas im Weg (Möbel; 9 von 120 Bots in nachtposten.ts), hält er so nah davor Wache, wie es im Haus geht – vorher lief er
    // die ganze Nacht dagegen oder durch die eigene Tür hinaus und außen ans Fenster. Wer draußen gelandet ist, kommt durch die Tür zurück
    const px = platz.x + platz.nx * 1.25, py = platz.y + platz.ny * 1.25;
    if (this.nachtDrin(v)) {
      if (this.tick % 15 === t.id % 15 && hs.bei(t.k.x, t.k.y) !== v.haus && hs.bei(innen.x, innen.y) === v.haus) { h.innen = 0; t.nahweg = t.nahEnde = undefined; return true; }
      if (!this.unerreichbar(t, px, py) && !this.lenken(t, px, py, 0.6, 0.5, v.haus)) {
        if (this.tick % 30 === t.id % 30) { // klemmt unterwegs (enger Spalt): nach 4 s dort bleiben
          const m = t.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
          if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 0.3) { if (++m.haenger >= 4) { t.nahEnde = { zx: px, zy: py }; m.haenger = 0; } } else m.haenger = 0;
          m.x = t.k.x; m.y = t.k.y; t.merk = m;
        }
        return true;
      }
    }
    if ((t.inv.bretter >= BRETTER_JE ? platz.hp < v.hpMax : platz.hp < v.hpMax * 0.4) && this.tick % 30 === t.id % 30) this.barrikadeBauen(t, v, platz.nr);
    else if (this.tick % 30 === t.id % 30) this.botAusbauen(t, v); // 21.12.: Holz ist jetzt genug da; 23.12.: auch Werkbank, Bett, Funk
    t.absicht = { ...RUHE, blick: Math.atan2(-platz.nx, -platz.ny) };
    if (!this.nachtDrin(v)) {
      // auf dem Weg raus gleich das Lager mitnehmen
      if ((r.phase === 3 || !r.bleibt(tu.x, tu.y)) && v.lager.length) this.holen(t, v);
      raus();
    }
    return true;
  }

  /** 23.12. (ABHAKLISTE: „Bots plündern Besiegte nur im Vorbeigehen“): Gefallene der letzten 2 min in bis zu pluenderWeite m gezielt anlaufen und
   *  nehmen, was der Bot brauchen kann (botWill). Nicht verletzt (< 50), nicht im Haus/auf dem Heimweg, nicht kurz vor dem Ausgang, nicht in Seuche
   *  oder Wandnähe. Gegner an der Leiche übernimmt botKaempfen (läuft vorher) – wer plündern will, läuft dorthin, wo gekämpft wurde. 0 = aus (A/B) */
  static pluenderWeite = 45;
  private leichen: { nr: number; x: number; y: number; z: number; tick: number }[] = [];
  private leichenNr = 0;
  /** nächstes brauchbare Teil an einer Leiche (2,6 m), ohne die schon vergeblich versuchten */
  private pluenderTeil(t: Teilnehmer, l: { x: number; y: number; z: number }, aus?: Set<number>): Ding | null {
    const cx = Math.floor(l.x / 8), cy = Math.floor(l.y / 8);
    let best: Ding | null = null, bd = 2.6;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const id of this.dingRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) {
      const d = this.dinge.get(id);
      if (!d || d.art === 'kiste' || d.art === 'kiste_offen' || aus?.has(id) || Math.abs(d.z - l.z) > 1.2) continue;
      const dd = Math.hypot(d.x - l.x, d.y - l.y); if (dd >= bd) continue;
      if (DINGE[d.art].typ === 'wert' ? t.inv.rucksack.length >= t.inv.platz : !this.botWill(t, d)) continue;
      best = d; bd = dd;
    }
    return best;
  }
  /** 23.12.: Granaten und Molotows, die ein Bot ohne Wurfware offen liegen sieht (≤ 16 m, gleiche Höhe), merkt er sich als Fundstelle wie einen
   *  Gefallenen und holt sie. Vorher nur, was er auf 1,8 m streifte: in 9 von 10 Kampf-Takten hatte ein Bot nichts zu werfen */
  static wurfwareWeite = 16;
  private wurfwareMerken(t: Teilnehmer) {
    if (Raum.wurfwareWeite <= 0 || zahlVon(t.inv, 'granate') || zahlVon(t.inv, 'molotow')) return;
    const cx = Math.floor(t.k.x / 8), cy = Math.floor(t.k.y / 8); let best: Ding | null = null, bd = Raum.wurfwareWeite;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const id of this.dingRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? []) {
      const d = this.dinge.get(id); if (!d || (d.art !== 'granate' && d.art !== 'molotow') || Math.abs(d.z - t.k.z) > 1.2 || !this.botWill(t, d)) continue;
      const dd = Math.hypot(d.x - t.k.x, d.y - t.k.y);
      if (dd < bd && !this.leichen.some((l) => Math.hypot(l.x - d.x, l.y - d.y) < 1 && this.tick - l.tick <= 120 * TAKT) && this.welt.strahl(t.k.x, t.k.y, d.x, d.y, t.k.z + 1.3) >= 1) { best = d; bd = dd; }
    }
    if (best) { this.leichen.push({ nr: ++this.leichenNr, x: best.x, y: best.y, z: best.z, tick: this.tick }); if (this.leichen.length > 40) this.leichen.shift(); }
  }
  private botPluendern(t: Teilnehmer): boolean {
    const r = this.runde;
    if (!r || Raum.pluenderWeite <= 0 || t.besuch || t.heim || (t.k.fz !== undefined && t.k.fz >= 0) || t.leben < 50 || (r.bekannt >= 0 && r.zeit > r.ausgangZeit - 100 * r.tempo)) { t.pluendern = undefined; return false; }
    const sicher = (x: number, y: number) => !r.verseucht(x, y) && imKreis(r.kreis(), x, y, 15);
    if (!t.pluendern) {
      if (this.tick % 15 !== t.id % 15) return false;
      this.wurfwareMerken(t);
      if (!this.leichen.length) return false;
      let best: (typeof this.leichen)[number] | null = null, bd = Raum.pluenderWeite;
      for (const l of this.leichen) {
        if (this.tick - l.tick > 120 * TAKT || t.gepluendert?.has(l.nr)) continue;
        const d = Math.hypot(l.x - t.k.x, l.y - t.k.y);
        if (d < bd && sicher(l.x, l.y) && this.pluenderTeil(t, l)) { best = l; bd = d; }
      }
      if (!best) return false;
      const direkt = bd < 14 && this.welt.strahl(t.k.x, t.k.y, best.x, best.y, t.k.z + 0.5) >= 1;
      const knoten = direkt ? [] : this.wege.route(this.wege.naechster(t.k.x, t.k.y), this.wege.naechster(best.x, best.y));
      if (!knoten) { (t.gepluendert ??= new Set()).add(best.nr); return false; }
      t.pluendern = { nr: best.nr, knoten, i: this.ersterKnoten(t, knoten), seit: 0, mx: t.k.x, my: t.k.y, haenger: 0 };
      t.route = undefined;
    }
    const p = t.pluendern, l = this.leichen.find((q) => q.nr === p.nr);
    const fertig = () => { (t.gepluendert ??= new Set()).add(p.nr); t.pluendern = undefined; t.ziel = this.wege.naechster(t.k.x, t.k.y); t.vorher = -1; return false; };
    if (!l || !sicher(l.x, l.y)) return fertig();
    p.seit += 1 / TAKT;
    if (this.tick % TAKT === t.id % TAKT) { if (Math.hypot(t.k.x - p.mx, t.k.y - p.my) < 1) p.haenger++; else p.haenger = 0; p.mx = t.k.x; p.my = t.k.y; }
    if (p.seit > 50 || p.haenger >= 5) return fertig();
    const nah = Math.hypot(l.x - t.k.x, l.y - t.k.y);
    // über das Wegenetz, bis die Leiche nah und frei zu sehen ist
    if (p.i < p.knoten.length && !(nah < 12 && this.welt.strahl(t.k.x, t.k.y, l.x, l.y, t.k.z + 0.5) >= 1)) {
      const n = p.knoten[p.i]; if (this.zumKnoten(t, n, 2)) p.i++;
      return true;
    }
    p.i = p.knoten.length;
    if (!this.lenken(t, l.x, l.y, nah > 6 ? 1 : 0.7, 1.3)) return true;
    // daneben: alle 0,33 s ein Teil
    t.absicht = { ...RUHE, blick: t.k.blick };
    if (this.tick % 10 !== t.id % 10) return true;
    const aus = (p.aus ??= new Set());
    const d = this.pluenderTeil(t, l, aus);
    if (!d) return fertig();
    this.nehmen(t, d);
    if (this.dinge.get(d.id) === d) aus.add(d.id); // ging nicht (Taschen voll): nicht noch einmal versuchen
    return true;
  }
  /** 23.12. (ABHAKLISTE: „Bots bauen nur Barrikade und verstärkte Tür, nie Werkbank/Funk/Bett“): im eigenen Versteck bauen, was Lager, Rucksack
   *  und Bretter hergeben – Werkbank, Feldbett, Funk, verstärkte Eingänge. Fehlende Teile aus dem eigenen Rucksack erst ins Lager. true = gebaut */
  static botBauen = true;
  private botAusbauen(t: Teilnehmer, v: Versteck): boolean {
    if (!Raum.botBauen) return false;
    for (const id of ['werkbank', 'bett', 'funk', 'tuer'] as AusbauId[]) {
      const a = AUSBAU.find((x) => x.id === id)!;
      if (v.ausbau & AUSBAU_BIT(id) || t.inv.bretter < a.bretter) continue;
      const teile = Object.entries(a.teile) as [Art, number][];
      if (teile.some(([k, n]) => v.lager.filter((x) => x === k).length + t.inv.rucksack.filter((x) => x === k).length < n)) continue;
      for (const [k, n] of teile) for (let i = v.lager.filter((x) => x === k).length; i < n; i++) { t.inv.rucksack.splice(t.inv.rucksack.indexOf(k), 1); v.lager.push(k); t.inv.version++; }
      return this.ausbauen(t, id);
    }
    return false;
  }

  private botDenken(t: Teilnehmer) {
    if (this.botHelfen(t, true)) return;
    if (this.botKaempfen(t)) return;
    if (this.botHelfen(t, false)) return;
    if (this.botHeim(t)) return;
    if (this.botPluendern(t)) return;
    if (this.botRunde(t)) return;
    if (this.botBesuch(t)) return;
    if (this.botWache(t)) return;
    if (t.pause && t.pause > 0) { t.pause -= 1 / TAKT; t.absicht = { ...RUHE, blick: t.k.blick }; return; }
    // 25.12.: nach Route, Kampf oder Beute ist das alte Streifziel oft weit weg oder hinter Häusern – neu vom jetzigen Platz
    if (Raum.botNahweg && t.streunt !== undefined && this.tick - t.streunt > 2 * TAKT) t.ziel = undefined;
    t.streunt = this.tick;
    if (t.ziel === undefined || t.ziel < 0) { t.ziel = this.wege.naechster(t.k.x, t.k.y); t.vorher = -1; }
    if (t.ziel < 0) return;
    const zx = this.wege.x[t.ziel], zy = this.wege.y[t.ziel];
    const d = Math.hypot(zx - t.k.x, zy - t.k.y);
    if (d < 1.5 || this.unerreichbar(t, zx, zy)) {
      let naechstes = this.wege.weiter(t.ziel, t.vorher ?? -1, this.zufall);
      for (let v = 0; v < 3 && !this.lohntNoch(this.wege.x[naechstes]!, this.wege.y[naechstes]!); v++) naechstes = this.wege.weiter(t.ziel, t.vorher ?? -1, this.zufall);
      // 19.12. Abend: schwach ausgerüstete Bots (keine Fernwaffe ab Selten) laufen nicht in den Bahnhofsplatz, solange der Riese lebt
      if (this.riese && !this.botStark(t) && this.rieseLebt()) {
        const nah = (i: number) => i >= 0 && Math.hypot(this.wege.x[i] - this.riese!.x, this.wege.y[i] - this.riese!.y) < 42;
        for (let v = 0; v < 4 && nah(naechstes); v++) naechstes = this.wege.weiter(t.ziel, t.vorher ?? -1, this.zufall);
        if (nah(naechstes) && t.vorher !== undefined && t.vorher >= 0) naechstes = t.vorher;
      }
      t.vorher = t.ziel; t.ziel = naechstes;
      if (this.zufall() < 0.04) t.pause = 1 + this.zufall() * 3;
      else if (this.zufall() < 0.3) this.hausBesuchPlanen(t);
      return;
    }
    this.lenken(t, zx, zy, 0.99, 0); // unter 1: gehen, nicht rennen
    // festgefahren (Durchgang durch ein Haus, Ecke): umdrehen, notfalls auf den Weg zurücksetzen
    if (this.tick % 30 === t.id % 30) {
      const m = t.merk ?? { x: t.k.x, y: t.k.y, haenger: 0 };
      if (Math.hypot(t.k.x - m.x, t.k.y - m.y) < 1) {
        m.haenger++;
        const zurueck = t.vorher !== undefined && t.vorher >= 0 ? t.vorher : this.wege.weiter(t.ziel, -1, this.zufall);
        t.vorher = t.ziel; t.ziel = zurueck;
        // 22.12.: das Ziel stammt manchmal von vor einer langen Route – Bots sprangen bis zu 1 km weit zurück
        if (m.haenger >= 3 && Math.hypot(this.wege.x[t.ziel] - t.k.x, this.wege.y[t.ziel] - t.k.y) > 40) {
          // 22.12. Nacht: nur neu wählen ergab an der Ecke -96,473 wieder dasselbe Ziel (Bots standen dort 200 s) – auf den nächsten Wegpunkt setzen
          const n = this.wege.naechster(t.k.x, t.k.y); if (n >= 0 && Math.hypot(this.wege.x[n] - t.k.x, this.wege.y[n] - t.k.y) < 40 && !this.botSetzen(t, this.wege.x[n], this.wege.y[n])) m.haenger = 2; else m.haenger = 0;
          t.ziel = undefined; t.vorher = -1;
        }
        else if (m.haenger >= 3 && this.botSetzen(t, this.wege.x[t.ziel], this.wege.y[t.ziel])) m.haenger = 0;
      } else m.haenger = 0;
      m.x = t.k.x; m.y = t.k.y; t.merk = m;
    }
  }

  /** 23.12. (ABHAKLISTE: „Bot hängt setzt sie sichtbar um“): einen festhängenden Bot versetzen – nicht, solange ein Mensch ihn oder den neuen Platz sieht
   *  (bis 60 m, vor ihm, freie Sicht). Der Aufrufer versucht es dann jede Sekunde wieder; nach
   *  `warten` Sekunden unter Beobachtung geht es trotzdem (beim Retten nach 3 s: der Umgehauene sieht selbst zu und verblutet sonst). true = versetzt */
  private botSetzen(t: Teilnehmer, x: number, y: number, z = this.hoehe(x, y), warten = 20): boolean {
    if (this.menschSieht(t.k.x, t.k.y, t.k.z) || this.menschSieht(x, y, z)) {
      if (!t.setzAb || this.tick - t.setzAb.zuletzt > 8 * TAKT) t.setzAb = { seit: this.tick, zuletzt: this.tick };
      t.setzAb.zuletzt = this.tick;
      if (this.tick < t.setzAb.seit + warten * TAKT) return false;
    }
    Raum.zaehler.versetzt++; t.nahweg = t.nahEnde = t.nahAus = undefined;
    t.setzAb = undefined; t.k.x = x; t.k.y = y; t.k.z = z;
    return true;
  }
  private menschSieht(x: number, y: number, z: number): boolean {
    for (const o of this.teilnehmer.values()) {
      if (o.bot || o.leben <= 0 || o.draussen || o.weg !== undefined) continue;
      const dx = x - o.k.x, dy = y - o.k.y, d = Math.hypot(dx, dy);
      if (d > 60 || (d > 6 && dx * Math.sin(o.k.blick) + dy * Math.cos(o.k.blick) < 0)) continue; // im Rücken
      if (this.welt.strahl(o.k.x, o.k.y, x, y, Math.max(o.k.z, z) + 1.6) >= 1) return true;
    }
    return false;
  }

  /** 22.12. Nacht: will laufen, bleibt aber 15 s im Umkreis von 3 m (Hausecke schiebt ihn hin und her, Kübel vor beiden Wegen) – auf den nächsten
   *  Wegknoten setzen, beim zweiten Mal auf dessen Nachbarn. Die Prüfungen je Sekunde merkten das nicht: ein Bot stand 400 s (`bottode.ts` STILL=1) */
  private botBefreien(t: Teilnehmer) {
    if (this.tick % (5 * TAKT) !== (t.id * 7) % (5 * TAKT)) return;
    const a = t.anker, geht = (t.absicht.vor ?? 0) >= 0.6 && !(t.absicht as Partial<Eingabe>).schuss && (t.angriffBis ?? 0) <= this.tick && !(t.heim && t.heim.innen >= 3);
    if (!geht || !a || Math.hypot(a.x - t.k.x, a.y - t.k.y) > 3) { t.anker = { x: t.k.x, y: t.k.y, n: 0 }; return; }
    if (++a.n < 3) return;
    let n = this.wege.naechster(t.k.x, t.k.y); if (n < 0) return;
    if (a.n > 3 || Math.hypot(this.wege.x[n] - t.k.x, this.wege.y[n] - t.k.y) < 2) { const nb = this.wege.nachbarn[n]; if (nb.length) n = nb[Math.floor(this.zufall() * nb.length)]; }
    n = this.zugang(n);
    if (!this.botSetzen(t, this.wege.x[n], this.wege.y[n])) return;
    t.route = t.besuch = t.heim = t.helfen = t.pluendern = undefined; t.ziel = undefined; t.vorher = -1;
  }
  /** Bot nimmt keine schlechtere Waffe als die eigene (19.12.) und keinen Raketenwerfer (sprengt sich und das Team, 21.12. auch aus Kisten nicht) */
  private botWill(t: Teilnehmer, d: Ding) {
    if (d.art === 'werfer' || d.art === 'muni_r') return false;
    const i = t.inv, typ = DINGE[d.art].typ;
    if (typ === 'fern') { const b = besteFern(i); return !b || waffenWert(d.art, d.stufe ?? 0) > waffenWert(b.p.art, b.p.stufe); }
    if (typ === 'nah') return i.nah === 'faust' || waffenWert(d.art, d.stufe ?? 0) > waffenWert(i.nah, i.nahStufe);
    // Stapelware nur, solange zwei Plätze für Fernwaffen bleiben
    if (STAPEL_MAX[d.art]) return stapelFrei(i, d.art) || i.plaetze.filter((p) => !p || DINGE[p.art].typ === 'fern').length > 2;
    return true;
  }
  /** Bot sieht sich nach Zombies um: schießen, wenn er kann, sonst zuschlagen. true = Bot ist beschäftigt */
  private botKaempfen(t: Teilnehmer): boolean {
    // Beute im Vorbeigehen mitnehmen
    if (t.bot && this.tick % 10 === t.id % 10) {
      // Kisten öffnen sie auch etwas weiter weg (sonst sammeln Bots seit den Kisten kaum noch: weniger, gebündelte Fundstellen)
      const d = this.naechstesDingBei(t.k.x, t.k.y, t.k.z, 2.6);
      if (d && this.botWill(t, d) && (d.art === 'kiste' || Math.hypot(d.x - t.k.x, d.y - t.k.y) < 1.8)) this.nehmen(t, d);
    }
    // 25.12.: unterwegs (Umzug, Ausgang) oder in der Seuche – weiterlaufen: rennend ist er schneller als fast jeder Zombie; gekämpft wird nur mit dem, der im Weg steht
    const eil = this.botEilig(t), lage = this.botLage(t, eil), weg = lage && this.tick < lage.bis ? this.botRennt(lage.w) : null;
    if (t.inv.heilen > 0 && eil !== null && !weg) return false;
    if (t.inv.heilen > 0) { t.absicht = weg ?? { ...RUHE, blick: t.k.blick }; return true; } // 25.12.: verbindet sich im Weglaufen, nicht mitten im Pulk
    if (t.leben < 45 && !weg && this.botDeckung(t)) return true;
    if (t.leben < 55 && (!lage || lage.d > 4) && !this.runde?.verseucht(t.k.x, t.k.y) && heilenStarten(t.inv, t.leben)) { if (eil !== null && !weg) return false; t.absicht = weg ?? { ...RUHE, blick: t.k.blick }; return true; }
    // 19.12. Abend (Bots kannten den Riesen nicht): erst ausweichen – aus dem Zielkreis eines fliegenden Brockens und aus dem
    // Stampf-Ring, sobald er ihn ankündigt; rennend vom Mittelpunkt weg, Blick bleibt auf dem Riesen (Seitwärts-/Rückwärtslauf)
    const flucht = this.botAusweichen(t);
    if (flucht) { t.absicht = flucht; return true; }
    if (weg) { t.absicht = weg; return true; }
    let ziel: { x: number; y: number; z: number; d: number; blaeher: boolean; weste?: boolean; gross?: boolean; spieler?: boolean; bot?: boolean; id?: number } | null = null;
    if (t.bot) {
      const nah: { z: Horde['zombies'][number]; d: number }[] = [];
      for (const z of this.zombiesUm(t.k.x, t.k.y)) {
        if (z.zustand === Z.TOT || Math.abs(z.x - t.k.x) > 16 || Math.abs(z.y - t.k.y) > 16) continue;
        const d = Math.hypot(z.x - t.k.x, z.y - t.k.y);
        // Riese: gut ausgerüstete Bots schießen weiter, auch wenn er zu seinem Platz zurückgeht (sonst erholt er sich dort)
        if (eil !== null && z.art !== RIESE && (d > 3.5 || (d > 1.6 && Math.cos(Math.atan2(z.x - t.k.x, z.y - t.k.y) - eil) < 0.6))) continue;
        if (z.zustand === Z.JAGEN || z.zustand === Z.ANGRIFF || d < 2.2 || (z.art === RIESE && d < 15 && this.botStark(t))) nah.push({ z, d });
      }
      nah.sort((p, q) => p.d - q.d); // 25.12.: der Nächste zuerst – ein Sichtstrahl statt einem je Zombie
      // 19.12. Abend: nur mit freier Sicht (oder ganz nah) – vorher schossen Bots Kugeln in Wände, hinter denen ein Zombie jagte
      const n = nah.find(({ z, d }) => d < 0.9 || this.welt.strahl(t.k.x, t.k.y, z.x, z.y, t.k.z + 1.3, t.team /* durch die eigenen Bretter */) >= 1);
      if (n) { const { z, d } = n; ziel = { x: z.x, y: z.y, z: z.z, d, blaeher: z.art === BLAEHER, weste: !!artVon(z).panzer && z.art !== KOLOSS, gross: z.art === RIESE }; } // 20.12.: Koloss-Kopf (2,5 m) zielen Bots nicht bevorzugt an – er soll der zähe Brocken bleiben
    }
    // 20.12. abends: Gegner-Spieler – vor Zombies, außer ein Zombie ist näher als 4 m (der beißt sofort)
    { const g = this.botGegner(t);
      if (g && (!ziel || ziel.d > 4)) {
        const d = Math.hypot(g.k.x - t.k.x, g.k.y - t.k.y);
        const sicht = this.welt.strahl(t.k.x, t.k.y, g.k.x, g.k.y, t.k.z + 1.3) >= 1, wurf = this.botWurfSpieler(t, g, sicht);
        if (wurf) { t.absicht = wurf; return true; }
        if (sicht) ziel = { x: g.k.x, y: g.k.y, z: g.k.z, d, blaeher: false, spieler: true, bot: g.bot, id: g.id, weste: !!g.inv.schild };
        else { t.absicht = { ...RUHE, blick: Math.atan2(g.k.x - t.k.x, g.k.y - t.k.y) }; return true; } // Angreifer verdeckt: hinsehen, in Deckung bleiben
      } }
    if (!ziel) {
      if ((t.inv.schild ?? 0) <= 50 && !this.runde?.verseucht(t.k.x, t.k.y) && heilenStarten(t.inv, 100, 'weste')) { t.absicht = { ...RUHE, blick: t.k.blick }; return true; }
      return false;
    }
    // Bläher (13.12.): nicht in seinem Platz-Umkreis erledigen – rückwärts weg (Blick bleibt auf ihm), erst ab PLATZ_R + 1 m schießen
    if (ziel.blaeher && ziel.d < PLATZ_R + 1) {
      const weg: Eingabe = { seq: 0, vor: -1, seit: 0, rennen: true, springen: false, blick: Math.atan2(ziel.x - t.k.x, ziel.y - t.k.y), zielen: false, schuss: false };
      t.absicht = weg;
      return true;
    }
    // 19.12.: Wurf auf einen Pulk – mindestens 3 lebende Zombies im Granatenkreis um das Ziel, Ziel 8–16 m weit, keiner näher als 6 m;
    // Steigung so, dass die Granate (flach ≈ 11 m, je +0,1 Steigung ≈ +1,6 m) am Ziel liegt; höchstens alle 4 s
    const wurf = ziel.spieler || this.tick < (t.wurfAb ?? 0) ? null : this.wurfArt(t);
    if (wurf && ziel.d > 8 && ziel.d < 16) {
      let pulk = 0, nah = false;
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT) continue;
        if (Math.hypot(z.x - t.k.x, z.y - t.k.y) < 6) { nah = true; break; }
        if (Math.hypot(z.x - ziel.x, z.y - ziel.y) < (wurf === 'granate' ? GRANATE_R * 0.7 : MOLOTOW_R)) pulk++;
      }
      // nie, wenn ein anderer Spieler im Kreis (+2 m) steht – die Granate trifft auch Mitspieler
      const freund = [...this.teilnehmer.values()].some((o) => o !== t && o.leben > 0 && !o.draussen && Math.hypot(o.k.x - ziel!.x, o.k.y - ziel!.y) < GRANATE_R + 2);
      if (!nah && !freund && pulk >= 3) {
        const e = this.botWurf(t, wurf, ziel.x, ziel.y, ziel.z);
        t.wurfAb = this.tick + (e ? 4 : 1) * TAKT;
        if (e) { t.absicht = e; return true; }
      }
    }
    const w = Math.atan2(ziel.x - t.k.x, ziel.y - t.k.y) + (this.zufall() - 0.5) * (ziel.spieler ? this.botZielen(t, ziel.id!, ziel.d, !!ziel.bot) : 0.08);
    const bf = besteFern(t.inv), fern = !!bf?.schuss;
    const e: Eingabe = { seq: 0, vor: 0, seit: 0, rennen: false, springen: false, blick: w, zielen: true, schuss: false };
    // 19.12. Abend: auch aus nächster Nähe schießen und dabei zurückweichen – vorher lief der Bot zwischen 1,9 und 2,5 m auf den Zombie
    // zu und schlug unter 1,9 m mit der Faust, obwohl die Waffe geladen war (Koloss mit 5 Schuss und Fäusten erledigt, Messung mess_bot_arten)
    if (fern && ziel.d < (ziel.spieler ? 32 : 15)) {
      // 25.12.: mehrere Jäger – schießend dorthin zurückweichen, wo frei ist (vorher blind rückwärts, auch in die Wand oder den nächsten Zombie)
      if (lage && lage.mittel >= 2 && !ziel.spieler) { if (lage.d < 6.5) { e.vor = Math.cos(lage.w - w); e.seit = Math.sin(lage.w - w); } }
      else if (ziel.d < 4) { e.vor = -1; e.rennen = ziel.d < 2.5; }
      // gegen Spieler seitlich pendeln wie im Battle Royale (alle 0,8 s Richtung wechseln), nicht stillstehen
      if (ziel.spieler) e.seit = Math.floor((this.tick + t.id * 7) / (0.8 * TAKT)) % 2 ? 0.8 : -0.8;
      // Riese: Abstand 9 m halten (Stampfring 6 m, Hieb 2,4 m), seitlich pendeln gegen den Brockenvorhalt
      if (ziel.gross) { e.vor = ziel.d < 9 ? -1 : 0; e.rennen = ziel.d < 7; e.seit = Math.floor(this.tick / (2 * TAKT)) % 2 ? 0.7 : -0.7; }
      waehlen(t.inv, bf!.nr);
      // gegen Spieler: 0,35–0,75 s Reaktion, dann Feuerstöße (0,55 s an, 0,4 s aus), nur ganz nah durchgehend
      const seit = this.tick - (t.zielt?.seit ?? 0);
      e.schuss = !ziel.spieler || (seit > (0.35 + (t.id % 5) * 0.1) * TAKT && (ziel.d < 4 || (seit + t.id * 5) % Math.round(0.95 * TAKT) < 0.55 * TAKT));
      // Zielstrahl wie ein Spieler: waagrecht, in einem Viertel der Schüsse auf den Kopf (1,68 m), sonst auf die Brust, etwas Streuung
      // Weste (Polizist): wie ein guter Spieler meist auf den Kopf (75 %)
      e.zielS = 0; e.zielA = (ziel.spieler ? (this.zufall() < 0.25 ? 1.5 : 1.1) : this.zufall() < (ziel.weste ? 0.75 : 0.25) ? 1.68 : 1.2) + (this.zufall() - 0.5) * 0.16 + ziel.z - t.k.z;
    } else if (ziel.d < 1.9) {
      waehlen(t.inv, 0);
      e.schuss = true;
    } else if (ziel.d < 7 && !(lage && Raum.botHorde && !ziel.spieler && t.leben < 45)) e.vor = 1; // entgegen, um zuzuschlagen
    // 20.12. abends: ohne Schusswaffe vor einem Spieler weglaufen (rennend, Haken alle 0,8 s) statt ihn zu ignorieren
    else if (ziel.spieler) { e.blick = w + Math.PI + (Math.floor((this.tick + t.id * 5) / (0.8 * TAKT)) % 2 ? 0.5 : -0.5); e.vor = 1; e.rennen = true; e.zielen = false; }
    else return false;
    // verschanzt: am Eingang stehen bleiben (nicht zu Zombies vor dem Fenster laufen)
    if (t.heim?.zweck === 'nacht' && t.heim.innen >= 3) { if (!e.schuss) return false; e.vor = ziel.d < 2.2 ? -0.5 : 0; e.seit = 0; e.rennen = false; }
    t.absicht = e;
    return true;
  }

  /** Was beim Werfen wirklich fliegt: der Wurf in der Hand, sonst Granate vor Molotow (molotow = lieber den Molotow). Server und Bots fragen
   *  dieselbe Stelle – vorher zielte ein Bot mit Molotow in der Hand mit Granatenwerten, sobald er auch Granaten hatte */
  private wurfArt(t: Teilnehmer, molotow = false): 'granate' | 'molotow' | null {
    const h = inHand(t.inv), gr = zahlVon(t.inv, 'granate') > 0, mo = zahlVon(t.inv, 'molotow') > 0;
    if (h && DINGE[h.art].typ === 'wurf') return h.art === 'molotow' ? 'molotow' : 'granate';
    return mo && (molotow || !gr) ? 'molotow' : gr ? 'granate' : null;
  }
  /** Flugbahn wie in wuerfeBewegen vorausrechnen: wo zündet die Granate (nach ZUENDUNG s), wo zerspringt der Molotow? wand = false: ohne Wände (billig); quer = Start so weit rechts */
  private wurfBahn(t: Teilnehmer, art: 'granate' | 'molotow', blick: number, s: number, wand: boolean, quer = 0) {
    // er bleibt zum Werfen stehen: in diesem Takt bremst er noch um BESCHL / TAKT ab, der Rest geht in den Wurf ein
    const v = Math.hypot(t.k.vx, t.k.vy), br = v > 0 ? Math.max(0, v - BESCHL / TAKT) / v : 0, vx = t.k.vx * br, vy = t.k.vy * br;
    const g = wurfStart(t.k.x + vx / TAKT + Math.cos(blick) * quer, t.k.y + vy / TAKT - Math.sin(blick) * quer, t.k.z, blick, s, vx, vy), fuss = t.k.z - this.hoehe(t.k.x, t.k.y) > 1 ? t.k.z : -1e9;
    let prall = false;
    const boden = (x: number, y: number) => Math.max(this.hoehe(x, y), fuss);
    const zu = wand ? (x0: number, y0: number, x1: number, y1: number, z: number) => { const w = this.welt.strahl(x0, y0, x1, y1, z) < 1; if (w) prall = true; return w; } : undefined;
    let zeit = 0;
    for (; zeit < ZUENDUNG - 1e-6; zeit += 1 / TAKT) {
      let auf = false;
      for (let k = 0; k < 2 && !(art === 'molotow' && (auf || prall)); k++) if (wurfSchritt(g, 0.5 / TAKT, boden, zu)) auf = true;
      if (art === 'molotow' && (auf || prall)) break;
    }
    return { x: g.x, y: g.y, z: g.z, zeit, prall };
  }
  /** 23.12.: Wurf eines Bots auf (x, y, z) – Steigung und Richtung so, dass er dort landet (auch aus dem Lauf). null, wenn keine Bahn frei ist, die Landestelle
   *  das Ziel nicht sieht (Wand dazwischen) oder er selbst oder ein Kollege im Kreis (+2 m) stünde */
  private botWurf(t: Teilnehmer, art: 'granate' | 'molotow', x: number, y: number, z: number): Eingabe | null {
    const R = art === 'granate' ? GRANATE_R : MOLOTOW_R, dx = x - t.k.x, dy = y - t.k.y, d = Math.hypot(dx, dy);
    if (d < R + 2 || Math.abs(z - t.k.z) > 2) return null;
    let blick = Math.atan2(dx, dy), s = 0, weit = Infinity;
    for (let q = -0.4; q <= 1.01; q += 0.1) { const l = this.wurfBahn(t, art, blick, q, false), f = Math.abs(Math.hypot(l.x - t.k.x, l.y - t.k.y) - d); if (f < weit) { weit = f; s = q; } }
    { const l = this.wurfBahn(t, art, blick, s, false); let ab = blick - Math.atan2(l.x - t.k.x, l.y - t.k.y); ab = Math.atan2(Math.sin(ab), Math.cos(ab)); blick += ab; } // Eigenbewegung ausgleichen
    const l = this.wurfBahn(t, art, blick, s, true);
    // streift die Bahn eine Wand, entscheidet ein Zentimeter, wohin es zurückprallt (gemessen: bis 17 m daneben) – dann nicht werfen; 30 cm links und rechts mitprüfen
    if (l.prall || this.wurfBahn(t, art, blick, s, true, -0.3).prall || this.wurfBahn(t, art, blick, s, true, 0.3).prall) return null;
    if (Math.hypot(l.x - x, l.y - y) > R * 0.5 || Math.hypot(l.x - t.k.x, l.y - t.k.y) < R + 2 || this.welt.strahl(l.x, l.y, x, y, Math.max(l.z, z) + 0.8) < 1) return null;
    if (this.modus !== 'solo') for (const o of this.teilnehmer.values()) {
      if (o === t || o.team !== t.team || o.leben <= 0 || o.draussen) continue;
      // auch dort, wo er beim Zünden ist, wenn er so weiterläuft
      if (Math.hypot(o.k.x - l.x, o.k.y - l.y) < R + 2 || Math.hypot(o.k.x + o.k.vx * l.zeit - l.x, o.k.y + o.k.vy * l.zeit - l.y) < R + 2) return null;
    }
    return { seq: 0, vor: 0, seit: 0, rennen: false, springen: false, blick, zielen: false, schuss: false, werfen: !t.alt.werfen, zielS: s, wurfArt: art === 'molotow' ? 1 : undefined } as Eingabe;
  }

  /** 23.12. (ABHAKLISTE: „Bots nutzen Granaten nicht gegen Spieler“): Granate (8–22 m) oder Molotow (5–14 m) auf einen Gegner, sichtbar oder hinter
   *  niedriger Deckung (Auto, Mauer: in 3,2 m Höhe frei). Vorher nur auf fast Stehende bis 18 m: im Gefecht pendeln aber alle seitlich (0,8 s je Richtung),
   *  so kam es zu 1 bis 2 Würfen je Runde. Der Bot schaut dem Gegner 0,3 s zu und schätzt den Vorhalt, erst vorsichtig, nach 1,6 s ganz (dann hebt sich
   *  das Pendeln genau auf). Nicht verschanzt im Versteck, höchstens alle 8 s, je Versuch 70 %. botGranateSpieler = false: aus (A/B) */
  static botGranateSpieler = true;
  static botWurfChance = 0.7;
  private botWurfSpieler(t: Teilnehmer, g: Teilnehmer, sicht: boolean): Eingabe | null {
    if (!Raum.botGranateSpieler || !t.bot || this.tick < (t.wurfAb ?? 0) || (t.heim?.zweck === 'nacht' && t.heim.innen >= 3)) return null;
    const d = Math.hypot(g.k.x - t.k.x, g.k.y - t.k.y), art = this.wurfArt(t, d < GRANATE_R + 2);
    if (!art) return null;
    const m = t.wurfZiel, neu = { id: g.id, x: g.k.x, y: g.k.y, ab: this.tick, zuletzt: this.tick };
    if (!m || m.id !== g.id || this.tick - m.zuletzt > TAKT) { t.wurfZiel = neu; return null; }
    m.zuletzt = this.tick;
    const alter = this.tick - m.ab, voll = Math.round(1.6 * TAKT);
    if (alter >= voll) t.wurfZiel = neu; else if (alter !== 0.3 * TAKT && alter !== 0.7 * TAKT && alter !== 1.1 * TAKT) return null;
    const vx = ((g.k.x - m.x) / alter) * TAKT, vy = ((g.k.y - m.y) / alter) * TAKT, sicher = Math.min(1, alter / voll);
    if (d > (art === 'granate' ? 22 : 14) || Math.hypot(vx, vy) > 6) return null;
    if (!sicht && this.welt.strahl(t.k.x, t.k.y, g.k.x, g.k.y, t.k.z + 3.2) < 1) return null;
    if (this.zufall() >= Raum.botWurfChance) { t.wurfAb = this.tick + TAKT; return null; }
    // Vorhalt bis zum Zünden bzw. Aufprall, nicht durch eine Wand hindurch
    const v = (art === 'granate' ? ZUENDUNG : d / 11) * sicher, zx = g.k.x + vx * v, zy = g.k.y + vy * v, frei = this.welt.strahl(g.k.x, g.k.y, zx, zy, g.k.z + 1) >= 1;
    const e = this.botWurf(t, art, frei ? zx : g.k.x, frei ? zy : g.k.y, g.k.z);
    if (e) t.wurfAb = this.tick + 8 * TAKT;
    return e;
  }

  /** Messung (A/B): ohne die Truhen-Waffen vom 19.12. Nacht */
  static ohneTruhenWaffen = false;
  /** 20.12.: Nachthorden als Pulk auf den Spieler zu (false = alt: rundum verteilt, dösend; für A/B in nachthorde.ts) */
  static nachtPulk = true;
  /** Härte der Nachrücker je Phase (vorher 0 / 0,35 / 0,5 / 0,8 / 1) */
  static haerteKurve = [0.3, 0.7, 1.0, 1.4, 1.8];
  private waffenKisten: Ding[] | null = null; private waffenKistenAb = 0;
  static zaehler = { routeGesetzt: 0, /** 25.12.: jede Versetzung eines festhängenden Bots */ versetzt: 0 };
  /** 20.12. abends: Bots wehren sich gegen Spieler (A/B-Schalter für Proben) */
  static botGegenwehr = true;
  /** 22.12. Nacht: Anteil der Begegnungen, in denen ein Bot-Team ein anderes Bot-Team auf Sicht angreift, je Phase. Vorher nie: in vier Runden 6 Tote durch Spieler,
   *  dabei je Runde über 10.000 Bot-Sekunden mit freier Sicht unter 30 m (`bottode.ts`). Alle immer = Gemetzel in den ersten Minuten */
  static botStreit = [0.03, 0.05, 0.1, 0.07, 0.04];
  /** 22.12. Nacht: Streuung gegen Spieler (rad, ganze Breite). Erst grob, nach gut einer Sekunde ruhig; ab dem dritten Schützen auf dasselbe Ziel grob.
   *  Vorher 0,08 ab dem ersten Schuss: ein Mensch stand gegen ein 4er-Team 0,8 s (`umzingelt.ts`) */
  static botRuhe = 0.2;
  private botZielen(t: Teilnehmer, id: number, d: number, bot: boolean): number {
    if (!t.zielt || t.zielt.id !== id || this.tick - t.zielt.zuletzt > TAKT) t.zielt = { id, seit: this.tick, zuletzt: this.tick };
    t.zielt.zuletzt = this.tick;
    let vor = 0; if (!bot) for (const o of this.teilnehmer.values()) if (o.bot && o !== t && o.id < t.id && o.zielt?.id === id && this.tick - o.zielt.zuletzt < TAKT) vor++;
    const ruhig = (bot ? Raum.botStreuung : Raum.botRuhe) * (vor >= 2 ? 2.6 : 1);
    return ruhig + 0.32 * Math.exp(-(this.tick - t.zielt.seit) / (0.7 * TAKT)) + (d < 5 ? 0.05 : 0);
  }
  /** Streuung gegen andere Bots (rad): gröber als gegen Menschen, so dauern Gefechte länger und man hört und findet sie */
  static botStreuung = 0.2;
  /** Sekunden nach dem Start, in denen kein Bot-Team ein anderes angreift (erst Beute) */
  static botFrieden = 90;
  /** Greift das Team von t das Team von o an? Alle im Team entscheiden gleich, alle 20 s neu gewürfelt */
  private willStreit(t: Teilnehmer, o: Teilnehmer): boolean {
    if (!o.bot) return true;
    const b = besteFern(t.inv); if (!b?.schuss || t.leben < 45 || (this.runde?.zeit ?? 0) < Raum.botFrieden * (this.runde?.tempo ?? 1)) return false;
    if (t.team !== o.team && this.mitMensch(t.team)) return true; // im Team mit einem Menschen nicht untätig danebenstehen
    let wir = 0, die = 0; for (const x of this.teilnehmer.values()) if (this.steht(x)) { if (x.team === t.team) wir++; else if (x.team === o.team) die++; }
    if (wir < die) return false; // in Unterzahl fängt keiner an
    const f = Math.floor(this.tick / (20 * TAKT)), h = Math.sin(t.team * 127.1 + o.team * 311.7 + f * 74.7 + (this.runde?.kreise[1].x ?? 0)) * 43758.5453;
    return h - Math.floor(h) < (Raum.botStreit[Math.min(this.runde?.phase ?? 0, 4)] ?? 0);
  }
  /** Treffer durch einen anderen Teilnehmer merken: der Getroffene (Bot) wehrt sich 10 s lang gegen ihn, Mitspieler beider Seiten in Sichtweite steigen ein */
  private angegriffen(o: Teilnehmer, von: Teilnehmer | null | undefined) {
    if (!von || von === o || (von.team === o.team && this.modus !== 'solo')) return;
    o.angreifer = von.id; o.angriffBis = this.tick + 10 * TAKT;
    if (this.modus === 'solo') return;
    for (const m of this.teilnehmer.values()) {
      if (!m.bot || m === o || m === von || !this.steht(m) || (m.angriffBis ?? 0) > this.tick || (m.team !== o.team && m.team !== von.team)) continue;
      const f = m.team === o.team ? von : o; if (f.team === m.team || f.unten || f.leben <= 0 || Math.hypot(f.k.x - m.k.x, f.k.y - m.k.y) > 32) continue;
      if (this.welt.strahl(m.k.x, m.k.y, f.k.x, f.k.y, m.k.z + 1.3) >= 1) { m.angreifer = f.id; m.angriffBis = this.tick + 6 * TAKT; }
    }
  }
  /** 20.12. abends: Gegner, gegen den sich der Bot gerade wehrt (auch Bots), oder ein Mensch, den er seit 0,6 s sieht (≤ 18 m, ±70° vor ihm, freie Sicht) */
  private botGegner(t: Teilnehmer): Teilnehmer | null {
    if (!Raum.botGegenwehr || this.warte > 0) return null;
    const feind = (o: Teilnehmer | undefined): o is Teilnehmer => !!o && o !== t && o.leben > 0 && !o.unten && !o.draussen && o.weg === undefined && (this.modus === 'solo' || o.team !== t.team) && (o.k.luft ?? 0) === 0;
    const frei = (o: Teilnehmer) => this.welt.strahl(t.k.x, t.k.y, o.k.x, o.k.y, t.k.z + 1.3) >= 1;
    const a = t.angreifer !== undefined && (t.angriffBis ?? 0) > this.tick ? this.teilnehmer.get(t.angreifer) : undefined;
    if (feind(a) && Math.hypot(a.k.x - t.k.x, a.k.y - t.k.y) < 40) return a;
    const g = t.gegnerSicht, gs = g ? this.teilnehmer.get(g.id) : undefined;
    if (g && feind(gs) && Math.hypot(gs.k.x - t.k.x, gs.k.y - t.k.y) < 30 && (this.tick % 6 !== t.id % 6 || frei(gs))) return this.tick - g.seit >= 0.6 * TAKT ? gs : null;
    t.gegnerSicht = undefined;
    if (this.tick % 6 !== t.id % 6) return null;
    let best: Teilnehmer | null = null, bd = (this.runde?.dunkel ?? 0) > 0.5 ? 16 : 26;
    for (const o of this.teilnehmer.values()) {
      if (!feind(o) || !this.willStreit(t, o)) continue;
      const d = Math.hypot(o.k.x - t.k.x, o.k.y - t.k.y); if (d >= bd || (!o.bot && d >= 18)) continue; // Menschen weiter erst ab 18 m
      let dw = Math.atan2(o.k.x - t.k.x, o.k.y - t.k.y) - t.k.blick; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
      if (Math.abs(dw) > 1.22 || !frei(o)) continue;
      best = o; bd = d;
    }
    if (best) t.gegnerSicht = { id: best.id, seit: this.tick };
    return null;
  }
  /** 22.12. Nacht: angeschossen und schwer verletzt – hinter die nächste Ecke laufen, die der Schütze nicht einsieht; dort heilt er wie sonst auch */
  private botDeckung(t: Teilnehmer): boolean {
    const a = t.angreifer !== undefined && (t.angriffBis ?? 0) > this.tick ? this.teilnehmer.get(t.angreifer) : undefined;
    if (!a || a.leben <= 0 || a.unten || t.heim?.zweck === 'nacht') { t.deckung = undefined; return false; }
    const sieht = (x: number, y: number) => this.welt.strahl(a.k.x, a.k.y, x, y, a.k.z + 1.3) >= 1;
    if (!sieht(t.k.x, t.k.y)) return false; // schon verdeckt
    if (!t.deckung || this.tick > t.deckung.bis) {
      if (t.deckung && this.tick < t.deckung.bis + 3 * TAKT) return false; // keine gefunden oder nicht hingekommen: kämpfen
      let bx = 0, by = 0, bw = Infinity;
      for (let i = 0; i < 16; i++) for (const d of [4, 7.5, 12]) {
        const w = (i / 16) * Math.PI * 2, x = t.k.x + Math.sin(w) * d, y = t.k.y + Math.cos(w) * d, wert = d + Math.max(0, 14 - Math.hypot(x - a.k.x, y - a.k.y));
        if (wert < bw && !sieht(x, y) && this.welt.strahl(t.k.x, t.k.y, x, y, t.k.z + 0.5) >= 1 && !this.runde?.verseucht(x, y)) { bx = x; by = y; bw = wert; }
      }
      t.deckung = { x: bx, y: by, bis: bw < Infinity ? this.tick + 4 * TAKT : this.tick - 1 };
      if (bw === Infinity) return false;
    }
    return !this.lenken(t, t.deckung.x, t.deckung.y, 1, 0.8);
  }
  /** 25.12.: Verhalten gegen Pulks (false = alt; für A/B). Durch Türen flüchten sie bewusst nicht: gemessen (bothorde.ts) nie besser als freies Ausweichen,
   *  im fremden Haus viel schlechter (14 Zombies, MP: 17 statt 24 von 24), hinter eigenen Brettern ohne Waffe 8 statt 27 von 36 */
  static botHorde = true;
  /** 25.12.: Zombies je 16-m-Feld, einmal je Takt vor den Bots gefüllt – jeder Bot ging sonst mehrmals je Takt alle 600 durch */
  private zombieFeld: Map<number, Horde['zombies']> | null = null;
  private zombiesUm(x: number, y: number): Horde['zombies'] {
    const f = this.zombieFeld; if (!f) return this.horde.zombies;
    const i = Math.floor(x / 16), j = Math.floor(y / 16), aus: Horde['zombies'] = [];
    for (let a = i - 1; a <= i + 1; a++) for (let c = j - 1; c <= j + 1; c++) { const l = f.get(a * 4096 + c); if (l) for (const z of l) aus.push(z); }
    return aus;
  }
  private zombiesOrdnen() {
    const f = (this.zombieFeld = new Map<number, Horde['zombies']>());
    for (const z of this.horde.zombies) { if (z.zustand === Z.TOT) continue; const k = Math.floor(z.x / 16) * 4096 + Math.floor(z.y / 16), l = f.get(k); if (l) l.push(z); else f.set(k, [z]); }
  }
  private botRennt(w: number): Eingabe { return { seq: 0, vor: 1, seit: 0, rennen: true, springen: false, blick: w, zielen: false, schuss: false }; }
  static botEile = true; // für A/B
  /** Richtung, in die der Bot dringend muss (Route zum Ausgang oder in den nächsten Kreis, in der Seuche zur Kreismitte), sonst null */
  private botEilig(t: Teilnehmer): number | null {
    const r = this.runde; if (!Raum.botEile || !t.bot || !r) return null;
    const k = t.route?.knoten[t.route.i];
    if (k !== undefined) return Math.atan2(this.wege.x[k]! - t.k.x, this.wege.y[k]! - t.k.y);
    if (!r.verseucht(t.k.x, t.k.y)) return null;
    const b = t.besuch?.punkte[t.besuch.i]; if (b) return Math.atan2(b.x - t.k.x, b.y - t.k.y); // im Haus: erst zur Tür hinaus
    const m = r.kreis(); return Math.atan2(m.x - t.k.x, m.y - t.k.y);
  }
  /** 25.12.: Pulk um den Bot einschätzen, alle 5 Takte. Rennen (statt stehen und schießen oder zuschlagen), wenn drei an ihm dran sind, beim Nachladen schon
   *  bei zweien, verletzt oder ohne Schuss ab zweien in 8 m (verletzt und ohne Schuss vor jedem). Rückwärts sind es nur 4,2 m/s, nachts jagen sie mit 4,5 –
   *  weg kommt er nur vorwärts, durch die größte Lücke.
   *  Unterwegs (eil) geht der Weg vor: ausgebrochen wird nur eingekreist, nicht vor jedem Verfolger (vorher pendelten Bots, bis die Seuche kam). null = keine Zombies hinter ihm her (oder verschanzt am Eingang: dort hält er die Stellung) */
  private botLage(t: Teilnehmer, eil: number | null = null): Teilnehmer['lage'] | null {
    if (!Raum.botHorde || !t.bot || (t.heim?.zweck === 'nacht' && t.heim.innen >= 3) || (t.k.fz !== undefined && t.k.fz >= 0)) { t.lage = undefined; return null; }
    if ((this.tick + t.id) % 5) return t.lage && t.lage.mittel + t.lage.nah > 0 || (t.lage && this.tick < t.lage.bis) ? t.lage : null;
    const X = t.k.x, Y = t.k.y, um: { w: number; g: number }[] = [];
    let nah = 0, mittel = 0, fern = 0, d0 = Infinity;
    for (const z of this.zombiesUm(X, Y)) {
      const dx = z.x - X, dy = z.y - Y;
      if (z.zustand === Z.TOT || dx > 14 || dx < -14 || dy > 14 || dy < -14 || Math.abs(z.z - t.k.z) > 2) continue;
      const d = Math.hypot(dx, dy), jagt = z.zustand === Z.JAGEN || z.zustand === Z.ANGRIFF || (z.zustand === Z.SUCHEN && (z.opfer === t.id || d < 5));
      if (d > 14) continue;
      um.push({ w: Math.atan2(dx, dy), g: (jagt ? 1 : 0.4) / (d + 1) });
      if (!jagt || (d > 0.9 && d < 8 && this.welt.strahl(X, Y, z.x, z.y, t.k.z + 1.3, t.team) < 1)) continue; // hinter der Wand: zählt nur für die Richtung
      fern++; if (d < 8) mittel++; if (d < 3.2) nah++; if (d < d0) d0 = d;
    }
    const alt = t.lage;
    if (!fern) { if (!alt || this.tick >= alt.bis) { t.lage = undefined; return null; } }
    const schuss = !!besteFern(t.inv)?.schuss, schwach = t.leben < 45;
    const los = eil !== null ? nah >= (schwach ? 2 : 3) : nah >= 3 || (nah >= 2 && (t.inv.laden > 0 || schwach)) || ((!schuss || schwach) && mittel >= 2) || (!schuss && schwach && mittel >= 1);
    // schon auf der Flucht: erst wieder umdrehen, wenn Luft ist – ohne Schuss oder verletzt mehr
    const weiter = eil === null && !!alt && this.tick < alt.bis && d0 < (schuss && !schwach ? 5.5 : 11);
    const lage = { ab: this.tick, nah, mittel, d: d0, w: alt?.w ?? 0, bis: los ? this.tick + (eil !== null ? TAKT / 2 : TAKT) : weiter ? this.tick + 6 : alt?.bis ?? 0 };
    t.lage = lage;
    if (!los && !weiter && (mittel < 2 || d0 > 8)) return lage;
    // 16 Richtungen: am wenigsten Zombies (nah zählt mehr), möglichst die bisherige Richtung, nicht in die Seuche; die beste, in der er 6 m frei laufen kann
    const flieht = alt && this.tick < alt.bis, wahl: { w: number; k: number }[] = [];
    for (let i = 0; i < 16; i++) {
      const w = (i / 16) * Math.PI * 2, sx = Math.sin(w), sy = Math.cos(w);
      let k = 0; for (const u of um) { const c = Math.cos(u.w - w); if (c > 0) k += c * c * c * u.g; }
      if (alt && (flieht || mittel >= 2)) k -= 0.12 * Math.cos(alt.w - w);
      if (eil !== null) k -= 0.6 * Math.cos(eil - w); // durch die Lücke, die am ehesten zum Ziel führt
      if (this.runde?.verseucht(X + sx * 9, Y + sy * 9)) k += 1.5;
      wahl.push({ w, k });
    }
    wahl.sort((p, q) => p.k - q.k);
    const frei = (l: number) => wahl.find((q, i) => i < 9 && this.nahweg.gerade(X, Y, X + Math.sin(q.w) * l, Y + Math.cos(q.w) * l, t.team, 0.35));
    lage.w = (frei(6) ?? frei(2.5) ?? wahl[0]!).w;
    return lage;
  }
  /** Fernwaffe ab Selten mit Munition – genug, um sich an den Riesen zu wagen */
  private botStark(t: Teilnehmer) {
    const b = besteFern(t.inv); return !!b && b.p.stufe >= 2 && (b.p.magazin > 0 || vorrat(t.inv, b.p.art) > 10);
  }
  private rieseLebt() { return this.horde.zombies.some((z) => z.art === RIESE && z.zustand !== Z.TOT); }

  /** 19.12. Abend: Fluchtabsicht, wenn der Bot in einem Brocken-Zielkreis (+0,8 m) oder im angekündigten Stampf-Ring (+1 m) steht */
  private botAusweichen(t: Teilnehmer): Eingabe | null {
    let gx = 0, gy = 0, blick: number | null = null;
    for (const k of this.horde.brocken) {
      const d = Math.hypot(t.k.x - k.x1, t.k.y - k.y1);
      if (d < WURF_R + 0.8) { gx += (t.k.x - k.x1) / (d || 1); gy += (t.k.y - k.y1) / (d || 1); blick = Math.atan2(k.x0 - t.k.x, k.y0 - t.k.y); }
    }
    for (const z of this.horde.zombies) {
      if (z.art !== RIESE || z.zustand === Z.TOT || !z.stampf) continue;
      const d = Math.hypot(t.k.x - z.x, t.k.y - z.y);
      if (d < STAMPF_R + 1) { gx += (t.k.x - z.x) / (d || 1); gy += (t.k.y - z.y) / (d || 1); blick = Math.atan2(z.x - t.k.x, z.y - t.k.y); }
    }
    if (blick === null) return null;
    // Fluchtrichtung in Blick-Koordinaten zerlegen: vor = Anteil entlang des Blicks, seit = quer (rechts positiv wie bei Spielern)
    const fw = Math.atan2(gx, gy), dw = fw - blick;
    // mit geladener Fernwaffe in der Hand wird beim Ausweichen weitergeschossen (Brust, etwas Streuung) – dann ohne Rennen (Zielen bremst ohnehin)
    const feuer = (fernHand(t.inv)?.magazin ?? 0) > 0;
    return { seq: 0, vor: Math.cos(dw), seit: Math.sin(dw), rennen: !feuer, springen: false, blick: blick + (this.zufall() - 0.5) * 0.08, zielen: feuer, schuss: feuer, ...(feuer ? { zielS: 0, zielA: 1.5 } : {}) } as Eingabe;
  }

  /** Kiste öffnen: wird zur offenen Kiste (gleiche Lage/Merkmale), der Inhalt liegt darin als lose Dinge. Bots greifen gleich zu. */
  private kisteOeffnen(t: Teilnehmer, k: Ding, zerbricht = false) {
    const inhalt = this.kistenInhalt.get(k.id) ?? [];
    this.kistenInhalt.delete(k.id);
    this.dingWeg(k);
    { const w = this.warteWeg[this.warteWeg.length - 1]; if (this.warte > 0 && w?.d.id === k.id) w.inhalt = inhalt; }
    if (!zerbricht) this.dingDazu({ id: 0, art: 'kiste_offen', n: k.n, x: k.x, y: k.y, z: k.z });
    const w = kisteDrehung(k.n), gross = kisteMass(k.n), h = kisteHoehe(k.n) * gross;
    const neu: Ding[] = [];
    // 19.12. (Robin: Truhen wie im Battle Royale): bewachte Kiste würfelt Waffen zwei Stufen besser (mindestens Selten); große Kisten draußen werfen
    // den Inhalt im Fächer vor die Kiste (Client lässt ihn im Bogen fliegen), drinnen/klein/Spind bleibt er im Kasten
    // 20.12. abends (Robin: „Items fliegen zu wenig aus der Kiste und liegen eigentlich immer drin“): alle Kisten werfen, auch kleine und Spinde,
    // weiter (groß 1,7–2,5 m, klein/Spind 1,2–1,8 m); ist der Wurf verstellt, kürzer (70 %, 45 %) statt gleich im Kasten zu bleiben
    const sorte = kisteSorte(k.n), werfen = Raum.kisteWerfenAlle || (!kisteKlein(k.n) && sorte !== 3);
    inhalt.forEach((d, i) => {
      const eng = sorte === 3 ? 0.5 : 1; // Spind ist schmal
      const u = (i - (inhalt.length - 1) / 2) * 0.2 * gross * eng, v = ((i % 2) - 0.5) * 0.1 * gross * eng;
      let x = k.x + Math.cos(w) * u - Math.sin(w) * v, y = k.y + Math.sin(w) * u + Math.cos(w) * v, z = k.z + (zerbricht ? 0.03 : h * 0.45);
      if (werfen) {
        // Fächer vor der Vorderseite (−v-Richtung der Kiste = vom Scharnier weg), 1,0–1,5 m, freie Sicht und ebener Boden nötig
        const fw = w - Math.PI / 2 + (i - (inhalt.length - 1) / 2) * 0.55;
        const r0 = !Raum.kisteWerfenAlle ? 1.0 + (i % 2) * 0.45 : kisteKlein(k.n) || sorte === 3 ? 1.2 + (i % 2) * 0.6 : 1.7 + (i % 2) * 0.8;
        // Kiste im Obergeschoss: Boden ist die Etage, nicht das Gelände (sonst blieb dort alles im Kasten)
        const etage = Raum.kisteWerfenAlle && k.z - this.hoehe(k.x, k.y) > 0.5;
        for (const f of Raum.kisteWerfenAlle ? [1, 0.7, 0.45] : [1]) {
          const r = r0 * f, fx = k.x + Math.cos(fw) * r, fy = k.y + Math.sin(fw) * r, fz = etage ? k.z : this.hoehe(fx, fy);
          if (this.welt.strahl(k.x, k.y, fx, fy, k.z + 0.4) >= 1 && Math.abs(fz - k.z) < 0.5) { x = fx; y = fy; z = fz; break; }
        }
      }
      const neuD: Ding = { ...d, id: 0, x, y, z };
      stufeGeben(neuD, this.zufall, this.bewacht.has(k.id) ? 2 : 0);
      this.dingDazu(neuD); neu.push(neuD);
    });
    this.ereignisse.push(['kiste', t.id, k.id, inhalt.length]);
    if (t.bot) for (const d of neu) if (this.dinge.has(d.id) && this.botWill(t, d)) this.nehmen(t, d);
  }

  /** 20.12. abends: Schalter für den weiteren Kistenwurf (A/B) */
  static kisteWerfenAlle = true;
  /** 20.12. abends (Robin: „Items, die keinen Inventarslot unten verbrauchen, durch Durchlaufen aufsammeln“): außer Munition auch
   *  Wertsachen (Rucksack) und Bretter; Stapelware (Verband, Weste, Granate), wenn ein angefangener Stapel da ist */
  static selbstTypen = new Set(['muni', 'wert', 'bau']);
  /** Teil aus dem Rucksack vor die Füße legen (22.12., Robin: „munition … als einzel ding, damit man es droppen kann“) */
  private ablegen(t: Teilnehmer, nr: number, n: number, platz?: number) {
    const art = ARTEN[nr]; if (!art || !Number.isInteger(n) || n < 1 || t.k.luft) return;
    const wert = DINGE[art].typ === 'wert';
    for (let k = 0; k < (wert ? Math.min(n, t.inv.platz) : 1); k++) {
      const teil = herausnehmen(t.inv, art, wert ? 1 : n, platz); if (!teil) return;
      // vor die Figur, aber nicht durch Wände; mehrere Wertsachen leicht versetzt
      const w = t.k.blick + (k - (k % 2 ? 2 * k : 0)) * 0.22, frei = this.welt.strahl(t.k.x, t.k.y, t.k.x + Math.sin(w) * 1.4, t.k.y + Math.cos(w) * 1.4, t.k.z + 0.5) * 1.4, d = Math.max(0, Math.min(1, frei - 0.4));
      this.dingDazu({ id: 0, ...teil, x: t.k.x + Math.sin(w) * d, y: t.k.y + Math.cos(w) * d, z: t.k.z, leger: t.id });
    }
    this.ereignisse.push(['sagt', t.id, `${DINGE[art].name} abgelegt`, 1]);
  }

  /** Munition, Wertsachen, Bretter und angefangene Stapel im Umkreis von 1,1 m einsammeln; volle Taschen sagen nichts (sonst stünde alle 0,2 s „voll“ im Bild) */
  private muniEinsammeln(t: Teilnehmer) {
    const cx = Math.floor(t.k.x / 8), cy = Math.floor(t.k.y / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const id of [...(this.dingRaster.get((cx + i + 4096) * 8192 + cy + j + 4096) ?? [])]) {
        const d = this.dinge.get(id);
        if (d?.leger === t.id) { if (Math.hypot(d.x - t.k.x, d.y - t.k.y) > 3) d.leger = undefined; continue; }
        if (!d || !(Raum.selbstTypen.has(DINGE[d.art].typ) || stapelFrei(t.inv, d.art)) || Math.hypot(d.x - t.k.x, d.y - t.k.y) > 1.1 || Math.abs(d.z - t.k.z) > 1.2) continue;
        const { rest, abgelegt, gesagt } = aufheben(t.inv, d);
        if (rest === d) continue;
        this.dingWeg(d);
        if (rest) this.dingDazu(rest);
        for (const a of abgelegt) this.dingDazu(a);
        this.ereignisse.push(['sagt', t.id, gesagt, 1]);
      }
    }
  }

  private nehmen(t: Teilnehmer, d: Ding) {
    if (d.art === 'kiste') { this.kisteOeffnen(t, d); return; }
    if (d.art === 'kiste_offen') return;
    // Bots tragen höchstens zwei Fernwaffen: für eine bessere fällt die schlechtere
    if (t.bot && DINGE[d.art].typ === 'fern') {
      const w = t.inv.plaetze.map((p, k) => ({ p, k })).filter((q) => q.p && DINGE[q.p.art].typ === 'fern').sort((a, b) => waffenWert(a.p!.art, a.p!.stufe) - waffenWert(b.p!.art, b.p!.stufe));
      const weg = w.length > 1 ? herausnehmen(t.inv, w[0].p!.art, 1, w[0].k + 1) : null;
      if (weg) this.dingDazu({ id: 0, ...weg, x: t.k.x, y: t.k.y, z: t.k.z });
    }
    const { rest, abgelegt, gesagt } = aufheben(t.inv, d, !t.bot);
    if (rest !== d) {
      this.dingWeg(d);
      if (rest) this.dingDazu(rest);
    }
    for (const a of abgelegt) this.dingDazu(a);
    this.ereignisse.push(['sagt', t.id, gesagt, rest === d ? 0 : 1]);
  }

  /** 20.12. Verzögerungsausgleich: Spielerlagen der letzten 16 Takte (≈ 530 ms) */
  private lagen: { tick: number; p: Map<number, [number, number, number]> }[] = [];
  private lagenMerken() {
    const p = new Map<number, [number, number, number]>();
    for (const o of this.teilnehmer.values()) if (o.leben > 0 && !o.draussen) p.set(o.id, [o.k.x, o.k.y, o.k.z]);
    this.lagen.push({ tick: this.tick, p }); if (this.lagen.length > AUSGLEICH_TAKTE + 4) this.lagen.shift();
  }
  /** Lage von Spieler id zum (gebrochenen) Takt sicht – null, wenn nicht gemerkt */
  private lageBei(id: number, sicht: number): [number, number, number] | null {
    const L = this.lagen; if (!L.length) return null;
    for (let i = L.length - 1; i >= 0; i--) {
      if (L[i].tick > sicht) continue;
      const a = L[i], b = L[i + 1], pa = a.p.get(id); if (!pa) return null;
      const pb = b?.p.get(id); if (!b || !pb) return pa;
      const f = Math.max(0, Math.min(1, (sicht - a.tick) / Math.max(1, b.tick - a.tick)));
      return [pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f, pa[2] + (pb[2] - pa[2]) * f];
    }
    return null;
  }
  /** sicht: gezeigter Server-Takt des Schützen (Menschen) – andere Spieler werden auf ihre Lage zu diesem Takt zurückgesetzt,
   *  höchstens AUSGLEICH_TAKTE zurück (20 = 667 ms; 20.12. abends von 12 angehoben: Mobilfunk-Ping 150 ms + Puffer bei Schwankung bis 220 ms), sonst ohne Ausgleich */
  private ziele(t: Teilnehmer, weite: number, sicht?: number, zsicht?: number): Ziel[] {
    const zurueck = !t.bot && sicht !== undefined && Number.isFinite(sicht) && sicht <= this.tick && this.tick - sicht <= AUSGLEICH_TAKTE ? sicht : undefined;
    // 20.12.: Zombies über ihre Geschwindigkeit dorthin zurückrechnen, wo der Schütze sie sah (Läufer sprinten 7 m/s = 0,7 m in 100 ms)
    const zback = !t.bot && zsicht !== undefined && Number.isFinite(zsicht) && zsicht <= this.tick && this.tick - zsicht <= AUSGLEICH_TAKTE ? (this.tick - zsicht) / TAKT : 0;
    const aus: Ziel[] = [];
    for (const z of this.horde.zombies) {
      if (z.zustand === Z.TOT || Math.abs(z.x - t.k.x) > weite || Math.abs(z.y - t.k.y) > weite) continue;
      const A = artVon(z);
      aus.push({ art: 'z', id: z.id, x: z.x - z.vx * zback, y: z.y - z.vy * zback, z: z.z, r: 0.42 * A.groesse, h: A.groesse });
    }
    for (const o of this.teilnehmer.values()) {
      if (o === t || o.leben <= 0 || o.draussen || o.team === t.team) continue;
      if (Math.abs(o.k.x - t.k.x) > weite || Math.abs(o.k.y - t.k.y) > weite) continue;
      const l = zurueck !== undefined ? this.lageBei(o.id, zurueck) : null;
      aus.push({ art: 's', id: o.id, x: l ? l[0] : o.k.x, y: l ? l[1] : o.k.y, z: l ? l[2] : o.k.z, team: o.team, ...(rutscht(o.k) ? { h: 0.45 } : {}) }); // wer rutscht, liegt flach
    }
    // Autos (nicht das, in dem der Schütze sitzt; Wracks nicht): Rechteck 4,4 × 1,8 m längs der Fahrtrichtung (19.12. Abend; vorher
    // Zylinder 1,2 m – Schüsse auf Bug/Heck gingen durch, seitlich neben der Mitte blieben sie hängen)
    for (const f of this.fuhrpark) {
      if (f.wrack || f.id === t.k.fz || Math.abs(f.x - t.k.x) > weite || Math.abs(f.y - t.k.y) > weite) continue;
      aus.push({ art: 'a', id: f.id, x: f.x, y: f.y, z: f.z, r: 1.2, h: 0.8, kurs: f.kurs, lang: FORMEN[f.form].lang / 2, breit: FORMEN[f.form].breit / 2 });
    }
    return aus;
  }

  /** stoss: Zombie so viele Meter vom Angreifer wegschieben und kurz aus dem Angriff bringen (Nahkampf, Schrot aus der Nähe) */
  private schaden(t: Teilnehmer, q: Ziel, schaden: number, stoss = 0, kopf = false, weste = false) {
    // Bots zielen nur auf Zombies – ein Auto in ihrer Schusslinie fängt die Kugel ab, nimmt aber keinen Schaden (sonst sprengten sie
    // Wagen neben sich und dem Team aus Versehen)
    if (q.art === 'a') { const f = this.fuhrpark[q.id]; if (f) { if (!t.bot) this.autoSchaden(f, schaden, t.id); this.ereignisse.push(['blech', q.id, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]); } return; }
    if (q.art === 'z') {
      const z = this.horde.zombies.find((x) => x.id === q.id);
      if (!z) return;
      const tot = this.horde.verletzen(z, schaden, t.k.x, t.k.y, t.id);
      stoss *= 1 - artVon(z).stossFest; // Koloss bleibt fast stehen
      if (stoss > 0.05 && !tot) {
        const ax = z.x - t.k.x, ay = z.y - t.k.y, a = Math.hypot(ax, ay) || 1;
        this.welt.schieben(z, (ax / a) * stoss, (ay / a) * stoss, 0.3, z.z);
        z.vx = 0; z.vy = 0; z.angriff = Math.max(z.angriff, 0.7);
      }
      this.ereignisse.push(['treffer', 'z', q.id, t.id, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round((q.z + (kopf ? 1.7 : 1.2) * (q.h ?? 1)) * 10) / 10, tot ? 1 : 0, kopf ? 1 : 0, Math.round(schaden), weste ? 1 : 0]); // [10] = Weste abgefangen; [9] = Schaden für die Schadenszahl (19.12.)
      if (tot) t.erledigt++;
    } else {
      const o = this.teilnehmer.get(q.id);
      if (!o || o.leben <= 0 || o.draussen) return;
      if (this.warte > 0) return; // Lobby: kein Schaden an Spielern
      const schildVorher = o.inv.schild ?? 0;
      o.leben = Math.max(0, o.leben - schildAbfangen(o.inv, schaden));
      this.heilenAbbrechen(o); this.angegriffen(o, t);
      // [10] = 2: Schild (Schutzweste des Spielers) hat abgefangen – Client zeigt blaue Zahl und blaue Funken (20.12.)
      this.ereignisse.push(['treffer', 's', q.id, t.id, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round((q.z + (kopf ? 1.5 : 1.1)) * 10) / 10, this.totBit(o), kopf ? 1 : 0, Math.round(schaden), schildVorher > 0 ? 2 : 0]);
      if (o.leben <= 0) this.sterben(o, t);
    }
  }

  /** steht noch und kann helfen */
  private steht(o: Teilnehmer) { return this.aufDenBeinen(o) && o.weg === undefined; }
  /** … auch, wenn er gerade die Verbindung verloren hat: solange seine Frist läuft, kommt er vielleicht wieder (danach entfernt ihn verlassen()).
   *  25.12.: vorher starb der Umgehauene, sobald beim letzten Kollegen die Leitung ruckte */
  private aufDenBeinen(o: Teilnehmer) { return o.leben > 0 && !o.draussen && !o.unten; }
  /** fällt nur um (statt zu sterben), solange jemand aus dem Team steht; allein und in der Warte-Lobby nie */
  private faelltUm(t: Teilnehmer) {
    if (!this.runde || this.warte > 0 || t.unten || this.modus === 'solo') return false;
    for (const o of this.teilnehmer.values()) if (o !== t && o.team === t.team && this.aufDenBeinen(o)) return true;
    return false;
  }
  /** Treffer-Ereignis: 0 lebt, 1 erledigt, 2 umgehauen */
  private totBit(o: Teilnehmer) { return o.leben > 0 ? 0 : this.faelltUm(o) ? 2 : 1; }
  /** nur Proben */
  probeSchaden(t: Teilnehmer, n: number) { t.leben = Math.max(0, t.leben - n); if (t.leben <= 0) this.sterben(t, null); }
  private umhauen(t: Teilnehmer, von: Teilnehmer | null) {
    if (t.k.fz !== undefined && t.k.fz >= 0) this.aussteigen(t);
    this.heilenAbbrechen(t);
    t.gefallen = (t.gefallen ?? 0) + 1; t.kennung = t.platz ?? t.kennung;
    t.leben = Math.max(40, 100 - 20 * (t.gefallen - 1));
    t.unten = { von: von?.id ?? -1, mit: von ? artNr(kampfArt(von.inv)) : -1, hilfe: 0, helferTick: -99 };
    t.k.kriecht = true; t.inv.laden = 0; t.inv.version++;
    t.heim = t.besuch = t.wache = t.route = t.helfen = t.pluendern = undefined;
    this.ereignisse.push(['unten', t.id, t.unten.von, t.unten.mit]);
  }
  private aufstehen(t: Teilnehmer, leben: number) { t.unten = undefined; t.k.kriecht = false; t.leben = leben; t.inv.version++; }
  /** umgehauener Kollege in Reichweite (der nächste) */
  private untenBei(t: Teilnehmer): Teilnehmer | null {
    let best: Teilnehmer | null = null, bd = HILFE_WEIT;
    for (const o of this.teilnehmer.values()) {
      if (!o.unten || o.team !== t.team || o.leben <= 0 || o.draussen || Math.abs(o.k.z - t.k.z) > 1.5) continue;
      const d = Math.hypot(o.k.x - t.k.x, o.k.y - t.k.y);
      if (d < bd && this.welt.strahl(t.k.x, t.k.y, o.k.x, o.k.y, t.k.z + 0.9, t.team, true) >= 1) { bd = d; best = o; }
    }
    return best;
  }
  /** E gehalten neben einem Umgehauenen; true = hilft gerade */
  private hochholen(t: Teilnehmer): boolean {
    const o = this.untenBei(t);
    if (!o?.unten) return false;
    if (o.unten.helferTick !== this.tick) { o.unten.hilfe += 1 / TAKT; o.unten.helferTick = this.tick; } // zwei Helfer sind nicht doppelt so schnell
    if (o.unten.hilfe >= HILFE_SEK) { this.aufstehen(o, HOCH_LEBEN); this.ereignisse.push(['hoch', o.id, t.id]); }
    return true;
  }
  private untenSchritt(dt: number) {
    for (const t of this.teilnehmer.values()) {
      if (!t.unten || t.leben <= 0 || t.draussen) continue;
      let steht = false;
      for (const o of this.teilnehmer.values()) if (o.team === t.team && this.aufDenBeinen(o)) { steht = true; break; }
      if (!steht) { t.leben = 0; this.sterben(t, null); continue; } // keiner mehr da, der helfen könnte
      if (this.tick - t.unten.helferTick <= 12) continue; // 0,4 s Spielraum für Ruckler in der Leitung; // solange jemand hilft, läuft die Kraft nicht ab
      t.unten.hilfe = Math.max(0, t.unten.hilfe - 2 * dt);
      t.leben = Math.max(0, t.leben - (100 / UNTEN_SEK) * dt);
      if (t.leben <= 0) this.sterben(t, null);
    }
  }
  /** Bot: der nächste stehende Bot des Teams läuft zu einem Umgehauenen und holt ihn hoch. nurNah: nur, wenn er schon daneben steht und
   *  gerade nichts in der Nähe beißt – das geht vor dem Kämpfen */
  private botHelfen(t: Teilnehmer, nurNah: boolean): boolean {
    let o: Teilnehmer | null = null, od = 120;
    for (const x of this.teilnehmer.values()) {
      if (!x.unten || x.team !== t.team || x.leben <= 0 || x.draussen || (this.runde?.verseucht(x.k.x, x.k.y) ?? false)) continue; // in der Seuche fielen sonst beide
      const d = Math.hypot(x.k.x - t.k.x, x.k.y - t.k.y); if (d >= od) continue;
      let naeher = false;
      for (const b of this.teilnehmer.values()) if (b !== t && b.bot && b.team === t.team && this.steht(b) && Math.hypot(x.k.x - b.k.x, x.k.y - b.k.y) < d - 0.5) { naeher = true; break; }
      if (!naeher) { o = x; od = d; }
    }
    if (!o) { t.helfen = undefined; return false; }
    const blick = Math.atan2(o.k.x - t.k.x, o.k.y - t.k.y);
    if (od < HILFE_WEIT - 0.3 && this.untenBei(t)) {
      if (nurNah) for (const z of this.zombiesUm(t.k.x, t.k.y)) if (z.zustand !== Z.TOT && Math.hypot(z.x - t.k.x, z.y - t.k.y) < 4.5) return false;
      t.absicht = { ...RUHE, blick, nutzen: true } as Eingabe;
      return true;
    }
    if (nurNah) return false;
    const h = t.helfen;
    if (!h || h.id !== o.id || this.tick > h.ab + 4 * TAKT) {
      const direkt = od < 14 && this.welt.strahl(t.k.x, t.k.y, o.k.x, o.k.y, t.k.z + 1, t.team, true) >= 1;
      const knoten = direkt ? [] : this.wege.route(this.wege.naechster(t.k.x, t.k.y), this.wege.naechster(o.k.x, o.k.y)) ?? [];
      t.helfen = { id: o.id, knoten, i: Math.max(knoten.length > 1 ? 1 : 0, this.ersterKnoten(t, knoten)), ab: this.tick, mx: t.k.x, my: t.k.y, haenger: 0 };
      if (h) { t.helfen.haenger = Math.hypot(t.k.x - h.mx, t.k.y - h.my) < 1.5 ? h.haenger + 1 : 0; }
    }
    const w = t.helfen!;
    // hängt seit 8 s an einer Ecke oder Tür: neben den Kollegen setzen (wie an der Versteck-Tür)
    if (w.haenger >= 2 && od < 25) { if (this.botSetzen(t, o.k.x + 0.6, o.k.y, o.k.z, 3)) { this.welt.schieben(t.k, 0, 0, 0.38, t.k.z, t.team); w.haenger = 0; } }
    // weiter weg (Weg beginnt hinter einer Hauswand): auf den nächsten Knoten seines Weges
    else if (w.haenger >= 2 && w.i < w.knoten.length) { const n = w.knoten[w.i]; if (Math.hypot(this.wege.x[n] - t.k.x, this.wege.y[n] - t.k.y) >= 45 || this.botSetzen(t, this.wege.x[n], this.wege.y[n], undefined, 3)) w.haenger = 0; }
    if (w.i < w.knoten.length && od > 6) { const n = w.knoten[w.i]; if (this.zumKnoten(t, n, 1.8)) w.i++; }
    else this.lenken(t, o.k.x, o.k.y, 1, HILFE_WEIT - 0.5);
    return true;
  }

  private sterben(t: Teilnehmer, von: Teilnehmer | null) {
    if (this.faelltUm(t)) { this.umhauen(t, von); return; }
    // wer umgehauen war: der Abschuss gehört dem, der ihn umgehauen hat
    const u = t.unten;
    if (u) { t.unten = undefined; t.k.kriecht = false; if (u.von >= 0) von = this.teilnehmer.get(u.von) ?? von; }
    if (this.warte > 0) { t.totBis = this.tick + TAKT * 2; const v = t.inv.version; t.inv = neuesInventar(); t.inv.version = v + 1; this.ereignisse.push(['tot', t.id, -1, -1]); return; } // Lobby: nichts fallen lassen, gleich wieder da
    t.totBis = this.runde ? Infinity : this.tick + TAKT * 6; t.kennung = t.platz ?? t.kennung;
    t.rausZeit = 0; t.route = undefined;
    // 20.12.: Waffe des Schützen fürs Abschuss-Feld (4. Feld, alte Clients lesen es nicht)
    const mit = u && u.von >= 0 ? u.mit : von ? artNr(kampfArt(von.inv)) : -1;
    for (const d of fallenLassen(t.inv, t.k.x, t.k.y, t.k.z, t.name, this.zufall)) this.dingDazu(d);
    if (this.runde) { this.leichen.push({ nr: ++this.leichenNr, x: t.k.x, y: t.k.y, z: t.k.z, tick: this.tick }); if (this.leichen.length > 40) this.leichen.shift(); }
    t.inv = this.inventarFuer(t.team); t.pluendern = undefined;
    if (von && von.team !== t.team) von.kills = (von.kills ?? 0) + 1;
    this.ereignisse.push(['tot', t.id, von ? von.id : -1, mit, von?.kills ?? 0]); // 5. Feld: Kills des Schützen in dieser Runde
  }

  /** Waffen, Aufheben, Heilen für einen Teilnehmer in diesem Takt */
  /** 20.12. (BR-Gefühl wie Fortnite): Munition, über die man läuft, landet von selbst in der Tasche (nur Menschen, alle 0,2 s, 1 m) – auch in Takten ohne Eingabe */
  private imLaufen(t: Teilnehmer) { if (!t.bot && this.tick % 6 === t.id % 6 && !(t.k.fz !== undefined && t.k.fz >= 0)) this.muniEinsammeln(t); }

  private handeln(t: Teilnehmer, e: Eingabe) {
    const dt = 1 / TAKT, i = t.inv;
    const flanke = (k: 'nutzen' | 'wechseln' | 'nachladen' | 'heilen' | 'lager' | 'versteck') => { const jetzt = !!e[k], war = t.alt[k]; t.alt[k] = jetzt; return jetzt && !war; };
    const nutzen = flanke('nutzen'), wechseln = flanke('wechseln'), nachladen = flanke('nachladen'), heilen = flanke('heilen'), lager = flanke('lager'), versteck = flanke('versteck');
    if (t.unten) { t.altPlatz = e.platz ?? 0; t.alt.werfen = !!e.werfen; return; } // umgehauen: nur kriechen
    if (e.nutzen && !e.schuss && !(t.k.fz !== undefined && t.k.fz >= 0) && this.hochholen(t)) { t.alt.nutzen = true; return; } // hilft: nichts anderes nebenher
    { const jetzt = !!e.werfen, war = !!t.alt.werfen; t.alt.werfen = jetzt; if (jetzt && !war) this.werfen(t, e); }
    if (i.pause > 0) i.pause -= dt;
    if (i.laden > 0) {
      i.laden -= dt;
      const p = fernHand(i);
      if (i.laden <= 0 && p) {
        const w = waffeInHand(i), m = w.muni as 'muni_p';
        const n = Math.min(w.magazin - p.magazin, i.muni[m]);
        p.magazin += n; i.muni[m] -= n; i.laden = 0; i.version++;
      }
    }
    if (i.heilen > 0) {
      i.heilen -= dt;
      if (i.heilen <= 0) { i.heilen = 0; t.leben = Math.min(100, t.leben + heilenFertig(i)); }
    }
    // Q oder Knopf: nächster belegter Platz; Ziffern und Mausrad wählen gezielt (1 = Nahkampf, 2–6 = freie Plätze)
    if (wechseln) waehlen(i, naechsterPlatz(i, 1));
    const platz = e.platz && e.platz !== t.altPlatz ? e.platz : 0;
    t.altPlatz = e.platz ?? 0;
    if (platz) waehlen(i, platz - 1);
    if (heilen) heilenStarten(i, t.leben);
    // Bots steigen nie ein (sie kämen nicht wieder heraus)
    if (nutzen && !t.bot && this.autoNutzen(t)) { /* ein- oder ausgestiegen */ }
    else if (t.k.fz !== undefined && t.k.fz >= 0) { /* im Auto: kein Aufheben, kein Versteck */ }
    else if (nutzen) {
      const d = this.naechstesDingBei(t.k.x, t.k.y, t.k.z);
      if (d) this.nehmen(t, d);
    } else if (versteck) this.versteckNutzen(t);
    this.imLaufen(t);
    if (lager) this.lagerHolen(t);
    const bauen = e.bauen && e.bauen !== t.altBauen ? e.bauen : 0;
    t.altBauen = e.bauen ?? 0;
    if (bauen) this.ausbauen(t, AUSBAU[bauen - 1]?.id);
    if (Array.isArray(e.ablegen) && e.ablegen[0] !== t.altAblegen) { t.altAblegen = e.ablegen[0]; this.ablegen(t, e.ablegen[1], e.ablegen[2], e.ablegen[3]); }
    if (Array.isArray(e.lagern) && e.lagern[0] !== t.altLagern) { t.altLagern = e.lagern[0]; this.umlagern(t, !!e.lagern[1], e.lagern[2], e.lagern[3], e.lagern[4], e.lagern[5]); }
    if (Array.isArray(e.umsetzen) && e.umsetzen[0] !== t.altUmsetzen) { t.altUmsetzen = e.umsetzen[0]; umsetzen(i, e.umsetzen[1], e.umsetzen[2]); }
    const art = artInHand(i), w = waffeInHand(i), fh = fernHand(i);
    if (nachladen && fh && fh.magazin < w.magazin && i.muni[w.muni as 'muni_p'] > 0 && i.laden <= 0) { i.laden = w.nachladen; i.version++; }
    if (!e.schuss || i.pause > 0 || i.laden > 0) return;
    // am Steuer wird nicht geschossen; Mitfahrer dürfen
    if (t.k.fz !== undefined && t.k.fz >= 0 && t.k.platz === 0) {
      // am Steuer ist die Feuertaste die Hupe: laut (lockt im Umkreis ~70 m), höchstens alle 0,7 s
      if (this.tick >= (t.hupeAb ?? 0)) {
        t.hupeAb = this.tick + Math.round(TAKT * 0.7);
        this.ereignisse.push(['hupe', t.k.fz]);
        this.horde.laerm(t.k.x, t.k.y, 70);
      }
      return;
    }
    // Verband, Erste Hilfe oder Weste in der Hand: Feuertaste wendet an; Würfe gehen beim Loslassen raus (werfen)
    if (i.aktiv && !fh) {
      if (DINGE[art].typ === 'wurf' || i.heilen > 0) return;
      if (!heilenStarten(i, t.leben, art as HeilArt)) { i.pause = 1; this.ereignisse.push(['sagt', t.id, art === 'weste' ? 'Schild ist schon voll' : 'Leben ist schon voll', 0]); }
      return;
    }
    this.heilenAbbrechen(t);
    const x = t.k.x, y = t.k.y, z = t.k.z;
    // 22.12.: Kugel startet an der Waffe und fliegt schräg auf den Punkt unter dem Fadenkreuz (kampf.ts schussUrsprung)
    const steig = Number.isFinite(e.zielK) && Number.isFinite(e.zielG) ? Math.max(-3, Math.min(3, e.zielK!)) : undefined;
    const [x0, y0] = steig === undefined ? [x, y] : schussUrsprung(this.welt, x, y, z, e.blick, e.zielSeite === -1 ? -1 : 1, t.team);
    if (fh) {
      if (fh.magazin <= 0) {
        if (i.muni[w.muni as 'muni_p'] > 0) { i.laden = w.nachladen; i.version++; }
        else { i.pause = 0.4; this.ereignisse.push(['klick', t.id]); }
        return;
      }
      fh.magazin--; i.pause = w.pause; i.version++;
      // 20.12.: Raketenwerfer – Rakete fliegt gerade (42 m/s) Richtung Fadenkreuz, Steigung aus dem Zielstrahl; Explosion beim Aufschlag
      if (art === 'werfer') {
        const sg = Number.isFinite(e.zielG) && Math.abs(Math.atan2(Math.sin(e.zielG! - e.blick), Math.cos(e.zielG! - e.blick))) < (steig === undefined ? 0.6 : 1.45) ? e.zielG! : e.blick;
        const st = steig ?? (Number.isFinite(e.zielS) ? Math.max(-1.2, Math.min(1.2, e.zielS!)) : 0), c = RAKETE_V / Math.hypot(1, st);
        const r = { id: ++this.wurfNr, x: x0 + Math.sin(sg) * 0.9, y: y0 + Math.cos(sg) * 0.9, z: steig === undefined ? z + 1.45 : z + SCHUSS_H + steig * 0.9, vx: Math.sin(sg) * c, vy: Math.cos(sg) * c, vz: st * c, t: 0, von: t.id };
        this.raketen.push(r);
        this.ereignisse.push(['rakete', r.id, t.id, ...[r.x, r.y, r.z, r.vx, r.vy, r.vz].map((q) => Math.round(q * 100) / 100)]);
        this.horde.laerm(x, y, w.laerm);
        return;
      }
      const tempo = Math.hypot(t.k.vx, t.k.vy);
      // Salve: wer nicht absetzt (Lücke unter 2,2 × Takt), streut je Schuss 9 % mehr, höchstens das 2,1-Fache (ab dem 13. Schuss)
      t.salve = this.tick - (t.salveTick ?? -999) <= Math.ceil(w.pause * TAKT * 2.2) ? (t.salve ?? 0) + 1 : 0; t.salveTick = this.tick;
      const salve = 1 + Math.min(12, t.salve) * 0.09;
      // 20.12. (Robin: „stehend muss man 16/16 treffen können“): erster Schuss im Stehen mit Zielen am Boden geht genau ins Fadenkreuz
      // (wie im BR) – nur Waffen mit einer Kugel, Salven streuen weiter
      const genau = !!e.zielen && tempo <= 0.5 && t.k.amBoden && t.salve === 0 && w.kugeln === 1;
      const streu = genau ? 0 : w.streuung * salve * (e.zielen ? 0.45 : 1) * (tempo > 0.5 ? 1.7 : 1) * (t.k.amBoden ? 1 : 2.5);
      const ziele = this.ziele(t, w.weite, e.sicht, e.zsicht);
      let ende = 0;
      const getroffen = new Map<Ziel, number>(), kopf = new Set<Ziel>(), weste = new Set<Ziel>();
      // Kopftreffer: Fadenkreuz-Strahl liegt beim Ziel auf Kopfhöhe (Zombie 1,8 m: 1,48–1,92 m; Spieler 1,25–1,7 m) – doppelter Schaden
      const zielA = Number.isFinite(e.zielA) ? Math.max(-1, Math.min(4, e.zielA!)) : NaN, zielS = Number.isFinite(e.zielS) ? Math.max(-2, Math.min(2, e.zielS!)) : NaN;
      // 20.12.: Schussrichtung zum Fadenkreuz (Schulterkamera sitzt seitlich, siehe Client zielGier); nur wenige Grad neben dem Blick erlaubt
      const sg = Number.isFinite(e.zielG) && Math.abs(Math.atan2(Math.sin(e.zielG! - e.blick), Math.cos(e.zielG! - e.blick))) < (steig === undefined ? 0.6 : 1.45) ? e.zielG! : e.blick;
      for (let k = 0; k < w.kugeln; k++) {
        let r = strahlTreffer(this.welt, x0, y0, z, sg + (this.zufall() - 0.5) * 2 * streu, w.weite, ziele, 0.42, t.team, steig);
        // was direkt vor der Brust steht, trifft man auch, wenn das Fadenkreuz an ihm vorbei zeigt
        if (steig !== undefined) { const nah = strahlTreffer(this.welt, x, y, z, e.blick, Math.min(1.8, w.weite), ziele, 0.42, t.team); if (nah.ziel && nah.ende < r.ende) r = nah; }
        ende = Math.max(ende, r.ende);
        if (r.ziel) {
          // ab halber Weite verliert die Kugel an Wucht
          const abfall = r.ende > w.weite / 2 ? 1 - ((r.ende - w.weite / 2) / (w.weite / 2)) * 0.5 : 1;
          let mal = 1;
          if ((steig !== undefined || !Number.isNaN(zielA)) && r.ziel.art !== 'a' && !(r.ziel.art === 's' && r.ziel.h)) {
            // 25.12.: mit Kugelbahn zählt, wo die Kugel am Ziel wirklich ist, nicht was der Client als Fadenkreuz-Höhe (zielA/zielS) meldet
            const hf = r.ziel.h ?? 1, kreuz = zielA + zielS * r.ende + z - r.ziel.z, [k0, k1] = r.ziel.art === 'z' ? [1.48 * hf, 1.92 * hf] : [1.25, 1.7];
            let h = steig === undefined ? kreuz : SCHUSS_H + steig * r.ende + z - r.ziel.z;
            // Am Rand zählt das Fadenkreuz, wenn die Kugel höchstens 8 cm daneben liegt (Rundung, schräger Schuss am Hang). Köpfe über 2,6 m (Riese, Koloss)
            // peilt der Client nicht an (zielRechnung), seine Kugel kreuzt dort bis 0,6 m unter dem Fadenkreuz
            if (steig !== undefined && h >= k0 - (kreuz > 2.6 ? 0.6 : 0.08) && h <= k1 + 0.08 && kreuz >= k0 && kreuz <= k1) h = kreuz;
            if (h >= k0 && h <= k1) { mal = 2; kopf.add(r.ziel); }
          }
          // Schutzweste (Polizist): Körpertreffer abgeschwächt, Kopf voll
          if (mal === 1 && r.ziel.art === 'z') { const zz = this.horde.zombies.find((q) => q.id === r.ziel!.id), pz = zz ? artVon(zz).panzer : undefined; if (pz) { mal = pz; weste.add(r.ziel); } }
          getroffen.set(r.ziel, (getroffen.get(r.ziel) ?? 0) + w.schaden * abfall * mal);
        }
      }
      for (const [q, s] of getroffen) this.schaden(t, q, Math.round(s), art === 'schrot' && Math.hypot(q.x - x, q.y - y) < 6 ? 0.8 : 0, kopf.has(q), weste.has(q) && !kopf.has(q));
      this.horde.laerm(x, y, w.laerm);
      if (steig !== undefined && !getroffen.size) ende = Math.min(ende, kugelWeg(this.welt, this.hoehe, x0, y0, z, sg, w.weite, steig, t.team));
      const ex = x0 + Math.sin(sg) * ende, ey = y0 + Math.cos(sg) * ende;
      const ez = steig !== undefined ? z + SCHUSS_H + steig * ende : Number.isNaN(zielA) ? z + 1.3 : z + Math.max(0.2, Math.min(3.5, zielA + zielS * ende)); // Spur endet, wo das Fadenkreuz hinzeigt
      this.ereignisse.push(['schuss', t.id, artNr(art), Math.round(ex * 10) / 10, Math.round(ey * 10) / 10, Math.round(ez * 10) / 10]);
    } else {
      i.pause = w.pause;
      for (const q of nahTreffer(x, y, z, e.blick, w, this.ziele(t, 4))) if (this.welt.strahl(x, y, q.x, q.y, z + BISS_HOEHE) >= 1) this.schaden(t, q, w.schaden, art === 'faust' ? 0.35 : 0.7);
      // fremde Barrikade vor sich: einschlagen. 22.12. (Robin: „geht sehr leicht“): 0,35 statt 1,5 – Machete braucht für eine volle Tür ~15 s statt 4
      this.barrikadeSchlagen(t, e.blick, w.schaden * 0.35);
      this.horde.laerm(x, y, w.laerm);
      this.ereignisse.push(['schlag', t.id, artNr(art)]);
    }
  }

  /** 23.12.: Pings je Team (Regeln in pings.ts); Server und Übungsspiel rufen ping() mit der Anfrage des Spielers */
  readonly pings = new Pingbuch();
  ping(id: number, a: PingAnfrage): PingErgebnis {
    const t = this.teilnehmer.get(id);
    if (!t) return { ok: false, grund: 'unbekannt' };
    return this.pings.anfrage(a, { von: id, team: t.team, lebt: t.leben > 0 && !t.draussen && t.weg === undefined && !this.ende, jetzt: this.tick / TAKT, boden: this.hoehe });
  }

  schritt() {
    const dt = 1 / TAKT;
    this.ereignisse = this.tick ? this.ereignisse.slice(this.verteilt) : []; // vor dem ersten Takt: Aufbau der Runde, das steht im „willkommen“
    this.tick++;
    if (this.tick % 6 === 0) this.pings.ablaufen(this.tick / TAKT);
    if (this.warte > 0) this.warteSchritt(dt);
    else if (this.runde) this.rundeSchritt(dt);
    this.untenSchritt(dt);
    this.barrikadenSchritt(dt);
    if (this.tick % 3 === 0) this.bettSchritt(dt * 3);
    this.zombiesOrdnen();
    if (this.tick % 30 === 0) for (const t of this.teilnehmer.values()) if (t.weg !== undefined && (this.ende || this.tick - t.weg > Raum.WEG_SEKUNDEN * TAKT)) { this.verlassen(t.id); this.abgelaufen.push(t.id); }
    for (const t of this.teilnehmer.values()) {
      if (t.draussen) { t.warteschlange.forEach((e) => { t.ack = t.gelesen = e.seq; }); t.warteschlange.length = 0; continue; }
      if (t.leben <= 0) {
        // tot: Eingaben verwerfen, nach der Wartezeit neu am Teamstart
        t.warteschlange.forEach((e) => { t.ack = t.gelesen = e.seq; }); t.warteschlange.length = 0;
        if (this.tick >= t.totBis) {
          const p = this.startpunkt(t.team);
          Object.assign(t.k, { x: p.x, y: p.y, z: this.hoehe(p.x, p.y), vx: 0, vy: 0, vz: 0 });
          t.leben = 100; t.unten = undefined; t.k.kriecht = false; t.gefallen = 0; t.spur.length = 0;
          this.ereignisse.push(['zurueck', t.id]);
        }
        continue;
      }
      if (t.bot && t.k.luft) {
        t.absicht = this.botFliegen(t, dt);
        bewegen(t.k, t.absicht, dt, this.welt, this.hoehe, t.team);
      } else if (t.bot) {
        if (t.unten) t.absicht = { ...RUHE, blick: t.k.blick };
        else if (this.botMitfahren(t)) { if (!this.botKaempfen(t)) t.absicht = { ...RUHE, blick: t.k.blick }; }
        else { this.botDenken(t); this.botBefreien(t); }
        bewegen(t.k, t.absicht, dt, this.welt, this.hoehe, t.team, 0.05); this.handeln(t, t.absicht as Eingabe);
      }
      else {
        // Menschen: genau eine Eingabe je Takt; fehlt eine, läuft die letzte weiter (ohne Sprung und Knöpfe)
        // Verspätete Eingaben, deren Schritt die Figur schon weitergelaufen ist: nur noch die Handlung nachholen (die letzte zählt immer als Eingabe dieses Takts)
        while (t.warteschlange.length > 1 && t.warteschlange[0]!.seq <= t.ack) {
          const x = t.warteschlange.shift()!, tut = (t.tatGuthaben ?? 0) >= 1; t.gelesen = x.seq;
          if (tut) { t.tatGuthaben!--; if (!t.k.luft) this.handeln(t, x); }
          tastenWeiter(x, t.warteschlange[0]!, true, !tut);
        }
        const e = t.warteschlange.shift();
        // Absprung: wer noch lädt (keine erste Eingabe), hängt in der Luft, statt unbemerkt zu landen
        if (!e && !t.gelesen && t.weg === undefined && t.k.luft && t.k.luft !== 4) continue;
        // Guthaben (21.12.): je Takt eine Eingabe, höchstens 10 angespart – vorher rechnete der Server jede Flut mit (zehnfaches Tempo und Feuer).
        // 25.12.: Jeder Takt zählt genau einen Schritt und eine Handlung. Fehlt die Eingabe, läuft die Figur 0,5 s weiter und handelt später nach;
        // danach steht sie und darf den Weg nachholen. Vorher zählten weitergerechnete Takte doppelt: Pakete alle 12 Takte machten 54 % schneller (Probe buendel.ts)
        let handelt = true;
        if (e) { t.absicht = e; t.ack = t.gelesen = e.seq; t.ohne = 0; }
        else if (t.weg !== undefined) { if (!this.abwesendWehren(t)) t.absicht = { ...RUHE, blick: t.k.blick }; }
        else if ((t.ohne = (t.ohne ?? 0) + 1) <= OHNE_EINGABE) {
          // (nutzen bleibt gehalten: loslassen und wieder drücken wegen eines verspäteten Pakets stieg ein und gleich wieder aus)
          // bestätigt den Schritt schon jetzt: sonst rechnet der Client ihn ein zweites Mal voraus und ruckt zurück, wenn das Paket kommt
          t.absicht = { ...t.absicht, springen: false, schuss: false } as Eingabe; if (t.gelesen) t.ack++;
          if (!(t.absicht as Eingabe).nutzen && (t.tatGuthaben ?? 0) < 10) { t.tatGuthaben = (t.tatGuthaben ?? 0) + 1; handelt = false; if (!t.unten && !t.k.luft) this.imLaufen(t); } // wer jemanden hochholt, hält durch
        } else { t.ack = t.gelesen ?? 0; t.absicht = { ...t.absicht, vor: 0, seit: 0, rennen: false, springen: false, rutschen: undefined, schuss: false } as Eingabe; t.guthaben = Math.min(10, (t.guthaben ?? 0) + 1); }
        bewegen(t.k, t.absicht, dt, this.welt, this.hoehe, t.team);
        if (handelt && !t.k.luft) this.handeln(t, t.absicht as Eingabe);
        // Rückstau abbauen, wenn der Client zu viel geschickt hat: nachholen, was an Guthaben da ist; der Rest fällt weg bis auf die Tastendrücke
        while (t.warteschlange.length > 4) {
          const x = t.warteschlange.shift()!, geht = (t.guthaben ?? 0) >= 1, tut = (t.tatGuthaben ?? 0) >= 1; t.ack = t.gelesen = x.seq;
          if (geht) { t.guthaben!--; bewegen(t.k, x, dt, this.welt, this.hoehe, t.team); }
          if (tut) { t.tatGuthaben!--; if (!t.k.luft) this.handeln(t, x); }
          tastenWeiter(x, t.warteschlange[0]!, !geht, !tut);
        }
        // Kam weniger nach, als fehlte (Client mit wenigen Bildern): Nachladen, Heilen und Feuerpause sind trotzdem weitergelaufen, geschossen wird dabei nicht
        if (e && t.tatGuthaben) { if (!e.nutzen && !t.k.luft) for (let n = t.tatGuthaben; n > 0; n--) this.handeln(t, { ...t.absicht, schuss: false } as Eingabe); t.tatGuthaben = 0; }
      }
      const letzte = t.spur[t.spur.length - 1];
      if (!letzte || Math.hypot(letzte.x - t.k.x, letzte.y - t.k.y) > 1.5) { t.spur.push({ x: t.k.x, y: t.k.y }); if (t.spur.length > 60) t.spur.shift(); }
    }
    this.zombieFeld = null;
    this.fuhrparkSchritt(dt);
    const beute: Beute[] = [...this.teilnehmer.values()].map((t) => ({ id: t.id, x: t.k.x, y: t.k.y, z: t.k.z, tempo: Math.hypot(t.k.vx, t.k.vy), lebt: t.leben > 0 && !t.unten /* Umgehauene lassen sie liegen und gehen auf den Rest des Teams */ && !t.draussen && !t.k.luft && t.weg === undefined, spur: t.spur,
      unten: !!t.unten && t.leben > 0 && !t.draussen && t.weg === undefined /* 23.12.: … außer keiner steht in der Nähe (Horde.liegendeFressen) */ }));
    for (const tr of this.horde.schritt(dt, beute)) {
      const t = this.teilnehmer.get(tr.opfer);
      if (!t || t.leben <= 0) continue;
      t.leben = Math.max(0, t.leben - schildAbfangen(t.inv, tr.schaden));
      // Axtmann/Koloss: der Schlag wirft die Figur zurück (12.12.)
      if (tr.stoss && tr.vonX !== undefined && tr.vonY !== undefined) {
        const ax = t.k.x - tr.vonX, ay = t.k.y - tr.vonY!, a = Math.hypot(ax, ay) || 1;
        this.welt.schieben(t.k, (ax / a) * tr.stoss, (ay / a) * tr.stoss, 0.3, t.k.z);
      }
      this.heilenAbbrechen(t);
      this.ereignisse.push(['biss', t.id, tr.von, t.leben]);
      if (t.leben <= 0) this.sterben(t, null);
    }
    this.wuerfeBewegen(1 / TAKT);
    this.raketenBewegen(1 / TAKT);
    this.lagenMerken();
    this.platzen();
    this.verteilt = this.ereignisse.length;
  }

  /** Granaten/Molotows im Flug (19.12.): Wurf mit Taste F, Bogen mit Schwerkraft, prallt an Boden und Wänden ab, zündet nach 2 s */
  /** 19.12.: Anzahl Koloss-Wächter an Truhen (für Proben) */
  waechter = 0;
  /** 19.12. Abend: Platz des Riesen (Boss), null = keiner gesetzt */
  riese: { x: number; y: number } | null = null;
  /** Kisten mit Wächter: Inhalt hat eine Extra-Waffe, Waffen mindestens „Selten“ */
  private bewacht = new Set<number>();
  /** Anzahl der Truhen/Spinde, denen beim Aufbau eine Fernwaffe beigelegt wurde (Messung) */
  truhenWaffen = 0;
  /** gelandete Versorgungsabwürfe (Kisten-Ids): Bots kommen aus 450 m (bewaffnet) bzw. 250 m (ohne Fernwaffe) – Messung abwurfbots.ts */
  private abwurfKisten = new Set<number>();
  private abwurfZahl?: number;
  private wuerfe: { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; von: number; boden: number; molotow: boolean }[] = [];
  /** Brandfelder der Molotows (19.12.): alle 0,5 s Schaden im Umkreis */
  private braende: { x: number; y: number; z: number; t: number; puls: number; von: number }[] = [];
  private nachbrennPuls = 0;
  private wurfNr = 0;
  /** 20.12.: Raketen im Flug (Raketenwerfer) */
  private raketen: { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; von: number }[] = [];
  private raketenBewegen(dt: number) {
    for (let n = this.raketen.length - 1; n >= 0; n--) {
      const r = this.raketen[n];
      let knall = false;
      for (let k = 0; k < 4 && !knall; k++) {
        const d = dt / 4, nx = r.x + r.vx * d, ny = r.y + r.vy * d, nz = r.z + r.vz * d;
        const f = this.welt.strahl(r.x, r.y, nx, ny, nz);
        if (f < 1) { r.x += (nx - r.x) * f; r.y += (ny - r.y) * f; r.z += (nz - r.z) * f; knall = true; break; }
        r.x = nx; r.y = ny; r.z = nz; r.t += d;
        if (r.z <= this.hoehe(r.x, r.y) + 0.05) { r.z = this.hoehe(r.x, r.y) + 0.1; knall = true; break; }
        for (const z of this.horde.zombies) {
          if (z.zustand === Z.TOT || Math.abs(z.x - r.x) > 1 || Math.abs(z.y - r.y) > 1) continue;
          const g = ZOMBIE_ARTEN[z.art ?? 0].groesse ?? 1;
          if (Math.hypot(z.x - r.x, z.y - r.y) < 0.45 + 0.25 * g && r.z > z.z && r.z < z.z + 1.9 * g) { knall = true; break; }
        }
        if (!knall) for (const o of this.teilnehmer.values()) {
          if (o.leben <= 0 || o.draussen || (o.id === r.von && r.t < 0.3)) continue;
          if (Math.hypot(o.k.x - r.x, o.k.y - r.y) < 0.55 && r.z > o.k.z && r.z < o.k.z + 1.8) { knall = true; break; }
        }
      }
      if (!knall && r.t < 4) continue;
      this.raketen.splice(n, 1);
      this.ereignisse.push(['granate', r.id, Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.z * 10) / 10, 1]); // [5] = 1: Rakete
      this.wucht(r, RAKETE_R, 320, 90, 220, 170);
    }
  }
  private werfen(t: Teilnehmer, e: Eingabe) {
    const i = t.inv;
    // was in der Hand liegt; sonst Granate zuerst, dann Molotow (19.12., Taste F)
    const molotow = this.wurfArt(t, e.wurfArt === 1) === 'molotow';
    if (i.heilen > 0 || t.k.fz !== undefined && t.k.fz >= 0 || !verbrauchen(i, molotow ? 'molotow' : 'granate')) return;
    const w = e.blick ?? t.k.blick, boden = t.k.z - this.hoehe(t.k.x, t.k.y) > 1 ? t.k.z : -1e9; // Obergeschoss: Fußboden = eigene Höhe
    const g = { id: ++this.wurfNr, ...wurfStart(t.k.x, t.k.y, t.k.z, w, e.zielS, t.k.vx, t.k.vy), t: ZUENDUNG, von: t.id, boden, molotow };
    this.wuerfe.push(g);
    this.ereignisse.push(['wurf', g.id, t.id, ...[g.x, g.y, g.z, g.vx, g.vy, g.vz].map((q) => Math.round(q * 100) / 100), molotow ? 1 : 0]);
  }
  private wuerfeBewegen(dt: number) {
    for (let n = this.wuerfe.length - 1; n >= 0; n--) {
      const g = this.wuerfe[n];
      let prall = false;
      const boden = (x: number, y: number) => Math.max(this.hoehe(x, y), g.boden);
      const wand = (x0: number, y0: number, x1: number, y1: number, z: number) => { const zu = this.welt.strahl(x0, y0, x1, y1, z) < 1; if (zu) prall = true; return zu; };
      for (let k = 0; k < 2 && !prall; k++) if (wurfSchritt(g, dt / 2, boden, wand)) prall = true; // zwei Unterschritte gegen Durchschlüpfen
      g.t -= dt;
      if (g.molotow && (prall || g.t <= 0)) {
        // Flasche zerspringt: Brandfeld am Boden unter der Aufprallstelle
        this.wuerfe.splice(n, 1);
        const z = boden(g.x, g.y);
        this.braende.push({ x: g.x, y: g.y, z, t: BRAND_DAUER, puls: 0, von: g.von });
        this.ereignisse.push(['brand', g.id, Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, Math.round(z * 10) / 10]);
        this.horde.laerm(g.x, g.y, 40);
      } else if (!g.molotow && g.t <= 0) {
        this.wuerfe.splice(n, 1);
        this.ereignisse.push(['granate', g.id, Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, Math.round(g.z * 10) / 10]);
        this.wucht(g, GRANATE_R, 190, 70, 80, 140);
      }
    }
    // 19.12.: Nachbrennen – wer brennt und gerade nicht im Feuer getroffen wurde, verliert alle 0,5 s 8 Leben (seit die Zombies fliehen,
    // tötete der Molotow sonst kaum noch)
    this.nachbrennPuls -= dt;
    if (this.nachbrennPuls <= 0) {
      this.nachbrennPuls = 0.5;
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT || (z.brenntBis ?? 0) <= this.horde.zeit || this.horde.zeit - (z.brandZeit ?? -9) < 0.45) continue;
        const taeter = this.teilnehmer.get(z.brennVon ?? -1) ?? null;
        if (this.horde.verletzen(z, 8, z.x, z.y, taeter?.id ?? -1) && taeter) taeter.erledigt++;
      }
    }
    for (let n = this.braende.length - 1; n >= 0; n--) {
      const b = this.braende[n];
      b.t -= dt; b.puls -= dt;
      if (b.t <= 0) { this.braende.splice(n, 1); continue; }
      // 19.12.: wer im Feuer (oder knapp davor) steht, flieht nach außen – jeden Takt, nicht nur beim Puls
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT || Math.abs(z.x - b.x) > MOLOTOW_R + 0.6 || Math.abs(z.y - b.y) > MOLOTOW_R + 0.6 || Math.abs(z.z - b.z) > 2) continue;
        if (Math.hypot(z.x - b.x, z.y - b.y) < MOLOTOW_R + 0.6) { z.fliehX = b.x; z.fliehY = b.y; z.fliehBis = this.horde.zeit + 0.5; }
      }
      if (b.puls > 0) continue;
      b.puls = 0.5;
      // je Puls: Zombies 16 (32/s – Schlurfer nach ~2 s tot, Koloss hält es lange aus), Spieler 7; kein Stoß
      const taeter = this.teilnehmer.get(b.von) ?? null;
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT || Math.abs(z.x - b.x) > MOLOTOW_R || Math.abs(z.y - b.y) > MOLOTOW_R || Math.abs(z.z - b.z) > 2) continue;
        if (Math.hypot(z.x - b.x, z.y - b.y) >= MOLOTOW_R) continue;
        z.brenntBis = this.horde.zeit + 2; z.brennVon = b.von; z.brandZeit = this.horde.zeit; // brennt nach dem Verlassen des Feuers noch 2 s (Nachbrennen unten)
        if (this.horde.verletzen(z, 16, z.x, z.y, taeter?.id ?? -1) && taeter) taeter.erledigt++;
      }
      for (const o of this.teilnehmer.values()) {
        if (o.leben <= 0 || o.draussen || this.warte > 0 || Math.abs(o.k.z - b.z) > 2 || Math.hypot(o.k.x - b.x, o.k.y - b.y) >= MOLOTOW_R) continue;
        o.leben = Math.max(0, o.leben - schildAbfangen(o.inv, 7)); this.angegriffen(o, taeter);
        this.ereignisse.push(['treffer', 's', o.id, taeter?.id ?? -1, Math.round(o.k.x * 10) / 10, Math.round(o.k.y * 10) / 10, Math.round((o.k.z + 1.1) * 10) / 10, this.totBit(o), 0, 7]);
        if (o.leben <= 0) this.sterben(o, taeter && taeter !== o ? taeter : null);
      }
    }
  }

  /** Bläher platzen (13.12.): Schaden im Umkreis PLATZ_R für Zombies (PLATZ_Z), Spieler (PLATZ_S) und Autos, linear zur Mitte;
   *  ein Bläher im Umkreis platzt mit (Kette, höchstens 20 je Takt) */
  private platzen() {
    // 19.12. Abend: Koloss-Beute – eine Waffe (mindestens Ungewöhnlich, eher besser), Munition dafür, halb so oft eine Granate;
    // im Kreis um den Leichnam, damit es nicht in ihm verschwindet
    for (let n = 0; n < 6 && this.horde.gefallen.length; n++) {
      const g = this.horde.gefallen.shift()!;
      if (g.art === 'riese') {
        // Riese: legendäre Waffe (Sturm/Gewehr/Schrot/MP), eine zweite mindestens epische, Munition für beide, zwei Granaten,
        // ein Molotow, ein Verbandskasten – im weiten Kreis um den Leichnam, dazu Ereignis wie beim Koloss (Säule + Funken)
        const wa = (['sturm', 'gewehr', 'schrot', 'mp'] as Art[]), a1 = wa[Math.floor(this.zufall() * 4)];
        const a2 = wa.filter((a) => a !== a1)[Math.floor(this.zufall() * 3)];
        const w1: Ding = { id: 0, art: a1, n: 1, x: 0, y: 0, z: 0, stufe: MAX_STUFE }, w2: Ding = { id: 0, art: a2, n: 1, x: 0, y: 0, z: 0, stufe: MAX_STUFE - (this.zufall() < 0.35 ? 0 : 1) };
        const teile: Ding[] = [w1, w2, { id: 0, art: DINGE[a1].waffe!.muni as Art, n: 30, x: 0, y: 0, z: 0 }, { id: 0, art: DINGE[a2].waffe!.muni as Art, n: 20, x: 0, y: 0, z: 0 },
          { id: 0, art: 'granate', n: 2, x: 0, y: 0, z: 0 }, { id: 0, art: 'molotow', n: 1, x: 0, y: 0, z: 0 }];
        teile.push({ id: 0, art: 'medkit', n: 1, x: 0, y: 0, z: 0 });
        teile.forEach((d, i) => {
          const w = (i / teile.length) * Math.PI * 2 + this.zufall(), r = 1.6;
          let x = g.x + Math.sin(w) * r, y = g.y + Math.cos(w) * r;
          if (this.welt.strahl(g.x, g.y, x, y, g.z + 0.5) < 1) { x = g.x; y = g.y; }
          Object.assign(d, { x, y, z: Math.max(this.hoehe(x, y), g.z) });
          this.dingDazu(d);
        });
        this.ereignisse.push(['kolossBeute', Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, Math.round(g.z * 10) / 10, MAX_STUFE]);
        this.ereignisse.push(['riesefaellt', Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, g.von]);
        continue;
      }
      if (g.art === 'polizist') {
        // Polizist: Pistolenmunition, ein Drittel der Fälle eine Dienstwaffe (Pistole/Revolver/Schrot, normale Stufe)
        const teile: Ding[] = [{ id: 0, art: 'muni_p', n: 10 + Math.floor(this.zufall() * 9), x: 0, y: 0, z: 0 }];
        teile.push({ id: 0, art: 'weste', n: 1, x: 0, y: 0, z: 0 }); // 20.12.: seine Schutzweste (ohne Zufall, die Raumfolge bleibt)
        if (this.zufall() < 0.35) { const wa = (['pistole', 'revolver', 'schrot'] as Art[])[Math.floor(this.zufall() * 3)]; const d: Ding = { id: 0, art: wa, n: 1, x: 0, y: 0, z: 0 }; stufeGeben(d, this.zufall, 0); teile.unshift(d); }
        teile.forEach((d, i) => {
          const w = (i / teile.length) * Math.PI * 2 + this.zufall(), r = 0.8;
          let x = g.x + Math.sin(w) * r, y = g.y + Math.cos(w) * r;
          if (this.welt.strahl(g.x, g.y, x, y, g.z + 0.5) < 1) { x = g.x; y = g.y; }
          Object.assign(d, { x, y, z: Math.max(this.hoehe(x, y), g.z) });
          this.dingDazu(d);
        });
        continue;
      }
      const waffen: Art[] = ['sturm', 'mp', 'schrot', 'gewehr', 'revolver'];
      const art = waffen[Math.floor(this.zufall() * waffen.length)];
      const teile: Ding[] = [{ id: 0, art, n: 1, x: 0, y: 0, z: 0 }, { id: 0, art: DINGE[art].waffe!.muni as Art, n: 12, x: 0, y: 0, z: 0 }];
      if (this.zufall() < 0.5) teile.push({ id: 0, art: 'granate', n: 1, x: 0, y: 0, z: 0 });
      stufeGeben(teile[0], this.zufall, 1);
      teile.forEach((d, i) => {
        const w = (i / teile.length) * Math.PI * 2 + this.zufall(), r = 1.1;
        let x = g.x + Math.sin(w) * r, y = g.y + Math.cos(w) * r;
        if (this.welt.strahl(g.x, g.y, x, y, g.z + 0.5) < 1) { x = g.x; y = g.y; } // Wand dazwischen: auf den Leichnam
        Object.assign(d, { x, y, z: Math.max(this.hoehe(x, y), g.z) });
        this.dingDazu(d);
      });
      this.ereignisse.push(['kolossBeute', Math.round(g.x * 10) / 10, Math.round(g.y * 10) / 10, Math.round(g.z * 10) / 10, teile[0].stufe ?? 0]);
    }
    // 19.12. Abend: Stampfer des Riesen (Schaden rechnet die Horde, hier nur das Bild/den Klang für alle)
    for (const s of this.horde.stampfer.splice(0)) this.ereignisse.push(['stampf', Math.round(s.x * 10) / 10, Math.round(s.y * 10) / 10, Math.round(s.z * 10) / 10]);
    const r1 = (v: number) => Math.round(v * 10) / 10;
    for (const k of this.horde.geworfen.splice(0)) this.ereignisse.push(['brocken', r1(k.x0), r1(k.y0), r1(k.z0), r1(k.x1), r1(k.y1), r1(k.z1), Math.round(k.T * 100) / 100]);
    for (const e of this.horde.einschlaege.splice(0)) this.ereignisse.push(['einschlag', r1(e.x), r1(e.y), r1(e.z)]);
    for (let n = 0; n < 20 && this.horde.platzer.length; n++) {
      const p = this.horde.platzer.shift()!;
      this.ereignisse.push(['platzt', Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10]);
      this.wucht(p, PLATZ_R, PLATZ_Z, PLATZ_S, 60, 60);
    }
  }

  /** Flächenschaden (Bläher 13.12., Granate 19.12.): Zombies sz, Spieler ss, Autos auto – linear zur Mitte, Stoß nach außen, Lärm */
  private wucht(p: { x: number; y: number; z: number; von: number }, R: number, sz: number, ss: number, auto: number, laerm: number) {
    {
      const taeter = p.von >= 0 ? this.teilnehmer.get(p.von) ?? null : null;
      for (const z of this.horde.zombies) {
        if (z.zustand === Z.TOT || Math.abs(z.x - p.x) > R || Math.abs(z.y - p.y) > R || Math.abs(z.z - p.z) > 3) continue;
        const d = Math.hypot(z.x - p.x, z.y - p.y); if (d >= R) continue;
        const tot = this.horde.verletzen(z, sz * (1 - d / R), p.x, p.y, taeter?.id ?? -1);
        if (tot && taeter) taeter.erledigt++;
        const a = d || 1, w = (1 - d / R) * 1.6 * (1 - artVon(z).stossFest);
        if (!tot && w > 0.05) { this.welt.schieben(z, ((z.x - p.x) / a) * w, ((z.y - p.y) / a) * w, 0.3, z.z); z.vx = 0; z.vy = 0; z.angriff = Math.max(z.angriff, 1.0); }
      }
      for (const o of this.teilnehmer.values()) {
        if (o.leben <= 0 || o.draussen || Math.abs(o.k.z - p.z) > 3 || this.warte > 0) continue;
        const d = Math.hypot(o.k.x - p.x, o.k.y - p.y); if (d >= R) continue;
        o.leben = Math.max(0, o.leben - schildAbfangen(o.inv, ss * (1 - d / R)));
        this.heilenAbbrechen(o); this.angegriffen(o, taeter);
        this.ereignisse.push(['treffer', 's', o.id, taeter?.id ?? -1, Math.round(o.k.x * 10) / 10, Math.round(o.k.y * 10) / 10, Math.round((o.k.z + 1.1) * 10) / 10, this.totBit(o), 0]);
        if (o.leben <= 0) this.sterben(o, taeter && taeter !== o ? taeter : null);
      }
      for (const g of this.fuhrpark) {
        if (g.wrack) continue;
        const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < R) this.autoSchaden(g, auto * (1 - d / R), p.von);
      }
      this.horde.laerm(p.x, p.y, laerm);
    }
  }

  zombieZeilen(id: number): ZombieZeile[] {
    const t = this.zombieMitte(id);
    return t ? this.horde.zeilenUm(t.k.x, t.k.y) : [];
  }
  /** 23.12.: dasselbe für den Server, nur das Geänderte seit der letzten Meldung an diese Verbindung (Horde.zeilenNeu) */
  zombieNeues(id: number, g: ZombieGedaechtnis): ZombieNeues {
    const t = this.zombieMitte(id);
    return this.horde.zeilenNeu(t ? t.k.x : Infinity, t ? t.k.y : Infinity, g, this.tick);
  }
  private zombieMitte(id: number) {
    let t = this.teilnehmer.get(id);
    // 21.12.: wer tot oder raus ist, sieht einem Teamkollegen zu – dann die Zombies um ihn (vorher um die eigene Leiche; gleiche Wahl wie im Client)
    if (t && (t.leben <= 0 || t.draussen)) { const lebt = [...this.teilnehmer.values()].filter((o) => o.leben > 0 && !o.draussen); t = lebt.find((o) => o.team === t!.team) ?? lebt[0] ?? t; }
    return t;
  }

  steckbriefe(): Steckbrief[] {
    return [...this.teilnehmer.values()].map(({ id, name, skin, team, bot, kills }) => ({ id, name, skin, team, bot, kills: kills ?? 0 }));
  }

  zeilen(): SpielerZeile[] {
    // 23.12.: Lage auf 0,1 mm, Tempo auf 1 mm/s – die Vorhersage rechnet daraus wenige Takte nach und merkt es nicht; halb so viele Zeichen
    const r4 = (v: number) => Math.round(v * 1e4) / 1e4, r3 = (v: number) => Math.round(v * 1e3) / 1e3;
    return [...this.teilnehmer.values()].map((t) => {
      const a = t.absicht as Eingabe;
      const bits = (t.k.amBoden ? BIT.BODEN : 0) | (a.zielen ? BIT.ZIELT : 0) | (t.inv.heilen > 0 ? BIT.HEILT : 0) | (t.inv.laden > 0 ? BIT.LAEDT : 0)
        | (t.leben <= 0 ? BIT.TOT : 0) | (t.unten ? BIT.UNTEN : 0) | (t.draussen ? BIT.RAUS : 0) | (t.k.luft === 4 ? BIT.FLUG : t.k.luft === 1 ? BIT.FALL : t.k.luft === 2 ? BIT.GLEIT : t.k.luft === 3 ? BIT.FALL | BIT.GLEIT : 0) | (artNr(artInHand(t.inv)) << 8) | ((t.inv.schild ?? 0) > 0 ? BIT.WESTE : 0)
        | (artNr(rueckenWaffe(t.inv)?.art ?? 'faust') << 17); // 20.12.: Rückenwaffe
      const st = inHand(t.inv)?.stufe ?? (t.inv.aktiv ? 0 : t.inv.nahStufe);
      const z: SpielerZeile = [t.id, r4(t.k.x), r4(t.k.y), r4(t.k.z), r4(t.k.blick), r3(t.k.vx), r3(t.k.vy), r3(t.k.vz), bits, Math.ceil(t.leben)];
      const sch = t.unten ? Math.round((t.unten.hilfe / HILFE_SEK) * 100) : Math.ceil(t.inv.schild ?? 0);
      const ru = t.k.rutsch ?? 0;
      if (st || sch || ru) z.push(st); // 20.12.: Stufe der Waffe in der Hand (andere sehen sie eingefärbt)
      if (sch || ru) z.push(sch); // 20.12.: Schild für die Teamleiste
      if (ru) z.push(ru); // 22.12.: Rutschen – 13. Feld, damit die Vorhersage genau weiterrechnet und andere es sehen
      return z;
    });
  }
}

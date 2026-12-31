/**
 * Ein Rennen in der Probe: Karts, Item-Würfel, Startampel, Zielankunft.
 *
 * Läuft komplett auf dem Gerät (erster Schnitt, ohne Netz). Die Bühne ruft
 * `rennenSchritt` mit festem Takt; alles hier ist reine Logik ohne three,
 * damit Startampel, Würfel und Zusammenstöße geprüft werden können.
 *
 * Seit dem zweiten Schnitt (06.12.2026) dazu:
 * - **Raketenstart:** Wer den Drift-Knopf in der letzten Ampelsekunde drückt, schießt los. Wer zu früh drückt, würgt ab.
 * - **Windschatten:** Wer dicht hinter einem anderen fährt, lädt einen kleinen Schub.
 *
 * Mit Strecke 2.0 dazu: Hindernisse im festen Takt (`hindernisse.ts`) treffen
 * hier; Bots nehmen teils die Abkürzung und weichen dem Fallgitter aus.
 *
 * Schnitt 4: die acht Items (`items.ts`) mit Platz-Tabelle, Roulette und
 * Geschossen; Bots setzen sie mit Absicht ein.
 */

import { botWahl, fahrwerte, STANDARD_WAHL, type Teilwahl } from './baukasten';
import { type Aufnahme, aufnehmen, type Geistspur, neueAufnahme } from './geist';
import { fassStapel, hindernisStand, trifft } from './hindernisse';
import { type Geschoss, type Item, type Itemstand, botItemWahl, itemGeben, itemsSchritt, kreiselWerfen, leererItemstand, zuenden as itemZuenden } from './items';
import { BOT_STIL, type BotStufe, type Eingabe, KART_HALB, KART_MASS, type Kart, botEingabe, fahrLage, rangfolge, schritt, startKart, winkelDiff } from './physik';
import { type Strecke, abtastungBei, ortAufWeg, wegAbstand } from './strecke';

export type { Item } from './items';

export interface Fahrer extends Itemstand {
  name: string;
  farbe: string;
  /** Spind-Skin als Figur (`basis`, `eisvogel`, …) — bestimmt Hut und Schal des Fahrers. */
  figur: string;
  bot: boolean;
  /**
   * Karosserie, Reifen und Gleiter aus dem Baukasten (baukasten.ts) — fürs Bild.
   * Wie sie fahren, steht schon in `kart.werte`; Bots tragen Teile nur fürs Auge.
   */
  teile: Teilwahl;
  /** Eigene Linie neben der Mitte (Bots). */
  linie: number;
  /** Wie stark der Bot fährt (`BOT_STIL` in physik.ts). Menschen fahren im Ziel als „mittel“ aus. */
  stufe: BotStufe;
  kart: Kart;
  /** Wann in der Ampelphase der Drift-Knopf zuerst gedrückt wurde (Rennzeit, negativ), sonst null. */
  startDruck: number | null;
  /** Restzeit, in der das Kart nach einem Frühstart stottert und nicht anfährt. */
  stotter: number;
  /** Geladener Windschatten in Sekunden. */
  windschatten: number;
  /** Ein kurzes Wort für die Anzeige („Raketenstart!") und wie lange es noch steht. */
  ansage: string;
  ansageUhr: number;
  /** Nimmt dieser Bot die Abkürzung? */
  abkuerzung: boolean;
  /** Nach einem Treffer kurz unverwundbar, sonst trifft dasselbe Hindernis jedes Bild. */
  trefferPause: number;
  /**
   * Fährt auf einem anderen Gerät (online): Sein Stand kommt über den Funk
   * (funk.ts), hier wird für ihn nichts gerechnet — kein Lenken, kein
   * Treffer, kein Item. Ob ihn etwas trifft, entscheidet sein eigenes Gerät.
   */
  fern: boolean;
  /**
   * Wie lange (Sekunden) das Kart schon gegen die Fahrtrichtung fährt. Ab einer Sekunde zeigt die
   * Anzeige „Falsche Richtung" (Robin, 07.12.: nach einem Dreher merkt man es sonst erst am Platz).
   */
  falschUhr: number;
  /** Hält der Mensch gerade „Zurückblicken"? Die Kamera dieses Fahrers schaut dann nach hinten. */
  blickZurueck: boolean;
}

export interface Wuerfel {
  x: number;
  y: number;
  z: number;
  /** Sekunden, bis der Würfel nach dem Einsammeln wieder da ist. */
  weg: number;
}

export interface Rennen {
  strecke: Strecke;
  fahrer: Fahrer[];
  wuerfel: Wuerfel[];
  /** Fliegende und liegende Items (Schneebälle, Ölflecken, Quallen, Wolken). */
  geschosse: Geschoss[];
  /** Sekunden seit dem Ampelstart; vor dem Start negativ (Countdown). */
  zeit: number;
  /** Das eigene Kart. */
  ich: number;
  /** Online: der Anschluss ans Netz (funk.ts). Ohne ihn fährt das Rennen allein auf dem Gerät. */
  netz?: Netzanschluss;
  /**
   * BroRemote: mehrere Menschen an EINEM Gerät (Fernseher), je Fahrerindex eine eigene
   * Eingabe von ihrem Handy. Ohne die Tabelle bekommt jeder Mensch die eine `eingabe`
   * aus `rennenSchritt` — so bleiben Allein und Online unverändert.
   */
  eingaben?: (Handeingabe | undefined)[];
  /** Zeitfahren: die eigene Fahrt, zehnmal je Sekunde aufgenommen (geist.ts). */
  aufnahme?: Aufnahme;
  /** Zeitfahren: der Geist der Bestzeit, der durchsichtig mitfährt. */
  geist?: Geistspur;
}

/** Eingabe eines Menschen am geteilten Bildschirm; `zuenden` ist eine Flanke und wird nach dem Takt gelöscht. */
export interface Handeingabe {
  eingabe: Eingabe;
  zuenden: boolean;
  /** Hupen: Flanke wie `zuenden` (hupe.ts). */
  hupen?: boolean;
}

/**
 * Was das Rennen vom Netz braucht. Drei Haken statt einer eigenen
 * Online-Fassung von `rennenSchritt`: Die Regeln sollen allein und online
 * dieselben bleiben.
 */
export interface Netzanschluss {
  /** Vor jedem Takt: die fremden Karts auf ihren gefunkten Stand setzen. */
  vorher(r: Rennen): void;
  /** Nach jedem Takt: funken, Ziele melden. */
  nachher(r: Rennen): void;
  /** Ein Kart, das dieses Gerät fährt, hat ein Item gezündet (oder einen Ball aus dem Dreier geworfen). */
  gezuendet(r: Rennen, i: number, item: Item | 'kreisel', rueck: boolean): void;
  /** Fortschritt eines Karts für den Platz, aus dessen eigenem Funk (siehe `rangfolge` in physik.ts). */
  rangStand?(r: Rennen, i: number): { weg: number; ziel: number | null };
  /** Ein Kart dieses Geräts hat gehupt (hupe.ts): Die anderen sollen es hören. */
  gehupt?(r: Rennen, i: number): void;
  /** Die Möwe hat hier einem Kart dieses Geräts das Item geklaut; der Dieb fährt woanders (items.ts `beuteGeben`). */
  geklaut?(r: Rennen, dieb: number, item: Item, vorrat: number): void;
}

/**
 * Sekunden Ampel vor dem Start: 5-4-3-2-1-Los (Robin, 09.12.2026). Seit der
 * Wahlphase steht vor dem Rennen kein Startblatt mehr, man kommt direkt aus der
 * Teilewahl auf die Strecke — mit drei Sekunden war man noch beim Umgreifen.
 */
export const COUNTDOWN = 5;
const WUERFEL_PAUSE = 3;
/** Raketenstart: Drücken in diesem Fenster vor dem Start (Sekunden Rennzeit). Früher = abgewürgt. */
export const START_FENSTER: readonly [number, number] = [-0.8, -0.05];
const START_SCHUB = 1.1;
const STOTTERN = 0.9;
/**
 * Windschatten (überarbeitet 08.12.2026 nach Robins und Niklas' Probefahrt: „ein bisschen weird, wann und wie genau“).
 * Bisher galt ein Kegel von ±0,22 rad um die eigene Fahrtrichtung: 3 m hinter dem Vordermann waren das ±0,7 m — wer
 * dicht auffuhr, flog bei jedem Lenkzucken heraus, und die Ladung sah man nicht. Jetzt ein Streifen hinter dem
 * Vordermann (längs 2–13 m, quer ±1,7 m, zum Halten ±2,4 m), der Vordermann muss in dieselbe Richtung fahren und auf
 * derselben Höhe sein (Heuboden über der Remise). Beim Laden laufen schon leichte Tempolinien (Karts.tsx), voll
 * geladen gibt es Schub. Kurz herausrutschen kostet nur etwas Ladung, statt alles zu löschen.
 */
const WIND_WEIT = 13;
const WIND_NAH = 2;
const WIND_BREIT = 1.7;
const WIND_HALTEN = 2.4;
export const WIND_VOLL = 1.2;
const WIND_SCHUB = 1;

/** Fester Zufall für die Probe — dieselbe Aufstellung bei jedem Öffnen. */
function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Skins, die Bots tragen, reihum: die beiden Kauf-Bros, nie der Standard-Bro.
 * Mit dem startet jeder Mensch, und daran erkennt man ihn (wie am Kartentisch,
 * #703). Bis zum 07.12.2026 standen hier die alten Figuren (Robin, Tom, …);
 * die gibt es als Skin nicht mehr („lös das mit den Bots“). Zwei Bots in
 * derselben Figur unterscheiden Kartfarbe und Name.
 */
export const BOT_FIGUREN = ['lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'] as const;

const BOTS = [
  { name: 'Kalle', farbe: '#d9342b', linie: -2, start: -0.4, abkuerzung: true },
  { name: 'Fiete', farbe: '#2f6fd0', linie: 1.6, start: null, abkuerzung: false },
  { name: 'Ida', farbe: '#8e44c9', linie: -0.4, start: -0.3, abkuerzung: true },
];

/** Bot-Stärke einer Runde gegen Bots: alle gleich, oder „gemischt“ — je ein leichter, mittlerer und schwerer (Robin). */
export type BotWahl = BotStufe | 'gemischt';
const GEMISCHT: readonly BotStufe[] = ['leicht', 'mittel', 'schwer'];

/**
 * Online ist die Stärke nicht wählbar, sondern je Bot zufällig (Robin, 09.12.2026: „wir wissen gar nicht, wie viele
 * Bots wir haben … ruhig zufällig verteilt“). Jedes Gerät muss dieselbe Stärke rechnen — wer die Bots fährt, kann
 * wechseln —, also kein Math.random, sondern ein Wurf aus Strecke, Sitz und Name, gleich auf allen Geräten.
 */
export function zufallsStufe(strecke: string, sitz: number, name: string): BotStufe {
  let h = 2166136261;
  for (const c of `${strecke}|${sitz}|${name}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return GEMISCHT[(h >>> 0) % 3]!;
}

function neuerFahrer(name: string, farbe: string, figur: string, bot: boolean, linie: number, kart: Kart, teile: Teilwahl = STANDARD_WAHL): Fahrer {
  return {
    name,
    farbe,
    figur,
    bot,
    teile,
    linie,
    kart,
    ...leererItemstand(),
    startDruck: null,
    stotter: 0,
    windschatten: 0,
    ansage: '',
    ansageUhr: 0,
    abkuerzung: false,
    stufe: 'mittel',
    trefferPause: 0,
    falschUhr: 0,
    blickZurueck: false,
    fern: false,
  };
}

/**
 * Verteilt die Skins: Der Spieler trägt seinen, die Bots die übrigen der
 * Reihe nach. Auch nachträglich aufrufbar, solange die Ampel steht — der
 * eigene Skin kommt übers Netz und kann nach dem Aufbau eintreffen.
 */
function wuerfelAufbauen(strecke: Strecke): Wuerfel[] {
  const wuerfel: Wuerfel[] = [];
  for (const s of strecke.wuerfel) {
    // Vier Würfel quer über die Fahrbahn, nach der Breite an dieser Stelle verteilt.
    const halb = abtastungBei(strecke, s).halb;
    for (const t of [-0.62, -0.21, 0.21, 0.62]) {
      const o = ortAufWeg(strecke, s, t * halb);
      wuerfel.push({ x: o.x, y: o.y + 1.1, z: o.z, weg: 0 });
    }
  }
  return wuerfel;
}

export function figurenVerteilen(r: Rennen, figur: string): void {
  let n = 0;
  r.fahrer.forEach((f, i) => {
    f.figur = i === r.ich ? figur : BOT_FIGUREN[n++ % BOT_FIGUREN.length]!;
  });
}

/** Ein neues Rennen: der Spieler startet hinten (Platz 4), damit man sich nach vorn fahren muss. */
export function neuesRennen(strecke: Strecke, name = 'Du', farbe = '#3d9a4a', autopilot = false, figur = 'basis', teile: Teilwahl = STANDARD_WAHL, bots: BotWahl = 'gemischt'): Rennen {
  const fahrer: Fahrer[] = BOTS.map((b, i) => {
    const stufe = bots === 'gemischt' ? GEMISCHT[i % 3]! : bots;
    const f = neuerFahrer(b.name, b.farbe, 'basis', true, b.linie, startKart(strecke, i, BOT_STIL[stufe].motor), botWahl(i));
    f.stufe = stufe;
    // Bots starten verschieden gut — ein fester Plan, damit die Probe bei jedem Öffnen gleich läuft.
    f.startDruck = b.start;
    f.abkuerzung = b.abkuerzung;
    return f;
  });
  const ich = neuerFahrer(name, farbe, figur, autopilot, 0.8, startKart(strecke, BOTS.length, 1, fahrwerte(teile)), teile);
  if (autopilot) ich.startDruck = -0.3;
  fahrer.push(ich);
  const r: Rennen = { strecke, fahrer, wuerfel: wuerfelAufbauen(strecke), geschosse: [], zeit: -COUNTDOWN, ich: fahrer.length - 1 };
  figurenVerteilen(r, figur);
  return r;
}

/**
 * Bot-Stärke nachträglich, solange die Ampel noch nicht auf Los steht: Sie wird in der Wahlphase gewählt, während
 * die Bühne schon lädt — ein neues Rennen hieße, alles noch einmal zu laden. Dieselbe Zuteilung wie `neuesRennen`.
 */
export function botStaerkeSetzen(r: Rennen, bots: BotWahl): void {
  if (r.zeit >= 0) return;
  let n = 0;
  for (const f of r.fahrer) {
    if (!f.bot || n >= BOTS.length) continue;
    const stufe = bots === 'gemischt' ? GEMISCHT[n % 3]! : bots;
    f.stufe = stufe;
    f.kart.motor = BOT_STIL[stufe].motor;
    n += 1;
  }
}

/**
 * Zeitfahren (09.12.2026): allein auf der Strecke, ohne Würfel und Bots, gegen die Uhr und den eigenen Geist.
 * Das Kart steht auf dem vordersten Startplatz.
 */
export function zeitfahrRennen(strecke: Strecke, name = 'Du', farbe = '#3d9a4a', autopilot = false, figur = 'basis', teile: Teilwahl = STANDARD_WAHL, geist: Geistspur | null = null): Rennen {
  const ich = neuerFahrer(name, farbe, figur, autopilot, 0.8, startKart(strecke, 0, 1, fahrwerte(teile)), teile);
  if (autopilot) ich.startDruck = -0.3;
  const r: Rennen = { strecke, fahrer: [ich], wuerfel: [], geschosse: [], zeit: -COUNTDOWN, ich: 0, aufnahme: neueAufnahme() };
  if (geist) r.geist = geist;
  figurenVerteilen(r, figur);
  return r;
}

function ansagen(f: Fahrer, text: string): void {
  f.ansage = text;
  f.ansageUhr = 1.4;
}

/**
 * Schiebt das Kart nach einem Treffer aus allem Stehenden heraus (Fässerstapel, geparkte Sperre). Robin
 * (07.12.): In Fässer gefahren, Dreher, nach der Trefferpause steckte man noch drin, nächster Dreher — immer
 * wieder, und rückwärts kam man auch nicht weg. Der Stapel schob gar nicht, die Sperre nur 1,6 zurück, was
 * von der Seite oder schräg nicht reichte. Jetzt auf dem kürzesten Weg hinaus, bis es nicht mehr trifft.
 */
function herausschieben(r: Rennen, k: Kart, h: Rennen['strecke']['hindernisse'][number]): void {
  const L = r.strecke.laenge;
  const umlauf = (d: number) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);
  for (let n = 0; n < 6; n += 1) {
    const st = hindernisStand(h, r.strecke, r.zeit);
    const fl = fahrLage(r.strecke, k, k.x, k.z);
    if (!trifft(h, st, r.strecke, fl.s, fl.lage.quer, k.y)) return;
    let ds = 0;
    let dq = 0;
    if (h.plan.art === 'fass') {
      // Nur der feste Stapel; ein rollendes Fass rollt von selbst weiter.
      const p = fassStapel(h, r.strecke);
      const a = umlauf(fl.s - p.s);
      const b = fl.lage.quer - p.q;
      const d = Math.hypot(a, b);
      if (d > p.r + 0.6) return;
      const weg = p.r + 0.9 - d;
      ds = d > 0.01 ? (a / d) * weg : -weg;
      dq = d > 0.01 ? (b / d) * weg : 0;
    } else if (h.plan.art === 'parkt') {
      const a = umlauf(fl.s - st.s);
      const b = fl.lage.quer - st.q;
      const tiefS = st.laengs + 0.7 - Math.abs(a);
      const tiefQ = st.quer + 0.7 - Math.abs(b);
      if (tiefS <= tiefQ) ds = (a >= 0 ? 1 : -1) * (tiefS + 0.3);
      else dq = (b >= 0 ? 1 : -1) * (tiefQ + 0.3);
    } else return;
    // Rechts = Normale (−tz, tx), wie in lageAusProbe.
    k.x += fl.lage.tx * ds - fl.lage.tz * dq;
    k.z += fl.lage.tz * ds + fl.lage.tx * dq;
  }
}

/** Ein Platz am Online-Tisch, so wie der Bildschirm ihn aus der Sitzliste kennt. */
export interface Startplatz {
  name: string;
  farbe: string;
  figur: string;
  bot: boolean;
  /** Die Teilewahl des Sitzes, wie sie mit „bereit“ beim Server ankam; Bots und Säumige fahren den Standard. */
  teile?: Teilwahl;
}

/**
 * Ein Online-Rennen: Jeder Sitz bekommt sein Kart in der Startaufstellung
 * nach Sitznummer, `ich` ist der eigene Sitz. Wer fern fährt, setzt erst der
 * Netzanschluss (funk.ts) — er weiß, wer gerade die Bots fährt.
 */
export function onlineRennen(strecke: Strecke, plaetze: readonly Startplatz[], ich: number): Rennen {
  let botNr = 0;
  const fahrer = plaetze.map((p, i) => {
    // Bots nach festem Plan je Sitz: Linie, Motor, Startdruck und Abkürzung wie in der Probe, reihum.
    const b = BOTS[i % BOTS.length]!;
    // Bots tragen reihum die Bot-Figuren, egal was der Sitz meldet (ein Bot hat keinen Skin, er käme als Standard-Bro).
    const figur = p.bot ? BOT_FIGUREN[botNr++ % BOT_FIGUREN.length]! : p.figur;
    // Bots: Teile nur fürs Auge, ihre Fahrwerte bleiben neutral (botWahl in baukasten.ts).
    const teile = p.bot ? botWahl(i) : (p.teile ?? STANDARD_WAHL);
    const stufe = zufallsStufe(strecke.plan.kennung, i, p.name);
    const f = neuerFahrer(p.name, p.farbe, figur, p.bot, p.bot ? b.linie + (i >= BOTS.length ? 0.8 : 0) : 0.8, startKart(strecke, i, p.bot ? BOT_STIL[stufe].motor : 1, p.bot ? undefined : fahrwerte(teile)), teile);
    if (p.bot) {
      f.stufe = stufe;
      f.startDruck = b.start;
      f.abkuerzung = b.abkuerzung;
    }
    return f;
  });
  return { strecke, fahrer, wuerfel: wuerfelAufbauen(strecke), geschosse: [], zeit: -COUNTDOWN, ich };
}

/**
 * Online kommt die Teilewahl erst mit „bereit“, die Bühne steht da schon (sie lädt während der Wahlphase):
 * Die Wahl wird darum nachträglich eingesetzt, solange die Ampel noch nicht auf Los steht. Bots behalten
 * neutrale Fahrwerte (siehe `botWahl`).
 */
export function teileSetzen(r: Rennen, i: number, wahl: Teilwahl): void {
  const f = r.fahrer[i];
  if (!f || r.zeit >= 0) return;
  f.teile = wahl;
  f.kart.werte = f.bot ? f.kart.werte : fahrwerte(wahl);
}

/** Ein Takt. `eingabe` ist die des Spielers; `zuenden` = Item-Knopf in diesem Takt gedrückt. */
/**
 * Rempeln (Robin, 09.12.2026: „Kollision … wir entscheiden uns für eins“): Berühren sich zwei Karts, drücken sie
 * einander seitlich weg. Wer schneller ist, Turbo hat oder schwerer ist, schiebt mehr und wird weniger geschoben.
 * Kein Dreher, und niemand verliert Tempo — gerempelt wird quer, nicht gebremst.
 *
 * Online fährt jedes Gerät sein eigenes Kart (funk.ts), also rechnet jedes Gerät den Rempler nur für die Karts, die
 * es selbst fährt: sein eigenes und (als Gastgeber) die Bots. Ein fernes Kart wird hier nie verschoben; sein Gerät
 * sieht denselben Kontakt und schiebt es dort. So kommt der Stoß ohne Funk-Umweg sofort an, und keiner rechnet
 * zweimal an einem Kart.
 */
/** Abstand der Kartmitten, ab dem sie sich berühren (zwei halbe Breiten plus etwas Länge, weil sie schräg kommen). */
const REMPEL_ABSTAND = KART_HALB * 2.5;
/** Höhenunterschied, ab dem zwei Karts aneinander vorbei (über- oder untereinander) fahren. */
const REMPEL_HOEHE = 1;
/** Seitlicher Stoß bei gleich starken Karts (m/s); der Stärkere gibt bis zum Doppelten ab. */
const REMPEL_STOSS = 7;
/** So lange zählt ein neuer Kontakt nicht als neuer Stoß (s) — sonst stieße ein Kart, das dranbleibt, in jedem Bild. */
const REMPEL_PAUSE = 0.25;

function wucht(k: Kart): number {
  return (3 + Math.max(0, k.tempo)) * (k.boost > 0 ? 1.6 : 1) * k.werte.gewicht;
}

function rempeln(r: Rennen): void {
  const n = r.fahrer.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const a = r.fahrer[i]!;
      const b = r.fahrer[j]!;
      if (a.fern && b.fern) continue;
      const ka = a.kart;
      const kb = b.kart;
      if (ka.rettung > 0 || kb.rettung > 0 || ka.kanone >= 0 || kb.kanone >= 0) continue;
      if (Math.abs(ka.y - kb.y) > REMPEL_HOEHE) continue;
      const dx = kb.x - ka.x;
      const dz = kb.z - ka.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= REMPEL_ABSTAND * REMPEL_ABSTAND || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const nz = dz / d;
      const ueber = REMPEL_ABSTAND - d;
      const wa = wucht(ka);
      const wb = wucht(kb);
      // Anteil, den jedes Kart nachgibt: Der Schwächere weicht mehr.
      const anteilA = wb / (wa + wb);
      const anteilB = wa / (wa + wb);
      const neu = ka.rempelUhr > REMPEL_PAUSE && kb.rempelUhr > REMPEL_PAUSE;
      const schieben = (k: Kart, richtung: number, anteil: number): void => {
        // Auseinander, damit sie nicht ineinander stecken bleiben.
        k.x += nx * richtung * ueber * anteil;
        k.z += nz * richtung * ueber * anteil;
        if (!neu) return;
        // Der Stoß geht quer zur eigenen Fahrt: Auch wer von hinten getroffen wird, rutscht zur Seite statt nach
        // vorn (ein Schubs nach vorn wäre ein Geschenk für den, der vorne fährt).
        const qx = -Math.sin(k.fahrt);
        const qz = Math.cos(k.fahrt);
        const seit = (nx * qx + nz * qz) * richtung;
        const seite = Math.abs(seit) < 0.05 ? (k === ka ? -1 : 1) : Math.sign(seit);
        const staerke = REMPEL_STOSS * 2 * anteil * Math.max(0.45, Math.abs(seit));
        k.stossX += qx * seite * staerke;
        k.stossZ += qz * seite * staerke;
        k.rempelUhr = 0;
      };
      if (!a.fern) schieben(ka, -1, anteilA);
      if (!b.fern) schieben(kb, 1, anteilB);
    }
  }
}

export function rennenSchritt(r: Rennen, eingabe: Eingabe, zuenden: boolean, dt: number): void {
  const vorher = r.zeit;
  r.zeit += dt;
  const los = r.zeit >= 0;
  const wurf = zufall(Math.floor(r.zeit * 60) + 7);
  const ich = r.fahrer[r.ich]!;
  r.netz?.vorher(r);

  if (!los) {
    // Ampelphase: Nur das erste Drücken zählt, Bots haben ihren Zeitpunkt schon.
    // Am geteilten Bildschirm (BroRemote) gilt das für jeden Menschen mit seiner eigenen Eingabe.
    const menschen = r.eingaben ? r.fahrer.map((f, i) => [f, r.eingaben![i]?.eingabe] as const).filter(([f, e]) => !f.bot && e) : [[ich, eingabe] as const];
    for (const [f, e] of menschen) {
      if (!f.bot && e!.drift && f.startDruck === null) f.startDruck = r.zeit;
      // Der Knopf zählt für den Drift erst nach dem Start — sonst hüpft das Kart schon an der Ampel.
      f.kart.driftVorher = e!.drift;
    }
    r.netz?.nachher(r);
    return;
  }
  if (vorher < 0) {
    // Der Startschuss: Raketenstart oder Abwürgen.
    for (const f of r.fahrer) {
      const d = f.startDruck;
      // Ferne Karts starten auf ihrem eigenen Gerät; ihr Raketenstart kommt mit dem Funk.
      if (d === null || f.fern) continue;
      if (d >= START_FENSTER[0] && d <= START_FENSTER[1]) {
        f.kart.boost = START_SCHUB;
        f.kart.schub = 2;
        ansagen(f, 'Raketenstart!');
      } else if (d < START_FENSTER[0]) {
        f.stotter = STOTTERN;
        ansagen(f, 'Zu früh!');
      }
    }
  }

  r.fahrer.forEach((f, i) => {
    const k = f.kart;
    if (f.ansageUhr > 0) f.ansageUhr = Math.max(0, f.ansageUhr - dt);
    if (f.fern) return;
    if (f.stotter > 0) {
      f.stotter = Math.max(0, f.stotter - dt);
      k.tempo = 0;
      return;
    }
    if (f.trefferPause > 0) f.trefferPause = Math.max(0, f.trefferPause - dt);
    // Im Ziel rollt man aus und fährt als Bot weiter, damit niemand mitten auf der Strecke stehen bleibt.
    const imZiel = k.ziel !== null;
    const hand = r.eingaben?.[i];
    const eigen = hand ? hand.eingabe : eingabe;
    // Bauchrutscher: Das Rennen lenkt, auch für Menschen. Im Schneegestöber fahren Bots vorsichtig (ohne Drift).
    const auto = f.bot || imZiel || f.rutsch > 0;
    const stil = f.rutsch > 0 || f.frost > 0 ? BOT_STIL.leicht : BOT_STIL[f.stufe];
    const e: Eingabe = auto ? botEingabe(k, r.strecke, ausweichLinie(r, f), f.abkuerzung, stil) : eigen;
    const luftVorher = k.luft && k.trickBonus;
    schritt(k, e, r.strecke, dt, r.zeit);
    if (luftVorher && !k.luft) ansagen(f, 'Trick!');
    if (k.rettung > 0 || f.trefferPause > 0) return;

    // Hindernisse.
    for (const h of r.strecke.hindernisse) {
      // Über rollende Fässer springt man nur richtig (Schanze, Kuppe), nicht mit dem flachen Hüpfer.
      if (h.plan.art === 'fass' && k.luft && !k.huepfer) continue;
      const st = hindernisStand(h, r.strecke, r.zeit);
      const fl = fahrLage(r.strecke, k, k.x, k.z);
      const t = trifft(h, st, r.strecke, fl.s, fl.lage.quer, k.y);
      if (!t) continue;
      f.trefferPause = 1;
      k.drift = 0;
      k.ladung = 0;
      k.anlauf = 0;
      if (t === 'gitter') {
        // Vom Gitter zurückgeworfen.
        k.x -= fl.lage.tx * 1.4;
        k.z -= fl.lage.tz * 1.4;
        k.tempo = -5;
        ansagen(f, 'Fallgitter!');
      } else if (t === 'parkt') {
        // Gegen etwas Stehendes geprallt: zurückgefedert, ein halber Dreher. Zurück muss es, sonst
        // steckt das Kart nach der Trefferpause noch drin und prallt gleich wieder.
        k.x -= fl.lage.tx * 1.6;
        k.z -= fl.lage.tz * 1.6;
        k.tempo = -4;
        k.dreher = 0.4;
        ansagen(f, 'Rums!');
      } else if (t === 'kuh') {
        // Eine Kuh ist weich: ein kurzer Dreher und halbes Tempo, nicht mehr.
        k.dreher = 0.55;
        k.tempo *= 0.5;
        ansagen(f, 'Muh!');
      } else {
        k.dreher = t === 'fass' ? 0.9 : 0.7;
        k.tempo *= 0.4;
        ansagen(f, t === 'fass' ? 'Fass!' : 'Heuwagen!');
      }
      herausschieben(r, k, h);
      break;
    }

    // Item zünden: der Spieler mit dem Knopf (Bremse oder Zurückblicken halten = nach hinten), Bots mit Absicht.
    f.blickZurueck = !f.bot && !imZiel && !!eigen.zurueck;
    if (imZiel) return;
    const [will, rueck] = f.bot ? botItemWahl(r, i, dt) : [hand ? hand.zuenden : zuenden && i === r.ich, !!eigen.bremse || !!eigen.zurueck];
    if (will) {
      const was = f.kreisel > 0 ? 'kreisel' : f.item;
      const vorher = itemZeichen(f);
      const text = f.kreisel > 0 ? (kreiselWerfen(r, i, rueck), '') : itemZuenden(r, i, rueck);
      if (text) ansagen(f, text);
      // Online erfahren die anderen davon; nur was wirklich gezündet hat (in der Rettung zündet nichts).
      if (r.netz && was && itemZeichen(f) !== vorher) r.netz.gezuendet(r, i, was, rueck);
    }
  });

  rempeln(r);
  itemsSchritt(r, dt, ansagen);

  // Falsche Richtung: Bewegungsrichtung (rückwärts zählt umgekehrt) gegen die Richtung der Hauptstrecke an
  // dieser Stelle. Ab ~110° und nennenswertem Tempo läuft die Uhr; Stehen oder Drehen auf der Stelle nicht.
  for (const f of r.fahrer) {
    if (f.fern) continue;
    const k = f.kart;
    const q = r.strecke.proben[k.index];
    const bewegt = Math.abs(k.tempo) > 2.5 && !k.luft;
    const zieht = k.tempo >= 0 ? k.fahrt : k.fahrt + Math.PI;
    const falsch = bewegt && q !== undefined && Math.abs(winkelDiff(zieht, Math.atan2(q.tz, q.tx))) > 1.9;
    f.falschUhr = falsch ? f.falschUhr + dt : Math.max(0, f.falschUhr - dt * 3);
  }

  // Windschatten: Wer im schmalen Kegel hinter einem anderen fährt, lädt; voll geladen gibt es Schub.
  for (const f of r.fahrer) {
    if (f.fern) continue;
    const k = f.kart;
    let drin = false;
    if (k.tempo > MIN_WIND_TEMPO && k.boost <= 0 && !k.luft) {
      const vx = Math.cos(k.fahrt);
      const vz = Math.sin(k.fahrt);
      const breit = f.windschatten > 0 ? WIND_HALTEN : WIND_BREIT;
      for (const o of r.fahrer) {
        if (o === f || o.kart.tempo < MIN_WIND_TEMPO * 0.8 || Math.abs(o.kart.y - k.y) > 2.5) continue;
        const dx = o.kart.x - k.x;
        const dz = o.kart.z - k.z;
        const laengs = dx * vx + dz * vz;
        const quer = Math.abs(dz * vx - dx * vz);
        if (laengs < WIND_NAH || laengs > WIND_WEIT || quer > breit) continue;
        // Nur hinter jemandem, der in dieselbe Richtung fährt — nicht hinter einem, der quer über die Kreuzung zieht.
        if (Math.abs(winkelDiff(o.kart.fahrt, k.fahrt)) > 0.8) continue;
        drin = true;
        break;
      }
    }
    f.windschatten = drin ? f.windschatten + dt : Math.max(0, f.windschatten - dt * 1.2);
    if (f.windschatten >= WIND_VOLL) {
      f.windschatten = 0;
      k.boost = Math.max(k.boost, WIND_SCHUB);
      k.schub = 1;
      ansagen(f, 'Windschatten!');
    }
  }

  // Würfel einsammeln.
  for (const w of r.wuerfel) {
    if (w.weg > 0) {
      w.weg = Math.max(0, w.weg - dt);
      continue;
    }
    for (const f of r.fahrer) {
      const k = f.kart;
      if (Math.abs(k.y + 1 - w.y) > 2 || k.rettung > 0) continue;
      if ((k.x - w.x) ** 2 + (k.z - w.z) ** 2 < 2.2 ** 2) {
        w.weg = WUERFEL_PAUSE;
        // Ein fernes Kart nimmt den Würfel nur weg; sein Item würfelt sein eigenes Gerät.
        if (!f.fern) itemGeben(r, f, platzVon(r, f), wurf());
        break;
      }
    }
  }

  // Zusammenstöße: auseinanderschieben, der Schnellere gibt etwas Tempo ab.
  const n = r.fahrer.length;
  for (let a = 0; a < n; a += 1) {
    for (let b = a + 1; b < n; b += 1) {
      const fa = r.fahrer[a]!;
      const fb = r.fahrer[b]!;
      // Zwei ferne Karts regeln ihren Stoß auf ihren Geräten.
      if (fa.fern && fb.fern) continue;
      const ka = fa.kart;
      const kb = fb.kart;
      const dx = kb.x - ka.x;
      const dz = kb.z - ka.z;
      const d = Math.hypot(dx, dz);
      const min = 1.7 * KART_MASS;
      if (d >= min || d === 0 || Math.abs(ka.y - kb.y) > 1 || ka.rettung > 0 || kb.rettung > 0) continue;
      // Ist einer fern, weicht nur der eigene — und zwar ganz: Den fernen schiebt sein Gerät.
      const schubA = fb.fern ? min - d : fa.fern ? 0 : (min - d) / 2;
      const schubB = fa.fern ? min - d : fb.fern ? 0 : (min - d) / 2;
      ka.x -= (dx / d) * schubA;
      ka.z -= (dz / d) * schubA;
      kb.x += (dx / d) * schubB;
      kb.z += (dz / d) * schubB;
      const mittel = (ka.tempo + kb.tempo) / 2;
      if (!fa.fern) ka.tempo = ka.tempo * 0.85 + mittel * 0.15;
      if (!fb.fern) kb.tempo = kb.tempo * 0.85 + mittel * 0.15;
    }
  }
  if (r.aufnahme) aufnehmen(r.aufnahme, ich.kart, r.zeit, r.strecke);
  r.netz?.nachher(r);
}

/** Kurzer Abdruck des Item-Stands: Ändert er sich beim Zünden, hat es wirklich gezündet. */
function itemZeichen(f: Fahrer): string {
  return `${f.item}|${f.vorrat}|${f.kreisel}|${f.schild}|${f.sturm}`;
}

/**
 * Bots weichen aus: Steht ein Hindernis bei ihrer Ankunft auf ihrer Linie
 * (Fallgitter unten, Fass auf der Spur, Heuwagen quer), nehmen sie die
 * Spur mit dem meisten Abstand. Sonst ihre eigene Linie.
 */
function ausweichLinie(r: Rennen, f: Fahrer): number {
  const k = f.kart;
  let fl: ReturnType<typeof fahrLage> | null = null;
  for (const h of r.strecke.hindernisse) {
    fl ??= fahrLage(r.strecke, k, k.x, k.z);
    if (h.plan.art === 'fass') {
      // Fässer kommen entgegen: Zählt nur, was jetzt vor dem Bot auf seiner Spur rollt.
      const st = hindernisStand(h, r.strecke, r.zeit);
      const vor = wegAbstand(r.strecke, fl.s, st.s);
      if (st.scharf && vor > 0 && vor < 40 && Math.abs(st.q - f.linie) < 2.8) return st.q > 0 ? -h.halb * 0.55 : h.halb * 0.55;
      // Am Stapel am Rand vorbei: zur Mitte hin ausweichen.
      const p = fassStapel(h, r.strecke);
      const bis = wegAbstand(r.strecke, fl.s, p.s);
      if (bis > -2 && bis < 30 && Math.abs(p.q - f.linie) < p.r + 1.6) return p.q - Math.sign(p.q) * (p.r + 2);
      continue;
    }
    const ds = wegAbstand(r.strecke, fl.s, h.s);
    if (ds < -3 || ds > 45) continue;
    if (h.plan.art === 'parkt') return lueckeZwischenSperren(r, f, h.s);
    const an = r.zeit + Math.max(0, ds) / Math.max(8, k.tempo);
    const spuren = [-0.62, 0, 0.62].map((t) => t * h.halb);
    let best = f.linie;
    let bestFrei = -Infinity;
    let blockiert = false;
    for (const zeit of [an - 0.3, an, an + 0.3]) {
      const st = hindernisStand(h, r.strecke, zeit);
      if (!st.scharf && st.warnung <= 0) continue;
      if (Math.abs(st.q - f.linie) < st.quer + 1.8) blockiert = true;
    }
    if (!blockiert) continue;
    for (const q of spuren) {
      let frei = Infinity;
      for (const zeit of [an - 0.3, an, an + 0.3]) {
        const st = hindernisStand(h, r.strecke, zeit);
        if (!st.scharf && st.warnung <= 0) continue;
        frei = Math.min(frei, Math.abs(st.q - q) - st.quer);
      }
      if (frei > bestFrei) {
        bestFrei = frei;
        best = q;
      }
    }
    return best;
  }
  return f.linie;
}

/**
 * Stehendes vor dem Bot: Alle Sperren an derselben Stelle zusammen ansehen (zwei Sperren lassen
 * etwa nur die Mitte frei) und die Spur mit dem meisten Abstand zum Nächsten nehmen. Einzeln
 * betrachtet wich der Bot vor der linken Sperre genau in die rechte aus.
 */
function lueckeZwischenSperren(r: Rennen, f: Fahrer, s: number): number {
  const hier = r.strecke.hindernisse.filter((h) => h.plan.art === 'parkt' && Math.abs(wegAbstand(r.strecke, s, h.s)) < 6);
  const staende = hier.map((h) => hindernisStand(h, r.strecke, r.zeit));
  const halb = hier[0]!.halb;
  const freiBei = (q: number) => Math.min(...staende.map((st) => Math.abs(st.q - q) - st.quer));
  // Genug Abstand heißt 3,2 und nicht nur Kart-Halbbreite + Luft (1,8): Der Bot zielt 7 bis 20 voraus und
  // schneidet in Kurven die Sehne. In der gebogenen Thronhalle der Wolkeninsel zog ihn das 2 nach innen,
  // genau in die Kisten — vier Sekunden Rums, zurück, Rums (Robin, 07.12.2026).
  const GENUG = 3.2;
  if (freiBei(f.linie) >= GENUG) return f.linie;
  // Sonst die Spur, die genug Abstand hat und der eigenen Linie am nächsten liegt; gibt es keine, die freieste.
  let best = f.linie;
  let bestFrei = -Infinity;
  let naechste: number | null = null;
  for (let t = -0.8; t <= 0.81; t += 0.1) {
    const q = t * halb;
    const frei = freiBei(q);
    if (frei >= GENUG && (naechste === null || Math.abs(q - f.linie) < Math.abs(naechste - f.linie))) naechste = q;
    if (frei > bestFrei) {
      bestFrei = frei;
      best = q;
    }
  }
  return naechste ?? best;
}

/** Unter diesem Tempo gibt es keinen Windschatten (im Stau an der Ampel lädt niemand). */
const MIN_WIND_TEMPO = 18;

function platzVon(r: Rennen, f: Fahrer): number {
  return rangfolge(r).indexOf(r.fahrer.indexOf(f)) + 1;
}

/** Platz (1-basiert) jedes Fahrers. */
export function plaetze(r: Rennen): number[] {
  const folge = rangfolge(r);
  const platz = new Array<number>(folge.length);
  folge.forEach((i, p) => {
    platz[i] = p + 1;
  });
  return platz;
}

/** Ist das Rennen für den Spieler vorbei? */
export function fertig(r: Rennen): boolean {
  return r.fahrer[r.ich]!.kart.ziel !== null;
}

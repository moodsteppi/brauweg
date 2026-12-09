/**
 * Fahrphysik des Pinguin-Kartrennens: Arcade, nicht Simulation.
 *
 * **Gas gibt das Spiel** (Robin, 06.12.2026, Konzept): Am Handy hält der
 * Daumen das Lenken oder den Drift, nie ein Pedal. Ein Kart beschleunigt
 * also von selbst auf seine Höchstfahrt; neben der Fahrbahn (Gras) liegt die
 * deutlich tiefer, an der Strohballenwand prallt es ab. Mit der Bremse
 * kommt man aus jeder Ecke rückwärts wieder heraus.
 *
 * **Driften** ist das Können: Drift halten und in die Kurve lenken. Das Kart
 * hüpft kurz, dreht dann in die Kurve und lädt dabei auf — blau, orange,
 * lila. Beim Loslassen gibt es einen Schub, je Stufe länger.
 *
 * **Der Hüpfer ist echt** (Robin, 06.12.2026 abends: „wenn man ihn einmal
 * tippt, ist das auch so ein kleiner Sprung … dann kann man es auch zum
 * Springen nutzen"): Antippen hebt das Kart wirklich ab, gut eine Drittelsekunde.
 * Die Driftseite steht mit der Lenkung beim Abheben fest und greift bei der
 * Landung. Ein Hüpfer auf ebener Strecke gibt keinen Schub — sonst wäre
 * Dauertippen schneller als Fahren. Wer aber auf einer Schanze oder über eine
 * Kante hüpft, fliegt weiter und bekommt bei der Landung den Trick-Schub.
 *
 * Seit Robins Rückmeldung zur Probe (06.12.2026: „sehr einschneidend, wenn
 * man es drückt") ist der Drift weich und lang: Er baut sich in einem Anlauf
 * auf, statt sofort voll einzuschlagen, Gegenlenken macht ihn fast gerade
 * (beendet ihn aber nie), und das Kart RUTSCHT — die Fahrt (`fahrt`) zieht
 * der Blickrichtung (`rich`) hinterher, statt ihr starr zu folgen.
 *
 * **Strecke 2.0** (06.12.2026): `y` ist die echte Höhe. Am Boden folgt das
 * Kart der Fahrbahn; fällt sie schneller ab, als die Schwerkraft mitkommt
 * (Kuppe, Kante), hebt es ab. In Gleitabschnitten öffnet sich der Schirm.
 * Wer im Wasser oder neben einer Kante landet, wird von der Rettungsmöwe auf
 * die Strecke zurückgetragen. Abkürzungen sind eigene Linien; ihr Weg zählt
 * anteilig auf die Hauptstrecke.
 *
 * Reine Funktion `schritt(kart, eingabe, strecke, dt)`: kein three, kein
 * DOM, kein Zufall. Damit lässt sich jede Regel prüfen, und Bots fahren mit
 * derselben Physik wie Menschen — sie bekommen nur eine andere Eingabe.
 */

import { type Fahrwerte, NEUTRAL } from './baukasten';
import type { Rennen } from './rennen';
import {
  type Lage,
  type Strecke,
  griffVon,
  hatFahrbahn,
  imWasser,
  lageAuf,
  lageAufNebenweg,
  nebenwegAufHaupt,
  ortAufNebenweg,
  ortAufWeg,
  ortVon,
  randVon,
  wegAbstand,
} from './strecke';

export interface Eingabe {
  /** −1 ganz links … 1 ganz rechts. */
  lenken: number;
  drift: boolean;
  /** Bremsen; im Stand fährt das Kart damit rückwärts (raus aus jeder Ecke). */
  bremse?: boolean;
  /** Zurückblicken: Die Kamera schaut nach hinten, und ein Item fliegt nach hinten. Fürs Fahren selbst ohne Wirkung. */
  zurueck?: boolean;
}

export interface Punkt3 {
  x: number;
  y: number;
  z: number;
}

export interface Kart {
  x: number;
  z: number;
  /** Echte Höhe (Weltkoordinate). */
  y: number;
  vy: number;
  /** In der Luft (Sprung, Kuppe, Gleitflug)? */
  luft: boolean;
  /** Ist der Gleitschirm offen? */
  gleiter: boolean;
  /** Unter Wasser auf einer Wasserstrecke (`unterwasser`): Propeller, schwebende Sprünge, etwas langsamer. */
  tauchen: boolean;
  /** Höhe des Bodens unter dem Kart (für den Schatten). */
  boden: number;
  /** Blickrichtung des Karts in Bogenmaß; vorwärts ist (cos, sin) in (x, z). */
  rich: number;
  /** Richtung, in die es sich wirklich bewegt. Im Drift hinkt sie `rich` hinterher — das ist das Rutschen. */
  fahrt: number;
  /** Tempo entlang `fahrt`; negativ = rückwärts. */
  tempo: number;
  /** Driftseite: 0 = kein Drift, 1 = rechts herum, −1 = links herum. */
  drift: -1 | 0 | 1;
  /** Geladene Driftzeit (die Stufe hängt daran); Mitlenken lädt schneller als Gegenlenken. */
  ladung: number;
  /** 0 → 1: Wie weit der Drift schon eingesetzt hat. Er schlägt nicht sofort voll ein. */
  anlauf: number;
  /** Ist das Kart gerade von einem Hüpfer in der Luft (nicht von Schanze oder Kuppe)? */
  huepfer: boolean;
  /** Seit wann in der Luft (Sekunden) — ein langer Hüpfer ging über eine Kante. */
  luftZeit: number;
  /** Driftseite, die beim Hüpfer eingelenkt war (0 = noch keine); greift bei der Landung. */
  driftWunsch: -1 | 0 | 1;
  /** Seit wann am Boden (Sekunden). Bots tippen erst nach einer Pause neu an, sonst hüpfen sie im Dauerlauf. */
  bodenZeit: number;
  /** Trick in der Luft: Restzeit der Drehung fürs Bild; `trickBonus` gibt bei der Landung mehr Schub. */
  trick: number;
  trickBonus: boolean;
  /** War der Drift-Knopf im letzten Takt gedrückt? Hüpfer und Trick gibt es nur beim Drücken, nicht beim Halten. */
  driftVorher: boolean;
  /** Restzeit des Schubs in Sekunden. */
  boost: number;
  /** Restzeit des Drehers nach einem Treffer. */
  dreher: number;
  /** Höchstfahrt-Faktor des Fahrers: 1 für Menschen, Bots streuen darunter. */
  motor: number;
  /**
   * Was der Baukasten (baukasten.ts) aus Karosserie, Reifen und Gleiter macht:
   * Faktoren um 1 für Höchsttempo, Anzug, Lenkung und Gewicht. Die EINZIGE
   * Stelle, an der die Teilewahl auf die Fahrt wirkt — wer hier etwas
   * dazubaut, liest es aus `werte`, statt Teile-Kennungen zu prüfen.
   */
  werte: Fahrwerte;
  /** Nur für die Bühne: Wie weit der Körper beim Driften zusätzlich quer steht. */
  quer: number;
  /** Letzter Index auf der Hauptstrecke (Suchhinweis). */
  index: number;
  /** Auf welchem Nebenweg (−1 = Hauptstrecke) und dort welcher Index. */
  neben: number;
  nebenIndex: number;
  /** Abstand zur Mitte des Wegs, auf dem das Kart fährt. */
  abstand: number;
  /** Zurückgelegter Streckenweg über alle Runden; vor der Startlinie negativ. */
  weg: number;
  /** Letztes `s` auf der Hauptstrecke, für den Wegzuwachs. */
  sAlt: number;
  /** Letzte Stelle (Weg auf der Hauptstrecke), an der das Kart sicher auf der Fahrbahn stand. */
  sicherS: number;
  /** Rettungsmöwe: Restzeit, und von wo nach wo sie trägt. */
  rettung: number;
  rettungVon: Punkt3;
  rettungNach: Punkt3 & { rich: number };
  /**
   * Kanonenflug (Wolkeninsel): Fortschritt 0–1, sonst −1. Solange er läuft,
   * steuert niemand; das Kart folgt der festen Bahn (Robin, 06.12.2026:
   * „Kanone ohne Steuern, reine Show“).
   */
  kanone: number;
  /** Welche Kanone, und wie weit neben der Mitte das Kart in die Mündung fuhr. */
  kanoneNr: number;
  kanoneQuer: number;
  kanoneY: number;
  /** Zeitpunkt der Zielankunft in Sekunden seit Start, sonst null. */
  ziel: number | null;
  /** Turbofeld, über dem das Kart zuletzt war — sonst gäbe jedes Bild auf dem Feld neuen Schub. */
  turboFeld: number;
  /** Wurde gerade ein Schub ausgelöst (Drift, Feld, Trick)? Nur für Klang und Funken, die Bühne setzt zurück. */
  schub: number;
  /** Wandkontakt im letzten Schritt: 0 frei, 1 schleift entlang, 2 gekracht. Nur für den Klang (klang.ts). */
  wand?: 0 | 1 | 2;
  /**
   * Seitlicher Stoß vom Rempeln (m/s in x und z), klingt in ~0,2 s ab (`rempeln` in rennen.ts). Getrennt von
   * `tempo`/`fahrt`: Gerempelt wird quer zur Fahrt, ohne Dreher und ohne dass das Kart Tempo verliert.
   */
  stossX: number;
  stossZ: number;
  /** Seit wann zuletzt gerempelt (Sekunden, nur für Klang und Funken); 0 = gerade eben. */
  rempelUhr: number;
}

/** So schnell klingt ein Rempel-Stoß ab (Zeitkonstante in Sekunden). */
const STOSS_ABKLINGEN = 0.2;

export const MAX = 24;
export const BOOST_MAX = 33;
const GRAS_MAX = 11;
const BESCHLEUNIGUNG = 13;
const BREMSE_GRAS = 30;
/** Lenkrate bei voller Fahrt, Bogenmaß je Sekunde. */
const LENKEN = 1.85;
/**
 * Drift dreht von selbst so stark in die Kurve, Lenken verstärkt oder lockert:
 * voll gegen = 0,2 rad/s (fast geradeaus — so hält ein Drift eine lange,
 * weite Kurve), voll mit = 2,1 rad/s (enger als normales Lenken).
 */
const DRIFT_GRUND = 1.15;
const DRIFT_LENK = 0.95;
/** So lange braucht der Drift, bis er voll eingesetzt hat (Sekunden). */
const DRIFT_ANLAUF = 0.35;
/** Wie schnell die Fahrt der Blickrichtung folgt: mit Grip fast sofort, im Drift deutlich träger (Rutschen). */
const GRIP = 12;
const GRIP_DRIFT = 3.2;
/** Ab diesem Tempo greift ein Drift. */
const DRIFT_AB = 12;
/** Ladeschwellen der drei Stufen (geladene Zeit) und der Schub je Stufe. */
export const STUFEN = [0.75, 1.6, 2.6] as const;
const SCHUB = [0.6, 1.05, 1.6] as const;
const BREMSE = 38;
const RUECKWAERTS_MAX = 8;
const TURBO_FELD = 1.2;
const SCHANZE_VY = 9.5;

/**
 * Maße der Schanzenrampe (gezeichnet in Strassenbau.tsx): Länge entlang der Fahrbahn, Breite quer,
 * Höhe der Oberkante am Absprung. Die große Gleitrampe (Kraft über 1,2) ist länger und höher.
 */
export function schanzenMass(kraft: number): { lang: number; breit: number; hoch: number } {
  return kraft > 1.2 ? { lang: 6, breit: 9, hoch: 1.6 } : { lang: 3.6, breit: 7, hoch: 1.0 };
}

/**
 * Wie hoch die Rampe unter dem Kart ist. Vorher fuhr man flach über die gezeichnete Rampe und
 * hob erst an ihrem Ende ab — „man fährt die Schanze nicht hoch“ (Robin, 07.12.2026). Jetzt
 * steigt der Boden auf der Rampe linear bis zur Oberkante; abgesprungen wird wie bisher am Ende.
 */
function rampeUnter(strecke: Strecke, s: number, quer: number): number {
  let h = 0;
  for (const sc of strecke.schanzen) {
    const m = schanzenMass(sc.kraft);
    const d = wegAbstand(strecke, sc.s, s);
    // Hinter der Kante hält die Oberkante noch so lange wie das Absprungfenster (1,2): Sonst fiele das
    // Kart schon vorher von der Rampe und der Absprung fände kein Kart am Boden.
    if (d >= -m.lang && d < 1.2 && Math.abs(quer - sc.quer) < m.breit / 2) h = Math.max(h, (m.hoch * Math.min(1, (d + m.lang) / m.lang)));
  }
  return h;
}
const SCHWERE = 26;
/** Am Schirm: kaum Schwerkraft, Sinken begrenzt, Aufwind hebt. */
const SCHWERE_GLEITEN = 6;
/** Unter Wasser fällt man langsamer: Sprünge schweben, wie mit dem Propeller (Anteil an SCHWERE). */
const TAUCH_SCHWERE = 0.38;
/** Unter Wasser bremst das Wasser ein wenig (Anteil am Höchsttempo); Schub bleibt Schub. */
const TAUCH_TEMPO = 0.92;
const SINKEN_MAX = 3.2;
const AUFWIND = 15;
const GLEIT_TEMPO = 23;
const LANDE_SCHUB = 0.35;
const TRICK_SCHUB = 0.9;
/** Steiggeschwindigkeit des Hüpfers: gut 0,4 hoch und rund 0,35 s in der Luft. */
const HUEPF_VY = 4.6;
/**
 * Ein Hüpfer, der so lange dauert, ging über eine Kante oder Kuppe (auf
 * ebener Strecke landet er nach ~0,35 s): Das zählt als Sprung mit Schub.
 */
const KANTEN_LUFT = 0.5;
/** In der Luft eines Hüpfers lenkt man halb so stark wie am Boden — genug, um die Driftseite zu setzen. */
const HUEPF_LENKEN = 0.5;
/** So lange trägt die Rettungsmöwe. */
export const RETTUNG = 1.9;
/** Außerhalb dieses Abstands zur Fahrbahnkante steht die Strohballenwand (Standard-Abschnitt). */
export const WAND = 4.5;
/** Halbe Kartbreite: Die Wand stößt an der Flanke an, nicht an der Kartmitte. */
/**
 * Maßstab der Karts zur Welt (Robin, 07.12.2026, nach Vergleich mit Mario Kart: „unsere Größenproportionen sind
 * unser größtes Problem … in den anderen Spielen sind die Karts immer sehr klein im Verhältnis zur Landschaft“).
 * Kart, Fahrer und Kamerabstand schrumpfen um diesen Faktor; das Kart bleibt im Bild gleich groß, Straße, Häuser
 * und Tore wirken dafür um die Hälfte größer. Alles, was die Größe des Karts meint (Wandabstand, Zusammenstoß,
 * Item-Treffer), hängt hier dran — sonst stießen kleine Karts mit Luft dazwischen zusammen.
 */
export const KART_MASS = 0.65;
export const KART_HALB = 0.8 * KART_MASS;
/** Bis zu diesem Einfallswinkel (rad, ~29°) schleift das Kart an der Wand entlang, darüber kracht es. */
export const SCHLEIF_WINKEL = 0.5;
/** Tempoverlust je Sekunde, solange das Kart an der Wand entlangschleift. */
const SCHLEIF_REIBUNG = 5;

/** Die Driftstufe 0–3 aus der Ladung. */
export function stufe(ladung: number): number {
  let n = 0;
  for (const g of STUFEN) if (ladung >= g) n += 1;
  return n;
}

/**
 * Ein Kart auf der Startaufstellung: Reihe `reihe`, links oder rechts,
 * hinter der Startlinie.
 */
export function startKart(strecke: Strecke, platz: number, motor = 1, werte: Fahrwerte = NEUTRAL): Kart {
  const reihe = Math.floor(platz / 2);
  const seite = platz % 2 === 0 ? -1 : 1;
  const zurueck = 6 + reihe * 5.5;
  const ort = ortVon(strecke, -zurueck / strecke.laenge, seite * strecke.halb * 0.45);
  const lage = lageAuf(strecke, ort.x, ort.z, -1, ort.y);
  const rich = Math.atan2(ort.tz, ort.tx);
  return {
    x: ort.x,
    z: ort.z,
    y: ort.y,
    vy: 0,
    luft: false,
    gleiter: false,
    tauchen: false,
    boden: ort.y,
    rich,
    fahrt: rich,
    tempo: 0,
    drift: 0,
    ladung: 0,
    anlauf: 0,
    huepfer: false,
    luftZeit: 0,
    driftWunsch: 0,
    bodenZeit: 0,
    trick: 0,
    trickBonus: false,
    driftVorher: false,
    boost: 0,
    dreher: 0,
    motor,
    werte,
    quer: 0,
    index: lage.index,
    neben: -1,
    nebenIndex: -1,
    abstand: lage.quer,
    weg: lage.s > strecke.laenge / 2 ? lage.s - strecke.laenge : lage.s,
    sAlt: lage.s,
    sicherS: lage.s,
    rettung: 0,
    rettungVon: { x: ort.x, y: ort.y, z: ort.z },
    rettungNach: { x: ort.x, y: ort.y, z: ort.z, rich },
    kanone: -1,
    kanoneNr: -1,
    kanoneQuer: 0,
    kanoneY: ort.y,
    ziel: null,
    turboFeld: -1,
    schub: 0,
    // Gleich mit anlegen: Kommt das Feld erst im ersten Schritt dazu, wechselt jedes Kart mitten im Rennen seine Form (V8).
    wand: 0,
    stossX: 0,
    stossZ: 0,
    rempelUhr: 99,
  };
}

export function winkelDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Abstand entlang der Strecke von a nach b, auf eine halbe Runde gefaltet. */
export function streckenAbstand(strecke: Strecke, a: number, b: number): number {
  return wegAbstand(strecke, a, b);
}

/** Wie weit neben der Mitte darf man hier sein, ohne an die Wand zu stoßen? */
function erlaubt(l: Lage): number {
  const r = randVon(l.art);
  return l.halb + r.wand;
}

/** Steht man hier auf Fahrbahn (oder dem Grasstreifen daneben), also auf festem Grund in Fahrbahnhöhe? */
function aufGrund(l: Lage): boolean {
  if (!hatFahrbahn(l.art)) return false;
  const r = randVon(l.art);
  return Math.abs(l.quer) <= l.halb + (r.faellt ? 0.3 : r.wand + 0.2);
}

export interface FahrLage {
  lage: Lage;
  /** −1 = Hauptstrecke, sonst Index des Nebenwegs. */
  neben: number;
  /** Weg, auf die Hauptstrecke umgerechnet. */
  s: number;
  /** Höchstfahrt-Faktor des Wegs (Abkürzung mit Heu). */
  tempo: number;
  /** Hauptstrecken-Lage (immer gerechnet, für den Suchhinweis). */
  haupt: Lage;
  /** Liegt die Stelle auch im erlaubten Band des jeweils anderen Wegs? Dann keine Wand. */
  auchAnders: boolean;
}

/** Wo ist das Kart — auf der Hauptstrecke oder auf einer Abkürzung? */
export function fahrLage(strecke: Strecke, k: Pick<Kart, 'index' | 'neben' | 'nebenIndex' | 'y'>, x: number, z: number): FahrLage {
  const haupt = lageAuf(strecke, x, z, k.index, k.y);
  let wahl: FahrLage = { lage: haupt, neben: -1, s: haupt.s, tempo: 1, haupt, auchAnders: false };
  const innenH = Math.abs(haupt.quer) <= erlaubt(haupt);
  strecke.nebenwege.forEach((nw, n) => {
    const nah = k.neben === n || (wegAbstand(strecke, nw.sVon - 25, haupt.s) >= 0 && wegAbstand(strecke, haupt.s, nw.sBis + 25) >= 0);
    if (!nah) return;
    const l = lageAufNebenweg(nw, x, z, k.neben === n ? k.nebenIndex : -1, k.y);
    const innenN = l.s > 0.5 && l.s < nw.laenge - 0.5 && Math.abs(l.quer) <= erlaubt(l);
    if (!innenN) return;
    // Liegen beide Wege übereinander (Sofies Hof: Heuboden über der Remise), entscheidet die Höhe: Wer unten durch die
    // Remise fährt, steht seitlich genau unter dem Heuboden und wäre sonst bald dem oberen Weg zugeordnet — ohne Boden
    // unter sich (der liegt 6 tiefer) holte ihn die Möwe.
    // Eine Fahrbahn, die mehr als 1,2 über dem Kart liegt, ist Decke, nicht Boden (dieselbe Grenze wie `grund`): Unten
    // vor dem Stall liegt die Lukenkante noch ~2 über der Remise. Mit der alten Spanne ±3 wechselte das Kart dort auf
    // die Hauptbahn, fand keinen Boden, fiel, wurde auf die Kante gehoben und flog herunter — wer dabei Drift hielt,
    // drehte einen Trick (Robin, 09.12.2026: „bei einer gewissen Geschwindigkeit drehe ich mich da unten kurz“).
    // Eine Kante (Absprung, Sofies Luke) ist Flugstrecke, kein Boden: Liegt sie auch nur knapp über dem Kart, trägt sie
    // nicht. Mit 1,2 Spielraum hob sie ein Kart aus der Remise 0,9 an, und selbst ihr Auslauf 0,17 über dem Stallboden
    // wurde beim Wechsel zu 10 m/s Steiggeschwindigkeit und 2 m Flug (Simulation 09.12.).
    const passt = (y: number, art: string) => y - k.y < (art === 'kante' ? 0.05 : 1.2) && k.y - y < 3;
    const passtH = passt(haupt.y, haupt.art);
    const passtN = passt(l.y, l.art);
    // Passt nur einer der beiden Wege zur Höhe, entscheidet allein die Höhe — auch wenn das Kart den Hauptweg
    // seitlich verlassen hat: Sonst fiele ein Kart, das oben über den Rand gerät, in die 6 tiefere Remise (codex, 08.12.).
    const wechsel = passtN !== passtH ? passtN : !innenH || Math.abs(l.quer) / l.halb < Math.abs(haupt.quer) / haupt.halb;
    if (wechsel) {
      wahl = { lage: l, neben: n, s: nebenwegAufHaupt(strecke, nw, l.s), tempo: nw.plan.tempo ?? 1, haupt, auchAnders: innenH };
    } else {
      wahl.auchAnders = true;
    }
  });
  return wahl;
}

/** Drift beenden; mit `auszahlen` gibt die erreichte Stufe Schub. */
function driftEnde(k: Kart, auszahlen: boolean): void {
  const n = auszahlen ? stufe(k.ladung) : 0;
  if (n > 0) {
    k.boost = Math.max(k.boost, SCHUB[n - 1]!);
    k.schub = n;
  }
  k.drift = 0;
  k.ladung = 0;
  k.anlauf = 0;
}

/** Die Rettungsmöwe holt das Kart: zurück auf die Strecke, ein Stück vor der letzten sicheren Stelle. */
export function rettungStarten(k: Kart, strecke: Strecke): void {
  driftEnde(k, false);
  const ziel = ortAufWeg(strecke, k.sicherS - 2, 0);
  k.rettung = RETTUNG;
  k.stossX = 0;
  k.stossZ = 0;
  k.rettungVon = { x: k.x, y: k.y, z: k.z };
  k.rettungNach = { x: ziel.x, y: ziel.y, z: ziel.z, rich: Math.atan2(ziel.tz, ziel.tx) };
  k.tempo = 0;
  k.boost = 0;
  k.vy = 0;
  k.gleiter = false;
  k.tauchen = false;
  k.trickBonus = false;
  k.huepfer = false;
  k.driftWunsch = 0;
}

/**
 * Ein Schritt im Kanonenflug. Die Bahn folgt der Mittellinie (so stimmen
 * Rundenweg, Mini-Karte und Bots auch in der Luft), die Querlage läuft zur
 * Mitte, darüber ein Bogen. Am Ende setzt das Kart sauber auf, mit
 * Landeschub.
 */
function kanonenFlug(k: Kart, strecke: Strecke, dt: number, zeit: number): void {
  const kn = strecke.kanonen[k.kanoneNr]!;
  const spanne = wegAbstand(strecke, kn.s, kn.sBis);
  k.kanone = Math.min(1, k.kanone + dt / kn.dauer);
  const t = k.kanone;
  const sNeu = kn.s + spanne * t;
  const ort = ortAufWeg(strecke, sNeu, k.kanoneQuer * (1 - t));
  const ziel = ortAufWeg(strecke, kn.sBis, 0);
  const yNeu = k.kanoneY + (ziel.y - k.kanoneY) * t + 4 * kn.hoehe * t * (1 - t);
  k.vy = (yNeu - k.y) / dt;
  k.x = ort.x;
  k.z = ort.z;
  k.y = yNeu;
  k.rich = Math.atan2(ort.tz, ort.tx);
  k.fahrt = k.rich;
  k.quer = 0;
  k.luft = true;
  k.gleiter = false;
  k.tauchen = false;
  const l = lageAuf(strecke, k.x, k.z, k.index, k.y);
  k.index = l.index;
  k.abstand = l.quer;
  k.weg += wegAbstand(strecke, k.sAlt, l.s);
  k.sAlt = l.s;
  if (t < 1) return;
  // Gelandet: Tempo halten, kleiner Schub wie nach jedem sauberen Sprung.
  k.kanone = -1;
  k.luft = false;
  k.vy = 0;
  k.boden = k.y;
  k.sicherS = l.s;
  k.tempo = Math.max(k.tempo, MAX * 0.85);
  k.boost = Math.max(k.boost, LANDE_SCHUB);
  k.schub = 1;
  if (k.ziel === null && k.weg >= strecke.plan.runden * strecke.laenge) k.ziel = zeit;
}

/** Ein Schritt. `zeit` ist die Rennzeit (für die Zielankunft); ändert `k` an Ort und Stelle. */
export function schritt(k: Kart, ein: Eingabe, strecke: Strecke, dt: number, zeit = 0): void {
  k.wand = 0;
  // --- Rettungsmöwe: solange sie trägt, steuert niemand ---
  if (k.rettung > 0) {
    k.rettung = Math.max(0, k.rettung - dt);
    k.driftVorher = ein.drift;
    if (k.rettung > 0) return;
    const n = k.rettungNach;
    k.x = n.x;
    k.z = n.z;
    k.y = n.y;
    k.boden = n.y;
    k.rich = n.rich;
    k.fahrt = n.rich;
    k.luft = false;
    k.neben = -1;
    const l = lageAuf(strecke, k.x, k.z, -1, k.y);
    k.index = l.index;
    k.abstand = l.quer;
    k.weg += wegAbstand(strecke, k.sAlt, l.s);
    k.sAlt = l.s;
    return;
  }
  if (k.kanone >= 0) {
    k.driftVorher = ein.drift;
    kanonenFlug(k, strecke, dt, zeit);
    return;
  }

  const lenken = Math.max(-1, Math.min(1, ein.lenken));
  const amBoden = !k.luft;
  const gedrueckt = ein.drift && !k.driftVorher;
  k.driftVorher = ein.drift;

  // --- Trick und Hüpfer (beim Drücken, nicht beim Halten) ---
  // Trick nur im echten Sprung: Wer beim flachen Hüpfer noch einmal tippt, bekäme sonst Schub fürs Tippen.
  if (gedrueckt && k.luft && !k.huepfer && !k.gleiter && k.trick <= 0 && k.dreher <= 0) {
    k.trick = 0.45;
    k.trickBonus = true;
  }
  if (gedrueckt && amBoden && k.tempo > 6 && k.dreher <= 0) {
    k.luft = true;
    k.huepfer = true;
    k.luftZeit = 0;
    k.vy = HUEPF_VY;
    k.y += 0.02;
    k.driftWunsch = Math.abs(lenken) > 0.15 ? (lenken > 0 ? 1 : -1) : 0;
  }
  if (k.luft) {
    k.luftZeit += dt;
    k.bodenZeit = 0;
  } else {
    k.bodenZeit += dt;
  }
  // Wer im Hüpfer erst einlenkt, legt die Driftseite eben dann fest.
  if (k.huepfer && k.driftWunsch === 0 && Math.abs(lenken) > 0.15) k.driftWunsch = lenken > 0 ? 1 : -1;
  if (k.trick > 0) k.trick = Math.max(0, k.trick - dt);

  // --- Drift an und aus ---
  // Beginnt bei gehaltenem Knopf am Boden: zur Seite, die beim Hüpfer eingelenkt war, sonst sobald eingelenkt wird.
  const seite = k.driftWunsch !== 0 ? k.driftWunsch : Math.abs(lenken) > 0.15 ? (lenken > 0 ? 1 : -1) : 0;
  if (k.drift === 0 && ein.drift && !ein.bremse && !k.luft && k.tempo > DRIFT_AB && seite !== 0 && k.dreher <= 0) {
    k.drift = seite;
    k.ladung = 0;
    k.anlauf = 0;
  }
  if (!k.luft) k.driftWunsch = 0;
  if (k.drift !== 0 && (!ein.drift || ein.bremse || k.tempo < DRIFT_AB * 0.6 || k.dreher > 0)) {
    driftEnde(k, !ein.bremse && k.dreher <= 0);
  }

  // --- Drehen ---
  // Rückwärts dreht das Lenken andersherum, wie bei jedem Auto.
  const griff = Math.min(1, Math.abs(k.tempo) / 10) * (k.tempo < 0 ? -1 : 1);
  let dreh: number;
  if (k.dreher > 0) {
    dreh = 0;
  } else if (k.gleiter) {
    // Am Schirm lenkt man gemächlich, aber voll — man soll den Aufwind treffen können.
    dreh = lenken * 1.25;
  } else if (k.drift !== 0) {
    k.anlauf = Math.min(1, k.anlauf + dt / DRIFT_ANLAUF);
    // Weicher Einsatz: Zu Beginn lenkt das Kart noch normal, dann übernimmt der Drift.
    const mit = lenken * k.drift;
    const driftDreh = k.drift * (DRIFT_GRUND * k.werte.lenkung + DRIFT_LENK * mit);
    const normal = lenken * LENKEN * k.werte.lenkung;
    dreh = (normal + (driftDreh - normal) * k.anlauf) * griff;
    // Mitlenken lädt schneller als Gegenlenken — wer die Kurve eng nimmt, wird belohnt.
    k.ladung += dt * k.anlauf * (0.75 + 0.45 * Math.max(0, mit));
  } else {
    dreh = lenken * LENKEN * k.werte.lenkung * griff * (amBoden ? 1 : k.huepfer ? HUEPF_LENKEN : 0.4);
  }
  k.rich += dreh * dt;
  // Die Fahrt folgt der Blickrichtung: mit Grip sofort, im Drift träge, am Schirm direkt.
  // Auf dem Eis (Weihnachtsmarkt) folgt die Fahrt der Nase nur träge: Man rutscht (griffVon in strecke.ts).
  const eis = amBoden && !k.gleiter ? griffVon(fahrLage(strecke, k, k.x, k.z).lage.art) : 1;
  const grip = (k.gleiter ? 6 : k.drift !== 0 ? GRIP_DRIFT + (GRIP - GRIP_DRIFT) * (1 - k.anlauf) : amBoden ? GRIP : 2) * eis;
  k.fahrt += winkelDiff(k.rich, k.fahrt) * Math.min(1, dt * grip);
  // Der Körper steht im Drift zusätzlich etwas schräg; beruhigt sich danach weich.
  const querZiel = k.drift * 0.22 * k.anlauf;
  k.quer += (querZiel - k.quer) * Math.min(1, dt * 5);

  // --- Tempo ---
  const vorher = fahrLage(strecke, k, k.x, k.z);
  const lage = vorher.lage;
  const rand = randVon(lage.art);
  const neben = rand.gras && Math.abs(lage.quer) > lage.halb + 0.3 && !k.luft;
  if (k.boost > 0) k.boost = Math.max(0, k.boost - dt);
  if (k.dreher > 0) k.dreher = Math.max(0, k.dreher - dt);
  if (k.gleiter) {
    // Am Schirm hält das Kart sein Tempo; Schub wirkt weiter.
    const ziel = k.boost > 0 ? BOOST_MAX : GLEIT_TEMPO;
    k.tempo += (ziel - k.tempo) * Math.min(1, dt * 1.5);
  } else if (ein.bremse && k.dreher <= 0) {
    // Erst bremsen, im Stand rückwärts.
    if (k.tempo > 0.5) k.tempo = Math.max(0, k.tempo - BREMSE * dt);
    else k.tempo = Math.max(-RUECKWAERTS_MAX, k.tempo - BESCHLEUNIGUNG * 0.8 * dt);
  } else {
    // Der Baukasten hebt nur das normale Höchsttempo: Im Gras bremst jedes Kart gleich, Schub bleibt Schub.
    const hoechst = (neben ? GRAS_MAX : MAX * vorher.tempo * k.werte.tempo) * k.motor * (k.tauchen ? TAUCH_TEMPO : 1);
    const ziel = k.dreher > 0 ? 0 : k.boost > 0 ? BOOST_MAX : hoechst;
    if (k.tempo < ziel) {
      // Schub reißt sofort an, normales Gas zieht gleichmäßig hoch; aus dem Rückwärts erst kräftig abbremsen.
      const zug = k.tempo < 0 ? BREMSE : k.boost > 0 ? BESCHLEUNIGUNG * 3 : BESCHLEUNIGUNG * k.werte.beschleunigung;
      // In der Luft gibt es kein Gas.
      if (!k.luft) k.tempo = Math.min(ziel, k.tempo + zug * dt);
    } else if (!k.luft) {
      k.tempo = Math.max(ziel, k.tempo - (neben || k.dreher > 0 ? BREMSE_GRAS : 8) * dt);
    }
  }
  if (k.drift !== 0) k.tempo *= 1 - 0.03 * dt;

  // --- Bewegen ---
  // Der Rempel-Stoß schiebt quer dazu und klingt ab; die Wand unten hält ihn wie jede andere Bewegung auf.
  k.x += Math.cos(k.fahrt) * k.tempo * dt + k.stossX * dt;
  k.z += Math.sin(k.fahrt) * k.tempo * dt + k.stossZ * dt;
  const abklingen = Math.exp(-dt / STOSS_ABKLINGEN);
  k.stossX *= abklingen;
  k.stossZ *= abklingen;
  k.rempelUhr += dt;

  let fl = fahrLage(strecke, k, k.x, k.z);
  let l = fl.lage;

  // --- Wand ---
  // Gemessen an der Flanke: Mit der Kartmitte steckte das Kart halb in der Wand, bevor es anstieß.
  const grenze = erlaubt(l) - KART_HALB;
  if (Math.abs(l.quer) > grenze && !fl.auchAnders) {
    const zuviel = Math.abs(l.quer) - grenze;
    const seite = Math.sign(l.quer);
    k.x -= -l.tz * seite * zuviel;
    k.z -= l.tx * seite * zuviel;
    // Ein Rempler drückt nicht weiter in die Wand: Sonst klebte das Kart nach dem Stoß noch 0,2 s an ihr.
    const hinein = (k.stossX * -l.tz + k.stossZ * l.tx) * seite;
    if (hinein > 0) {
      k.stossX -= -l.tz * seite * hinein;
      k.stossZ -= l.tx * seite * hinein;
    }
    const bahn = Math.atan2(l.tz, l.tx);
    // Die Wandrichtung, die der Fahrt am nächsten liegt — man kann auch rückwärts an der Wand entlang.
    const entlang = Math.abs(winkelDiff(k.fahrt, bahn)) <= Math.PI / 2 ? bahn : bahn + Math.PI;
    // 0 = parallel zur Wand, π/2 = frontal.
    const einfall = Math.abs(winkelDiff(k.fahrt, entlang));
    // Robin, 07.12.2026: „wenn man leicht berührt, schleift man dran, bei frontal oder sehr rein Crash und
    // stehen“. Vorher halbierte jede Berührung das Tempo — in jedem Bild, also klebte man sofort fest.
    if (einfall < SCHLEIF_WINKEL) {
      // Schleifen: Die Fahrt läuft an der Wand entlang, verloren geht nur der Anteil in die Wand hinein
      // und etwas Reibung. Die Nase dreht weich mit, sonst schnappte das Kart sichtbar in die Wandrichtung.
      k.fahrt = entlang;
      k.rich = entlang + winkelDiff(k.rich, entlang) * 0.6;
      k.tempo *= 1 - Math.sin(einfall) * 0.8;
      k.tempo = Math.sign(k.tempo) * Math.max(0, Math.abs(k.tempo) - SCHLEIF_REIBUNG * dt);
      if (einfall > 0.25) driftEnde(k, false);
      k.wand = 1;
    } else {
      // Krachen: fast stehen, ein Stück zurückfedern und die Nase halb zur Wand drehen, damit man
      // ohne Rückwärtsgang wieder wegkommt (im Stand lenkt das Kart kaum, siehe `griff`).
      const steil = (einfall - SCHLEIF_WINKEL) / (Math.PI / 2 - SCHLEIF_WINKEL);
      k.tempo *= 0.45 - 0.35 * steil;
      k.x -= -l.tz * seite * 0.3;
      k.z -= l.tx * seite * 0.3;
      if (k.tempo >= 0) k.rich = entlang + winkelDiff(k.rich, entlang) * 0.5;
      k.fahrt = entlang;
      driftEnde(k, false);
      k.wand = 2;
    }
    fl = fahrLage(strecke, k, k.x, k.z);
    l = fl.lage;
  }

  // --- Höhe: Boden folgen, abheben, gleiten, landen ---
  // Unter einer Brücke oder der Wendel ist die Fahrbahn darüber kein Boden.
  const grund = aufGrund(l) && k.y > l.y - 1.2;
  // Taucht das Kart? Erst knapp unter der Wasserlinie, damit der Eintauchsprung noch mit voller Schwere fällt.
  k.tauchen = l.art === 'unterwasser' && k.y < strecke.wasser - 0.3;
  const unten = imWasser(strecke, k.x, k.z) ? strecke.wasser : strecke.abgrund;
  const rampe = grund && fl.neben < 0 ? rampeUnter(strecke, fl.s, l.quer) : 0;
  const boden = grund ? l.y + rampe : unten;
  k.boden = boden;
  const imGleitstueck = l.art === 'gleiter';
  if (k.luft) {
    if (imGleitstueck && !k.gleiter && k.vy < 2) k.gleiter = true;
    if (!imGleitstueck && k.gleiter && grund) k.gleiter = false;
    if (k.gleiter) {
      k.vy = Math.max(-SINKEN_MAX, k.vy - SCHWERE_GLEITEN * dt);
      for (const a of strecke.aufwinde) {
        if ((a.x - k.x) ** 2 + (a.z - k.z) ** 2 < a.radius * a.radius) k.vy = Math.min(5, k.vy + AUFWIND * dt);
      }
    } else {
      k.vy -= SCHWERE * (k.tauchen ? TAUCH_SCHWERE : 1) * dt;
    }
    k.y += k.vy * dt;
    if (k.y <= boden) {
      k.y = boden;
      if (!grund) {
        // Im Wasser oder neben der Kante gelandet: Die Rettungsmöwe kommt.
        rettungStarten(k, strecke);
        return;
      }
      k.luft = false;
      k.gleiter = false;
      // Ein langer Hüpfer ging über eine Kante: Das zählt wie ein Trick.
      if (k.huepfer && k.luftZeit > KANTEN_LUFT) k.trickBonus = true;
      // Saubere Landung gibt einen kleinen Schub, mit Trick einen großen — ein flacher Hüpfer keinen.
      if (k.trickBonus) {
        k.boost = Math.max(k.boost, TRICK_SCHUB);
        k.schub = 2;
      } else if (!k.huepfer) {
        k.boost = Math.max(k.boost, LANDE_SCHUB);
      }
      k.trickBonus = false;
      // Wer auf der Rampe hüpft, landet auf ihr, bevor die Kante kommt: Der Hüpfer zählt bis zum
      // Absprung weiter (sonst gäbe es den Trick-Schub nur noch mit perfektem Timing in der Luft).
      k.huepfer = k.huepfer && rampe > 0;
      k.vy = 0;
    }
  } else if (!grund || boden < k.y - 0.05) {
    // Der Boden fällt weg. Folgt das Kart (sanftes Gefälle) oder fliegt es (Kuppe, Kante)?
    const vyBoden = (boden - k.y) / dt;
    if (!grund || vyBoden < k.vy - SCHWERE * dt * 1.5) {
      k.luft = true;
      k.huepfer = false;
      k.luftZeit = 0;
    } else {
      k.vy = vyBoden;
      k.y = boden;
    }
  } else {
    k.vy = Math.min(12, (boden - k.y) / dt);
    k.y = boden;
  }
  // Ein auf der Rampe weitergetragener Hüpfer endet, sobald die Rampe ohne Absprung vorbei ist.
  if (!k.luft && rampe === 0) k.huepfer = false;
  // Notbremse: tief unter der letzten Fahrbahn (aus der Welt gefallen) — ebenfalls die Möwe.
  // Auf einer Wasserstrecke liegt die Fahrbahn selbst unter dem Wasser: Maßgeblich ist dann sie.
  if (k.y < Math.min(strecke.wasser, strecke.abgrund, grund ? l.y : Infinity) - 3) {
    rettungStarten(k, strecke);
    return;
  }

  k.index = fl.haupt.index;
  k.neben = fl.neben;
  if (fl.neben >= 0) k.nebenIndex = l.index;
  k.abstand = l.quer;
  if (!k.luft && grund && Math.abs(l.quer) < l.halb) k.sicherS = fl.s;

  // Schanzen und Turbofelder wirken auch im flachen Hüpfer: Wer auf der Schanze hüpft, springt ab.
  const knappDrueber = !k.luft || (k.huepfer && k.y - k.boden < 0.9);
  if (knappDrueber && fl.neben < 0) {
    let auf = -1;
    strecke.turbos.forEach((t, i) => {
      const d = wegAbstand(strecke, t.s, fl.s);
      if (Math.abs(d) < 2.6 && Math.abs(l.quer - t.quer) < 2.4) auf = i;
    });
    if (auf >= 0 && auf !== k.turboFeld) {
      k.boost = Math.max(k.boost, TURBO_FELD);
      k.schub = 3;
    }
    k.turboFeld = auf;
    // Kanonen: Wer am Boden durch die Mündung fährt, wird hinübergeschossen.
    if (!k.luft) {
      strecke.kanonen.forEach((kn, i) => {
        const d = wegAbstand(strecke, kn.s, fl.s);
        if (d >= -1.5 && d < 1.5 && Math.abs(l.quer) < l.halb + 0.5 && k.tempo > 2) {
          driftEnde(k, false);
          k.kanone = 0;
          k.kanoneNr = i;
          k.kanoneQuer = l.quer;
          k.kanoneY = k.y;
          k.schub = 3;
        }
      });
    }
  }
  // Schanzen eigens: Hinter der Absprungkante liegt die Fahrbahn um die Rampenhöhe tiefer, ein Hüpfer
  // von der Rampe ist dort also höher als `knappDrueber` erlaubt — und zählt trotzdem.
  if (fl.neben < 0) {
    for (const s of strecke.schanzen) {
      const d = wegAbstand(strecke, s.s, fl.s);
      const knapp = !k.luft || (k.huepfer && k.y - k.boden < 0.9 + schanzenMass(s.kraft).hoch);
      // Am Boden zählt vy nicht: Auf der Rampe steigt das Kart ja schon (`rampeUnter`). Die Grenze gilt nur
      // in der Luft (Hüpfer), damit ein schon gestarteter Sprung nicht zweimal auslöst.
      if (knapp && d >= 0 && d < 1.2 && Math.abs(l.quer - s.quer) < 3.5 && k.tempo > 8 && (!k.luft || k.vy < SCHANZE_VY * s.kraft * 0.5)) {
        // Mit Hüpfer auf der Schanze: höher hinaus und bei der Landung der Trick-Schub (wie eine Kante).
        const gehuepft = k.huepfer;
        k.vy = SCHANZE_VY * s.kraft * Math.min(1, k.tempo / MAX) + (gehuepft ? HUEPF_VY * 0.5 : 0);
        k.luft = true;
        k.huepfer = false;
        k.luftZeit = 0;
        if (gehuepft) k.trickBonus = true;
        k.y += 0.05;
      }
    }
  }

  // --- Runden ---
  k.weg += wegAbstand(strecke, k.sAlt, fl.s);
  k.sAlt = fl.s;
  if (k.ziel === null && k.weg >= strecke.plan.runden * strecke.laenge) k.ziel = zeit;
}

/** Die angezeigte Runde (1 bis `runden`), solange das Kart fährt. */
export function rundeVon(k: Kart, strecke: Strecke): number {
  return Math.max(1, Math.min(strecke.plan.runden, Math.floor(k.weg / strecke.laenge) + 1));
}

/** Platzierungen: Wer im Ziel ist, nach Zeit; sonst nach zurückgelegtem Weg. Gibt die Indizes in Reihenfolge. */
/**
 * Rangfolge eines Rennens. Online kommt der Fortschritt ferner Karts aus ihrem eigenen Funk, auf den
 * gemeinsamen Zeitpunkt hochgerechnet (`Netzanschluss.rangStand`, seit dem 08.12.2026). Vorher kam er aus der
 * gezeigten, verspäteten Lage, und zwei Geräte sahen verschiedene Plätze.
 */
export function rangfolge(r: Rennen): number[] {
  const netz = r.netz;
  if (!netz?.rangStand) return reihenfolge(r.fahrer.map((f) => f.kart));
  return reihenfolge(r.fahrer.map((_, i) => netz.rangStand!(r, i)));
}

export function reihenfolge(karts: readonly Pick<Kart, 'ziel' | 'weg'>[]): number[] {
  return karts
    .map((k, i) => i)
    .sort((a, b) => {
      const ka = karts[a]!;
      const kb = karts[b]!;
      if (ka.ziel !== null && kb.ziel !== null) return ka.ziel - kb.ziel;
      if (ka.ziel !== null) return -1;
      if (kb.ziel !== null) return 1;
      return kb.weg - ka.weg;
    });
}

/** Ein Punkt voraus auf der Linie des Bots — auf der Abkürzung, wenn er sie nimmt oder schon drauf ist. */
function zielVoraus(strecke: Strecke, k: Kart, s: number, voraus: number, linie: number, abkuerzung: boolean): { x: number; z: number } {
  if (k.neben >= 0) {
    const nw = strecke.nebenwege[k.neben]!;
    const l = lageAufNebenweg(nw, k.x, k.z, k.nebenIndex, k.y);
    const ss = l.s + voraus;
    if (ss < nw.laenge) return ortAufNebenweg(nw, ss, 0);
    return ortAufWeg(strecke, nw.sBis + (ss - nw.laenge), 0);
  }
  if (abkuerzung) {
    for (const nw of strecke.nebenwege) {
      const bis = wegAbstand(strecke, s, nw.sVon);
      if (bis >= -2 && bis < voraus) return ortAufNebenweg(nw, voraus - Math.max(0, bis), 0);
    }
  }
  // Die eigene Linie, auf schmalen Stücken (Mauer, Brücke, Tunnel) zur Mitte gezogen.
  const vorn = ortAufWeg(strecke, s + voraus, 0);
  const halb = lageAuf(strecke, vorn.x, vorn.z, k.index, vorn.y).halb;
  const quer = Math.max(-halb + 1.5, Math.min(halb - 1.5, linie));
  return ortAufWeg(strecke, s + voraus, quer);
}

/**
 * Wie ein Bot fährt (09.12.2026, Robin: Bots driften nicht und verlieren gegen gute Spieler; Stärke wählbar, Schwer
 * schafft Sofie in 4:24). Gemessen mit Items auf Sofie, drei Runden, alle Bots gleich: Leicht ~5:00, Mittel ~4:32,
 * Schwer ~4:24.
 * - `driftKnick`: Ab so viel Richtungsänderung der Strecke in den nächsten `driftBlick` Sekunden driftet er an
 *   (0 = nie). Bei 0,45 driftete er in jede leichte Biegung, kam selten über Stufe 1 und war langsamer als bei 0,75.
 * - `halten`: Fehlt bis zur nächsten Stufe weniger Ladung als das, hält er den Drift auch auf der Geraden.
 * - `motor`: Höchstfahrt-Faktor (Startaufstellung, `startKart`).
 */
export type BotStufe = 'leicht' | 'mittel' | 'schwer';
export interface BotStil {
  readonly driftKnick: number;
  readonly driftBlick: number;
  readonly halten: number;
  readonly motor: number;
}
export const BOT_STIL: Record<BotStufe, BotStil> = {
  leicht: { driftKnick: 0, driftBlick: 1.3, halten: 0, motor: 0.87 },
  mittel: { driftKnick: 1, driftBlick: 1.3, halten: 0, motor: 0.95 },
  schwer: { driftKnick: 0.75, driftBlick: 1.3, halten: 0.4, motor: 1 },
};

/** Ladung bis zur nächsten Drift-Stufe (über der letzten: unerreichbar). */
function naechsteStufe(ladung: number): number {
  for (const g of STUFEN) if (ladung < g) return g;
  return Infinity;
}

/**
 * Ein Bot fährt mit derselben Physik; er schaut ein Stück voraus auf seine
 * eigene Linie (`linie` neben der Mitte) und lenkt dorthin. In engen Kurven
 * driftet er und lässt los, sobald die Kurve aufgeht — so holt er sich die
 * Schübe wie ein guter Spieler. Gemessen wird an der Fahrt, nicht an der
 * Blickrichtung: Im Drift zeigt die Nase in die Kurve, und wer danach lenkt,
 * fährt außen in die Wand.
 */
export function botEingabe(k: Kart, strecke: Strecke, linie: number, abkuerzung = false, stil: BotStil = BOT_STIL.mittel): Eingabe {
  if (k.rettung > 0 || k.kanone >= 0) return { lenken: 0, drift: false };
  const fl = fahrLage(strecke, k, k.x, k.z);
  const lage = fl.haupt;
  const s = fl.s;
  const voraus = 7 + Math.max(0, k.tempo) * 0.45;
  const ziel = zielVoraus(strecke, k, s, voraus, linie, abkuerzung);
  const soll = Math.atan2(ziel.z - k.z, ziel.x - k.x);
  const diff = winkelDiff(soll, k.gleiter ? k.rich : k.fahrt);
  if (k.luft) return { lenken: Math.max(-1, Math.min(1, diff * 2.6)), drift: k.huepfer };
  // Weiter voraus: Wie stark knickt die Strecke? Danach richtet sich der Drift.
  const fern = ortAufWeg(strecke, s + voraus * 2.2, 0);
  const knick = winkelDiff(Math.atan2(fern.tz, fern.tx), Math.atan2(lage.tz, lage.tx));
  // Steht der Bot verkehrt herum (nach einem Dreher an der Wand), setzt er kurz zurück.
  const bahn = Math.atan2(fl.lage.tz, fl.lage.tx);
  if (Math.abs(winkelDiff(k.rich, bahn)) > 2.2 && Math.abs(k.tempo) < 3) return { lenken: 1, drift: false, bremse: true };
  // Weiter driften nur, solange die Kurve in Driftrichtung weitergeht und das Kart nicht schon zu weit
  // eingedreht ist — sonst zieht der enge Drift es nach innen ins Gras. Auf schmalen Stücken
  // (Mauer, Brücke, Abkürzung) driftet er nicht an.
  const halb = fl.lage.halb;
  // Kurz vor einer Schanze tippt er an: Der Hüpfer auf der Schanze gibt Trick-Schub.
  const schanzeVorn = fl.neben < 0 && strecke.schanzen.some((sc) => {
    const d = wegAbstand(strecke, s, sc.s);
    return d > 0 && d < Math.max(1.5, k.tempo * 0.1) && Math.abs(fl.lage.quer - sc.quer) < 3;
  });
  if (schanzeVorn && k.drift === 0) return { lenken: Math.max(-1, Math.min(1, diff * 2.6)), drift: !k.driftVorher };
  // Wie stark dreht die Strecke in den nächsten `driftBlick` Sekunden? Gemessen an der Fahrzeit, nicht an einer
  // festen Strecke: Bis zum 09.12. galt „0,6 auf 2,2 × Vorausblick“ — auf weiten Kurven wie bei Sofie nie erreicht,
  // die Bots drifteten dort kein einziges Mal.
  const blick = Math.max(8, k.tempo * stil.driftBlick);
  const kommt = ortAufWeg(strecke, s + blick, 0);
  const bogen = winkelDiff(Math.atan2(kommt.tz, kommt.tx), Math.atan2(lage.tz, lage.tx));
  // `driftVorher` am Boden heißt: gerade vom Anhüpfer gelandet, Knopf noch gehalten. Genau dann beginnt der Drift.
  // Bis zum 09.12. ließ der Bot hier los, weil `bodenZeit` noch 0 war — und driftete deshalb nie.
  // Vor der Einfahrt in eine Abkürzung kein Drift: Er trüge den Bot an ihr vorbei (strecke2.test, Scheune).
  const abzweig =
    abkuerzung &&
    fl.neben < 0 &&
    strecke.nebenwege.some((nw) => {
      const d = wegAbstand(strecke, s, nw.sVon);
      return d > -3 && d < blick + 12;
    });
  const drift =
    stil.driftKnick <= 0 || abzweig
      ? false
      : k.drift !== 0
        ? Math.abs(fl.lage.quer) < halb - 1 &&
          (((bogen * k.drift > 0.12 || knick * k.drift > 0.18) && diff * k.drift > -0.12) ||
            // Kurz vor der nächsten Stufe noch halten (mit Gegenlenken): Ein Drift, der knapp davor endet, kostet nur.
            (naechsteStufe(k.ladung) - k.ladung < stil.halten && Math.abs(fl.lage.quer) < halb - 2.5))
        : Math.abs(bogen) > stil.driftKnick && k.tempo > 16 && Math.abs(fl.lage.quer) < halb - 2 && halb > 4.5 && fl.neben < 0 && (k.bodenZeit > 0.4 || k.driftVorher);
  return { lenken: Math.max(-1, Math.min(1, diff * 2.6)), drift };
}

/**
 * Der Suchbot (seit dem 06.12.2026) — der Bot, den der Adapter am Tisch zieht.
 *
 * Der Grundbot in `bot.ts` nimmt die Farbe, die JETZT am meisten bringt, und
 * mauert nach einer festen Schwelle. Niklas fand ihn zu gleichfoermig: Jede
 * Partie gegen ihn fuehlt sich gleich an, weil er aus derselben Lage immer
 * dasselbe tut und nie weiter als einen Zug schaut. Dieser Bot aendert drei
 * Dinge:
 *
 * 1. **Er rechnet voraus.** Alpha-Beta ueber die Farbzuege beider Seiten,
 *    iterativ vertieft und nach KNOTEN begrenzt, nie nach Zeit — eine Uhr
 *    darf ein Spielmodul nicht lesen, und ein Zeitlimit machte denselben Zug
 *    auf einem langsamen Handy zu einem anderen als auf dem Server. Mauern
 *    rechnet er an der Wurzel mit: Die besten Kandidaten aus
 *    `barrierenMoeglich` werden je einzeln durchgesucht und gegen "keine
 *    Mauer" auf derselben Tiefe verglichen.
 * 2. **Er waehlt zwischen fast gleich guten Zuegen per Zufall.** Der Zufall
 *    kommt aus dem Seed der Partie, und zwar ueber die Grautoene (`grau`):
 *    Sie werden aus der Saat gezogen, stehen in JEDER Sicht und verraten
 *    nichts (siehe `GRAUTOENE` in partie.ts). `botAction` bekommt keinen
 *    Seed, und ein neues Sichtfeld mit einem Abkoemmling davon waere bei
 *    Filler gefaehrlich — aus einer 32-Bit-Saat rechnet man das ganze Brett
 *    aus. Gleiche Partie, gleiche Lage → gleicher Zug.
 * 3. **Er hat eine Persoenlichkeit** je Sitz, ebenfalls aus den Grautoenen:
 *    Blocker, Gierig, Sternjaeger, Mauersparer. Sie verschieben Gewichte der
 *    Bewertung, keine Regeln. Alle schlagen den Grundbot, aber verschieden
 *    deutlich — Mauern zurueckzuhalten kostet in Extreme Partien (Zahlen in
 *    werkzeug/MESSUNG-2026-12-06-suchbot.md).
 *
 * Was er NICHT tut: Regeln nachrechnen, die die Sicht schon beantwortet.
 * Welche Mauer erlaubt ist (gelockerte Mauerregel, Grenze je Feld, Pause,
 * mauerfreie Zuege), steht in `barrierenMoeglich`; welche Farbe erlaubt ist,
 * in `gesperrt`. In der Vorausschau braucht er trotzdem ein eigenes
 * Schlucken — dasselbe Flutfuellen wie `schlucke` in partie.ts, nur auf
 * Typed Arrays, weil es zehntausendmal je Zug laeuft. Weicht es einmal ab,
 * schaetzt der Bot schlechter, zieht aber nie etwas Unerlaubtes: Der
 * gewaehlte Zug kommt immer aus der Sicht.
 *
 * Im Nebel kennt er nur seinen Rand und die Sicht des Tisches — nicht die
 * Gegnerflaeche, nicht die Farben dahinter. Dort rechnet er genau einen Zug
 * und schaetzt den naechsten ueber den Erwartungswert des aufgedeckten
 * Randes (`TIEFE_NEBEL` sagt, warum tiefer schlechter war).
 *
 * Gegner der Vorausschau: zu zweit der volle Gegenzug (Minimax), zu dritt
 * und zu viert ziehen die anderen gierig — Minimax ueber vier Sitze waere
 * paranoid und teuer, und gierig ist, wie Menschen dort meist spielen.
 * Gegnerische Mauern spielt die Vorausschau zu zweit im ersten Gegenzug
 * mit (`drohungen`), tiefer nicht; dass der Gegner welche HAT, zaehlt
 * ausserdem die Bewertung ueber den Mauervorrat.
 *
 * Die Spielstaerke (`level`) wertet er nicht aus, wie schon der Grundbot:
 * Er spielt immer, so gut er kann.
 */

import { type FillerAktion, STERN_BONUS, STERN_MAUERN, baueZufall, startEcke } from './partie.js';
import type { FillerSicht } from './sicht.js';

export type Persoenlichkeit = 'blocker' | 'gierig' | 'sternjaeger' | 'mauersparer';

/** Reihenfolge ist Teil des Determinismus: Index = Hash modulo Laenge. */
export const PERSOENLICHKEITEN: readonly Persoenlichkeit[] = [
  'blocker',
  'gierig',
  'sternjaeger',
  'mauersparer',
];

/** Was eine Persoenlichkeit an der Bewertung verschiebt. */
interface Gewichte {
  /** Gewicht freier Felder, die ich zuerst erreiche. */
  readonly gebietMein: number;
  /** Gewicht freier Felder, die der Gegner zuerst erreicht (abgezogen). */
  readonly gebietSein: number;
  /** Wert einer Mauer im Vorrat zu Beginn der Partie, in Feldern ... */
  readonly mauerFrueh: number;
  /** ... und wenn das Brett voll ist; dazwischen linear nach Fortschritt. */
  readonly mauerSpaet: number;
  /** So viel muss eine Mauer die Suche verbessern, damit sie gebaut wird ... */
  readonly mauerMarge: number;
  /**
   * ... und so viel mehr am Anfang der Partie, linear abnehmend bis das
   * Brett halb voll ist. Nur der Mauersparer hat hier etwas: Ein hoeherer
   * Vorratswert allein (`mauerFrueh`) aenderte fast nichts — in Extreme
   * bringt eine gute Mauer per Wegterm mehr als vier Felder, und so baute
   * der Mauersparer genauso frueh wie alle anderen.
   */
  readonly margeFrueh: number;
  /**
   * So viele Mauerkandidaten werden durchsucht (die besten nach Vorpruefung).
   * Mehr ist nicht besser: Sie teilen sich das Restbudget, und acht statt
   * fuenf brachen so oft ab, dass der Blocker in Extreme von 68 auf 56 %
   * fiel (06.12.2026).
   */
  readonly mauerKandidaten: number;
  /** Zusatz je freiem Stern, den ich zuerst erreiche (bzw. abzug fuer den Gegner). */
  readonly stern: number;
  /** Zusatz je Feld, das der erste Zug sofort einbringt. */
  readonly gier: number;
}

/*
 * Die Zahlen sind mit werkzeug/suchbot-duell.mjs gegen den Grundbot
 * eingestellt (siehe werkzeug/MESSUNG-2026-12-06-suchbot.md). Grundwerte: Gebiet
 * zaehlt weniger als ein gehaltenes Feld, weil es nur "zuerst erreichbar"
 * heisst und nicht "sicher"; eine Mauer im Vorrat ist am Anfang mehr wert als
 * am Ende, weil sie dann noch einen ganzen Weg umleiten kann.
 */
const GEWICHTE: Readonly<Record<Persoenlichkeit, Gewichte>> = {
  // Mauert frueh und billig, bewertet das Gebiet des Gegners schaerfer als das eigene.
  blocker: {
    gebietMein: 0.7,
    gebietSein: 0.95,
    mauerFrueh: 0.6,
    mauerSpaet: 0.2,
    mauerMarge: 0.15,
    mauerKandidaten: 5,
    margeFrueh: 0,
    stern: 0,
    gier: 0,
  },
  // Nimmt, was sofort da ist; mauert nur, wenn es sich deutlich lohnt.
  gierig: {
    gebietMein: 0.75,
    gebietSein: 0.7,
    mauerFrueh: 1.2,
    mauerSpaet: 0.4,
    mauerMarge: 1.0,
    mauerKandidaten: 4,
    margeFrueh: 0,
    stern: 0,
    gier: 0.3,
  },
  // Zieht zu den Sternen (Punkt UND Mauer), schaetzt Mauern entsprechend.
  sternjaeger: {
    gebietMein: 0.75,
    gebietSein: 0.75,
    mauerFrueh: 1.0,
    mauerSpaet: 0.4,
    mauerMarge: 0.5,
    mauerKandidaten: 5,
    margeFrueh: 0,
    stern: 1.5,
    gier: 0,
  },
  // Haelt den Vorrat: Eine Mauer kostet frueh viel, im Endspiel fast nichts.
  mauersparer: {
    gebietMein: 0.75,
    gebietSein: 0.8,
    mauerFrueh: 4,
    mauerSpaet: 0.25,
    mauerMarge: 0.4,
    mauerKandidaten: 5,
    margeFrueh: 1.5,
    stern: 0,
    gier: 0,
  },
};

/**
 * Knotenbudget je Zug, fuer alles zusammen. Ein Knoten ist ein Schlucken oder
 * eine Bewertung, beides etwa ein Durchlauf ueber das Brett. FARB_ANTEIL
 * davon bekommt die Farbsuche; was sie uebrig laesst, teilen sich
 * Vorpruefung und Suche der Mauerkandidaten. Ein festes Gesamtbudget statt
 * einem je Teil, weil nur so die Zugzeit eine Obergrenze hat: Mit je 1500
 * Knoten fuer acht Mauerkandidaten brauchte ein Extreme-Zug am Rechner bis
 * zu 0,4 s — am Handy waeren das ueber eine Sekunde gewesen.
 */
export const KNOTEN = 9000;
const FARB_ANTEIL = 0.6;
/** Tiefe, auf der Mauerkandidaten gegen "keine Mauer" verglichen werden. */
const MAUER_TIEFE = 3;

/** Tiefer als so viele Halbzuege sucht er nie, auch wenn das Budget reicht. */
const TIEFE_MAX = 10;
/**
 * Im Nebel genau ein Zug — plus der Erwartungswert des Verdeckten, siehe
 * `bewerte`. Tiefer war gemessen schlechter (06.12.2026, 200 Partien: Tiefe 2
 * gewann 35,5 % gegen den Grundbot, Tiefe 1 gewann 51 %): Die Vorausschau
 * kann nur bekannte Felder schlucken und zieht deshalb Zuege vor, die
 * Sichtbares einsammeln, statt Neues aufzudecken — genau verkehrt herum.
 * Ein Zug weiter laesst sich im Nebel nicht ehrlich rechnen, nur schaetzen.
 */
const TIEFE_NEBEL = 1;

/**
 * Zuege, deren Wert hoechstens so weit unter dem besten liegt, gelten als
 * gleich gut; aus ihnen zieht der Zufall. Ein Drittel Feld: kleiner, als ein
 * Zug je ausmacht, gross genug, dass Gleichstaende wirklich gleich sind.
 */
const GLEICH_GUT = 0.34;
/**
 * Im Nebel enger: Dort unterscheiden sich Zuege oft nur im Randterm (ein
 * halbes verdecktes Feld), und ein Fenster von einem Drittel Feld machte
 * den gezielten Zug zum Muenzwurf — gemessen bei sonst gleichen
 * Einstellungen 14 % statt 32 % Siege gegen den Grundbot.
 */
const GLEICH_GUT_NEBEL = 0.05;
const fenster = (b: { readonly nebel: boolean }) => (b.nebel ? GLEICH_GUT_NEBEL : GLEICH_GUT);

const UNERREICHT = 0x3fff;

/**
 * Der Wegterm der Bewertung: Jedes freie Feld, das ein Sitz in d <= WEG_TIEFE
 * Zuegen erreicht, zaehlt (WEG_TIEFE + 1 - d) * WEG_GEWICHT fuer ihn. Das ist
 * dieselbe Idee wie der Wegterm des Grundbots (bot.ts) und der Teil, der
 * Extreme traegt: Das reine "wer ist zuerst da" sieht nicht, dass eine
 * Mauerreihe vor dem eigenen Rand den naechsten Zuegen die Felder nimmt —
 * gemessen 51 % Siege ohne, 78 % mit (WEG_TIEFE 4, Gewicht 0,3; 0,1 bis
 * 1,0 und Tiefe 2 bis 4 lagen alle darunter).
 */
const WEG_TIEFE = 4;
const WEG_GEWICHT = 0.3;

/**
 * Zu dritt und zu viert zaehlen die Gegner mit dem 1,5-fachen ihres
 * Schnitts (bei drei Gegnern: die halbe Summe). Gemessen gegen drei
 * Grundbots, 120 Partien: der staerkste allein 37,5 %, der Schnitt 44 %,
 * 1,5 x Schnitt 50 %, 2 x Schnitt 42 % Siege.
 */
const GEGNER_ANTEIL = 1.5;

export interface SuchOptionen {
  /** Feste Persoenlichkeit statt der aus der Saat (Tests, Messung). */
  readonly persoenlichkeit?: Persoenlichkeit;
  /** Knotenbudget des ganzen Zuges statt KNOTEN (Tests, Messung). */
  readonly knoten?: number;
}

// ---------------------------------------------------------------------------
// Zufall aus der Saat
// ---------------------------------------------------------------------------

/** FNV-1a ueber die Grautoene und ein paar Zahlen — reine Funktion der Partie. */
function hashVon(grau: readonly number[], zahlen: readonly number[]): number {
  let h = 0x811c9dc5;
  const mische = (x: number) => {
    h ^= x & 0xff;
    h = Math.imul(h, 0x01000193);
    h ^= (x >>> 8) & 0xff;
    h = Math.imul(h, 0x01000193);
  };
  for (const g of grau) mische(g);
  for (const z of zahlen) mische(z + 0x100);
  return h >>> 0;
}

/**
 * Die Persoenlichkeit eines Sitzes in dieser Partie. Haengt nur an den
 * Grautoenen (also der Saat) und am Sitz — sie wechselt nicht mitten in der
 * Partie, und zwei Bots am selben Tisch haben meist verschiedene.
 */
export function persoenlichkeitVon(sicht: FillerSicht): Persoenlichkeit {
  const h = hashVon(sicht.grau, [sicht.ich ?? 0, 0x5e]);
  return PERSOENLICHKEITEN[h % PERSOENLICHKEITEN.length]!;
}

// ---------------------------------------------------------------------------
// Brett und Lage
// ---------------------------------------------------------------------------

/** Was sich in der Vorausschau nicht aendert (ausser den Mauern an der Wurzel). */
interface Brett {
  readonly n: number;
  readonly spalten: number;
  /** Je Platz vier Nachbarn, -1 fuer Rand oder Mauer. */
  readonly nb: Int32Array;
  readonly stern: Uint8Array;
  /** Die Sitze, die in der Vorausschau ziehen, in Zugreihenfolge (aufsteigend, reihum). */
  readonly sitze: readonly number[];
  /**
   * Alle, die noch mitspielen — ihre Gebietsfarben sind gesperrt. Im Nebel
   * mehr als `sitze`: Der Gegner zieht in der Vorausschau nicht, seine Farbe
   * bleibt trotzdem fuer mich gesperrt.
   */
  readonly mitspieler: readonly number[];
  readonly ich: number;
  readonly nebel: boolean;
  /**
   * Je Platz 0..1: wie nah er an der naechsten gegnerischen Startecke liegt
   * (1 = dort). Nur der Nebel braucht das, siehe NEBEL_MITTE.
   */
  readonly naehe: Float64Array;
  readonly zuschlag: Readonly<Record<number, number>>;
  readonly gw: Gewichte;
  /**
   * Darf der Gegner im naechsten Zug mauern (zu zweit, offen, Vorrat und
   * Eroeffnung erlauben es, keine Pause)? Dann spielt die Vorausschau seine
   * gefaehrlichsten Mauern mit, siehe `drohungen`.
   */
  readonly gegnerMauert: boolean;
  /** Mauern je Feld (Extreme), 0 = keine Grenze. */
  readonly jeFeld: number;
  /** Zwischenspeicher der Drohungen je Lage — die Wurzelkinder bleiben ueber alle Tiefen dieselben. */
  readonly drohSpeicher: WeakMap<Lage, { nb: Int32Array; liste: Drohung[] }>;
}

/** Eine Mauer des Gegners, wie die Vorausschau sie spielt: neues Brett, neue Lage. */
interface Drohung {
  readonly nb: Int32Array;
  readonly lage: Lage;
}

interface Lage {
  /** -1 = frei, sonst Sitznummer. */
  readonly besitzer: Int8Array;
  /** -1 = unbekannt (Nebel). */
  readonly feld: Int8Array;
  readonly farbe: Int8Array;
  readonly punkte: Float64Array;
  readonly mauern: Int16Array;
  /** Wie viele Felder schon jemandem gehoeren — der Fortschritt der Partie. */
  readonly belegt: number;
}

const RICHTUNGEN = 4;

function baueNachbarn(spalten: number, zeilen: number, mauern: Iterable<readonly [number, number]>) {
  const n = spalten * zeilen;
  const nb = new Int32Array(n * RICHTUNGEN).fill(-1);
  for (let p = 0; p < n; p++) {
    const x = p % spalten;
    const y = (p - x) / spalten;
    if (x > 0) nb[p * 4] = p - 1;
    if (x < spalten - 1) nb[p * 4 + 1] = p + 1;
    if (y > 0) nb[p * 4 + 2] = p - spalten;
    if (y < zeilen - 1) nb[p * 4 + 3] = p + spalten;
  }
  for (const [a, b] of mauern) sperre(nb, a, b);
  return nb;
}

/** Eine Mauer zwischen a und b eintragen (auf einer Kopie, wo noetig). */
function sperre(nb: Int32Array, a: number, b: number): void {
  for (let r = 0; r < RICHTUNGEN; r++) {
    if (nb[a * 4 + r] === b) nb[a * 4 + r] = -1;
    if (nb[b * 4 + r] === a) nb[b * 4 + r] = -1;
  }
}

// Arbeitsspeicher, einmal je Brettgroesse — die Suche ruft das Schlucken
// zehntausendmal, und je Aufruf neue Arrays waeren der halbe Aufwand.
let stapel = new Int32Array(0);
let naechste = new Int32Array(0);
let abstaende: Int16Array[] = [];
function sorgeFuer(n: number, sitze: number): void {
  if (stapel.length < n * 2) {
    stapel = new Int32Array(n * 2);
    naechste = new Int32Array(n * 2);
  }
  while (abstaende.length < sitze) abstaende.push(new Int16Array(0));
  for (let i = 0; i < sitze; i++) if (abstaende[i]!.length < n) abstaende[i] = new Int16Array(n);
}

/** Der Farbzug `f` fuer `sitz`: neue Lage und was er einbrachte (Felder). */
function schlucke(
  b: Brett,
  nb: Int32Array,
  l: Lage,
  sitz: number,
  f: number,
): { lage: Lage; gewinn: number } {
  const besitzer = l.besitzer.slice();
  const feld = l.feld.slice();
  let oben = 0;
  for (let p = 0; p < b.n; p++) if (besitzer[p] === sitz) stapel[oben++] = p;
  let gewinn = 0;
  let sterne = 0;
  // Die eigenen Felder bleiben unten im Stapel liegen; neu geschluckte
  // kommen obendrauf und werden abgearbeitet. Am Ende stehen ALLE eigenen
  // Felder im Stapel — fuer das Umfaerben.
  let kopf = 0;
  while (kopf < oben) {
    const p = stapel[kopf++]!;
    for (let r = 0; r < RICHTUNGEN; r++) {
      const q = nb[p * 4 + r]!;
      if (q < 0 || besitzer[q] !== -1 || feld[q] !== f) continue;
      besitzer[q] = sitz;
      stapel[oben++] = q;
      gewinn++;
      if (b.stern[q]) sterne++;
    }
  }
  for (let i = 0; i < oben; i++) feld[stapel[i]!] = f;
  const farbe = l.farbe.slice();
  farbe[sitz] = f;
  const punkte = l.punkte.slice();
  punkte[sitz] = punkte[sitz]! + gewinn + sterne * STERN_BONUS;
  let mauern = l.mauern;
  if (sterne > 0) {
    mauern = l.mauern.slice();
    mauern[sitz] = mauern[sitz]! + sterne * STERN_MAUERN;
  }
  return {
    lage: { besitzer, feld, farbe, punkte, mauern, belegt: l.belegt + gewinn },
    gewinn: gewinn + sterne * STERN_BONUS,
  };
}

/**
 * Zugabstand je freiem Platz fuer einen Sitz: 0-1-Breitensuche wie der
 * Wegterm im Grundbot. Ein freies Nachbarfeld kostet einen Zug, ausser es hat
 * dieselbe (bekannte) Farbe wie das freie Feld davor — das kaeme im selben
 * Zug mit. Fremdes Gebiet und Mauern sperren.
 */
function zugAbstand(b: Brett, nb: Int32Array, l: Lage, sitz: number, d: Int16Array): void {
  d.fill(UNERREICHT, 0, b.n);
  let laenge = 0;
  for (let p = 0; p < b.n; p++) {
    if (l.besitzer[p] === sitz) {
      d[p] = 0;
      stapel[laenge++] = p;
    }
  }
  let jetzt = stapel;
  let spaeter = naechste;
  let ebene = 0;
  while (laenge > 0) {
    let neu = 0;
    for (let i = 0; i < laenge; i++) {
      const p = jetzt[i]!;
      if (d[p]! < ebene) continue;
      const frei = l.besitzer[p] === -1;
      const fp = l.feld[p]!;
      for (let r = 0; r < RICHTUNGEN; r++) {
        const q = nb[p * 4 + r]!;
        if (q < 0 || l.besitzer[q] !== -1) continue;
        const gratis = frei && fp >= 0 && l.feld[q] === fp;
        const nd = ebene + (gratis ? 0 : 1);
        if (nd >= d[q]!) continue;
        d[q] = nd;
        if (gratis) jetzt[laenge++] = q;
        else spaeter[neu++] = q;
      }
    }
    const tausch = jetzt;
    jetzt = spaeter;
    spaeter = tausch;
    laenge = neu;
    ebene++;
  }
}

/** Fortschritt 0..1: wie voll das Brett ist. */
const fortschritt = (b: Brett, l: Lage) => l.belegt / b.n;

/**
 * Die Bewertung aus meiner Sicht, in Feldern.
 *
 * Offen: Punkte plus "Gebiet" — jedes freie Feld gehoert dem, der es in den
 * wenigsten Zuegen erreicht (bei Gleichstand niemandem) —, plus Mauervorrat,
 * plus der Sternzusatz der Persoenlichkeit. Gegner zu dritt und zu viert
 * gehen als halbe Summe ein (GEGNER_ANTEIL).
 *
 * Dazu der Wegterm (WEG_GEWICHT): wer in den naechsten Zuegen wie viel
 * erreicht.
 *
 * Im Nebel: eigene Punkte plus der Wert des verdeckten Randes (NEBEL_RAND)
 * und ein wenig Reichweite. Verdeckte Felder zaehlen als ein Feld — mehr
 * weiss niemand ueber sie.
 */
function bewerte(b: Brett, nb: Int32Array, l: Lage): number {
  const gw = b.gw;
  const sitze = b.sitze;
  const ich = b.ich;
  const mauerWert = gw.mauerFrueh + (gw.mauerSpaet - gw.mauerFrueh) * fortschritt(b, l);
  const punkteVon = (s: number) => l.punkte[s]! + (b.zuschlag[s] ?? 0);

  if (b.nebel) {
    const d = abstaende[0]!;
    zugAbstand(b, nb, l, ich, d);
    let reich = 0;
    let rand = 0;
    for (let p = 0; p < b.n; p++) {
      if (l.besitzer[p] !== -1) continue;
      const a = d[p]!;
      if (a === 1 && l.feld[p] === -1) rand += 1 + NEBEL_MITTE * b.naehe[p]!;
      if (a >= 1 && a <= 3) reich += (4 - a) / 3;
    }
    return punkteVon(ich) + NEBEL_REICH * reich + NEBEL_RAND * rand;
  }

  for (let i = 0; i < sitze.length; i++) zugAbstand(b, nb, l, sitze[i]!, abstaende[i]!);
  const gebiet = new Float64Array(sitze.length);
  const sternZu = new Float64Array(sitze.length);
  const weg = new Float64Array(sitze.length);
  for (let p = 0; p < b.n; p++) {
    if (l.besitzer[p] !== -1) continue;
    let best = UNERREICHT;
    let wer = -1;
    for (let i = 0; i < sitze.length; i++) {
      const a = abstaende[i]![p]!;
      if (a <= WEG_TIEFE) weg[i] = weg[i]! + (WEG_TIEFE + 1 - a);
      if (a < best) {
        best = a;
        wer = i;
      } else if (a === best) wer = -1;
    }
    if (wer < 0) continue;
    const istStern = b.stern[p] === 1;
    gebiet[wer] = gebiet[wer]! + (istStern ? 1 + STERN_BONUS : 1);
    if (istStern) sternZu[wer] = sternZu[wer]! + 1;
  }

  const meinIndex = sitze.indexOf(ich);
  const meinWert =
    punkteVon(ich) +
    gw.gebietMein * gebiet[meinIndex]! +
    mauerWert * l.mauern[ich]! +
    gw.stern * sternZu[meinIndex]! +
    WEG_GEWICHT * weg[meinIndex]!;
  let staerkster = -Infinity;
  let summe = 0;
  let anzahl = 0;
  for (let i = 0; i < sitze.length; i++) {
    if (i === meinIndex) continue;
    const s = sitze[i]!;
    const w =
      punkteVon(s) +
      gw.gebietSein * gebiet[i]! +
      mauerWert * l.mauern[s]! +
      gw.stern * sternZu[i]! +
      WEG_GEWICHT * weg[i]!;
    staerkster = Math.max(staerkster, w);
    summe += w;
    anzahl++;
  }
  if (anzahl === 0) return meinWert;
  const gegner = anzahl === 1 ? staerkster : (GEGNER_ANTEIL * summe) / anzahl;
  return meinWert - gegner;
}

// ---------------------------------------------------------------------------
// Suche
// ---------------------------------------------------------------------------

class Abbruch extends Error {}

interface Suche {
  knoten: number;
  readonly budget: number;
}

function zaehle(s: Suche): void {
  if (++s.knoten > s.budget) throw new Abbruch();
}

/**
 * Was der Nebel-Rand wert ist. Ein verdecktes Feld direkt am eigenen Rand
 * ist die Hoffnung auf den naechsten Zug: Es hat mit einer von k Farben die,
 * die ich dann nehme — und je mehr davon, desto groesser das Beste. Je
 * Feld NEBEL_RAND, und naeher an einer gegnerischen Ecke um bis zu
 * NEBEL_MITTE mehr: Dort liegen die umkaempften Felder, die Ecke hinter mir
 * holt mir ohnehin niemand. NEBEL_REICH zaehlt dazu, was in bis zu drei
 * Zuegen erreichbar ist, naeheres staerker. Eingestellt am 06.12.2026 gegen
 * den Grundbot (100 Saaten): ohne Mitte 46 %, mit 51 % Siegen.
 */
const NEBEL_RAND = 0.5;
const NEBEL_MITTE = 1;
const NEBEL_REICH = 0.1;

/** Wer nach `sitz` zieht — in der Vorausschau. */
function nach(b: Brett, sitz: number): number {
  const i = b.sitze.indexOf(sitz);
  return b.sitze[(i + 1) % b.sitze.length]!;
}

/** Freie Farben fuer den Sitz, der dran ist: alle ausser den Gebietsfarben der Mitspieler. */
function freieFarben(b: Brett, l: Lage, farbzahl: number): number[] {
  const raus: number[] = [];
  for (let f = 0; f < farbzahl; f++) {
    let gesperrt = false;
    for (const s of b.mitspieler) if (l.farbe[s] === f) gesperrt = true;
    if (!gesperrt) raus.push(f);
  }
  return raus;
}

/** Gibt es noch ein freies Feld? Sonst ist die Partie in der Vorausschau zu Ende. */
function nochFrei(b: Brett, l: Lage): boolean {
  return l.belegt < b.n;
}

/** Wie viele gegnerische Mauern die Vorausschau je Lage durchspielt. */
const DROHUNGEN = 2;

/** Freie Felder, die die Sitze aus `von` ueber freie Felder erreichen (ohne Mauern zu queren). */
function erreichbareFreie(b: Brett, nb: Int32Array, l: Lage, von: readonly number[]): number {
  const gesehen = new Uint8Array(b.n);
  let oben = 0;
  for (let p = 0; p < b.n; p++) {
    if (l.besitzer[p] !== -1 && von.includes(l.besitzer[p]!)) {
      gesehen[p] = 1;
      stapel[oben++] = p;
    }
  }
  let zahl = 0;
  while (oben > 0) {
    const p = stapel[--oben]!;
    for (let r = 0; r < RICHTUNGEN; r++) {
      const q = nb[p * 4 + r]!;
      if (q < 0 || gesehen[q] || l.besitzer[q] !== -1) continue;
      gesehen[q] = 1;
      zahl++;
      stapel[oben++] = q;
    }
  }
  return zahl;
}

/**
 * Die gefaehrlichsten Mauern, die der Gegner jetzt setzen koennte.
 *
 * Warum ueberhaupt: In Extreme entscheidet sich fast jede Partie daran, wer
 * wen einmauert — Endstaende wie 10 zu 130 nach vierzehn Zuegen. Ohne diese
 * Funktion rechnete der Bot, als baute nur er Mauern, und lief sehenden
 * Auges in Engstellen (Messung 06.12.2026: Extreme 50 % gegen den Grundbot,
 * Klar 91 %).
 *
 * Welche Mauer der Gegner setzen DARF, steht in keiner Sicht (nur die
 * eigenen). Hier wird deshalb nachgerechnet — aber nur fuer die Vorhersage,
 * nie fuer einen eigenen Zug: Regel 1 (eine Seite frei), Regel 3 (Platz je
 * Feld) und die gelockerte Regel 2 (kein Feld wird fuer alle unerreichbar,
 * ich behalte ein freies Feld). Weicht das von partie.ts ab, schaetzt der
 * Bot eine Drohung falsch ein; einen falschen Zug macht er dadurch nicht.
 *
 * Gesucht wird nur an Kanten vor meinem Rand (Felder, die ich in hoechstens
 * zwei Zuegen erreiche) — dort sitzen die Mauern, die mir weh tun, und es
 * sind ein Zehntel aller Kanten. Bewertet wird statisch; die DROHUNGEN
 * besten, die die Regeln erlauben, spielt die Suche aus.
 */
function drohungen(b: Brett, nb: Int32Array, l: Lage, gegner: number, s: Suche): Drohung[] {
  const gemerkt = b.drohSpeicher.get(l);
  if (gemerkt && gemerkt.nb === nb) return gemerkt.liste;
  const d = abstaende[b.sitze.length]!;
  zugAbstand(b, nb, l, b.ich, d);
  const lage: Lage = {
    ...l,
    mauern: (() => {
      const m = l.mauern.slice();
      m[gegner] = m[gegner]! - 1;
      return m;
    })(),
  };
  const offen = (p: number) => {
    let zu = 0;
    for (let r = 0; r < RICHTUNGEN; r++) if (nb[p * 4 + r]! < 0) zu++;
    return zu;
  };
  const geprueft = new Set<number>();
  const kandidaten: { a: number; c: number; wert: number; nb: Int32Array }[] = [];
  for (let p = 0; p < b.n; p++) {
    if (l.besitzer[p] !== -1 || d[p]! > 2) continue;
    for (let r = 0; r < RICHTUNGEN; r++) {
      const q = nb[p * 4 + r]!;
      if (q < 0) continue;
      const schluessel = p < q ? p * b.n + q : q * b.n + p;
      if (geprueft.has(schluessel)) continue;
      geprueft.add(schluessel);
      if (b.jeFeld > 0 && (offen(p) >= b.jeFeld || offen(q) >= b.jeFeld)) continue;
      const neu = nb.slice();
      sperre(neu, p, q);
      zaehle(s);
      kandidaten.push({ a: p, c: q, wert: bewerte(b, neu, lage), nb: neu });
    }
  }
  // Der Gegner will MEINEN Wert druecken.
  kandidaten.sort((x, y) => x.wert - y.wert || x.a - y.a || x.c - y.c);
  const liste: Drohung[] = [];
  const alleSitze = b.sitze;
  const vorherAlle = erreichbareFreie(b, nb, l, alleSitze);
  const ohneWand = bewerte(b, nb, lage);
  for (const k of kandidaten) {
    if (liste.length >= DROHUNGEN) break;
    // Was mir nicht schadet, baut er nicht — weiter unten kommt nichts mehr.
    if (k.wert >= ohneWand - 1e-9) break;
    if (erreichbareFreie(b, k.nb, l, alleSitze) < vorherAlle) continue;
    if (erreichbareFreie(b, k.nb, l, [b.ich]) === 0) continue;
    liste.push({ nb: k.nb, lage });
  }
  b.drohSpeicher.set(l, { nb, liste });
  return liste;
}

/**
 * Alpha-Beta, Wert immer aus MEINER Sicht. `sitz` ist dran.
 * Zu zweit sucht der Gegner voll (minimiert); zu mehrt zieht er gierig;
 * im Nebel zieht er gar nicht (die Vorausschau kennt nur meine Zuege).
 */
function alphaBeta(
  b: Brett,
  nb: Int32Array,
  l: Lage,
  sitz: number,
  tiefe: number,
  alpha: number,
  beta: number,
  farbzahl: number,
  s: Suche,
  halbzug: number,
): number {
  if (tiefe === 0 || !nochFrei(b, l)) {
    zaehle(s);
    return bewerte(b, nb, l);
  }
  const farben = freieFarben(b, l, farbzahl);
  const kinder: { lage: Lage; gewinn: number }[] = [];
  for (const f of farben) {
    zaehle(s);
    kinder.push(schlucke(b, nb, l, sitz, f));
  }
  // Gute Zuege zuerst: Alpha-Beta schneidet dann am meisten ab.
  const ordnung = kinder.map((_, i) => i).sort((x, y) => kinder[y]!.gewinn - kinder[x]!.gewinn || x - y);
  const weiter = nach(b, sitz);

  if (sitz === b.ich) {
    let wert = -Infinity;
    for (const i of ordnung) {
      const v = alphaBeta(b, nb, kinder[i]!.lage, weiter, tiefe - 1, alpha, beta, farbzahl, s, halbzug + 1);
      if (v > wert) wert = v;
      if (wert > alpha) alpha = wert;
      if (alpha >= beta) break;
    }
    return wert;
  }
  if (b.sitze.length > 2) {
    // Gierig: der Zug mit dem groessten Gewinn, bei Gleichstand die kleinste Farbe.
    return alphaBeta(b, nb, kinder[ordnung[0]!]!.lage, weiter, tiefe - 1, alpha, beta, farbzahl, s, halbzug + 1);
  }
  let wert = Infinity;
  for (const i of ordnung) {
    const v = alphaBeta(b, nb, kinder[i]!.lage, weiter, tiefe - 1, alpha, beta, farbzahl, s, halbzug + 1);
    if (v < wert) wert = v;
    if (wert < beta) beta = wert;
    if (alpha >= beta) return wert;
  }
  /*
   * Seine Antwort auf meinen Zug darf eine Mauer enthalten — nur im ersten
   * Gegenzug, tiefer waere es zu teuer, und dort zaehlt die Bedrohung am
   * meisten. Danach faerbt er wie sonst.
   */
  if (halbzug === 1 && b.gegnerMauert && l.mauern[sitz]! > 0) {
    for (const droh of drohungen(b, nb, l, sitz, s)) {
      for (const f of farben) {
        zaehle(s);
        const kind = schlucke(b, droh.nb, droh.lage, sitz, f);
        const v = alphaBeta(b, droh.nb, kind.lage, weiter, tiefe - 1, alpha, beta, farbzahl, s, halbzug + 1);
        if (v < wert) wert = v;
        if (wert < beta) beta = wert;
        if (alpha >= beta) return wert;
      }
    }
  }
  return wert;
}

interface Wurzelwert {
  readonly farbe: number;
  readonly wert: number;
  readonly gewinn: number;
}

/**
 * Die Wurzel einer Tiefe: jeder eigene Farbzug mit seinem Wert. Gesucht wird
 * mit einem Fenster knapp unter dem bisher besten — was darunter faellt, ist
 * ohnehin nicht "gleich gut", und sein genauer Wert interessiert nicht.
 */
interface Wurzelkind {
  readonly f: number;
  readonly lage: Lage;
  readonly gewinn: number;
}

/** Die eigenen Farbzuege an der Wurzel, beste zuerst — einmal je Suche, nicht je Tiefe. */
function wurzelkinder(b: Brett, nb: Int32Array, l: Lage, farben: readonly number[]): Wurzelkind[] {
  const kinder = farben.map((f) => ({ f, ...schlucke(b, nb, l, b.ich, f) }));
  return kinder.sort((x, y) => y.gewinn - x.gewinn || x.f - y.f);
}

function wurzel(
  b: Brett,
  nb: Int32Array,
  kinder: readonly Wurzelkind[],
  tiefe: number,
  farbzahl: number,
  s: Suche,
): Wurzelwert[] {
  const raus: Wurzelwert[] = [];
  let bester = -Infinity;
  const weiter = b.nebel ? b.ich : nach(b, b.ich);
  for (const k of kinder) {
    // Der Gierzusatz kommt erst nach der Suche dazu, also gehoert er auch
    // vorher aus dem Fenster heraus — sonst schnitte es einen Zug ab, den
    // erst der Zusatz zu einem gleich guten macht.
    const zusatz = b.gw.gier * k.gewinn;
    const untere = bester - fenster(b) - zusatz - 1e-9;
    const v = alphaBeta(b, nb, k.lage, weiter, tiefe - 1, untere, Infinity, farbzahl, s, 1) + zusatz;
    if (v > bester) bester = v;
    raus.push({ farbe: k.f, wert: v, gewinn: k.gewinn });
  }
  return raus;
}

/** Iterativ vertiefen, bis Budget oder Tiefe erschoepft sind. Je Tiefe die Wurzelwerte. */
function vertiefe(
  b: Brett,
  nb: Int32Array,
  l: Lage,
  farben: readonly number[],
  farbzahl: number,
  budget: number,
  tiefeMax: number,
): { jeTiefe: Wurzelwert[][]; verbraucht: number } {
  const s: Suche = { knoten: 0, budget };
  const jeTiefe: Wurzelwert[][] = [];
  const kinder = wurzelkinder(b, nb, l, farben);
  s.knoten += kinder.length;
  for (let tiefe = 1; tiefe <= tiefeMax; tiefe++) {
    try {
      jeTiefe[tiefe] = wurzel(b, nb, kinder, tiefe, farbzahl, s);
    } catch (e) {
      if (e instanceof Abbruch) break;
      throw e;
    }
    // Die Partie ist in dieser Tiefe schon zu Ende gerechnet — tiefer bringt nichts.
    if (s.knoten > budget) break;
  }
  return { jeTiefe, verbraucht: Math.min(s.knoten, budget) };
}

const bestesVon = (werte: readonly Wurzelwert[]) =>
  werte.reduce((m, w) => Math.max(m, w.wert), -Infinity);

// ---------------------------------------------------------------------------
// Der Zug
// ---------------------------------------------------------------------------

/** Die Lage aus der Sicht lesen. */
function leseSicht(sicht: FillerSicht, gw: Gewichte) {
  const { spalten, zeilen } = sicht;
  const n = spalten * zeilen;
  const ich = sicht.ich ?? 0;
  const ausgeschieden = sicht.ausgeschieden ?? [];
  const sitze = Object.keys(sicht.punkte)
    .map(Number)
    .filter((s) => !ausgeschieden.includes(s))
    .sort((x, y) => x - y);
  const hoechster = Math.max(ich, ...Object.keys(sicht.punkte).map(Number)) + 1;
  const nebel = sicht.variante === 'nebel';
  const nb = baueNachbarn(spalten, zeilen, sicht.barrieren);
  const stern = new Uint8Array(n);
  for (const p of sicht.sterne ?? []) stern[p] = 1;
  const besitzer = new Int8Array(n);
  const feld = new Int8Array(n);
  let belegt = 0;
  for (let p = 0; p < n; p++) {
    const wer = sicht.besitzer[p];
    besitzer[p] = wer === null || wer === undefined ? -1 : wer;
    if (besitzer[p] !== -1) belegt++;
    const f = sicht.feld[p];
    feld[p] = f === null || f === undefined ? -1 : f;
  }
  /*
   * Im Nebel ist "belegt" nur, was ich sehe. Der Fortschritt wird dort nur
   * fuer den Mauerwert gebraucht, und Mauern gibt es im Nebel nicht.
   */
  const farbe = new Int8Array(hoechster).fill(-1);
  const punkte = new Float64Array(hoechster);
  const mauern = new Int16Array(hoechster);
  for (const [s, f] of Object.entries(sicht.farbe)) farbe[Number(s)] = f;
  for (const [s, pkt] of Object.entries(sicht.punkte)) punkte[Number(s)] = pkt;
  for (const [s, m] of Object.entries(sicht.barrierenUebrig ?? {})) mauern[Number(s)] = m;
  const zuschlag: Record<number, number> = {};
  if (sicht.punkteZuschlagSitz1) zuschlag[sicht.nachziehender ?? 1] = sicht.punkteZuschlagSitz1;
  // Ein Abstandsfeld mehr als Sitze: das letzte gehoert `drohungen`.
  sorgeFuer(n, sitze.length + 1);
  const naehe = new Float64Array(n);
  const weit = spalten + zeilen - 2;
  for (const s of sitze) {
    if (s === ich) continue;
    const e = startEcke(s, spalten, zeilen);
    for (let p = 0; p < n; p++) {
      const d = Math.abs((p % spalten) - (e % spalten)) + Math.abs(Math.floor(p / spalten) - Math.floor(e / spalten));
      naehe[p] = Math.max(naehe[p]!, 1 - d / weit);
    }
  }
  const brett: Brett = {
    n,
    naehe,
    spalten,
    nb,
    stern,
    // Im Nebel spielt die Vorausschau allein: nur ich ziehe.
    sitze: nebel ? [ich] : sitze,
    mitspieler: sitze,
    ich,
    nebel,
    zuschlag,
    gw,
    gegnerMauert:
      !nebel &&
      sitze.length === 2 &&
      (sicht.mauernJeZug ?? 0) > 0 &&
      // Der Gegner zieht einen Zug spaeter: dann ist die Eroeffnung um eins kuerzer.
      (sicht.mauerSperre ?? 0) <= 1 &&
      !sitze.some((s) => s !== ich && (sicht.mauerPause ?? []).includes(s)),
    jeFeld: sicht.mauernJeFeld ?? 0,
    drohSpeicher: new WeakMap(),
  };
  const lage: Lage = { besitzer, feld, farbe, punkte, mauern, belegt };
  return { brett, lage };
}

/**
 * Der Zug des Suchbots: eine Mauer (dann ruft der Tisch ihn im selben Zug
 * noch einmal) oder eine Farbe.
 */
export function suchZug(sicht: FillerSicht, optionen: SuchOptionen = {}): FillerAktion {
  const art = optionen.persoenlichkeit ?? persoenlichkeitVon(sicht);
  const gw = GEWICHTE[art];
  const { brett, lage } = leseSicht(sicht, gw);

  const gesperrt = new Set(sicht.gesperrt ?? Object.values(sicht.farbe));
  const farben: number[] = [];
  for (let f = 0; f < sicht.farbzahl; f++) if (!gesperrt.has(f)) farben.push(f);
  // Wie im Grundbot: ein Bot, der `undefined` zurueckgibt, reisst den Tisch mit.
  if (farben.length === 0) return { typ: 'faerben', farbe: 0 };

  const gesamt = optionen.knoten ?? KNOTEN;
  const tiefeMax = brett.nebel ? TIEFE_NEBEL : TIEFE_MAX;
  // Ohne Mauern bekommt die Farbsuche alles.
  const mitMauern = (sicht.barrierenMoeglich?.length ?? 0) > 0;
  const { jeTiefe, verbraucht } = vertiefe(
    brett,
    brett.nb,
    lage,
    farben,
    sicht.farbzahl,
    mitMauern ? Math.round(gesamt * FARB_ANTEIL) : gesamt,
    tiefeMax,
  );
  // Tiefe 1 schafft jedes Budget ueber ein paar Dutzend Knoten; falls nicht,
  // bleibt der Gierzug — nie ohne Antwort.
  const tiefe = jeTiefe.length - 1;
  const werte =
    jeTiefe[tiefe] ??
    wurzelkinder(brett, brett.nb, lage, farben).map((k) => ({ farbe: k.f, wert: k.gewinn, gewinn: k.gewinn }));

  const zufall = baueZufall(
    hashVon(sicht.grau, [brett.ich, sicht.zug, sicht.mauernDiesenZug ?? 0, 0x2a]),
  );

  const mauer = waehleMauer(sicht, brett, lage, farben, jeTiefe, gesamt - verbraucht, zufall);
  if (mauer) return { typ: 'barriere', von: mauer[0], nach: mauer[1] };

  const bester = bestesVon(werte);
  const gleich = werte.filter((w) => w.wert >= bester - fenster(brett)).sort((x, y) => x.farbe - y.farbe);
  const wahl = gleich[Math.floor(zufall() * gleich.length)] ?? werte[0]!;
  return { typ: 'faerben', farbe: wahl.farbe };
}

/**
 * Lohnt eine Mauer? Vorpruefung aller erlaubten Kanten mit der statischen
 * Bewertung (eine Mauer, die das Gebiet nicht verschiebt, faellt hier raus),
 * dann die besten paar mit Suche — gegen "keine Mauer" auf derselben Tiefe,
 * damit der Vergleich ehrlich ist. Der Wert nach einer Mauer enthaelt schon,
 * dass der Vorrat um eins kleiner ist; die Marge der Persoenlichkeit kommt
 * obendrauf, damit er nicht fuer ein Zehntelfeld mauert.
 */
function waehleMauer(
  sicht: FillerSicht,
  brett: Brett,
  lage: Lage,
  farben: readonly number[],
  jeTiefe: readonly Wurzelwert[][],
  rest: number,
  zufall: () => number,
): readonly [number, number] | null {
  const kandidaten = sicht.barrierenMoeglich;
  if (!kandidaten || kandidaten.length === 0 || brett.nebel) return null;
  const gw = brett.gw;
  const nachMauer: Lage = {
    ...lage,
    mauern: (() => {
      const m = lage.mauern.slice();
      m[brett.ich] = m[brett.ich]! - 1;
      return m;
    })(),
  };

  // Vorpruefung: statisch, eine Bewertung je Kante — auch sie zaehlt aufs Budget.
  const vorher = bewerte(brett, brett.nb, nachMauer);
  const geprueft: { k: readonly [number, number]; wert: number; nb: Int32Array }[] = [];
  // Hoechstens die Haelfte des Rests; die andere braucht die Suche.
  const vorab = Math.min(kandidaten.length, Math.floor(rest / 2));
  rest -= vorab;
  for (const k of kandidaten.slice(0, vorab)) {
    const nb = brett.nb.slice();
    sperre(nb, k[0], k[1]);
    const wert = bewerte(brett, nb, nachMauer);
    // Nur, was das Gebiet ueberhaupt verschiebt, verdient eine Suche.
    if (wert > vorher + 1e-9) geprueft.push({ k, wert, nb });
  }
  if (geprueft.length === 0) return null;
  geprueft.sort((x, y) => y.wert - x.wert);
  const auswahl = geprueft.slice(0, gw.mauerKandidaten);

  // Dieselbe Tiefe fuer alle, und fuer "keine Mauer" dieselbe aus der Farbsuche.
  const tiefe = Math.min(jeTiefe.length - 1, MAUER_TIEFE);
  if (tiefe < 1) return null;
  const ohne = bestesVon(jeTiefe[tiefe]!);
  const budget = Math.floor(rest / auswahl.length);
  /*
   * Die zweite Mauer eines Zuges (Extreme) nimmt das Bauen im naechsten
   * eigenen Zug — sie muss sich deutlicher lohnen, wie im Grundbot.
   */
  const marge =
    gw.mauerMarge +
    gw.margeFrueh * Math.max(0, 1 - 2 * fortschritt(brett, lage)) +
    ((sicht.mauernDiesenZug ?? 0) > 0 ? 1 : 0);

  const gut: { k: readonly [number, number]; wert: number }[] = [];
  for (const a of auswahl) {
    const s: Suche = { knoten: 0, budget };
    try {
      const werte = wurzel(brett, a.nb, wurzelkinder(brett, a.nb, nachMauer, farben), tiefe, sicht.farbzahl, s);
      const wert = bestesVon(werte);
      if (wert > ohne + marge) gut.push({ k: a.k, wert });
    } catch (e) {
      if (!(e instanceof Abbruch)) throw e;
      // Budget aufgebraucht: diese Mauer ist nicht belegt besser — bleibt liegen.
    }
  }
  if (gut.length === 0) return null;
  const bester = gut.reduce((m, g) => Math.max(m, g.wert), -Infinity);
  const gleich = gut.filter((g) => g.wert >= bester - GLEICH_GUT);
  return gleich[Math.floor(zufall() * gleich.length)]!.k;
}

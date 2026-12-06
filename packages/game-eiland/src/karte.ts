/**
 * Die Karte: Gelaende, Fluesse, Startecken, Nachbarschaft — und der Zufall,
 * aus dem das alles entsteht.
 *
 * Reine Logik: kein Netz, keine Datenbank, keine Uhr, kein Zufall ausser dem
 * uebergebenen Seed (game-api, Grundsatz 1).
 *
 * Bis zum 06.12.2026 war die Karte PUNKTSYMMETRISCH: Platz p und N-1-p trugen
 * dasselbe Gelaende. Fair war das, aber jede Partie sah gleich aus — zwei
 * Haelften, die man nach dem ersten Blick auswendig kannte. Seitdem wird die
 * Karte frei aus der Saat gewuerfelt, und die Fairness kommt nicht mehr aus
 * der Bauart, sondern aus einer Pruefung danach (fairness.ts): Wer sich die
 * schlechtere Ecke einhandelt, bekommt eine neue Karte, bevor jemand zieht.
 * Diese Datei baut nur EINEN Kandidaten; welcher gespielt wird, entscheidet
 * `baueFaireKarte`.
 */

import type { EilandRegeln } from './regeln.js';

// ---------------------------------------------------------------------------
// Zufall
// ---------------------------------------------------------------------------

/**
 * Der Zufallsgenerator steht hier noch einmal, obwohl die anderen Spielmodule
 * denselben haben. Aus demselben Grund wie dort: Ein Spielmodul ist eine
 * eigenstaendige Bibliothek. Wanderte der Generator in ein gemeinsames Paket,
 * aenderte eine Verbesserung dort die Karte JEDER gespeicherten Partie.
 */
export type Saat = number | string;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sfc32(a: number, b: number, c: number, d: number): () => number {
  return function () {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function worte(hex: string): [number, number, number, number] {
  const sauber = hex.replace(/[^0-9a-f]/gi, '').padEnd(32, '0').slice(0, 32);
  return [
    Number.parseInt(sauber.slice(0, 8), 16) >>> 0,
    Number.parseInt(sauber.slice(8, 16), 16) >>> 0,
    Number.parseInt(sauber.slice(16, 24), 16) >>> 0,
    Number.parseInt(sauber.slice(24, 32), 16) >>> 0,
  ];
}

/**
 * Eine Zahl ist ein 32-Bit-Seed: gut fuer Tests, zu klein fuer den Ernstfall.
 *
 * Seit es keinen Nebel mehr gibt, ist die Karte kein Geheimnis mehr — wohl
 * aber die Reihenfolge, in der Haeuser nachruecken (`nachschub` in
 * partie.ts). Wer die Saat haette, wuesste, wo das naechste Haus erscheint.
 * Im Betrieb kommt deshalb weiter die Hexkette vom Server.
 */
export function baueZufall(saat: Saat): () => number {
  if (typeof saat === 'number') return mulberry32(saat);
  const [a, b, c, d] = worte(saat);
  const zufall = sfc32(a, b, c, d);
  for (let i = 0; i < 12; i++) zufall();
  return zufall;
}

/** Vier 32-Bit-Worte aus einem laufenden Generator — die Basis abgeleiteter Saaten. */
export type SaatBasis = readonly [number, number, number, number];

export function zieheBasis(zufall: () => number): SaatBasis {
  const wort = (): number => Math.floor(zufall() * 4294967296) >>> 0;
  return [wort(), wort(), wort(), wort()];
}

/**
 * Der Generator fuer Kartenversuch Nummer `versuch`.
 *
 * Abgeleitet statt fortlaufend gezogen: Jeder Versuch hat seine eigene,
 * feste Saat. Damit haengt Versuch 7 nicht davon ab, wie viele Zufallszahlen
 * Versuch 6 verbraucht hat — und der Generator der PARTIE (Hausnachschub,
 * Kaempfe) nicht davon, wie oft neu gewuerfelt wurde. Eine Aenderung an der
 * Fairnessschwelle verschiebt so nur die Karte, nicht alles dahinter.
 */
export function abgeleiteterZufall(basis: SaatBasis, versuch: number): () => number {
  const zufall = sfc32(
    (basis[0] ^ Math.imul(versuch + 1, 0x9e3779b9)) >>> 0,
    basis[1],
    (basis[2] + versuch) >>> 0,
    basis[3],
  );
  for (let i = 0; i < 12; i++) zufall();
  return zufall;
}

// ---------------------------------------------------------------------------
// Gelaende
// ---------------------------------------------------------------------------

/** Einnehmbar. */
export const GRAS = 0;
/** See. Kein Besitz, kein Durchkommen. */
export const WASSER = 1;
/** Berg. Wie Wasser — nur zum Ansehen anders. */
export const BERG = 2;
/**
 * Fluss: ein Grasfeld mit einem schmalen Flussband darauf. Einnehmbar, aber
 * teurer (2 Kacheln, danach steht dort eine Bruecke — die Kosten setzt
 * partie.ts). Fuer die Fairnesspruefung kostet er deshalb zwei Schritte.
 *
 * Ein eigenes Gelaende und kein Merkmal auf Gras, weil alles, was heute
 * `GRAS` abfragt, einen Fluss sonst stillschweigend wie Gras behandelte —
 * gefragt wird darum ueber `istBegehbar`.
 */
export const FLUSS = 3;

/** Kann man dieses Gelaende einnehmen (und darueber weiterziehen)? */
export function istBegehbar(art: number | null | undefined): boolean {
  return art === GRAS || art === FLUSS;
}

/**
 * Was es kostet, dieses Feld zu betreten — fuer Wegmessungen (Fairness,
 * Hausplaetze), nicht fuer das Kontingent. Gleich der Kachelzahl, die das
 * Einnehmen kostet: Ein Weg ueber einen Fluss ist so weit wie zwei Felder.
 */
export function schrittKosten(art: number | null | undefined): number {
  if (art === GRAS) return 1;
  if (art === FLUSS) return 2;
  return Infinity;
}

/** So viele Ornamentarten gibt es: Stadt und Brunnen. Reine Zeichnung. */
export const ORNAMENTARTEN = 2;

/**
 * Richtungsbits fuer `flussRichtungen`: In welche Richtung laeuft das
 * Flussband von diesem Feld aus weiter? Eine Bitmaske statt einer Liste,
 * damit die Sicht je Platz eine Zahl traegt wie `gelaende` auch.
 *
 * Zeigt ein Bit ueber den Kartenrand oder auf einen See, muendet der Fluss
 * dort — die Zeichnung fuehrt das Band bis an Rand bzw. Ufer.
 */
export const OBEN = 1;
export const RECHTS = 2;
export const UNTEN = 4;
export const LINKS = 8;

/** Die vier orthogonalen Nachbarn eines Platzes. Diagonalen zaehlen nicht. */
export function nachbarn(platz: number, spalten: number, zeilen: number): number[] {
  const x = platz % spalten;
  const y = Math.floor(platz / spalten);
  const raus: number[] = [];
  if (x > 0) raus.push(platz - 1);
  if (x < spalten - 1) raus.push(platz + 1);
  if (y > 0) raus.push(platz - spalten);
  if (y < zeilen - 1) raus.push(platz + spalten);
  return raus;
}

/** Schrittabstand ueber das Raster (Manhattan). Hindernisse zaehlen nicht mit. */
export function abstand(a: number, b: number, spalten: number): number {
  const ax = a % spalten;
  const ay = Math.floor(a / spalten);
  const bx = b % spalten;
  const by = Math.floor(b / spalten);
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * Die Startecke eines Sitzes: Sitz 0 unten links, Sitz 1 oben rechts.
 *
 * Dieselbe Wahl wie bei Filler, und aus demselben Grund diagonal gegenueber:
 * Sonst waere die erste Begegnung im zweiten Zug und die Partie eine Frage des
 * Anfangs.
 */
export function startEcke(sitz: number, spalten: number, zeilen: number): number {
  const ecken = [
    (zeilen - 1) * spalten, // unten links
    spalten - 1, //            oben rechts
  ];
  return ecken[sitz % ecken.length] ?? 0;
}

/** Eine fertige Karte: Gelaende je Platz und die Flussrichtungen dazu. */
export interface EilandKarte {
  readonly gelaende: readonly number[];
  /** Richtungsbits je Platz (OBEN/RECHTS/UNTEN/LINKS), 0 ausser auf FLUSS. */
  readonly flussRichtungen: readonly number[];
}

/** Die Richtung von `von` nach `nach` als Bit; die beiden muessen Nachbarn sein. */
function richtung(von: number, nach: number, spalten: number): number {
  if (nach === von - spalten) return OBEN;
  if (nach === von + spalten) return UNTEN;
  if (nach === von + 1) return RECHTS;
  return LINKS;
}

/**
 * Einen Kartenkandidaten wuerfeln — frei, ohne Spiegelung.
 *
 * Ob er taugt, entscheidet nicht diese Funktion, sondern `baueFaireKarte`
 * (fairness.ts). Hier wird nur dafuer gesorgt, dass er ueberhaupt eine Karte
 * ist: Startecken frei, Fluesse als Ketten mit zwei Enden.
 */
export function wuerfleKarte(regeln: EilandRegeln, zufall: () => number): EilandKarte {
  const { spalten, zeilen } = regeln;
  const felder = spalten * zeilen;
  const gelaende: number[] = new Array(felder).fill(GRAS);
  const flussRichtungen: number[] = new Array(felder).fill(0);
  const ecken = [startEcke(0, spalten, zeilen), startEcke(1, spalten, zeilen)];
  const eckAbstand = (platz: number): number =>
    Math.min(...ecken.map((e) => abstand(platz, e, spalten)));

  /*
   * Rund um beide Startecken bleibt alles Gras: Startfeld und seine direkten
   * Nachbarn. Ohne diesen Schutz kann eine Ecke mit drei Wasserfeldern
   * zugemauert sein — der Spieler haette in der ersten Runde keinen einzigen
   * Zug. Fluesse halten einen Schritt mehr Abstand (siehe unten).
   */
  const geschuetzt = (platz: number): boolean => eckAbstand(platz) <= 1;
  const frei = (platz: number): boolean => gelaende[platz] === GRAS && !geschuetzt(platz);
  const ziehe = (n: number): number => Math.floor(zufall() * n);
  const lage = mittellage(regeln);

  // --- Seen ---------------------------------------------------------------
  for (let i = 0; i < regeln.seen; i++) {
    // Drei bis fuenf Felder je See. Groesser waere ein Meer, kleiner ein
    // Tuempel, den man nicht als Hindernis wahrnimmt.
    const groesse = 3 + ziehe(3);
    /*
     * Gibt es Fluesse, liegt der ERSTE See in der Mitte (seit dem 06.12.2026,
     * zweite Regelrunde): Dort muenden die Fluesse, die zwischen den
     * Startgebieten herunterlaufen (siehe `legeFluss`). Ohne ihn muesste ein
     * Fluss, der durch die Mitte soll, bis an den gegenueberliegenden Rand
     * laufen — quer ueber die ganze Karte —, und fuer einen zweiten waere
     * kein Platz mehr.
     */
    let keim = ziehe(felder);
    if (i === 0 && (regeln.fluesse ?? 0) > 0) {
      for (let anlauf = 0; anlauf < 20 && !(lage.mitte(keim) && frei(keim)); anlauf++) {
        keim = ziehe(felder);
      }
    }
    if (!frei(keim)) continue;
    const see = [keim];
    gelaende[keim] = WASSER;
    while (see.length < groesse) {
      const von = see[ziehe(see.length)]!;
      const kandidaten = nachbarn(von, spalten, zeilen).filter(frei);
      if (kandidaten.length === 0) break;
      const naechster = kandidaten[ziehe(kandidaten.length)]!;
      gelaende[naechster] = WASSER;
      see.push(naechster);
    }
  }

  // --- Fluesse ------------------------------------------------------------
  for (let i = 0; i < (regeln.fluesse ?? 0); i++) {
    legeFluss(regeln, gelaende, flussRichtungen, eckAbstand, ziehe, lage);
  }

  // --- Berge --------------------------------------------------------------
  for (let i = 0; i < regeln.berge; i++) {
    /*
     * Berge stehen einzeln und nicht am Wasser oder Fluss. Ein Berg direkt
     * neben einem See macht aus zwei Hindernissen eine Sperre, und Sperren
     * sind es, die die Karte zerschneiden. Zwanzig Anlaeufe je Berg: Findet
     * sich kein Platz, faellt der Berg einfach aus.
     */
    for (let anlauf = 0; anlauf < 20; anlauf++) {
      const platz = ziehe(felder);
      if (!frei(platz)) continue;
      const amHindernis = nachbarn(platz, spalten, zeilen).some((n) => gelaende[n] !== GRAS);
      if (amHindernis) continue;
      gelaende[platz] = BERG;
      break;
    }
  }

  return { gelaende, flussRichtungen };
}

/**
 * Wo die Mitte ZWISCHEN den Startgebieten liegt.
 *
 * - `zwischen`: Felder, die von beiden Startecken (fast) gleich weit
 *   entfernt sind — hoechstens zwei Schritte Unterschied. Auf der
 *   quadratischen Karte ist das die Diagonale von oben links nach unten
 *   rechts, also genau die Linie, die jeder Weg von einer Ecke zur anderen
 *   kreuzen muss.
 * - `mitte`: das Kartenzentrum, ein Fuenftel der Kartenseite in jede
 *   Richtung (auf 10 × 10 die mittleren vier mal vier Felder).
 */
export interface Mittellage {
  readonly zwischen: (platz: number) => boolean;
  readonly mitte: (platz: number) => boolean;
}

export function mittellage(regeln: EilandRegeln): Mittellage {
  const { spalten, zeilen } = regeln;
  const a = startEcke(0, spalten, zeilen);
  const b = startEcke(1, spalten, zeilen);
  const cx = (spalten - 1) / 2;
  const cy = (zeilen - 1) / 2;
  return {
    zwischen: (p) => Math.abs(abstand(p, a, spalten) - abstand(p, b, spalten)) <= 2,
    mitte: (p) =>
      Math.abs((p % spalten) - cx) <= spalten / 5 && Math.abs(Math.floor(p / spalten) - cy) <= zeilen / 5,
  };
}

/**
 * Eine Flusskette legen — oder, wenn sie misslingt, gar keine.
 *
 * SEIT DEM 06.12.2026 (zweite Regelrunde, mit Niklas) laeuft ein Fluss
 * ZWISCHEN den Startgebieten durch die Mitte. Vorher lag er irgendwo, und
 * meistens am Rand — dort beruehrt ihn kein Weg zum Gegner, und er war
 * Zierde. Jetzt gilt:
 *   - er beginnt an einem Rand oder See, der zwischen den Gebieten liegt
 *     (`Mittellage.zwischen`), oder an einem See in der Mitte;
 *   - er laeuft bevorzugt auf dieser Linie weiter (dreifaches Gewicht);
 *   - er muss die Mitte beruehren, und mindestens die Haelfte seiner Felder
 *     liegt zwischen den Gebieten — sonst wird neu angesetzt.
 * Damit kreuzt er den Weg von Ecke zu Ecke, und weil die Linie von beiden
 * gleich weit weg ist, kostet er beide gleich viel. Ob das im Einzelfall
 * stimmt, misst weiter die Fairnesspruefung.
 *
 * Ein Fluss beginnt am Kartenrand oder an einem See und laeuft, bis er wieder
 * auf Rand oder See trifft: Ein Band, das mitten auf der Wiese aufhoert, sieht
 * aus wie ein Zeichenfehler. Er bevorzugt die gerade Richtung (drei zu eins
 * gegen jede Kurve), damit er wie ein Fluss liegt und nicht wie ein Wurm.
 *
 * Er beruehrt keinen anderen Fluss und sich selbst nur am Vorgaenger: Zwei
 * nebeneinanderliegende Flussfelder, die nicht verbunden sind, liessen sich
 * nicht eindeutig zeichnen. Und er bleibt zwei Schritte von beiden Startecken
 * weg — eine Ecke, deren erster Ausgang ueber einen Fluss fuehrt, startet mit
 * doppelten Kosten.
 *
 * Abschneiden kann er nichts: Ein Flussfeld ist begehbar, nur teurer. Ob er
 * eine Ecke TEUER abschneidet, misst die Fairnesspruefung.
 */
function legeFluss(
  regeln: EilandRegeln,
  gelaende: number[],
  richtungen: number[],
  eckAbstand: (platz: number) => number,
  ziehe: (n: number) => number,
  lage: Mittellage,
): void {
  const { spalten, zeilen } = regeln;
  const felder = spalten * zeilen;
  /*
   * Hoechstens so lang wie die laengere Kartenseite plus zwei. Laenger und er
   * maeandert quer ueber die halbe Karte; bei zwei Fluessen waere dann jeder
   * dritte Weg doppelt so teuer, und die Fairnesspruefung fande kaum noch
   * eine Karte. Die zwei sind die Treppe: Wer auf der Diagonale bleibt,
   * braucht fuer dieselbe Strecke mehr Felder als geradeaus.
   */
  const MIN = 4;
  const MAX = Math.max(spalten, zeilen) + 2;
  const xy = (p: number): [number, number] => [p % spalten, Math.floor(p / spalten)];
  const schritt = (p: number, bit: number): number | null => {
    const [x, y] = xy(p);
    if (bit === OBEN) return y > 0 ? p - spalten : null;
    if (bit === UNTEN) return y < zeilen - 1 ? p + spalten : null;
    if (bit === RECHTS) return x < spalten - 1 ? p + 1 : null;
    return x > 0 ? p - 1 : null;
  };
  const gegen = (bit: number): number =>
    bit === OBEN ? UNTEN : bit === UNTEN ? OBEN : bit === RECHTS ? LINKS : RECHTS;
  const ALLE = [OBEN, RECHTS, UNTEN, LINKS];

  // Taugt dieses Feld als naechstes Glied? `vorher` ist das Glied davor.
  const taugt = (p: number, vorher: number | null, kette: ReadonlySet<number>): boolean => {
    if (gelaende[p] !== GRAS || kette.has(p)) return false;
    if (eckAbstand(p) <= 2) return false;
    for (const n of nachbarn(p, spalten, zeilen)) {
      if (n === vorher) continue;
      if (gelaende[n] === FLUSS || kette.has(n)) return false;
    }
    return true;
  };

  /*
   * Den Anfang suchen: ein Randfeld (Band laeuft ueber den Rand hinaus) oder
   * ein Feld am See (Band kommt aus dem See). Zwanzig Anlaeufe, dann faellt
   * der Fluss aus — eine Karte mit einem Fluss weniger ist immer noch eine.
   */
  /*
   * Sechzig Anlaeufe statt zwanzig wie frueher: Der Anfang muss jetzt auf der
   * Linie zwischen den Gebieten liegen, und das trifft ein gezogenes Feld nur
   * selten.
   */
  for (let anlauf = 0; anlauf < 60; anlauf++) {
    const start = ziehe(felder);
    if (!taugt(start, null, new Set())) continue;
    if (!lage.zwischen(start) && !lage.mitte(start)) continue;
    const muendungen = ALLE.filter((bit) => {
      const n = schritt(start, bit);
      return n === null || gelaende[n] === WASSER;
    });
    if (muendungen.length === 0) continue;
    const herkunft = muendungen[ziehe(muendungen.length)]!;

    const kette: number[] = [start];
    const inKette = new Set<number>([start]);
    const bits: number[] = [herkunft];
    let laufrichtung = gegen(herkunft);
    let ende: number | null = null;

    while (kette.length <= MAX) {
      const hier = kette[kette.length - 1]!;
      const vorher = kette.length > 1 ? kette[kette.length - 2]! : null;
      /*
       * Erst pruefen, ob der Fluss hier enden darf: lang genug, und der Rand
       * oder ein See liegt direkt neben ihm (nicht in der Richtung, aus der er
       * kam). Er muendet dann mit Wahrscheinlichkeit eins zu zwei — sonst
       * liefen alle Fluesse zum naechstbesten Rand und waeren Stummel.
       */
      if (kette.length >= MIN) {
        const ausgaenge = ALLE.filter((bit) => {
          if ((bits[bits.length - 1]! & bit) !== 0) return false;
          const n = schritt(hier, bit);
          return n === null || gelaende[n] === WASSER;
        });
        // Erst muenden, wenn er durch die Mitte gelaufen ist.
        const warMitte = kette.some((p) => lage.mitte(p));
        if (warMitte && ausgaenge.length > 0 && (ziehe(2) === 0 || kette.length >= MAX)) {
          ende = ausgaenge[ziehe(ausgaenge.length)]!;
          break;
        }
      }
      // Geradeaus dreifach gewichtet, Kurven einfach, zurueck nie.
      const wahl: number[] = [];
      for (const bit of ALLE) {
        if (bit === gegen(laufrichtung)) continue;
        const n = schritt(hier, bit);
        if (n === null || !taugt(n, hier, inKette)) continue;
        // Das neue Glied darf ausser `hier` kein Kettenglied beruehren.
        if (vorher !== null && nachbarn(n, spalten, zeilen).includes(vorher)) continue;
        // Auf der Linie zwischen den Gebieten bleiben: dreifach.
        const gewicht = (bit === laufrichtung ? 3 : 1) * (lage.zwischen(n) ? 3 : 1);
        for (let g = 0; g < gewicht; g++) wahl.push(bit);
      }
      if (wahl.length === 0) break;
      const bit = wahl[ziehe(wahl.length)]!;
      const naechster = schritt(hier, bit)!;
      bits[bits.length - 1] = bits[bits.length - 1]! | bit;
      kette.push(naechster);
      inKette.add(naechster);
      bits.push(gegen(bit));
      laufrichtung = bit;
    }

    if (ende === null) continue; // Steckengeblieben: neuer Anlauf, nichts geschrieben.
    // Zu weit vom Weg zwischen den Gebieten abgekommen: neuer Anlauf.
    if (kette.filter((p) => lage.zwischen(p)).length * 2 < kette.length) continue;
    bits[bits.length - 1] = bits[bits.length - 1]! | ende;
    kette.forEach((p, i) => {
      gelaende[p] = FLUSS;
      richtungen[p] = bits[i]!;
    });
    return;
  }
}

/**
 * Eine gemischte Reihenfolge aller Plaetze.
 *
 * Daraus werden die Haeuser (Ornamente) gezogen — die zu Beginn und jedes,
 * das spaeter nachrueckt. Vorab gemischt und im Zustand abgelegt, damit das
 * Nachruecken keinen laufenden Zufallsgenerator braucht: Ein Generator im
 * Snapshot muesste seinen inneren Stand mitfuehren, und der laesst sich, anders
 * als eine Liste von Plaetzen, nicht ansehen und nicht pruefen. WO ein Haus
 * hin darf, entscheidet seit dem 06.12.2026 die Wegfairness (fairness.ts);
 * die Liste sagt nur noch, welches der gleich fairen Felder zuerst drankommt.
 */
export function mischeplaetze(felder: number, zufall: () => number): number[] {
  const liste = Array.from({ length: felder }, (_, i) => i);
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    const merke = liste[i]!;
    liste[i] = liste[j]!;
    liste[j] = merke;
  }
  return liste;
}

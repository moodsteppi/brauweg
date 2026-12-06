/**
 * Fairness der Karte und der Hausplaetze.
 *
 * Seit dem 06.12.2026 ist die Karte nicht mehr punktsymmetrisch (karte.ts).
 * Was die Symmetrie umsonst lieferte — keiner hat die bessere Ecke —, muss
 * jetzt gemessen werden. Diese Datei misst es, und zwar so, wie ein Spieler
 * es spuert: in WEGKOSTEN, nicht in Luftlinie. Gras kostet einen Schritt,
 * ein Fluss zwei (so viele Kacheln kostet sein Einnehmen), See und Berg sind
 * undurchdringlich.
 *
 * Zwei Verwendungen:
 *
 *   1. `baueFaireKarte`: Karte wuerfeln, je Startecke vermessen, bei zu viel
 *      Unterschied mit abgeleiteter Saat neu wuerfeln.
 *   2. `hausDifferenz`: Wie viel naeher ist ein Feld dem einen Gebiet als
 *      dem anderen? Haeuser liegen nur dort, wo das hoechstens einen Schritt
 *      ausmacht (partie.ts, `legeEines`).
 *
 * Reine Logik, Zufall nur aus der uebergebenen Saat.
 */

import {
  type EilandKarte,
  GRAS,
  abgeleiteterZufall,
  abstand,
  schrittKosten,
  startEcke,
  nachbarn,
  wuerfleKarte,
  zieheBasis,
} from './karte.js';
import type { EilandRegeln } from './regeln.js';

// ---------------------------------------------------------------------------
// Wege
// ---------------------------------------------------------------------------

/**
 * Wegkosten von einer Menge Quellfelder zu jedem Platz (Dijkstra).
 *
 * Quellen kosten 0, jedes betretene Feld seine `schrittKosten`. `gesperrt`
 * nimmt zusaetzlich Felder heraus, die zwar begehbar, aber nicht zu
 * betreten sind — gegnerisches Land. Unerreichbares bleibt `Infinity`.
 *
 * Ohne Vorrangwarteschlange, weil die Kanten nur 1 oder 2 kosten: Zwei
 * Eimer je Kostenstufe genuegen, und bei hoechstens 196 Feldern ist das
 * schneller als jede Heap-Verwaltung.
 */
export function wegKosten(
  gelaende: readonly number[],
  quellen: readonly number[],
  spalten: number,
  zeilen: number,
  gesperrt: (platz: number) => boolean = () => false,
): number[] {
  const kosten: number[] = new Array(gelaende.length).fill(Infinity);
  const eimer: number[][] = [[]];
  for (const q of quellen) {
    kosten[q] = 0;
    eimer[0]!.push(q);
  }
  for (let stufe = 0; stufe < eimer.length; stufe++) {
    const liste = eimer[stufe];
    if (!liste) continue;
    for (const platz of liste) {
      if (kosten[platz]! < stufe) continue; // veralteter Eintrag
      for (const n of nachbarn(platz, spalten, zeilen)) {
        if (gesperrt(n)) continue;
        const schritt = schrittKosten(gelaende[n]);
        if (schritt === Infinity) continue;
        const neu = stufe + schritt;
        if (neu >= kosten[n]!) continue;
        kosten[n] = neu;
        (eimer[neu] ??= []).push(n);
      }
    }
  }
  return kosten;
}

// ---------------------------------------------------------------------------
// Karte
// ---------------------------------------------------------------------------

/** Was die Pruefung an einer Karte misst — auch Gegenstand der Tests. */
export interface KartenKennzahlen {
  /** Anteil des begehbaren Landes, das von BEIDEN Ecken erreichbar ist (0..1). */
  readonly erreichbar: number;
  /**
   * Voronoi-Abweichung: |Anteil Sitz 0 − Anteil Sitz 1| am erreichbaren Land,
   * wenn jedes Feld dem zufaellt, der es billiger erreicht (Gleichstand halb).
   * Das ist die Frage "wer ist wo zuerst" ueber die ganze Karte.
   */
  readonly voronoi: number;
  /**
   * Nahbereich: Wie viel Land jede Ecke binnen `NAHKOSTEN` erreicht, als
   * relative Abweichung |n0 − n1| / max(n0, n1). Das ist die Frage nach den
   * Engstellen und Flussquerungen — eine Ecke hinter einem Fluss oder an
   * einem See hat hier weniger, auch wenn sie spaeter aufholt.
   */
  readonly nah: number;
  /** |Kosten Ecke 0 → Kartenmitte − Kosten Ecke 1 → Kartenmitte|, in Schritten. */
  readonly mitte: number;
  /**
   * Grasfelder, die als erste Hausplaetze taugen — von beiden Ecken
   * hoechstens einen Schritt verschieden weit, mindestens zwei Schritte von
   * jeder Ecke —, und zwar AUSGEGLICHEN gezaehlt: Felder mit Unterschied 0
   * zaehlen einzeln, solche mit +1 und −1 nur paarweise. Zehn Felder, die alle
   * einen Schritt naeher an Sitz 1 liegen, sind keine zehn fairen Plaetze,
   * sondern einer, auf dem vier Haeuser denselben bevorzugen.
   *
   * Eine eigene Kennzahl, weil es davon erstaunlich wenige gibt: Auf reinem
   * Gras ist der Unterschied der Wege zu zwei diagonal gegenueberliegenden
   * Ecken immer GERADE (2x − 2y), "±1" heisst dort also "genau gleich" — nur
   * die Gegendiagonale. Liegen darauf ein See und ein Fluss, bleiben zwei,
   * drei Felder, und die Haeuser muessten auf schiefe Plaetze ausweichen.
   */
  readonly hausplaetze: number;
}

/**
 * Bis zu diesen Wegkosten zaehlt Land als "nah". Ein Drittel des Umfangs —
 * bei 10 × 10 sechs Schritte, das sind die ersten drei, vier Runden. Darin
 * entscheidet sich, wer zuerst ein Haus erreicht und damit schneller waechst.
 */
export function nahkosten(regeln: EilandRegeln): number {
  return Math.floor((regeln.spalten + regeln.zeilen) / 3);
}

/*
 * DIE SCHWELLEN.
 *
 * Gemessen am 06.12.2026 mit `packages/game-eiland/werkzeug/fairness-messen.mjs`
 * an 2000 Saaten mit der Vorgabe (10 × 10, 4 Seen, 2 Fluesse, 7 Berge,
 * 4 Haeuser) — die UNGEPRUEFTE Kandidatenverteilung:
 *
 *   voronoi      Median 0,18   90 % unter 0,55
 *   nah          Median 0,24   90 % unter 0,55
 *   mitte        Median 1      90 % bei hoechstens 3
 *   hausplaetze  Median 5      (ausgeglichen gezaehlt, siehe oben)
 *   erreichbar   praktisch immer 1 (Fluesse sind begehbar)
 *
 * Eine frei gewuerfelte Karte ist also meist deutlich schief — ein See vor
 * der einen Ecke, ein Fluss quer vor der anderen. Die Schwellen sind so
 * gewaehlt, dass die gespielte Karte so nah an "gleich" liegt, wie es ohne
 * Spiegelung geht: 6 % Voronoi sind bei 90 Landfeldern gut fuenf Felder
 * Vorsprung im Gedankenexperiment "beide laufen gleich schnell" — weniger
 * als ein einziger gewonnener Streit um ein Haus. Strenger liesse kaum noch
 * Karten durch; lockerer, und die Ecke entschiede wieder mit.
 *
 * Etwa 2,5 % der Kandidaten bestehen alle Schwellen zugleich; gebraucht
 * wurden im Median 36 Versuche, in 90 % hoechstens 113, nie mehr als 401. Ein Versuch kostet gut 0,1 ms; VERSUCHE_MAX =
 * 1000 sind also hoechstens 0,15 s beim Erstellen eines Tisches, und dass
 * keiner besteht, ist mit 0,98^1000 ≈ 2e-9 ausgeschlossen. Fuer diesen Fall
 * bleibt trotzdem der beste Kandidat (siehe baueFaireKarte).
 */
export const SCHWELLE_VORONOI = 0.06;
export const SCHWELLE_NAH = 0.1;
export const SCHWELLE_MITTE = 1;
/** Mindestens so viel Land muss fuer BEIDE erreichbar sein — sonst ist es kein Spiel. */
export const SCHWELLE_ERREICHBAR = 0.85;
/** So oft wird hoechstens neu gewuerfelt. */
export const VERSUCHE_MAX = 1000;

/** Die Kartenmitte: Felder hoechstens einen Schritt vom geometrischen Mittelpunkt. */
function mittelfelder(regeln: EilandRegeln): number[] {
  const { spalten, zeilen } = regeln;
  const mx = (spalten - 1) / 2;
  const my = (zeilen - 1) / 2;
  const raus: number[] = [];
  for (let p = 0; p < spalten * zeilen; p++) {
    const x = p % spalten;
    const y = Math.floor(p / spalten);
    if (Math.abs(x - mx) + Math.abs(y - my) <= 1.5) raus.push(p);
  }
  return raus;
}

export function kartenKennzahlen(
  gelaende: readonly number[],
  regeln: EilandRegeln,
): KartenKennzahlen {
  const { spalten, zeilen } = regeln;
  const ecke0 = startEcke(0, spalten, zeilen);
  const ecke1 = startEcke(1, spalten, zeilen);
  const d0 = wegKosten(gelaende, [ecke0], spalten, zeilen);
  const d1 = wegKosten(gelaende, [ecke1], spalten, zeilen);

  let begehbar = 0;
  let beide = 0;
  let anteil0 = 0;
  let nah0 = 0;
  let nah1 = 0;
  const grenze = nahkosten(regeln);
  for (let p = 0; p < gelaende.length; p++) {
    if (schrittKosten(gelaende[p]) === Infinity) continue;
    begehbar++;
    const a = d0[p]!;
    const b = d1[p]!;
    if (a <= grenze) nah0++;
    if (b <= grenze) nah1++;
    if (a === Infinity || b === Infinity) continue;
    beide++;
    anteil0 += a < b ? 1 : a === b ? 0.5 : 0;
  }
  let gleich = 0;
  let plus = 0;
  let minus = 0;
  for (let p = 0; p < gelaende.length; p++) {
    if (gelaende[p] !== GRAS) continue;
    // Nicht `abs(d0 − d1) > 1` allein: Fuer ein Feld, das keiner erreicht,
    // ist das Infinity − Infinity = NaN, und NaN > 1 ist falsch — so zaehlte
    // die erste Fassung abgeschlossene Taschen hinter einem See als Hausplatz.
    if (!Number.isFinite(d0[p]!) || !Number.isFinite(d1[p]!)) continue;
    if (Math.min(abstand(p, ecke0, spalten), abstand(p, ecke1, spalten)) < 2) continue;
    const unterschied = d0[p]! - d1[p]!;
    if (unterschied === 0) gleich++;
    else if (unterschied === 1) plus++;
    else if (unterschied === -1) minus++;
  }
  const hausplaetze = gleich + 2 * Math.min(plus, minus);
  const mitte = mittelfelder(regeln);
  const m0 = Math.min(...mitte.map((p) => d0[p]!));
  const m1 = Math.min(...mitte.map((p) => d1[p]!));

  return {
    erreichbar: begehbar === 0 ? 0 : beide / begehbar,
    voronoi: beide === 0 ? 1 : Math.abs(2 * anteil0 - beide) / beide,
    nah: Math.max(nah0, nah1) === 0 ? 1 : Math.abs(nah0 - nah1) / Math.max(nah0, nah1),
    // Eine Mitte, die einer nicht erreicht (ganz von Seen bedeckt), zaehlt
    // als gleich — dann misst `voronoi` den Unterschied.
    mitte: m0 === Infinity || m1 === Infinity ? 0 : Math.abs(m0 - m1),
    hausplaetze,
  };
}

/**
 * So viele faire Hausplaetze braucht eine Karte je Haus, das zu Beginn liegt:
 * zwei. Eines fuer das Haus, eines Spielraum — sonst laege jedes erste Haus
 * immer auf demselben Feld, und die Saat entschiede nur noch das Gelaende.
 */
export const HAUSPLAETZE_JE_HAUS = 2;

/** Besteht die Karte? `ornamente` ist die Zahl der Haeuser zu Beginn. */
export function istFair(k: KartenKennzahlen, ornamente = 0): boolean {
  return (
    k.hausplaetze >= ornamente * HAUSPLAETZE_JE_HAUS &&
    k.erreichbar >= SCHWELLE_ERREICHBAR &&
    k.voronoi <= SCHWELLE_VORONOI &&
    k.nah <= SCHWELLE_NAH &&
    k.mitte <= SCHWELLE_MITTE
  );
}

/**
 * Wie weit eine Karte daneben liegt — nur fuer den Notfall, dass kein
 * Versuch besteht. Das schlechteste Verhaeltnis zur Schwelle; eine Karte, die
 * nicht zusammenhaengt, ist schlechter als jede, die es tut.
 */
function abweichung(k: KartenKennzahlen, ornamente: number): number {
  if (k.erreichbar < SCHWELLE_ERREICHBAR) return 1000 + (1 - k.erreichbar);
  return Math.max(
    ornamente === 0 ? 0 : (ornamente * HAUSPLAETZE_JE_HAUS) / Math.max(k.hausplaetze, 0.5),
    k.voronoi / SCHWELLE_VORONOI,
    k.nah / SCHWELLE_NAH,
    k.mitte / Math.max(SCHWELLE_MITTE, 1),
  );
}

export interface FaireKarte extends EilandKarte {
  /** Der wievielte Versuch gespielt wird (0 = der erste). */
  readonly versuch: number;
  readonly kennzahlen: KartenKennzahlen;
}

/**
 * Die Karte der Partie: wuerfeln, pruefen, notfalls neu wuerfeln.
 *
 * Aus `zufall` werden GENAU vier Zahlen gezogen (die Basis der abgeleiteten
 * Saaten), egal wie viele Versuche es braucht. So bleibt alles, was die
 * Partie danach aus demselben Generator zieht, unabhaengig von der Karte.
 */
export function baueFaireKarte(regeln: EilandRegeln, zufall: () => number): FaireKarte {
  const basis = zieheBasis(zufall);
  let beste: FaireKarte | null = null;
  let besteAbweichung = Infinity;
  for (let versuch = 0; versuch < VERSUCHE_MAX; versuch++) {
    const karte = wuerfleKarte(regeln, abgeleiteterZufall(basis, versuch));
    const kennzahlen = kartenKennzahlen(karte.gelaende, regeln);
    const kandidat: FaireKarte = { ...karte, versuch, kennzahlen };
    if (istFair(kennzahlen, regeln.ornamente)) return kandidat;
    const a = abweichung(kennzahlen, regeln.ornamente);
    if (a < besteAbweichung) {
      besteAbweichung = a;
      beste = kandidat;
    }
  }
  /*
   * Kein Versuch bestand: der beste Kandidat. Erreicht wird das praktisch nur
   * mit einem eng gestellten Regelsatz (viele Seen auf kleiner Karte). Ein
   * Tisch, der beim Erstellen wirft, waere schlimmer als eine Karte, die ein
   * wenig schief liegt.
   */
  return beste!;
}

// ---------------------------------------------------------------------------
// Haeuser
// ---------------------------------------------------------------------------

/**
 * Wegkosten je Sitz von seinem GEBIET aus.
 *
 * Gegnerisches Land ist gesperrt: Durch das Gebiet des anderen fuehrt kein
 * Weg, also auch keiner zu einem Haus dahinter.
 */
export function gebietsKosten(
  gelaende: readonly number[],
  besitzer: readonly (number | null)[],
  sitze: readonly number[],
  regeln: EilandRegeln,
): Map<number, number[]> {
  const raus = new Map<number, number[]>();
  for (const sitz of sitze) {
    const quellen: number[] = [];
    for (let p = 0; p < besitzer.length; p++) if (besitzer[p] === sitz) quellen.push(p);
    raus.set(
      sitz,
      wegKosten(gelaende, quellen, regeln.spalten, regeln.zeilen, (p) => {
        const b = besitzer[p];
        return b !== null && b !== undefined && b !== sitz;
      }),
    );
  }
  return raus;
}

/**
 * Wie viel naeher Sitz 0 als Sitz 1 an diesem Feld liegt (positiv: Sitz 1
 * ist naeher, also Vorteil Sitz 1 … negativ umgekehrt) — `Infinity`, wenn
 * einer es gar nicht erreicht. Zu zweit ist das genau die Zahl, an der die
 * Hausregel haengt: hoechstens ±1.
 */
export function hausDifferenz(kosten: Map<number, number[]>, platz: number): number {
  const werte = [...kosten.values()].map((k) => k[platz]!);
  if (werte.some((w) => w === Infinity)) return Infinity;
  return (werte[0] ?? 0) - (werte[1] ?? 0);
}

/**
 * Der Bot.
 *
 * Er bekommt ausschliesslich die gefilterte Sicht (game-api) und kann deshalb
 * bauartbedingt nicht schummeln — er sieht die Karten des Gegners so wenig
 * wie ein Mensch.
 *
 * Neu gebaut am 05.12.2026. Tom: "Aktuell checken die gefuehlt nur." Das lag
 * nicht an einem Fehler, sondern an zu hohen Schwellen: Die Stufe Standard
 * erhoehte erst ab rund 54 % Gewinnchance (zu viert, also fast nie), bluffte
 * nur, wenn noch niemand gesetzt hatte, und kannte genau eine Setzgroesse.
 * Der Anfaenger setzte in vier von hundert Zuegen. Gemessen ueber 20 Partien
 * zu viert: 43 % aller Setzzuege waren Schieben.
 *
 * Der Ablauf heute, eine uebliche Faustregel-Strategie ohne Gleichgewicht:
 *
 *   1. **Vor dem Flop** (Hold'em-Familie): Chen-Formel fuer die Startkarten,
 *      Schwellen nach Spielerzahl, Position und Stapel. Stark erhoeht,
 *      mittel geht mit, schwach passt gegen einen Einsatz.
 *   2. **Ab dem Flop** (und Five Card Draw ganz): Gewinnchance per
 *      Stichprobe gegen alle, die noch drin sind, verglichen mit den Pot
 *      Odds. Starke Haende setzen auf Wert, Zuege auf Farbe/Strasse
 *      halbbluffen manchmal, gelegentlich ein reiner Bluff.
 *   3. **Setzgroesse** zwischen einem Drittel und dem ganzen Topf, je
 *      staerker desto groesser; all-in mit sehr starken Haenden oder kurzem
 *      Stapel.
 *
 * Zwei Achsen machen die Bots verschieden: die **Stufe** des Tisches (wie gut
 * er rechnet und wie diszipliniert er passt) und ein **Stil** je Sitz (eng
 * oder locker, passiv oder aggressiv), abgeleitet aus Sitz und Name. Alle
 * Bots eines Tisches haben dieselbe Stufe (der Server kennt nur eine), sollen
 * aber trotzdem nicht gleich spielen.
 *
 * `Math.random` ist hier erlaubt und im uebrigen Modul verboten: Der Bot ist
 * keine Regel. Sein Zug wandert als gewoehnliche Aktion in die Zugliste, die
 * Partie bleibt also aus Saat und Zuegen reproduzierbar. Tests geben einen
 * eigenen Zufall mit (`botZug(sicht, stufe, zufall)`), damit sie nicht wackeln.
 */

import type { BotLevel } from '@brauweg/game-api';

import { blackjackWert } from './blackjack.js';
import { KATEGORIE, type Bewertung, type Karte, besteHand, erstelleBlatt, rang, vergleicheHaende } from './karten.js';
import type { EasyPokerAktion } from './partie.js';
import type { EasyPokerSicht } from './sicht.js';

export type Zufall = () => number;

// ---------------------------------------------------------------------------
// Grundlagen aus der Sicht
// ---------------------------------------------------------------------------

/**
 * Der eigene Sitz. `dran` taugt dafuer nicht immer: In der Ziehphase von
 * Blackjack-Poker ziehen alle gleichzeitig, und `dran` nennt nur den ersten,
 * der noch nicht fertig ist. Eigene Karten stehen nie in `fremdeKarten` —
 * der Sitz, der dort fehlt, ist man selbst.
 */
function eigenerSitz(sicht: EasyPokerSicht): number | null {
  const fremd = sicht.fremdeKarten ?? {};
  const ich = sicht.sitze?.find((s) => !(s in fremd));
  return ich ?? sicht.dran;
}

function gegnerVon(sicht: EasyPokerSicht, ich: number): number[] {
  return sicht.imSpiel.filter((s) => s !== ich);
}

/**
 * Was ein Setzen hoechstens und mindestens kosten darf — dieselbe Rechnung
 * wie `setzSpanne` in partie.ts, aus der Sicht nachgezogen, weil der Bot
 * `legalActions` nicht bekommt.
 *
 * Oben: eigener Stapel, gedeckelt auf das, was der reichste Gegner noch
 * stellen kann. Unten: Ohne offenen Einsatz ist die Mindesterhoehung der
 * grosse Blind (`letzteErhoehung` steht zu Beginn jeder Strasse darauf und
 * steigt nur durch ein Erhoehen, nach dem man selbst etwas zu zahlen haette).
 * Mit offenem Einsatz kennt der Bot die letzte Erhoehung nicht — der
 * Vorschlag des Servers (`setzKosten`) liegt aber nie unter dem Minimum,
 * also ist er die sichere Untergrenze.
 */
export function setzRahmen(sicht: EasyPokerSicht, ich: number): { lo: number; hi: number } | null {
  if (sicht.setzKosten === null) return null;
  const eigen = sicht.jetons[ich] ?? 0;
  const meinEinsatz = sicht.einsatz[ich] ?? 0;
  const deckel = Math.max(
    0,
    ...gegnerVon(sicht, ich).map((g) => (sicht.einsatz[g] ?? 0) + (sicht.jetons[g] ?? 0) - meinEinsatz),
  );
  const hi = Math.min(eigen, deckel);
  const lo = sicht.zuZahlen === 0 ? Math.min(sicht.grosserBlind, hi) : Math.min(sicht.setzKosten, hi);
  if (hi <= sicht.zuZahlen || lo <= sicht.zuZahlen) return null;
  return { lo, hi };
}

/**
 * Spaete Position: Knopf, und ab vier Sitzen auch der Platz davor. Wer
 * zuletzt handelt, weiss mehr und darf lockerer spielen — die aelteste
 * Faustregel am Pokertisch.
 */
function spaetePosition(sicht: EasyPokerSicht, ich: number): boolean {
  const sitze = [...sicht.sitze].sort((a, b) => a - b);
  const n = sitze.length;
  const abstand = (sitze.indexOf(ich) - sitze.indexOf(sicht.geber) + n) % n;
  return abstand === 0 || (n >= 4 && abstand === n - 1);
}

/** Der Topf, um den gespielt wird — beim Geisterbro mit dem Uebertrag. */
function spielTopf(sicht: EasyPokerSicht): number {
  return sicht.topf + (sicht.modus === 'ghost' ? (sicht.uebertrag ?? 0) : 0);
}

// ---------------------------------------------------------------------------
// Stufe und Stil
// ---------------------------------------------------------------------------

interface Koennen {
  /** Stichproben fuer die Gewinnchance; 0 = nur Faustregel. */
  readonly stichproben: number;
  /** So weit liegt die gefuehlte Gewinnchance daneben (Standardabweichung). */
  readonly rauschen: number;
  /**
   * Disziplin beim Mitgehen: Aufschlag auf die Pot Odds. Negativ heisst
   * "geht zu oft mit" — der klassische Anfaengerfehler.
   */
  readonly disziplin: number;
  /**
   * Wie stark ein Einsatz des Gegners die eigene Einschaetzung drueckt. Wer
   * einen Topfeinsatz bekommt, liegt gegen eine zufaellige Hand vorn, gegen
   * die Hand eines Setzenden aber nicht mehr — das zu wissen ist Koennen.
   */
  readonly lesen: number;
}

const KOENNEN: Readonly<Record<BotLevel, Koennen>> = {
  anfaenger: { stichproben: 0, rauschen: 0.1, disziplin: -0.1, lesen: 0 },
  standard: { stichproben: 150, rauschen: 0.05, disziplin: 0, lesen: 0.25 },
  experte: { stichproben: 250, rauschen: 0.025, disziplin: 0.02, lesen: 0.35 },
  genie: { stichproben: 400, rauschen: 0.01, disziplin: 0.03, lesen: 0.4 },
};

/** Stellschrauben — offen fuer die Arena (`--param stichproben=600`). */
export const POKER_PARAMETER = {
  /** Ueberschreibt die Stichproben aller rechnenden Stufen, wenn > 0. */
  stichproben: 0,
};

export interface Stil {
  /** -0.4 (eng) bis +0.4 (locker): verschiebt alle Schwellen fuers Mitspielen. */
  readonly locker: number;
  /** 0.25 (passiv) bis 0.85 (aggressiv): wie oft und wie gross gesetzt wird. */
  readonly aggro: number;
  /** Grundrate fuer reine Bluffs. */
  readonly bluff: number;
}

/**
 * Stil je Sitz, fest fuer die ganze Partie. Aus Sitz und Name gehasht statt
 * gewuerfelt: Der Bot hat kein Gedaechtnis zwischen zwei Zuegen, und ein
 * Stil, der jede Hand wechselt, ist keiner.
 */
export function stilVon(sicht: EasyPokerSicht, ich: number): Stil {
  const name = sicht.namen?.[ich] ?? '';
  let h = 2166136261 ^ Math.imul(ich + 1, 2654435761);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  h >>>= 0;
  const a = (h % 1009) / 1008;
  const b = ((h >>> 11) % 1013) / 1012;
  return { locker: -0.4 + 0.8 * a, aggro: 0.25 + 0.6 * b, bluff: 0.04 + 0.08 * b };
}

/** Normalverteilt um 0 (Box-Muller) — fuer das Rauschen der Einschaetzung. */
function normal(zufall: Zufall): number {
  const u = Math.max(1e-9, zufall());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * zufall());
}

// ---------------------------------------------------------------------------
// Handstaerke ohne Rechnen (Faustregeln, Stufe Anfaenger)
// ---------------------------------------------------------------------------

/**
 * Chen-Formel: Punkte fuer zwei Startkarten, von -1 (Sieben-Zwei) bis 20
 * (Asse). Alt, kurz und fuer diesen Zweck genau richtig: Sie kennt Paare,
 * gleiche Farbe, Luecke und Strassenpotenzial und braucht dafuer keine
 * Tabelle mit 169 Eintraegen, die niemand pruefen koennte.
 */
export function chenPunkte(karten: readonly Karte[]): number {
  const [a, b] = karten;
  if (!a || !b) return 0;

  const hoch = Math.max(rang(a.wert), rang(b.wert));
  const tief = Math.min(rang(a.wert), rang(b.wert));

  const grundwert = (r: number): number => {
    if (r === 14) return 10;
    if (r === 13) return 8;
    if (r === 12) return 7;
    if (r === 11) return 6;
    return r / 2;
  };

  let punkte = grundwert(hoch);
  if (hoch === tief) punkte = Math.max(punkte * 2, 5);
  if (a.farbe === b.farbe) punkte += 2;

  const luecke = hoch - tief - 1;
  if (hoch !== tief) {
    if (luecke === 1) punkte -= 1;
    else if (luecke === 2) punkte -= 2;
    else if (luecke === 3) punkte -= 4;
    else if (luecke >= 4) punkte -= 5;
    // Zwei niedrige, dicht beieinanderliegende Karten bauen Strassen.
    if (luecke <= 1 && hoch < 12) punkte += 1;
  }
  return Math.ceil(punkte);
}

/** Vier Karten einer Farbe und noch eine Brettkarte zu kommen. */
function hatFarbZug(alle: readonly Karte[], brettLaenge: number): boolean {
  if (brettLaenge >= 5) return false;
  const zaehler = new Map<string, number>();
  for (const karte of alle) zaehler.set(karte.farbe, (zaehler.get(karte.farbe) ?? 0) + 1);
  return [...zaehler.values()].some((anzahl) => anzahl === 4);
}

/** Vier aufeinanderfolgende Werte — der Zug auf eine Strasse. */
function hatStrassenZug(alle: readonly Karte[], brettLaenge: number): boolean {
  if (brettLaenge >= 5) return false;
  const raenge = new Set(alle.map((karte) => rang(karte.wert)));
  if (raenge.has(14)) raenge.add(1);
  for (const start of raenge) {
    let laenge = 0;
    for (let i = 0; i < 4; i++) if (raenge.has(start - i)) laenge++;
    if (laenge === 4) return true;
  }
  return false;
}

function hatZug(sicht: EasyPokerSicht): boolean {
  if (sicht.modus === 'fuenf') return false;
  const alle = [...sicht.meineKarten, ...sicht.brett];
  return hatFarbZug(alle, sicht.brett.length) || hatStrassenZug(alle, sicht.brett.length);
}

/**
 * Staerke nach dem Flop, ohne zu rechnen (0..1, gegen EINEN Gegner gedacht).
 *
 * Zwei Dinge braucht diese Zahl ueber die Kategorie hinaus, und beide sind
 * die Stellen, an denen ein naiver Bot Jetons verschenkt: ob man nur das
 * Brett spielt (dann hat der Gegner dieselbe Hand), und ob ein Paar das
 * Spitzenpaar ist.
 */
function brettStaerke(sicht: EasyPokerSicht): number {
  const staerke = sicht.meineStaerke;
  if (!staerke) return 0;

  const eigeneIds = new Set(sicht.meineKarten.map((karte) => karte.id));
  const eigeneImSpiel = staerke.karten.filter((karte) => eigeneIds.has(karte.id)).length;
  const brettRaenge = sicht.brett.map((karte) => rang(karte.wert));
  const hoechsteBrettkarte = brettRaenge.length > 0 ? Math.max(...brettRaenge) : 0;

  let wert = kategorieWert(staerke);
  if (staerke.kategorie === KATEGORIE.paar) wert = (staerke.werte[0] ?? 0) >= hoechsteBrettkarte ? 0.62 : 0.45;
  if (staerke.kategorie === KATEGORIE.hoechsteKarte) {
    wert = Math.max(...sicht.meineKarten.map((karte) => rang(karte.wert)), 0) >= 13 ? 0.3 : 0.18;
  }
  if (eigeneImSpiel === 0) wert = Math.min(wert, 0.3);
  if (hatZug(sicht)) wert = Math.max(wert, 0.5);
  return wert;
}

function kategorieWert(staerke: Bewertung): number {
  switch (staerke.kategorie) {
    case KATEGORIE.strassenFlush: return 1;
    case KATEGORIE.vierling: return 0.99;
    case KATEGORIE.fullHouse: return 0.97;
    case KATEGORIE.flush: return 0.93;
    case KATEGORIE.strasse: return 0.9;
    case KATEGORIE.drilling: return 0.85;
    case KATEGORIE.zweiPaare: return 0.75;
    case KATEGORIE.paar: return 0.55;
    default: return 0.2;
  }
}

/** Five Card Draw ohne Rechnen: Kategorie, vor dem Tausch zaehlen Zuege mit. */
function fuenfStaerke(sicht: EasyPokerSicht): number {
  const staerke = sicht.meineStaerke ?? (sicht.meineKarten.length >= 5 ? besteHand(sicht.meineKarten) : null);
  if (!staerke) return 0;
  let wert = kategorieWert(staerke);
  if (staerke.kategorie === KATEGORIE.paar) wert = (staerke.werte[0] ?? 0) >= 11 ? 0.62 : 0.48;
  const vorTausch = sicht.strasse === 'preflop' || sicht.strasse === 'tausch';
  if (vorTausch && staerke.kategorie <= KATEGORIE.paar) {
    if (hatFarbZug(sicht.meineKarten, 0)) wert = Math.max(wert, 0.5);
    else if (hatStrassenZug(sicht.meineKarten, 0)) wert = Math.max(wert, 0.45);
  }
  return wert;
}

// ---------------------------------------------------------------------------
// Five Card Draw: was getauscht wird
// ---------------------------------------------------------------------------

/**
 * Welche Karten der Bot abwirft — die uebliche Faustregel: Was eine
 * Kombination bildet, bleibt; vier zu einer Farbe oder Strasse holen die
 * fuenfte; sonst die zwei hoechsten behalten.
 */
export function tauschWahl(hand: readonly Karte[], tauschMax: number): number[] {
  if (hand.length < 5) return [];
  const bewertung = besteHand(hand);
  const k = bewertung.kategorie;
  if (k >= KATEGORIE.strasse) return [];
  const nachWert = new Map<number, Karte[]>();
  for (const karte of hand) {
    const r = rang(karte.wert);
    nachWert.set(r, [...(nachWert.get(r) ?? []), karte]);
  }
  const mehrfach = new Set([...nachWert.values()].filter((g) => g.length >= 2).flat().map((x) => x.id));
  if (mehrfach.size > 0) {
    return hand.filter((x) => !mehrfach.has(x.id)).map((x) => x.id).slice(0, tauschMax);
  }
  // Vier einer Farbe: die fuenfte tauschen.
  const farben = new Map<string, Karte[]>();
  for (const karte of hand) farben.set(karte.farbe, [...(farben.get(karte.farbe) ?? []), karte]);
  const farbe = [...farben.values()].find((g) => g.length === 4);
  if (farbe) return hand.filter((x) => !farbe.includes(x)).map((x) => x.id);
  // Vier in Folge: die fremde Karte tauschen.
  for (const raus of hand) {
    const rest = hand.filter((x) => x !== raus).map((x) => rang(x.wert)).sort((a, b) => a - b);
    const folge = rest.every((r, i) => i === 0 || r === rest[i - 1]! + 1);
    const radfolge = rest.join() === '2,3,4,14';
    if (folge || radfolge) return [raus.id];
  }
  const geordnet = [...hand].sort((a, b) => rang(b.wert) - rang(a.wert));
  return geordnet.slice(2).map((x) => x.id).slice(0, tauschMax);
}

// ---------------------------------------------------------------------------
// Gewinnchance per Stichprobe
// ---------------------------------------------------------------------------

/** Zieht ohne Zuruecklegen aus einem Stapel — ein Fisher-Yates, der nur so weit mischt, wie gezogen wird. */
function zieher(stapel: Karte[], zufall: Zufall): { reset: () => void; zieh: () => Karte | undefined } {
  let i = 0;
  return {
    reset: () => {
      i = 0;
    },
    zieh: () => {
      if (i >= stapel.length) return undefined;
      const j = i + Math.floor(zufall() * (stapel.length - i));
      const t = stapel[i]!;
      stapel[i] = stapel[j]!;
      stapel[j] = t;
      return stapel[i++];
    },
  };
}

/** Blackjack-Wert nach der ueblichen Bankregel: ziehen bis mindestens 17. */
function bankWert(hand: readonly Karte[], gezogen: Karte[], zieh: () => Karte | undefined): number {
  let w = blackjackWert(hand, gezogen);
  while (!w.bust && w.wert < 17) {
    const k = zieh();
    if (!k) break;
    gezogen.push(k);
    w = blackjackWert(hand, gezogen);
  }
  return w.bust ? 0 : w.wert;
}

export interface Chancen {
  /** Anteil am Pokertopf (geteilte Toepfe anteilig, Geist eingerechnet). */
  readonly poker: number;
  /** Blackjack-Poker: Anteil an der Blackjack-Haelfte; sonst null. */
  readonly blackjack: number | null;
  /** Was von einem Topf im Schnitt bei mir landet. */
  readonly gesamt: number;
  /**
   * Blackjack-Poker, Ziehphase: Anteil an der Blackjack-Haelfte, wenn ich mit
   * Wert v stehen bleibe (Index = Wert, 0..21). Die Gegner ziehen dabei nach
   * der Bankregel weiter, soweit sie noch nicht fertig sind.
   */
  readonly blackjackBeiWert: readonly number[] | null;
}

/**
 * Gewinnchance der eigenen Hand gegen alle, die noch im Spiel sind: Ihre
 * verdeckten Karten und das restliche Brett werden aus dem uebrigen Blatt
 * gezogen, dann entscheidet die echte Handbewertung. Ein geteilter Topf zaehlt
 * anteilig.
 *
 * Die Varianten rechnen hier mit, statt eigene Bots zu bekommen:
 *
 * - **Geisterbro:** Wer gewinnt, muss noch den Geist schlagen. Verliert er,
 *   bleibt der Topf fuer die naechste Hand liegen — dann ist er nicht weg,
 *   aber nur noch ein Anteil wie jeder andere wert. Ein knapper Sieg zaehlt
 *   damit weniger, ein Monster fast unveraendert.
 * - **Blackjack-Poker:** Halbe-halbe. Die Gegner haben so viele verdeckte
 *   Karten gezogen, wie die Sicht verraet; vor der Ziehphase ziehen alle
 *   (auch ich) nach der Bankregel.
 * - **Shuffle-Poker:** nichts Besonderes. Die Sicht zeigt nach dem Mischen
 *   nur noch die neuen Karten, die alten sind fuer den Bot weg — genau wie
 *   sie es fuer die Regel sind.
 */
export function chancen(sicht: EasyPokerSicht, stichproben: number, zufall: Zufall = Math.random): Chancen {
  const ich = eigenerSitz(sicht);
  const leer = { poker: 0, blackjack: null, gesamt: 0, blackjackBeiWert: null };
  if (ich === null || sicht.meineKarten.length < 2) return leer;
  if (sicht.modus === 'fuenf') {
    const p = gewinnchanceFuenf(sicht, ich, stichproben, zufall);
    return { poker: p, blackjack: null, gesamt: p, blackjackBeiWert: null };
  }
  const gegner = gegnerVon(sicht, ich);
  if (gegner.length === 0) return { poker: 1, blackjack: 1, gesamt: 1, blackjackBeiWert: null };

  const bj = sicht.modus === 'blackjack';
  const ghost = sicht.modus === 'ghost' && (sicht.geistVerdeckt ?? 0) > 0;
  const meineGezogen = sicht.meineGezogen ?? [];
  const bekannt = new Set<number>([...sicht.meineKarten, ...sicht.brett, ...meineGezogen].map((k) => k.id));
  for (const karten of Object.values(sicht.fremdeKarten ?? {})) for (const k of karten ?? []) bekannt.add(k.id);
  const rest = erstelleBlatt().filter((k) => !bekannt.has(k.id));
  const { reset, zieh } = zieher(rest, zufall);

  // Vor der Ziehphase hat noch niemand gezogen — dann ziehen alle in der Stichprobe.
  const vorZiehen = bj && sicht.strasse === 'preflop';
  const inZiehphase = bj && sicht.strasse === 'ziehen';
  const fertig = new Set(sicht.fertigGezogen ?? []);
  const fehltBrett = 5 - sicht.brett.length;
  const anteilUebertrag = 1 / (gegner.length + 1);

  let summePoker = 0;
  let summeBj = 0;
  const beiWert = inZiehphase ? new Array<number>(22).fill(0) : null;
  let n = 0;
  for (; n < stichproben; n++) {
    reset();
    const haende: Karte[][] = [];
    for (let g = 0; g < gegner.length; g++) {
      const a = zieh();
      const b = zieh();
      if (!a || !b) return { ...leer, poker: 0.5, gesamt: 0.5 };
      haende.push([a, b]);
    }
    const gezogenGegner: Karte[][] = gegner.map((g) => {
      const anzahl = bj ? (sicht.gezogenAnzahl?.[g] ?? 0) : 0;
      const karten: Karte[] = [];
      for (let i = 0; i < anzahl; i++) {
        const k = zieh();
        if (k) karten.push(k);
      }
      return karten;
    });
    const geist = ghost ? [zieh()!, zieh()!] : [];
    const brett = [...sicht.brett];
    for (let i = 0; i < fehltBrett; i++) brett.push(zieh()!);

    const meine = besteHand([...sicht.meineKarten, ...brett]);
    let besser = false;
    let gleich = 0;
    for (let g = 0; g < haende.length && !besser; g++) {
      const v = vergleicheHaende(besteHand([...haende[g]!, ...brett]), meine);
      if (v > 0) besser = true;
      else if (v === 0) gleich++;
    }
    let poker = besser ? 0 : 1 / (gleich + 1);
    if (ghost && poker > 0) {
      const v = vergleicheHaende(meine, besteHand([...geist, ...brett]));
      const verfaellt = v > 0 ? 0 : v < 0 ? 1 : 0.5;
      poker *= 1 - verfaellt + verfaellt * anteilUebertrag;
    }
    summePoker += poker;

    if (bj) {
      // Gegner: ihre gezogenen Karten, vor/in der Ziehphase weiter nach Bankregel.
      const gegnerWerte = gegner.map((g, i) => {
        const weiterZiehen = vorZiehen || (inZiehphase && !fertig.has(g));
        if (weiterZiehen) return bankWert(haende[i]!, gezogenGegner[i]!, zieh);
        const w = blackjackWert(haende[i]!, gezogenGegner[i]!);
        return w.bust ? 0 : w.wert;
      });
      const anteilBei = (wert: number): number => {
        if (wert <= 0) return 0;
        let gleichBj = 0;
        for (const w of gegnerWerte) {
          if (w > wert) return 0;
          if (w === wert) gleichBj++;
        }
        return 1 / (gleichBj + 1);
      };
      if (beiWert) for (let w = 4; w <= 21; w++) beiWert[w]! += anteilBei(w);
      const meinWert = vorZiehen
        ? bankWert(sicht.meineKarten, [...meineGezogen], zieh)
        : (() => {
            const w = blackjackWert(sicht.meineKarten, meineGezogen);
            return w.bust ? 0 : w.wert;
          })();
      summeBj += anteilBei(meinWert);
    }
  }
  const poker = summePoker / n;
  if (!bj) return { poker, blackjack: null, gesamt: poker, blackjackBeiWert: null };
  const blackjack = summeBj / n;
  return {
    poker,
    blackjack,
    gesamt: 0.5 * poker + 0.5 * blackjack,
    blackjackBeiWert: beiWert ? beiWert.map((s) => s / n) : null,
  };
}

/** Kurzform: was im Schnitt vom Topf bei mir landet. */
export function gewinnchance(sicht: EasyPokerSicht, stichproben = 400, zufall: Zufall = Math.random): number {
  return chancen(sicht, stichproben, zufall).gesamt;
}

/**
 * Five Card Draw: Die Gegner bekommen fuenf Zufallskarten. Vor dem Tausch
 * tauscht der Bot in jeder Stichprobe nach seiner eigenen Regel — die Gegner
 * nicht, das gleicht ungefaehr aus, dass sie sich ebenso verbessern koennen
 * wie er, aber nicht wissen, was er haelt.
 */
function gewinnchanceFuenf(sicht: EasyPokerSicht, ich: number, stichproben: number, zufall: Zufall): number {
  const rest = erstelleBlatt().filter((k) => !sicht.meineKarten.some((m) => m.id === k.id));
  const gegner = gegnerVon(sicht, ich);
  if (gegner.length === 0) return 1;
  const vorTausch = sicht.strasse === 'preflop';
  const weg = vorTausch ? new Set(tauschWahl(sicht.meineKarten, sicht.tauschMax)) : new Set<number>();
  const noetig = gegner.length * 5 + weg.size;
  if (rest.length < noetig) return 0.5;
  const { reset, zieh } = zieher(rest, zufall);
  let summe = 0;
  for (let n = 0; n < stichproben; n++) {
    reset();
    const haende = gegner.map(() => [zieh()!, zieh()!, zieh()!, zieh()!, zieh()!]);
    const meine = besteHand(sicht.meineKarten.map((k) => (weg.has(k.id) ? zieh()! : k)));
    let besser = false;
    let gleich = 0;
    for (let g = 0; g < haende.length && !besser; g++) {
      const v = vergleicheHaende(besteHand(haende[g]!), meine);
      if (v > 0) besser = true;
      else if (v === 0) gleich++;
    }
    if (!besser) summe += 1 / (gleich + 1);
  }
  return summe / stichproben;
}

// ---------------------------------------------------------------------------
// Entscheidung
// ---------------------------------------------------------------------------

interface Lage {
  readonly sicht: EasyPokerSicht;
  readonly ich: number;
  readonly koennen: Koennen;
  readonly stil: Stil;
  readonly zufall: Zufall;
}

export function botZug(sicht: EasyPokerSicht, level?: BotLevel, zufall: Zufall = Math.random): EasyPokerAktion {
  if (sicht.strasse === 'tausch') return { typ: 'tauschen', karten: tauschWahl(sicht.meineKarten, sicht.tauschMax) };
  // Shuffle-Poker: Bots sehen ihre Karten sofort und tippen „Weiter".
  if (sicht.strasse === 'mischen') return { typ: 'weiter' };
  // Geisterbro: Liegt am Ende noch ein Pot, spielt der Bot gern weiter.
  if (sicht.strasse === 'nachfrage') return { typ: 'nochEine', ja: true };

  const ich = eigenerSitz(sicht) ?? 0;
  const basis = KOENNEN[level ?? 'standard'] ?? KOENNEN.standard;
  const koennen =
    POKER_PARAMETER.stichproben > 0 && basis.stichproben > 0
      ? { ...basis, stichproben: POKER_PARAMETER.stichproben }
      : basis;
  const lage: Lage = { sicht, ich, koennen, stil: stilVon(sicht, ich), zufall };

  if (sicht.strasse === 'ziehen') return ziehZug(lage);

  const holdemVorFlop = sicht.modus !== 'fuenf' && sicht.strasse === 'preflop';
  if (holdemVorFlop) return vorFlopZug(lage);
  return nachFlopZug(lage);
}

/** Setzen mit einem Wunschbetrag, auf das Erlaubte geklemmt. */
function setzen(rahmen: { lo: number; hi: number }, wunsch: number): EasyPokerAktion {
  let betrag = Math.round(wunsch);
  // Wer schon fast alles setzt, setzt alles: Ein Rest von ein paar Jetons
  // hinter dem Einsatz ist keine Entscheidung mehr, nur ein spaeterer Zwang.
  if (betrag >= rahmen.hi * 0.8) betrag = rahmen.hi;
  return { typ: 'setzen', betrag: Math.max(rahmen.lo, Math.min(rahmen.hi, betrag)) };
}

/**
 * Vor dem Flop: Chen-Punkte gegen Schwellen.
 *
 * Die Schwelle zum Erhoehen faellt mit weniger Spielern (zu zweit ist fast
 * jede Hand spielbar, zu sechst nicht) und in spaeter Position. Ein lockerer
 * Stil senkt sie, ein enger hebt sie. Gegen eine Erhoehung braucht es mehr,
 * je groesser sie ist. Wer weniger als zehn grosse Blinds hat, spielt nur
 * noch all-in oder gar nicht — ein Mitgehen wuerde den Stapel ohnehin binden.
 */
function vorFlopZug(lage: Lage): EasyPokerAktion {
  const { sicht, ich, koennen, stil, zufall } = lage;
  const bb = Math.max(1, sicht.grosserBlind);
  const spieler = sicht.imSpiel.length;
  const spaet = spaetePosition(sicht, ich);
  const rahmen = setzRahmen(sicht, ich);
  const zuZahlen = sicht.zuZahlen;
  const eigen = sicht.jetons[ich] ?? 0;
  const topf = spielTopf(sicht);

  let punkte = chenPunkte(sicht.meineKarten) + normal(zufall) * koennen.rauschen * 12;
  // Blackjack-Poker: Zwei Karten, die schon nah an 21 liegen, sind die halbe Miete.
  if (sicht.modus === 'blackjack') {
    const bj = blackjackWert(sicht.meineKarten);
    if (bj.natuerlich) punkte += 4;
    else if (bj.wert >= 19) punkte += 2;
    else if (bj.wert >= 17) punkte += 1;
  }
  // Geisterbro: Ein knapper Sieg kann verfallen — nur ein wenig enger.
  if (sicht.modus === 'ghost') punkte -= 0.5;

  const erhoehenAb = (spieler >= 5 ? 9 : spieler >= 3 ? 8 : 6) - (spaet ? 1 : 0) - stil.locker * 2.5;
  const spielenAb = erhoehenAb - 3 - stil.locker;

  // Kurzer Stapel: schieben oder passen.
  if (eigen <= bb * 10) {
    if (rahmen && punkte >= erhoehenAb - 1) return setzen(rahmen, rahmen.hi);
    if (zuZahlen === 0) return { typ: 'schieben' };
    if (zuZahlen <= bb && punkte >= spielenAb) return { typ: 'mitgehen', betrag: zuZahlen };
    return { typ: 'passen' };
  }

  const eroeffnen = (): EasyPokerAktion =>
    setzen(rahmen!, zuZahlen + Math.max(2 * bb, topf * (0.75 + 0.5 * zufall())));

  // Niemand hat erhoeht (Limp, kleiner Blind, Option des grossen Blinds).
  if (hoechsterEinsatz(sicht) <= bb) {
    if (rahmen && punkte >= erhoehenAb && zufall() < 0.75 + 0.2 * stil.aggro) return eroeffnen();
    // Stehlen aus spaeter Position: mit einer Hand knapp unter der Schwelle.
    if (rahmen && spaet && punkte >= spielenAb - 1 && zufall() < 0.15 + 0.35 * stil.aggro) return eroeffnen();
    if (zuZahlen === 0) return { typ: 'schieben' };
    // Mitgehen fuer einen halben Blind (kleiner Blind) braucht weniger.
    if (punkte >= spielenAb - (zuZahlen < bb ? 1.5 : 0)) return { typ: 'mitgehen', betrag: zuZahlen };
    return { typ: 'passen' };
  }

  // Gegen eine Erhoehung.
  const inBlinds = zuZahlen / bb;
  const allIn = zuZahlen >= eigen;
  const gross = zuZahlen > eigen * 0.35;
  const premium = punkte >= Math.max(12, erhoehenAb + 3);
  if (rahmen && premium && zufall() < 0.6 + 0.35 * stil.aggro) {
    // Mit Assen oder Koenigen gegen eine grosse Erhoehung: gleich alles.
    if (gross) return setzen(rahmen, rahmen.hi);
    return setzen(rahmen, zuZahlen + (topf + zuZahlen) * (0.8 + 0.4 * zufall()));
  }
  const odds = zuZahlen / (topf + zuZahlen);
  let noetig = erhoehenAb + (inBlinds > 8 ? 2 : inBlinds > 4 ? 1 : 0) + (allIn ? 1.5 : 0);
  // Billig mitgehen darf man mit mehr Haenden (Pot Odds) — der Anfaenger
  // geht ohnehin mit zu vielem mit (negative Disziplin).
  if (odds < 0.25) noetig -= 2;
  noetig += koennen.disziplin * 20;
  if (punkte >= noetig) return { typ: 'mitgehen', betrag: zuZahlen };
  // Ein seltener Bluff-Reraise aus spaeter Position, damit Erhoehen nicht automatisch durchgeht.
  if (rahmen && spaet && !gross && punkte >= spielenAb && zufall() < 0.06 * stil.aggro) {
    return setzen(rahmen, zuZahlen + (topf + zuZahlen) * 0.9);
  }
  return { typ: 'passen' };
}

function hoechsterEinsatz(sicht: EasyPokerSicht): number {
  return Math.max(0, ...Object.values(sicht.einsatz ?? {}));
}

/** Geschaetzte Gewinnchance (Anteil am Topf), mit Rauschen je nach Stufe. */
function einschaetzung(lage: Lage): { chance: number; rechnet: boolean } {
  const { sicht, ich, koennen, zufall } = lage;
  const gegner = Math.max(1, gegnerVon(sicht, ich).length);
  let chance: number;
  if (koennen.stichproben > 0) {
    chance = chancen(sicht, koennen.stichproben, zufall).gesamt;
  } else {
    // Faustregel gegen einen Gegner, fuer mehrere grob hochgerechnet.
    const roh = sicht.modus === 'fuenf' ? fuenfStaerke(sicht) : brettStaerke(sicht);
    chance = Math.pow(roh, 0.6 + 0.6 * gegner);
  }
  chance += normal(zufall) * koennen.rauschen;
  return { chance: Math.max(0, Math.min(1, chance)), rechnet: koennen.stichproben > 0 };
}

/**
 * Ab dem Flop (und Five Card Draw ganz): Gewinnchance gegen Pot Odds.
 *
 * Die Wertschwelle haengt am fairen Anteil 1/(Spieler): Zu zweit muss eine
 * Hand deutlich ueber 50 % liegen, um auf Wert zu setzen, zu viert reichen
 * gut 40 % — man spielt gegen drei Haende, nicht gegen eine.
 */
function nachFlopZug(lage: Lage): EasyPokerAktion {
  const { sicht, ich, koennen, stil, zufall } = lage;
  const gegner = Math.max(1, gegnerVon(sicht, ich).length);
  const fair = 1 / (gegner + 1);
  const topf = spielTopf(sicht);
  const zuZahlen = sicht.zuZahlen;
  const eigen = sicht.jetons[ich] ?? 0;
  const rahmen = setzRahmen(sicht, ich);
  const spaet = spaetePosition(sicht, ich);
  const zug = hatZug(sicht) && sicht.brett.length < 5;
  const letzteSetzrunde =
    sicht.strasse === 'river' || sicht.strasse === 'nachTausch' || (sicht.modus !== 'fuenf' && sicht.brett.length >= 5);

  const { chance } = einschaetzung(lage);
  const wertAb = fair + (1 - fair) * (0.3 - 0.12 * stil.aggro - 0.05 * stil.locker);
  const stark = wertAb + (1 - wertAb) * 0.45;

  /** Groesse als Anteil am Topf: ein Drittel bis voll, staerker = groesser. */
  const groesse = (c: number): number => {
    const ueber = Math.max(0, Math.min(1, (c - wertAb) / Math.max(0.05, 1 - wertAb)));
    const anteil = Math.min(1, Math.max(0.33, 0.33 + 0.5 * ueber + 0.3 * (zufall() - 0.5) + 0.08 * (stil.aggro - 0.5)));
    return anteil;
  };

  if (zuZahlen === 0) {
    if (!rahmen) return { typ: 'schieben' };
    if (chance >= wertAb) {
      // Sehr stark oder kurzer Stapel: alles hinein.
      if (chance >= stark && (eigen <= topf || zufall() < 0.12)) return setzen(rahmen, rahmen.hi);
      // Ab und zu langsam spielen, damit Schieben nicht "schwach" heisst.
      if (zufall() < 0.78 + 0.18 * stil.aggro) return setzen(rahmen, topf * groesse(chance));
      return { typ: 'schieben' };
    }
    // Halbbluff mit Zug auf Farbe oder Strasse.
    if (zug && zufall() < 0.15 + 0.4 * stil.aggro) return setzen(rahmen, topf * (0.4 + 0.35 * zufall()));
    // Reiner Bluff — selten, eher zu zweit und aus spaeter Position.
    const bluffRate = (stil.bluff * (spaet ? 1.6 : 1)) / gegner;
    if (zufall() < bluffRate) return setzen(rahmen, topf * (0.33 + 0.35 * zufall()));
    return { typ: 'schieben' };
  }

  // Es liegt ein Einsatz: Wer setzt, hat im Schnitt mehr als eine Zufallshand.
  const druck = Math.min(1, zuZahlen / Math.max(1, topf));
  const gelesen = chance * (1 - koennen.lesen * druck);
  const odds = zuZahlen / (topf + zuZahlen);
  const allIn = zuZahlen >= eigen;
  // Auf dem Flop gibt es noch Karten — ein Zug ist mehr wert als seine nackte Chance.
  const zugBonus = zug && !letzteSetzrunde ? 0.04 : 0;
  const noetig = odds + 0.02 + (allIn ? 0.06 : 0) + koennen.disziplin - 0.04 * stil.locker;

  if (rahmen && gelesen >= stark && zufall() < 0.5 + 0.4 * stil.aggro) {
    if (eigen <= (topf + zuZahlen) * 1.5 || zufall() < 0.2) return setzen(rahmen, rahmen.hi);
    return setzen(rahmen, zuZahlen + (topf + zuZahlen) * groesse(gelesen));
  }
  if (rahmen && zug && !allIn && gelesen + zugBonus >= noetig - 0.05 && zufall() < 0.04 + 0.12 * stil.aggro) {
    return setzen(rahmen, zuZahlen + (topf + zuZahlen) * (0.5 + 0.25 * zufall()));
  }
  if (gelesen + zugBonus >= noetig) return { typ: 'mitgehen', betrag: zuZahlen };
  // Knapp darunter gelegentlich trotzdem mitgehen: Ein Bot, der jede
  // Grenzhand passt, ist mit zwei Bluffs auszurechnen.
  if (gelesen + zugBonus >= noetig - 0.06 && zufall() < 0.2) return { typ: 'mitgehen', betrag: zuZahlen };
  return { typ: 'passen' };
}

/**
 * Blackjack-Poker, Ziehphase: ziehen oder stehen.
 *
 * Verglichen wird, was vom Topf im Schnitt bei mir landet: Stehen behaelt die
 * Pokerchance und den Blackjack-Anteil beim jetzigen Wert. Ziehen verbessert
 * nur den Blackjack-Anteil — ueberkauft man sich, ist aber BEIDES weg, denn
 * ueber 21 heisst gepasst. Mit einer starken Pokerhand riskiert der Bot
 * deshalb nichts fuer ein paar Blackjack-Punkte, mit einer schwachen zieht er
 * mutiger. Bis zu zwei weitere Karten werden vorausgedacht.
 */
function ziehZug(lage: Lage): EasyPokerAktion {
  const { sicht, ich, koennen, zufall } = lage;
  const gezogen = sicht.meineGezogen ?? [];
  const jetzt = blackjackWert(sicht.meineKarten, gezogen);
  if (jetzt.bust || jetzt.wert >= 21) return { typ: 'stehen' };
  // Der Stapel muss nach dem Ziehen noch Turn und River tragen (RESERVE_NACH_ZIEHEN
  // in partie.ts): Sieht es knapp aus, steht der Bot lieber, als einen
  // verbotenen Zug zu schicken.
  const ausgeteilt =
    sicht.sitze.length * 2 + sicht.brett.length + Object.values(sicht.gezogenAnzahl ?? {}).reduce((s, n) => s + n, 0);
  if (52 - ausgeteilt <= 4) return { typ: 'stehen' };

  // Anfaenger: die Bankregel, mehr nicht.
  if (koennen.stichproben === 0) return jetzt.wert < 17 ? { typ: 'ziehen' } : { typ: 'stehen' };

  const c = chancen(sicht, Math.max(150, koennen.stichproben), zufall);
  const beiWert = c.blackjackBeiWert;
  if (!beiWert) return jetzt.wert < 17 ? { typ: 'ziehen' } : { typ: 'stehen' };

  // Unbekannte Karten nach Wert gezaehlt — daraus kommt die naechste.
  const bekannt = new Set<number>([...sicht.meineKarten, ...sicht.brett, ...gezogen].map((k) => k.id));
  const unbekannt = erstelleBlatt().filter((k) => !bekannt.has(k.id));
  const jeRang = new Map<number, { karte: Karte; anzahl: number }>();
  for (const k of unbekannt) {
    const r = rang(k.wert);
    const e = jeRang.get(r);
    if (e) e.anzahl++;
    else jeRang.set(r, { karte: k, anzahl: 1 });
  }
  const summe = unbekannt.length;

  const stehenWert = (wert: number): number => 0.5 * c.poker + 0.5 * (beiWert[wert] ?? 0);
  const ziehenWert = (karten: readonly Karte[], tiefe: number): number => {
    let ev = 0;
    for (const { karte, anzahl } of jeRang.values()) {
      const neu = [...karten, karte];
      const w = blackjackWert(sicht.meineKarten, neu);
      if (w.bust) continue;
      const stehen = stehenWert(w.wert);
      const weiter = tiefe > 0 && w.wert < 21 ? ziehenWert(neu, tiefe - 1) : 0;
      ev += (anzahl / summe) * Math.max(stehen, weiter);
    }
    return ev;
  };

  const stehen = stehenWert(jetzt.wert);
  const ziehen = ziehenWert(gezogen, 2);
  // Ein Aufschlag, der mit der Pokerhand waechst: Wer viel zu verlieren hat,
  // riskiert die ganze Hand nicht fuer einen Hauch mehr Erwartung.
  return ziehen > stehen * (1 + 0.08 * c.poker) + 0.003 + normal(zufall) * koennen.rauschen * 0.05
    ? { typ: 'ziehen' }
    : { typ: 'stehen' };
}

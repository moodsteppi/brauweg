/**
 * Der Bot.
 *
 * Er soll wie ein ordentlicher Vereinsspieler wirken: keine Glanzleistung,
 * aber auch nichts, worueber sich der Tisch aergert. Frueher war er
 * ausdruecklich schwach und nur als Vertretung gedacht — das traegt nicht
 * mehr, denn in den ersten Wochen werden ganze Runden mit Bots gespielt.
 * Ein Bot, der Augen verschenkt, verdirbt dabei nicht nur sein eigenes
 * Spiel, sondern das seines Partners, und im verdeckten Normalspiel weiss
 * niemand, wen es trifft.
 *
 * Was er kann:
 *
 * - Er kennt seine Stelle im Stich und sticht nicht knapp mit einer teuren
 *   Karte, solange nach ihm noch jemand drueberkommen kann.
 * - Er spielt Fehl-Aesse frueh aus, statt die billigste Karte abzulegen —
 *   ein Ass, das man liegen laesst, wird spaeter gestochen.
 * - Er wirft Fehlkarten ab und haelt seine Truempfe.
 * - Er schmiert, wenn erkennbar der Partner den Stich haelt.
 * - Laeuft eine Fehlfarbe zum ersten Mal und er kann nicht bedienen, sticht
 *   er, statt Augen nachzuwerfen.
 *
 * Was er nicht kann und nicht koennen soll: sich merken, WELCHE KARTEN in
 * frueheren Stichen lagen. Das wertet allein der Genie aus.
 *
 * Seit dem 19. August liest er allerdings die ANSPIELFARBEN der bisherigen
 * Stiche (`farbeSchonAngespielt`). Das ist kein Kartengedaechtnis: Ob Herz
 * schon einmal lief, bekommt am echten Tisch jeder ohne Muehe mit, waehrend
 * das Zaehlen einzelner Karten Arbeit ist. Und ohne diese eine Auskunft laesst
 * sich „beim ersten Anspiel einer Farbe wird gestochen" nicht formulieren.
 *
 * **Vier Spielstaerken** (`BotLevel`, eine Tischeinstellung; Anfaenger wird in
 * der Oberflaeche nicht mehr angeboten, die Stufe bleibt aber im Modul):
 *
 * - **Anfaenger** legt immer die billigste erlaubte Karte. Kein Schmieren,
 *   kein Aufheben von Assen, kein Trumpf sparen — die typischen
 *   Anfaengerfehler bleiben absichtlich drin, damit ein aufgefuellter Tisch
 *   nicht zu leicht wird. Sinnlos ist keiner seiner Zuege; die billigste
 *   Karte ist am echten Anfaengertisch der Normalfall.
 * - **Standard** ist der oben beschriebene Vereinsspieler.
 * - **Experte** spielt wie Standard, zieht aber bei klarer Trumpfmacht die
 *   Truempfe (fuehrt einen hohen Trumpf an statt ein Ass zu cashen) und
 *   **sagt Re/Kontra an, wenn das Blatt es traegt** — nur die Ansage selbst,
 *   nie die Absagenkette (keine 90/60/…): Eine Absage ist eine Prognose ueber
 *   den Spielverlauf, die auch ein Heuristik-Bot nicht seriös treffen kann.
 * - **Genie** zaehlt zusaetzlich die Karten mit (siehe weiter unten).
 *
 * **Seit dem 29.11.2026 heissen die Stufen am Tisch anders** (siehe
 * `botAction` ganz unten): Der Kartenzaehler oben ist jetzt „Experte", und
 * „Genie" ist der Such-Bot aus `suchbot.ts`, der Kartenverteilungen zieht und
 * mit offenen Karten durchrechnet. Die Beschreibungen in diesem Kopf meinen
 * die Faustregel-Stufen unter ihren alten Namen — so heissen sie weiter in
 * `heuristikKarte` und `heuristikAktion`.
 *
 * Zwei Festlegungen:
 *
 * 1. **Ansagen mit Augenmass.** Re und Kontra sagt nur der Experte, und nur
 *    bei klar tragendem Blatt (siehe ansageReif). Ein Solo waehlt der Bot ab
 *    Standard freiwillig, aber ebenfalls nur mit vielen und hohen Truempfen
 *    (chooseVoluntarySolo) — sonst wird er bei aktivem Pflichtsolo jede Runde
 *    vorgefuehrt und spielt es mit irgendeiner Hand. Der Anfaenger sagt
 *    weder Re/Kontra noch ein Solo an.
 *
 *    Schmeissen, Armut und Hochzeit sagt er dagegen immer an, wenn er sie
 *    hat. Das ist keine Einschaetzung, sondern liest sich aus dem Blatt ab,
 *    und wer eine Armut stillschweigend durchspielt, verdirbt vor allem
 *    seinem Partner die Runde.
 *
 * 2. **Er sieht nur die gefilterte Spielersicht.** Die Signatur nimmt
 *    ausschliesslich eine PlayerView entgegen, nie den vollen Rundenzustand.
 *    Damit ist strukturell ausgeschlossen, dass der Bot fremde Handkarten
 *    kennt. Das ist keine Stilfrage: ein Bot mit Vollzugriff waere ein
 *    unschlagbarer Mitspieler und ein Einfallstor, sobald jemand die
 *    Bot-Logik in den Client verlagert.
 */

import { type BotLevel, DEFAULT_BOT_LEVEL } from '@brauweg/game-api';

import { type Card, type Suit, cardKey, cardValue } from './cards.js';
import { type CardOrder, servingSuit, strength } from './order.js';
import { resolveTrick } from './trick.js';
import { SUCH_PARAMETER, suchAktion, suchEntscheidung, suchSolo } from './suchbot.js';
import type { PlayerView, RoundAction } from './round.js';
import type { PartyAction } from './party.js';
import type { Party } from './scoring.js';

/** Ist die Karte in dieser Spielart Trumpf? */
function istTrumpf(card: Card, order: CardOrder): boolean {
  return order.trumps.includes(cardKey(card));
}

/**
 * Wie viele Karten im Blatt schlagen diesen Trumpf noch?
 *
 * Jede Trumpfkarte gibt es doppelt, also zweimal der Rang in der Liste.
 * Fuer Fehlkarten unendlich: Sie koennen von jedem Trumpf gestochen werden,
 * und wie viele davon noch liegen, weiss der Bot nicht.
 */
function schlagenNoch(card: Card, order: CardOrder): number {
  const i = order.trumps.indexOf(cardKey(card));
  return i < 0 ? Number.POSITIVE_INFINITY : i * 2;
}

/**
 * Gilt die Karte als sicher genug, um damit zu stechen?
 *
 * Die Grenze liegt bei den Damen: Ueber einer Karo-Dame stehen im
 * Normalspiel noch acht Karten, ueber einem Karo-Ass achtzehn. Das ist der
 * Unterschied zwischen "wird selten ueberstochen" und "wird meistens
 * ueberstochen".
 */
function sicherGenug(card: Card, order: CardOrder): boolean {
  return schlagenNoch(card, order) <= 8;
}

/**
 * Sitze am Tisch. handCounts fuehrt alle, auch den eigenen.
 *
 * Der Rueckfall auf vier ist fuer unvollstaendige Sichten aus Tests: Ein
 * Absturz waere hier die schlechteste Antwort, denn der Bot laeuft im
 * Server und ein Wurf hier liesse den Tisch stehen.
 */
/**
 * Parteien: was bekannt ist, plus den einen sicheren Schluss.
 *
 * Beobachtet wird nicht hier, sondern in der Runde: `knownParties` fuehrt
 * jeden Sitz, der eine Kreuz-Dame gelegt hat, und zwar dauerhaft bis zum
 * Rundenende. Der Bot muss sich also nichts merken — und kann es auch gar
 * nicht, denn er bekommt bei jedem Zug nur eine Sicht und kein Gedaechtnis.
 *
 * Bleibt der Schluss: Sind ZWEI Sitze als Re bekannt, sind alle uebrigen
 * Kontra. Aus einem einzelnen folgt nichts — es koennte eine stille
 * Hochzeit sein, und dann hat der Zeigende gar keinen Partner.
 */
function parteien(view: PlayerView): Record<number, Party> {
  const bekannt: Record<number, Party> = { ...view.knownParties };
  if (view.myParty !== null) bekannt[view.seat] = view.myParty;
  if (view.gameType?.kind !== 'normal') return bekannt;

  const reSitze = Object.keys(bekannt)
    .map(Number)
    .filter((s) => bekannt[s] === 're');

  if (reSitze.length >= 2) {
    for (const s of Object.keys(view.handCounts ?? {}).map(Number)) {
      if (bekannt[s] === undefined) bekannt[s] = 'kontra';
    }
  }
  return bekannt;
}

function sitzzahl(view: PlayerView): number {
  const n = view.handCounts ? Object.keys(view.handCounts).length : 0;
  return n > 0 ? n : 4;
}

/** Wie viele spielen in diesem Stich noch nach mir? */
function nachMir(view: PlayerView): number {
  return Math.max(0, sitzzahl(view) - 1 - view.currentTrick.length);
}

/**
 * Steht dieser Sitz allein gegen den Rest?
 *
 * Beim Solo ist der Solist die ganze Re-Partei. Fuer ihn aendert sich das
 * Vorzeichen jeder Abwaegung: Es gibt keinen Partner, der einen Stich noch
 * abraeumen oder ihm Augen schmieren koennte. Was er ziehen laesst, ist weg.
 */
function spieltAllein(view: PlayerView): boolean {
  // Fragezeichen wie in parteien(): Der Bot laeuft im Server, und eine
  // unvollstaendige Sicht darf hier keinen Wurf ausloesen — der Tisch bliebe
  // sonst stehen.
  return view.gameType?.kind === 'solo' && view.myParty === 're';
}

/** Augen, die schon im Stich liegen. */
function augenImStich(view: PlayerView): number {
  return view.currentTrick.reduce((s, p) => s + cardValue(p.card), 0);
}

/**
 * Wer haelt den Stich gerade — nach der ECHTEN Engine-Auswertung.
 *
 * Frueher rechnete der Bot den Gewinner selbst aus reinem Rang (`strength`).
 * Das ist falsch, sobald die Reihenfolge mitentscheidet: Bei aktiver Regel
 * „zweite Dulle sticht erste" schlaegt die zweite Herz-Zehn die erste, obwohl
 * beide denselben Rang haben. `resolveTrick` ist dieselbe Funktion, die auch
 * die Runde benutzt — so bewertet der Bot exakt so, wie tatsaechlich gestochen
 * wird (Schweine inbegriffen, weil sie in `order` stecken).
 */
function aktuellerGewinner(view: PlayerView): { seat: number; card: Card } | null {
  if (view.currentTrick.length === 0) return null;
  const res = resolveTrick([...view.currentTrick], view.order, {
    secondDulleBeatsFirst: view.secondDulleBeatsFirst,
  });
  const gewinn = view.currentTrick[res.winningIndex]!;
  return { seat: gewinn.seat, card: gewinn.card };
}

/** Wuerde diese Karte den Stich gewinnen, wenn ich sie jetzt lege? */
function wuerdeGewinnen(view: PlayerView, card: Card): boolean {
  const res = resolveTrick([...view.currentTrick, { card, seat: view.seat }], view.order, {
    secondDulleBeatsFirst: view.secondDulleBeatsFirst,
  });
  return res.winnerSeat === view.seat;
}

/**
 * Abwurf, wenn der Stich an den Gegner geht: so wenig Augen wie moeglich
 * hergeben, ohne dabei einen hohen Trumpf zu verschenken.
 *
 * Die alte `lowestByValue` warf Fehl VOR Trumpf ab — und schob damit eine
 * Fehl-Zehn (zehn Augen!) oder gar den Fuchs dem Gegner zu, statt einer
 * wertlosen Karo-Neun. Hier zaehlt zuerst der Augenwert: die billigste Karte
 * geht weg, bei Gleichstand der am leichtesten zu stechende (schwaechste)
 * Trumpf — so bleibt das teure Blatt beisammen und der Gegner bekommt nichts
 * geschenkt.
 */
function abwurfGegner(view: PlayerView, cards: readonly Card[]): Card {
  return [...cards].sort((a, b) => {
    const v = cardValue(a) - cardValue(b);
    if (v !== 0) return v;
    return schlagenNoch(b, view.order) - schlagenNoch(a, view.order);
  })[0]!;
}

/**
 * Haelt diese Karte den Stich voraussichtlich bis zum Schluss?
 *
 * Trumpf: wenn nur noch wenige darueber liegen. Fehlfarbe: wenn es die
 * hoechste der Farbe ist, also das Ass — gestochen werden kann sie
 * trotzdem, aber darauf schmiert man am Tisch auch.
 */
function haeltSicher(card: Card, order: CardOrder, lead: string): boolean {
  if (istTrumpf(card, order)) return sicherGenug(card, order);
  if (lead === 'T') return false;
  return order.fehl[card.suit].indexOf(cardKey(card)) === 0;
}

/**
 * Abwerfen: die Karte, die am wenigsten kostet.
 *
 * Fehlkarten vor Truempfen, und erst danach nach Augen. Vorher entschied
 * allein der Wert, und eine Karo-Neun (null Augen, aber Trumpf) ging
 * genauso weg wie eine Pik-Neun — der Trumpf fehlte dann spaeter beim
 * Stechen.
 */
function lowestByValue(cards: readonly Card[], view: PlayerView): Card {
  const lead =
    view.currentTrick.length > 0
      ? servingSuit(view.currentTrick[0].card, view.order)
      : null;
  return [...cards].sort((a, b) => {
    const t = Number(istTrumpf(a, view.order)) - Number(istTrumpf(b, view.order));
    if (t !== 0) return t;
    const v = cardValue(a) - cardValue(b);
    if (v !== 0) return v;
    if (lead === null) return 0;
    return strength(a, view.order, lead) - strength(b, view.order, lead);
  })[0];
}

/**
 * Ausspielen.
 *
 * Vorher legte der Bot hier die billigste Karte ab. Im Normalspiel ist das
 * oft eine Karo-Neun — also ein Trumpf, verschenkt, und der Gegner darf
 * kostenlos abraeumen. Ein Vereinsspieler macht es umgekehrt:
 *
 * 1. Fehl-Ass raus, solange es noch sticht. Wer sein Ass aufhebt, sieht es
 *    spaeter gestochen. Bei mehreren das aus der laengsten Farbe — dort ist
 *    die Wahrscheinlichkeit am kleinsten, dass schon jemand blank ist.
 * 2. Sonst die billigste Fehlkarte, bevorzugt aus der kuerzesten Farbe:
 *    Wird die Farbe leer, kann er spaeter stechen.
 * 3. Nur wer ausschliesslich Trumpf hat, spielt Trumpf an.
 */
function chooseLead(view: PlayerView, level: BotLevel): Card {
  const legal = view.legal;
  const fehl = legal.filter((c) => !istTrumpf(c, view.order));

  /*
   * Experte mit klarer Trumpfmacht zieht Truempfe: fuehrt seinen hoechsten
   * sicheren Trumpf an, statt ein Fehl-Ass zu cashen. So verlieren die Gegner
   * ihre Truempfe, bevor sie damit Augen stechen — der Vorteil eines starken
   * Blattes wird eingeloest, statt ihn liegen zu lassen. Nur bei echter Staerke
   * (sechs Truempfe oder beide Kreuz-Damen), sonst entbloesst es die eigene Hand.
   */
  if (level === 'experte') {
    const trumpf = legal.filter((c) => istTrumpf(c, view.order));
    const kreuzDamen = view.hand.filter((c) => c.suit === 'C' && c.rank === 'Q').length;
    if (trumpf.length >= 6 || kreuzDamen === 2) {
      const sicher = trumpf
        .filter((c) => sicherGenug(c, view.order))
        .sort((a, b) => schlagenNoch(a, view.order) - schlagenNoch(b, view.order));
      if (sicher.length > 0) return sicher[0];
    }
  }

  if (fehl.length === 0) return lowestByValue(legal, view);

  const laenge = (suit: string): number =>
    view.hand.filter((c) => !istTrumpf(c, view.order) && c.suit === suit).length;

  const asse = fehl.filter((c) => c.rank === 'A');
  if (asse.length > 0) {
    return [...asse].sort((a, b) => laenge(b.suit) - laenge(a.suit))[0];
  }

  return [...fehl].sort((a, b) => {
    const l = laenge(a.suit) - laenge(b.suit);
    if (l !== 0) return l;
    return cardValue(a) - cardValue(b);
  })[0];
}

function highestByValue(cards: readonly Card[]): Card {
  return [...cards].sort((a, b) => cardValue(b) - cardValue(a))[0];
}

/**
 * Kartenwahl.
 *
 * - Beim Ausspielen: die billigste Karte, damit keine Augen verschenkt werden.
 * - Gewinnt gerade ein bekannter Partner: die wertvollste Karte schmieren.
 * - Sonst: mit der knappsten ausreichenden Karte stechen, wenn moeglich.
 * - Andernfalls: die billigste Karte abwerfen.
 *
 * "Bekannter Partner" heisst: die Parteizugehoerigkeit ist oeffentlich, etwa
 * im Solo oder nach geklaerter Hochzeit. Im verdeckten Normalspiel schmiert
 * der Bot nicht, weil er es nicht wissen kann.
 */
/** Reine Wertsortierung, ohne Trumpf zu schonen — die Anfaengerwahl. */
function plainLowest(cards: readonly Card[]): Card {
  return [...cards].sort((a, b) => {
    const v = cardValue(a) - cardValue(b);
    return v !== 0 ? v : a.id - b.id;
  })[0];
}

// ---------------------------------------------------------------------------
// Genie: kartenzaehlend
//
// Der Genie ist der einzige Bot mit Gedaechtnis: Er liest die vollstaendige
// (oeffentliche) Stichhistorie und weiss dadurch, welche Karten noch im Spiel
// sind. Statt der Faustregel „sicher genug" rechnet er die Wahrheit aus — eine
// Karte haelt den Stich, wenn nachweislich keine hoehere mehr offen ist bzw.
// keiner der Nachfolgenden stechen kann. Damit cashst er sichere Sieger,
// verschenkt keine Augen und schmiert nur auf garantiert gehaltene Stiche.
// ---------------------------------------------------------------------------

/** Alle Karten, die ich sehen kann: eigene Hand plus alles bereits Gelegte. */
function gesehen(view: PlayerView): Map<string, number> {
  const m = new Map<string, number>();
  const add = (c: Card): void => {
    const k = cardKey(c);
    m.set(k, (m.get(k) ?? 0) + 1);
  };
  for (const c of view.hand) add(c);
  for (const t of view.alleStiche ?? []) for (const p of t.played) add(p.card);
  for (const p of view.currentTrick) add(p.card);
  return m;
}

/** Wie oft eine Kartensorte noch ungesehen im Spiel ist (jede gibt es doppelt). */
function offen(g: Map<string, number>, key: string): number {
  return Math.max(0, 2 - (g.get(key) ?? 0));
}

/** Ungesehene Truempfe, die diese Trumpfkarte schlagen. */
function offeneHoehereTruempfe(view: PlayerView, card: Card, g: Map<string, number>): number {
  const i = view.order.trumps.indexOf(cardKey(card));
  if (i < 0) return 0;
  let n = 0;
  for (let j = 0; j < i; j++) n += offen(g, view.order.trumps[j]!);
  // „Zweite Dulle sticht erste": die andere Herz-Zehn schlaegt meine trotz
  // gleichen Rangs.
  if (view.secondDulleBeatsFirst && cardKey(card) === 'HT') n += offen(g, 'HT');
  return n;
}

/** Ungesehene hoehere Karten DERSELBEN Fehlfarbe. */
function offeneHoehereFehl(view: PlayerView, card: Card, g: Map<string, number>): number {
  const reihe = view.order.fehl[card.suit] ?? [];
  const idx = reihe.indexOf(cardKey(card));
  if (idx < 0) return 0;
  let n = 0;
  for (let j = 0; j < idx; j++) n += offen(g, reihe[j]!);
  return n;
}

/** Ungesehene Truempfe insgesamt. */
function offeneTruempfeGesamt(view: PlayerView, g: Map<string, number>): number {
  let n = 0;
  for (const k of view.order.trumps) n += offen(g, k);
  return n;
}

/** Sitze, die in diesem Stich NACH mir legen. */
function spaetereSeats(view: PlayerView): number[] {
  const gespielt = new Set(view.currentTrick.map((p) => p.seat));
  const alle = view.handCounts ? Object.keys(view.handCounts).map(Number) : [];
  return alle.filter((s) => s !== view.seat && !gespielt.has(s));
}

/** Wer ist in welcher Bedienfarbe blank — abgelesen aus den bisherigen Stichen. */
function blankFarben(view: PlayerView): Map<number, Set<string>> {
  const m = new Map<number, Set<string>>();
  for (const t of view.alleStiche ?? []) {
    if (t.played.length === 0) continue;
    const lead = servingSuit(t.played[0].card, view.order);
    for (const p of t.played) {
      if (servingSuit(p.card, view.order) !== lead) {
        if (!m.has(p.seat)) m.set(p.seat, new Set());
        m.get(p.seat)!.add(lead);
      }
    }
  }
  return m;
}

/**
 * Haelt diese Karte den Stich bis zum Schluss? Gezaehlt, nicht geraten.
 *
 * - Letzter im Stich: es kommt niemand mehr, also immer.
 * - Trumpf: nur, wenn kein ungesehener hoeherer Trumpf mehr im Spiel ist.
 * - Fehl: die hoechste offene ihrer Farbe UND kein Nachfolger kann stechen
 *   (keiner ist in der Farbe blank, oder es liegt ohnehin kein Trumpf mehr).
 */
function haeltGarantiert(view: PlayerView, card: Card, g: Map<string, number>): boolean {
  if (nachMir(view) === 0) return true;
  if (istTrumpf(card, view.order)) return offeneHoehereTruempfe(view, card, g) === 0;
  if (offeneHoehereFehl(view, card, g) > 0) return false;
  const lead = servingSuit(card, view.order);
  const blank = blankFarben(view);
  const kannGestochen = spaetereSeats(view).some((s) => blank.get(s)?.has(lead));
  if (!kannGestochen) return true;
  return offeneTruempfeGesamt(view, g) === 0;
}

/** Knappste ausreichende Karte: schwaechster Sieger, bei Gleichstand billiger. */
function knappste(cards: readonly Card[], view: PlayerView): Card {
  const lead = servingSuit(view.currentTrick[0]!.card, view.order);
  return [...cards].sort((a, b) => {
    const s = strength(a, view.order, lead) - strength(b, view.order, lead);
    return s !== 0 ? s : cardValue(a) - cardValue(b);
  })[0]!;
}

/**
 * Wurde diese Fehlfarbe schon einmal angespielt?
 *
 * Beim ERSTEN Anspiel einer Farbe liegen die dicken Karten noch drin: Wer sie
 * anspielt, hat in aller Regel Ass oder Zehn dabei, und wer nicht bedienen
 * kann, wirft Augen nach. Ist die Farbe dagegen schon einmal gelaufen, sind
 * die Fetten meist weg und die Mitspieler womoeglich blank — dann sticht
 * hinter einem leicht jemand drueber.
 *
 * Gelesen wird nur die Anspielfarbe der bisherigen Stiche, nicht ihr Inhalt.
 * Das ist das, was am Tisch jeder ohne Muehe mitbekommt, und kein
 * Kartengedaechtnis: Welche Karten in frueheren Stichen lagen, wertet
 * weiterhin nur der Genie aus.
 */
function farbeSchonAngespielt(view: PlayerView, lead: Suit | 'T'): boolean {
  return (view.alleStiche ?? []).some(
    (t) => t.played.length > 0 && servingSuit(t.played[0]!.card, view.order) === lead,
  );
}

/**
 * Ziehen lassen — oder eben doch stechen?
 *
 * Der Bot war hier zu vorsichtig, und zwar auf eine Art, die am Tisch weh tut.
 * Die Regel darueber sagt: Teure Karten nur einsetzen, wenn sie den Stich auch
 * halten. Richtig gedacht, nur fehlte die Gegenrechnung — was das Abwerfen
 * kostet. Am 19. August stand er mit Fuchs und Kreuz-Ass da, weigerte sich, mit
 * dem Fuchs (elf Augen) zu stechen, und warf das Kreuz-Ass ab. Elf Augen sicher
 * an den Gegner, um elf Augen vielleicht zu retten — und der Fuchs wird spaeter
 * doch gefangen.
 *
 * Zwei Gruende, jetzt doch zu stechen:
 *
 * 1. **Der Abwurf ist nicht billiger als der Stich.** Was weggeworfen wird,
 *    ist sicher verloren; was gestochen wird, nur vielleicht.
 * 2. **Die Farbe laeuft zum ersten Mal.** Dann liegen die Fetten noch drin und
 *    hinter einem wirft ebenfalls jemand Augen nach (siehe
 *    farbeSchonAngespielt).
 */
function abwurfOderStich(
  view: PlayerView,
  legal: readonly Card[],
  winning: readonly Card[],
  knapp: Card,
): Card {
  const verzicht = legal.filter((c) => !winning.includes(c));
  if (verzicht.length === 0) {
    /*
     * Es geht nicht anders: Alles, was er legen darf, gewinnt den Stich.
     * Dann nicht die knappste Karte, sondern die billigste — eine Kreuz-Dame
     * haelt den Stich, ein Karo-Ass fuettert nur den, der drueberkommt.
     */
    return [...winning].sort((a, b) => cardValue(a) - cardValue(b))[0]!;
  }

  const abwurf = abwurfGegner(view, verzicht);
  if (cardValue(abwurf) >= cardValue(knapp)) return knapp;

  const lead = servingSuit(view.currentTrick[0]!.card, view.order);
  if (lead !== 'T' && !farbeSchonAngespielt(view, lead)) return knapp;

  return abwurf;
}

/**
 * Schmieren, wenn der Partner den Stich haelt.
 *
 * Der Normalfall ist die wertvollste Karte, die ihn nicht selbst uebersticht.
 * Der Sonderfall stand vier Runden lang am Tisch: Fuehrt der Partner mit einem
 * NIEDRIGEN Trumpf an - der Karo-Koenig ist der zweitschwaechste ueberhaupt -
 * und muss man Trumpf bedienen, dann schlaegt JEDE erlaubte Karte ihn.
 * `nichtUeber` ist dann leer, und die alte Rueckfallzeile nahm die wertvollste
 * Karte des Blattes: die Kreuz-Dame, obwohl ein Bube denselben Stich holt.
 *
 * Ueberstochen wird der Partner in dem Fall ohnehin, der Stich bleibt also in
 * der Partei. Es geht nur noch darum, moeglichst wenig dafuer auszugeben —
 * also die knappste Karte, nicht die teuerste.
 */
function schmieren(view: PlayerView, legal: readonly Card[]): Card {
  const nichtUeber = legal.filter((c) => !wuerdeGewinnen(view, c));
  if (nichtUeber.length > 0) return highestByValue(nichtUeber);
  return knappste(legal, view);
}

/**
 * Genie-Ausspiel: die wertvollste Karte cashen, die garantiert den Stich holt.
 * Gibt es keine, das bewaehrte Vereinsspieler-Ausspiel (Truempfe ziehen bei
 * Staerke, sonst Fehl-Ass bzw. kurze Farbe).
 */
function chooseLeadGenie(view: PlayerView): Card {
  const g = gesehen(view);
  const sicher = view.legal.filter((c) => haeltGarantiert(view, c, g));
  if (sicher.length > 0) return highestByValue(sicher);

  // Kein garantierter Sieger. Bei Trumpfmacht wird gezogen — aber kein teurer
  // Trumpf (Dulle/Fuchs) ins offene Messer: Steht die zweite Dulle noch aus,
  // ueberstchit sie meine, und zehn Augen wandern zum Gegner. Also mit dem
  // staerksten UNBEDENKLICHEN Trumpf ziehen (billig genug, oder nachweislich
  // nicht mehr schlagbar).
  const trumpf = view.legal.filter((c) => istTrumpf(c, view.order));
  if (trumpf.length >= 5) {
    const unbedenklich = trumpf.filter(
      (c) => cardValue(c) < 10 || offeneHoehereTruempfe(view, c, g) === 0,
    );
    const zug = unbedenklich.length > 0 ? unbedenklich : trumpf;
    return [...zug].sort(
      (a, b) => schlagenNoch(a, view.order) - schlagenNoch(b, view.order),
    )[0]!;
  }
  return chooseLead(view, 'standard');
}

/**
 * Genie-Kartenwahl im laufenden Stich. Nutzt die gezaehlte Wahrheit:
 * garantierte Sieger werden gecasht, Partnerstiche nur bei sicherem Halt
 * geschmiert, ohne sicheren Gewinn wird nichts Teures verschenkt.
 */
function chooseCardGenie(view: PlayerView): Card {
  const legal = view.legal;
  if (view.currentTrick.length === 0) return chooseLeadGenie(view);

  const g = gesehen(view);
  const lead = servingSuit(view.currentTrick[0].card, view.order);
  const best = aktuellerGewinner(view)!;
  const bekannt = parteien(view);
  const partnerLeads =
    bekannt[best.seat] !== undefined &&
    view.myParty !== null &&
    bekannt[best.seat] === view.myParty &&
    best.seat !== view.seat;

  if (partnerLeads) {
    if (!haeltGarantiert(view, best.card, g)) return abwurfGegner(view, legal);
    return schmieren(view, legal);
  }

  const winning = legal.filter((c) => wuerdeGewinnen(view, c));
  if (winning.length === 0) return abwurfGegner(view, legal);

  // Garantierte Sieger zuerst: der knappste, der den Stich sicher holt.
  const garant = winning.filter((c) => haeltGarantiert(view, c, g));
  if (garant.length > 0) return knappste(garant, view);

  // Kein sicherer Sieg: nur einen fetten Stich riskiert der Genie noch, sonst
  // laesst er ziehen und wirft billig ab.
  //
  // „Ziehen lassen" setzt aber einen Partner voraus, der den Stich noch holen
  // koennte. Wer ein Solo spielt, hat keinen: Jeder Stich, den er vorbeilaesst,
  // ist gezaehlte Beute der Gegenpartei — und er braucht 121 von 240 allein.
  // Genau das war am Tisch zu sehen: Im Herz-Solo lagen dreizehn Augen im
  // Stich, die Grenze stand bei fuenfzehn, und der Solist legte den zweiten
  // Karo-Buben auf den ersten — eine Karte, die gleichauf liegt und deshalb
  // nicht einmal gewinnen KANN.
  if (nachMir(view) === 0) return knappste(winning, view);
  if (augenImStich(view) >= (spieltAllein(view) ? 10 : 15)) return knappste(winning, view);
  return abwurfOderStich(view, legal, winning, knappste(winning, view));
}

export function heuristikKarte(view: PlayerView, level: BotLevel = DEFAULT_BOT_LEVEL): Card {
  const legal = view.legal;
  if (legal.length === 0) throw new Error('Keine legale Karte verfuegbar');
  if (legal.length === 1) return legal[0];

  // Anfaenger: immer die billigste erlaubte Karte, ohne Ruecksicht auf
  // Position, Partner oder Trumpfvorrat. Absichtlich schwach (siehe Kopf).
  if (level === 'anfaenger') return plainLowest(legal);

  // Genie: kartenzaehlend, spielt auf sicheren Gewinn (siehe oben).
  if (level === 'genie') return chooseCardGenie(view);

  const best = aktuellerGewinner(view);
  if (!best) return chooseLead(view, level);

  const lead = servingSuit(view.currentTrick[0].card, view.order);
  const bekannt = parteien(view);
  const winnerParty = bekannt[best.seat];
  const partnerLeads =
    winnerParty !== undefined &&
    view.myParty !== null &&
    winnerParty === view.myParty &&
    best.seat !== view.seat;

  /*
   * Der Partner haelt den Stich: Augen drauflegen — aber nur mit einer Karte,
   * die ihn NICHT selbst uebersticht. Frueher nahm der Bot schlicht die
   * wertvollste Karte; die Dulle ist zehn Augen wert UND der hoechste Trumpf,
   * also stach der „Schmier" den eigenen Partner. Geschmiert wird nur, wenn er
   * den Stich voraussichtlich behaelt; sonst nichts Teures hergeben.
   */
  if (partnerLeads) {
    const sicher = nachMir(view) === 0 || haeltSicher(best.card, view.order, lead);
    if (!sicher) return abwurfGegner(view, legal);
    return schmieren(view, legal);
  }

  const winning = legal.filter((c) => wuerdeGewinnen(view, c));
  if (winning.length === 0) return abwurfGegner(view, legal);

  const knapp = [...winning].sort((a, b) => {
    const s = strength(a, view.order, lead) - strength(b, view.order, lead);
    return s !== 0 ? s : cardValue(a) - cardValue(b);
  })[0];

  // Letzter im Stich: Es kann niemand mehr drueber, also reicht die
  // knappste Karte. Das war schon immer richtig und bleibt es.
  if (nachMir(view) === 0) return knapp;

  /*
   * Hier lag der Fehler, den man am Tisch merkt.
   *
   * "Knappste ausreichende Karte" heisst im Trumpfstich: die Karte, die am
   * leichtesten ueberstochen wird. Ist das zufaellig das Karo-Ass, gehen
   * elf Augen an den, der drueberkommt — und im Normalspiel weiss der Bot
   * nicht einmal, ob das der Partner ist.
   *
   * Also: Teure Karten nur einsetzen, wenn sie den Stich auch halten.
   */
  const teuer = cardValue(knapp) >= 10;
  if (!teuer || sicherGenug(knapp, view.order)) return knapp;

  // Ein fetter Stich ist es wert, mit einer sicheren Karte geholt zu werden.
  // Fuer vier Augen dagegen gibt niemand eine Dulle her. Der Solist greift
  // frueher zu: Er hat keinen Partner, der den Stich sonst noch holt (siehe
  // spieltAllein).
  const sicher = winning
    .filter((c) => sicherGenug(c, view.order))
    .sort((a, b) => cardValue(a) - cardValue(b))[0];
  const lohnt = spieltAllein(view) ? 15 : 20;
  if (sicher && augenImStich(view) + cardValue(sicher) >= lohnt) return sicher;

  // Sonst ziehen lassen und billig abwerfen — aber nur, wenn das ueberhaupt
  // billiger ist als zu stechen (siehe abwurfOderStich).
  return abwurfOderStich(view, legal, winning, knapp);
}

/**
 * Naechste Aktion des Bots.
 *
 * Gibt null zurueck, wenn der Bot gerade nicht am Zug ist.
 */
/**
 * Traegt das Blatt eine Re-/Kontra-Ansage? Grob nach Trumpfmacht gewichtet:
 * die Kreuz-Damen zaehlen am meisten, dann die uebrigen Damen und Buben, die
 * hohen Karo-Truempfe und die Aesse. Bewusst zurueckhaltend — eine Ansage
 * verdoppelt den Einsatz, ein zu mutiger Bot verschenkt Partien.
 */
function handStrength(view: PlayerView): number {
  let score = 0;
  for (const c of view.hand) {
    if (c.suit === 'C' && c.rank === 'Q') score += 3;
    else if (c.rank === 'Q') score += 2;
    else if (c.rank === 'J') score += 1;
    else if (istTrumpf(c, view.order) && sicherGenug(c, view.order)) score += 1;
    else if (c.rank === 'A') score += 0.5;
  }
  return score;
}

/**
 * Kontra verlangt etwas mehr als Re: Der Partner ist unbekannt, seine Staerke
 * laesst sich nicht einrechnen, also darf nur das eigene Blatt allein tragen.
 */
function ansageReif(view: PlayerView): boolean {
  const schwelle = view.myParty === 're' ? 8 : 9;
  return handStrength(view) >= schwelle;
}

export function heuristikAktion(
  view: PlayerView,
  level: BotLevel = DEFAULT_BOT_LEVEL,
): PartyAction | null {
  const seat = view.seat;

  // Rundenpause: Ein Bot gruebelt nicht ueber der Abrechnung, er tippt
  // "Weiter". Ob sein Tipp zaehlt, entscheidet die Partie-Maschine.
  if (view.phase === 'finished') {
    return { type: 'weiter', seat };
  }

  // Pflichtansage: verpflichtend bestaetigen, freiwillig ablehnen. Der Bot
  // erhoeht nie freiwillig den Einsatz.
  if (view.pendingPflichtansage && view.pendingPflichtansage.seat === seat) {
    return {
      type: 'confirmPflichtansage',
      seat,
      accept: !view.pendingPflichtansage.canDecline,
    };
  }

  // Die Vorbehaltsabfrage laeuft gleichzeitig: Niemand ist dabei „am Zug",
  // der Bot gibt seine Antwort trotzdem, sobald er gefragt ist. Diese Zeile
  // muss deshalb VOR der isMyTurn-Sperre stehen.
  if (view.phase === 'vorbehalt' && !view.vorbehaltOffen) return null;

  if (!view.isMyTurn && view.phase !== 'vorbehalt') return null;

  if (view.phase === 'vorbehalt') {
    if (view.forcedSolo) {
      // Uebernommener Sitz mit offenem Pflichtsolo: Solo ist Pflicht.
      return { type: 'vorbehalt', seat, kind: 'solo', solo: chooseSolo(view) };
    }

    /*
     * Vorbehalte, die die Hand vorgibt, sagt er an. Frueher war er hier
     * immer "gesund" und spielte eine Armut wie ein normales Blatt durch —
     * fuer den Partner ein verlorener Abend.
     *
     * Reihenfolge: Schmeissen zuerst. Eine Hand, die man wegwerfen darf,
     * spielt man nicht. Dass Schmeissen und Hochzeit zusammenfallen, geht
     * theoretisch (sieben Volle samt beider Kreuz-Damen) und ist der
     * einzige Fall, in dem diese Reihenfolge diskutabel waere. Hochzeit steht
     * vor dem Solo: Wer beide Kreuz-Damen haelt, sucht sich lieber einen
     * Partner, als allein gegen drei zu spielen.
     */
    for (const kind of ['schmeiss', 'armut', 'hochzeit'] as const) {
      if (view.allowedVorbehalte.includes(kind)) {
        return { type: 'vorbehalt', seat, kind };
      }
    }

    /*
     * Freiwilliges Solo, aber nur mit klar starkem Blatt (siehe
     * chooseVoluntarySolo). Der Anfaenger bleibt aussen vor — er soll einfach
     * spielen und wird notfalls vorgefuehrt. Sonst saesse der Bot bei aktivem
     * Pflichtsolo jede Runde die Vorfuehrung ab und spielte sein Solo mit einer
     * beliebigen Hand.
     */
    if (level !== 'anfaenger') {
      const solo = chooseVoluntarySolo(view);
      if (solo) return { type: 'vorbehalt', seat, kind: 'solo', solo };
    }

    return { type: 'vorbehalt', seat, kind: null };
  }

  if (view.phase === 'armutExchange') {
    switch (view.armut.awaiting) {
      case 'decide':
        // Eine Armut anzunehmen ist eine echte Verpflichtung. Der Bot lehnt ab.
        return { type: 'armutDecline', seat };
      case 'handover':
        return { type: 'armutHandover', seat, cards: handoverChoice(view) };
      case 'return':
        return { type: 'armutReturn', seat, cards: returnChoice(view) };
      default:
        return null;
    }
  }

  if (view.phase === 'playing') {
    // Experte sagt Re/Kontra an, wenn das Blatt es traegt. `announceOptions`
    // traegt die Legalitaet (Ansagefrist, schon gesagt) — der Bot rechnet sie
    // nicht selbst nach. Nur Stufe 0; die Absagenkette bleibt ihm verschlossen.
    // Die Ansage verbraucht den Zug nicht: Beim naechsten Botzug faellt 0 aus
    // announceOptions (schon gesagt), und er legt die Karte.
    if (
      (level === 'experte' || level === 'genie') &&
      // Nicht ansagen, solange eine Pflichtansage die Ansage hochheben koennte:
      // Die Pflicht erzwingt Re/Kontra ohnehin, und eine freiwillige davor macht
      // aus dem erzwungenen Re ein Keine 90. Bleibt aber der erste Stich unter
      // der Schwelle, ist die Gefahr vorbei und er darf im zweiten noch ansagen.
      !view.pflichtansageDroht &&
      view.announceOptions.includes(0) &&
      ansageReif(view)
    ) {
      return { type: 'announce', seat, level: 0 };
    }
    return { type: 'playCard', seat, cardId: heuristikKarte(view, level).id };
  }

  return null;
}

/** Trumpfmacht des Blattes unter EINER Solo-Ordnung: Zahl und Hoehe. */
function soloBlattStaerke(view: PlayerView, order: CardOrder): { trumps: number; hoch: number } {
  let trumps = 0;
  let hoch = 0;
  for (const c of view.hand) {
    const i = order.trumps.indexOf(cardKey(c));
    if (i >= 0) {
      trumps++;
      if (i < 10) hoch++;
    }
  }
  return { trumps, hoch };
}

/**
 * Freiwilliges Solo — nur mit einem klar starken Blatt.
 *
 * Ohne das wird der Bot bei aktivem Pflichtsolo am Ende immer vorgefuehrt und
 * spielt sein Solo dann mit irgendeiner Hand. Hier waehlt er stattdessen die
 * Variante, unter deren Trumpfordnung sein Blatt am staerksten ist — aber nur,
 * wenn es viele UND hohe Truempfe traegt. Ein zu mutiger Bot verliert ein
 * angesagtes Solo fett, deshalb ist die Schwelle bewusst hoch.
 *
 * Trumpflose Soli (z.B. Fleischlos) bleiben aussen vor: dort zaehlt das
 * Gegenteil, und eine Bewertung nach Trumpfmacht waere sinnlos.
 */
function chooseVoluntarySolo(view: PlayerView): (typeof view.soloOptions)[number] | null {
  if (!view.allowedVorbehalte.includes('solo')) return null;
  // Unvollstaendige Sichten aus Tests: ohne Optionen, Vorschau oder Hand gibt
  // es nichts zu bewerten — dann bleibt er gesund, statt zu werfen.
  const opts = view.soloOptions ?? [];
  const vorschau = view.soloVorschau ?? {};
  if (opts.length === 0 || (view.hand?.length ?? 0) === 0) return null;
  let best: { opt: (typeof view.soloOptions)[number]; trumps: number; hoch: number } | null = null;
  for (const opt of opts) {
    const order = vorschau[opt];
    if (!order || order.trumps.length === 0) continue;
    const { trumps, hoch } = soloBlattStaerke(view, order);
    // Bewusst hohe Schwelle: Ein freiwilliges Solo lohnt nur mit einem Blatt,
    // das allein gegen drei traegt. Zu locker, und der Tisch spielt gefuehlt
    // jede Runde ein Solo.
    const stark = trumps >= 10 || (trumps >= 9 && hoch >= 5);
    if (!stark) continue;
    if (!best || hoch > best.hoch || (hoch === best.hoch && trumps > best.trumps)) {
      best = { opt, trumps, hoch };
    }
  }
  return best ? best.opt : null;
}

/** Solowahl bei Vorfuehrung: die laengste eigene Farbe, sonst das erste erlaubte. */
function chooseSolo(view: PlayerView) {
  const bySuit: Record<string, number> = { C: 0, S: 0, H: 0, D: 0 };
  for (const c of view.hand) bySuit[c.suit]++;

  const preferred = (['C', 'S', 'H', 'D'] as const)
    .slice()
    .sort((a, b) => bySuit[b] - bySuit[a])
    .map((s) => `suit${s}` as const)
    .find((k) => view.soloOptions.includes(k));

  return preferred ?? view.soloOptions[0];
}

/**
 * Abgabe bei Armut. Bei vorhandenen Truempfen gibt es keine Wahl, die Engine
 * erzwingt alle Truempfe. Ohne Trumpf werden die billigsten Karten abgegeben.
 */
function handoverChoice(view: PlayerView): number[] {
  const trumps = view.hand.filter((c) => view.order.trumps.includes(c.suit + c.rank));
  if (trumps.length > 0) return trumps.map((c) => c.id);
  return [...view.hand]
    .sort((a, b) => cardValue(a) - cardValue(b))
    .slice(0, view.armut.handoverSize)
    .map((c) => c.id);
}

/** Rueckgabe: die billigsten Karten, Truempfe bleiben nach Moeglichkeit hier. */
function returnChoice(view: PlayerView): number[] {
  const isTrumpKey = (c: Card) => view.order.trumps.includes(c.suit + c.rank);
  return [...view.hand]
    .sort((a, b) => {
      const t = Number(isTrumpKey(a)) - Number(isTrumpKey(b));
      if (t !== 0) return t;
      return cardValue(a) - cardValue(b);
    })
    .slice(0, view.armut.handoverSize)
    .map((c) => c.id);
}

// ---------------------------------------------------------------------------
// Oeffentliche Stufen
// ---------------------------------------------------------------------------

/**
 * Welche Rechnung hinter welcher Stufe steht (seit dem 29.11.2026).
 *
 * - Anfaenger und Standard: die Faustregeln wie bisher.
 * - **Experte** spielt, was bis dahin „Genie" hiess: Faustregeln plus
 *   Kartenzaehlen, Truempfe ziehen und Re/Kontra nach Blattstaerke. Der
 *   fruehere Experte (ohne Kartenzaehlen) ist darin ganz aufgegangen — er
 *   konnte nichts, was der Kartenzaehler nicht auch kann, und vier Stufen
 *   bleiben es trotzdem.
 * - **Genie** ist der Such-Bot (suchbot.ts): Kartenverteilungen ziehen, mit
 *   offenen Karten durchrechnen, die Karte mit dem besten mittleren
 *   Spielwert legen. Wo er die Lage nicht nachbilden kann (Vorbehalte, Armut,
 *   ungeklaerte Hochzeit), spielt er den Experten.
 *
 * Die alten Stufen bleiben ueber `heuristikKarte`/`heuristikAktion` mit ihren
 * alten Namen erreichbar — fuer die Arena und die Tests der Faustregeln.
 */
function heuristikStufe(level: BotLevel): BotLevel {
  return level === 'experte' || level === 'genie' ? 'genie' : level;
}

export function chooseCard(view: PlayerView, level: BotLevel = DEFAULT_BOT_LEVEL): Card {
  if (level === 'genie' && view.legal.length > 1) {
    const vorzug = heuristikKarte(view, 'genie');
    const e = suchEntscheidung(view, vorzug);
    if (e) return e.karte;
    return vorzug;
  }
  return heuristikKarte(view, heuristikStufe(level));
}

export function botAction(
  view: PlayerView,
  level: BotLevel = DEFAULT_BOT_LEVEL,
): PartyAction | null {
  if (level === 'genie' && view.phase === 'playing' && view.isMyTurn && !view.pendingPflichtansage) {
    const vorzug = view.legal.length > 0 ? heuristikKarte(view, 'genie') : null;
    const a = suchAktion(view, vorzug);
    if (a) return a;
  }
  if (
    level === 'genie' &&
    SUCH_PARAMETER.soloSuche &&
    view.phase === 'vorbehalt' &&
    view.vorbehaltOffen
  ) {
    const seat = view.seat;
    if (view.forcedSolo) {
      return { type: 'vorbehalt', seat, kind: 'solo', solo: suchSolo(view, true) ?? chooseSolo(view) };
    }
    // Was die Hand vorgibt (Schmeissen, Armut, Hochzeit), bleibt wie beim
    // Experten — erst danach wird ein Solo gerechnet.
    const pflichtig = (['schmeiss', 'armut', 'hochzeit'] as const).some((k) =>
      view.allowedVorbehalte.includes(k),
    );
    if (!pflichtig && view.allowedVorbehalte.includes('solo')) {
      const solo = suchSolo(view, false);
      if (solo) return { type: 'vorbehalt', seat, kind: 'solo', solo };
      return { type: 'vorbehalt', seat, kind: null };
    }
  }
  return heuristikAktion(view, heuristikStufe(level));
}

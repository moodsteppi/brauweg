/**
 * Bot.
 *
 * Arbeitet ausschliesslich auf der gefilterten Sicht - er kann deshalb
 * bauartbedingt nicht schummeln. Was er ueber verdeckte Karten "weiss", weiss
 * er nur, weil er sie regelkonform angesehen hat.
 *
 * Drei Gedanken tragen sein Spiel:
 *
 *   1. Unbekannte Karten sind im Mittel ungefaehr 6 Punkte wert. Eine bekannte
 *      Karte ist also nur dann schlecht, wenn sie deutlich darueber liegt.
 *   2. Eine gezogene Karte ersetzt den teuersten Platz, den er kennt - wenn
 *      sie besser ist. Kennt er gar nichts, ersetzt er blind, denn eine
 *      gezogene Zwei ist fast immer besser als ein Unbekannter.
 *   3. Cambio ruft er, wenn seine geschaetzte Summe niedrig ist UND er genug
 *      von seiner Hand kennt, um der Schaetzung zu trauen.
 *
 * Bewusst nicht gebaut: ein Gedaechtnis fuer abgeworfene Karten. Das kommt
 * spaeter und aendert nichts an der Schnittstelle.
 */

import { type BotLevel, DEFAULT_BOT_LEVEL, keimAus, zufallAusKeim } from '@brauweg/game-api';

import { type Card, createDeck, points } from './cards.js';
import { HAND_SIZE } from './ruleset.js';
import type { RoundAction, Slot } from './round.js';
import type { PlayerView, SeenSlot } from './view.js';

/**
 * Was eine unbekannte Karte im Mittel kostet.
 *
 * Der rechnerische Mittelwert des Blatts liegt bei knapp 6,5 (mit rotem Koenig
 * auf null). Etwas darunter angesetzt, damit der Bot nicht jede bekannte
 * Sieben panisch wegtauscht.
 */
const UNBEKANNT = 6;

/** Ab dieser geschaetzten Summe lohnt der Ruf. */
const RUF_SCHWELLE = 12;

/** So viele eigene Karten muss er kennen, um der Schaetzung zu trauen. */
const RUF_MINDESTWISSEN = 3;

/**
 * Wie eine Stufe rechnet: was eine unbekannte Karte wert ist, und wann sie
 * ruft. Die Faustregel nimmt feste Zahlen, der rechnende Bot (ab Standard,
 * seit dem 30.11.2026) zaehlt mit und simuliert den Ruf.
 */
interface Rechnung {
  readonly unbekannt: number;
  readonly rufen: (view: PlayerView, summe: number, bekannte: number) => boolean;
}

const FAUSTREGEL: Rechnung = {
  unbekannt: UNBEKANNT,
  rufen: (_view, summe, bekannte) => summe <= RUF_SCHWELLE && bekannte >= RUF_MINDESTWISSEN,
};

function wert(card: Card, view: PlayerView): number {
  return points(card, view.rs.redKingZero);
}

/** Bekannte eigene Plaetze mit ihrem Wert, teuerster zuerst. */
function eigeneBekannte(view: PlayerView): { index: number; wert: number }[] {
  const seat = view.seat;
  if (seat === null) return [];
  return (view.hands[seat] ?? [])
    .filter((slot): slot is SeenSlot & { card: Card } => slot.card !== null)
    .map((slot) => ({ index: slot.index, wert: wert(slot.card, view) }))
    .sort((a, b) => b.wert - a.wert);
}

/** Geschaetzte eigene Summe: bekannte Karten echt, unbekannte pauschal. */
function schaetzung(view: PlayerView, unbekannt = UNBEKANNT): number {
  const seat = view.seat;
  if (seat === null) return Number.POSITIVE_INFINITY;
  return (view.hands[seat] ?? []).reduce(
    (summe, slot) => summe + (slot.card ? wert(slot.card, view) : unbekannt),
    0,
  );
}

/** Plaetze, die dieser Sitz nicht kennt. */
function eigeneUnbekannte(view: PlayerView): number[] {
  const seat = view.seat;
  if (seat === null) return [];
  return (view.hands[seat] ?? []).filter((s) => s.card === null).map((s) => s.index);
}

/**
 * Sucht in den erlaubten Aktionen die erste, die zum Ziel passt.
 *
 * Der Bot erfindet nie eine Aktion, sondern waehlt immer aus `view.legal` -
 * damit kann er bauartbedingt keinen unzulaessigen Zug machen, egal wie
 * schlecht seine Bewertung ist.
 */
function waehle(
  view: PlayerView,
  passt: (action: RoundAction) => boolean,
): RoundAction | null {
  return view.legal.find(passt) ?? null;
}

function istSlot(a: Slot, seat: number, index: number): boolean {
  return a.seat === seat && a.index === index;
}

/** Die Faustregel allein (Stufe Anfaenger, und Bezug fuer die Arena). */
export function heuristikAktion(view: PlayerView): RoundAction | null {
  return handle(view, FAUSTREGEL);
}

/**
 * Stufen: Anfaenger spielt die Faustregel mit festen Zahlen. Ab Standard
 * zaehlt der Bot mit (Ablagestapel, gesehene Karten); ab Experte simuliert er
 * ausserdem, ob sich der Ruf lohnt (siehe `rechnend`).
 */
export function botAction(view: PlayerView, level: BotLevel = DEFAULT_BOT_LEVEL): RoundAction | null {
  if (level === 'anfaenger') return heuristikAktion(view);
  return handle(view, rechnend(view, level));
}

function handle(view: PlayerView, k: Rechnung): RoundAction | null {
  if (!view.isMyTurn || view.legal.length === 0) return null;
  const seat = view.seat;
  if (seat === null) return null;

  if (view.phase === 'turn') return zugBeginn(view, seat, k);
  if (view.phase === 'decide') return entscheiden(view, seat, k);
  if (view.phase === 'action') return aktion(view, seat, k);
  return null;
}

// ---------------------------------------------------------------------------
// Zugbeginn: rufen, vom Ablagestapel nehmen oder ziehen
// ---------------------------------------------------------------------------

function zugBeginn(view: PlayerView, seat: number, k: Rechnung): RoundAction | null {
  const bekannte = eigeneBekannte(view);
  const summe = schaetzung(view, k.unbekannt);

  // Rufen, wenn die Hand gut ist und er genug davon kennt. Beides muss
  // stimmen: Eine niedrige Schaetzung aus lauter Unbekannten ist keine
  // Auskunft, sondern Wunschdenken.
  const ruf = waehle(view, (a) => a.type === 'callCambio');
  if (ruf && k.rufen(view, summe, bekannte.length)) return ruf;

  // Die offene Karte nehmen, wenn sie einen bekannten teuren Platz klar
  // verbessert. "Klar" heisst: mindestens drei Punkte - sonst tauscht er
  // ewig hin und her.
  const oben = wert(view.topDiscard, view);
  const teuerster = bekannte[0];
  if (teuerster && teuerster.wert - oben >= 3) {
    const nehmen = waehle(
      view,
      (a) => a.type === 'takeDiscard' && a.index === teuerster.index,
    );
    if (nehmen) return nehmen;
  }

  return waehle(view, (a) => a.type === 'drawStock') ?? view.legal[0]!;
}

// ---------------------------------------------------------------------------
// Gezogene Karte: tauschen oder abwerfen
// ---------------------------------------------------------------------------

function entscheiden(view: PlayerView, seat: number, k: Rechnung): RoundAction | null {
  const karte = view.drawn;
  if (!karte) return view.legal[0] ?? null;
  const gezogen = wert(karte, view);

  const bekannte = eigeneBekannte(view);
  const teuerster = bekannte[0];

  // Bekannten teuren Platz verbessern.
  if (teuerster && teuerster.wert > gezogen) {
    const tausch = waehle(view, (a) => a.type === 'swap' && a.index === teuerster.index);
    if (tausch) return tausch;
  }

  // Sehr gute Karte auf einen unbekannten Platz legen: Unbekannt kostet im
  // Mittel UNBEKANNT, eine Zwei ist sicher besser. Nebenbei weiss er danach,
  // was dort liegt.
  const unbekannt = eigeneUnbekannte(view);
  if (gezogen < k.unbekannt - 1 && unbekannt.length > 0) {
    const tausch = waehle(view, (a) => a.type === 'swap' && a.index === unbekannt[0]!);
    if (tausch) return tausch;
  }

  // Sonst abwerfen - bei einer Aktionskarte ist das ohnehin der Sinn.
  return waehle(view, (a) => a.type === 'discardDrawn') ?? view.legal[0]!;
}

// ---------------------------------------------------------------------------
// Aktionskarte ausfuehren
// ---------------------------------------------------------------------------

function aktion(view: PlayerView, seat: number, k: Rechnung): RoundAction | null {
  const art = view.pendingAction;

  if (art === 'peekOwn') {
    // Den ersten unbekannten eigenen Platz ansehen.
    const ziel = eigeneUnbekannte(view)[0];
    if (ziel !== undefined) {
      const a = waehle(
        view,
        (x) => x.type === 'resolveAction' && istSlot(x.targets[0]!, seat, ziel),
      );
      if (a) return a;
    }
    return view.legal[0]!;
  }

  if (art === 'peekOther') {
    // Irgendeine fremde Karte, die er noch nicht kennt.
    const a = waehle(view, (x) => {
      if (x.type !== 'resolveAction') return false;
      const z = x.targets[0]!;
      return z.seat !== seat && view.hands[z.seat]?.[z.index]?.card === null;
    });
    return a ?? view.legal[0]!;
  }

  if (art === 'blindSwap') {
    // Den eigenen teuersten bekannten Platz gegen eine fremde Karte tauschen -
    // die ist unbekannt und damit im Mittel besser als eine bekannte Zwoelf.
    const teuerster = eigeneBekannte(view)[0];
    if (teuerster && teuerster.wert > k.unbekannt) {
      const a = waehle(view, (x) => {
        if (x.type !== 'resolveAction' || x.targets.length !== 2) return false;
        const [p, q] = x.targets as [Slot, Slot];
        const eigen = istSlot(p, seat, teuerster.index) || istSlot(q, seat, teuerster.index);
        const fremd = p.seat !== seat || q.seat !== seat;
        return eigen && fremd;
      });
      if (a) return a;
    }
    return view.legal[0]!;
  }

  if (art === 'lookAndSwap') {
    // Schritt 1: fremde Karte ansehen. Schritt 2: nur tauschen, wenn die
    // gesehene besser ist als der eigene teuerste bekannte Platz.
    if (!view.lookedAt) {
      const a = waehle(view, (x) => {
        if (x.type !== 'resolveAction') return false;
        const z = x.targets[0]!;
        return z.seat !== seat;
      });
      return a ?? view.legal[0]!;
    }

    const gesehen = view.hands[view.lookedAt.seat]?.[view.lookedAt.index]?.card ?? null;
    const teuerster = eigeneBekannte(view)[0];
    if (gesehen && teuerster && teuerster.wert - wert(gesehen, view) >= 2) {
      const a = waehle(
        view,
        (x) => x.type === 'resolveAction' && istSlot(x.targets[0]!, seat, teuerster.index),
      );
      if (a) return a;
    }

    // Unbekannter eigener Platz gegen eine gesehene sehr gute Karte.
    if (gesehen && wert(gesehen, view) < k.unbekannt - 1) {
      const frei = eigeneUnbekannte(view)[0];
      if (frei !== undefined) {
        const a = waehle(
          view,
          (x) => x.type === 'resolveAction' && istSlot(x.targets[0]!, seat, frei),
        );
        if (a) return a;
      }
    }

    return waehle(view, (x) => x.type === 'skipAction') ?? view.legal[0]!;
  }

  return view.legal[0]!;
}

/** Nur fuer Tests: der Schaetzwert, mit dem der Bot rechnet. */
export const BOT_KONSTANTEN = { UNBEKANNT, RUF_SCHWELLE, RUF_MINDESTWISSEN, HAND_SIZE };

// ---------------------------------------------------------------------------
// Der rechnende Bot (ab Standard)
// ---------------------------------------------------------------------------

const DECK = createDeck();

/** Stellschrauben — offen fuer die Arena. */
export const CAMBIO_PARAMETER = {
  /** So viele Stichproben fuer die Ruf-Rechnung (billig: nur Summen). */
  stichproben: 400,
  /** Was jeder Gegner nach dem Ruf in seinem letzten Zug im Mittel gewinnt. */
  gegnerLetzterZug: 1.5,
  /** Was der Bot selbst gewinnt, wenn er weiterspielt statt zu rufen. */
  eigenerFortschritt: 1,
  /** So viel muss der Ruf im Mittel besser sein (zusaetzlich zur Quote). */
  vorsprung: 0.5,
  /**
   * Abstand des Schaetzwerts unter dem echten Mittel der unbekannten Karten.
   * Negativ heisst: darueber. Gemessen am 30.11.2026 (Arena): Wer eine Karte
   * knapp ueber dem Mittel noch nimmt, lernt dabei seinen Platz kennen — das
   * ist mehr wert als der halbe Punkt. −1 schlug −0,5, 0 und +0,5 deutlich.
   */
  abschlag: -1,
  /** Gerufen wird nur, wenn der Ruf in so vielen Stichproben gelingt. */
  mindestQuote: 0.9,
  /** … und der Bot so viele eigene Karten kennt. */
  mindestBekannt: 3,
};

/**
 * Werte der Karten, die noch unbekannt irgendwo liegen (Nachziehstapel oder
 * verdeckte Plaetze): das Blatt ohne Ablagestapel, ohne jede Karte, die der
 * Bot an einem Platz kennt, und ohne seine gezogene Karte.
 */
function unbekannterPool(view: PlayerView): number[] {
  const gesehen = new Set<number>();
  for (const c of view.ablage ?? [view.topDiscard]) gesehen.add(c.id);
  for (const slots of Object.values(view.hands ?? {})) {
    for (const slot of slots) if (slot.card) gesehen.add(slot.card.id);
  }
  if (view.drawn) gesehen.add(view.drawn.id);
  return DECK.filter((c) => !gesehen.has(c.id)).map((c) => wert(c, view));
}

/**
 * Stufen: Standard zaehlt mit, ruft aber nach der Faustregel; Experte
 * simuliert den Ruf mit wenigen Stichproben, Genie mit allen.
 */
function rechnend(view: PlayerView, level: BotLevel): Rechnung {
  const pool = unbekannterPool(view);
  const mittel = pool.length > 0 ? pool.reduce((a, b) => a + b, 0) / pool.length : UNBEKANNT;
  if (level === 'standard') {
    return { unbekannt: mittel - CAMBIO_PARAMETER.abschlag, rufen: FAUSTREGEL.rufen };
  }
  const stichproben = level === 'experte' ? 100 : CAMBIO_PARAMETER.stichproben;
  return {
    // Das echte Mittel der noch unbekannten Karten statt der festen Sechs,
    // verschoben um `abschlag` (siehe dort).
    unbekannt: mittel - CAMBIO_PARAMETER.abschlag,
    rufen: (v) => lohntRuf(v, pool, stichproben),
  };
}

/**
 * Lohnt der Ruf? Zieht die unbekannten Plaetze (eigene und fremde) aus dem
 * Pool der noch nicht gesehenen Karten und vergleicht: Ruf (gelingt er, zaehlt
 * die eigene Hand null; misslingt er, die Hand plus Strafe) gegen Weiterspielen
 * (die eigene Hand, etwas verbessert). Die Gegner bekommen nach dem Ruf noch
 * einen Zug — das wird pauschal abgezogen.
 */
function lohntRuf(view: PlayerView, pool: readonly number[], stichproben: number): boolean {
  const seat = view.seat;
  if (seat === null || pool.length === 0) return false;
  const p = CAMBIO_PARAMETER;
  const eigeneBekannt = (view.hands?.[seat] ?? []).filter((slot) => slot.card).length;
  if (eigeneBekannt < p.mindestBekannt) return false;
  const hands = view.hands ?? {};
  const bekannt = (s: number) =>
    (hands[s] ?? []).reduce((summe, slot) => summe + (slot.card ? wert(slot.card, view) : 0), 0);
  const offen = (s: number) => (hands[s] ?? []).filter((slot) => !slot.card).length;
  const strikt = view.rs.callerMustBeStrictlyLower;
  const strafe = view.rs.failPenalty;
  const rng = zufallAusKeim(
    keimAus('cambio', seat, view.stockCount, pool.length, (view.ablage ?? []).length),
  );
  const feld = [...pool];
  let rufSumme = 0;
  let weiterSumme = 0;
  let gelungen = 0;
  for (let n = 0; n < stichproben; n++) {
    let pos = 0;
    // Teilweise mischen: nur so viele ziehen, wie unbekannte Plaetze da sind.
    const ziehe = (): number => {
      if (pos >= feld.length) return UNBEKANNT;
      const j = pos + Math.floor(rng() * (feld.length - pos));
      const t = feld[pos]!;
      feld[pos] = feld[j]!;
      feld[j] = t;
      return feld[pos++]!;
    };
    let meine = bekannt(seat);
    for (let i = 0; i < offen(seat); i++) meine += ziehe();
    let bestesAnderes = Number.POSITIVE_INFINITY;
    for (const s of view.seats) {
      if (s === seat || !hands[s]) continue;
      let summe = bekannt(s);
      for (let i = 0; i < offen(s); i++) summe += ziehe();
      summe = Math.max(0, summe - p.gegnerLetzterZug);
      if (summe < bestesAnderes) bestesAnderes = summe;
    }
    const gelingt = strikt ? meine < bestesAnderes : meine <= bestesAnderes;
    if (gelingt) gelungen++;
    rufSumme += gelingt ? 0 : meine + strafe;
    weiterSumme += Math.max(0, meine - p.eigenerFortschritt);
  }
  return (
    gelungen / stichproben >= p.mindestQuote &&
    rufSumme / stichproben < weiterSumme / stichproben - p.vorsprung
  );
}

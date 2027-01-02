/**
 * Ablauf eines einzelnen Spiels (eine Gabe).
 *
 * Phasen: reizen → skat (aufnehmen oder Hand) → druecken → ansage → stich →
 * vorbei. Passen alle, wird je nach Tischregel Ramsch gespielt oder neu
 * gegeben; spielt der Tisch Schieberamsch, schiebt sich der Skat vorher in der
 * Phase „schieben" einmal um den Tisch. Der Automat ist die einzige Stelle,
 * die Zustand aendert; er prueft jede Aktion (Bedienpflicht, Reizfolge,
 * Ansageregeln).
 */

import { type Card, sumAugen } from './cards.js';
import { deal } from './deal.js';
import { type GameType, legalCards, sortHand, trumpKeys, winningIndex } from './order.js';
import {
  type ReizenState,
  applyReizWeg,
  applyReizWeiter,
  reizAmZug,
  reizSicht,
  startReizen,
} from './reizen.js';
import { type RuleSet } from './ruleset.js';
import { type AbrechnungEingabe, type DealErgebnis, abrechnen } from './scoring.js';
import {
  type Patrouille,
  grundwert,
  patrouillenDerHand,
  spitzen,
  trumpfLeiter,
} from './spielwert.js';

export type Phase =
  | 'reizen'
  | 'schieben'
  | 'skat'
  | 'druecken'
  | 'ansage'
  | 'stich'
  | 'vorbei';

/** Was der Alleinspieler ansagt: eine Farbe, Grand, Saechsische Spitze oder Null. */
export type AnsageSpiel = 'C' | 'S' | 'H' | 'D' | 'grand' | 'saechsisch' | 'null';

export interface PlayedCard {
  readonly seat: number;
  readonly card: Card;
}
export interface TrickRecord {
  readonly played: readonly PlayedCard[];
  readonly winner: number;
}

export interface RoundState {
  readonly rs: RuleSet;
  readonly seats: readonly number[]; // stets [0,1,2]
  readonly dealer: number;
  readonly deck: readonly Card[];
  readonly austeilung: Readonly<Record<number, readonly Card[]>>; // Anfangshaende, unveraendert
  readonly hands: Readonly<Record<number, readonly Card[]>>;
  readonly skat: readonly Card[];
  readonly phase: Phase;
  readonly reizen: ReizenState;
  readonly declarer: number | null;
  readonly reizWert: number;
  readonly gameType: GameType | null;
  readonly handSpiel: boolean;
  readonly skatGenommen: boolean;
  readonly ouvert: boolean;
  readonly schneiderAngesagt: boolean;
  readonly schwarzAngesagt: boolean;
  readonly gedrueckt: readonly Card[];
  readonly kontra: boolean;
  readonly re: boolean;
  readonly hirsch: boolean;
  /** Angesagte Patrouillen des Alleinspielers. */
  readonly patrouillen: readonly Patrouille[];
  /** Schieberamsch: wer gerade schiebt, und ob er den Skat schon aufnahm. */
  readonly schiebenSitz: number | null;
  readonly schiebenAufgenommen: boolean;
  /** Verdopplungen aus blind geschobenen Runden. */
  readonly ramschFaktor: number;
  readonly vorhand: number;
  readonly turn: number;
  readonly trick: readonly PlayedCard[];
  readonly tricks: readonly TrickRecord[];
  readonly gewonnen: Readonly<Record<number, readonly Card[]>>;
  readonly result: DealErgebnis | null;
  /** Alle haben gepasst und die Regel sagt „neu geben". */
  readonly neuGeben: boolean;
}

export type RoundAction =
  /** `wert` springt auf ein hoeheres Gebot; ohne ihn geht es eine Stufe hoch. */
  | { readonly type: 'reizWeiter'; readonly wert?: number }
  | { readonly type: 'reizWeg' }
  | { readonly type: 'skatNehmen' }
  | { readonly type: 'handSpielen' }
  | { readonly type: 'druecken'; readonly cards: readonly number[] }
  | {
      readonly type: 'ansage';
      readonly spiel: AnsageSpiel;
      readonly ouvert?: boolean;
      readonly schneider?: boolean;
      readonly schwarz?: boolean;
      readonly patrouillen?: readonly Patrouille[];
    }
  | { readonly type: 'kontra' }
  | { readonly type: 're' }
  | { readonly type: 'hirsch' }
  /** Schieberamsch: Skat aufnehmen, blind weiterschieben, zwei weiterschieben. */
  | { readonly type: 'schiebenNehmen' }
  | { readonly type: 'schiebenBlind' }
  | { readonly type: 'schieben'; readonly cards: readonly number[] }
  | { readonly type: 'karte'; readonly cardId: number };

export class RuleViolation extends Error {}
function fail(msg: string): never {
  throw new RuleViolation(msg);
}

function spielZuGameType(spiel: AnsageSpiel): GameType {
  if (spiel === 'grand') return { kind: 'grand' };
  if (spiel === 'saechsisch') return { kind: 'saechsisch' };
  if (spiel === 'null') return { kind: 'null' };
  return { kind: 'suit', trump: spiel };
}

export function createRound(rs: RuleSet, dealer: number, seed: number | string): RoundState {
  const g = deal(seed);
  const seats = [0, 1, 2];
  const hands: Record<number, readonly Card[]> = {};
  const austeilung: Record<number, readonly Card[]> = {};
  for (const s of seats) {
    hands[s] = g.hands[s]!;
    austeilung[s] = g.hands[s]!;
  }
  return {
    rs,
    seats,
    dealer,
    deck: g.hands.flat().concat(g.skat).sort((a, b) => a.id - b.id),
    austeilung,
    hands,
    skat: g.skat,
    phase: 'reizen',
    reizen: startReizen(dealer, rs.saechsischeSpitze),
    declarer: null,
    reizWert: 0,
    gameType: null,
    handSpiel: false,
    skatGenommen: false,
    ouvert: false,
    schneiderAngesagt: false,
    schwarzAngesagt: false,
    gedrueckt: [],
    kontra: false,
    re: false,
    hirsch: false,
    patrouillen: [],
    schiebenSitz: null,
    schiebenAufgenommen: false,
    ramschFaktor: 1,
    vorhand: (dealer + 1) % 3,
    turn: (dealer + 1) % 3,
    trick: [],
    tricks: [],
    gewonnen: { 0: [], 1: [], 2: [] },
    result: null,
    neuGeben: false,
  };
}

export function currentActor(s: RoundState): number | null {
  switch (s.phase) {
    case 'reizen':
      return reizAmZug(s.reizen);
    case 'schieben':
      return s.schiebenSitz;
    case 'skat':
    case 'druecken':
    case 'ansage':
      return s.declarer;
    case 'stich':
      return s.turn;
    default:
      return null;
  }
}

export function apply(s: RoundState, seat: number, a: RoundAction): RoundState {
  switch (a.type) {
    case 'reizWeiter':
      return applyReiz(s, seat, 'reizWeiter', a.wert);
    case 'reizWeg':
      return applyReiz(s, seat, 'reizWeg');
    case 'schiebenNehmen':
    case 'schiebenBlind':
      return applySchiebenWahl(s, seat, a.type);
    case 'schieben':
      return applySchieben(s, seat, a.cards);
    case 'skatNehmen':
    case 'handSpielen':
      return applySkatWahl(s, seat, a.type);
    case 'druecken':
      return applyDruecken(s, seat, a.cards);
    case 'ansage':
      return applyAnsage(s, seat, a);
    case 'kontra':
      return applyKontra(s, seat);
    case 're':
      return applyRe(s, seat);
    case 'hirsch':
      return applyHirsch(s, seat);
    case 'karte':
      return applyKarte(s, seat, a.cardId);
    default:
      return s;
  }
}

function applyReiz(
  s: RoundState,
  seat: number,
  art: 'reizWeiter' | 'reizWeg',
  wert?: number,
): RoundState {
  if (s.phase !== 'reizen') fail('Es wird gerade nicht gereizt');
  if (reizAmZug(s.reizen) !== seat) fail('Dieser Sitz ist beim Reizen nicht am Zug');
  let reizen: ReizenState;
  try {
    reizen = art === 'reizWeiter' ? applyReizWeiter(s.reizen, wert) : applyReizWeg(s.reizen);
  } catch (e) {
    // Ein Sprung auf einen Wert, den die Leiter nicht kennt, ist ein
    // Regelverstoss und kein Absturz — der Client bekommt eine Meldung.
    fail(e instanceof Error ? e.message : 'Ungueltiges Gebot');
  }
  if (reizen.phase !== 'fertig') return { ...s, reizen };

  // Reizen vorbei: Alleinspieler oder alle gepasst.
  if (reizen.gewinner === null) {
    if (s.rs.ramsch) return startRamsch({ ...s, reizen });
    return { ...s, reizen, phase: 'vorbei', neuGeben: true };
  }
  return { ...s, reizen, declarer: reizen.gewinner, reizWert: reizen.wert, phase: 'skat' };
}

/**
 * Alle haben gepasst. Beim Schieberamsch wandert der Skat erst einmal um den
 * Tisch, sonst geht es sofort in den Stich. Die Spielart steht in beiden
 * Faellen schon fest — die Hand muss auch beim Schieben in Ramsch-Ordnung
 * sortiert angezeigt werden.
 */
function startRamsch(s: RoundState): RoundState {
  const basis: RoundState = { ...s, gameType: { kind: 'ramsch' }, declarer: null };
  if (s.rs.schieberamsch) {
    return { ...basis, phase: 'schieben', schiebenSitz: s.vorhand, schiebenAufgenommen: false };
  }
  return { ...basis, phase: 'stich', turn: s.vorhand };
}

/** Aufnehmen oder blind weiterschieben. Blind verdoppelt den Ramsch. */
function applySchiebenWahl(
  s: RoundState,
  seat: number,
  art: 'schiebenNehmen' | 'schiebenBlind',
): RoundState {
  if (s.phase !== 'schieben') fail('Es wird gerade nicht geschoben');
  if (s.schiebenSitz !== seat) fail('Dieser Sitz ist beim Schieben nicht am Zug');
  if (art === 'schiebenNehmen') {
    if (s.schiebenAufgenommen) fail('Der Skat ist schon aufgenommen');
    return {
      ...s,
      hands: { ...s.hands, [seat]: [...s.hands[seat]!, ...s.skat] },
      schiebenAufgenommen: true,
    };
  }
  if (s.schiebenAufgenommen) fail('Blind schieben geht nur, ohne den Skat gesehen zu haben');
  return naechsterSchieber({ ...s, ramschFaktor: s.ramschFaktor * 2 }, seat);
}

/** Zwei Karten weiterschieben — nur, wer den Skat aufnahm. */
function applySchieben(s: RoundState, seat: number, cards: readonly number[]): RoundState {
  if (s.phase !== 'schieben') fail('Es wird gerade nicht geschoben');
  if (s.schiebenSitz !== seat) fail('Dieser Sitz ist beim Schieben nicht am Zug');
  if (!s.schiebenAufgenommen) fail('Erst den Skat aufnehmen, dann schieben');
  if (cards.length !== 2 || cards[0] === cards[1]) fail('Genau zwei verschiedene Karten schieben');
  const hand = s.hands[seat]!;
  const weg = cards.map((id) => hand.find((c) => c.id === id));
  if (weg.some((c) => !c)) fail('Geschobene Karte ist nicht auf der Hand');
  return naechsterSchieber(
    {
      ...s,
      hands: { ...s.hands, [seat]: hand.filter((c) => !cards.includes(c.id)) },
      skat: weg as Card[],
    },
    seat,
  );
}

/**
 * Weiter an den naechsten Sitz — oder in den Stich, wenn der Skat einmal
 * herum ist. Nach der Runde liegt er wieder auf dem Tisch und faellt am Ende
 * dem Sitz zu, der den letzten Stich nimmt.
 */
function naechsterSchieber(s: RoundState, seat: number): RoundState {
  const naechster = (seat + 1) % 3;
  if (naechster === s.vorhand) {
    return {
      ...s,
      phase: 'stich',
      schiebenSitz: null,
      schiebenAufgenommen: false,
      turn: s.vorhand,
    };
  }
  return { ...s, schiebenSitz: naechster, schiebenAufgenommen: false };
}

function applySkatWahl(s: RoundState, seat: number, art: 'skatNehmen' | 'handSpielen'): RoundState {
  if (s.phase !== 'skat') fail('Der Skat steht gerade nicht zur Wahl');
  if (seat !== s.declarer) fail('Nur der Alleinspieler entscheidet ueber den Skat');
  if (art === 'handSpielen') {
    return { ...s, handSpiel: true, skatGenommen: false, phase: 'ansage' };
  }
  const hand = [...s.hands[seat]!, ...s.skat];
  return { ...s, hands: { ...s.hands, [seat]: hand }, skatGenommen: true, handSpiel: false, phase: 'druecken' };
}

function applyDruecken(s: RoundState, seat: number, cards: readonly number[]): RoundState {
  if (s.phase !== 'druecken') fail('Es wird gerade nicht gedrueckt');
  if (seat !== s.declarer) fail('Nur der Alleinspieler drueckt');
  if (cards.length !== 2 || cards[0] === cards[1]) fail('Genau zwei verschiedene Karten druecken');
  const hand = s.hands[seat]!;
  const weg = cards.map((id) => hand.find((c) => c.id === id));
  if (weg.some((c) => !c)) fail('Gedrueckte Karte ist nicht auf der Hand');
  const rest = hand.filter((c) => !cards.includes(c.id));
  return {
    ...s,
    hands: { ...s.hands, [seat]: rest },
    gedrueckt: weg as Card[],
    phase: 'ansage',
  };
}

function applyAnsage(
  s: RoundState,
  seat: number,
  a: Extract<RoundAction, { type: 'ansage' }>,
): RoundState {
  if (s.phase !== 'ansage') fail('Es wird gerade nichts angesagt');
  if (seat !== s.declarer) fail('Nur der Alleinspieler sagt an');
  if (a.spiel === 'saechsisch' && !s.rs.saechsischeSpitze) {
    fail('Die Saechsische Spitze ist an diesem Tisch aus');
  }
  const gt = spielZuGameType(a.spiel);
  const ouvert = !!a.ouvert;
  let schneider = !!a.schneider;
  let schwarz = !!a.schwarz;

  if (gt.kind === 'null') {
    // Null kennt weder Schneider noch Schwarz; Ouvert ist erlaubt (auch als Hand).
    schneider = false;
    schwarz = false;
  } else {
    // Zusatzansagen gibt es nur im Handspiel; Schwarz setzt Schneider voraus,
    // Ouvert setzt Schwarz (angesagt) voraus.
    if ((schneider || schwarz || ouvert) && !s.handSpiel) {
      fail('Schneider, Schwarz und Ouvert gehen nur im Handspiel');
    }
    if (ouvert) {
      schneider = true;
      schwarz = true;
    }
    if (schwarz) schneider = true;
  }

  // Patrouillen: Angesagt werden darf nur, was wirklich auf der Hand liegt —
  // geprueft an den Karten, mit denen gespielt wird (nach dem Druecken). Beim
  // Null gibt es keine Spielstufen, also auch keine Patrouille.
  let patrouillen: Patrouille[] = [];
  if (a.patrouillen && a.patrouillen.length > 0) {
    if (!s.rs.patrouillen) fail('Patrouillen sind an diesem Tisch aus');
    if (gt.kind === 'null') fail('Im Nullspiel gibt es keine Patrouillen');
    const echte = patrouillenDerHand(s.hands[seat]!);
    for (const p of a.patrouillen) {
      if (!echte.includes(p)) fail(`Die ${p === 'rot' ? 'rote' : 'schwarze'} Patrouille fehlt`);
    }
    patrouillen = [...new Set(a.patrouillen)];
  }

  return {
    ...s,
    gameType: gt,
    ouvert,
    schneiderAngesagt: schneider,
    schwarzAngesagt: schwarz,
    patrouillen,
    phase: 'stich',
    turn: s.vorhand,
  };
}

/**
 * Kontra, Re und Hirsch gehen beim Skat nur, solange keine Karte liegt — anders
 * als beim Doppelkopf mit seinem Kartenfenster. Wer die erste Karte gespielt
 * hat, hat sich entschieden. (Frueher hier einmal auf ein Sechs-Karten-Fenster
 * ausgeweitet; das ist Doppelkopf-Brauch und beim Skat falsch.)
 */
function applyKontra(s: RoundState, seat: number): RoundState {
  if (!s.rs.kontraRe) fail('Kontra ist an diesem Tisch aus');
  if (s.phase !== 'stich' || s.gameType?.kind === 'ramsch') fail('Kontra geht jetzt nicht');
  if (s.tricks.length > 0 || s.trick.length > 0) fail('Kontra nur vor der ersten Karte');
  if (seat === s.declarer) fail('Nur die Gegenpartei sagt Kontra');
  if (s.kontra) fail('Kontra steht schon');
  return { ...s, kontra: true };
}

/** Re darf der Alleinspieler auf ein Kontra hin sagen. */
function applyRe(s: RoundState, seat: number): RoundState {
  if (s.phase !== 'stich') fail('Re geht jetzt nicht');
  if (s.tricks.length > 0 || s.trick.length > 0) fail('Re nur vor der ersten Karte');
  if (seat !== s.declarer) fail('Nur der Alleinspieler sagt Re');
  if (!s.kontra || s.re) fail('Re setzt ein offenes Kontra voraus');
  return { ...s, re: true };
}

/** Hirsch ist die dritte Stufe: die Gegenpartei legt auf ein Re noch einmal nach. */
function applyHirsch(s: RoundState, seat: number): RoundState {
  if (!s.rs.hirsch) fail('Hirsch ist an diesem Tisch aus');
  if (s.phase !== 'stich') fail('Hirsch geht jetzt nicht');
  if (s.tricks.length > 0 || s.trick.length > 0) fail('Hirsch nur vor der ersten Karte');
  if (seat === s.declarer) fail('Nur die Gegenpartei sagt Hirsch');
  if (!s.re || s.hirsch) fail('Hirsch setzt ein offenes Re voraus');
  return { ...s, hirsch: true };
}

function applyKarte(s: RoundState, seat: number, cardId: number): RoundState {
  if (s.phase !== 'stich') fail('Es wird gerade nicht gespielt');
  if (s.turn !== seat) fail('Dieser Sitz ist nicht am Zug');
  const hand = s.hands[seat]!;
  const karte = hand.find((c) => c.id === cardId);
  if (!karte) fail('Karte ist nicht auf der Hand');
  const gt = s.gameType!;
  const trickKarten = s.trick.map((p) => p.card);
  if (!legalCards(hand, trickKarten, gt).some((c) => c.id === cardId)) fail('Karte bedient nicht');

  const trick = [...s.trick, { seat, card: karte }];
  const hands = { ...s.hands, [seat]: hand.filter((c) => c.id !== cardId) };

  if (trick.length < 3) {
    return { ...s, hands, trick, turn: (seat + 1) % 3 };
  }

  // Stich voll: Gewinner bestimmen.
  const gewinnerIdx = winningIndex(trick.map((p) => p.card), gt);
  const gewinner = trick[gewinnerIdx]!.seat;
  const record: TrickRecord = { played: trick, winner: gewinner };
  const gewonnen = {
    ...s.gewonnen,
    [gewinner]: [...s.gewonnen[gewinner]!, ...trick.map((p) => p.card)],
  };
  const tricks = [...s.tricks, record];
  const rest = { ...s, hands, trick: [], tricks, gewonnen, turn: gewinner };

  // Null endet sofort, sobald der Alleinspieler einen Stich macht: Damit ist es
  // verloren, und weiterspielen kann daran nichts mehr aendern. Man muss die
  // Gabe also nicht zu Ende spielen.
  if (gt.kind === 'null' && gewinner === s.declarer) {
    return abrechnenUndBeenden(rest, gewinner);
  }

  if (tricks.length < 10) return rest;

  // Alle zehn Stiche gespielt: abrechnen.
  return abrechnenUndBeenden(rest, gewinner);
}

function abrechnenUndBeenden(s: RoundState, letzterStichGewinner: number): RoundState {
  const gt = s.gameType!;
  let gewonnen = s.gewonnen;
  let declarerExtra: readonly Card[] = [];

  if (gt.kind === 'ramsch') {
    // Der Skat faellt dem Sitz zu, der den letzten Stich nahm.
    gewonnen = {
      ...gewonnen,
      [letzterStichGewinner]: [...gewonnen[letzterStichGewinner]!, ...s.skat],
    };
  } else {
    // Skat bzw. Gedrueckte zaehlen dem Alleinspieler.
    declarerExtra = s.skatGenommen ? s.gedrueckt : s.skat;
  }

  const stiche: Record<number, number> = { 0: 0, 1: 0, 2: 0 };
  for (const t of s.tricks) stiche[t.winner]!++;

  const eingabe: AbrechnungEingabe = {
    gameType: gt,
    declarer: s.declarer,
    reizWert: s.reizWert,
    hand: s.handSpiel,
    ouvert: s.ouvert,
    schneiderAngesagt: s.schneiderAngesagt,
    schwarzAngesagt: s.schwarzAngesagt,
    kontra: s.kontra,
    re: s.re,
    hirsch: s.hirsch,
    patrouillen: s.patrouillen.length,
    nurBubenSpitzen: s.rs.nurBubenSpitzen,
    handNichtBestraft: s.rs.handNichtBestraft,
    jungfrauenAn: s.rs.jungfrauen,
    ramschFaktor: s.ramschFaktor,
    seats: s.seats,
    gewonneneKarten: gewonnen,
    stiche,
    declarerExtra,
    matadorKarten:
      s.declarer !== null ? [...s.austeilung[s.declarer]!, ...s.skat] : [],
    deck: s.deck,
  };
  return { ...s, gewonnen, phase: 'vorbei', result: abrechnen(eingabe) };
}

// ---------------------------------------------------------------------------
// Zulaessige Aktionen (der Client baut daraus die Knoepfe)
// ---------------------------------------------------------------------------

export function legalActions(s: RoundState, seat: number): RoundAction[] {
  const out: RoundAction[] = [];
  switch (s.phase) {
    case 'reizen':
      if (reizAmZug(s.reizen) === seat) {
        out.push({ type: 'reizWeiter' }, { type: 'reizWeg' });
      }
      break;
    case 'schieben':
      if (s.schiebenSitz === seat) {
        if (s.schiebenAufgenommen) {
          // Die zwei Karten waehlt der Client; hier keine fertige Aktion.
        } else {
          out.push({ type: 'schiebenNehmen' }, { type: 'schiebenBlind' });
        }
      }
      break;
    case 'skat':
      if (seat === s.declarer) out.push({ type: 'skatNehmen' }, { type: 'handSpielen' });
      break;
    case 'druecken':
      // Das Auswaehlen der zwei Karten macht der Client; hier keine fertige Aktion.
      break;
    case 'ansage':
      // Die Ansage baut der Client aus Farbe/Grand/Null plus Zusatzflaggen.
      break;
    case 'stich': {
      if (s.gameType?.kind !== 'ramsch' && s.tricks.length === 0 && s.trick.length === 0) {
        if (s.rs.kontraRe && seat !== s.declarer && !s.kontra) out.push({ type: 'kontra' });
        if (s.rs.kontraRe && seat === s.declarer && s.kontra && !s.re) out.push({ type: 're' });
        if (s.rs.hirsch && seat !== s.declarer && s.re && !s.hirsch) out.push({ type: 'hirsch' });
      }
      if (s.turn === seat) {
        for (const c of legalCards(s.hands[seat]!, s.trick.map((p) => p.card), s.gameType!)) {
          out.push({ type: 'karte', cardId: c.id });
        }
      }
      break;
    }
    default:
      break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Sicht
// ---------------------------------------------------------------------------

/**
 * Eine Zeile des Reizrechners: Was dieses Blatt in dieser Spielart hergibt.
 *
 * Der Client rechnet nichts davon selbst — er malt Zeilen. „Mit dreien" und
 * der daraus folgende hoechste vertretbare Reizwert sind Regelwissen und
 * gehoeren deshalb in die Engine, genau wie `legalActions`.
 */
export interface ReizZeile {
  /** Ansagekennung: 'C'|'S'|'H'|'D'|'grand'|'saechsisch'|'null'. */
  readonly spiel: AnsageSpiel;
  readonly grundwert: number;
  /** Anzahl der Spitzen (mit oder ohne). Bei Null immer 0. */
  readonly spitzen: number;
  /** true = „mit", false = „ohne". Bei Null bedeutungslos. */
  readonly mit: boolean;
  /**
   * Hoechster Wert, den dieses Blatt in dieser Spielart ohne Zusatzansagen
   * traegt: Grundwert × (Spitzen + 1). Wer darueber reizt, spielt auf
   * Schneider, Schwarz oder Hand — oder ueberreizt sich.
   */
  readonly maxWert: number;
}

export interface PlayerView {
  readonly seat: number;
  readonly phase: Phase;
  readonly dealer: number;
  readonly hand: readonly Card[];
  readonly legal: readonly Card[];
  readonly handCounts: Readonly<Record<number, number>>;
  readonly trick: readonly PlayedCard[];
  readonly lastTrick: TrickRecord | null;
  /**
   * Alle abgeschlossenen Stiche — oeffentlich, jede Karte lag beim Legen offen.
   * Der Such-Bot (suchbot.ts) braucht die ganze Reihe: Was schon gefallen ist,
   * kann niemand mehr halten, und wer nicht bedient hat, ist in der Farbe blank.
   * Seit dem 30.11.2026; vorher stand nur der letzte Stich in der Sicht.
   */
  readonly alleStiche: readonly TrickRecord[];
  /**
   * Die zwei gedrueckten Karten — nur fuer den Alleinspieler, der sie selbst
   * gedrueckt hat, sonst leer. Sie zaehlen fuer ihn, und ohne sie wuesste der
   * Bot nach dem Druecken nicht mehr, was im Skat liegt.
   */
  readonly gedrueckt: readonly Card[];
  readonly turn: number | null;
  readonly gameType: GameType | null;
  readonly trumpfKeys: readonly string[];
  readonly reiz: {
    readonly wert: number;
    readonly gebot: number | null;
    readonly amZug: number | null;
    readonly rolle: 'sager' | 'hoerer' | 'vh' | null;
    /** Werte, die jetzt gesagt werden duerfen — die Leiter des Rechners. */
    readonly stufen: readonly number[];
  };
  /** Der Reizrechner: was die eigene Hand je Spielart hergibt. */
  readonly reizHilfe: readonly ReizZeile[];
  readonly declarer: number | null;
  readonly reizWert: number;
  readonly handSpiel: boolean;
  readonly ouvert: boolean;
  readonly schneiderAngesagt: boolean;
  readonly schwarzAngesagt: boolean;
  readonly kontra: boolean;
  readonly re: boolean;
  readonly hirsch: boolean;
  /** Angesagte Patrouillen des Alleinspielers (fuer alle sichtbar). */
  readonly patrouillen: readonly Patrouille[];
  /**
   * Patrouillen, die dieser Sitz gerade ansagen koennte. Nur in der Ansage
   * gefuellt und nur fuer den Alleinspieler — sonst waere es ein Kartenblick.
   */
  readonly meinePatrouillen: readonly Patrouille[];
  /** Schieberamsch: wer schiebt, hat er schon aufgenommen, wie oft verdoppelt. */
  readonly schiebenSitz: number | null;
  readonly schiebenAufgenommen: boolean;
  readonly ramschFaktor: number;
  readonly trickCounts: Readonly<Record<number, number>>;
  readonly augen: Readonly<Record<number, number>>;
  /** Offene Hand des Alleinspielers bei Ouvert, für seine beiden Gegner. */
  readonly ouvertHand: readonly Card[] | null;
  readonly result: DealErgebnis | null;
  readonly isMyTurn: boolean;
  readonly neuGeben: boolean;
  /** Spielt der Tisch Ramsch, wenn alle passen? (Sonst wird neu gegeben.) */
  readonly ramschAn: boolean;
  /** Tischvarianten, aus denen der Client seine Ansage-Kacheln baut. */
  readonly saechsischAn: boolean;
  readonly patrouillenAn: boolean;
  /**
   * Nicht-Karten-Aktionen, die dieser Sitz gerade ausfuehren darf, als Typen
   * (z.B. 'reizWeiter', 'skatNehmen', 'kontra'). Der Client baut daraus seine
   * Knoepfe, ohne die Regeln nachzubilden. Druecken und Ansage stehen NICHT
   * darin — die baut der Client aus der Sicht (Kartenauswahl bzw. Spielwahl).
   */
  readonly aktionen: readonly string[];
}

export function viewFor(s: RoundState, seat: number): PlayerView {
  const gt = s.gameType;
  const rs = reizSicht(s.reizen);
  const augen: Record<number, number> = {};
  for (const t of s.seats) augen[t] = sumAugen([...s.gewonnen[t]!]);
  const trickCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0 };
  for (const t of s.tricks) trickCounts[t.winner]!++;
  const handCounts: Record<number, number> = {};
  for (const t of s.seats) handCounts[t] = s.hands[t]!.length;

  const zeigeOuvert =
    s.ouvert && s.declarer !== null && s.phase === 'stich'
      ? sortHand([...s.hands[s.declarer]!], gt!)
      : null;

  return {
    seat,
    phase: s.phase,
    dealer: s.dealer,
    hand: gt ? sortHand([...s.hands[seat]!], gt) : sortHand([...s.hands[seat]!], { kind: 'grand' }),
    reizHilfe: s.phase === 'reizen' ? reizHilfeFuer(s, seat) : [],
    legal:
      s.phase === 'stich' && s.turn === seat
        ? legalCards(s.hands[seat]!, s.trick.map((p) => p.card), gt!)
        : [],
    handCounts,
    trick: s.trick,
    lastTrick: s.tricks[s.tricks.length - 1] ?? null,
    alleStiche: s.tricks,
    gedrueckt: seat === s.declarer ? s.gedrueckt : [],
    turn: currentActor(s),
    gameType: gt,
    trumpfKeys: gt && gt.kind !== 'null' ? trumpKeys(gt, s.deck) : gt ? nullOrder(s.deck) : [],
    reiz: {
      wert: rs.wert,
      gebot: rs.gebot,
      amZug: reizAmZug(s.reizen),
      rolle: rs.rolle,
      stufen: rs.stufen,
    },
    declarer: s.declarer,
    reizWert: s.reizWert,
    handSpiel: s.handSpiel,
    ouvert: s.ouvert,
    schneiderAngesagt: s.schneiderAngesagt,
    schwarzAngesagt: s.schwarzAngesagt,
    kontra: s.kontra,
    re: s.re,
    hirsch: s.hirsch,
    patrouillen: s.patrouillen,
    meinePatrouillen:
      s.phase === 'ansage' && seat === s.declarer && s.rs.patrouillen
        ? patrouillenDerHand(s.hands[seat]!)
        : [],
    schiebenSitz: s.schiebenSitz,
    schiebenAufgenommen: s.schiebenAufgenommen,
    ramschFaktor: s.ramschFaktor,
    trickCounts,
    augen,
    ouvertHand: seat === s.declarer ? null : zeigeOuvert,
    result: s.result,
    isMyTurn: currentActor(s) === seat,
    neuGeben: s.neuGeben,
    ramschAn: s.rs.ramsch,
    saechsischAn: s.rs.saechsischeSpitze,
    patrouillenAn: s.rs.patrouillen,
    aktionen: legalActions(s, seat)
      .filter((a) => a.type !== 'karte')
      .map((a) => a.type),
  };
}

/**
 * Der Reizrechner fuer eine Hand.
 *
 * Gerechnet wird ohne den Skat — beim Reizen kennt ihn niemand. Das ist die
 * vorsichtige Schaetzung, die auch ein Mensch am Tisch anstellt: Was traegt
 * das Blatt, wenn nichts dazukommt? Der Skat kann den Wert nur heben (mehr
 * Spitzen) oder eine „ohne"-Serie brechen — beides ueberrascht dann nach oben
 * bzw. ist der bekannte Reizfehler, den es zu vermeiden gilt.
 */
function reizHilfeFuer(s: RoundState, seat: number): ReizZeile[] {
  const hand = s.hands[seat]!;
  const arten: AnsageSpiel[] = ['D', 'H', 'S', 'C', 'grand'];
  if (s.rs.saechsischeSpitze) arten.push('saechsisch');

  const zeilen: ReizZeile[] = arten.map((spiel) => {
    const gt = spielZuGameType(spiel);
    const n = spitzen(hand, gt, s.deck, s.rs.nurBubenSpitzen);
    const grund = grundwert(gt);
    // „Mit" heisst: der oberste Trumpf der Leiter liegt auf der Hand. Fuer die
    // Saechsische Spitze ist das der Karo-Bube, sonst der Kreuz-Bube.
    const mit = obersterTrumpfAufDerHand(hand, gt, s.deck);
    return { spiel, grundwert: grund, spitzen: n, mit, maxWert: grund * (n + 1) };
  });

  // Null steht ohne Spitzen da: ein fester Wert, den man kennen muss.
  zeilen.push({
    spiel: 'null',
    grundwert: 0,
    spitzen: 0,
    mit: false,
    maxWert: 23,
  });
  return zeilen;
}

function obersterTrumpfAufDerHand(
  hand: readonly Card[],
  gt: GameType,
  deck: readonly Card[],
): boolean {
  const oben = trumpfLeiter(gt, deck)[0];
  return !!oben && hand.some((c) => c.id === oben.id);
}

// Null hat keinen Trumpf; fuer die Sortierung reicht eine leere Trumpfliste.
function nullOrder(_deck: readonly Card[]): string[] {
  return [];
}

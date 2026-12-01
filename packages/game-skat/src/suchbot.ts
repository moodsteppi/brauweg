/**
 * Der Such-Bot fuer Skat (seit dem 30.11.2026).
 *
 * Der Faustregel-Bot (bot.ts) reizte grob, spielte nie Grand oder Null und
 * legte im Stich die billigste Karte. Robins Vater fand ihn katastrophal —
 * zu Recht. Dieser Bot rechnet, wie der Doppelkopf-Genie:
 *
 * - **Im Stich** zieht er Verteilungen der unbekannten Karten (Gegner und
 *   Skat), passend zu allem, was zu sehen war — gespielte Karten, wer nicht
 *   bedient hat, beim Ouvert die offene Hand —, rechnet jede mit offenen Karten
 *   durch und legt die Karte mit dem besten mittleren Spielergebnis.
 * - **Beim Reizen** rechnet er jede in Frage kommende Spielart (vier Farben,
 *   Grand, Null; jeweils mit Skat und Hand) auf gezogenen Austeilungen durch
 *   und reizt bis zum Wert des besten Spiels, das sich im Mittel lohnt.
 * - **Skat aufnehmen oder Hand**, **Druecken** und **Ansage** genauso: Er
 *   vergleicht die Moeglichkeiten auf denselben gezogenen Tischen.
 *
 * Wie ueberall sieht er nur die PlayerView. Was er nicht nachbilden kann
 * (Ramsch, Schieberamsch, Saechsische Spitze), spielt die Faustregel.
 */

import {
  type StichKarte,
  type SuchBudget,
  type Zufallsquelle,
  StichLoeser,
  TRUMPF,
  aktuellesSuchBudget,
  keimAus,
  mischeInPlace,
  pimcSuche,
  verteileKarten,
  zufallAusKeim,
} from '@brauweg/game-api';

import { type Card, type Suit, SUITS, augen, cardKey, createDeck, isJack } from './cards.js';
import { type GameType, effectiveSuit, isTrump, suitStrength, trumpStrength } from './order.js';
import { NULL_WERTE, farbGrandWert, grundwert, spitzen } from './spielwert.js';
import type { AnsageSpiel, PlayerView } from './round.js';

/** Stellschrauben — offen fuer die Arena. */
export const SKAT_PARAMETER = {
  /** Ab so vielen Reststichen (laufender mitgezaehlt) exakt rechnen. */
  exaktAb: 6,
  /**
   * Sonst so viele Stiche nach dem laufenden, dann Schaetzung. Null seit dem
   * 30.11.2026, zusammen mit dem Schaetzer `ausspielen` (siehe dort).
   */
  tiefe: 0,
  /** Tiefe fuer die Bewertung ganzer Spiele (Reizen, Druecken, Ansage). */
  spielTiefe: 0,
  /** Null: so viele Stiche nach dem laufenden; im Stich ab `exaktAb` exakt. */
  nullTiefe: 4,
  /**
   * Schaetzung jenseits der Suchtiefe (siehe `StichLoeser.schaetzer`).
   *
   * `ausspielen` mit Tiefe 0 seit dem 30.11.2026, wie beim Doppelkopf: Eine
   * Stichprobe kostet so nur noch einen Bruchteil, und in 300 ms passen
   * viel mehr davon. A/B gegen die vorherige Einstellung (Macht, Tiefe 2):
   * +4,71 ± 1,57 Punkte je Gabe ueber 270 Austeilungen.
   */
  schaetzer: 'ausspielen' as 'macht' | 'ausspielen',
  /** Augen zaehlen neben dem Spielwert ein wenig mit (je 30 Augen). */
  augenGewicht: 2,
  /** Reizen nur, wenn das beste Spiel im Mittel mehr bringt als das. */
  reizSchwelle: 4,
  /** Hand nur, wenn sie im Mittel so viel mehr bringt als Skat aufnehmen. */
  handVorsprung: 6,
  /** Kontra, wenn der Alleinspieler im Mittel so viel verliert (Punkte). */
  kontraSchwelle: 12,
  /** Re, wenn der Alleinspieler (nach Kontra) im Mittel so viel gewinnt. */
  reSchwelle: 12,
};

const deck = createDeck();
const FARBE: Record<Suit, number> = { C: 0, S: 1, H: 2, D: 3 };

// ---------------------------------------------------------------------------
// Kartentabellen je Spielart
// ---------------------------------------------------------------------------

function spielKey(gt: GameType): string {
  return gt.kind === 'suit' ? `suit${gt.trump}` : gt.kind;
}

const loeserCache = new Map<string, StichLoeser>();

function loeserFuer(gt: GameType): StichLoeser {
  const key = spielKey(gt);
  const da = loeserCache.get(key);
  if (da) {
    da.schaetzer = SKAT_PARAMETER.schaetzer;
    return da;
  }
  const nullSpiel = gt.kind === 'null';
  const trumpfZahl = deck.filter((c) => isTrump(c, gt)).length;
  const karten: StichKarte[] = deck.map((c) => {
    if (isTrump(c, gt)) {
      const st = trumpStrength(c, gt);
      const rang = deck.filter((d) => isTrump(d, gt) && trumpStrength(d, gt) > st).length;
      const anteil = (trumpfZahl - rang) / trumpfZahl;
      return {
        farbe: TRUMPF,
        staerke: st,
        wert: augen(c),
        typ: c.id,
        macht: 1 + 3 * anteil * anteil,
      };
    }
    const st = suitStrength(c, gt);
    const hoehere = deck.filter(
      (d) => !isTrump(d, gt) && d.suit === c.suit && suitStrength(d, gt) > st,
    ).length;
    return {
      farbe: FARBE[c.suit],
      staerke: st,
      wert: nullSpiel ? 0 : augen(c),
      typ: c.id,
      macht: nullSpiel ? 1 : hoehere === 0 ? 1 : hoehere === 1 ? 0.4 : 0.1,
    };
  });
  // Null: jeder Stich kostet den Alleinspieler einen „Punkt". Der Loeser
  // maximiert fuer Partei 0, und Partei 0 ist immer der Alleinspieler — mit
  // -1 je Stich heisst „maximieren" dann „keinen Stich nehmen".
  const loeser = new StichLoeser({
    spieler: 3,
    karten,
    stichBonus: nullSpiel ? -1 : 0,
    ersterStichEntscheidet: nullSpiel,
    horizontWert: nullSpiel ? 0 : undefined,
  });
  loeser.schaetzer = SKAT_PARAMETER.schaetzer;
  loeserCache.set(key, loeser);
  return loeser;
}

function spielAus(spiel: AnsageSpiel): GameType {
  if (spiel === 'grand') return { kind: 'grand' };
  if (spiel === 'null') return { kind: 'null' };
  if (spiel === 'saechsisch') return { kind: 'saechsisch' };
  return { kind: 'suit', trump: spiel };
}

// ---------------------------------------------------------------------------
// Spielwert aus Sicht des Alleinspielers
// ---------------------------------------------------------------------------

interface Ansagen {
  readonly hand: boolean;
  readonly ouvert: boolean;
  readonly schneiderAngesagt: boolean;
  readonly schwarzAngesagt: boolean;
  readonly reizWert: number;
  /** Kontra/Re/Hirsch als Faktor. */
  readonly faktor: number;
}

/**
 * Punkte des Alleinspielers (Spiegel von `abrechnen` in scoring.ts). Nimmt die
 * Augen und Stiche des Alleinspielers am Ende und seine zwoelf Karten (fuer
 * die Spitzen).
 */
export function alleinspielerPunkte(
  gt: GameType,
  dAugen: number,
  dStiche: number,
  gegnerStiche: number,
  zwoelf: readonly Card[],
  a: Ansagen,
): number {
  if (gt.kind === 'null') {
    const wert =
      a.hand && a.ouvert
        ? NULL_WERTE.nullOuvertHand
        : a.ouvert
          ? NULL_WERTE.nullOuvert
          : a.hand
            ? NULL_WERTE.nullHand
            : NULL_WERTE.null;
    const gewonnen = dStiche === 0 && wert >= a.reizWert;
    return (gewonnen ? wert : -2 * wert) * a.faktor;
  }
  const gewannAugen = dAugen >= 61;
  const verliererAugen = gewannAugen ? 120 - dAugen : dAugen;
  const verliererStiche = gewannAugen ? gegnerStiche : dStiche;
  const schneider = verliererAugen <= 30;
  const schwarz = verliererStiche === 0;
  const spielwert = farbGrandWert(gt, {
    spitzenN: spitzen(zwoelf, gt, deck, false),
    hand: a.hand,
    schneider,
    schneiderAngesagt: a.schneiderAngesagt,
    schwarz,
    schwarzAngesagt: a.schwarzAngesagt,
    ouvert: a.ouvert,
  });
  const erfuellt =
    (!a.schneiderAngesagt || (gewannAugen && 120 - dAugen <= 30)) &&
    (!a.schwarzAngesagt || (gewannAugen && gegnerStiche === 0)) &&
    (!a.ouvert || (gewannAugen && gegnerStiche === 0));
  const grund = grundwert(gt);
  const ueberreizt = spielwert < a.reizWert;
  if (gewannAugen && erfuellt && !ueberreizt) return spielwert * a.faktor;
  const basis = ueberreizt ? Math.max(spielwert, Math.ceil(a.reizWert / grund) * grund) : spielwert;
  return -2 * basis * a.faktor;
}

// ---------------------------------------------------------------------------
// Eine Austeilung mit offenen Karten durchrechnen
// ---------------------------------------------------------------------------

/**
 * Rechnet ein Spiel ab dem laufenden Stich: Haende je Sitz (0–2), Skat (zaehlt
 * fuer den Alleinspieler), bisherige Stiche. Rueckgabe je Kandidat: Punkte des
 * Alleinspielers am Ende plus ein wenig Augen (siehe `augenGewicht`).
 */
function rechne(
  gt: GameType,
  declarer: number,
  haende: readonly (readonly number[])[],
  skat: readonly number[],
  vorher: { readonly dAugen: number; readonly dStiche: number; readonly gStiche: number },
  zwoelf: readonly Card[],
  anspieler: number,
  stich: readonly number[],
  kandidaten: readonly number[] | null,
  tiefe: number,
  a: Ansagen,
): Float64Array {
  const loeser = loeserFuer(gt);
  const team = [1, 1, 1];
  team[declarer] = 0;
  loeser.setzeWelt(haende, team, anspieler, stich);
  const rest = loeser.restStiche();
  // Ohne Kandidaten: nur der Wert der Lage (ein Eintrag).
  const werte = kandidaten ? loeser.bewerte(kandidaten, tiefe) : Float64Array.of(loeser.lageWert(tiefe));
  const anzahl = werte.length;
  const out = new Float64Array(anzahl);
  const skatAugen = skat.reduce((s, id) => s + augen(deck[id]!), 0);
  for (let i = 0; i < anzahl; i++) {
    if (gt.kind === 'null') {
      const dStiche = vorher.dStiche + Math.round(-werte[i]!);
      out[i] = alleinspielerPunkte(gt, 0, dStiche, 10 - dStiche, zwoelf, a);
      continue;
    }
    const dAugen = Math.max(0, Math.min(120, vorher.dAugen + skatAugen + werte[i]!));
    // Stiche kennt der Loeser nicht; Schwarz ist selten genug, um es aus den
    // Augen zu schaetzen: alle Augen heisst (fast immer) alle Stiche.
    const gStiche = dAugen >= 120 ? 0 : vorher.gStiche + (rest > 0 ? 1 : 0);
    const dStiche = dAugen <= 0 ? 0 : vorher.dStiche + 1;
    out[i] =
      alleinspielerPunkte(gt, Math.round(dAugen), dStiche, gStiche, zwoelf, a) +
      (SKAT_PARAMETER.augenGewicht * (dAugen - 60)) / 30;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Im Stich
// ---------------------------------------------------------------------------

export interface SkatEntscheidung {
  readonly karte: Card;
  readonly ansage: 'kontra' | 're' | null;
  readonly welten: number;
}

function keimFuer(view: PlayerView, ...mehr: (string | number)[]): number {
  return keimAus(
    view.seat,
    view.hand.map((c) => c.id).join(','),
    (view.alleStiche ?? []).length,
    view.trick.map((p) => p.card.id).join(','),
    ...mehr,
  );
}

/** Kartenwahl (und Kontra/Re) im Stich. Null: Faustregel. */
export function skatStichEntscheidung(
  view: PlayerView,
  vorzug: Card | null,
  budget: SuchBudget = aktuellesSuchBudget(),
): SkatEntscheidung | null {
  const gt = view.gameType;
  if (view.phase !== 'stich' || !gt || view.legal.length === 0) return null;
  if (gt.kind === 'ramsch' || gt.kind === 'saechsisch') return null;
  const declarer = view.declarer;
  if (declarer === null) return null;
  const stiche = view.alleStiche ?? [];
  const gelegt = [...stiche.flatMap((t) => t.played), ...view.trick];

  // Bekannt: eigene Hand, Gelegtes, eigener Skat, offene Hand beim Ouvert.
  const bekannt = new Set<number>();
  for (const c of view.hand) bekannt.add(c.id);
  for (const p of gelegt) bekannt.add(p.card.id);
  const meinSkat = view.seat === declarer ? (view.gedrueckt ?? []).map((c) => c.id) : [];
  for (const id of meinSkat) bekannt.add(id);
  const offen = view.ouvertHand && view.seat !== declarer ? view.ouvertHand.map((c) => c.id) : [];
  for (const id of offen) bekannt.add(id);
  if (bekannt.size !== view.hand.length + gelegt.length + meinSkat.length + offen.length) return null;
  for (const c of view.hand) if (deck[c.id]?.suit !== c.suit || deck[c.id]?.rank !== c.rank) return null;

  const unbekannt = deck.map((c) => c.id).filter((id) => !bekannt.has(id));
  // Plaetze 0–2 die Sitze, 3 der Skat.
  const skatUnbekannt = meinSkat.length === 0 ? 2 : 0;
  const kapazitaet = [0, 1, 2].map((s) =>
    s === view.seat || (offen.length > 0 && s === declarer) ? 0 : view.handCounts[s] ?? 0,
  );
  kapazitaet.push(skatUnbekannt);
  if (kapazitaet.reduce((a, b) => a + b, 0) !== unbekannt.length) return null;

  // Fehlfarben.
  const blank: Set<string>[] = [new Set(), new Set(), new Set()];
  for (const played of [...stiche.map((t) => t.played), view.trick]) {
    if (played.length === 0) continue;
    const lead = effectiveSuit(played[0]!.card, gt);
    for (const p of played.slice(1)) {
      if (effectiveSuit(p.card, gt) !== lead) blank[p.seat]!.add(lead);
    }
  }
  const erlaubt = unbekannt.map((id) => {
    const f = effectiveSuit(deck[id]!, gt);
    let m = 1 << 3;
    for (let s = 0; s < 3; s++) if (kapazitaet[s]! > 0 && !blank[s]!.has(f)) m |= 1 << s;
    return m;
  });

  const kandidaten = view.legal.map((c) => c.id);
  const vorzugIndex = vorzug ? kandidaten.indexOf(vorzug.id) : -1;
  const aktionen = view.aktionen ?? [];
  const kannKontra = aktionen.includes('kontra') && view.seat !== declarer;
  const kannRe = aktionen.includes('re') && view.seat === declarer;
  if (kandidaten.length === 1 && !kannKontra && !kannRe) {
    return { karte: view.legal[0]!, ansage: null, welten: 0 };
  }

  const vorher = { dAugen: 0, dStiche: 0, gStiche: 0 };
  for (const t of stiche) {
    if (t.winner === declarer) {
      vorher.dAugen += t.played.reduce((s, p) => s + augen(p.card), 0);
      vorher.dStiche++;
    } else vorher.gStiche++;
  }
  const declarerGelegt = gelegt.filter((p) => p.seat === declarer).map((p) => p.card);
  const rest = Math.ceil(
    ([0, 1, 2].reduce((s, x) => s + (view.handCounts[x] ?? 0), 0) + view.trick.length) / 3,
  );
  const tiefe =
    rest <= SKAT_PARAMETER.exaktAb ? 99 : gt.kind === 'null' ? SKAT_PARAMETER.nullTiefe : SKAT_PARAMETER.tiefe;
  const ansagen: Ansagen = {
    hand: view.handSpiel,
    ouvert: view.ouvert,
    schneiderAngesagt: view.schneiderAngesagt,
    schwarzAngesagt: view.schwarzAngesagt,
    reizWert: view.reizWert,
    faktor: (view.kontra ? 2 : 1) * (view.re ? 2 : 1) * (view.hirsch ? 2 : 1),
  };
  const vorzeichen = view.seat === declarer ? 1 : -1;
  const punkteProWelt: number[] = [];
  const haende: number[][] = [[], [], []];
  const aufgabe = { karten: unbekannt.length, kapazitaet, erlaubt };

  const stichprobe = (rng: Zufallsquelle): Float64Array | null => {
    const z = verteileKarten(aufgabe, rng);
    if (!z) return null;
    for (let s = 0; s < 3; s++) haende[s]!.length = 0;
    for (const c of view.hand) haende[view.seat]!.push(c.id);
    for (const id of offen) haende[declarer]!.push(id);
    const skat: number[] = [...meinSkat];
    unbekannt.forEach((id, k) => {
      if (z[k] === 3) skat.push(id);
      else haende[z[k]!]!.push(id);
    });
    const zwoelf = [...haende[declarer]!.map((id) => deck[id]!), ...declarerGelegt, ...skat.map((id) => deck[id]!)];
    const anspieler = view.trick.length > 0 ? view.trick[0]!.seat : view.seat;
    const w = rechne(
      gt,
      declarer,
      haende,
      skat,
      vorher,
      zwoelf,
      anspieler,
      view.trick.map((p) => p.card.id),
      kandidaten,
      tiefe,
      ansagen,
    );
    const out = new Float64Array(w.length);
    let bester = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < w.length; i++) {
      out[i] = vorzeichen * w[i]!;
      if (out[i]! > bester) bester = out[i]!;
    }
    punkteProWelt.push(vorzeichen * bester);
    return out;
  };

  const erg = pimcSuche(kandidaten.length, stichprobe, zufallAusKeim(keimFuer(view, 'stich')), budget, vorzugIndex);
  const karte = view.legal[erg.besterIndex]!;
  let ansage: 'kontra' | 're' | null = null;
  if ((kannKontra || kannRe) && punkteProWelt.length > 0) {
    const mittel = punkteProWelt.reduce((a, b) => a + b, 0) / punkteProWelt.length;
    if (kannKontra && mittel <= -SKAT_PARAMETER.kontraSchwelle) ansage = 'kontra';
    if (kannRe && mittel >= SKAT_PARAMETER.reSchwelle) ansage = 're';
  }
  return { karte, ansage, welten: erg.welten };
}

// ---------------------------------------------------------------------------
// Spiele bewerten: Reizen, Hand oder Skat, Druecken, Ansage
// ---------------------------------------------------------------------------

export interface SpielWahl {
  readonly spiel: AnsageSpiel;
  readonly hand: boolean;
  /** Bei Spielen mit Skat: welche zwei Karten gedrueckt werden (nur beim Druecken bekannt). */
  readonly druecken: readonly number[] | null;
  readonly mittel: number;
}

const FARB_SPIELE: readonly AnsageSpiel[] = ['C', 'S', 'H', 'D'];

/** Spielarten, die sich fuer ein Blatt ueberhaupt lohnen zu rechnen. */
function spielKandidaten(hand: readonly Card[]): AnsageSpiel[] {
  const buben = hand.filter(isJack).length;
  const out: AnsageSpiel[] = [];
  const laenge = (s: Suit) => buben + hand.filter((c) => !isJack(c) && c.suit === s).length;
  const farben = FARB_SPIELE.filter((s) => laenge(s as Suit) >= 4).sort(
    (a, b) => laenge(b as Suit) - laenge(a as Suit),
  );
  out.push(...farben.slice(0, 2));
  const asse = hand.filter((c) => c.rank === 'A').length;
  if (buben >= 3 || (buben >= 2 && asse >= 2) || (buben >= 1 && asse >= 3)) out.push('grand');
  if (nullTauglich(hand)) out.push('null');
  return out;
}

/** Null kommt in Frage, wenn keine Farbe nur aus hohen Karten besteht. */
function nullTauglich(hand: readonly Card[]): boolean {
  const NULL_RANG: Record<string, number> = { A: 7, K: 6, Q: 5, J: 4, T: 3, '9': 2, '8': 1, '7': 0 };
  let gefahr = 0;
  for (const s of SUITS) {
    const farbe = hand.filter((c) => c.suit === s).map((c) => NULL_RANG[c.rank]!).sort((a, b) => a - b);
    if (farbe.length === 0) continue;
    // Die niedrigste Karte der Farbe muss tief genug sein; je hoeher, desto
    // eher muss man einen Stich nehmen.
    if (farbe[0]! >= 3) gefahr += farbe[0]! - 2;
    // Luecken: zwischen eigenen Karten fehlen niedrigere, die der Gegner unterspielen kann.
    for (let i = 1; i < farbe.length; i++) if (farbe[i]! - farbe[i - 1]! > 2) gefahr += 1;
  }
  return gefahr <= 1;
}

/**
 * Welche zwei Karten druecken? Je Spielart eine Handvoll Kandidatenpaare —
 * alle 66 durchzurechnen waere zu teuer. Gute Druecker: viele Augen, die sonst
 * verloren gingen (blanke Zehnen, Koenige in kurzen Farben), und Karten, deren
 * Weggang eine Farbe frei macht. Truempfe und Asse bleiben (ausser im Null,
 * dort gehen gerade die hohen Karten).
 */
function drueckKandidaten(zwoelf: readonly Card[], gt: GameType): number[][] {
  if (gt.kind === 'null') {
    const NULL_RANG: Record<string, number> = { A: 7, K: 6, Q: 5, J: 4, T: 3, '9': 2, '8': 1, '7': 0 };
    const sortiert = [...zwoelf].sort((a, b) => NULL_RANG[b.rank]! - NULL_RANG[a.rank]!);
    const oben = sortiert.slice(0, 3);
    const paare: number[][] = [];
    for (let i = 0; i < oben.length; i++)
      for (let j = i + 1; j < oben.length; j++) paare.push([oben[i]!.id, oben[j]!.id]);
    return paare;
  }
  const fehl = zwoelf.filter((c) => !isTrump(c, gt));
  const proFarbe = (s: Suit) => fehl.filter((c) => c.suit === s).length;
  const hatAss = (s: Suit) => fehl.some((c) => c.suit === s && c.rank === 'A');
  const note = (c: Card): number => {
    if (c.rank === 'A') return -20;
    let n = augen(c);
    if (proFarbe(c.suit) <= 2) n += 6; // macht die Farbe frei bzw. ist blank
    if (c.rank === 'T' && !hatAss(c.suit)) n += 4; // blanke Zehn faellt sonst
    return n;
  };
  const gute = [...fehl].sort((a, b) => note(b) - note(a)).slice(0, 4);
  // Notfall: fast alles Trumpf — dann die schwaechsten Truempfe.
  if (gute.length < 2) {
    const schwach = [...zwoelf].sort((a, b) => trumpStrength(a, gt) - trumpStrength(b, gt));
    for (const c of schwach) if (gute.length < 2 && !gute.includes(c)) gute.push(c);
  }
  const paare: number[][] = [];
  for (let i = 0; i < gute.length; i++)
    for (let j = i + 1; j < gute.length; j++) paare.push([gute[i]!.id, gute[j]!.id]);
  return paare.slice(0, 4);
}

/** Beste Drueckung nach Faustregel (fuer die Bewertung beim Reizen). */
function drueckFaustregel(zwoelf: readonly Card[], gt: GameType): number[] {
  return drueckKandidaten(zwoelf, gt)[0]!;
}

/**
 * Bewertet Spielarten auf gezogenen Austeilungen.
 *
 * @param eigene  Eigene Karten (10 beim Reizen, 12 beim Druecken, 10 bei der Ansage).
 * @param skatBekannt Beim Ansagen nach dem Druecken: die gedrueckten Karten.
 * @param modus   'reizen': Skat unbekannt, je Spiel mit Skat (Faustregel-Druecken) und Hand.
 *                'druecken': zwoelf Karten, je Spiel mehrere Drueckungen.
 *                'ansage': zehn Karten, Skat bekannt (gedrueckt) oder Hand.
 */
export function bewerteSpiele(
  view: PlayerView,
  eigene: readonly Card[],
  modus: 'reizen' | 'druecken' | 'ansage',
  reizWert: number,
  budget: SuchBudget = aktuellesSuchBudget(),
): SpielWahl[] {
  const ich = view.seat;
  const vorhand = (view.dealer + 1) % 3;
  const andere = [0, 1, 2].filter((s) => s !== ich);
  const skatBekannt = modus === 'ansage' && !view.handSpiel ? (view.gedrueckt ?? []).map((c) => c.id) : [];
  const bekannt = new Set<number>([...eigene.map((c) => c.id), ...skatBekannt]);
  const unbekannt = deck.map((c) => c.id).filter((id) => !bekannt.has(id));
  const handSpiel = modus === 'ansage' && view.handSpiel;

  // Optionen: (Spiel, Hand?, Drueckung?)
  interface Option {
    readonly spiel: AnsageSpiel;
    readonly gt: GameType;
    readonly hand: boolean;
    readonly druecken: readonly number[] | null;
  }
  const optionen: Option[] = [];
  const zwoelfKandidaten = modus === 'druecken' ? eigene : eigene;
  for (const spiel of spielKandidaten(zwoelfKandidaten)) {
    const gt = spielAus(spiel);
    if (modus === 'reizen') {
      optionen.push({ spiel, gt, hand: false, druecken: null });
      optionen.push({ spiel, gt, hand: true, druecken: null });
    } else if (modus === 'druecken') {
      for (const paar of drueckKandidaten(eigene, gt)) optionen.push({ spiel, gt, hand: false, druecken: paar });
    } else {
      optionen.push({ spiel, gt, hand: handSpiel, druecken: null });
    }
  }
  // Bei der Ansage muss es irgendein Spiel geben — notfalls die laengste Farbe.
  if (optionen.length === 0 && modus !== 'reizen') {
    const buben = eigene.filter(isJack).length;
    const beste = [...SUITS].sort(
      (a, b) =>
        eigene.filter((c) => !isJack(c) && c.suit === b).length -
        eigene.filter((c) => !isJack(c) && c.suit === a).length,
    )[0]!;
    void buben;
    const gt = spielAus(beste);
    if (modus === 'druecken') {
      for (const paar of drueckKandidaten(eigene, gt)) optionen.push({ spiel: beste, gt, hand: false, druecken: paar });
    } else optionen.push({ spiel: beste, gt, hand: handSpiel, druecken: null });
  }
  if (optionen.length === 0) return [];

  const anderSitzKarten = 10;
  const stichprobe = (rng: Zufallsquelle): Float64Array => {
    const gemischt = mischeInPlace([...unbekannt], rng);
    const haendeBasis: number[][] = [[], [], []];
    haendeBasis[andere[0]!] = gemischt.slice(0, anderSitzKarten);
    haendeBasis[andere[1]!] = gemischt.slice(anderSitzKarten, 2 * anderSitzKarten);
    const weltSkat = gemischt.slice(2 * anderSitzKarten);
    const out = new Float64Array(optionen.length);
    optionen.forEach((o, i) => {
      let meine: number[];
      let skat: number[];
      if (modus === 'reizen') {
        if (o.hand) {
          meine = eigene.map((c) => c.id);
          skat = weltSkat;
        } else {
          const zwoelf = [...eigene, ...weltSkat.map((id) => deck[id]!)];
          const weg = drueckFaustregel(zwoelf, o.gt);
          meine = zwoelf.map((c) => c.id).filter((id) => !weg.includes(id));
          skat = weg;
        }
      } else if (modus === 'druecken') {
        meine = eigene.map((c) => c.id).filter((id) => !o.druecken!.includes(id));
        skat = [...o.druecken!];
      } else {
        meine = eigene.map((c) => c.id);
        skat = handSpiel ? weltSkat : skatBekannt;
      }
      const haende = [...haendeBasis];
      haende[ich] = meine;
      const zwoelf = [...meine, ...skat].map((id) => deck[id]!);
      // Bestes Spiel auf beiden Seiten ab dem ersten Anspiel der Vorhand —
      // eine Suche fuer die ganze Lage (`lageWert`), nicht eine je Anspielkarte.
      const ansagen: Ansagen = {
        hand: o.hand,
        ouvert: false,
        schneiderAngesagt: false,
        schwarzAngesagt: false,
        reizWert,
        faktor: 1,
      };
      out[i] = rechne(
        o.gt,
        ich,
        haende,
        skat,
        { dAugen: 0, dStiche: 0, gStiche: 0 },
        zwoelf,
        vorhand,
        [],
        null,
        o.gt.kind === 'null' ? SKAT_PARAMETER.nullTiefe : SKAT_PARAMETER.spielTiefe,
        ansagen,
      )[0]!;
    });
    return out;
  };

  const keim = keimAus('spiele', modus, ich, eigene.map((c) => c.id).join(','), reizWert);
  const erg = pimcSuche(optionen.length, stichprobe, zufallAusKeim(keim), {
    ...budget,
    minWelten: Math.min(budget.maxWelten, 16),
  });
  return optionen
    .map((o, i) => ({ spiel: o.spiel, hand: o.hand, druecken: o.druecken, mittel: erg.mittel[i]! }))
    .sort((a, b) => b.mittel - a.mittel);
}

/** Reizwert, den ein Spiel mit dieser Hand sicher traegt (Spitzen ohne Skat). */
export function reizwertVon(spiel: AnsageSpiel, hand: boolean, karten: readonly Card[]): number {
  if (spiel === 'null') return hand ? NULL_WERTE.nullHand : NULL_WERTE.null;
  const gt = spielAus(spiel);
  return grundwert(gt) * (spitzen(karten, gt, deck, false) + 1 + (hand ? 1 : 0));
}

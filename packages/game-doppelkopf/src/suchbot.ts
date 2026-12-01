/**
 * Der Such-Bot (Stufe „Genie" seit dem 29.11.2026).
 *
 * Die Faustregel-Stufen (bot.ts) spielen nach festen Regeln. Zwei Menschen,
 * die sich absprechen, fuehren sie vor — das war der Anlass. Dieser Bot
 * rechnet stattdessen:
 *
 * 1. Er zieht viele Kartenverteilungen, die zu allem passen, was am Tisch zu
 *    sehen war: gespielte Karten, wer nicht bedient hat, wer sich durch eine
 *    Kreuz-Dame oder eine Ansage als Re bzw. Kontra gezeigt hat, wer die
 *    Schweine haelt.
 * 2. Jede Verteilung rechnet er mit offenen Karten durch (Alpha-Beta aus
 *    `@brauweg/game-api`, gegen Ende exakt, vorher mit Schaetzung).
 * 3. Er legt die Karte mit dem besten mittleren Spielwert — nicht den meisten
 *    Augen: 121 statt 119 ist ein ganzes Spiel, 150 statt 148 fast nichts.
 *
 * Die Partei ergibt sich in jeder Verteilung aus den Kreuz-Damen. Der Bot
 * „weiss" also auf jedem gezogenen Tisch, wer sein Partner ist, und ueber
 * viele Tische gemittelt spielt er so, wie es die Unsicherheit verlangt:
 * Schmieren, wenn der Partner in fast allen Verteilungen der Partner ist,
 * nicht ins eigene Team stechen, Re/Kontra ansagen, wenn die simulierte
 * Gewinnchance es traegt.
 *
 * Er sieht weiterhin nur die PlayerView. Fremde Karten kennt er nie — er
 * raet sie, wie jeder gute Spieler am Tisch.
 *
 * Was er (noch) der Faustregel ueberlaesst: Vorbehalte (Solo, Hochzeit,
 * Armut), die Armut-Abgabe, Pflichtansagen und die ungeklaerte Hochzeit. Dort
 * ruft er die Genie-Faustregel des alten Bots (jetzt Stufe Experte).
 */

import {
  type StichKarte,
  type SuchBudget,
  StichLoeser,
  TRUMPF,
  aktuellesSuchBudget,
  keimAus,
  pimcSuche,
  verteileKarten,
  zufallAusKeim,
} from '@brauweg/game-api';

import { type Card, cardKey, cardValue, createDeck } from './cards.js';
import { type CardOrder, servingSuit } from './order.js';
import { resolveTrick } from './trick.js';
import type { PlayerView } from './round.js';
import type { PartyAction } from './party.js';
import { type AbsageLevel, type Announcements, mindestAugen } from './scoring.js';

/** Stellschrauben — offen, damit die Arena sie verstellen kann. */
export const SUCH_PARAMETER = {
  /** Ab so vielen Reststichen (laufender mitgezaehlt) wird exakt gerechnet. */
  exaktAb: 5,
  /**
   * Sonst: so viele Stiche nach dem laufenden, dann Schaetzung. Seit dem
   * 30.11.2026 null — mit dem Schaetzer `ausspielen` ist eine Stichprobe so
   * billig, dass in 300 ms ein Vielfaches davon passt (siehe `schaetzer`).
   */
  tiefe: 0,
  /** Augen zaehlen neben dem Spielwert ein wenig mit (je 30 Augen). */
  augenGewicht: 0.1,
  /** So viel Spielwert muss eine Ansage im Mittel bringen. */
  ansageVorsprung: 0.3,
  /** Mindest-Gewinnquote fuer Re/Kontra. */
  ansageQuote: 0.62,
  /** Absagen (keine 90 …) erlauben? */
  absagen: true,
  /** Mindest-Quote fuer eine Absage (die Absage selbst muss erreicht werden). */
  absageQuote: 0.8,
  /** Solo nur, wenn es im Mittel mehr bringt als das (Spielwert, Solist ×3). */
  soloSchwelle: 1.5,
  /** Unter so vielen Truempfen wird eine Solo-Art gar nicht erst gerechnet. */
  soloMinTruempfe: 7,
  /**
   * Suchtiefe fuer die Solo-Bewertung (Stiche nach dem ersten). Null seit dem
   * Schaetzer `ausspielen`: Mit Tiefe 1 brauchte eine Stichprobe ueber alle
   * Solo-Arten bis zu einer halben Sekunde, und die Vorbehaltsabfrage lief
   * bis 830 ms statt 300.
   */
  soloTiefe: 0,
  /** Solo ueber die Simulation waehlen (sonst Faustregel). */
  soloSuche: true,
  /**
   * So viele Augen ist ein Sonderpunkt (Fuchs, Doppelkopf, Karlchen) dem
   * Loeser wert. 0 schaltet die Sonderpunkte in der Rechnung ab.
   *
   * Vorgabe 0: Im A/B-Vergleich (30.11.2026, je ~140 Austeilungen, alle vier
   * Plaetze Such-Bots) brachte 15 gegen 0 +0,13 ± 0,18 und 0 gegen 15
   * +0,12 ± 0,18 Punkte je Runde — kein nachweisbarer Unterschied. Die
   * Rechnung bleibt eingebaut; wer sie einschaltet, misst vorher neu.
   */
  sonderGewicht: 0,
  /**
   * Schmier-Schluss: Wie plausibel ist ein gezogener Tisch, auf dem ein
   * Mitspieler zehn oder mehr Augen auf einen Stich gelegt hat, den ein
   * GEGNER von ihm hielt? Am Tisch schmiert man dem Partner — ein solcher
   * Tisch zaehlt nur mit diesem Gewicht. 1 schaltet den Schluss ab.
   */
  schmierGewicht: 1,
  /**
   * Schaetzung jenseits der Suchtiefe (siehe `StichLoeser.schaetzer`).
   *
   * `ausspielen` seit dem 30.11.2026. Gegen exakte Werte (Lagen mit sechs
   * Reststichen) liegt sie bei Tiefe 0 mit 13,5 Augen Streuung statt 22 (Macht),
   * und am Tisch (300 ms) schlug Tiefe 0 mit Ausspielen den vorherigen Genie
   * (Tiefe 1, Macht) im A/B um +1,18 ± 0,38 Punkte je Runde (136 Austeilungen).
   */
  schaetzer: 'ausspielen' as 'macht' | 'ausspielen',
};

const FARBE: Record<string, number> = { C: 0, S: 1, H: 2, D: 3 };

// ---------------------------------------------------------------------------
// Loeser je Kartenordnung (die Tabellen sind ein paar MB, also wiederverwenden)
// ---------------------------------------------------------------------------

interface Tisch {
  readonly deck: readonly Card[];
  readonly loeser: StichLoeser;
}

const tischCache = new Map<string, Tisch>();

function tischFuer(deckGroesse: number, order: CardOrder, zweiteDulle: boolean): Tisch | null {
  const variant = deckGroesse === 48 ? 'with9' : deckGroesse === 40 ? 'without9' : null;
  if (!variant) return null;
  const schluessel = `${variant}|${order.trumps.join(',')}|${zweiteDulle}`;
  const da = tischCache.get(schluessel);
  if (da) {
    // Zuletzt benutzt ans Ende (einfaches LRU).
    tischCache.delete(schluessel);
    tischCache.set(schluessel, da);
    return da;
  }
  const deck = createDeck(variant);
  const typen = new Map<string, number>();
  const karten: StichKarte[] = deck.map((c) => {
    const key = cardKey(c);
    if (!typen.has(key)) typen.set(key, typen.size);
    const t = order.trumps.indexOf(key);
    if (t >= 0) {
      const anteil = (order.trumps.length - t) / order.trumps.length;
      return {
        farbe: TRUMPF,
        staerke: 100 + order.trumps.length - t,
        wert: cardValue(c),
        typ: typen.get(key)!,
        zweiteSticht: zweiteDulle && key === 'HT',
        macht: 1 + 3 * anteil * anteil,
      };
    }
    const reihe = order.fehl[c.suit];
    const f = reihe.indexOf(key);
    return {
      farbe: FARBE[c.suit]!,
      staerke: reihe.length - f,
      wert: cardValue(c),
      typ: typen.get(key)!,
      macht: f === 0 ? 0.8 : f === 1 ? 0.3 : 0.1,
    };
  });
  const tisch = { deck, loeser: new StichLoeser({ spieler: 4, karten }) };
  tischCache.set(schluessel, tisch);
  if (tischCache.size > 6) tischCache.delete(tischCache.keys().next().value!);
  return tisch;
}

// ---------------------------------------------------------------------------
// Spielwert — dieselbe Leiter wie scoring.ts, nur aus einer Augenzahl
// ---------------------------------------------------------------------------

/** Mindestaugen beider Parteien (Spiegel von `requiredPoints` in scoring.ts). */
function benoetigt(ann: Announcements): { re: number; kontra: number } {
  const reEigen = mindestAugen('re', ann.reAbsage);
  const koEigen = mindestAugen('kontra', ann.kontraAbsage);
  const re = ann.reAbsage > 0 ? reEigen : ann.kontraAbsage > 0 ? 240 - koEigen + 1 : 121;
  const kontra = ann.kontraAbsage > 0 ? koEigen : ann.reAbsage > 0 ? 240 - reEigen + 1 : 120;
  return { re, kontra };
}

/**
 * Punkte fuer MEINEN Sitz bei dieser Re-Augenzahl. Sonderpunkte (Fuchs,
 * Doppelkopf, Karlchen), Feigling und Bock bleiben aussen vor — Bock ist ein
 * fester Faktor und aendert keine Entscheidung.
 */
export function sitzWert(
  reAugen: number,
  ann: Announcements,
  ichRe: boolean,
  solist: boolean,
): number {
  const req = benoetigt(ann);
  const reOk = reAugen >= req.re;
  const koOk = 240 - reAugen >= req.kontra;
  const sieger = reOk && !koOk ? 're' : koOk && !reOk ? 'kontra' : null;
  if (sieger === null) return 0;
  const verlierer = sieger === 're' ? 240 - reAugen : reAugen;
  let wert = sieger === 'kontra' ? 2 : 1;
  if (verlierer < 90) wert++;
  if (verlierer < 60) wert++;
  if (verlierer < 30) wert++;
  if (verlierer === 0) wert++;
  wert += ann.reAbsage + ann.kontraAbsage;
  if (ann.re) wert *= 2;
  if (ann.kontra) wert *= 2;
  const vorzeichen = (sieger === 're') === ichRe ? 1 : -1;
  return vorzeichen * wert * (solist ? 3 : 1);
}

// ---------------------------------------------------------------------------
// Was am Tisch zu sehen war
// ---------------------------------------------------------------------------

interface Lage {
  readonly tisch: Tisch;
  /** Sitze in Spielreihenfolge. */
  readonly sitze: readonly number[];
  readonly ich: number;
  /** Unbekannte Karten (Deck-Ids). */
  readonly unbekannt: readonly number[];
  readonly kapazitaet: readonly number[];
  readonly erlaubt: readonly number[];
  /** Spieler (Index), die mindestens eine der Karten halten muessen. */
  readonly mussHalten: readonly { spieler: number; karten: readonly number[] }[];
  /** Kartenpaare, die beim selben Spieler liegen (Schweine). */
  readonly paare: readonly { karten: readonly number[]; spieler: number | null }[];
  /** Unbekannte Kreuz-Damen, die nicht beide bei einem Spieler liegen duerfen. */
  readonly kreuzDamen: readonly number[];
  /** Partei je Spieler, falls oeffentlich fest (true = Re); sonst null. */
  readonly reFest: readonly boolean[] | null;
  /** Spieler, die schon eine Kreuz-Dame gelegt haben. */
  readonly kreuzDameGelegt: readonly boolean[];
  readonly vergangen: readonly {
    gewinner: number;
    augen: number;
    /** Karten (Deck-Ids) und Spieler (Index) in Legereihenfolge. */
    karten: readonly number[];
    spieler: readonly number[];
  }[];
  readonly anspieler: number;
  readonly stich: readonly number[];
  /**
   * Beobachtetes Schmieren: Spieler `geber` legte zehn oder mehr Augen auf
   * einen Stich, den in dem Moment `halter` hielt (und den er damit nicht
   * selbst an sich zog).
   */
  readonly schmiere: readonly { geber: number; halter: number }[];
}

function lageAus(view: PlayerView): Lage | null {
  const sitze = Object.keys(view.handCounts ?? {})
    .map(Number)
    .sort((a, b) => a - b);
  if (sitze.length !== 4) return null;
  const ich = sitze.indexOf(view.seat);
  if (ich < 0) return null;
  const idx = (s: number) => sitze.indexOf(s);

  const stiche = view.alleStiche ?? [];
  const gelegt: { card: Card; seat: number }[] = [
    ...stiche.flatMap((t) => t.played),
    ...view.currentTrick,
  ];
  const deckGroesse =
    gelegt.length + sitze.reduce((s, x) => s + (view.handCounts[x] ?? 0), 0);
  const tisch = tischFuer(deckGroesse, view.order, view.secondDulleBeatsFirst);
  if (!tisch) return null;

  // Ids muessen zum Deck passen — sonst rechnet der Bot mit falschen Karten.
  const bekannt = new Set<number>();
  for (const c of [...view.hand, ...gelegt.map((p) => p.card)]) {
    const d = tisch.deck[c.id];
    if (!d || d.suit !== c.suit || d.rank !== c.rank || bekannt.has(c.id)) return null;
    bekannt.add(c.id);
  }
  const unbekannt = tisch.deck.map((c) => c.id).filter((id) => !bekannt.has(id));
  const kapazitaet = sitze.map((s, i) => (i === ich ? 0 : view.handCounts[s] ?? 0));
  if (kapazitaet.reduce((a, b) => a + b, 0) !== unbekannt.length) return null;

  // Fehlfarben: wer eine Bedienfarbe nicht bedient hat, hat sie nicht mehr.
  const blank: Set<string>[] = sitze.map(() => new Set());
  const stichListe = [...stiche.map((t) => t.played), view.currentTrick];
  for (const played of stichListe) {
    if (played.length === 0) continue;
    const lead = servingSuit(played[0]!.card, view.order);
    for (const p of played.slice(1)) {
      if (servingSuit(p.card, view.order) !== lead) blank[idx(p.seat)]!.add(lead);
    }
  }

  const alleAndern = sitze.reduce((m, _s, i) => (i === ich ? m : m | (1 << i)), 0);
  const erlaubt = unbekannt.map((id) => {
    const lead = servingSuit(tisch.deck[id]!, view.order);
    let m = alleAndern;
    blank.forEach((b, i) => {
      if (b.has(lead)) m &= ~(1 << i);
    });
    return m;
  });

  const kreuzDameGelegt = sitze.map((s) =>
    gelegt.some((p) => p.seat === s && p.card.suit === 'C' && p.card.rank === 'Q'),
  );
  const kreuzDamen = unbekannt.filter((id) => cardKey(tisch.deck[id]!) === 'CQ');
  const mussHalten: { spieler: number; karten: readonly number[] }[] = [];
  let reFest: boolean[] | null = null;
  const art = view.gameType?.kind ?? 'normal';

  if (art === 'normal') {
    // Wer Re/Kontra gesagt hat (oder eine Kreuz-Dame gelegt), ist bekannt.
    for (const [s, partei] of Object.entries(view.knownParties ?? {})) {
      const i = idx(Number(s));
      if (i < 0 || i === ich) continue;
      if (partei === 'kontra') {
        unbekannt.forEach((id, k) => {
          if (cardKey(tisch.deck[id]!) === 'CQ') erlaubt[k] = erlaubt[k]! & ~(1 << i);
        });
      } else if (!kreuzDameGelegt[i]) {
        mussHalten.push({ spieler: i, karten: kreuzDamen });
      }
    }
  } else if (art === 'hochzeit') {
    // Ungeklaert: die Partei haengt am naechsten Stich — das rechnet der Bot
    // nicht nach, dort spielt die Faustregel.
    const bekannteSitze = Object.keys(view.knownParties ?? {}).length;
    if (bekannteSitze < 4) return null;
    reFest = sitze.map((s) => view.knownParties[s] === 're');
  } else {
    // Solo und Armut: die Parteien liegen offen (Armut: Re = Arme + Partner).
    reFest = sitze.map((s) =>
      s === view.seat ? view.myParty === 're' : view.knownParties?.[s] === 're',
    );
    if (art === 'solo' && !reFest.some(Boolean)) return null;
  }

  // Schweine (und Superschwein): beide Exemplare beim selben Spieler.
  const paare: { karten: readonly number[]; spieler: number | null }[] = [];
  const cqRang = view.order.trumps.indexOf('CQ');
  for (const key of ['DA', 'D9', 'DK']) {
    const r = view.order.trumps.indexOf(key);
    if (r < 0 || cqRang < 0 || r > cqRang) continue;
    if (art !== 'normal' && art !== 'hochzeit' && art !== 'armut') continue;
    const offen = unbekannt.filter((id) => cardKey(tisch.deck[id]!) === key);
    if (offen.length === 0) continue;
    const geleger = gelegt.find((p) => cardKey(p.card) === key)?.seat;
    if (view.hand.some((c) => cardKey(c) === key)) continue; // ich habe sie
    let spieler: number | null = geleger !== undefined ? idx(geleger) : null;
    const halter = (view.schweineSeats ?? [])[0];
    if (key === 'DA' && halter !== undefined) spieler = idx(halter);
    paare.push({ karten: offen, spieler });
  }

  const anspieler = view.currentTrick.length > 0 ? idx(view.currentTrick[0]!.seat) : ich;

  // Schmier-Hinweise aus allen Stichen (auch dem laufenden).
  const schmiere: { geber: number; halter: number }[] = [];
  const opts = { secondDulleBeatsFirst: view.secondDulleBeatsFirst };
  for (const played of stichListe) {
    for (let i = 1; i < played.length; i++) {
      const p = played[i]!;
      if (p.seat === view.seat || cardValue(p.card) < 10) continue;
      const vorher = resolveTrick(played.slice(0, i), view.order, opts);
      const nachher = resolveTrick(played.slice(0, i + 1), view.order, opts);
      if (nachher.winnerSeat === p.seat) continue; // gestochen, nicht geschmiert
      schmiere.push({ geber: idx(p.seat), halter: idx(vorher.winnerSeat) });
    }
  }

  return {
    tisch,
    sitze,
    ich,
    unbekannt,
    kapazitaet,
    erlaubt,
    mussHalten,
    paare,
    kreuzDamen: art === 'normal' ? kreuzDamen : [],
    reFest,
    kreuzDameGelegt,
    vergangen: stiche.map((t) => ({
      gewinner: idx(t.winnerSeat),
      augen: t.played.reduce((s, p) => s + cardValue(p.card), 0),
      karten: t.played.map((p) => p.card.id),
      spieler: t.played.map((p) => idx(p.seat)),
    })),
    anspieler,
    stich: view.currentTrick.map((p) => p.card.id),
    schmiere,
  };
}

// ---------------------------------------------------------------------------
// Entscheidung
// ---------------------------------------------------------------------------

export interface SuchEntscheidung {
  readonly karte: Card;
  /** Ansage, die VOR der Karte gemacht werden soll, sonst null. */
  readonly ansage: AbsageLevel | null;
  readonly welten: number;
  readonly mittel: readonly number[];
  readonly kandidaten: readonly Card[];
}

/**
 * Rechnet den Zug. Null, wenn die Lage nicht nachzubilden ist (dann
 * entscheidet die Faustregel).
 *
 * @param vorzug Karte der Faustregel — sie gewinnt bei Gleichstand.
 */
export function suchEntscheidung(
  view: PlayerView,
  vorzug: Card | null,
  budget: SuchBudget = aktuellesSuchBudget(),
): SuchEntscheidung | null {
  if (view.phase !== 'playing' || view.legal.length === 0) return null;
  const lage = lageAus(view);
  if (!lage) return null;

  // Kandidaten: je Kartensorte ein Exemplar.
  const kandidaten: Card[] = [];
  for (const c of view.legal) {
    if (!kandidaten.some((k) => cardKey(k) === cardKey(c))) kandidaten.push(c);
  }
  const vorzugIndex = vorzug
    ? kandidaten.findIndex((k) => cardKey(k) === cardKey(vorzug))
    : -1;

  const ann = view.announcements;
  const ansageStufe = naechsteAnsage(view);
  if (kandidaten.length === 1 && ansageStufe === null) {
    return { karte: kandidaten[0]!, ansage: null, welten: 0, mittel: [0], kandidaten };
  }

  const { tisch, sitze, ich } = lage;
  const solo = view.gameType?.kind === 'solo';
  const ichRe = view.myParty === 're';
  const ids = kandidaten.map((c) => c.id);
  const kartenProSpieler = sitze.map((s) => view.handCounts[s] ?? 0);
  const rest = Math.ceil(
    (kartenProSpieler.reduce((a, b) => a + b, 0) + view.currentTrick.length) / 4,
  );
  const tiefe = rest <= SUCH_PARAMETER.exaktAb ? 99 : SUCH_PARAMETER.tiefe;
  const meineAugenProWelt: Float64Array[] = [];
  const gewichteProWelt: number[] = [];
  const haende: number[][] = sitze.map(() => []);
  const team: number[] = [0, 0, 0, 0];
  const reListe: boolean[] = [false, false, false, false];

  const pruefe = (z: Int8Array): boolean => {
    for (const m of lage.mussHalten) {
      if (!m.karten.some((id) => z[lage.unbekannt.indexOf(id)] === m.spieler)) return false;
    }
    for (const p of lage.paare) {
      const halter = p.karten.map((id) => z[lage.unbekannt.indexOf(id)]);
      if (halter.some((h) => h !== halter[0])) return false;
      if (p.spieler !== null && halter[0] !== p.spieler) return false;
    }
    if (lage.kreuzDamen.length === 2) {
      const a = z[lage.unbekannt.indexOf(lage.kreuzDamen[0]!)];
      const b = z[lage.unbekannt.indexOf(lage.kreuzDamen[1]!)];
      if (a === b) return false;
    }
    return true;
  };
  const aufgabe = {
    karten: lage.unbekannt.length,
    kapazitaet: lage.kapazitaet,
    erlaubt: lage.erlaubt,
    pruefe,
  };
  const locker = { ...aufgabe, pruefe: undefined };

  // Sonderpunkte: als Zusatzwertung je Stich in den Loeser (Fuchs schuetzen
  // und fangen, fette Stiche, Karlchen). Ein Sonderpunkt ist ein ganzer
  // Spielpunkt; dem Loeser ist er `sonderGewicht` Augen wert.
  const sonder = sonderWertung(view, tisch.deck);
  tisch.loeser.stichExtra = sonder;
  tisch.loeser.schaetzer = SUCH_PARAMETER.schaetzer;
  const sonderTeam = new Int8Array(4);

  const stichprobe = (rng: () => number): { werte: Float64Array; gewicht: number } | null => {
    const z = verteileKarten(aufgabe, rng) ?? verteileKarten(locker, rng);
    if (!z) return null;
    for (let i = 0; i < 4; i++) haende[i]!.length = 0;
    for (const c of view.hand) haende[ich]!.push(c.id);
    lage.unbekannt.forEach((id, k) => haende[z[k]!]!.push(id));

    // Parteien dieser Verteilung.
    if (lage.reFest) {
      for (let i = 0; i < 4; i++) reListe[i] = lage.reFest[i]!;
    } else {
      for (let i = 0; i < 4; i++) {
        reListe[i] =
          lage.kreuzDameGelegt[i]! ||
          haende[i]!.some((id) => cardKey(tisch.deck[id]!) === 'CQ');
      }
    }
    const reAnzahl = reListe.filter(Boolean).length;
    const alleinRe = reAnzahl === 1;
    for (let i = 0; i < 4; i++) team[i] = reListe[i] === reListe[ich] ? 0 : 1;

    let vergangen = 0;
    for (let i = 0; i < 4; i++) sonderTeam[i] = team[i]!;
    for (const v of lage.vergangen) {
      if (team[v.gewinner] === 0) vergangen += v.augen;
      if (sonder) vergangen += sonderFuerStich(sonder, v.karten, v.spieler, v.gewinner, sonderTeam, false);
    }

    tisch.loeser.setzeWelt(haende, team, lage.anspieler, lage.stich);
    const werte = tisch.loeser.bewerte(ids, tiefe);
    const meinRe = reListe[ich]!;
    const ichSolist = (solo || alleinRe) && meinRe;
    const augen = new Float64Array(ids.length);
    const nutzen = new Float64Array(ids.length);
    for (let i = 0; i < ids.length; i++) {
      const meine = vergangen + werte[i]!;
      augen[i] = meine;
      const reAugen = meinRe ? meine : 240 - meine;
      nutzen[i] =
        sitzWert(reAugen, ann, meinRe, ichSolist) +
        (SUCH_PARAMETER.augenGewicht * (meine - 120) * (ichSolist ? 3 : 1)) / 30;
    }
    meineAugenProWelt.push(augen);
    // Plausibilitaet dieses Tisches: Jedes Schmieren auf einen Gegner macht
    // ihn unwahrscheinlicher (siehe `schmierGewicht`).
    let gewicht = 1;
    const alpha = SUCH_PARAMETER.schmierGewicht;
    if (alpha < 1) {
      for (const h of lage.schmiere) if (team[h.geber] !== team[h.halter]) gewicht *= alpha;
    }
    gewichteProWelt.push(gewicht);
    return { werte: nutzen, gewicht };
  };

  const keim = keimAus(
    view.seat,
    view.hand.map((c) => c.id).join(','),
    (view.alleStiche ?? []).length,
    view.currentTrick.map((p) => p.card.id).join(','),
    view.ansagen?.length ?? 0,
  );
  const erg = pimcSuche(kandidaten.length, stichprobe, zufallAusKeim(keim), budget, vorzugIndex);
  tisch.loeser.stichExtra = null;
  const karte = kandidaten[erg.besterIndex]!;

  let ansage: AbsageLevel | null = null;
  if (ansageStufe !== null && meineAugenProWelt.length > 0) {
    ansage = lohntAnsage(meineAugenProWelt, gewichteProWelt, erg.besterIndex, ansageStufe, ann, ichRe, solo)
      ? ansageStufe
      : null;
  }
  return { karte, ansage, welten: erg.welten, mittel: erg.mittel, kandidaten };
}

/** Naechste Ansage, die der Bot ueberhaupt in Betracht zieht. */
function naechsteAnsage(view: PlayerView): AbsageLevel | null {
  // Solange eine Pflichtansage die freiwillige hochheben koennte, wartet er
  // (siehe `pflichtansageDroht` in round.ts).
  if (view.pflichtansageDroht) return null;
  const opts = view.announceOptions ?? [];
  if (opts.length === 0) return null;
  const stufe = opts[0]!;
  if (stufe > 0 && !SUCH_PARAMETER.absagen) return null;
  return stufe;
}

/**
 * Lohnt die Ansage? Verglichen wird der mittlere Spielwert mit und ohne sie
 * ueber dieselben Verteilungen — bei gewaehlter Karte und bestem Spiel danach.
 */
function lohntAnsage(
  augenProWelt: readonly Float64Array[],
  gewichte: readonly number[],
  zug: number,
  stufe: AbsageLevel,
  ann: Announcements,
  ichRe: boolean,
  solo: boolean,
): boolean {
  const mit: Announcements =
    stufe === 0
      ? { ...ann, re: ann.re || ichRe, kontra: ann.kontra || !ichRe }
      : ichRe
        ? { ...ann, reAbsage: stufe }
        : { ...ann, kontraAbsage: stufe };
  const ziel = mindestAugen(ichRe ? 're' : 'kontra', stufe);
  let ohneSumme = 0;
  let mitSumme = 0;
  let erreicht = 0;
  let n = 0;
  augenProWelt.forEach((w, i) => {
    const g = gewichte[i] ?? 1;
    const meine = w[zug]!;
    const reAugen = ichRe ? meine : 240 - meine;
    const solist = solo && ichRe;
    ohneSumme += g * sitzWert(reAugen, ann, ichRe, solist);
    mitSumme += g * sitzWert(reAugen, mit, ichRe, solist);
    if (meine >= ziel) erreicht += g;
    n += g;
  });
  if (n <= 0) return false;
  const quote = erreicht / n;
  const noetig = stufe === 0 ? SUCH_PARAMETER.ansageQuote : SUCH_PARAMETER.absageQuote;
  return quote >= noetig && (mitSumme - ohneSumme) / n >= SUCH_PARAMETER.ansageVorsprung;
}

/**
 * Aktion des Such-Bots, wenn er im Spiel am Zug ist. Null heisst: Hier
 * entscheidet die Faustregel.
 */
export function suchAktion(
  view: PlayerView,
  vorzug: Card | null,
  budget?: SuchBudget,
): PartyAction | null {
  if (view.phase !== 'playing' || !view.isMyTurn || view.pendingPflichtansage) return null;
  const e = suchEntscheidung(view, vorzug, budget);
  if (!e) return null;
  if (e.ansage !== null) return { type: 'announce', seat: view.seat, level: e.ansage };
  return { type: 'playCard', seat: view.seat, cardId: e.karte.id };
}

// ---------------------------------------------------------------------------
// Solo-Wahl
// ---------------------------------------------------------------------------

/**
 * Welches Solo, und ueberhaupt eins? Rechnet jede in Frage kommende
 * Solo-Art auf denselben gezogenen Tischen durch: der Bot allein gegen drei,
 * er spielt aus (Regel „Solo kommt raus", Vorgabe), bestes Spiel auf beiden
 * Seiten. Verglichen wird der mittlere Spielwert gegen `soloSchwelle` — das
 * steht fuer „lieber normal spielen".
 *
 * Vorgefiltert wird nach Trumpfzahl: Unter sieben Truempfen ist ein Solo
 * aussichtslos, und jede Solo-Art kostet Rechenzeit, die dann den
 * aussichtsreichen fehlt. Fleischlos (ohne Truempfe) zaehlt nach Assen.
 *
 * @param pflicht Vorfuehrung: ein Solo MUSS gewaehlt werden.
 */
export function suchSolo(
  view: PlayerView,
  pflicht: boolean,
  budget: SuchBudget = aktuellesSuchBudget(),
): (typeof view.soloOptions)[number] | null {
  const opts = (view.soloOptions ?? []).filter((o) => view.soloVorschau?.[o]);
  const hand = view.hand ?? [];
  if (opts.length === 0 || hand.length === 0) return null;
  const deckGroesse = hand.length * 4;

  const kandidaten = opts.filter((o) => {
    const order = view.soloVorschau[o]!;
    const keys = hand.map(cardKey);
    if (order.trumps.length === 0) {
      return hand.filter((c) => c.rank === 'A').length >= 3;
    }
    return keys.filter((k) => order.trumps.includes(k)).length >= SUCH_PARAMETER.soloMinTruempfe;
  });
  if (kandidaten.length === 0) return null;

  const tische = kandidaten.map((o) => tischFuer(deckGroesse, view.soloVorschau[o]!, view.secondDulleBeatsFirst));
  if (tische.some((t) => !t)) return null;
  const deck = tische[0]!.deck;
  const meine = new Set(hand.map((c) => c.id));
  if (hand.some((c) => deck[c.id]?.suit !== c.suit || deck[c.id]?.rank !== c.rank)) return null;
  const unbekannt = deck.map((c) => c.id).filter((id) => !meine.has(id));
  const proSpieler = hand.length;
  const haende: number[][] = [[], [], [], []];
  const team = [0, 1, 1, 1];
  const meineIds = hand.map((c) => c.id);

  const stichprobe = (rng: () => number): Float64Array => {
    const gemischt = [...unbekannt];
    for (let i = gemischt.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [gemischt[i], gemischt[j]] = [gemischt[j]!, gemischt[i]!];
    }
    haende[0] = meineIds;
    for (let p = 1; p < 4; p++) haende[p] = gemischt.slice((p - 1) * proSpieler, p * proSpieler);
    const out = new Float64Array(kandidaten.length);
    kandidaten.forEach((_o, i) => {
      const loeser = tische[i]!.loeser;
      loeser.stichExtra = null;
      loeser.schaetzer = SUCH_PARAMETER.schaetzer;
      loeser.setzeWelt(haende, team, 0, []);
      // Bestes Spiel auf beiden Seiten ab dem eigenen Anspiel: eine Suche
      // fuer die ganze Lage, nicht eine je Anspielkarte.
      const best = loeser.lageWert(SUCH_PARAMETER.soloTiefe);
      out[i] = sitzWert(best, NOCH_NICHTS, true, true) + (SUCH_PARAMETER.augenGewicht * (best - 120) * 3) / 30;
    });
    return out;
  };
  const keim = keimAus('solo', view.seat, meineIds.join(','));
  const erg = pimcSuche(kandidaten.length, stichprobe, zufallAusKeim(keim), {
    ...budget,
    minWelten: Math.min(budget.maxWelten, 12),
  });
  const besterWert = erg.mittel[erg.besterIndex] ?? Number.NEGATIVE_INFINITY;
  if (!pflicht && besterWert < SUCH_PARAMETER.soloSchwelle) return null;
  return kandidaten[erg.besterIndex]!;
}

const NOCH_NICHTS: Announcements = { re: false, kontra: false, reAbsage: 0, kontraAbsage: 0 };

// ---------------------------------------------------------------------------
// Sonderpunkte
// ---------------------------------------------------------------------------

type StichExtra = NonNullable<StichLoeser['stichExtra']>;

/**
 * Zusatzwertung fuer den Loeser — Spiegel von `collectSpecials` in
 * scoring.ts, soweit es um einzelne Stiche geht: Fuchs gefangen, Doppelkopf
 * (40 Augen und mehr), Karlchen und Charlie gefangen im letzten Stich.
 * Herzdurchlauf bleibt aussen vor (selten, und nicht zu beeinflussen).
 * Null, wenn am Tisch nichts davon zaehlt oder das Gewicht 0 ist.
 */
function sonderWertung(view: PlayerView, deck: readonly Card[]): StichExtra | null {
  const sp = view.sonderpunkte;
  const gewicht = SUCH_PARAMETER.sonderGewicht;
  if (!sp || gewicht <= 0) return null;
  if (view.gameType?.kind === 'solo' && !sp.imSolo) return null;
  if (!sp.fuchs && !sp.doppelkopf && !sp.karlchen && !sp.charlie) return null;
  const fuchsTrumpf = view.order.trumps.includes('DA');
  const fuchs = deck.map((c) => sp.fuchs && fuchsTrumpf && c.suit === 'D' && c.rank === 'A');
  const charlie = deck.map((c) => c.suit === 'C' && c.rank === 'J');
  const wert = deck.map((c) => cardValue(c));
  return (karten, basis, anspieler, gewinner, team, letzter) => {
    const tw = team[gewinner]!;
    let zahl = 0;
    let augen = 0;
    for (let i = 0; i < 4; i++) {
      const c = karten[basis + i]!;
      augen += wert[c]!;
      const fremd = team[(anspieler + i) % 4] !== tw;
      if (fuchs[c] && fremd) zahl++;
      if (sp.charlie && letzter && charlie[c] && fremd) zahl++;
    }
    if (sp.doppelkopf && augen >= 40) zahl++;
    if (sp.karlchen && letzter && charlie[karten[basis + ((gewinner - anspieler + 4) % 4)]!]) zahl++;
    return (tw === 0 ? zahl : -zahl) * gewicht;
  };
}

/** Dieselbe Wertung fuer einen schon gespielten Stich (Karten und Spieler). */
function sonderFuerStich(
  sonder: StichExtra,
  karten: readonly number[],
  spieler: readonly number[],
  gewinner: number,
  team: Int8Array,
  letzter: boolean,
): number {
  const puffer = Int16Array.from(karten);
  return sonder(puffer, 0, spieler[0]!, gewinner, team, letzter);
}

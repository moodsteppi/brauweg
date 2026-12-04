/**
 * Ansage ueber die Simulation (seit dem 30.11.2026).
 *
 * Die Faustregel (bot.ts) schaetzt ihre Stiche aus festen Erfahrungswerten je
 * Karte. Das ist der schwaechste Teil ihres Spiels: Ob eine Dreizehn einen
 * Stich bringt, haengt an den anderen Haenden, an Trumpf und Sitzposition —
 * genau das, was eine feste Zahl nicht weiss.
 *
 * Dieser Bot zieht deshalb Verteilungen der unbekannten Karten auf die
 * Mitspieler und spielt die Runde fuer jede in Frage kommende Ansage mit der
 * echten Engine durch: die Mitspieler sagen nach Faustregel an, alle spielen
 * nach Faustregel (auch er selbst, aber mit seiner Ansage im Kopf). Er nimmt
 * die Ansage mit dem besten mittleren Rundenwert.
 *
 * Zauberer ist kein Zwei-Parteien-Spiel — jeder will seine eigene Zahl
 * treffen —, deshalb passt der Alpha-Beta-Loeser aus `@brauweg/game-api` hier
 * nicht. Aus dem Kern kommen Zufall, Verteilung und die PIMC-Schleife; die
 * Bewertung einer Stichprobe ist ein Durchspielen mit der Faustregel
 * (Monte-Carlo mit Determinisierung).
 *
 * Seit die Sicht alle Stiche fuehrt (`alleStiche`), waehlt er auch die Karte
 * so: siehe `suchKarte` weiter unten.
 */

import {
  type SuchBudget,
  type Zufallsquelle,
  aktuellesSuchBudget,
  keimAus,
  mischeInPlace,
  pimcSuche,
  verteileKarten,
  zufallAusKeim,
} from '@brauweg/game-api';

import { type Card, createDeck } from './cards.js';
import { DEFAULT_RULESET, type RuleSet } from './ruleset.js';
import { type RoundAction, type RoundState, apply } from './round.js';
import { type PlayerView, viewFor } from './view.js';

const deck = createDeck();

export const WIZARD_PARAMETER = {
  /** Ansagen bis so weit um die Faustregel-Schaetzung herum pruefen. */
  spanne: 2,
  /** Karten ueber die Simulation waehlen (sonst Faustregel). */
  kartenSuche: true,
};

/**
 * Rechnet die Ansage. Null: die Faustregel entscheidet (blinde Runde,
 * Zuschauer, nicht am Zug).
 *
 * @param faustregel Ansage- und Spielregel der Faustregel-Stufe.
 * @param vorzug     Ansage der Faustregel — gewinnt bei Gleichstand.
 */
export function suchAnsage(
  view: PlayerView,
  faustregel: (view: PlayerView) => RoundAction | null,
  vorzug: number,
  budget: SuchBudget = aktuellesSuchBudget(),
): number | null {
  const ich = view.seat;
  if (ich === null || view.phase !== 'bidding' || !view.isMyTurn || view.blind) return null;
  const erlaubt = view.legalBids;
  if (erlaubt.length === 0) return null;
  const kandidaten = erlaubt.filter((b) => Math.abs(b - vorzug) <= WIZARD_PARAMETER.spanne);
  if (kandidaten.length <= 1) return kandidaten[0] ?? null;

  const bekannt = new Set<number>(view.hand.map((c) => c.id));
  if (view.upcard) bekannt.add(view.upcard.id);
  for (const c of view.hand) if (deck[c.id]?.suit !== c.suit || deck[c.id]?.rank !== c.rank) return null;
  const unbekannt = deck.map((c) => c.id).filter((id) => !bekannt.has(id));
  const andere = view.seats.filter((s) => s !== ich);

  // Der Regelsatz liegt nicht in der Sicht; fuer das Durchspielen genuegt die
  // Vorgabe mit dem, was die Sicht verraet. Ansagesummen-Sperre und verdeckte
  // Ansagen sind hier aus: Die Mitspieler sagen nach Faustregel an, und deren
  // Ansage ist in der Stichprobe nur eine Schaetzung.
  const rs: RuleSet = {
    ...DEFAULT_RULESET,
    lastSpecialWins: view.lastSpecialWins,
    bidSumForbidden: false,
    hiddenBids: false,
    blindFirstRound: false,
  };
  const reihe = (() => {
    const vh = view.seats[(view.seats.indexOf(view.dealer) + 1) % view.seats.length]!;
    const i = view.seats.indexOf(vh);
    return [...view.seats.slice(i), ...view.seats.slice(0, i)];
  })();

  const stichprobe = (rng: Zufallsquelle): Float64Array | null => {
    const gemischt = mischeInPlace([...unbekannt], rng);
    const hands: Record<number, readonly Card[]> = { [ich]: view.hand };
    let pos = 0;
    for (const s of andere) {
      const n = view.handCounts[s] ?? view.handSize;
      hands[s] = gemischt.slice(pos, pos + n).map((id) => deck[id]!);
      pos += n;
    }
    const out = new Float64Array(kandidaten.length);
    kandidaten.forEach((meine, i) => {
      let st: RoundState = {
        rs,
        seats: view.seats,
        dealer: view.dealer,
        vorhand: reihe[0]!,
        roundNumber: view.roundNumber,
        handSize: view.handSize,
        hands,
        upcard: view.upcard,
        trump: view.trump,
        blind: false,
        phase: 'bidding',
        turn: reihe[0]!,
        bids: {},
        bidsRevealed: true,
        tricks: Object.fromEntries(view.seats.map((s) => [s, 0])),
        currentTrick: [],
        lastTrick: null,
        result: null,
      };
      // Ansagen in Reihenfolge: bekannte uebernehmen, eigene setzen, fehlende
      // (spaetere oder verdeckte) nach Faustregel auf der gezogenen Hand.
      for (const s of reihe) {
        const bekannteAnsage = view.bids[s];
        const tricks =
          s === ich
            ? meine
            : bekannteAnsage !== undefined
              ? bekannteAnsage
              : (() => {
                  const a = faustregel(viewFor({ ...st, turn: s }, s));
                  return a && a.type === 'bid' ? a.tricks : 0;
                })();
        st = apply({ ...st, turn: s }, { type: 'bid', seat: s, tricks });
      }
      for (let schritt = 0; schritt < 400 && st.phase === 'playing'; schritt++) {
        const a = faustregel(viewFor(st, st.turn));
        if (!a) break;
        st = apply(st, a);
      }
      out[i] = st.result?.scores[ich] ?? 0;
    });
    return out;
  };

  const keim = keimAus('ansage', ich, view.roundNumber, view.hand.map((c) => c.id).join(','));
  const erg = pimcSuche(
    kandidaten.length,
    stichprobe,
    zufallAusKeim(keim),
    budget,
    kandidaten.indexOf(vorzug),
  );
  return kandidaten[erg.besterIndex] ?? null;
}

// ---------------------------------------------------------------------------
// Kartenwahl ueber die Simulation (seit dem 30.11.2026, mit `alleStiche`)
// ---------------------------------------------------------------------------

/**
 * Welche Karte? Zieht Verteilungen der unbekannten Karten passend zu allem
 * Gesehenen (gespielte Karten, wer eine Farbe nicht bedient hat) und spielt
 * die Runde je Kandidat mit der Faustregel zu Ende. Die Karte mit dem besten
 * mittleren Rundenwert gewinnt.
 */
export function suchKarte(
  view: PlayerView,
  faustregel: (view: PlayerView) => RoundAction | null,
  vorzug: Card | null,
  budget: SuchBudget = aktuellesSuchBudget(),
): Card | null {
  const ich = view.seat;
  if (ich === null || view.phase !== 'playing' || !view.isMyTurn || view.blind) return null;
  if (view.legal.length <= 1) return view.legal[0] ?? null;
  // Dieselbe Probe wie bei der Ansage: Passt eine Handkarte nicht zum Blatt
  // (Kartennummer ausserhalb 0..59, so bauen es Tests von Hand), stimmen die
  // gezogenen Haende nicht, und die Simulation wirft mitten im Durchspielen
  // „Keine spielbare Karte" - aufgefangen, aber jedes Mal im Fehlerprotokoll.
  for (const c of view.hand) if (deck[c.id]?.suit !== c.suit || deck[c.id]?.rank !== c.rank) return null;
  const stiche = view.alleStiche ?? [];
  const gespielt = [...stiche.flatMap((t) => t.played), ...view.currentTrick];

  const bekannt = new Set<number>(view.hand.map((c) => c.id));
  if (view.upcard) bekannt.add(view.upcard.id);
  for (const p of gespielt) bekannt.add(p.card.id);
  const unbekannt = deck.map((c) => c.id).filter((id) => !bekannt.has(id));
  const andere = view.seats.filter((s) => s !== ich);
  // Plaetze: die Mitspieler, dazu als letzter der Rest des Stapels — beim
  // Zauberer wird nicht das ganze Blatt ausgeteilt.
  const kapazitaet = andere.map((s) => view.handCounts[s] ?? 0);
  const imSpiel = kapazitaet.reduce((a, b) => a + b, 0);
  if (imSpiel > unbekannt.length) return null;
  kapazitaet.push(unbekannt.length - imSpiel);
  const restPlatz = 1 << andere.length;

  // Fehlfarben: Wer eine Farbkarte einer anderen Farbe legte, obwohl Farbe
  // angespielt war, hat die angespielte nicht (Zauberer und Narren darf man
  // immer legen, sie verraten nichts).
  const blank = new Map<number, Set<string>>();
  for (const t of [...stiche.map((x) => x.played), view.currentTrick]) {
    let lead: string | null = null;
    for (const p of t) {
      if (lead === null) {
        if (p.card.suit !== 'Z' && p.card.suit !== 'N') lead = p.card.suit;
        if (p.card.suit === 'Z') break; // Zauberer vorn: keine Bedienpflicht mehr
        continue;
      }
      if (p.card.suit !== 'Z' && p.card.suit !== 'N' && p.card.suit !== lead) {
        if (!blank.has(p.seat)) blank.set(p.seat, new Set());
        blank.get(p.seat)!.add(lead);
      }
    }
  }
  const erlaubt = unbekannt.map((id) => {
    const suit = deck[id]!.suit;
    let m = restPlatz;
    andere.forEach((s, i) => {
      if (suit === 'Z' || suit === 'N' || !blank.get(s)?.has(suit)) m |= 1 << i;
    });
    return m;
  });

  const rs: RuleSet = {
    ...DEFAULT_RULESET,
    lastSpecialWins: view.lastSpecialWins,
    bidSumForbidden: false,
    hiddenBids: false,
    blindFirstRound: false,
  };
  const vh = view.seats[(view.seats.indexOf(view.dealer) + 1) % view.seats.length]!;
  const kandidaten = view.legal;
  const aufgabe = { karten: unbekannt.length, kapazitaet, erlaubt };

  const stichprobe = (rng: Zufallsquelle): Float64Array | null => {
    const z = verteileKarten(aufgabe, rng);
    if (!z) return null;
    const hands: Record<number, Card[]> = { [ich]: [...view.hand] };
    for (const s of andere) hands[s] = [];
    unbekannt.forEach((id, k) => {
      const s = andere[z[k]!];
      if (s !== undefined) hands[s]!.push(deck[id]!);
    });
    const basis: RoundState = {
      rs,
      seats: view.seats,
      dealer: view.dealer,
      vorhand: vh,
      roundNumber: view.roundNumber,
      handSize: view.handSize,
      hands,
      upcard: view.upcard,
      trump: view.trump,
      blind: false,
      phase: 'playing',
      turn: ich,
      bids: view.bids,
      bidsRevealed: true,
      tricks: view.tricks,
      currentTrick: view.currentTrick,
      lastTrick: view.lastTrick,
      stiche,
      result: null,
    };
    const out = new Float64Array(kandidaten.length);
    kandidaten.forEach((karte, i) => {
      let st = apply(basis, { type: 'playCard', seat: ich, cardId: karte.id });
      for (let schritt = 0; schritt < 400 && st.phase === 'playing'; schritt++) {
        const a = faustregel(viewFor(st, st.turn));
        if (!a) break;
        st = apply(st, a);
      }
      out[i] = st.result?.scores[ich] ?? 0;
    });
    return out;
  };

  const keim = keimAus('karte', ich, view.roundNumber, view.hand.map((c) => c.id).join(','), gespielt.length);
  const vorzugIndex = vorzug ? kandidaten.findIndex((c) => c.id === vorzug.id) : -1;
  const erg = pimcSuche(kandidaten.length, stichprobe, zufallAusKeim(keim), budget, vorzugIndex);
  return kandidaten[erg.besterIndex] ?? null;
}

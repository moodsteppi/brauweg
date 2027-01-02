/**
 * Schwimmen (31) als Partie für den Tisch — seit dem 05.12.2026 (Tom:
 * „schwimmen geht aktuell nicht Multiplayer“).
 *
 * Bis dahin lief Schwimmen nur auf einem Gerät (packages/client/src/
 * minispiele/schwimmen/spiel.ts). Die Regeln hier sind dieselben, damit sich
 * beide gleich spielen; neu ist nur, was ein Tisch mit mehreren Geräten
 * braucht: Zufall aus dem Seed, Sitze statt Namen, Abrechnung mit „Weiter“.
 *
 * - 32 Karten, zwei bis neun Personen, jede bekommt drei, drei liegen offen
 *   in der Mitte. Jede Person hat drei Leben.
 * - Wer dran ist, tauscht eine Karte mit der Mitte, tauscht alle drei,
 *   schiebt oder klopft. Schieben alle hintereinander, kommen drei frische
 *   Karten in die Mitte.
 * - Gezählt wird die beste Farbe (Ass 11, Bild 10, sonst der Zahlenwert),
 *   ein Drilling zählt 30½. Wer 31 hat, beendet die Runde sofort.
 * - Nach dem Klopfen hat jede andere Person noch einen Zug; dann wird
 *   aufgedeckt, wer am wenigsten hat, verliert ein Leben (der Klopfer, wenn
 *   er allein verliert, zwei).
 * - Mit null Leben „schwimmt“ man noch eine Runde; wer danach verliert, ist
 *   raus. Die letzte Person im Boot gewinnt.
 * - Hausregeln: drei Asse (Feuer: alle anderen verlieren, Verlust: der
 *   Besitzer verliert, Drilling: 30½) und ob der Geber zwischen zwei Händen
 *   wählen darf.
 */

import { gabeRng, mische } from './zufall.js';

export type Farbe = 'C' | 'S' | 'H' | 'D';
export type Wert = '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Karte {
  readonly suit: Farbe;
  readonly rank: Wert;
  readonly id: number;
}

const FARBEN: readonly Farbe[] = ['C', 'S', 'H', 'D'];
const WERTE: readonly Wert[] = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const BLATT: readonly Karte[] = FARBEN.flatMap((suit, f) => WERTE.map((rank, r) => ({ suit, rank, id: f * 8 + r })));
export const karteZu = (id: number): Karte => {
  const k = BLATT[id];
  if (!k) throw new Error(`Unbekannte Karte ${id}`);
  return k;
};

export const MIN_SITZE = 2;
export const MAX_SITZE = 9;
export const START_LEBEN = 3;

export type AssRegel = 'feuer' | 'verlust' | 'drilling';

export interface Regeln {
  /** Was drei Asse bedeuten. */
  readonly asse: AssRegel;
  /**
   * Geberwahl: Der Geber sieht nur seine erste Hand und behält sie, oder er
   * nimmt blind die zweite (verdeckt in der Mitte) — dann liegt die erste offen
   * in der Mitte. Die zweite sieht er vorher nie.
   */
  readonly geberwahl: boolean;
}

export const STANDARD_REGELN: Regeln = { asse: 'feuer', geberwahl: false };
export const vollstaendig = (r: Partial<Regeln> | null | undefined): Regeln => ({ ...STANDARD_REGELN, ...(r ?? {}) });

const augen = (k: Karte): number => (k.rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(k.rank) ? 10 : Number(k.rank));

/** Wert einer Hand: beste Farbe, Drilling 30½, drei Asse nach Hausregel. */
export function punkte(hand: readonly number[], asse: AssRegel): number {
  const karten = hand.map(karteZu);
  if (karten.length === 3 && karten.every((k) => k.rank === karten[0]!.rank)) {
    if (karten[0]!.rank === 'A' && asse !== 'drilling') return asse === 'feuer' ? 31 : 0;
    return 30.5;
  }
  return Math.max(...FARBEN.map((f) => karten.reduce((s, k) => s + (k.suit === f ? augen(k) : 0), 0)));
}

export type Phase = 'geberwahl' | 'zug' | 'wertung' | 'ende';

export type LetzterZug =
  | { readonly sitz: number; readonly art: 'tausch' | 'alle' | 'passen' | 'klopfen' | 'geberwahl' }
  | { readonly sitz: number; readonly art: 'frisch' };

export interface Wertung {
  readonly runde: number;
  /** Wer in dieser Runde Leben verloren hat, und wie viele. */
  readonly verluste: readonly number[];
  /** Alle Hände beim Aufdecken. */
  readonly haende: readonly (readonly number[])[];
  readonly punkte: readonly number[];
  readonly grund: 'einunddreissig' | 'asse' | 'aufgedeckt';
  /** Alle wären raus gewesen: Die Letzten schwimmen ins Stechen. */
  readonly stechen: boolean;
}

export interface Partie {
  readonly regeln: Regeln;
  readonly sitze: number;
  readonly seed: number;
  readonly seedHex: string | null;
  /** Zählt jedes Mischen, für den Zufall. */
  readonly gaben: number;
  readonly runde: number;
  readonly phase: Phase;
  readonly geber: number;
  readonly dran: number;
  /** Leben je Sitz; -1 heißt raus. */
  readonly leben: readonly number[];
  readonly haende: readonly (readonly number[])[];
  readonly mitte: readonly number[];
  readonly stapel: readonly number[];
  readonly ablage: readonly number[];
  readonly klopfer: number | null;
  readonly paesse: number;
  /** Züge in dieser Runde, damit ein Tisch nicht ewig schiebt (Bot klopft dann). */
  readonly zuege: number;
  readonly letzterZug: LetzterZug | null;
  readonly wertung: Wertung | null;
  /** In welcher Runde ein Sitz ausgeschieden ist (für die Platzierung). */
  readonly rausIn: readonly (number | null)[];
  readonly weiter: readonly number[];
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
}

export type Aktion =
  | { readonly type: 'tausch'; readonly eigen: number; readonly mitte: number }
  | { readonly type: 'alle' }
  | { readonly type: 'passen' }
  | { readonly type: 'klopfen' }
  | { readonly type: 'geberwahl'; readonly zweite: boolean }
  /** `runde` nennt die weggetippte Abrechnung; ältere Clients schicken sie nicht mit. */
  | { readonly type: 'weiter'; readonly runde?: number };

export class Regelverstoss extends Error {}

export const aktiv = (p: Partie): number[] => p.leben.flatMap((l, i) => (l >= 0 ? [i] : []));
function danach(p: Partie, sitz: number): number {
  const dabei = aktiv(p);
  return dabei.find((i) => i > sitz) ?? dabei[0]!;
}

function geben(p: Partie): Partie {
  const rng = gabeRng(p.seed, p.seedHex, p.gaben);
  const stapel = mische(BLATT.map((k) => k.id), rng);
  const haende = p.leben.map((l) => (l >= 0 ? stapel.splice(-3) : []));
  const mitte = stapel.splice(-3);
  const runde = p.runde + 1;
  const neu: Partie = {
    ...p,
    gaben: p.gaben + 1,
    runde,
    haende,
    stapel,
    mitte,
    ablage: [],
    klopfer: null,
    paesse: 0,
    zuege: 0,
    wertung: null,
    weiter: [],
    letzterZug: null,
    phase: p.regeln.geberwahl ? 'geberwahl' : 'zug',
    dran: p.regeln.geberwahl ? p.geber : danach(p, p.geber),
  };
  return neu.phase === 'geberwahl' ? neu : sofortPruefen(neu);
}

export function erstellePartie(
  regeln: Partial<Regeln>,
  sitze: number,
  seed: number,
  seedHex: string | null,
  botSitze: readonly number[],
): Partie {
  return geben({
    regeln: vollstaendig(regeln),
    sitze,
    seed,
    seedHex,
    gaben: 0,
    runde: 0,
    phase: 'zug',
    geber: 0,
    dran: 0,
    leben: Array.from({ length: sitze }, () => START_LEBEN),
    haende: [],
    mitte: [],
    stapel: [],
    ablage: [],
    klopfer: null,
    paesse: 0,
    zuege: 0,
    letzterZug: null,
    wertung: null,
    rausIn: Array.from({ length: sitze }, () => null),
    weiter: [],
    botSitze: [...botSitze],
    verlassen: [],
    fertig: false,
  });
}

function werten(p: Partie, verlierer: number[], grund: Wertung['grund'], nachKlopfen = false): Partie {
  const teilnehmer = aktiv(p);
  let leben = p.leben.map((l, i) => {
    const abzug = verlierer.includes(i) ? (p.klopfer === i && verlierer.length === 1 && nachKlopfen ? 2 : 1) : 0;
    return Math.max(-1, l - abzug);
  });
  let stechen = false;
  if (leben.every((l) => l < 0)) {
    leben = leben.map((l, i) => (teilnehmer.includes(i) ? 0 : l));
    stechen = true;
  }
  const rausIn = p.rausIn.map((r, i) => (r === null && leben[i]! < 0 ? p.runde : r));
  const wertung: Wertung = {
    runde: p.runde,
    verluste: p.leben.map((l, i) => l - leben[i]!),
    haende: p.haende.map((h) => [...h]),
    punkte: p.haende.map((h, i) => (p.leben[i]! >= 0 ? punkte(h, p.regeln.asse) : 0)),
    grund,
    stechen,
  };
  const ende = leben.filter((l) => l >= 0).length <= 1;
  return { ...p, leben, rausIn, wertung, phase: ende ? 'ende' : 'wertung', weiter: [] };
}

function sofortPruefen(p: Partie): Partie {
  const dabei = aktiv(p);
  const feuer = dabei.filter((i) => punkte(p.haende[i]!, p.regeln.asse) === 31);
  if (feuer.length) return werten(p, dabei.filter((i) => !feuer.includes(i)), 'einunddreissig');
  if (p.regeln.asse === 'verlust') {
    const asse = dabei.filter((i) => p.haende[i]!.every((id) => karteZu(id).rank === 'A'));
    if (asse.length) return werten(p, asse, 'asse');
  }
  return p;
}

/** Nach der Abrechnung: neue Runde mit dem nächsten Geber, oder Schluss. */
export function beendePause(p: Partie): Partie {
  if (p.phase === 'ende') return { ...p, fertig: true };
  if (p.phase !== 'wertung') return p;
  return geben({ ...p, geber: danach(p, p.geber) });
}

export function zugAktionen(p: Partie, sitz: number): Aktion[] {
  if (p.dran !== sitz) return [];
  if (p.phase === 'geberwahl') return [{ type: 'geberwahl', zweite: false }, { type: 'geberwahl', zweite: true }];
  if (p.phase !== 'zug') return [];
  const out: Aktion[] = [];
  for (let eigen = 0; eigen < 3; eigen++) for (let m = 0; m < 3; m++) out.push({ type: 'tausch', eigen, mitte: m });
  out.push({ type: 'alle' }, { type: 'passen' });
  if (p.klopfer === null) out.push({ type: 'klopfen' });
  return out;
}

/** Menschen, die in der Abrechnung „Weiter“ tippen dürfen. */
export function pauseSitze(p: Partie): number[] {
  return Array.from({ length: p.sitze }, (_, s) => s).filter((s) => !p.botSitze.includes(s) && !p.verlassen.includes(s));
}

export function partieAktionen(p: Partie, sitz: number): Aktion[] {
  if (p.fertig) return [];
  // Nach der letzten Runde kein „Weiter“: Die Schlussabrechnung steht ihre
  // Schaupause und schließt dann von selbst. Ein Tipp darauf kam sonst oft
  // erst, als die Partie schon beendet war (`partyFinished`).
  if (p.phase === 'ende') return [];
  if (p.phase === 'wertung') {
    return pauseSitze(p).includes(sitz) && !p.weiter.includes(sitz) ? [{ type: 'weiter' }] : [];
  }
  return zugAktionen(p, sitz);
}

export function amZug(p: Partie): number | null {
  return p.fertig || (p.phase !== 'zug' && p.phase !== 'geberwahl') ? null : p.dran;
}

function spielen(p: Partie, aktion: Aktion): Partie {
  const sitz = p.dran;
  let hand = [...p.haende[sitz]!];
  let mitte = [...p.mitte];
  let stapel = [...p.stapel];
  let ablage = [...p.ablage];
  let paesse = 0;
  let klopfer = p.klopfer;
  let art: LetzterZug['art'] = 'passen';
  switch (aktion.type) {
    case 'tausch': {
      const { eigen, mitte: m } = aktion;
      if (!Number.isInteger(eigen) || !Number.isInteger(m) || hand[eigen] === undefined || mitte[m] === undefined) {
        throw new Regelverstoss('Ungültiger Tausch');
      }
      [hand[eigen], mitte[m]] = [mitte[m]!, hand[eigen]!];
      art = 'tausch';
      break;
    }
    case 'alle':
      [hand, mitte] = [mitte, hand];
      art = 'alle';
      break;
    case 'klopfen':
      if (klopfer !== null) throw new Regelverstoss('Es wurde bereits geklopft');
      klopfer = sitz;
      art = 'klopfen';
      break;
    case 'passen':
      paesse = p.paesse + 1;
      if (paesse === aktiv(p).length) {
        ablage.push(...mitte);
        // Bei neun Personen bleiben nur zwei Karten im Stock: erst die, dann gemischt.
        const neu = stapel.splice(-3);
        if (neu.length < 3) {
          stapel = mische(ablage, gabeRng(p.seed, p.seedHex, 5000 + p.gaben * 50 + p.zuege));
          ablage = [];
          neu.push(...stapel.splice(-(3 - neu.length)));
        }
        mitte = neu;
        paesse = 0;
        art = 'frisch';
      }
      break;
    default:
      throw new Regelverstoss('Unbekannte Aktion');
  }
  const haende = p.haende.map((h, i) => (i === sitz ? hand : h));
  const neu = sofortPruefen({
    ...p,
    haende,
    mitte,
    stapel,
    ablage,
    paesse,
    klopfer,
    zuege: p.zuege + 1,
    dran: danach(p, sitz),
    letzterZug: { sitz, art },
  });
  if (neu.phase !== 'zug' || neu.dran !== klopfer) return neu;
  const dabei = aktiv(neu);
  const werte = dabei.map((i) => punkte(haende[i]!, p.regeln.asse));
  return werten(neu, dabei.filter((_, n) => werte[n] === Math.min(...werte)), 'aufgedeckt', true);
}

export function handeln(p: Partie, sitz: number, aktion: Aktion): Partie {
  if (p.fertig) throw new Regelverstoss('Die Partie ist vorbei');
  if (!aktion || typeof aktion !== 'object') throw new Regelverstoss('Keine Aktion');
  if (aktion.type === 'weiter') {
    // Ein spätes „Weiter“ (die anderen haben schon getippt, die Runde läuft) ist
    // kein Fehler: Zwei Menschen tippen fast gleichzeitig, einer kommt zu spät.
    // Die Schlussabrechnung steht ihre Zeit, siehe `partieAktionen`.
    if (p.phase !== 'wertung') return p;
    // Nach einer 31 beim Geben liegt sofort die nächste Abrechnung da. Der Tipp
    // auf die alte darf sie nicht ungesehen wegräumen.
    if (aktion.runde !== undefined && aktion.runde !== p.runde) return p;
    if (!pauseSitze(p).includes(sitz) || p.weiter.includes(sitz)) return p;
    const weiter = [...p.weiter, sitz];
    const offen = pauseSitze(p).filter((s) => !weiter.includes(s));
    return offen.length === 0 ? beendePause({ ...p, weiter }) : { ...p, weiter };
  }
  if (sitz !== p.dran) throw new Regelverstoss('Nicht am Zug');
  if (aktion.type === 'geberwahl') {
    if (p.phase !== 'geberwahl') throw new Regelverstoss('Keine Geberwahl');
    const zweite = aktion.zweite === true;
    const haende = p.haende.map((h, i) => (i === p.geber && zweite ? [...p.mitte] : h));
    const mitte = zweite ? [...p.haende[p.geber]!] : [...p.mitte];
    return sofortPruefen({
      ...p,
      haende,
      mitte,
      phase: 'zug',
      dran: danach(p, p.geber),
      letzterZug: { sitz, art: 'geberwahl' },
    });
  }
  if (p.phase !== 'zug') throw new Regelverstoss('Gerade wird nicht gespielt');
  return spielen(p, aktion);
}

/**
 * Wer den Tisch verlässt, spielt als Bot weiter (Plattform); hier zählt nur,
 * dass er in der Abrechnung nicht mehr „Weiter“ tippen muss.
 */
export function verlasse(p: Partie, sitz: number): Partie {
  if (p.verlassen.includes(sitz)) return p;
  const next = { ...p, verlassen: [...p.verlassen, sitz] };
  if (next.phase !== 'wertung' && next.phase !== 'ende') return next;
  const offen = pauseSitze(next).filter((s) => !next.weiter.includes(s));
  return offen.length === 0 ? beendePause(next) : next;
}

/** Platz: wer noch im Boot ist zuerst, dann wer später ausgeschieden ist. */
export function plaetze(p: Partie): number[] {
  const rang = (s: number): number => (p.leben[s]! >= 0 ? 1000 + p.leben[s]! : p.rausIn[s] ?? 0);
  return p.leben.map((_, s) => 1 + p.leben.filter((__, o) => rang(o) > rang(s)).length);
}

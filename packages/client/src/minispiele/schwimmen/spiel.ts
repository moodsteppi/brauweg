import type { Card } from '../../protocol';

export type AssRegel = 'feuer' | 'verlust' | 'drilling';
export interface Regeln { geberwahl: boolean; asse: AssRegel }
export interface Sitz { name: string; bot: boolean; leben: number; hand: Card[] }
/** Eine Zeile im Rundenverlauf. Den Satz dazu macht `verlaufstext` in `Schwimmen.tsx`, damit er mit der Sprache wechselt. */
export type Eintrag =
  | { art: 'gibt'; name: string; n: number }
  | { art: 'tausch' | 'alle' | 'passen' | 'frisch' | 'klopfen' | 'sofort'; name: string }
  | { art: 'asse' | 'aufgedeckt' | 'stechen' };
export type Zug = { art: 'tausch'; eigen: number; mitte: number } | { art: 'alle' | 'passen' | 'klopfen' };
export interface Spiel {
  sitze: Sitz[];
  regeln: Regeln;
  phase: 'geberwahl' | 'zug' | 'wertung' | 'ende';
  geber: number;
  dran: number;
  runde: number;
  mitte: Card[];
  stapel: Card[];
  ablage: Card[];
  klopfer: number | null;
  paesse: number;
  log: Eintrag[];
  verluste: number[];
}
const farben = ['C', 'S', 'H', 'D'];
const raenge = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const augen = (k: Card) => k.rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(k.rank) ? 10 : Number(k.rank);

export function punkte(hand: Card[], asse: AssRegel): number {
  if (hand.length === 3 && hand.every(k => k.rank === hand[0]!.rank)) {
    if (hand[0]!.rank === 'A' && asse !== 'drilling') return asse === 'feuer' ? 31 : 0;
    return 30.5;
  }
  return Math.max(...farben.map(f => hand.reduce((sum, k) => sum + (k.suit === f ? augen(k) : 0), 0)));
}

function mischen(karten: Card[], zufall: () => number) {
  const neu = [...karten];
  for (let i = neu.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [neu[i], neu[j]] = [neu[j]!, neu[i]!];
  }
  return neu;
}
const aktiv = (s: Spiel) => s.sitze.flatMap((p, i) => p.leben >= 0 ? [i] : []);
function danach(s: Spiel, sitz: number) {
  const dabei = aktiv(s);
  return dabei.find(i => i > sitz) ?? dabei[0]!;
}

function geben(s: Spiel, zufall: () => number): Spiel {
  const stapel = mischen(farben.flatMap((suit, f) => raenge.map((rank, r) => ({ suit, rank, id: f * 8 + r }))), zufall);
  const sitze = s.sitze.map(p => ({ ...p, hand: p.leben >= 0 ? stapel.splice(-3) : [] }));
  const runde = s.runde + 1;
  const mitte = stapel.splice(-3);
  const neu: Spiel = { ...s, sitze, stapel, mitte, ablage: [], klopfer: null, paesse: 0,
    phase: s.regeln.geberwahl ? 'geberwahl' : 'zug', dran: s.regeln.geberwahl ? s.geber : danach(s, s.geber),
    runde, verluste: [], log: [{ art: 'gibt', name: sitze[s.geber]!.name, n: runde }] };
  return neu.phase === 'geberwahl' ? neu : sofortPruefen(neu);
}

export function beginnen(plaetze: { name: string; bot: boolean }[], regeln: Regeln, zufall = Math.random): Spiel {
  if (plaetze.length < 2 || plaetze.length > 9) throw new Error('Zwei bis neun Plätze erforderlich');
  return geben({ sitze: plaetze.map(p => ({ ...p, leben: 3, hand: [] })), regeln,
    geber: 0, dran: 0, runde: 0, mitte: [], stapel: [], ablage: [], phase: 'zug',
    klopfer: null, paesse: 0, log: [], verluste: [] }, zufall);
}

export function geberWaehlt(s: Spiel, zweite: boolean): Spiel {
  if (s.phase !== 'geberwahl') throw new Error('Keine Geberwahl');
  const sitze = s.sitze.map((p, i) => i === s.geber && zweite ? { ...p, hand: s.mitte } : p);
  return sofortPruefen({ ...s, sitze, mitte: zweite ? s.sitze[s.geber]!.hand : s.mitte, phase: 'zug', dran: danach(s, s.geber) });
}

function werten(s: Spiel, verlierer: number[], eintrag: Eintrag, nachKlopfen = false): Spiel {
  const teilnehmer = aktiv(s);
  let sitze = s.sitze.map((p, i) => {
    const abzug = verlierer.includes(i) ? (s.klopfer === i && verlierer.length === 1 && nachKlopfen ? 2 : 1) : 0;
    return { ...p, leben: Math.max(-1, p.leben - abzug) };
  });
  const log = [...s.log, eintrag];
  if (sitze.every(p => p.leben < 0)) {
    sitze = sitze.map((p, i) => teilnehmer.includes(i) ? { ...p, leben: 0 } : p);
    log.push({ art: 'stechen' });
  }
  return { ...s, sitze, phase: sitze.filter(p => p.leben >= 0).length === 1 ? 'ende' : 'wertung',
    verluste: s.sitze.map((p, i) => p.leben - sitze[i]!.leben), log };
}

function sofortPruefen(s: Spiel) {
  const dabei = aktiv(s);
  const feuer = dabei.filter(i => punkte(s.sitze[i]!.hand, s.regeln.asse) === 31);
  if (feuer.length) return werten(s, dabei.filter(i => !feuer.includes(i)),
    { art: 'sofort', name: feuer.map(i => s.sitze[i]!.name).join(' & ') });
  const asse = dabei.filter(i => s.sitze[i]!.hand.every(k => k.rank === 'A'));
  if (s.regeln.asse === 'verlust' && asse.length) return werten(s, asse, { art: 'asse' });
  return s;
}

export function naechsteRunde(s: Spiel, zufall = Math.random) {
  if (s.phase !== 'wertung') throw new Error('Keine weitere Runde');
  return geben({ ...s, geber: danach(s, s.geber) }, zufall);
}

export function spielen(s: Spiel, zug: Zug, zufall = Math.random): Spiel {
  if (s.phase !== 'zug') throw new Error('Kein Spielzug möglich');
  const spieler = s.sitze[s.dran]!;
  let hand = [...spieler.hand], mitte = [...s.mitte], stapel = [...s.stapel], ablage = [...s.ablage];
  let paesse = 0;
  let klopfer = s.klopfer;
  let art: Zug['art'] | 'frisch' = zug.art;
  switch (zug.art) {
    case 'tausch':
      if (!Number.isInteger(zug.eigen) || !Number.isInteger(zug.mitte) || !hand[zug.eigen] || !mitte[zug.mitte]) throw new Error('Ungültiger Tausch');
      [hand[zug.eigen], mitte[zug.mitte]] = [mitte[zug.mitte]!, hand[zug.eigen]!]; break;
    case 'alle':
      [hand, mitte] = [mitte, hand]; break;
    case 'klopfen':
      if (klopfer !== null) throw new Error('Es wurde bereits geklopft');
      klopfer = s.dran; break;
    case 'passen':
      paesse = s.paesse + 1;
      if (paesse === aktiv(s).length) {
        ablage.push(...mitte);
        // Bei neun Spielern bleiben nur zwei Karten im Stock. Diese zuerst austeilen.
        const neu = stapel.splice(-3);
        if (neu.length < 3) {
          stapel = mischen(ablage, zufall); ablage = [];
          neu.push(...stapel.splice(-(3 - neu.length)));
        }
        mitte = neu; paesse = 0; art = 'frisch';
      }
      break;
  }
  const sitze = s.sitze.map((p, i) => i === s.dran ? { ...p, hand } : p);
  const neu = sofortPruefen({ ...s, sitze, mitte, stapel, ablage, paesse, klopfer,
    dran: danach(s, s.dran), log: [...s.log, { art, name: spieler.name }] });
  if (neu.phase !== 'zug' || neu.dran !== klopfer) return neu;
  const dabei = aktiv(neu);
  const werte = dabei.map(i => punkte(sitze[i]!.hand, s.regeln.asse));
  return werten(neu, dabei.filter((_, n) => werte[n] === Math.min(...werte)), { art: 'aufgedeckt' }, true);
}

export function botZug(s: Spiel): Zug {
  const hand = s.sitze[s.dran]!.hand;
  const wert = (karten: Card[]) => punkte(karten, s.regeln.asse);
  // Bei der Minus-Ass-Regel soll der Bot den sofortigen Verlust vermeiden.
  let besterWert = wert(hand);
  let zug: Zug = { art: 'passen' };
  const pruefe = (karten: Card[], kandidat: Zug) => {
    const w = wert(karten);
    if (w > besterWert) { besterWert = w; zug = kandidat; }
  };
  pruefe(s.mitte, { art: 'alle' });
  hand.forEach((_, eigen) => s.mitte.forEach((k, mitte) =>
    pruefe(hand.map((alt, i) => i === eigen ? k : alt), { art: 'tausch', eigen, mitte })));
  if (besterWert === 31) return zug;
  if (s.klopfer === null && wert(hand) >= 27) return { art: 'klopfen' };
  // Ein eingefahrener Tisch mit nur schwachen Händen darf auch einmal aufdecken.
  if (zug.art === 'passen' && s.klopfer === null && s.log.length > s.sitze.length * 5) return { art: 'klopfen' };
  return zug;
}

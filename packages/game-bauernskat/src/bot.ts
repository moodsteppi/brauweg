/**
 * Der Bauernskat-Bot.
 *
 * Er sieht nur die Sicht (`BauernskatSicht`), also genau das, was ein Mensch
 * am Tisch sieht. Unbekannt sind nur die verdeckten Karten. Darum spielt er
 * wie die Such-Bots der anderen Kartenspiele (docs: Karten-Bots, PIMC): Er
 * verteilt die unbekannten Karten mehrmals zufällig auf die verdeckten Plätze
 * und spielt jede Welt mit einer schnellen Faustregel zu Ende. Gewählt wird
 * der Zug, der über alle Welten im Mittel am meisten bringt.
 *
 * Die Stufe bestimmt die Zahl der Welten. „anfaenger“ sucht gar nicht und
 * spielt nur nach Faustregel. Der Zufall kommt aus der Sicht selbst
 * (`keimAus`): Dieselbe Sicht ergibt denselben Zug, ein Modul hat keinen
 * anderen Zufall (game-api, Grundsatz 1).
 */

import { type BotLevel, keimAus, mischeInPlace, zufallAusKeim, type Zufallsquelle } from '@brauweg/game-api';

import {
  BLATT,
  type Spielart,
  SPIELARTEN,
  augen,
  bedientFarbe,
  grundwert,
  istTrumpf,
  karteZu,
  stichGewinner,
  trumpfStaerke,
} from './karten.js';
import type { Aktion } from './partie.js';
import type { BauernskatSicht } from './sicht.js';

const WELTEN: Readonly<Record<BotLevel, number>> = { anfaenger: 0, standard: 24, experte: 64, genie: 140 };

// -- Schnelle Spielwelt für die Suche -------------------------------------------

interface SimStapel {
  oben: number;
  unten: number;
  offen: boolean;
}

interface Welt {
  spielart: Spielart;
  stapel: SimStapel[][];
  stich: { sitz: number; karte: number }[];
  amZug: number;
  augen: [number, number];
  stiche: [number, number];
  gespielt: number;
}

const LEER = -1;

function zugaenglich(w: Welt, sitz: number): number[] {
  const out: number[] = [];
  for (const s of w.stapel[sitz]!) {
    if (s.oben !== LEER) out.push(s.oben);
    else if (s.unten !== LEER && s.offen) out.push(s.unten);
  }
  return out;
}

function erlaubt(w: Welt, sitz: number): number[] {
  const offen = zugaenglich(w, sitz);
  if (w.stich.length === 0) return offen;
  const farbe = bedientFarbe(karteZu(w.stich[0]!.karte), w.spielart);
  const bed = offen.filter((id) => bedientFarbe(karteZu(id), w.spielart) === farbe);
  return bed.length > 0 ? bed : offen;
}

function legen(w: Welt, karte: number): void {
  const sitz = w.amZug;
  for (const s of w.stapel[sitz]!) {
    if (s.oben === karte) { s.oben = LEER; break; }
    if (s.oben === LEER && s.offen && s.unten === karte) { s.unten = LEER; break; }
  }
  w.stich.push({ sitz, karte });
  w.gespielt++;
  if (w.stich.length < 2) { w.amZug = 1 - sitz; return; }
  const gew = w.stich[stichGewinner(w.stich.map((g) => karteZu(g.karte)), w.spielart)]!.sitz;
  w.augen[gew] += w.stich.reduce((a, g) => a + augen(karteZu(g.karte)), 0);
  w.stiche[gew]++;
  w.stich = [];
  w.amZug = gew;
  for (const reihe of w.stapel) for (const s of reihe) if (s.oben === LEER && s.unten !== LEER) s.offen = true;
}

function kopie(w: Welt): Welt {
  return {
    ...w,
    stapel: w.stapel.map((r) => r.map((s) => ({ ...s }))),
    stich: [...w.stich],
    augen: [w.augen[0], w.augen[1]],
    stiche: [w.stiche[0], w.stiche[1]],
  };
}

// -- Faustregel -----------------------------------------------------------------

/** „Wie teuer ist es, diese Karte herzugeben?“ Augen zuerst, dann Stärke. */
function kosten(id: number, s: Spielart): number {
  const k = karteZu(id);
  return augen(k) * 10 + (istTrumpf(k, s) ? 40 + trumpfStaerke(k, s) / 10 : 0);
}

function gewinntStich(w: Welt, karte: number): boolean {
  const karten = [...w.stich.map((g) => g.karte), karte].map(karteZu);
  return stichGewinner(karten, w.spielart) === karten.length - 1;
}

function faustregel(w: Welt, rng: Zufallsquelle | null): number {
  const zuege = erlaubt(w, w.amZug);
  if (zuege.length === 1) return zuege[0]!;
  if (rng && rng() < 0.08) return zuege[Math.floor(rng() * zuege.length)]!;
  const s = w.spielart;
  if (w.stich.length === 1) {
    const imStich = augen(karteZu(w.stich[0]!.karte));
    const sieger = zuege.filter((id) => gewinntStich(w, id)).sort((a, b) => kosten(a, s) - kosten(b, s));
    // Mit der billigsten Karte stechen, wenn es sich lohnt oder nichts kostet.
    if (sieger.length > 0 && (imStich >= 3 || kosten(sieger[0]!, s) < 40)) return sieger[0]!;
    return [...zuege].sort((a, b) => kosten(a, s) - kosten(b, s))[0]!;
  }
  // Ausspielen: ein blankes Ass einer Fehlfarbe holt Augen, sonst die billigste.
  const asse = zuege.filter((id) => karteZu(id).rank === 'A' && !istTrumpf(karteZu(id), s));
  if (asse.length > 0) return asse[0]!;
  return [...zuege].sort((a, b) => kosten(a, s) - kosten(b, s))[0]!;
}

function zuEnde(w: Welt, rng: Zufallsquelle): void {
  while (w.gespielt < 32) legen(w, faustregel(w, rng));
}

// -- Welten aus der Sicht -------------------------------------------------------

/** Baut eine Welt, in der die unbekannten Karten zufällig verteilt sind. */
function welt(v: BauernskatSicht, spielart: Spielart, rng: Zufallsquelle): Welt {
  const bekannt = new Set<number>(v.gespielt);
  for (const reihe of v.stapel) for (const s of reihe) {
    if (s.oben) bekannt.add(s.oben.id);
    if (s.unten) bekannt.add(s.unten.id);
  }
  const unbekannt = mischeInPlace(BLATT.map((k) => k.id).filter((id) => !bekannt.has(id)), rng);
  let i = 0;
  const zieh = (): number => unbekannt[i++] ?? LEER;
  const stapel = v.stapel.map((reihe) =>
    reihe.map((s): SimStapel => {
      const oben = s.oben ? s.oben.id : s.ungeteilt ? zieh() : LEER;
      const unten = s.unten ? s.unten.id : s.verdeckt ? zieh() : LEER;
      return { oben, unten, offen: s.unten !== null };
    }),
  );
  return {
    spielart,
    stapel,
    stich: v.stich.map((g) => ({ sitz: g.sitz, karte: g.karte.id })),
    amZug: v.amZug ?? v.vorhand,
    augen: [v.augen[0]!, v.augen[1]!],
    stiche: [v.stiche[0]!, v.stiche[1]!],
    gespielt: v.gespielt.length,
  };
}

function rngFuer(v: BauernskatSicht, level: BotLevel, was: string): Zufallsquelle {
  return zufallAusKeim(keimAus('bauernskat', was, level, v.ich ?? -1, v.runde, v.vorhand, v.gespielt.join('.'),
    v.stapel.map((r) => r.map((s) => `${s.oben?.id ?? '_'}${s.unten?.id ?? '_'}`).join('')).join('|')));
}

/** Wert einer fertig gespielten Welt aus Sicht von `ich`: Augen-Abstand plus Sieg. */
function ausbeute(w: Welt, ich: number, ansager: number, mitWert: boolean, schneiderSchwarz = true): number {
  const meine = w.augen[ich];
  // 60 zu 60 gewinnt der Gegner des Ansagers (partie.ts, werte).
  const sieg = meine > 60 || (meine === 60 && ich !== ansager);
  const diff = meine - w.augen[1 - ich];
  if (!mitWert) return diff + (sieg ? 40 : -40);
  const gegner = w.augen[1 - ich];
  const verlierer = sieg ? gegner : meine;
  // Ohne Schneider/Schwarz im Regelsatz zählt nur der Grundwert — sonst
  // überschätzte der Bot den Grand und sagte ihn an, wo eine Farbe mehr brächte.
  const stufe = schneiderSchwarz
    ? 1 + (verlierer <= 30 ? 1 : 0) + ((sieg ? w.stiche[1 - ich] : w.stiche[ich]) === 0 ? 1 : 0)
    : 1;
  return (sieg ? 1 : -1) * grundwert(w.spielart) * stufe;
}

// -- Entscheidungen ---------------------------------------------------------------

function ansage(v: BauernskatSicht, level: BotLevel): Spielart {
  const ich = v.ich!;
  const sichtbar = v.stapel[ich]!.flatMap((s) => (s.oben ? [s.oben] : []));
  const welten = WELTEN[level];
  if (welten === 0) {
    // Faustregel: die Farbe, von der man am meisten sieht; Grand mit zwei Buben.
    const buben = sichtbar.filter((k) => k.rank === 'J').length;
    if (buben >= 2) return 'grand';
    const zahl = (f: Spielart): number => sichtbar.filter((k) => k.rank !== 'J' && k.suit === f).length;
    return (['C', 'S', 'H', 'D'] as const).reduce<Spielart>((best, f) => (zahl(f) > zahl(best) ? f : best), 'C');
  }
  const rng = rngFuer(v, level, 'ansage');
  const n = Math.max(12, Math.round(welten / 3));
  let beste: Spielart = 'C';
  let besterWert = -Infinity;
  for (const spiel of SPIELARTEN) {
    let summe = 0;
    for (let i = 0; i < n; i++) {
      const w = welt(v, spiel, rng);
      w.amZug = v.vorhand;
      zuEnde(w, rng);
      summe += ausbeute(w, ich, v.vorhand, true, v.schneiderSchwarz);
    }
    const wert = summe / n;
    if (wert > besterWert) { besterWert = wert; beste = spiel; }
  }
  return beste;
}

function karte(v: BauernskatSicht, level: BotLevel): number {
  const legal = v.legal;
  if (legal.length === 1) return legal[0]!;
  const ich = v.ich!;
  const spielart = v.spielart!;
  const welten = WELTEN[level];
  const rng = rngFuer(v, level, 'karte');
  if (welten === 0) return faustregel(welt(v, spielart, rng), null);
  const summe = new Map<number, number>(legal.map((id) => [id, 0]));
  for (let i = 0; i < welten; i++) {
    const basis = welt(v, spielart, rng);
    for (const id of legal) {
      const w = kopie(basis);
      legen(w, id);
      zuEnde(w, rng);
      summe.set(id, summe.get(id)! + ausbeute(w, ich, v.vorhand, false));
    }
  }
  let beste = legal[0]!;
  for (const id of legal) if (summe.get(id)! > summe.get(beste)!) beste = id;
  return beste;
}

export function botZug(v: BauernskatSicht, level: BotLevel = 'standard'): Aktion {
  if (v.zuschauer || v.ich === null) throw new Error('Bot darf nicht auf Zuschauersicht laufen');
  if (v.ansagen.length > 0) return { type: 'ansage', spiel: ansage(v, level) };
  if (v.legal.length > 0) return { type: 'karte', karte: karte(v, level) };
  if (v.pause && v.weiterOffen.includes(v.ich)) return { type: 'weiter' };
  throw new Error('Bot fand keine gültige Aktion');
}

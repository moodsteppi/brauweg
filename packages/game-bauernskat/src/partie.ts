/**
 * Ablauf einer Bauernskat-Partie: Geben, Ansage, sechzehn Stiche, Wertung.
 *
 * Die Regeln sind die aus dem Quiz im Lernclub (server/src/quizpfade.ts),
 * damit Spiel und Lernpfad dasselbe lehren:
 *
 * - Zwei Personen, kein Reizen. Jede bekommt acht Stapel: eine verdeckte
 *   Karte, darauf eine offene.
 * - Vorhand (wer nicht gibt) sieht ihre ersten vier offenen Karten und sagt
 *   eine Farbe oder Grand an. Die Ansage gilt die ganze Runde.
 * - Gespielt wird nur, was oben offen liegt. Wer die angespielte Farbe offen
 *   hat, muss bedienen.
 * - Erst wenn beide Karten im Stich liegen, drehen beide die frei gewordenen
 *   Karten um. Die Karte darunter bleibt immer bei ihrem Besitzer.
 * - Wer den Stich macht, spielt aus.
 *
 * Wertung (Robin, 04.12.2026): Wer mindestens 61 Augen hat, bekommt den
 * Spielwert gutgeschrieben: Grundwert (Karo 9, Herz 10, Pik 11, Kreuz 12,
 * Grand 24) mal Stufe. Die Stufe ist 1, plus 1 für Schneider (der andere hat
 * höchstens 30 Augen), plus 1 für Schwarz (der andere hat keinen Stich).
 * Bei 60 zu 60 gewinnt wie beim Skat nicht der Ansager, sondern sein Gegner.
 * Eine Partie hat sechs Runden, das Geben wechselt jede Runde.
 */

import {
  BLATT,
  type Karte,
  type Spielart,
  SPIELARTEN,
  augen,
  erlaubt,
  gabeRng,
  grundwert,
  karteZu,
  mische,
  stichGewinner,
} from './karten.js';

export const SITZE = 2;
export const STAPEL = 8;
/** So viele offene Karten sieht Vorhand, bevor sie ansagt. */
export const ANSAGE_SICHT = 4;

export interface Regeln {
  /** Schneider und Schwarz erhöhen den Spielwert (Standard: ja). */
  readonly schneiderSchwarz: boolean;
}

export const STANDARD_REGELN: Regeln = { schneiderSchwarz: true };

export interface Stapel {
  /** Offene Karte oben, null wenn schon gespielt. */
  readonly oben: number | null;
  /** Karte darunter, null wenn schon gespielt. */
  readonly unten: number | null;
  /** Ist die untere Karte schon umgedreht? */
  readonly untenOffen: boolean;
}

export interface Gelegt {
  readonly sitz: number;
  readonly karte: number;
}

export interface Stich {
  readonly karten: readonly Gelegt[];
  readonly gewinner: number;
}

export type Phase = 'ansage' | 'spiel' | 'ende';

export interface RundenErgebnis {
  /** 1-basiert, für die Anzeige. */
  readonly runde: number;
  readonly spielart: Spielart;
  readonly ansager: number;
  readonly augen: readonly number[];
  readonly stiche: readonly number[];
  readonly gewinner: number;
  readonly schneider: boolean;
  readonly schwarz: boolean;
  /** Grundwert der Spielart, damit die Abrechnung die Rechnung zeigen kann. */
  readonly grundwert: number;
  readonly wert: number;
}

export interface Runde {
  readonly geber: number;
  readonly vorhand: number;
  readonly phase: Phase;
  readonly spielart: Spielart | null;
  readonly stapel: readonly (readonly Stapel[])[];
  readonly stich: readonly Gelegt[];
  readonly amZug: number;
  readonly stiche: readonly Stich[];
  readonly augen: readonly number[];
  readonly ergebnis: RundenErgebnis | null;
}

export interface Partie {
  readonly regeln: Regeln;
  readonly runden: number;
  readonly seed: number;
  readonly seedHex: string | null;
  /** Index der laufenden (oder zuletzt gespielten) Runde, 0-basiert. */
  readonly rundeNr: number;
  readonly runde: Runde | null;
  readonly punkte: readonly number[];
  readonly verlauf: readonly RundenErgebnis[];
  /** Abrechnung nach einer Runde: niemand ist am Zug. */
  readonly pause: boolean;
  readonly weiter: readonly number[];
  readonly botSitze: readonly number[];
  readonly verlassen: readonly number[];
  readonly fertig: boolean;
}

export type Aktion =
  | { readonly type: 'ansage'; readonly spiel: Spielart }
  | { readonly type: 'karte'; readonly karte: number }
  | { readonly type: 'weiter' };

export class Regelverstoss extends Error {}

// -- Runde ---------------------------------------------------------------------

export function neueRunde(geber: number, rng: () => number): Runde {
  const g = mische(BLATT.map((k) => k.id), rng);
  // Erst die verdeckten Karten, dann die offenen, Stapel 0 bis 7. So sind
  // „die ersten vier offenen Karten“ der Ansage die Stapel 0 bis 3.
  const stapel = [0, 1].map((sitz) =>
    Array.from({ length: STAPEL }, (_, i) => ({
      unten: g[sitz * STAPEL + i]!,
      oben: g[16 + sitz * STAPEL + i]!,
      untenOffen: false,
    })),
  );
  const vorhand = 1 - geber;
  return {
    geber,
    vorhand,
    phase: 'ansage',
    spielart: null,
    stapel,
    stich: [],
    amZug: vorhand,
    stiche: [],
    augen: [0, 0],
    ergebnis: null,
  };
}

/** Karten, die ein Sitz gerade spielen kann: die oberste offene je Stapel. */
export function zugaenglich(r: Runde, sitz: number): number[] {
  const out: number[] = [];
  for (const s of r.stapel[sitz]!) {
    if (s.oben !== null) out.push(s.oben);
    else if (s.unten !== null && s.untenOffen) out.push(s.unten);
  }
  return out;
}

export function erlaubteKarten(r: Runde, sitz: number): number[] {
  if (r.phase !== 'spiel' || r.amZug !== sitz || !r.spielart) return [];
  const offen = zugaenglich(r, sitz).map(karteZu);
  return erlaubt(offen, r.stich.map((g) => karteZu(g.karte)), r.spielart).map((k) => k.id);
}

export function rundenAktionen(r: Runde, sitz: number): Aktion[] {
  if (r.phase === 'ansage') {
    return sitz === r.vorhand ? SPIELARTEN.map((spiel) => ({ type: 'ansage', spiel })) : [];
  }
  return erlaubteKarten(r, sitz).map((karte) => ({ type: 'karte', karte }));
}

function nimmKarte(stapel: readonly Stapel[], karte: number): Stapel[] {
  return stapel.map((s) => {
    if (s.oben === karte) return { ...s, oben: null };
    if (s.oben === null && s.untenOffen && s.unten === karte) return { ...s, unten: null };
    return s;
  });
}

/** Nach dem vollständigen Stich: frei gewordene Karten umdrehen. */
function umdrehen(stapel: readonly Stapel[]): Stapel[] {
  return stapel.map((s) => (s.oben === null && s.unten !== null && !s.untenOffen ? { ...s, untenOffen: true } : s));
}

function werte(r: Runde, spielart: Spielart, regeln: Regeln, rundeNr: number): RundenErgebnis {
  const ansager = r.vorhand;
  const a = r.augen;
  const gewinner = a[0]! > 60 ? 0 : a[1]! > 60 ? 1 : 1 - ansager; // 60:60 → Gegner des Ansagers
  const verlierer = 1 - gewinner;
  const stiche = [0, 1].map((s) => r.stiche.filter((st) => st.gewinner === s).length);
  const schneider = regeln.schneiderSchwarz && a[verlierer]! <= 30;
  const schwarz = regeln.schneiderSchwarz && stiche[verlierer] === 0;
  const grund = grundwert(spielart);
  const wert = grund * (1 + (schneider ? 1 : 0) + (schwarz ? 1 : 0));
  return { runde: rundeNr + 1, spielart, ansager, augen: [...a], stiche, gewinner, schneider, schwarz, grundwert: grund, wert };
}

export function rundeHandeln(r: Runde, sitz: number, aktion: Aktion, regeln: Regeln, rundeNr: number): Runde {
  if (aktion.type === 'ansage') {
    if (r.phase !== 'ansage' || sitz !== r.vorhand) throw new Regelverstoss('Nur Vorhand sagt an');
    if (!SPIELARTEN.includes(aktion.spiel)) throw new Regelverstoss('Unbekannte Spielart');
    return { ...r, phase: 'spiel', spielart: aktion.spiel, amZug: r.vorhand };
  }
  if (aktion.type !== 'karte') throw new Regelverstoss('Unbekannte Aktion');
  if (r.phase !== 'spiel' || sitz !== r.amZug) throw new Regelverstoss('Nicht am Zug');
  if (!erlaubteKarten(r, sitz).includes(aktion.karte)) throw new Regelverstoss('Karte nicht erlaubt');

  const stapel = r.stapel.map((st, i) => (i === sitz ? nimmKarte(st, aktion.karte) : st));
  const stich = [...r.stich, { sitz, karte: aktion.karte }];
  if (stich.length < SITZE) return { ...r, stapel, stich, amZug: 1 - sitz };

  const spielart = r.spielart!;
  const gewinner = stich[stichGewinner(stich.map((g) => karteZu(g.karte)), spielart)]!.sitz;
  const augenStich = stich.reduce((s, g) => s + augen(karteZu(g.karte)), 0);
  const neu: Runde = {
    ...r,
    stapel: stapel.map(umdrehen),
    stich: [],
    amZug: gewinner,
    stiche: [...r.stiche, { karten: stich, gewinner }],
    augen: r.augen.map((a, s) => (s === gewinner ? a + augenStich : a)),
  };
  if (neu.stiche.length < 16) return neu;
  return { ...neu, phase: 'ende', ergebnis: werte(neu, spielart, regeln, rundeNr) };
}

// -- Partie --------------------------------------------------------------------

export function erstellePartie(
  regeln: Regeln,
  runden: number,
  seed: number,
  seedHex: string | null,
  botSitze: readonly number[],
): Partie {
  const p: Partie = {
    regeln,
    runden,
    seed,
    seedHex,
    rundeNr: 0,
    runde: null,
    punkte: [0, 0],
    verlauf: [],
    pause: false,
    weiter: [],
    botSitze: [...botSitze],
    verlassen: [],
    fertig: false,
  };
  return starteRunde(p);
}

/** Wer gibt: abwechselnd, Sitz 1 gibt zuerst, also kommt Sitz 0 zuerst raus. */
export const geberVon = (rundeNr: number): number => (rundeNr + 1) % SITZE;

function starteRunde(p: Partie): Partie {
  const rng = gabeRng(p.seed, p.seedHex, p.rundeNr);
  return { ...p, runde: neueRunde(geberVon(p.rundeNr), rng), pause: false, weiter: [] };
}

/** Menschen, die in der Abrechnung „Weiter“ tippen dürfen. */
export function pauseSitze(p: Partie): number[] {
  return [0, 1].filter((s) => !p.botSitze.includes(s) && !p.verlassen.includes(s));
}

export function beendePause(p: Partie): Partie {
  if (!p.pause) return p;
  if (p.rundeNr + 1 >= p.runden) return { ...p, pause: false, weiter: [], fertig: true };
  return starteRunde({ ...p, rundeNr: p.rundeNr + 1 });
}

export function partieAktionen(p: Partie, sitz: number): Aktion[] {
  if (p.fertig || !p.runde) return [];
  if (p.pause) return pauseSitze(p).includes(sitz) && !p.weiter.includes(sitz) ? [{ type: 'weiter' }] : [];
  return rundenAktionen(p.runde, sitz);
}

export function amZug(p: Partie): number | null {
  if (p.fertig || p.pause || !p.runde || p.runde.phase === 'ende') return null;
  return p.runde.amZug;
}

export function handeln(p: Partie, sitz: number, aktion: Aktion): Partie {
  if (p.fertig) throw new Regelverstoss('Die Partie ist vorbei');
  if (!aktion || typeof aktion !== 'object') throw new Regelverstoss('Keine Aktion');
  if (aktion.type === 'weiter') {
    if (!p.pause) throw new Regelverstoss('Keine Abrechnung offen');
    if (!pauseSitze(p).includes(sitz) || p.weiter.includes(sitz)) return p;
    const weiter = [...p.weiter, sitz];
    const offen = pauseSitze(p).filter((s) => !weiter.includes(s));
    return offen.length === 0 ? beendePause({ ...p, weiter }) : { ...p, weiter };
  }
  if (p.pause || !p.runde) throw new Regelverstoss('Gerade wird nicht gespielt');
  const runde = rundeHandeln(p.runde, sitz, aktion, p.regeln, p.rundeNr);
  if (runde.phase !== 'ende') return { ...p, runde };
  const e = runde.ergebnis!;
  const punkte = p.punkte.map((pk, s) => (s === e.gewinner ? pk + e.wert : pk));
  const next: Partie = { ...p, runde, punkte, verlauf: [...p.verlauf, e], pause: true, weiter: [] };
  // Sitzt kein Mensch mehr, der tippen könnte, wartet die Abrechnung nur auf
  // die Schaupause der Plattform.
  return next;
}

export function verlasse(p: Partie, sitz: number): Partie {
  if (p.verlassen.includes(sitz)) return p;
  const next = { ...p, verlassen: [...p.verlassen, sitz] };
  if (!next.pause) return next;
  const offen = pauseSitze(next).filter((s) => !next.weiter.includes(s));
  return offen.length === 0 && pauseSitze(next).length > 0 ? beendePause(next) : next;
}

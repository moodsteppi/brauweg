/**
 * Der Kart-Baukasten (Robin, 09.12.2026): Jedes Kart besteht aus drei Teilen —
 * Karosserie, Reifen und Gleiter. Je Gruppe gibt es drei Standardteile, die
 * jeder hat; weitere Teile gibt es nur im Shop (gegen Münzen oder Edelsteine,
 * nicht erspielt).
 *
 * **Es gibt keine Bestwahl, nur Spielstile.** Jedes Teil verschiebt die vier
 * Werte Tempo, Beschleunigung, Gewicht und Kurvenlage, und die Verschiebungen
 * eines Teils ergeben zusammen immer 0 (`teileAusgeglichen` prüft das im
 * Test). Wer mehr Höchsttempo will, bezahlt mit Anzug oder Kurven. Ein
 * Shop-Teil ist darum nie stärker als ein Standardteil, es sieht nur anders
 * aus — auch der Grund, warum der Server den Besitz am Tisch nicht prüft:
 * Wer sich ein fremdes Teil erschummelt, fährt nicht schneller.
 *
 * In der Physik wirkt die Wahl an genau EINER Stelle: `Kart.werte`
 * (physik.ts), ein Satz Faktoren um 1. Alles hier ist reine Logik ohne three
 * und ohne React, damit Modul-Vertrag und Tests es ohne Bühne laden können.
 */

import { t } from '../../i18n';

export type Teilgruppe = 'kart' | 'reifen' | 'gleiter';
export const TEILGRUPPEN: readonly Teilgruppe[] = ['kart', 'reifen', 'gleiter'];

/** Verschiebung der vier Werte durch ein Teil, je −2 … +2; die Summe eines Teils ist 0. */
export interface Teilwerte {
  readonly tempo: number;
  readonly beschleunigung: number;
  readonly gewicht: number;
  readonly kurven: number;
}

export interface Teil {
  readonly id: string;
  readonly gruppe: Teilgruppe;
  readonly name: string;
  /** Ein Halbsatz für Wahlphase und Shop: welcher Spielstil. Ein Getter, sonst fröre die Sprache beim Laden ein. */
  readonly stil: string;
  readonly werte: Teilwerte;
  /**
   * Nur im Shop zu haben; die Kennung im Katalog des Servers ist `kartteil-<id>`
   * (server/src/tischware.ts). Standardteile stehen dort nicht — sie gehören allen.
   */
  readonly shop?: true;
}

const w = (tempo: number, beschleunigung: number, gewicht: number, kurven: number): Teilwerte => ({ tempo, beschleunigung, gewicht, kurven });

/**
 * Der Katalog. Die erste Karosserie, die ersten Reifen und der erste Gleiter
 * sind das, was bis zum Baukasten alle fuhren — mit lauter Nullen, damit ein
 * Kart ohne Wahl genau so fährt wie vorher.
 */
export const TEILE: readonly Teil[] = [
  // --- Karosserien ---------------------------------------------------------
  { id: 'holz', gruppe: 'kart', name: 'Holzflitzer', get stil() { return t('kart.stil.ausgewogen'); }, werte: w(0, 0, 0, 0) },
  { id: 'eisbrecher', gruppe: 'kart', name: 'Eisbrecher', get stil() { return t('kart.stil.eisbrecher'); }, werte: w(1, -1, 2, -2) },
  { id: 'federflitzer', gruppe: 'kart', name: 'Federflitzer', get stil() { return t('kart.stil.federflitzer'); }, werte: w(-1, 1, -2, 2) },
  { id: 'goldfisch', gruppe: 'kart', name: 'Goldfisch-Racer', get stil() { return t('kart.stil.goldfisch'); }, werte: w(2, -1, 0, -1), shop: true },
  { id: 'schlitten', gruppe: 'kart', name: 'Weihnachtsschlitten', get stil() { return t('kart.stil.schlitten'); }, werte: w(-1, 2, -1, 0), shop: true },
  // --- Reifen ----------------------------------------------------------------
  { id: 'standard', gruppe: 'reifen', name: 'Messingräder', get stil() { return t('kart.stil.ausgewogen'); }, werte: w(0, 0, 0, 0) },
  { id: 'ballon', gruppe: 'reifen', name: 'Ballonreifen', get stil() { return t('kart.stil.ballon'); }, werte: w(-1, 1, 1, -1) },
  { id: 'slick', gruppe: 'reifen', name: 'Rennslicks', get stil() { return t('kart.stil.slick'); }, werte: w(1, -1, -1, 1) },
  { id: 'goldfelge', gruppe: 'reifen', name: 'Goldfelgen', get stil() { return t('kart.stil.goldfelge'); }, werte: w(1, 1, -1, -1), shop: true },
  // --- Gleiter ---------------------------------------------------------------
  { id: 'schirm', gruppe: 'gleiter', name: 'Streifenschirm', get stil() { return t('kart.stil.ausgewogen'); }, werte: w(0, 0, 0, 0) },
  { id: 'moewe', gruppe: 'gleiter', name: 'Möwenflügel', get stil() { return t('kart.stil.moewe'); }, werte: w(1, 0, 0, -1) },
  { id: 'drachen', gruppe: 'gleiter', name: 'Papierdrachen', get stil() { return t('kart.stil.drachen'); }, werte: w(0, 1, -1, 0) },
  { id: 'regenbogen', gruppe: 'gleiter', name: 'Regenbogenschirm', get stil() { return t('kart.stil.regenbogen'); }, werte: w(-1, 0, 0, 1), shop: true },
];

export interface Teilwahl {
  readonly kart: string;
  readonly reifen: string;
  readonly gleiter: string;
}

export const STANDARD_WAHL: Teilwahl = { kart: 'holz', reifen: 'standard', gleiter: 'schirm' };

export function teileDer(gruppe: Teilgruppe): readonly Teil[] {
  return TEILE.filter((t) => t.gruppe === gruppe);
}

export function teilMit(gruppe: Teilgruppe, id: string): Teil | undefined {
  return TEILE.find((t) => t.gruppe === gruppe && t.id === id);
}

/** Shop-Kennung eines Teils, wie sie im Katalog des Servers und in `account_cosmetic` steht. */
export const shopKennung = (t: Pick<Teil, 'id'>): string => `kartteil-${t.id}`;

/**
 * Macht aus irgendeiner Wahl eine gültige: Unbekanntes (ein älteres oder
 * neueres Gerät, ein Tippfehler im Netz) wird zum Standardteil der Gruppe.
 * So kann ein fremdes Gerät nie eine Bühne mit einem leeren Kart bauen.
 */
export function wahlPruefen(x: unknown): Teilwahl {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>;
  const eins = (g: Teilgruppe): string => (typeof o[g] === 'string' && teilMit(g, o[g] as string) ? (o[g] as string) : STANDARD_WAHL[g]);
  return { kart: eins('kart'), reifen: eins('reifen'), gleiter: eins('gleiter') };
}

/** Die Summe der Verschiebungen aller drei Teile (−6 … +6 je Wert). */
export function wahlWerte(wahl: Teilwahl): Teilwerte {
  const g = wahlPruefen(wahl);
  const teile = TEILGRUPPEN.map((gr) => teilMit(gr, g[gr])!);
  const summe = (k: keyof Teilwerte): number => teile.reduce((s, t) => s + t.werte[k], 0);
  return { tempo: summe('tempo'), beschleunigung: summe('beschleunigung'), gewicht: summe('gewicht'), kurven: summe('kurven') };
}

/**
 * Was die Physik vom Baukasten liest: Faktoren um 1. Klein gehalten, damit
 * Können vor Ausrüstung bleibt — das äußerste Kart (+6 Tempo) ist rund 6 %
 * schneller in der Spitze und zahlt dafür deutlich im Anzug und in Kurven.
 * `gewicht` liest das Rempeln: Schwere schieben Leichte weg.
 */
export interface Fahrwerte {
  /** Höchstfahrt-Faktor (nur das normale Höchsttempo, nicht Schub und Gras). */
  readonly tempo: number;
  /** Faktor auf das normale Gas, nicht auf den Schub. */
  readonly beschleunigung: number;
  /** Faktor auf die Lenkrate, im Drift auf dessen Grunddrehung. */
  readonly lenkung: number;
  /** Masse für Stöße: 1 = Standard, 0,7 … 1,3. */
  readonly gewicht: number;
}

export const NEUTRAL: Fahrwerte = { tempo: 1, beschleunigung: 1, lenkung: 1, gewicht: 1 };

export function fahrwerte(wahl: Teilwahl): Fahrwerte {
  const s = wahlWerte(wahl);
  return {
    tempo: 1 + 0.01 * s.tempo,
    beschleunigung: 1 + 0.06 * s.beschleunigung,
    lenkung: 1 + 0.035 * s.kurven,
    gewicht: 1 + 0.05 * s.gewicht,
  };
}

/** Balkenstufe 1–7 für die Anzeige: 4 ist die Mitte (Standard), jeder Punkt eine Stufe. */
export function balken(wert: number): number {
  return Math.max(1, Math.min(7, 4 + wert));
}

// ---------------------------------------------------------------------------
// Die letzte Wahl merken (Robin: „der Baukasten merkt sich die letzte Wahl")
// ---------------------------------------------------------------------------

const SCHLUESSEL = 'brauweg.kart.teile';

export function wahlLaden(besitz?: ReadonlySet<string>): Teilwahl {
  let roh: unknown = null;
  try {
    roh = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null');
  } catch {
    roh = null;
  }
  const wahl = wahlPruefen(roh);
  if (!besitz) return wahl;
  // Ein Shop-Teil, das (auf diesem Konto) nicht gekauft ist, fällt auf den Standard zurück.
  const eins = (g: Teilgruppe): string => {
    const t = teilMit(g, wahl[g])!;
    return !t.shop || besitz.has(shopKennung(t)) ? t.id : STANDARD_WAHL[g];
  };
  return { kart: eins('kart'), reifen: eins('reifen'), gleiter: eins('gleiter') };
}

export function wahlMerken(wahl: Teilwahl): void {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(wahlPruefen(wahl)));
  } catch {
    // Privater Modus ohne Speicher: dann eben jedes Mal der Standard.
  }
}

/**
 * Bots fahren reihum Standardteile — nur fürs Auge: Ihre Fahrwerte bleiben
 * neutral, sonst verstellte der Baukasten ihre Stärke, die über `motor` und
 * die Bot-Stufen fein abgestimmt ist. Aus Sitz und Saat, damit jedes Gerät
 * am Tisch dieselben Bot-Karts sieht.
 */
export function botWahl(sitz: number, saat = 0): Teilwahl {
  const n = (sitz * 7 + (saat >>> 0)) >>> 0;
  const aus = (g: Teilgruppe, k: number): string => {
    const liste = teileDer(g).filter((t) => !t.shop);
    return liste[k % liste.length]!.id;
  };
  return { kart: aus('kart', n), reifen: aus('reifen', n >>> 2), gleiter: aus('gleiter', n >>> 4) };
}

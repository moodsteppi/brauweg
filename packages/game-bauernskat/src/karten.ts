/**
 * Karten, Trumpf und Stichregeln für Bauernskat.
 *
 * Das ist dasselbe 32er-Blatt und dieselbe Rangfolge wie beim Skat. Die
 * Funktionen stehen hier trotzdem ein zweites Mal und werden nicht aus
 * `@brauweg/game-skat` geholt: `npm run build --workspaces` baut die Pakete
 * alphabetisch, nicht nach Abhängigkeit. `game-bauernskat` käme vor
 * `game-skat` dran und bräche auf einem frischen Rechner (und in der CI) mit
 * TS2307 ab (CLAUDE.md, „Vor Server- und Modultests erst die Spielpakete
 * bauen“). Kein anderes Spielpaket hängt an einem zweiten, und dabei bleibt es.
 *
 * Die Karten-Ids und Schlüssel (`CA` = Kreuz-Ass) sind dieselben wie beim
 * Skat. So zeigt der Client beide Spiele mit denselben Kartenbildern.
 */

export type Farbe = 'C' | 'S' | 'H' | 'D';
export type Wert = '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';

export interface Karte {
  readonly suit: Farbe;
  readonly rank: Wert;
  /** Laufende Nummer im ungemischten Blatt. Aktionen zeigen nur hierauf. */
  readonly id: number;
}

/** Kreuz, Pik, Herz, Karo. Die Reihenfolge ist die Stärke der Buben. */
export const FARBEN: readonly Farbe[] = ['C', 'S', 'H', 'D'];
export const WERTE: readonly Wert[] = ['7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];

export function blatt(): Karte[] {
  const karten: Karte[] = [];
  let id = 0;
  for (const suit of FARBEN) for (const rank of WERTE) karten.push({ suit, rank, id: id++ });
  return karten;
}

/** Das Blatt als feste Liste: Karte zur Id ohne Suche. */
export const BLATT: readonly Karte[] = blatt();

export function karteZu(id: number): Karte {
  const k = BLATT[id];
  if (!k) throw new Error(`Unbekannte Karte ${id}`);
  return k;
}

export const schluessel = (k: Karte): string => `${k.suit}${k.rank}`;

/** Ass 11, Zehn 10, König 4, Dame 3, Bube 2, sonst 0. Zusammen 120. */
export function augen(k: Karte): number {
  switch (k.rank) {
    case 'A': return 11;
    case 'T': return 10;
    case 'K': return 4;
    case 'Q': return 3;
    case 'J': return 2;
    default: return 0;
  }
}

export const summeAugen = (karten: readonly Karte[]): number => karten.reduce((s, k) => s + augen(k), 0);

/**
 * Die Spielarten. Kein Null: Das Quiz im Lernclub lehrt nur Farbe und Grand,
 * und Robin hat am 04.12.2026 die Skat-Wertung mit Grundwert gewählt, in der
 * ein Null keinen Platz hat.
 */
export type Spielart = Farbe | 'grand';
export const SPIELARTEN: readonly Spielart[] = ['C', 'S', 'H', 'D', 'grand'];

/** Grundwert wie beim Skat: Karo 9, Herz 10, Pik 11, Kreuz 12, Grand 24. */
export function grundwert(s: Spielart): number {
  return s === 'grand' ? 24 : { D: 9, H: 10, S: 11, C: 12 }[s];
}

export function istTrumpf(k: Karte, s: Spielart): boolean {
  if (k.rank === 'J') return true;
  return s !== 'grand' && k.suit === s;
}

/** Die Farbe, die eine Karte zum Bedienen zählt: Buben zählen als Trumpf. */
export function bedientFarbe(k: Karte, s: Spielart): Farbe | 'trumpf' {
  return istTrumpf(k, s) ? 'trumpf' : k.suit;
}

const FARB_RANG: Readonly<Record<Wert, number>> = { A: 6, T: 5, K: 4, Q: 3, '9': 2, '8': 1, '7': 0, J: -1 };

/** Stärke innerhalb der Trümpfe: Buben (Kreuz bis Karo) über der Trumpffarbe. */
export function trumpfStaerke(k: Karte, s: Spielart): number {
  if (!istTrumpf(k, s)) return -1;
  if (k.rank === 'J') return 100 - FARBEN.indexOf(k.suit);
  return 50 + FARB_RANG[k.rank];
}

/** Sticht `neu` die bisher beste Karte `beste` bei angespielter Farbe `farbe`? */
function sticht(neu: Karte, beste: Karte, s: Spielart, farbe: Farbe | 'trumpf'): boolean {
  const nt = istTrumpf(neu, s);
  const bt = istTrumpf(beste, s);
  if (nt || bt) return nt && bt ? trumpfStaerke(neu, s) > trumpfStaerke(beste, s) : nt;
  if (bedientFarbe(neu, s) !== farbe) return false;
  if (bedientFarbe(beste, s) !== farbe) return true;
  return FARB_RANG[neu.rank] > FARB_RANG[beste.rank];
}

/** Index der Karte, die den Stich gewinnt (in Legereihenfolge). */
export function stichGewinner(karten: readonly Karte[], s: Spielart): number {
  const farbe = bedientFarbe(karten[0]!, s);
  let beste = 0;
  for (let i = 1; i < karten.length; i++) if (sticht(karten[i]!, karten[beste]!, s, farbe)) beste = i;
  return beste;
}

/**
 * Erlaubte Karten aus dem, was offen zugänglich ist. Wer die angespielte
 * Farbe offen hat, muss sie legen. Verdeckte Karten zählen dabei nicht: Man
 * kennt sie ja selbst nicht (Quiz „Farbe oder Trumpf?“).
 */
export function erlaubt(offen: readonly Karte[], stich: readonly Karte[], s: Spielart): Karte[] {
  if (stich.length === 0) return [...offen];
  const farbe = bedientFarbe(stich[0]!, s);
  const bedienen = offen.filter((k) => bedientFarbe(k, s) === farbe);
  return bedienen.length > 0 ? bedienen : [...offen];
}

/** Sortierung für die Anzeige: Trümpfe zuerst, dann Kreuz, Pik, Herz, Karo. */
export function sortiere(karten: readonly Karte[], s: Spielart | null): Karte[] {
  const gruppe = (k: Karte): number => (s && istTrumpf(k, s) ? 0 : 1 + FARBEN.indexOf(k.suit));
  const staerke = (k: Karte): number => (s && istTrumpf(k, s) ? trumpfStaerke(k, s) : FARB_RANG[k.rank]);
  return [...karten].sort((a, b) => gruppe(a) - gruppe(b) || staerke(b) - staerke(a));
}

// -- Zufall für das Geben ----------------------------------------------------
// Wie beim Skat (deal.ts dort): Mit der geheimen Hex-Basis des Tisches läuft
// sfc32 auf 128 Bit, sonst ließe sich ein Zahlen-Seed aus den eigenen Karten
// durchprobieren. Der Zahlen-Seed bleibt nur für Tests.

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sfc32(a: number, b: number, c: number, d: number): () => number {
  return () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function worte(hex: string): [number, number, number, number] {
  const s = hex.replace(/[^0-9a-f]/gi, '').padEnd(32, '0').slice(0, 32);
  return [0, 8, 16, 24].map((i) => Number.parseInt(s.slice(i, i + 8), 16) >>> 0) as [number, number, number, number];
}

/** Zufallsquelle für die Gabe Nummer `zaehler` einer Partie. */
export function gabeRng(seed: number, seedHex: string | null, zaehler: number): () => number {
  if (!seedHex) return mulberry32((seed + zaehler * 0x9e3779b1) >>> 0);
  const [a, b, c, d] = worte(seedHex);
  const rng = sfc32(a ^ (zaehler + 1), b ^ Math.imul(zaehler + 1, 0x9e3779b1), c, d);
  for (let i = 0; i < 20; i++) rng();
  return rng;
}

export function mische<T>(feld: readonly T[], rng: () => number): T[] {
  const out = [...feld];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

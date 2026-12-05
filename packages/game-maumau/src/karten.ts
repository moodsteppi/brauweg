/**
 * Das Blatt für Mau-Mau: 32 Karten wie beim Skat, dieselben Ids und Schlüssel
 * (`CA` = Kreuz-Ass), damit der Client dieselben Kartenbilder zeigt.
 *
 * Steht hier ein drittes Mal und kommt nicht aus `@brauweg/game-skat` oder
 * `@brauweg/game-bauernskat`: Die Pakete werden alphabetisch gebaut, und kein
 * Spielpaket hängt an einem zweiten (Begründung in game-bauernskat/karten.ts).
 */

export type Farbe = 'C' | 'S' | 'H' | 'D';
export type Wert = '7' | '8' | '9' | 'T' | 'J' | 'Q' | 'K' | 'A';

export interface Karte {
  readonly suit: Farbe;
  readonly rank: Wert;
  /** Laufende Nummer im ungemischten Blatt. Aktionen zeigen nur hierauf. */
  readonly id: number;
}

/** Kreuz, Pik, Herz, Karo. */
export const FARBEN: readonly Farbe[] = ['C', 'S', 'H', 'D'];
export const WERTE: readonly Wert[] = ['7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];

export function blatt(): Karte[] {
  const karten: Karte[] = [];
  let id = 0;
  for (const suit of FARBEN) for (const rank of WERTE) karten.push({ suit, rank, id: id++ });
  return karten;
}

export const BLATT: readonly Karte[] = blatt();

export function karteZu(id: number): Karte {
  const k = BLATT[id];
  if (!k) throw new Error(`Unbekannte Karte ${id}`);
  return k;
}

export const schluessel = (k: Karte): string => `${k.suit}${k.rank}`;

/**
 * Strafpunkte für Karten, die beim Rundenende noch auf der Hand sind
 * (verbreitete Zählung): Bube 20, Ass 11, Zehn 10, König 4, Dame 3, sonst
 * der Augenwert der Zahl.
 */
export function strafwert(k: Karte): number {
  switch (k.rank) {
    case 'J': return 20;
    case 'A': return 11;
    case 'T': return 10;
    case 'K': return 4;
    case 'Q': return 3;
    case '9': return 9;
    case '8': return 8;
    default: return 7;
  }
}

/** Sortierung für die Hand: nach Farbe, darin nach Wert. */
export function sortiere(karten: readonly Karte[]): Karte[] {
  return [...karten].sort((a, b) => FARBEN.indexOf(a.suit) - FARBEN.indexOf(b.suit) || WERTE.indexOf(a.rank) - WERTE.indexOf(b.rank));
}

// -- Zufall für das Geben ----------------------------------------------------
// Wie beim Skat und Bauernskat: Mit der geheimen Hex-Basis des Tisches läuft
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

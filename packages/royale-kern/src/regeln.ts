// Göttingen Battle Royale: alle Stellschrauben an einem Ort (19.12.2026, Tom: „10 Spieler in einem angemessen großen Bereich,
// lila Zone mit Blitzen, man stirbt auch relativ doll, Absprung aus der Luft mit gutem Gleiten, drei Waffenplätze und ein Rucksack,
// Mülleimer looten wie Kisten in Fortnite“).
// Die Welt (Karte, Bewegung, Treffer, Kisten) kommt aus @brauweg/raid-kern — hier steht nur, was Battle Royale anders macht.
import type { Art } from '@brauweg/raid-kern/kampf';

/** Plätze je Runde: Menschen zuerst, der Rest Bots */
export const PLAETZE = 10;

/** Startkreis um die Göttinger Innenstadt (Datenkoordinaten wie raid-kern: x Ost, y Nord, Markt bei −127/498) */
export const MITTE = { x: -127, y: 498, streuung: 170 };

/**
 * Zonenablauf ab Rundenbeginn (Abflug): erst warten, dann in `schrumpfen` Sekunden auf den Radius `r`.
 * `schaden` gilt je Sekunde außerhalb, solange diese Stufe läuft — bewusst hoch („man stirbt auch relativ doll“):
 * Stufe 1 kostet in 25 s das ganze Leben, die letzte in 4 s.
 */
export interface ZonenStufe { warten: number; schrumpfen: number; r: number; schaden: number }
export const START_RADIUS = 330;
export const STUFEN: ZonenStufe[] = [
  { warten: 100, schrumpfen: 45, r: 190, schaden: 4 },
  { warten: 45, schrumpfen: 40, r: 110, schaden: 7 },
  { warten: 40, schrumpfen: 35, r: 55, schaden: 11 },
  { warten: 30, schrumpfen: 30, r: 22, schaden: 16 },
  { warten: 20, schrumpfen: 30, r: 0, schaden: 25 },
];

/** Abflug: Flugzeug quert den Startkreis in Tempo m/s, so hoch über dem höchsten Punkt der Linie */
export const FLUG = { tempo: 42, hoehe: 205, ueberstand: 120 };

/** Rucksack: was man höchstens trägt (Munition je Sorte, Heilung) */
export const RUCKSACK_MAX = { muni_p: 72, muni_s: 30, muni_g: 25, verband: 6, medkit: 3 } as const;
export type RucksackArt = keyof typeof RUCKSACK_MAX;

/** Heilen: Dauer in s, Leben dazu (Verband höchstens bis 75 – volle Heilung nur mit dem Erste-Hilfe-Kasten) */
export const HEILEN = { verband: { dauer: 2.4, plus: 30, bis: 75 }, medkit: { dauer: 5, plus: 100, bis: 100 } } as const;

/** Beute in Häusern je Haus (Wohnung wenig, Läden mehr), auf der Straße lose, in Mülleimern 1–2 Sachen */
export type Tabelle = [Art | null, number][];
export const BEUTE_HAUS: Tabelle = [
  ['pistole', 3], ['schrot', 1.6], ['gewehr', 0.9], ['machete', 1], ['brecheisen', 0.8],
  ['muni_p', 4], ['muni_s', 2.2], ['muni_g', 1.6], ['verband', 4], ['medkit', 1.1],
];
export const BEUTE_STRASSE: Tabelle = [
  ['pistole', 2], ['schrot', 0.8], ['machete', 0.6], ['brecheisen', 0.8], ['muni_p', 4], ['muni_s', 1.5], ['muni_g', 0.8], ['verband', 2.5],
];
/** Mülleimer: null = nur Müll (auch das soll vorkommen) */
export const BEUTE_EIMER: Tabelle = [
  [null, 1.2], ['muni_p', 3], ['muni_s', 1.4], ['muni_g', 1], ['verband', 2.6], ['medkit', 0.7], ['pistole', 1], ['schrot', 0.5], ['brecheisen', 0.4],
];
/** Mülleimer durchsuchen bis zu diesem Abstand (m) */
export const EIMER_REICHWEITE = 1.7;

/** Nach dem Ende so lange Wertung zeigen, dann neue Runde (Server) */
export const ENDE_PAUSE = 20;
/** Warteraum vor dem Start: so lange auf Freunde warten (Server), sobald der erste Mensch da ist */
export const WARTEN = 25;

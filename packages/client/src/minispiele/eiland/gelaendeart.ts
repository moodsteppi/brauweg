/**
 * Was die Zeichnung des Gelaendes ueber die Nachbarn wissen muss — ohne
 * React, damit es sich ohne DOM pruefen laesst (`gelaendeart.test.ts`).
 *
 * Das ist KEINE Regel: Ob ein Feld nehmbar ist, sagt weiterhin allein die
 * Sicht (`waehlbar`). Hier geht es nur darum, wo am Wasser ein Ufer
 * gezeichnet wird und in welche Richtung ein Fluss weiterlaeuft.
 */

/** Gelaendekennungen der Sicht (packages/game-eiland/src/karte.ts). */
export const GRAS = 0;
export const WASSER = 1;
export const BERG = 2;
/** Neu mit E5 (Flussfelder): Wiese mit Flussband, nehmbar fuer zwei Kacheln. */
export const FLUSS = 3;

export type GelaendeArt = 'gras' | 'wasser' | 'berg' | 'fluss';

export function gelaendeArt(art: number | null | undefined): GelaendeArt {
  if (art === WASSER) return 'wasser';
  if (art === BERG) return 'berg';
  if (art === FLUSS) return 'fluss';
  // Unbekanntes und `null` als Wiese: Seit der Nebel weg ist (E1, 06.12.2026)
  // liefert das Modul kein `null` mehr — ein Altstand soll trotzdem nicht als
  // Loch in der Karte erscheinen.
  return 'gras';
}

/**
 * Richtungen als Bits, im ANGEZEIGTEN Raster: oben 1, rechts 2, unten 4,
 * links 8. Dieselbe Reihenfolge wie im Uhrzeigersinn, damit eine Drehung um
 * 180 Grad einfach zwei Stellen weiterschiebt (`dreheRichtungen`).
 */
export const OBEN = 1;
export const RECHTS = 2;
export const UNTEN = 4;
export const LINKS = 8;

/**
 * Eine Bitmaske um 180 Grad gedreht: oben wird unten, rechts wird links.
 *
 * Die Karte wird fuer Sitz 1 gedreht gezeichnet (siehe `platzVon` in
 * Eiland.tsx). Was das Modul je Platz als Richtung liefert, gilt fuer die
 * ungedrehte Karte — ohne diese Drehung liefe jeder Fluss am eigenen Ende
 * ins Leere, und die Brueckenbalken laegen laengs statt quer.
 */
export function dreheRichtungen(maske: number): number {
  const m = maske & 0b1111;
  return ((m << 2) | (m >> 2)) & 0b1111;
}

/**
 * Wo ein Wasserfeld an Land grenzt — als Bitmaske im angezeigten Raster.
 *
 * `artAn(zeile, spalte)` liefert das Gelaende an einer ANGEZEIGTEN Stelle
 * (die Drehung steckt also schon darin), ausserhalb der Karte `undefined`.
 * Der Kartenrand ist offenes Meer und bekommt deshalb kein Ufer: Ein
 * Sandstreifen am Rand saehe aus, als ginge die Insel dort weiter.
 */
export function uferMaske(
  zeile: number,
  spalte: number,
  artAn: (zeile: number, spalte: number) => number | null | undefined,
): number {
  const land = (z: number, s: number): boolean => {
    const art = artAn(z, s);
    return art !== undefined && art !== null && art !== WASSER;
  };
  let maske = 0;
  if (land(zeile - 1, spalte)) maske |= OBEN;
  if (land(zeile, spalte + 1)) maske |= RECHTS;
  if (land(zeile + 1, spalte)) maske |= UNTEN;
  if (land(zeile, spalte - 1)) maske |= LINKS;
  return maske;
}

/**
 * Eine kleine, feste Streuung je Platz (0..n-1).
 *
 * Damit nicht jeder Berg und jede Welle gleich aussieht: Ein Raster aus
 * identischen Zeichen wirkt gestempelt — das erste, woran man eine
 * zusammengeklickte Karte erkennt. Fest aus der Platznummer und nicht aus
 * `Math.random`, sonst sprangen die Berge bei jedem Neuzeichnen.
 */
export function streuung(platz: number, n: number): number {
  // Knuths multiplikative Streuung; >>> 0 haelt die Zahl vorzeichenlos.
  const h = Math.imul(platz + 1, 2654435761) >>> 0;
  return (h >>> 7) % n;
}

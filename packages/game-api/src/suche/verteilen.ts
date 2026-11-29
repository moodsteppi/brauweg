/**
 * Unbekannte Karten auf Mitspieler verteilen — passend zu allem, was am Tisch
 * zu sehen war.
 *
 * Das ist der erste Schritt jeder Stichproben-Suche (Determinisierung): Der
 * Bot kennt nur seine eigene Hand. Fuer die Rechnung braucht er aber ganze
 * Tische. Also zieht er Verteilungen der unbekannten Karten, die mit allem
 * vertraeglich sind, was er gesehen hat — wer nicht bedient hat, hat die
 * Farbe nicht; wer „Re" gesagt hat, haelt eine Kreuz-Dame; wer im Skat 23
 * gereizt hat, hat ein Blatt dafuer.
 *
 * Das Verfahren ist bewusst schlicht: die am staerksten eingeschraenkten
 * Karten zuerst, jede an einen erlaubten Platz mit Wahrscheinlichkeit nach
 * freier Kapazitaet. Laeuft es fest, beginnt es neu. Das ist nicht exakt
 * gleichverteilt, aber nah genug — und die Abweichung ist klein gegen das,
 * was die Annahme „alle verbleibenden Verteilungen sind gleich wahrscheinlich"
 * ohnehin schon vereinfacht.
 */

import type { Zufallsquelle } from './zufall.js';

export interface VerteilAufgabe {
  /** Anzahl der unbekannten Karten. Karten heissen hier 0 … karten-1. */
  readonly karten: number;
  /** Wie viele Karten jeder Platz bekommt. Summe = karten. Hoechstens 31 Plaetze. */
  readonly kapazitaet: readonly number[];
  /** Je Karte die erlaubten Plaetze als Bitmaske (Bit i = Platz i). */
  readonly erlaubt: readonly number[];
  /**
   * Zusaetzliche Bedingung an die fertige Zuteilung, etwa „Sitz 2 haelt
   * mindestens eine Kreuz-Dame". Was hier abgelehnt wird, wird neu gezogen.
   */
  readonly pruefe?: (zuteilung: Int8Array) => boolean;
}

function bits(m: number): number {
  let n = 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
}

/**
 * Zieht eine Zuteilung: `ergebnis[k]` ist der Platz von Karte k. Null, wenn
 * nach `versuche` Anlaeufen keine passende gefunden wurde — dann sind die
 * Bedingungen widerspruechlich (etwa weil ein Mensch eine Ansage ohne Blatt
 * gemacht hat), und der Aufrufer lockert sie.
 */
export function verteileKarten(
  a: VerteilAufgabe,
  rng: Zufallsquelle,
  versuche = 60,
): Int8Array | null {
  const n = a.karten;
  const plaetze = a.kapazitaet.length;
  const zuteilung = new Int8Array(n);
  const frei = new Int32Array(plaetze);
  const reihe = new Int32Array(n);
  const schluessel = new Float64Array(n);

  for (let versuch = 0; versuch < versuche; versuch++) {
    // Reihenfolge: wenige erlaubte Plaetze zuerst, Gleichstand zufaellig.
    for (let k = 0; k < n; k++) {
      reihe[k] = k;
      schluessel[k] = bits(a.erlaubt[k]!) + rng() * 0.5;
    }
    const sortiert = Array.from(reihe).sort((x, y) => schluessel[x]! - schluessel[y]!);
    for (let p = 0; p < plaetze; p++) frei[p] = a.kapazitaet[p]!;

    let ok = true;
    for (const k of sortiert) {
      const m = a.erlaubt[k]!;
      let summe = 0;
      for (let p = 0; p < plaetze; p++) if (m & (1 << p)) summe += frei[p]!;
      if (summe === 0) {
        ok = false;
        break;
      }
      let r = rng() * summe;
      let gewaehlt = -1;
      for (let p = 0; p < plaetze; p++) {
        if (!(m & (1 << p)) || frei[p] === 0) continue;
        r -= frei[p]!;
        gewaehlt = p;
        if (r < 0) break;
      }
      zuteilung[k] = gewaehlt;
      frei[gewaehlt] = frei[gewaehlt]! - 1;
    }
    if (!ok) continue;
    if (a.pruefe && !a.pruefe(zuteilung)) continue;
    return zuteilung;
  }
  return null;
}

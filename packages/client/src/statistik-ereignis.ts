/**
 * Was nur der Client weiss, fuer die Tagesstatistik (05.12.2026; Server:
 * packages/server/src/http/statistik-routen.ts).
 *
 * Drei Meldungen: der Start (Besuch, mit Plattform), ein im Hub geoeffnetes
 * Spiel und ein Kalendertuerchen, das auf diesem Geraet zum ersten Mal
 * aufgeht. Nichts davon traegt eine Kennung, und hier wird nichts im
 * Browser abgelegt — dasselbe Muster wie der Werbelink-Besuch (herkunft.ts).
 * Scheitert eine Meldung, faellt nur eine Zaehlung aus; niemand sieht einen
 * Fehler.
 */

import { api } from './api';
import { inApp } from './laufzeit';

function plattform(): 'web' | 'ios' | 'android' {
  if (!inApp) return 'web';
  // Aeltere iOS-Huellen setzen `plattform` nicht (laufzeit.ts).
  return window.BRAUWEG_APP?.plattform === 'android' ? 'android' : 'ios';
}

function melde(ereignis: Parameters<typeof api.statistikEreignis>[0]): void {
  try {
    api.statistikEreignis(ereignis).catch(() => undefined);
  } catch {
    /* ohne Netz beim Start: nichts zu zaehlen */
  }
}

let besuchGemeldet = false;

/** Einmal je Seitenaufruf bzw. App-Start (main.tsx). */
export function meldeBesuch(): void {
  if (besuchGemeldet) return;
  besuchGemeldet = true;
  melde({ art: 'besuch', plattform: plattform() });
}

/** Ein Spiel aus dem Hub geoeffnet — Modulspiel wie lokales. */
export function meldeSpiel(spiel: string): void {
  melde({ art: 'spiel', spiel });
}

/** Ein Kalendertuerchen ging auf (nur beim ersten Mal auf diesem Geraet). */
export function meldeKalenderTuer(tag: number): void {
  melde({ art: 'kalender', tag });
}

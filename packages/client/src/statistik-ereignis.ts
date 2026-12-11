/**
 * Was nur der Client weiss, fuer die Tagesstatistik (05.12.2026; Server:
 * packages/server/src/http/statistik-routen.ts).
 *
 * Meldungen: der Start (Besuch, mit Plattform und seit dem 11.12.2026 mit dem
 * Herkunftstopf), ein im Hub geoeffnetes Spiel, ein Kalendertuerchen, das auf
 * diesem Geraet zum ersten Mal aufgeht — und seit dem 11.12.2026 die
 * Trichterschritte und der Weg bis zum ersten Spiel (docs/TRACKING.md).
 * Nichts davon traegt eine Kennung, und hier wird nichts im Browser abgelegt
 * — dasselbe Muster wie der Werbelink-Besuch (herkunft.ts). Scheitert eine
 * Meldung, faellt nur eine Zaehlung aus; niemand sieht einen Fehler.
 *
 * Wer im Banner „Zulassen“ gewaehlt hat, dessen Schritte und Spiele gehen
 * zusaetzlich als Einzelweg an analyse.ts (Stufe 2). Ohne Einwilligung tut
 * `analyseNotiere` nichts.
 */

import { type TrichterSchritt, api } from './api';
import { analyseEinrichten, analyseNotiere } from './analyse';
import { herkunft } from './herkunft';
import { quelleAus } from './herkunft-topf';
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

// ---------------------------------------------------------------------------
// Weg bis zum ersten Spiel: Klicks und Zeit seit dem Start, nur im Speicher.
// Gemeldet wird beim ersten geoeffneten Spiel, und auch dann nur als Zahl,
// die der Server in eine Stufe steckt — nie mit einer Kennung.
// ---------------------------------------------------------------------------

const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
let klicks = 0;
let wegGemeldet = false;

function zaehleKlick(): void {
  klicks += 1;
}

let besuchGemeldet = false;

/** Einmal je Seitenaufruf bzw. App-Start (main.tsx), nach `merkeHerkunft`. */
export function meldeBesuch(): void {
  if (besuchGemeldet) return;
  besuchGemeldet = true;
  const quelle = quelleAus(typeof document !== 'undefined' ? document.referrer : '', herkunft());
  melde({ art: 'besuch', plattform: plattform(), quelle });
  if (typeof document !== 'undefined') document.addEventListener('pointerdown', zaehleKlick, true);
  analyseEinrichten(quelle);
}

const gemeldeteSchritte = new Set<TrichterSchritt>();

/** Ein Trichterschritt — je Seitenaufruf hoechstens einmal. */
export function meldeSchritt(schritt: TrichterSchritt): void {
  // Auch fuer Stufe 2 nur einmal: `am_tisch` kommt mit jedem Tischfunk.
  if (gemeldeteSchritte.has(schritt)) return;
  gemeldeteSchritte.add(schritt);
  analyseNotiere('schritt', schritt);
  melde({ art: 'schritt', schritt });
}

/** Ein Spiel aus dem Hub geoeffnet — Modulspiel wie lokales. */
export function meldeSpiel(spiel: string): void {
  melde({ art: 'spiel', spiel });
  analyseNotiere('spiel', spiel);
  if (!wegGemeldet) {
    wegGemeldet = true;
    const jetzt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    melde({ art: 'weg', spiel, klicks, sekunden: Math.max(0, Math.round((jetzt - start) / 1000)) });
    meldeSchritt('spiel_geoeffnet');
    if (typeof document !== 'undefined') document.removeEventListener('pointerdown', zaehleKlick, true);
  }
}

/** Ein Kalendertuerchen ging auf (nur beim ersten Mal auf diesem Geraet). */
export function meldeKalenderTuer(tag: number): void {
  melde({ art: 'kalender', tag });
}

/**
 * Schalter zwischen „Golf neu" und dem alten Golf (docs/GOLF-NEU-UMSETZUNG.md,
 * Abschnitt 3) — gebaut wie der Schalter von Tafelrunde neu (Commit 684f4904).
 *
 * Seit dem 29.11.2026 ist Golf neu das normale Golf (Robin nach dem Test auf
 * staging). Das alte bleibt erreichbar: Wer die Seite einmal mit `?golf=alt`
 * öffnet, sieht es, bis er `?golf=neu` aufruft. Standard ist NEU.
 *
 * Gemerkt wird nur die Abweichung (`alt`). Ein gespeichertes `neu` stammt von
 * den Testern aus der Zeit, als der Schalter andersherum stand, und meint
 * dasselbe wie gar kein Eintrag.
 *
 * Diese Datei steht im Hauptpaket (App.tsx liest sie beim Laden). Deshalb
 * importiert sie nichts — vor allem nichts aus Physik, Bühne oder `three`.
 * Die Filter für Kurse und Bahnen stehen in `filter.ts`.
 */
const SCHLUESSEL = 'brauweg.golf';

/** Exportiert für den Test; die App liest einmal beim Laden (`golfNeu`). */
export function liesGolfSchalter(): boolean {
  if (typeof window === 'undefined') return true;
  let wunsch: string | null = null;
  try {
    wunsch = new URLSearchParams(window.location.search).get('golf');
  } catch {
    wunsch = null;
  }
  try {
    if (wunsch === 'alt') window.localStorage.setItem(SCHLUESSEL, 'alt');
    if (wunsch === 'neu') window.localStorage.removeItem(SCHLUESSEL);
    // Der Parameter gilt auch ohne Speicher (privates Fenster): Wer ihn
    // ausdrücklich setzt, bekommt seine Wahl, auch wenn sie sich beim
    // nächsten Aufruf nicht merken lässt.
    if (wunsch === 'alt') return false;
    if (wunsch === 'neu') return true;
    return window.localStorage.getItem(SCHLUESSEL) !== 'alt';
  } catch {
    // Ohne Speicher (gesperrt): das neue Golf, außer der Parameter sagt es anders.
    return wunsch !== 'alt';
  }
}

export const golfNeu = liesGolfSchalter();

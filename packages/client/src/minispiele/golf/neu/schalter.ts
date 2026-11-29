/**
 * Schalter für „Golf neu" (docs/GOLF-NEU-UMSETZUNG.md, Abschnitt 3) — gebaut
 * wie der Schalter von Tafelrunde neu (Commit 684f4904, `tafelrundeNeu.ts`).
 *
 * Golf geht nicht in den nächsten Release: Ohne Schalter bleibt das heutige
 * Golf, wie es ist. Wer das neue sehen will, öffnet die Seite einmal mit
 * `?golf=neu`; die Wahl bleibt im Browser gespeichert, `?golf=alt` nimmt sie
 * zurück. Standard ist ALT.
 *
 * Diese Datei steht im Hauptpaket (App.tsx liest sie beim Laden). Deshalb
 * importiert sie nichts — vor allem nichts aus Physik, Bühne oder `three`.
 * Die Filter für Kurse und Bahnen stehen in `filter.ts`.
 */
const SCHLUESSEL = 'brauweg.golf';

/** Exportiert für den Test; die App liest einmal beim Laden (`golfNeu`). */
export function liesGolfSchalter(): boolean {
  if (typeof window === 'undefined') return false;
  let wunsch: string | null = null;
  try {
    wunsch = new URLSearchParams(window.location.search).get('golf');
  } catch {
    wunsch = null;
  }
  try {
    if (wunsch === 'neu') window.localStorage.setItem(SCHLUESSEL, 'neu');
    if (wunsch === 'alt') window.localStorage.removeItem(SCHLUESSEL);
    // Der Parameter gilt auch ohne Speicher (privates Fenster): Wer ihn
    // ausdrücklich setzt, soll das neue Golf sehen, auch wenn es sich beim
    // nächsten Aufruf nicht merken lässt.
    if (wunsch === 'neu') return true;
    if (wunsch === 'alt') return false;
    return window.localStorage.getItem(SCHLUESSEL) === 'neu';
  } catch {
    // Ohne Speicher (gesperrt): das alte Golf, außer der Parameter sagt es anders.
    return wunsch === 'neu';
  }
}

export const golfNeu = liesGolfSchalter();

/**
 * Schalter für die neue Startseite mit Gruppe (Robin, 29.11.2026) — gebaut
 * wie der Schalter von Golf neu (`minispiele/golf/neu/schalter.ts`).
 *
 * Die neue Startseite ist zuerst eine KLICK-PROBE: Gruppe, Einladen, Modus
 * wählen, Freunde und Emotes laufen mit Beispiel-Freunden, damit alle sie
 * neben der heutigen Startseite vergleichen können. Wer sie sehen will, öffnet
 * die Seite einmal mit `?startseite=neu`; die Wahl bleibt im Browser,
 * `?startseite=alt` nimmt sie zurück. Standard ist ALT.
 *
 * Steht im Hauptpaket (GameSelect liest sie beim Laden) und importiert darum
 * nichts.
 */
const SCHLUESSEL = 'brauweg.startseite';

/** Exportiert für den Test; die App liest einmal beim Laden (`startseiteNeu`). */
export function liesStartseitenSchalter(): boolean {
  if (typeof window === 'undefined') return false;
  let wunsch: string | null = null;
  try {
    wunsch = new URLSearchParams(window.location.search).get('startseite');
  } catch {
    wunsch = null;
  }
  try {
    if (wunsch === 'neu') window.localStorage.setItem(SCHLUESSEL, 'neu');
    if (wunsch === 'alt') window.localStorage.removeItem(SCHLUESSEL);
    // Der Parameter gilt auch ohne Speicher (privates Fenster).
    if (wunsch === 'neu') return true;
    if (wunsch === 'alt') return false;
    return window.localStorage.getItem(SCHLUESSEL) === 'neu';
  } catch {
    return wunsch === 'neu';
  }
}

export const startseiteNeu = liesStartseitenSchalter();

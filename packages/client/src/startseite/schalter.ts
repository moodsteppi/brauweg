/**
 * Schalter für die neue Startseite mit Gruppe (Robin, 29.11.2026) — gebaut
 * wie der Schalter von Golf neu (`minispiele/golf/neu/schalter.ts`).
 *
 * Seit dem 29.11.2026 nachmittags ist die neue Startseite der STANDARD
 * (Robin: „das ist die Startseite, die jetzt erstmal Standard ist, die andere
 * noch unter Alt erreichbar“). Wer die alte sehen will, öffnet die Seite
 * einmal mit `?startseite=alt`; die Wahl bleibt im Browser,
 * `?startseite=neu` nimmt sie zurück.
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
    if (wunsch === 'alt') window.localStorage.setItem(SCHLUESSEL, 'alt');
    if (wunsch === 'neu') window.localStorage.removeItem(SCHLUESSEL);
    // Der Parameter gilt auch ohne Speicher (privates Fenster).
    if (wunsch === 'alt') return false;
    if (wunsch === 'neu') return true;
    return window.localStorage.getItem(SCHLUESSEL) !== 'alt';
  } catch {
    return wunsch !== 'alt';
  }
}

export const startseiteNeu = liesStartseitenSchalter();

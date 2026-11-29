/**
 * Probe-Weiche fuer den neuen Grundpinguin (Robin, 30.11.2026): Der Pinguin
 * `basis` ist neu gebaut — Form aus der lokalen KI, Farben sauber gesetzt,
 * Kappe, Brille und Abzeichen als echte Teile (figuren3d/lokal/
 * pinguin-hybrid.py). Bevor er Standard wird, soll Robin ihn im Spiel sehen.
 *
 * `?pinguin=neu` schaltet ihn ein und merkt sich das im Browser,
 * `?pinguin=alt` nimmt es zurueck — gebaut wie `schalter.ts`. Ohne Parameter
 * und ohne Merker bleibt der bisherige Pinguin.
 *
 * Importiert nichts, damit `lobby.ts` es ohne Kreis einbinden kann.
 */
const SCHLUESSEL = 'brauweg.pinguin';

/** Exportiert fuer den Test; die App liest einmal beim Laden (`pinguinNeu`). */
export function liesPinguinSchalter(): boolean {
  if (typeof window === 'undefined') return false;
  let wunsch: string | null = null;
  try {
    wunsch = new URLSearchParams(window.location.search).get('pinguin');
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

export const pinguinNeu = liesPinguinSchalter();

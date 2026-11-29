/**
 * Neuer oder alter Kartentisch — der Wunsch des Geräts.
 *
 * Robin vergleicht beide auf staging, deshalb lässt sich der alte Tisch mit
 * `?kartentisch=alt` zurückholen und mit `=neu` wieder abstellen — dasselbe
 * Muster wie `?golf=alt`. Der Wunsch bleibt am Gerät.
 *
 * Eine eigene, winzige Datei, weil `App.tsx` sie schon beim Start lädt: Die
 * Tische selbst kommen erst später nach (`lazy`), und wer den Link öffnet und
 * dann erst an einen Tisch geht, hätte den Parameter unterwegs verloren.
 */

const MERKER = 'brauweg.kartentisch';

/** `?kartentisch=alt|neu` aus der Adresse übernehmen. */
export function kartentischWunschMerken(): void {
  try {
    const wunsch = new URLSearchParams(window.location.search).get('kartentisch');
    if (wunsch === 'alt' || wunsch === 'neu') localStorage.setItem(MERKER, wunsch);
  } catch {
    /* Gesperrte Seitendaten: dann gilt der Standard. */
  }
}

export function kartentischNeu(): boolean {
  kartentischWunschMerken();
  try {
    return localStorage.getItem(MERKER) !== 'alt';
  } catch {
    return true;
  }
}

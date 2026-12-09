/**
 * Das Querformat am PC (Robin, 09.12.2026: „Alles quer“, im PC-Client UND auf
 * der Webseite am PC). Statt der Handyspalte steht dann der Rahmen aus den
 * Entwürfen: Navigation oben, Freundesleiste rechts, der Inhalt breit.
 *
 * Ob es gilt, entscheidet `index.html` einmal beim Laden mit der Klasse
 * `html.hub-breit` (feiner Zeiger, kein Tablet, abschaltbar mit
 * `?hubbreit=aus`). Dazu muss das Fenster quer und breit genug sein — das
 * ändert sich beim Ziehen am Fenster, darum hört der Haken auf die
 * Medienabfrage. Dieselbe Abfrage steht in `screens/hub-breit.css` und
 * `screens/pc-rahmen.css`: Wer sie ändert, ändert sie dort mit.
 */

import { useSyncExternalStore } from 'react';

export const BREIT_ABFRAGE = '(orientation: landscape) and (min-width: 1100px)';

function abfrage(): MediaQueryList | null {
  return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(BREIT_ABFRAGE) : null;
}

export function istBreit(): boolean {
  if (typeof document === 'undefined') return false;
  const html = document.documentElement.classList;
  return html.contains('hub-breit') && !html.contains('tablet') && (abfrage()?.matches ?? false);
}

function abonnieren(melden: () => void): () => void {
  const a = abfrage();
  a?.addEventListener('change', melden);
  return () => a?.removeEventListener('change', melden);
}

/** true, solange der breite PC-Rahmen gilt. */
export function useBreit(): boolean {
  return useSyncExternalStore(abonnieren, istBreit, () => false);
}

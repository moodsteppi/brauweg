/** Wie fein dieses Gerät zeichnet. Warteraum und Spielfläche müssen dieselbe Antwort bekommen. */
import type { Guete } from './modelle/schnittstellen';

const ABLAGE = 'schuhkarton-guete';

export function ersteGuete(): Guete {
  const gewuenscht = new URLSearchParams(location.search).get('guete');
  if (gewuenscht === 'hoch' || gewuenscht === 'niedrig') return gewuenscht;
  try { if (sessionStorage.getItem(ABLAGE) === 'niedrig') return 'niedrig'; } catch { /* Ohne Ablage wird eben neu gemessen. */ }
  return globalThis.matchMedia?.('(pointer: coarse)').matches ? 'niedrig' : 'hoch';
}
export function merkeNiedrig(): void {
  try { sessionStorage.setItem(ABLAGE, 'niedrig'); } catch { /* siehe ersteGuete */ }
}

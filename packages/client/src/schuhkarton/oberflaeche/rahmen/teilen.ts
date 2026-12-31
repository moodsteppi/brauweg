import type { Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';

import { tf } from '../../../i18n/einsetzen';
import { apiBase } from '../../../laufzeit';

export const raumLink = (l: Lobby): string => `${apiBase || location.origin}/schuhkarton?raum=${l.code}`;

export type Geteilt = 'geteilt' | 'kopiert' | 'nein';
/** Am Handy das Teilen-Blatt des Geräts, sonst die Zwischenablage; so machen es die anderen Spiele mit eigener Seite auch. */
export async function teileRaum(l: Lobby): Promise<Geteilt> {
  const url = raumLink(l);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'Schuhkarton', text: tf('schuhkarton.einladung', { code: l.code }), url }); return 'geteilt'; }
    catch (e) { if ((e as { name?: string }).name === 'AbortError') return 'geteilt'; /* Verboten: dann eben kopieren. */ }
  }
  try { await navigator.clipboard.writeText(url); return 'kopiert'; } catch { return 'nein'; }
}

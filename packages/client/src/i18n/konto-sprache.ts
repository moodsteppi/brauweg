/**
 * Sprachwahl zwischen Gerät und Konto.
 *
 * Gewöhnlich gilt, was am Konto steht: Das ist auf jedem Gerät gleich. Kam eine
 * Wahl dort aber nicht an, stellte der nächste Start sie wieder zurück — wer
 * auf Englisch umgestellt hatte, sah wieder Deutsch. Die Produktion vor dem
 * Update-Tag weist `PATCH /api/me` immer ab (dort hängt die Sperre für das
 * Profilbild), und die App läuft bis dahin gegen sie.
 *
 * Deshalb merkt sich das Gerät, für welches Konto noch eine Wahl offen ist.
 * Solange das so ist, gilt die Wahl des Geräts, und jeder Start versucht das
 * Speichern noch einmal.
 */

import { api } from '../api';
import { setzeSprachwahl, sprachwahl, type Sprache, type Sprachwahl } from './index';

/** Konto, dessen Sprachwahl noch nicht am Server steht. */
const SCHLUESSEL_OFFEN = 'brauweg.sprache.offen';

let konto: string | null = null;

function offenFuer(): string | null {
  try {
    return localStorage.getItem(SCHLUESSEL_OFFEN);
  } catch {
    return null;
  }
}

function merkeOffen(kontoId: string | null): void {
  try {
    if (kontoId === null) localStorage.removeItem(SCHLUESSEL_OFFEN);
    else localStorage.setItem(SCHLUESSEL_OFFEN, kontoId);
  } catch {
    /* Ohne Speicher hält auch die Wahl selbst nur bis zum Neuladen. */
  }
}

/**
 * Sobald `/api/me` da ist. `null` heißt „Automatisch"; `undefined` ist ein
 * Server, der das Feld noch nicht kennt — dann bleibt, was im Gerät steht.
 */
export function uebernimmKontoSprache(kontoId: string, amKonto: Sprache | null | undefined): void {
  konto = kontoId;
  if (amKonto === undefined) return;
  if (offenFuer() === kontoId) {
    speichereSprache(sprachwahl()).catch(() => undefined);
    return;
  }
  // Die offene Wahl eines anderen Kontos geht dieses nichts an.
  merkeOffen(null);
  setzeSprachwahl(amKonto ?? 'auto');
}

/** Die Wahl ans Konto geben. Wirft, wenn der Server sie nicht nimmt; dann bleibt sie offen. */
export async function speichereSprache(neu: Sprachwahl): Promise<void> {
  merkeOffen(konto);
  await api.setSprache(neu === 'auto' ? null : neu);
  // Wurde inzwischen weiter umgestellt, ist die neuere Wahl noch offen.
  if (sprachwahl() === neu) merkeOffen(null);
}

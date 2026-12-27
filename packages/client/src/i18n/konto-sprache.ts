/**
 * Sprachwahl zwischen Gerät und Konto.
 *
 * Gewöhnlich gilt, was am Konto steht: Das ist auf jedem Gerät gleich. Kam eine
 * Wahl dort aber nicht an, stellte der nächste Start sie wieder zurück — wer
 * auf Englisch umgestellt hatte, sah wieder Deutsch. Die Produktion vor dem
 * Update-Tag weist `PATCH /api/me` immer ab (dort hängt die Sperre für das
 * Profilbild), und die App läuft bis dahin gegen sie.
 *
 * Deshalb merkt sich das Gerät, für welches Konto noch eine Wahl offen ist und
 * was dort stand, als sie fiel. Solange das Konto noch genau so steht, gilt die
 * Wahl des Geräts, und jeder Start versucht das Speichern noch einmal. Steht
 * dort inzwischen etwas anderes, wurde an einem anderen Gerät neuer gewählt —
 * dann gilt das.
 */

import { api } from '../api';
import { setzeSprachwahl, sprachwahl, type Sprache, type Sprachwahl } from './index';

/** Eine Wahl, die noch nicht am Server steht (`marke` unten). */
const SCHLUESSEL_OFFEN = 'brauweg.sprache.offen';

/** Das angemeldete Konto und was der Server dafür zuletzt gemeldet oder angenommen hat. */
let konto: string | null = null;
let stand: Sprachwahl = 'auto';

function marke(): string | null {
  return konto === null ? null : `${konto} ${stand}`;
}

function gemerkt(): string | null {
  try {
    return localStorage.getItem(SCHLUESSEL_OFFEN);
  } catch {
    return null;
  }
}

function merke(offen: string | null): void {
  try {
    if (offen === null) localStorage.removeItem(SCHLUESSEL_OFFEN);
    else localStorage.setItem(SCHLUESSEL_OFFEN, offen);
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
  stand = amKonto ?? 'auto';
  if (amKonto === undefined) return;
  if (gemerkt() === marke()) {
    speichereSprache(sprachwahl()).catch(() => undefined);
    return;
  }
  // Nichts offen, oder die offene Wahl ist überholt oder gehört einem anderen Konto.
  merke(null);
  setzeSprachwahl(stand);
}

/** Die Wahl ans Konto geben. Wirft, wenn der Server sie nicht nimmt; dann bleibt sie offen. */
export async function speichereSprache(neu: Sprachwahl): Promise<void> {
  const fuer = konto;
  merke(marke());
  await api.setSprache(neu === 'auto' ? null : neu);
  if (konto !== fuer) return;
  stand = neu;
  // Wurde inzwischen weiter umgestellt, ist die neuere Wahl noch offen.
  merke(sprachwahl() === neu ? null : marke());
}

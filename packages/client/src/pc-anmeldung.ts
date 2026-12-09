/**
 * `/pc-anmeldung` — die beiden Hälften der Anmeldung über den Browser
 * (server/src/http/pc-anmeldung-routen.ts erklärt den ganzen Ablauf):
 *
 * - `?c=<prüfwert>` im **Browser**: Der angemeldete Nutzer bestätigt.
 * - `#code=…&v=…` im **PC-Client**: Die Hülle hat den Rückweg-Link bekommen
 *   und lädt diese Seite mit Code und eigenem Geheimnis. Im Fragment, damit
 *   beides nie in einem Serverprotokoll steht.
 *
 * Eigenes kleines Modul wie kontolink.ts: App.tsx liest es vor dem ersten
 * Bild, und der Schirm selbst soll nicht ins Hauptpaket.
 */

export type PcAnmeldungZiel =
  | { readonly art: 'freigeben'; readonly c: string }
  | { readonly art: 'einloesen'; readonly code: string; readonly v: string };

const PRUEFWERT = /^[A-Za-z0-9_-]{43}$/;
const TEIL = /^[A-Za-z0-9_-]{16,128}$/;

export function lesePcAnmeldung(
  ort: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location,
): PcAnmeldungZiel | null {
  const pfad = ort.pathname.replace(/\/+$/, '');
  if (pfad !== '/pc-anmeldung') return null;
  const fragment = new URLSearchParams(ort.hash.replace(/^#/, ''));
  const code = fragment.get('code') ?? '';
  const v = fragment.get('v') ?? '';
  if (TEIL.test(code) && TEIL.test(v)) return { art: 'einloesen', code, v };
  const c = new URLSearchParams(ort.search).get('c') ?? '';
  if (PRUEFWERT.test(c)) return { art: 'freigeben', c };
  return null;
}

/** Code und Geheimnis aus der Adresszeile nehmen — nach dem Lesen. */
export function pcAnmeldungAufraeumen(): void {
  window.history.replaceState(null, '', '/');
}

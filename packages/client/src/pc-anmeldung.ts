/**
 * `/pc-anmeldung` — die beiden Hälften der Anmeldung über den Browser
 * (server/src/http/pc-anmeldung-routen.ts erklärt den ganzen Ablauf):
 *
 * - `?c=<prüfwert>` im **Browser**: Der angemeldete Nutzer bestätigt.
 *   `&k=staging` kommt von der Staging-Fassung der Hülle: Der Rückweg geht
 *   dann an `broweggames-staging://` (apps/windows/src/regeln.cjs).
 * - `#code=…&v=…` im **PC-Client**: Die Hülle hat den Rückweg-Link bekommen
 *   und lädt diese Seite mit Code und eigenem Geheimnis. Im Fragment, damit
 *   beides nie in einem Serverprotokoll steht.
 *
 * Eigenes kleines Modul wie kontolink.ts: App.tsx liest es vor dem ersten
 * Bild, und der Schirm selbst soll nicht ins Hauptpaket.
 */

export type PcAnmeldungZiel =
  | { readonly art: 'freigeben'; readonly c: string; readonly schema: PcSchema }
  | { readonly art: 'einloesen'; readonly code: string; readonly v: string };

/** Nur diese zwei: Das Schema landet in `location.href`. */
export type PcSchema = 'broweggames' | 'broweggames-staging';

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
  const suche = new URLSearchParams(ort.search);
  const c = suche.get('c') ?? '';
  const schema: PcSchema = suche.get('k') === 'staging' ? 'broweggames-staging' : 'broweggames';
  if (PRUEFWERT.test(c)) return { art: 'freigeben', c, schema };
  return null;
}

/** Code und Geheimnis aus der Adresszeile nehmen — nach dem Lesen. */
export function pcAnmeldungAufraeumen(): void {
  window.history.replaceState(null, '', '/');
}

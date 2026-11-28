/**
 * Der Bahnkatalog, mit dem „Golf neu" rechnet: alle Bahnen, die dieser Stand
 * kennt — die alten UND die neuen.
 *
 * Eine eigene Datei, weil die neuen Bahnen gerade erst entstehen (Paket D,
 * `karten/neu/`). Bis sie im Katalog `KARTEN` stehen, kommt die Probebahn
 * „Das Burgtor" (Burghof 1) von Hand dazu. Liefert der Katalog sie selbst,
 * fällt der Zusatz hier still weg — doppelt wird keine Kennung.
 *
 * Der ganze Katalog und nicht nur die neuen Bahnen: Wer mit Schalter an
 * einen ALTEN Tisch zurückkehrt („Weiterspielen"), soll dessen Bahnen auch
 * auflösen können.
 */

import type { Karte } from '../karte';
import { KARTEN } from '../karten';
import { BURGTOR } from './probe-bahn';

function mitZusatz(katalog: readonly Karte[], zusatz: readonly Karte[]): readonly Karte[] {
  const bekannt = new Set(katalog.map((k) => k.id));
  const fehlend = zusatz.filter((k) => !bekannt.has(k.id));
  return fehlend.length === 0 ? katalog : [...katalog, ...fehlend];
}

export const GOLF_NEU_KARTEN: readonly Karte[] = mitZusatz(KARTEN, [BURGTOR]);

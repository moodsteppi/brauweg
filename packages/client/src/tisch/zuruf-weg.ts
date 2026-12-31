/**
 * Wo es einen Zuruf gibt, der dem Konto noch nicht gehört.
 *
 * Auf der Webseite nennt der Tisch den Shop. In der App führt dieser Verweis
 * ins Leere: Der Shop-Reiter dort verkauft keine Zurufe, und Apple wertet
 * einen Hinweis auf etwas, das es nicht gibt, als unfertige App (Guideline
 * 2.1). Gegen Münzen gibt es Zurufe in der App nur im Spind, Fach „Zurufe“.
 *
 * Das Fach hängt am Umfang: Den Spind öffnet nur das neue Profil
 * (`startseite-gruppe`), das Fach nur das Kisten-Rework (`kistenNeu`). Fehlt
 * eins davon, bleibt in der App ein Satz ohne Ort.
 *
 * Eine Funktion und kein Wert, weil der Umfang erst mit `/api/me` kommt.
 */

import { kistenNeu } from '../kisten/kisten';
import { inApp } from '../laufzeit';
import { startseiteNeu } from '../startseite/schalter';
import { imUmfang } from '../umfang';

/**
 * Schlüssel des Satzes für die App — oder null auf der Webseite, dort gilt
 * der eigene Text des Tisches.
 */
export function zurufTextApp(): 'tisch.zuruf.spind' | 'tisch.zuruf.zu' | null {
  if (!inApp) return null;
  return startseiteNeu && imUmfang('startseite-gruppe') && kistenNeu() ? 'tisch.zuruf.spind' : 'tisch.zuruf.zu';
}

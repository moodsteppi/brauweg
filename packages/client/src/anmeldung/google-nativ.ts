/**
 * „Mit Google anmelden" in der iOS-App: die Absprache mit der Huelle.
 *
 * Im Web zeichnet Googles Bibliothek (GIS) den Knopf und oeffnet ein Popup
 * (anbieter.ts). Im WKWebView geht beides nicht: Google lehnt eingebettete
 * WebViews ab („disallowed_useragent"). Die Huelle oeffnet deshalb ein
 * Systemfenster (ASWebAuthenticationSession, apps/ios/Brauweg/GoogleAnmeldung.swift),
 * holt dort das ID-Token und gibt es hierher zurueck. Was danach kommt, ist
 * derselbe Weg wie im Web: `/api/auth/google`, der Server prueft `aud` gegen
 * die iOS-Client-ID (GOOGLE_IOS_CLIENT_ID) statt gegen die Web-ID.
 *
 * Die iOS-Client-ID kommt zur Laufzeit vom Server (`/api/auth/google/config`,
 * Feld `iosClientId`), nicht aus dem App-Build: So laesst sie sich auf Railway
 * setzen oder tauschen, ohne dass Apple einen neuen Build pruefen muss.
 *
 * **Huelle → Client, im Vorspann:** `window.BRAUWEG_APP.google === true`.
 * Aeltere Builds lassen es weg — dann gibt es in der App keinen Google-Knopf,
 * wie bisher.
 *
 * **Client → Huelle:** `window.BrauwegNativ.googleAnmelden(clientId, nonce)`
 * mit der Nonce des Servers (`POST /api/auth/nonce`). Google schreibt sie
 * unveraendert ins ID-Token, der Server loest sie dort ein.
 *
 * **Huelle → Client:** ein Ereignis, `detail` ist entweder `{ idToken }` oder
 * `{ fehler: 'abgebrochen' | 'fehlgeschlagen' }` (Huelle.googleSkript). Wer
 * hier etwas aendert, aendert es dort mit.
 */

export const GOOGLE_EREIGNIS = 'brauweg:google-anmeldung';

export type GoogleNativAntwort = { readonly idToken: string } | 'abgebrochen' | 'fehlgeschlagen';

/** Prueft, was die Huelle meldet — sie ist eine Grenze wie das Netz. */
export function leseGoogleAntwort(wert: unknown): GoogleNativAntwort {
  if (typeof wert !== 'object' || wert === null) return 'fehlgeschlagen';
  const { idToken, fehler } = wert as { idToken?: unknown; fehler?: unknown };
  if (fehler === 'abgebrochen') return 'abgebrochen';
  if (typeof idToken !== 'string' || idToken.length === 0 || idToken.length > 8192) return 'fehlgeschlagen';
  return { idToken };
}

/** Kann diese Huelle das Systemfenster fuer Google oeffnen? */
export function kannGoogleNativ(ziel: Window = window): boolean {
  return ziel.BRAUWEG_APP?.google === true && typeof ziel.BrauwegNativ?.googleAnmelden === 'function';
}

/**
 * Oeffnet das Systemfenster und wartet auf das ID-Token.
 *
 * `null`: abgebrochen — kein Fehler, nur kein Ergebnis. Ein echter Fehlschlag
 * wirft, damit er dort angezeigt wird, wo jede andere Anmeldemeldung steht.
 * Ohne Zeitlimit, aus demselben Grund wie bei Apple (apple-nativ.ts): Die
 * Huelle antwortet in jedem Fall, auch wenn das Fenster weggewischt wird.
 */
export function googleNativAnmelden(clientId: string, nonce: string, ziel: Window = window): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const hoeren = (ereignis: Event): void => {
      ziel.removeEventListener(GOOGLE_EREIGNIS, hoeren);
      const antwort = leseGoogleAntwort((ereignis as CustomEvent<unknown>).detail);
      if (antwort === 'abgebrochen') resolve(null);
      else if (antwort === 'fehlgeschlagen') reject(new Error('googleNativFehlgeschlagen'));
      else resolve(antwort.idToken);
    };
    ziel.addEventListener(GOOGLE_EREIGNIS, hoeren);
    try {
      ziel.BrauwegNativ!.googleAnmelden!(clientId, nonce);
    } catch (fehler) {
      ziel.removeEventListener(GOOGLE_EREIGNIS, hoeren);
      reject(fehler instanceof Error ? fehler : new Error(String(fehler)));
    }
  });
}

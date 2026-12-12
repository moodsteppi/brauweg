/**
 * Wo der Client gerade laeuft.
 *
 * Im Browser liegt alles unter derselben Herkunft: Der Server liefert den
 * gebauten Client selbst aus, `/api` und `/ws` treffen denselben Ursprung,
 * und das Sitzungs-Cookie kommt von allein mit. Daran aendert sich hier
 * nichts — alles unten faellt im Browser auf genau das bisherige Verhalten
 * zurueck.
 *
 * In der iOS-Huelle liegt der Client im App-Paket und wird unter
 * `brauweg://app` ausgeliefert, der Server steht im Netz. Das sind zwei
 * Herkuenfte, und WebKit gibt einer fremden Herkunft weder das Cookie noch
 * dem WebSocket eines mit. Die App traegt ihr Sitzungstoken deshalb selbst:
 * im `Authorization`-Kopf, am WebSocket als Unterprotokoll hinter der Marke
 * `brauweg-token`.
 *
 * Die Huelle legt `window.BRAUWEG_APP` an, bevor die erste Zeile des Clients
 * laeuft. Fehlt es, ist dies ein Browser.
 */

import { imUmfang } from './umfang';

declare global {
  interface Window {
    BRAUWEG_APP?: {
      /** Basisadresse des Servers, z.B. https://www.brauweg-spielen.de */
      apiBase: string;
      /** Welche Huelle (seit der Android-Huelle; aeltere iOS-Builds lassen es weg). */
      plattform?: 'android' | 'ios';
      /** Kann diese Huelle Push? Nur dann lohnt `BrauwegNativ.pushErlauben()`. */
      push?: boolean;
      /** Kann diese Huelle „Mit Apple anmelden" nativ? (anmeldung/apple-nativ.ts) */
      apple?: boolean;
      /**
       * Das letzte Push-Token — fuer den, der erst nach dem Ereignis
       * `brauweg:push-token` hinsieht (apps/android, Huelle.pushTokenSkript).
       */
      pushToken?: { plattform: 'android' | 'ios'; token: string };
      /**
       * Tisch einer angetippten Mitteilung, bis der Client ihn abholt
       * (mitteilung-antippen.ts; iOS: Huelle.tischSkript).
       */
      pushTisch?: { tableId: string; gameId: string };
      /**
       * Bevorzugte Sprachen der App (BCP 47, wichtigste zuerst). Freiwillig:
       * Fehlt es, gilt `navigator.languages` (geraeteSprachen unten).
       */
      sprachen?: string[];
      /**
       * Was die Hülle nativ kann (Namen aus bruecke/vertrag.json). Android
       * sagt es seit 1.3, iOS ab dem Brückenvertrag; fehlt es, prüft
       * bruecke/index.ts den Weg selbst.
       */
      faehigkeiten?: string[];
    };
  }
}

const huelle = typeof window === 'undefined' ? undefined : window.BRAUWEG_APP;

/** Laeuft der Client in der nativen Huelle? */
export const inApp = huelle !== undefined;

/**
 * Die Brücke des PC-Clients (apps/windows/src/vorab.cjs).
 *
 * Bewusst getrennt von `BRAUWEG_APP`: Die PC-Hülle lädt die Webseite selbst,
 * gleiche Herkunft, Cookie wie im Browser. Für alles, was `inApp` regelt
 * (Token, Edelsteine), ist sie ein Browser — sie kann nur ein paar Dinge mehr.
 */
export interface PcBruecke {
  readonly version: string;
  readonly plattform: 'windows';
  imBrowserOeffnen(adresse: string): Promise<void>;
  /** Startet die Anmeldung im Standardbrowser (Google, Apple) — siehe PcAnmeldung.tsx. */
  imBrowserAnmelden?(): Promise<void>;
  vollbild(an: boolean): Promise<void>;
  beiUpdate(rueckruf: (version: string) => void): void;
  updateEinspielen(): Promise<void>;
}

declare global {
  interface Window {
    BRAUWEG_PC?: PcBruecke;
  }
}

/** Die Brücke, falls dies der PC-Client ist — sonst undefined. */
export const pcClient: PcBruecke | undefined = typeof window === 'undefined' ? undefined : window.BRAUWEG_PC;

/**
 * Edelsteine zeigen? In der App vorerst nicht (Emile, 22.10.2026): Dort wird
 * nur mit erspielten Münzen gekauft. Der Server lehnt Edelstein-Käufe aus der
 * App ebenfalls ab (`nurMuenzenInApp`).
 *
 * Auf der Webseite haengt es am Umfang (`shop`, umfang.ts). Darum eine
 * Funktion und kein Wert: Der Umfang kommt erst mit `/api/me`, also nach dem
 * Laden dieser Datei — ein Wert stuende fest, bevor er bekannt ist.
 */
export function mitEdelsteinen(): boolean {
  return !inApp && imUmfang('shop');
}

/**
 * Die bevorzugten Sprachen des Geräts, wichtigste zuerst (z.B. `['de-DE', 'en']`).
 *
 * Hier und nicht in i18n, weil es dieselbe Frage ist wie alles andere in
 * dieser Datei: Was sagt die Umgebung, in der der Client läuft? Gibt die
 * Hülle eine eigene Liste mit (`BRAUWEG_APP.sprachen`), gilt die — sie kennt
 * die Spracheinstellung der App, die iOS je App getrennt vom System führt.
 * Sonst `navigator.languages`; das liefert auch die WebView beider Hüllen.
 * Ohne `window` (Tests im Node) ist die Liste leer, die Erkennung nimmt dann
 * ihre Vorgabe.
 */
export function geraeteSprachen(): readonly string[] {
  if (huelle?.sprachen?.length) return huelle.sprachen;
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages?.length) return navigator.languages;
  return navigator.language ? [navigator.language] : [];
}

/** Vorsatz aller API-Aufrufe. Im Browser leer, also dieselbe Herkunft. */
export const apiBase = (huelle?.apiBase ?? '').replace(/\/+$/, '');

/**
 * Eine Adresse, die der Server liefert (`avatarUrl: '/api/avatars/…'`), als
 * Bildquelle.
 *
 * Der Server schreibt seine Adressen ohne Herkunft, weil der Browser sie
 * auf derselben aufloest. In der App zeigte `/api/…` ins App-Paket — dort
 * liegt kein Profilbild, und statt des Gesichts stand ein leerer Kasten.
 * Im Browser ist `apiBase` leer, die Adresse bleibt also Zeichen fuer
 * Zeichen dieselbe. Adressen ausserhalb von `/api/` (Pinguine, Karten)
 * liegen im Paket und bleiben, wie sie sind.
 */
export function serverAdresse(pfad: string): string;
export function serverAdresse(pfad: string | null | undefined): string | null;
export function serverAdresse(pfad: string | null | undefined): string | null {
  if (!pfad) return pfad ?? null;
  return apiBase && pfad.startsWith('/api/') ? `${apiBase}${pfad}` : pfad;
}

/**
 * Marke, hinter der das Token als Unterprotokoll mitgeht. Muss zu
 * `TOKEN_PROTOKOLL` im Server passen.
 */
const TOKEN_PROTOKOLL = 'brauweg-token';

const TOKEN_SCHLUESSEL = 'brauweg.sitzung';

/**
 * Das Sitzungstoken der App, oder null.
 *
 * Nur in der Huelle. Im Browser gibt es hier bewusst nichts zu holen: Die
 * Sitzung liegt dort im HttpOnly-Cookie, wo kein Skript sie erreicht.
 */
export function sessionToken(): string | null {
  if (!inApp) return null;
  return localStorage.getItem(TOKEN_SCHLUESSEL);
}

export function setSessionToken(token: string | null): void {
  if (!inApp) return;
  if (token) localStorage.setItem(TOKEN_SCHLUESSEL, token);
  else localStorage.removeItem(TOKEN_SCHLUESSEL);
}

/** Adresse des WebSockets. */
export function wsUrl(): string {
  if (!apiBase) {
    const schema = location.protocol === 'https:' ? 'wss' : 'ws';
    return `${schema}://${location.host}/ws`;
  }
  return `${apiBase.replace(/^http/, 'ws')}/ws`;
}

/**
 * Unterprotokolle des Handshakes.
 *
 * Leer im Browser — dort traegt das Cookie die Sitzung, und ein Client, der
 * ein Unterprotokoll anbietet, das der Server nicht bestaetigt, bricht die
 * Verbindung selbst ab.
 */
export function wsProtokolle(): string[] {
  const token = sessionToken();
  return token ? [TOKEN_PROTOKOLL, token] : [];
}

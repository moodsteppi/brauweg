/**
 * Konfiguration aus der Umgebung.
 *
 * Bewusst streng: Fehlt in Produktion ein Geheimnis, faehrt der Server nicht
 * hoch. Ein Server, der mit einem Standardschluessel startet, ist schlimmer
 * als einer, der gar nicht startet.
 */

import { leseZugang } from './http/zugangsschutz.js';
import { parseStaffEmails } from './staff.js';

/**
 * Bundle-ID der iOS-App (`PRODUCT_BUNDLE_IDENTIFIER` in apps/ios/project.yml).
 * Wer sie dort aendert, aendert sie hier — sonst weist der Server jede
 * Apple-Anmeldung aus der App als fremd ab.
 */
export const APPLE_APP_ID_VORGABE = 'de.broweg.brauweg-spielen';

export interface Config {
  readonly env: 'development' | 'test' | 'production';
  /**
   * Welche Ausgabe hier laeuft. Rein zur Kennzeichnung in der Oberflaeche —
   * Rechte haengen NICHT daran, sondern am Konto (siehe entitlements.ts).
   * Sonst waere ein falsch gesetzter Dienst gleichbedeutend mit einem
   * geschenkten Premium fuer alle.
   */
  readonly stage: 'production' | 'staging' | 'development';
  readonly port: number;
  readonly databaseUrl: string;
  /** Basis fuer Links in E-Mails, z.B. https://brauweg-spielen.de */
  readonly publicUrl: string;
  readonly cookieSecure: boolean;
  readonly sessionTtlDays: number;
  /** Absender und Schluessel des Versanddienstes. Fehlt er, wird protokolliert. */
  readonly resendApiKey: string | null;
  readonly mailFrom: string;
  /**
   * Adressen, die als Testkonto gelten (Komma-getrennt in STAFF_EMAILS).
   * Beim Start abgeglichen; wer heruntergenommen wird, verliert das Merkmal.
   */
  readonly staffEmails: readonly string[];
  /**
   * Schluessel fuer den Abruf der Feldherr-Mitschnitte
   * (docs/FELDHERR-DIAGNOSE.md). Ohne ihn geht der Abruf nur ueber ein
   * angemeldetes Testkonto — der uebliche Weg. Er ist der Ausweg fuer eine
   * Ausgabe ohne Testkonto und bewusst NICHT vorbelegt: Ein
   * Standardschluessel waere schlimmer als gar keiner.
   */
  readonly diagnoseSchluessel: string | null;
  /**
   * Schluessel, mit dem der bro-server die Werbelink-Summen abruft
   * (`HERKUNFT_SCHLUESSEL`, src/herkunft.ts). Wie beim Diagnoseschluessel
   * nicht vorbelegt und erst ab 20 Zeichen gueltig; ohne ihn ist die
   * Auswertung zu, gezaehlt wird trotzdem.
   */
  readonly herkunftSchluessel: string | null;
  /**
   * Schluessel, mit dem der bro-server das brotool-Dashboard fuellt und
   * Muenz-Codes erzeugt (`TEAM_SCHLUESSEL`, http/team-routen.ts). Wie der
   * Herkunftsschluessel erst ab 20 Zeichen gueltig; ohne ihn sind die
   * Team-Routen zu.
   */
  readonly teamSchluessel: string | null;
  /**
   * OAuth-Client-ID fuer "Mit Google anmelden" (GOOGLE_CLIENT_ID). Ohne sie
   * gibt es den Knopf nicht; E-Mail+Passwort geht immer.
   */
  readonly googleClientId: string | null;
  /**
   * "Mit Google anmelden" in der iOS-App: die OAuth-Client-ID vom Typ iOS
   * (GOOGLE_IOS_CLIENT_ID). Google sperrt Anmeldungen im WKWebView, deshalb
   * oeffnet die Huelle ein Systemfenster (GoogleAnmeldung.swift) und holt das
   * Token fuer DIESE ID, nicht fuer die Web-ID. Ohne sie gibt es Google in der
   * App nicht; im Web aendert sich nichts.
   */
  readonly googleIosClientId: string | null;
  /**
   * "Mit Apple anmelden": die Services ID aus dem Apple-Entwicklerkonto
   * (APPLE_CLIENT_ID). Ohne sie gibt es den Knopf nicht.
   */
  readonly appleClientId: string | null;
  /**
   * "Mit Apple anmelden" in der iOS-App: deren Bundle-ID (APPLE_APP_ID). Der
   * native Dialog stellt das Token fuer sie aus, nicht fuer die Services ID.
   * Vorbelegt, weil sie kein Geheimnis ist und in apps/ios/project.yml fest
   * steht; leer gesetzt schaltet es den Weg aus der App ab.
   */
  readonly appleAppId: string | null;
  /**
   * Bei Apple eingetragene Return-URL (APPLE_REDIRECT_URI). Ohne Angabe
   * `${PUBLIC_URL}/api/auth/apple/rueckweg` — Apple verlangt sie auch im
   * Popup-Modus und schickt die Antwort an ihre Herkunft, sie muss also zur
   * Adresse passen, unter der die Seite laeuft. Laeuft sie unter mehreren
   * Domains (brauweg-spielen.de und broweggames.de), nennt die Variable je
   * Domain eine URL, durch Komma getrennt; `/api/auth/apple/config` waehlt
   * die zur Anfrage passende (siehe `waehleAppleRueckweg`).
   */
  readonly appleRedirectUri: string | null;
  /**
   * Inhalt von apple-developer-domain-association.txt
   * (APPLE_DOMAIN_ASSOCIATION) — nur, falls Apple den Domain-Nachweis
   * verlangt. Ausgeliefert unter /.well-known/.
   */
  readonly appleDomainVerknuepfung: string | null;
  /**
   * Ziel-URL fuer das Feedback-Widget (nur Staging, siehe FeedbackWidget.tsx
   * im Client): `https://server.broweg.de/rueckmeldung`, der Eingang des
   * Broweg-Issueboards. Fehlt sie, meldet der Feedback-Endpunkt einen Fehler
   * statt still zu verwerfen — ein abgeschicktes Feedback soll nie unbemerkt
   * verschwinden.
   */
  readonly feedbackZielUrl: string | null;
  /**
   * Zugangsschutz fuer staging (STAGING_ZUGANG=name:passwort): Die Webseite
   * fragt nach Name und Passwort; App, Gesundheitspruefung und
   * Verknuepfungsdateien bleiben frei (http/zugangsschutz.ts). Ungesetzt:
   * offen, wie in Produktion.
   */
  readonly stagingZugang: string | null;
  /** `Authorization: Bearer …` fuer obige URL — dort `FEEDBACK_SCHLUESSEL`. */
  readonly feedbackZielToken: string | null;
}

function required(name: string, fallbackInDev?: string): string {
  const value = process.env[name];
  if (value) return value;
  if (fallbackInDev !== undefined && process.env.NODE_ENV !== 'production') {
    return fallbackInDev;
  }
  throw new Error(`${name} ist nicht gesetzt`);
}

export function loadConfig(): Config {
  const env = (process.env.NODE_ENV ?? 'development') as Config['env'];
  // Ohne Schraegstrich am Ende: Die Mail-Links haengen `/verify` an, und
  // `https://…de//verify` ist eine andere Adresse.
  const publicUrl = required('PUBLIC_URL', 'http://localhost:5173').trim().replace(/\/+$/, '');

  const stage = ((): Config['stage'] => {
    const gesetzt = process.env.STAGE;
    if (gesetzt === 'production' || gesetzt === 'staging' || gesetzt === 'development') {
      return gesetzt;
    }
    return env === 'production' ? 'production' : 'development';
  })();

  return {
    env,
    stage,
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: required('DATABASE_URL'),
    publicUrl,
    cookieSecure: publicUrl.startsWith('https://'),
    sessionTtlDays: Number(process.env.SESSION_TTL_DAYS ?? 30),
    // Roh durchgereicht: Ob leer, fehlend oder gesetzt, entscheidet und
    // BENENNT `waehleMailer` (mail/index.ts). Ein leerer Wert sah beim Start
    // bis zum 23.09.2026 aus wie eine fehlende Variable.
    resendApiKey: process.env.RESEND_API_KEY ?? null,
    // Leer zaehlt wie nicht gesetzt: Ein leerer Absender ginge sonst als
    // `from: ""` an Resend und scheiterte erst beim ersten Versand.
    mailFrom: process.env.MAIL_FROM?.trim() || 'Brauweg <noreply@brauweg-spielen.de>',
    staffEmails: parseStaffEmails(process.env.STAFF_EMAILS),
    // Ein zu kurzer Schluessel ist schlimmer als keiner: Er sieht nach
    // Schutz aus und ist in Minuten durchprobiert. Dann lieber zu.
    diagnoseSchluessel:
      (process.env.DIAGNOSE_SCHLUESSEL ?? '').length >= 20
        ? (process.env.DIAGNOSE_SCHLUESSEL as string)
        : null,
    herkunftSchluessel:
      (process.env.HERKUNFT_SCHLUESSEL ?? '').length >= 20
        ? (process.env.HERKUNFT_SCHLUESSEL as string)
        : null,
    teamSchluessel:
      (process.env.TEAM_SCHLUESSEL ?? '').length >= 20 ? (process.env.TEAM_SCHLUESSEL as string) : null,
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? null,
    googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID?.trim() || null,
    appleClientId: process.env.APPLE_CLIENT_ID || null,
    appleAppId: (process.env.APPLE_APP_ID ?? APPLE_APP_ID_VORGABE) || null,
    appleRedirectUri:
      process.env.APPLE_REDIRECT_URI ||
      (process.env.APPLE_CLIENT_ID ? `${publicUrl.replace(/\/+$/, '')}/api/auth/apple/rueckweg` : null),
    appleDomainVerknuepfung: process.env.APPLE_DOMAIN_ASSOCIATION || null,
    feedbackZielUrl: process.env.FEEDBACK_ZIEL_URL ?? null,
    stagingZugang: leseZugang(process.env.STAGING_ZUGANG),
    feedbackZielToken: process.env.FEEDBACK_ZIEL_TOKEN ?? null,
  };
}

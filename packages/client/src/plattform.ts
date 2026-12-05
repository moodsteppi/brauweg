/**
 * Auf welcher Plattform der Client läuft — und was es dort gibt.
 *
 * Bis zum 05.12.2026 hieß jede Weiche `inApp`: 107 Stellen in 39 Dateien,
 * jede mit ihrem eigenen Grund im Kommentar daneben. Seit es neben der
 * iOS-App auch die Android-App gibt, reicht „App oder nicht" nicht mehr
 * (Apple-Anmeldung gibt es nur unter iOS, Google bald nur unter Android),
 * und welche Funktion wo fehlt, ließ sich nur mit `grep` beantworten.
 *
 * Jetzt steht es hier in EINER Tabelle, und der Bildschirm fragt
 * `kann('shop')`. `inApp` (laufzeit.ts) bleibt für die Technik der Hülle:
 * Token statt Cookie, Serveradresse vor `/api`, Push-Ereignisse. Welche
 * Dateien es noch benutzen dürfen, prüft `plattform.test.ts`.
 *
 * Die Werte bilden das Verhalten vom 05.12.2026 ab (docs/release/
 * ios-web-abgleich.md) plus zwei Teamentscheide vom 04.12.: Android = iOS
 * bis auf die Anmeldung, und Google-Anmeldung auf Android als Vorschau.
 * **Eine Änderung hier ist eine Produktentscheidung** — und sie kommt in
 * eine App erst mit deren nächstem Build (CLAUDE.md, Regel 8). Was sich ohne
 * neuen Build schalten lassen muss, gehört in den Server (`FREIGABE`,
 * `UMFANG`), nicht hierher.
 */

import { inApp } from './laufzeit';
import { imUmfang } from './umfang';

export type Plattform = 'web' | 'ios' | 'android';

/**
 * - `an` — gibt es.
 * - `aus` — gibt es nicht, kein Einstieg, kein Hinweis.
 * - `vorschau` — der Einstieg ist zu sehen, tut aber noch nichts außer
 *   einem „kommt bald" (DESIGN.md: zeigen, was kommt, statt es zu
 *   verstecken). Für `kann()` zählt es als nicht da.
 */
export type Stufe = 'an' | 'aus' | 'vorschau';

type JePlattform = Readonly<Record<Plattform, Stufe>>;

const NUR_WEB: JePlattform = { web: 'an', ios: 'aus', android: 'aus' };
const NUR_APPS: JePlattform = { web: 'aus', ios: 'an', android: 'an' };

/**
 * DIE Tabelle. Je Funktion: wo sie es gibt — und im Kommentar, warum
 * nicht überall. `UMFANG` (umfang.ts) kommt auf der Webseite noch dazu und
 * nimmt nur weg: `kann('shop') && imUmfang('shop')`.
 */
export const FUNKTIONEN = {
  /** Würfelglanz: nur in den Apps (Server: `plattformen` in der Meta). Auf der Webseite nur auf Staging zum Testen — das steht in app-sichtbar.ts. */
  wuerfelglanz: NUR_APPS,
  /** Partykiste in Statistik und „Deine Spiele": Trinkspiel, in den Apps nirgends zu sehen (Emile, 22.10.2026). Ob sie spielbar ist, sagt der Server (`FREIGABE`). */
  partykiste: NUR_WEB,
  /** Shop-Reiter, Plus-Knöpfe, Wappen kaufen, Verweis bei gesperrten Paketen. Apple 3.1.1: keine Käufe in der App (Emile, 22.10.2026). */
  shop: NUR_WEB,
  /** Edelsteine anzeigen und damit kaufen. Der Server lehnt Edelstein-Käufe aus den Apps ab (`nurMuenzenInApp`). */
  edelsteine: NUR_WEB,
  /** Gutscheincode einlösen (CodeEinloesen.tsx) — ein Kauf auf Umwegen, Apple 3.1.1. */
  codeEinloesen: NUR_WEB,
  /** Apple-Anmeldung: im Web über das Apple-SDK, in iOS über den Systemdialog. Android hat keinen. */
  appleAnmelden: { web: 'an', ios: 'an', android: 'aus' },
  /**
   * Google-Anmeldung: im Web über Google Identity Services. Unter Android
   * kommt sie nativ; bis die Client-ID da ist, steht der Knopf als Vorschau
   * (Teamentscheid 04.12.2026). Unter iOS gibt es sie nicht.
   */
  googleAnmelden: { web: 'an', ios: 'aus', android: 'vorschau' },
  /**
   * Apple und Google über ihre Web-Bibliotheken (Popup, Weiterleitung). In
   * den Hüllen geht das nicht: Der Client läuft dort unter einer eigenen
   * Herkunft, die keiner der beiden als Ziel kennt.
   */
  anbieterImBrowser: NUR_WEB,
  /** Push-Mitteilungen, Glocke im Profil, Antippen führt an den Tisch. Web-Push gibt es nicht. Ob die Hülle Push kann, sagt zusätzlich `BRAUWEG_APP.push`. */
  mitteilungen: NUR_APPS,
  /** Eigenes Profilbild hochladen: Nutzerinhalt ohne Prüfung, Apple 1.2. Anzeigen geht überall. */
  profilbildHochladen: NUR_WEB,
  /** Geburtstag im Profil samt Geschenk. */
  geburtstag: NUR_WEB,
  /** Clankrieg. */
  clankrieg: NUR_WEB,
  /** Flying Bro wird quer gespielt; die Hüllen stehen dort hochkant (Spezifikation Flying Bro). */
  flyingbro: NUR_WEB,
  /** Pro-Subway (Runner): in den Apps nur zur Abstimmung (Server: `abstimmModiFuer`). */
  prosubway: NUR_WEB,
  /** Der Block mit dem Kommenden (Mehrkampf, Werwolf …) unter „Alle". */
  vorschauBlock: NUR_WEB,
  /** Die zugeklappte Liste „Kommt bald" — in den Apps statt des Vorschau-Blocks. */
  kommtBaldListe: NUR_APPS,
  /** Namen und Texte der Apps: Filler heißt „Farbduell", der Kalender sagt „Neu in der App". */
  appTexte: NUR_APPS,
  /** Helle Statusleiste im Farbduell. Im Browser färbt `theme-color` die Adressleiste — dort soll sie bleiben, wie sie ist. */
  helleKopfzeile: NUR_APPS,
  /** Rechtstexte in einem neuen Tab. In den Apps öffnet die Hülle sie selbst (sonst tut der Tipp gar nichts). */
  rechtstexteNeuerTab: NUR_WEB,
} as const satisfies Record<string, JePlattform>;

export type Funktion = keyof typeof FUNKTIONEN;

/**
 * Funktionen aus dem Abgleich (docs/release/ios-web-abgleich.md), die es
 * inzwischen überall gibt und die deshalb keine Weiche mehr haben. Stehen
 * hier, damit niemand sie in der Tabelle vermisst und eine Weiche dazu neu
 * erfindet.
 */
export const UEBERALL = [
  'lernpfad', 'clanwort', 'browort', 'kartenmanufaktur', 'werkstatt3d', 'pinguinKarte',
  'kleiderschrank', 'klanghalle', 'rangliste', 'aufgaben', 'trophaeenweg', 'freunde',
  'melden', 'kontoLoeschen',
] as const;

/**
 * Welche Plattform. Aus `BRAUWEG_APP.plattform`; ältere iOS-Hüllen lassen
 * das Feld weg (es kam mit der Android-Hülle) und sind deshalb `ios`.
 * Eine Funktion, kein Wert: Die Proben ersetzen `inApp` mit `vi.mock`, und
 * ein beim Laden berechneter Wert sähe den Ersatz nicht.
 */
export function plattform(): Plattform {
  if (!inApp) return 'web';
  return typeof window !== 'undefined' && window.BRAUWEG_APP?.plattform === 'android' ? 'android' : 'ios';
}

/** Die Stufe einer Funktion hier — für Einstiege, die eine Vorschau zeigen. */
export function stufe(funktion: Funktion, auf: Plattform = plattform()): Stufe {
  return FUNKTIONEN[funktion][auf];
}

/** Gibt es die Funktion hier? `vorschau` zählt als nein. */
export function kann(funktion: Funktion, auf: Plattform = plattform()): boolean {
  return stufe(funktion, auf) === 'an';
}

/**
 * Edelsteine zeigen? In den Apps nicht (Emile, 22.10.2026): Dort wird nur
 * mit erspielten Münzen gekauft. Der Server lehnt Edelstein-Käufe aus den
 * Apps ebenfalls ab (`nurMuenzenInApp`).
 *
 * Auf der Webseite hängt es am Umfang (`shop`, umfang.ts). Darum eine
 * Funktion und kein Wert: Der Umfang kommt erst mit `/api/me`, also nach dem
 * Laden dieser Datei — ein Wert stünde fest, bevor er bekannt ist. Bis zum
 * 05.12.2026 stand sie in laufzeit.ts.
 */
export function mitEdelsteinen(): boolean {
  return kann('edelsteine') && imUmfang('shop');
}

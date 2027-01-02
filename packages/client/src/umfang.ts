/**
 * Was diese Ausgabe anbietet — der Umfang aus dem Server (`UMFANG`,
 * packages/server/src/umfang.ts), mitgeliefert in `/api/me`.
 *
 * Der Client entscheidet hier nichts: Er merkt sich die Liste und blendet
 * die Einstiege aus, die nicht darin stehen. Gesperrt ist ein Teil trotzdem
 * im Server; ohne diese Stelle stuende nur ein Knopf da, der „gibt es hier
 * nicht" meldet.
 *
 * Die Spiele der Registry brauchen das nicht — die liefert der Server
 * gleich gefiltert (`/api/games`). Gefragt wird hier nach den Funktionen
 * daneben: kartenmanufaktur, flyingbro, browort, clanwort, lernpfad, prosubway,
 * clankrieg, clanchat, shop, abstimmung, profilbild, figur, geburtstag —
 * und nach zwei Spielen, deren Einstieg nicht aus `/api/games` kommt:
 * `doppelkopf` (die Übungsrunde im Lernpfad) und `brocooked` (läuft allein
 * ohne Tisch, also ohne Route, die der Server sperren könnte). Dazu `schuhkarton`
 * (Route /schuhkarton): Der Server meldet dafür ohne Freigabe das Gateway gar nicht erst an. Der Umfang ist eine Obergrenze: Die bestehenden
 * Weichen (`inApp` …) gelten weiter, er nimmt nur weg.
 *
 * Ein Modulwert und kein React-Zustand, weil jeder Bildschirm, der fragt,
 * erst nach `/api/me` erscheint — und `/api/me` setzt ihn (api.ts).
 */

import { PROTOKOLL } from '@brauweg/schuhkarton-kern/jagd/fassung';

import { inApp } from './laufzeit';

let frei: ReadonlySet<string> | null = null;

/**
 * Den Umfang aus `/api/me` uebernehmen. `null` oder fehlend heisst alles an:
 * so meldet es der Server ohne `UMFANG` — und ein aelterer Server, der das
 * Feld noch gar nicht kennt, an den die App mit ihrem Client geraten kann.
 */
export function setzeUmfang(liste: readonly string[] | null | undefined): void {
  frei = Array.isArray(liste) ? new Set(liste) : null;
}

/**
 * Der Dezember-Kalender der App (server/src/kalender.ts, Tom 01.12.2026):
 * Solange er gilt, gibt es in der App nur, was hinter offenen Tuerchen steht —
 * Spiele, Solo-Spiele, Arenen. `null` = kein Kalender (Webseite, oder ohne
 * `UMFANG_KALENDER`): dann aendert sich nichts.
 */
let kalenderFrei: ReadonlySet<string> | null = null;

/**
 * Was es auf dieser Plattform gar nicht gibt (`nichtHier` in `/api/me`), egal
 * was Umfang und Tuerchen sagen: seit dem 27.12.2026 Poker in der App, sie ist
 * jugendfrei (Tom).
 *
 * `null` = der Server hat noch nichts gesagt: vor der ersten Antwort, oder weil
 * er zu alt ist und das Feld nicht kennt. Dann gilt in der App die Vorgabe.
 * Apple prueft eine neue App gegen die alte Produktion; ohne sie stuende dort
 * genau in der Pruefung wieder Poker. Schickt der Server eine Liste, gilt die.
 */
let nichtHier: ReadonlySet<string> | null = null;
const NICHT_IN_DER_APP: ReadonlySet<string> = new Set(['easypoker']);

/**
 * Der Schuhkarton lässt nur Geräte mit genau der Fassung des Servers herein,
 * und die App bringt ihre fest eingebaut mit. Der Server sperrt ihn dort
 * deshalb immer und nennt seine Fassung dazu: Passt sie zu dieser App, gibt es
 * ihn. Eine ältere App zeigt ihn nicht, statt beim Beitreten abgewiesen zu
 * werden; App 1.4 kennt das Feld noch gar nicht.
 */
export function setzeNichtHier(liste: readonly string[] | null | undefined, schuhkartonFassung?: number): void {
  const weg = Array.isArray(liste) ? new Set<string>(liste) : null;
  if (schuhkartonFassung === PROTOKOLL) weg?.delete('schuhkarton');
  nichtHier = weg;
}

export function gibtEsHier(kennung: string): boolean {
  if (nichtHier) return !nichtHier.has(kennung);
  // Erst hier gefragt, nicht beim Laden: laufzeit.ts importiert diese Datei selbst.
  return !(inApp && NICHT_IN_DER_APP.has(kennung));
}

/** Was die Kalender-Sperre betrifft: Spiele und Solo-Spiele — nicht Shop, Clan, Profil, Lernpfad. */
const KEIN_SPIEL: ReadonlySet<string> = new Set([
  'clankrieg', 'clanchat', 'shop', 'abstimmung', 'profilbild', 'figur', 'geburtstag', 'startseite-gruppe', 'lernpfad',
  // Controller (eingabe/belegung.ts) sind kein Spiel, sondern eine Eingabeart; nur der Umfang schaltet sie.
  'controller',
]);

export function setzeKalenderFrei(liste: readonly string[] | null | undefined): void {
  kalenderFrei = Array.isArray(liste) ? new Set(liste) : null;
}

/** Gilt der Kalender gerade (App mit `UMFANG_KALENDER`)? */
export function kalenderAktiv(): boolean {
  return kalenderFrei !== null;
}

/**
 * Darf dieses Spiel hier schon sein? Ohne Kalender immer ja. Mit Kalender
 * nur hinter einem offenen Tuerchen — fuer alles, was ein Spiel ist; die
 * Funktionen in KEIN_SPIEL fragt der Kalender nicht.
 */
export function imKalender(kennung: string): boolean {
  if (!gibtEsHier(kennung)) return false;
  return kalenderFrei === null || KEIN_SPIEL.has(kennung) || kalenderFrei.has(kennung);
}

/** Steht dieses Spiel bzw. diese Funktion im Umfang — und, in der App, hinter einem offenen Tuerchen? */
export function imUmfang(kennung: string): boolean {
  return (frei === null || frei.has(kennung)) && imKalender(kennung);
}

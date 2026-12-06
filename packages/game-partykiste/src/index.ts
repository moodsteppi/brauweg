/**
 * Partykiste — ein Turnier aus Partyminispielen fuer 4 bis 12 Leute.
 *
 * Reine Logikbibliothek: kein Netz, keine Datenbank, keine Uhr, kein Zufall
 * ausser dem uebergebenen Saatkorn. Was ein Sitz sieht, entsteht ausschliesslich
 * in `sicht.ts`; die Bildschirme liegen im Client
 * (`packages/client/src/minispiele/partykiste/`).
 */

export * from './regeln.js';
export * from './partie.js';
export * from './sicht.js';
export * from './modi.js';
export * from './weiter-warten.js';
export { botZug } from './bot.js';
export { partykiste } from './adapter.js';
export type {
  Aufgabe,
  EntwederOder,
  Haerte,
  Identitaet,
  ImposterWort,
  Inhalt,
  Paket,
  QuizFrage,
  SchaetzFrage,
  Schwierigkeit,
  Spruch,
} from './inhalte/typen.js';
export { PAKETE, istPaket } from './inhalte/typen.js';
export * from './inhalte/filter.js';
export * from './inhalte/stapel.js';
export { PASST_NICHT_GRUENDE, gibtInhalt, inhaltKurz, type PasstNichtGrund } from './inhalte/kataloge.js';
/*
 * Die Kataloge selbst nach aussen, damit Tests und Werkzeuge sie zaehlen und
 * pruefen koennen (Haerte, Pakete, Doppel). Der Client importiert sie nicht —
 * er bekommt Inhalte nur ueber die Sicht.
 */
export { ENTWEDER_ODER } from './inhalte/entweder.js';
export { IDENTITAETEN } from './inhalte/identitaeten.js';
export { IMPOSTER_WOERTER } from './inhalte/imposter.js';
export { NIEMALS_SPRUECHE } from './inhalte/niemals.js';
export { QUIZ_FRAGEN } from './inhalte/quiz.js';
export { SCHAETZ_FRAGEN } from './inhalte/schaetzen.js';
export { AUFGABEN } from './inhalte/wahrheitpflicht.js';
export { WER_EHER_SPRUECHE } from './inhalte/wereher.js';
/* Die drei ohne Uhr (22.09.2026): Kataloge, Inhaltsformen, Rundentypen. */
export { KATEGORIEN, type Kategorie } from './inhalte/kategorien.js';
export { MEHRHEITSFRAGEN, type Mehrheitsfrage } from './inhalte/mehrheit.js';
export { REGELKARTEN, type Regelkarte } from './inhalte/regelkarten.js';
export type { AktiveRegel, KategorienRunde, MehrheitRunde, RegelkartenRunde } from './ohne-uhr.js';
/* Die drei mit Uhr (23.09.2026): Kataloge, Rundentypen. Die Uhr selbst haengt am Adapter. */
export { ZEHN_SEKUNDEN, type ZehnSekundenAufgabe } from './inhalte/zehnsekunden.js';
export {
  KOENIGSBECHER_KARTEN,
  koenigsbecherKarte,
  type KartenFolge,
  type Koenigsbecherkarte,
} from './inhalte/koenigsbecher.js';
export { flascheHaelt, zuendzeit } from './zeitdruck.js';
export type { BombeRunde, FlaschenSturz, GezogeneKarte, KoenigsbecherRunde, ZehnSekundenRunde } from './zeitdruck.js';
/*
 * Die zwei vom 06.12.2026: Kataloge, Rundentypen, die Schwierigkeitskurve der
 * Wissensspiele und die Themen von „Wer bin ich" (der Client spiegelt sie,
 * Vertrag `partykiste-auswahl.test.ts`).
 */
export { SKALEN } from './inhalte/skalen.js';
export { ZEITSTRAHL } from './inhalte/zeitstrahl.js';
export type { Skala, WerBinIchThema, ZeitstrahlEreignis } from './inhalte/typen.js';
export { WER_BIN_ICH_THEMEN, istWerBinIchThema } from './inhalte/typen.js';
export * from './inhalte/schwierigkeit.js';
export { IDENTITAETEN_OHNE_THEMA_BIS } from './inhalte/schema.js';
export type { WellenlaengeRunde } from './wellenlaenge.js';
export { wellenPunkte } from './wellenlaenge.js';
export type { ZeitstrahlRunde } from './zeitstrahl.js';
export { richtigeFolge, zeitstrahlTreffer } from './zeitstrahl.js';

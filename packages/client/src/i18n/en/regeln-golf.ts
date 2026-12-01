import type { Woerterbuch } from '../woerterbuch';

/**
 * Englische Texte, Bereich „regeln-golf" — Gegenstück zu `de/regeln-golf.ts`:
 * die Meldungen des Golf-Moduls zum Regelsatz eines Tisches (Bahnauswahl,
 * Spielart). Bis zum 28.11.2026 fehlte diese Datei; wer Englisch eingestellt
 * hatte, las diese Meldungen auf Deutsch.
 */
export default {
  // Course selection (packages/game-golf/src/bahnwahl.ts): course, filter or
  // a hand-picked list are part of the table's rule set.
  'ruleset.golf.auswahlDoppelt': 'Course, filter and your own selection exclude each other - pick just one.',
  'ruleset.golf.kursUnbekannt': 'This course does not exist.',
  'ruleset.golf.filterUngueltig': 'The filter only knows levels 1 to 5 and the themes of the holes.',
  'ruleset.golf.filterLeer': 'No hole matches the filter - holes are drawn from all of them.',
  'ruleset.golf.bahnenUngueltig': 'The selection contains an unknown or duplicate hole.',
  'ruleset.golf.bahnenAnzahl': 'Your own selection has 2 to 15 holes.',
  'ruleset.golf.varianteUngueltig': 'The name of the mode is too long.',

  // Fun mode (packages/game-golf/src/modus.ts): a roulette per hole, wind and weather.
  'ruleset.golf.modusUnbekannt': 'Golf is played in classic or in fun mode.',
} satisfies Woerterbuch;

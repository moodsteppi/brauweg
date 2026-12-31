import type { Woerterbuch } from '../woerterbuch';

/** Englische Texte, Bereich „spiele" — Gegenstück zu `de/spiele.ts`. */
export default {
  'ruleset.invalid': 'Würfelglanz requires 1 to 6 players, exactly one round and no additional rules.',
  'blatt.schach-pinguin': 'Penguin Pieces',

  // Eigene Namen bleiben vorerst deutsch, bis der Auftraggeber entscheidet.
  // „Zauberer" darf nie „Wizard" werden — Marke, Begründung in de/spiele.ts.
  'game.doppelkopf': 'Doppelkopf',
  'game.wizard': 'Zauberer',
  'game.feldherr': 'Feldherr',
  'game.mememory': 'Mememory',
  'game.easypoker': 'Poker',
  'game.filler': 'Filler',
  'game.eiland': 'Eiland',
  'game.tafelrunde': 'Tafelrunde',
  'game.golf': 'Golf',
  'game.partykiste': 'Partykiste',
  'game.brocooked': 'BroCooked',
  'game.brochess': 'BroChess',
  'game.skat': 'Skat',
  'game.schafkopf': 'Schafkopf',
  // Gattungsnamen statt eigener Namen — die dürfen englisch werden.
  'game.romme': 'Rummy',
  'game.maumau': 'Mau-Mau',
  'game.schwimmen': 'Schwimmen',
  'game.backgammon': 'Backgammon',
  'game.bauernskat': 'Bauernskat',
  'game.werwolf': 'Werewolf',
  'game.cambio': 'Cambio',
  'game.phase10': 'Stufenrommé',
  // Pinguine einsauen, 2 bis 5 Spieler. Der Name kommt wie bei BroChess vom
  // Auftraggeber (04.11.2026) und loest die Vorschau „Drecksau“ ab.
  'game.wuerfelglanz': 'Würfelglanz',
  'game.brobluff': 'Bro Bluff',
  'game.kegeln': 'Penguin Bowling',
  'game.kart': 'Kart Racing',
  'game.brolegends': 'BroLegends',
  'spielart.kegeln.kurz.name': 'Short',
  'spielart.kegeln.kurz.text': 'Five frames, just right for a quick round.',
  'spielart.kegeln.klassisch.name': 'Classic',
  'spielart.kegeln.klassisch.text': 'Ten frames like on a real lane, with bonus rolls in the last one.',
  'game.dreckbro': 'DreckBro',
  // Der Name steht je Sprache nur hier; zum Release wechselt er (Kommentar in de/spiele.ts).
  'game.tabro': 'Bro umschreibt',
  'modus.mehrkampf': 'BroweG-Bock',
  'modus.prosubway': 'Pro-Subway',
  'modus.prosubway.hint': 'Solo · Coins for the hub',
} satisfies Woerterbuch;

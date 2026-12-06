/**
 * Zulaessige Kartenblaetter.
 *
 * Wie ein Blatt aussieht, ist ausschliesslich Sache des Clients — die Bilder
 * liegen dort, die Namen stehen dort im Woerterbuch. Der Server kennt nur die
 * Kennungen, und zwar aus einem einzigen Grund: Eine Einstellung, die
 * ungeprueft aus dem Netz in die Datenbank wandert, ist keine Einstellung,
 * sondern ein Freitextfeld.
 *
 * `text` ist die Vorgabe und bleibt es: Es braucht keine Bilddateien und
 * funktioniert auch dort, wo die Leitung schmal ist.
 */

export const CARD_DECKS = [
  'text',
  'minimal2',
  'minimal4',
  'klassisch',
  // Zweiter Satz Doppelkopfblaetter, im Shop zu haben. Was sie kosten, steht
  // in tischware.ts - hier steht nur, dass es sie gibt.
  'eiche',
  'winterhof',
  'sommerwiese',
  'nachthimmel',
  'rubin',
  'smaragd',
  'kupferstich',
  'koeniglich',
  'schiefer',
  'pinguin',
  'zauberwald',
  // Kein Kartenblatt, sondern der Figurensatz von BroChess (Pinguine statt
  // Zeichen). Er steht im selben Aussehen-Feld je Spiel, damit es dafuer
  // keine eigene Spalte braucht (client: minispiele/brochess/figurensatz.ts).
  // Regulär 1.600 Münzen, Besitz wird über tischware.ts geprüft.
  'schach-pinguin',
] as const;

export type CardDeck = (typeof CARD_DECKS)[number];

export const DEFAULT_CARD_DECK: CardDeck = 'text';

/**
 * Das Blatt eines Spiels, solange man dort nichts gewählt hat. Schwimmen hat
 * sein Pinguinblatt, Zauberer seit dem 05.12.2026 den Zauberwald (Robin im
 * Test: „Zauberwald mach Standard“) — er kostet nichts und ist eigens für
 * Zauberer gemalt, das Textblatt wirkte daneben wie ein Platzhalter.
 */
export function standardBlatt(gameId: string): CardDeck {
  if (gameId === 'schwimmen') return 'pinguin';
  if (gameId === 'wizard') return 'zauberwald';
  return DEFAULT_CARD_DECK;
}

/**
 * Zulaessige Kartenrueckseiten.
 *
 * Getrennt vom Blatt, weil die Rueckseite das ist, was alle am Tisch sehen —
 * die Vorderseiten sieht nur die eigene Hand. `standard` heisst: die
 * Rueckseite des gewaehlten Blattes.
 */
export const CARD_BACKS = [
  'standard',
  'eiche',
  'winterhof',
  'sommerwiese',
  'nachthimmel',
  'rubin',
  'smaragd',
  'kupferstich',
  'pinguin',
  'koeniglich',
  'schiefer',
  // Nur in der Kartenmanufaktur zu erspielen — je abgeschlossener
  // Manufaktur einer (manufaktur/rueckseiten.ts), nicht im Shop.
  'manufaktur-dorf',
  'manufaktur-fluss',
  'manufaktur-berg',
  'manufaktur-hafen',
  'manufaktur-palast',
] as const;

export type CardBack = (typeof CARD_BACKS)[number];

export const DEFAULT_CARD_BACK: CardBack = 'standard';

/**
 * Absage an einen Spieler, mit Kennung. Der Client übersetzt sie über `grund`;
 * `text` bleibt für ältere Apps, die nur ihn kennen.
 */
export class Absage extends Error {
  constructor(readonly grund: string, text: string) {
    super(text);
  }
}

import { waffenText } from '../broremote/brotanks/texte';
import { aktiveSprache } from '../i18n';
/** Kleine, gemeinsam verwendete Texte für die eigenständige Arena. */
export const wort = (de: string, en: string): string =>
  aktiveSprache() === 'de' ? de : en;

/** Name einer Waffe aus `ONLINE_WAFFEN`, derselbe wie in BroRemote. */
export const waffenname = (w: 0 | 1 | 2): string => waffenText(w, 'name');

/** Absagen des Servers nach ihrer Kennung. Der deutsche Satz kommt mit der Absage. */
export const ABSAGEN_EN: Record<string, string> = {
  belegt: 'All arenas are taken right now. Please try again in a moment.',
  geschlossen: 'The arena has been closed.',
  raumFehlt: 'This friends lobby was not found.',
  veraltet: 'Please reopen BroTanks Online.',
  voll: 'This lobby is full or the match has already started.',
  vorbei: 'This match is no longer available.',
  zuWenige: 'At least two players must be connected to start, or bots must be allowed.',
};
/** Fehlt zur Kennung ein englischer Satz, gilt der mitgeschickte deutsche. */
export const absagetext = (n: { text: string; grund?: string }): string =>
  wort(n.text, ABSAGEN_EN[n.grund ?? ''] ?? n.text);

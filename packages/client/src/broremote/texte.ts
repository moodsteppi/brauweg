/** Was über die Leitung kommt, ist eine Kennung. Den Satz dazu bildet jedes Gerät in seiner eigenen Sprache. */
import { hatText, t } from '../i18n';
import { tf } from '../i18n/einsetzen';

const ausKennung = (bereich: string, kennung: string, sonst: string): string => {
  const key = `broremote.${bereich}.${kennung}`;
  return hatText(key) ? t(key) : sonst;
};

/** Absage des Raums. Kennt dieses Gerät den Grund nicht, gilt der mitgeschickte Satz. */
export const absageText = (n: { text: string; grund?: string }): string => ausKennung('absage', n.grund ?? '', n.text);
export const motivText = (motiv: string): string => ausKennung('motiv', motiv, motiv);
/** Der Verbindungstest schickt nur „hallo“, andere Hinweise stehen da, wie sie kommen. */
export const hinweisText = (hinweis: string | undefined, name: string): string | undefined =>
  hinweis === 'hallo' ? tf('broremote.test.hallo', { name }) : hinweis;

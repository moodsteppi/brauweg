/**
 * Der Bot für das Alien.
 *
 * NOCH LEER (Aufgabe Bots). Er sieht k.sichtFuer(sitz) für den Sitz aus k.botSitze('alien'), also keine Verdeckten und
 *   keine Taschen, und handelt mit k.handeln(sitz, aktion): 'hand' führt und greift, dazu 'klopfen' und 'schuetteln'.
 *   Zahlen: bots/werte.ts.
 */
import type { BotKontext, RegelteilFabrik } from '../typen.js';

export const botAlien: RegelteilFabrik<BotKontext> = () => {
  return {
    name: 'bot-alien',
    start(_k: BotKontext): void {},
    schritt(_k: BotKontext, _dt: number): void {},
    handeln: () => false,
    sicht: () => null,
  };
};

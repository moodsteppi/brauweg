/**
 * Der Bot für Menschen.
 *
 * NOCH LEER (Aufgabe Bots). Er bekommt nur, was ein Gerät auch bekäme: k.sichtFuer(sitz) für jeden aus
 *   k.botSitze('mensch'), und handelt mit k.handeln(sitz, aktion). Merker je Sitz gehören in die Fabrik.
 *
 * Laufen ohne `folge` gilt bis zur nächsten Aktion, auch der Sprungknopf: Wer noch einmal springen will, lässt ihn
 *   dazwischen los. Dasselbe bei { art: 'tun' }: nach `an: true` muss `an: false` kommen. Wege über die Ebenen:
 *   gemeinsam.ts. Zahlen: bots/werte.ts.
 */
import type { BotKontext, RegelteilFabrik } from '../typen.js';

export const botMensch: RegelteilFabrik<BotKontext> = () => {
  return {
    name: 'bot-mensch',
    start(_k: BotKontext): void {},
    schritt(_k: BotKontext, _dt: number): void {},
    handeln: () => false,
    sicht: () => null,
  };
};

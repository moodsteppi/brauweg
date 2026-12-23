/**
 * Bot für das Alien.
 *
 * Aufgabe: Wünsche erfüllen und dabei zwischen brav und gefährlich abwägen, den Blick führen, bei Verdacht
 * prüfen, hochheben, nachts nach dem Wecken leuchten, Fliehende mit dem Becher fangen. Er soll sich täuschen
 * lassen: Decken, Lärm und Pappfigur müssen gegen ihn wirken.
 *
 * Bekommt nur einen BotKontext: k.botSitze('alien') hat höchstens einen Eintrag, k.sichtFuer(sitz) ist die
 * gefilterte Sicht des Alien (Versteckte fehlen, Unscharfes ist gerundet), k.handeln(sitz, aktion) drückt die
 * Knöpfe. Die Welt gibt es hier absichtlich nicht, sonst wüsste der Bot, wo der Tunnel ist.
 * Der Sitz kann in der Runde wechseln: Gemerktes nicht als von Anfang an vollständig voraussetzen.
 * Zufall nur über k.zufall(). handeln() und sicht() werden bei Bots nicht gerufen.
 */
import type { Aktion, BotKontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const botAlien: RegelteilFabrik<BotKontext> = () => ({
  name: 'bots/alien',
  start(_k: BotKontext): void {},
  schritt(_k: BotKontext, _dt: number): void {},
  handeln(_k: BotKontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: BotKontext): Teilsicht | null { return null; },
});

/**
 * Bot für die Menschen. Spielt jeden Menschensitz, den gerade niemand besetzt.
 *
 * Aufgabe: Wünsche wählen, Material suchen, einen der drei Wege verfolgen, sich verstecken, fliehen; mit
 * anderen Bots und echten Mitspielern zusammenarbeiten (Zeichen beachten und geben).
 *
 * Bekommt nur einen BotKontext: k.botSitze('mensch'), k.sichtFuer(sitz) und k.handeln(sitz, aktion). Der Bot
 * sieht also genau das, was ein Gerät auf seinem Platz sähe, und drückt dieselben Knöpfe. Die Welt gibt es hier
 * absichtlich nicht.
 * Laufen ohne `folge`: Die Richtung gilt, bis eine neue kommt. Bots müssen nicht in jedem Takt denken;
 * sichtFuer baut eine ganze Sicht auf, zwei bis fünf Mal je Sekunde reichen.
 * Die Sitze können in der Runde wechseln (Spieler getrennt, zurückgekommen): Gemerktes je Sitz ablegen und
 * nicht voraussetzen, dass er von Anfang an Bot war. Zufall nur über k.zufall().
 * handeln() und sicht() werden bei Bots nicht gerufen.
 */
import type { Aktion, BotKontext, RegelteilFabrik, Teilsicht } from '../typen.js';

export const botMensch: RegelteilFabrik<BotKontext> = () => ({
  name: 'bots/mensch',
  start(_k: BotKontext): void {},
  schritt(_k: BotKontext, _dt: number): void {},
  handeln(_k: BotKontext, _sitz: number, _aktion: Aktion): boolean { return false; },
  sicht(_k: BotKontext): Teilsicht | null { return null; },
});

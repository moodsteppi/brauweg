/**
 * Was beim Betreten der Mitspielersuche schon entschieden werden darf, obwohl
 * das Modul es sonst erst beim Tischbau entscheidet.
 *
 * Der Anlass (Robin, 08.12.2026, Kartrennen): „Viel smarter wäre, dass wir
 * praktisch schon fertig geladen auf die Map joinen.“ Die Geräte laden die
 * Strecke vor, solange gesucht wird (`client/src/minispiele/kart/vorladen.ts`)
 * — dafür muss die Strecke aber feststehen. Bei „Zufall“ zog das Modul sie bis
 * dahin erst in `createParty` aus der Saat, also nach der Suche. Wer mit
 * schwachem Netz suchte, lud danach noch alles, und der Tisch wartete auf ihn.
 *
 * **Warum das keine Regel an der falschen Stelle ist:** Woraus gezogen wird,
 * bestimmt weiter das Modul (`streckeAusSaat`); hier wird nur die Saat früher
 * gewürfelt. Was herauskommt, ist ein Regelsatz, den das Modul ohnehin annimmt
 * — derselbe, als hätte der Suchende die Strecke selbst gewählt. Die Spielart
 * (`variante: 'zufall'`) bleibt stehen: Der Topf trennt danach (`schluessel` in
 * schlange.ts), und Zufall-Suchende landen weiter beieinander. Wer in ein
 * bestehendes Fenster kommt, fährt dessen Strecke — der eigene Wurf verfällt,
 * so wie bisher jeder Regelsatz außer dem des Ersten.
 *
 * Wie bei `anreicherung.ts` nennt die Vermittlung kein Spiel; sie schlägt nur
 * in dieser Tabelle nach.
 */

import { randomInt } from 'node:crypto';

import type { GameId } from '@brauweg/game-api';
import { streckeAusSaat, ZUFALL } from '@brauweg/game-kart';

/** Bekommt den Regelsatz des Suchenden und gibt den an, mit dem er sich einreiht. */
export type Vorentscheid = (config: unknown) => unknown;

export const STANDARD_VORENTSCHEID: Partial<Record<GameId, Vorentscheid>> = {
  /**
   * Kartrennen: „Zufall“ wird hier zur echten Strecke, damit der Suchstand sie
   * nennen kann. Ein Cup hat seine Strecken schon; ohne Objekt entscheidet das
   * Modul wie bisher.
   */
  kart: (config) => {
    if (typeof config !== 'object' || config === null) return config;
    const c = config as Record<string, unknown>;
    if (c['strecke'] !== ZUFALL || c['cup'] !== undefined) return config;
    // Obergrenze 2^32 - 1: randomInt nimmt höchstens 2^48, die Saat des Moduls ist 32 Bit breit.
    return { ...c, strecke: streckeAusSaat(randomInt(0xffffffff)) };
  },
};

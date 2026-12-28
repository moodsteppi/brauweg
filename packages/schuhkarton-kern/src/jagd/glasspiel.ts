/**
 * Das Spiel im Glas. Es bringt den Gefangenen allein höchstens GLASWERTE.spart der Zeit; die Hilfe von außen steht daneben und gilt weiter.
 *
 * Der Plan steht von Anfang an fest und geht ganz ans Gerät, es rechnet mit denselben Regeln: Wann welche Stelle dran ist, hängt nur an
 * `seit`. Jede Stelle nimmt genau einen Schlag. Wer zu früh oder zu spät tippt, hat sie verbraucht.
 */
import type { Glasspiel, Stelle } from './typen.js';
import { GLASSPIEL, KNACKFELD } from './werte.js';

/** Dann sitzt der Ring um diese Stelle genau. */
export const schlagUm = (g: Glasspiel, nr: number): number => g.seit + GLASSPIEL.vorlauf + nr * GLASSPIEL.takt;
/** Was von dem Spiel geschafft ist, 0 bis 1. */
export const anteilImGlas = (g: Glasspiel | null): number => (g ? g.schlaege.reduce<number>((summe, s) => summe + (s ?? 0), 0) / g.stellen.length : 0);
export const zeigtStelle = (g: Glasspiel, nr: number, zeit: number): boolean => { const um = schlagUm(g, nr); return g.schlaege[nr] === null && zeit >= um - GLASSPIEL.zeigt && zeit <= um + GLASSPIEL.gut; };

export function neuesGlasspiel(anzahl: number, zufall: () => number, zeit: number): Glasspiel {
  const { rand, abstand } = GLASSPIEL, stellen: Stelle[] = [];
  while (stellen.length < anzahl) {
    const s: Stelle = [rand + zufall() * (KNACKFELD.b - 2 * rand), rand + zufall() * (KNACKFELD.h - 2 * rand)], vor = stellen.at(-1);
    if (!vor || Math.hypot(s[0] - vor[0], s[1] - vor[1]) >= abstand) stellen.push(s);
  }
  return { seit: zeit, stellen, schlaege: stellen.map(() => null) };
}

export type Schlagurteil = 'genau' | 'gut' | 'daneben' | 'nichts';
/** Schlägt auf eine Stelle. Ändert das Spiel; 'nichts' = sie war nicht zu sehen oder schon verbraucht. */
export function schlageGlas(g: Glasspiel, nr: number, um: number): Schlagurteil {
  if (nr < 0 || nr >= g.stellen.length || !zeigtStelle(g, nr, um)) return 'nichts';
  const daneben = Math.abs(um - schlagUm(g, nr)), urteil = daneben <= GLASSPIEL.genau ? 'genau' : daneben <= GLASSPIEL.gut ? 'gut' : 'daneben';
  g.schlaege[nr] = urteil === 'genau' ? 1 : urteil === 'gut' ? GLASSPIEL.halb : 0;
  return urteil;
}

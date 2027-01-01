/**
 * Wie weit die Inkursion über dem kleinen Planeten ist, als eine Zahl: 0 ist heil, 1 zusammengestoßen. Aus ihr zeichnet das Bild alles (modelle/planet/inkursion.ts beim Client).
 * Gerechnet nur aus der Sicht, darum zeigen es alle Geräte gleich: nach dem Hebel vorwärts, solange es kaputt ist 1, beim Reparieren rückwärts.
 */
import { PLANET } from './arena.js';
import type { Sicht } from './typen.js';
import { STREICH } from './werte.js';

/**
 * Sekunde seit dem umgelegten Hebel und `u`, dazwischen gerade. Dieselbe Tafel wie `FILMVERLAUF` in modelle/planet/verlauf.ts beim Client (der Kern darf von dort nichts
 * lesen; verlauf.test.ts hält beide gleich): So laufen Film, Bild, Ton und Panne nach einer Uhr.
 */
export const FILMVERLAUF: readonly (readonly [sekunde: number, u: number])[] = [[0, 0], [2.7, 0.235], [7, 0.595], [7.8, 0.64], [10.6, 0.84], [11.8, 0.93], [13.4, 1]];

const anteil = (v: number, von: number, bis: number): number => Math.max(0, Math.min(1, (v - von) / (bis - von)));
const uNach = (s: number): number => {
  const i = FILMVERLAUF.findIndex(([t]) => t > s);
  if (i === 0) return 0;
  if (i < 0) return 1;
  const [t0, u0] = FILMVERLAUF[i - 1]!, [t1, u1] = FILMVERLAUF[i]!;
  return u0 + (u1 - u0) * anteil(s, t0, t1);
};

export function inkursionU({ zeit, streiche, alien, planet }: Pick<Sicht, 'zeit' | 'streiche' | 'alien' | 'planet'>): number {
  const s = streiche.find((e) => e.nr === PLANET), kaputt = alien.pannen.some((p) => p.spiel === 'planet');
  // Bis zur Berührung hängt es am Hebel: Wer vorher gepackt wird, hat nichts angerichtet.
  const voll = s && (s.stufe !== 'vorbei' || kaputt) ? uNach(zeit - s.seit - STREICH.ablauf[PLANET]!.los) : kaputt ? 1 : 0;
  return voll * (kaputt ? 1 - planet.zurueck : 1);
}

/** So weit ist der Hebel am Sockel umgelegt, 0 bis 1: Er geht mit der Hand hinunter und kommt mit der Zeit zurück. */
export function hebelStand({ zeit, streiche, alien, planet }: Pick<Sicht, 'zeit' | 'streiche' | 'alien' | 'planet'>): number {
  const s = streiche.find((e) => e.nr === PLANET), kaputt = alien.pannen.some((p) => p.spiel === 'planet');
  if (s && s.stufe === 'setztAn') return anteil(zeit - s.seit, STREICH.hin + 0.35, STREICH.ablauf[PLANET]!.los);
  return kaputt ? 1 - planet.zurueck : s ? 1 : 0;
}

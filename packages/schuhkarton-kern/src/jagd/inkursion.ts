/**
 * Wie weit die Inkursion über dem kleinen Planeten ist, als eine Zahl: 0 ist heil, 1 zusammengestoßen. Aus ihr zeichnet das Bild alles (modelle/planet/inkursion.ts beim Client).
 * Gerechnet nur aus der Sicht, darum zeigen es alle Geräte gleich: nach dem Hebel vorwärts, solange es kaputt ist 1, beim Reparieren rückwärts.
 */
import { PLANET } from './arena.js';
import type { Sicht } from './typen.js';
import { STREICH } from './werte.js';

/**
 * Sekunde seit dem umgelegten Hebel und `u`, dazwischen gerade. Die eine Uhr für alle: Film, Ton (klang/inkursionstoene.ts) und die Panne richten sich danach.
 * Von `BODENBLICK.von` bis `bis` zeigt der Film die Stadt von unten, und `u` läuft dahinter weiter.
 */
export const FILMVERLAUF: readonly (readonly [number, number])[] = [[0, 0], [2.5, 0.26], [6.5, 0.6], [7.3, 0.72], [8.9, 0.9], [10.4, 1]];
export const BODENBLICK = { von: 2.5, bis: 6.5 } as const;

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

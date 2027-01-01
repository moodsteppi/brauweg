/**
 * Wie weit die Inkursion über dem kleinen Planeten ist, als eine Zahl: 0 ist heil, 1 zusammengestoßen. Aus ihr zeichnet das Bild alles (modelle/planet/inkursion.ts beim Client).
 * Gerechnet nur aus der Sicht, darum zeigen es alle Geräte gleich: nach dem Hebel vorwärts, solange es kaputt ist 1, beim Reparieren rückwärts.
 */
import { PLANET } from './arena.js';
import type { Sicht } from './typen.js';
import { STREICH } from './werte.js';

/** So weit ist u, wenn die beiden zusammenstoßen (`trifft`); bis `ende` brodelt es dann bis 1. */
const STOSS = 0.78;
const anteil = (v: number, von: number, bis: number): number => Math.max(0, Math.min(1, (v - von) / (bis - von)));

export function inkursionU({ zeit, streiche, alien, planet }: Pick<Sicht, 'zeit' | 'streiche' | 'alien' | 'planet'>): number {
  const s = streiche.find((e) => e.nr === PLANET), kaputt = alien.pannen.some((p) => p.spiel === 'planet');
  if (s && s.stufe !== 'vorbei') {
    const { los, trifft } = STREICH.ablauf[PLANET]!;
    return STOSS * anteil(zeit - s.seit, los, trifft);
  }
  if (!kaputt) return 0;
  const { trifft, ende } = STREICH.ablauf[PLANET]!;
  const voll = s ? STOSS + (1 - STOSS) * anteil(zeit - s.seit, trifft, ende) : 1;
  return voll * (1 - planet.zurueck);
}

/** So weit ist der Hebel am Sockel umgelegt, 0 bis 1: Er geht mit der Hand hinunter und kommt mit der Zeit zurück. */
export function hebelStand({ zeit, streiche, alien, planet }: Pick<Sicht, 'zeit' | 'streiche' | 'alien' | 'planet'>): number {
  const s = streiche.find((e) => e.nr === PLANET), kaputt = alien.pannen.some((p) => p.spiel === 'planet');
  if (s && s.stufe === 'setztAn') return anteil(zeit - s.seit, STREICH.hin + 0.35, STREICH.ablauf[PLANET]!.los);
  return kaputt ? 1 - planet.zurueck : s ? 1 : 0;
}

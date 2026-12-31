/**
 * Womit man steuert, je Rolle für sich, und auf diesem Gerät gemerkt. Voreingestellt sind Menschen mit dem Stick und das Alien mit dem
 * Finger; wer mag, nimmt jeweils das andere. Gewechselt werden darf mitten in der Runde (anschluss.ts hört zu).
 */
import { useSyncExternalStore } from 'react';

import type { Rolle } from '@brauweg/schuhkarton-kern/jagd/typen';

/** `stick`: mit dem Daumen oder WASD schieben. `finger`: Figur oder Hand gehen dorthin, wo der Finger oder die Maus ist. */
export const STEUERUNGEN = ['stick', 'finger'] as const;
export type Steuerung = (typeof STEUERUNGEN)[number];

const VORGABE: Record<Rolle, Steuerung> = { mensch: 'stick', alien: 'finger' };
const ABLAGE = 'schuhkarton-steuerung-';

const gemerkt = new Map<Rolle, Steuerung>(), hoerer = new Set<() => void>();

export function holeSteuerung(rolle: Rolle): Steuerung {
  let s = gemerkt.get(rolle);
  if (!s) {
    let da: string | null = null;
    try { da = localStorage.getItem(ABLAGE + rolle); } catch { /* Ohne Ablage gilt die Voreinstellung. */ }
    s = STEUERUNGEN.find((x) => x === da) ?? VORGABE[rolle];
    gemerkt.set(rolle, s);
  }
  return s;
}
export function setzeSteuerung(rolle: Rolle, neu: Steuerung): void {
  if (holeSteuerung(rolle) === neu) return;
  gemerkt.set(rolle, neu);
  try { localStorage.setItem(ABLAGE + rolle, neu); } catch { /* Dann gilt es bis zum Neuladen. */ }
  for (const h of hoerer) h();
}
export function beiSteuerung(h: () => void): () => void {
  hoerer.add(h);
  return () => { hoerer.delete(h); };
}
export const useSteuerung = (rolle: Rolle): Steuerung => useSyncExternalStore(beiSteuerung, () => holeSteuerung(rolle), () => VORGABE[rolle]);
/** Nur für Tests: vergisst, was gemerkt ist. */
export const vergissSteuerung = (): void => { gemerkt.clear(); };

/** Wer eine Maus hat, liest von Tasten und Maus, alle anderen von Daumen und Finger. */
export const mitMaus = (): boolean => globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;

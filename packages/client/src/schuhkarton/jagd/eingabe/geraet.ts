/**
 * Womit gerade gespielt wird: Finger, Tastatur mit Maus oder Controller. Danach richtet sich, was an den Knöpfen steht und ob es einen
 * Bildschirm-Stick gibt. Gewechselt wird mit der ersten Eingabe am anderen Gerät, ohne Einstellung.
 *
 * Damit nichts flackert, zählt nur, was jemand absichtlich tut: bei der Maus ein Klick oder eine deutliche Bewegung, beim Controller ein
 * Knopf oder ein weit ausgelenkter Stick (padquelle.ts). Ein Stick, der nie ganz in die Mitte zurückkommt, und eine Maus, an deren Tisch
 * jemand stößt, wechseln nichts. Touch-Geräte schicken nach jedem Tippen noch erfundene Mausbewegungen hinterher; auch die zählen nicht.
 */
import { useSyncExternalStore } from 'react';

import type { PadFamilie } from '../../../eingabe/pads';
import { mitMaus } from './steuerung';

export type Geraet = 'finger' | 'tasten' | 'pad';

/** So weit muss die Maus wandern (Bildpunkte), und Bewegungen mit so viel Pause dazwischen (ms) zählen nicht zusammen. */
const MAUS_WEG = 24, MAUS_PAUSE = 400;
/** So lange nach dem letzten Finger (ms) ist eine Mausbewegung nur sein Nachhall. */
const NACHHALL = 1200;

let geraet: Geraet | null = null, familie: PadFamilie = 'xbox';
const hoerer = new Set<() => void>();

export const holeGeraet = (): Geraet => (geraet ??= mitMaus() ? 'tasten' : 'finger');
/** Wie die Knöpfe des Controllers beschriftet sind, der zuletzt benutzt wurde. */
export const padArt = (): PadFamilie => familie;

export function setzeGeraet(neu: Geraet, art: PadFamilie = familie): void {
  if (holeGeraet() === neu && (neu !== 'pad' || art === familie)) return;
  geraet = neu;
  familie = art;
  for (const h of hoerer) h();
}
export function beiGeraet(h: () => void): () => void {
  hoerer.add(h);
  return () => { hoerer.delete(h); };
}
export const useGeraet = (): Geraet => useSyncExternalStore(beiGeraet, holeGeraet, () => 'finger');
export const usePadArt = (): PadFamilie => useSyncExternalStore(beiGeraet, padArt, padArt);
/** Nur für Tests: vergisst, womit zuletzt gespielt wurde. */
export const vergissGeraet = (): void => { geraet = null; familie = 'xbox'; for (const h of hoerer) h(); };

/** Beim Schreiben am Handy kommen auch Tasten, und die sind keine Tastatur. */
const schreibt = (z: EventTarget | null): boolean => z instanceof HTMLElement && (z.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(z.tagName));

/** Hört am Fenster mit, vor allen anderen, und ändert an keiner Eingabe etwas. */
export function horcheGeraet(): () => void {
  const ab = new AbortController(), wahl = { signal: ab.signal, capture: true, passive: true } as const;
  let weg = 0, zuletzt = -Infinity, finger = -Infinity;
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { if (e.timeStamp - finger > NACHHALL) setzeGeraet('tasten'); return; }
    finger = e.timeStamp;
    setzeGeraet('finger');
  }, wahl);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') { finger = e.timeStamp; return; }
    if (holeGeraet() === 'tasten' || e.timeStamp - finger < NACHHALL) return;
    if (e.timeStamp - zuletzt > MAUS_PAUSE) weg = 0;
    zuletzt = e.timeStamp;
    weg += Math.hypot(e.movementX || 0, e.movementY || 0);
    if (weg > MAUS_WEG) { weg = 0; setzeGeraet('tasten'); }
  }, wahl);
  window.addEventListener('keydown', (e) => {
    // Nur was ein Mensch drückt: Der Controller schließt Fenster mit einem nachgemachten Esc (PadNavigation.tsx).
    if (e.isTrusted === false && holeGeraet() === 'pad') return;
    if (!schreibt(e.target)) setzeGeraet('tasten');
  }, wahl);
  return () => ab.abort();
}

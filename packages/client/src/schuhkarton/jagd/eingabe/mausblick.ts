/**
 * Umsehen mit der Maus wie in jedem Spiel am PC: Ein Klick ins Bild fängt sie, danach dreht jede Bewegung den Blick, und die linke Taste ist der große
 * Knopf. Esc gibt sie wieder frei und öffnet das Menü. Wer das nicht mag, zieht wie bisher mit gedrückter Taste; wo der Browser es nicht kann,
 * bleibt es dabei.
 *
 * Gefangen wird erst beim Loslassen und nur, wenn dazwischen nicht gezogen wurde. Braucht etwas anderes die Maus (Menü, die Karte zum Knacken), gibt
 * das Spiel sie her und holt sie danach von selbst zurück.
 */
import { useSyncExternalStore } from 'react';

import { tempoFaktor } from './empfindlichkeit';

export interface Mausblickziele {
  /** Blick drehen, in denselben Bildpunkten wie der Finger. */
  drehen(dx: number, dy: number): void;
  /** Solange sie gefangen ist, gehört die Kamera ihr allein. */
  haelt(an: boolean): void;
}
/** Eine Handbewegung am Mauspad ist weiter als ein Wisch am Handy. */
const FEINER = 0.42;
/** Ein Klick ist kürzer (ms) und wandert weniger (Bildpunkte). */
const KLICK_MS = 400, KLICK_PX = 6;
/** Manche Browser melden beim Einfangen einen Sprung über den halben Bildschirm. */
const SPRUNG_PX = 400;
/** So lange nach dem Freigeben (ms) ist ein Esc noch dasselbe, das sie freigab. */
const NACHHALL = 400;

/** `kann`: Klicken finge sie ein. `gefangen`. `aus`: Hier gibt es das nicht, oder gerade braucht jemand anderes die Maus. */
export type Mausfang = 'aus' | 'kann' | 'gefangen';
let fang: Mausfang = 'aus', flaeche: HTMLElement | null = null, frei = false, wieder = false, vonUns = false;
/** Hier zieht jemand lieber mit gedrückter Taste. Dann sagt ihm auch niemand mehr, dass Klicken geht. */
let zieht = false;
const hoerer = new Set<() => void>(), entwischt = new Set<() => void>();
function setze(neu: Mausfang): void { if (neu === fang) return; fang = neu; for (const h of hoerer) h(); }
const stelle = (): void => setze(!flaeche ? 'aus' : document.pointerLockElement === flaeche ? 'gefangen' : frei ? 'aus' : 'kann');

export const holeMausfang = (): Mausfang => fang;
const raetZumKlick = (): boolean => fang === 'kann' && !zieht;
/** Soll dastehen, dass ein Klick die Maus zum Umsehen macht? */
export const useKlickrat = (): boolean => useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h); }; }, raetZumKlick, () => false);
/** Ruft, wenn sie mit Esc freigegeben wurde. */
export function beiMausweg(h: () => void): () => void { entwischt.add(h); return () => { entwischt.delete(h); }; }

function fange(): void {
  if (!flaeche || frei) return;
  // Geht es nicht (zu schnell nach dem Esc, ohne Klick), bleibt alles, wie es war: Der nächste Klick versucht es wieder.
  try { void (flaeche.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => undefined); } catch { /* ebenso */ }
}
/** Menü, Karte zum Knacken oder Ergebnis brauchen den Zeiger. */
export function brauchtZeiger(an: boolean): void {
  if (an === frei) return;
  frei = an;
  if (an) {
    if (document.pointerLockElement === flaeche && flaeche) { wieder = vonUns = true; document.exitPointerLock(); }
  } else if (wieder) { wieder = false; fange(); }
  stelle();
}

export function verbindeMausblick(neu: HTMLElement, z: Mausblickziele): () => void {
  if (typeof neu.requestPointerLock !== 'function') return () => undefined;
  const ab = new AbortController(), { signal } = ab;
  let druck: { x: number; y: number; um: number } | null = null, los = -Infinity, hatte = false;
  flaeche = neu;
  neu.addEventListener('pointerdown', (e) => { druck = e.pointerType === 'mouse' && e.button === 0 && fang === 'kann' ? { x: e.clientX, y: e.clientY, um: e.timeStamp } : null; }, { signal });
  neu.addEventListener('pointerup', (e) => {
    if (!druck || e.pointerType !== 'mouse') return;
    const zog = Math.hypot(e.clientX - druck.x, e.clientY - druck.y) >= KLICK_PX;
    if (!zog && e.timeStamp - druck.um < KLICK_MS) fange();
    if (zog && !zieht) { zieht = true; for (const h of hoerer) h(); }
    druck = null;
  }, { signal });
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== neu || Math.abs(e.movementX) > SPRUNG_PX || Math.abs(e.movementY) > SPRUNG_PX) return;
    const f = FEINER * tempoFaktor();
    z.drehen(e.movementX * f, e.movementY * f);
  }, { signal });
  document.addEventListener('pointerlockchange', () => {
    const da = document.pointerLockElement === neu;
    if (da === hatte) { stelle(); return; }
    hatte = da;
    z.haelt(da);
    if (!da) {
      if (!vonUns) los = performance.now();
      // Wer das Fenster wechselt, will kein Menü. Wer Esc drückt, schon, und danach geht es mit der gefangenen Maus weiter.
      if (!vonUns && document.hasFocus()) { wieder = true; for (const h of entwischt) h(); }
      vonUns = false;
    }
    stelle();
  }, { signal });
  // Manche Browser reichen das Esc, das die Maus freigab, danach noch durch. Es schlösse das Menü gleich wieder.
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && performance.now() - los < NACHHALL) { e.preventDefault(); e.stopImmediatePropagation(); } }, { signal, capture: true });
  stelle();
  return () => {
    ab.abort();
    if (hatte) { z.haelt(false); if (document.pointerLockElement === neu) document.exitPointerLock(); }
    if (flaeche === neu) flaeche = null;
    wieder = vonUns = false;
    stelle();
  };
}

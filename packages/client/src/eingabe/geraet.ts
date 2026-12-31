import { useEffect, useState } from 'react';

/**
 * Bedient man das Gerät mit dem Finger (Handy, Tablet) oder mit Maus und Tastatur (Rechner, Fernseher am PC)?
 * Gefragt wird nach dem Haupt-Zeiger: Ein Laptop mit Touchscreen hat trotzdem ein Touchpad als Haupt-Zeiger und
 * gilt als Rechner. Ohne `matchMedia` (alte Browser, Tests) entscheidet, ob das Gerät Berührungen meldet.
 */
const FRAGE = '(pointer: coarse)';

export function istTouchGeraet(): boolean {
  if (typeof window === 'undefined') return false;
  const m = window.matchMedia?.(FRAGE);
  if (m) return m.matches;
  return (navigator.maxTouchPoints ?? 0) > 0;
}

/** Wie `istTouchGeraet`, folgt aber einem Wechsel (Tablet an die Tastatur gesteckt, Geräte-Vorschau im Browser). */
export function useTouchGeraet(): boolean {
  const [touch, setTouch] = useState(istTouchGeraet);
  useEffect(() => {
    const m = window.matchMedia?.(FRAGE);
    if (!m) return;
    const bei = (): void => setTouch(m.matches);
    m.addEventListener?.('change', bei);
    return () => m.removeEventListener?.('change', bei);
  }, []);
  return touch;
}

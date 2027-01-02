import { useEffect, useRef, useState } from 'react';

import { prefersReducedMotion } from '../DealCeremony';

/** So lange gleitet der Stich zum Gewinner (CSS: `tc-sweep`, 0,44 s). */
const GLEITEN_MS = 440;

/**
 * Laesst den vollen Stich liegen, bevor er zum Gewinner gleitet.
 *
 * Der Server raeumt sofort ab (`currentTrick` leer, `lastTrick` gefuellt); der
 * Tisch zeigt den letzten Stich deshalb kurz weiter. `frozenKey` ist der
 * Schluessel des liegenden Stichs, `sweeping` die Gleitphase am Ende.
 *
 * Der neue Stich wird IM RENDERN bemerkt, nicht in einem Effekt. Bis zum
 * 23.12.2026 stand das in einem `useEffect`: Dann zeigt die erste Darstellung
 * nach der letzten Karte den leeren Stich, React wirft die liegenden Karten
 * aus dem DOM, und einen Takt spaeter kommen sie als neue Elemente zurueck -
 * samt neu gestarteter Legeanimation. Zu sehen war ein Blinzeln von zwei, drei
 * Bildern. Auch `useLayoutEffect` hilft nicht: Er laeuft erst, wenn die Karten
 * schon entfernt sind.
 *
 * @param bereit Ist eine Sicht da? Der Tisch zeichnet schon vorher.
 * @param lastKey Karten-Ids des letzten vollen Stichs, null ohne Stich. Der
 *   Wert der ersten Sicht gilt als gesehen und bleibt nicht liegen.
 * @param liegeMs Liegezeit bis zum Gleiten.
 * @param liegeMsRuhig Liegezeit bei reduzierter Bewegung (dann ohne Gleiten).
 */
export function useStichLiegen(
  bereit: boolean,
  lastKey: string | null,
  liegeMs: number,
  liegeMsRuhig: number = liegeMs,
): {
  frozenKey: string | null;
  sweeping: boolean;
  /** Bricht das Liegen ab: sofort gleiten. Null, solange nichts liegt. */
  skipFreeze: React.RefObject<(() => void) | null>;
} {
  const [warBereit, setWarBereit] = useState(bereit);
  const [seenKey, setSeenKey] = useState(lastKey);
  const [frozenKey, setFrozenKey] = useState<string | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const skipFreeze = useRef<(() => void) | null>(null);

  // Zustand im Rendern setzen ist hier der vorgesehene Weg: React verwirft
  // diese Darstellung und rechnet neu, bevor irgendetwas ins DOM geht.
  if (bereit && !warBereit) {
    setWarBereit(true);
    setSeenKey(lastKey);
  } else if (lastKey !== null && lastKey !== seenKey) {
    setSeenKey(lastKey);
    setFrozenKey(lastKey);
    setSweeping(false);
  }

  useEffect(() => {
    if (frozenKey === null || frozenKey !== lastKey) return;
    const ruhig = prefersReducedMotion();
    let gleitTimer: ReturnType<typeof setTimeout> | undefined;
    const abraeumen = (): void => {
      setSweeping(false);
      setFrozenKey((k) => (k === lastKey ? null : k));
    };
    const gleiten = (): void => {
      if (gleitTimer) return; // schon unterwegs
      if (ruhig) {
        abraeumen();
        return;
      }
      setSweeping(true);
      gleitTimer = setTimeout(abraeumen, GLEITEN_MS);
    };
    const liegeTimer = setTimeout(gleiten, ruhig ? liegeMsRuhig : liegeMs);
    skipFreeze.current = () => {
      clearTimeout(liegeTimer);
      gleiten();
    };
    return () => {
      skipFreeze.current = null;
      clearTimeout(liegeTimer);
      if (gleitTimer) clearTimeout(gleitTimer);
    };
  }, [frozenKey, lastKey, liegeMs, liegeMsRuhig]);

  return { frozenKey, sweeping, skipFreeze };
}

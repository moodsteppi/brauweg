/**
 * BroLegends am Rechner (Tom, 09.12.2026): Wer eine Maus hat, spielt mit WASD, Q/E/R und Klicks — dann zeigt
 * das Spiel Tasten an den Knöpfen, lässt Stick und Angriffsknopf weg und macht Händler und Magierkarte breit.
 */

import { useEffect, useState } from 'react';

const FEINE_MAUS = '(hover: hover) and (pointer: fine)';

export function useRechner(): boolean {
  const [an, setAn] = useState(() => typeof matchMedia === 'function' && matchMedia(FEINE_MAUS).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const m = matchMedia(FEINE_MAUS);
    const neu = (): void => setAn(m.matches);
    m.addEventListener('change', neu);
    return () => m.removeEventListener('change', neu);
  }, []);
  return an;
}

import { useEffect, useState } from 'react';

import { api } from '../api';
import { cupBoostHeute, cupReiterSichtbar, type CupStand } from './sicht';

/** Der Boost wechselt um Mitternacht, der Cup beginnt und endet dazwischen — öfter ändert sich hier nichts. */
const TAKT_MS = 5 * 60_000;

/**
 * Der heutige Cup-Boost des gewählten Spiels für die Lobby, 1 ohne. Er kommt
 * vom Server (`/api/cup`). Kennt der den Cup nicht (`me.cup`) oder antwortet er
 * nicht, bleibt es bei 1: Das Zeichen ist Zugabe, die Lobby hängt nicht daran.
 */
export function useCupBoost(spiel: string, mitCup: boolean): number {
  const [stand, setStand] = useState<CupStand | null>(null);
  useEffect(() => {
    if (!mitCup || !cupReiterSichtbar()) return;
    let lebt = true;
    const hole = (): void => {
      if (document.hidden) return;
      void api.cup().then((s) => lebt && setStand(s)).catch(() => undefined);
    };
    hole();
    const uhr = window.setInterval(hole, TAKT_MS);
    document.addEventListener('visibilitychange', hole);
    return () => {
      lebt = false;
      window.clearInterval(uhr);
      document.removeEventListener('visibilitychange', hole);
    };
  }, [mitCup]);
  return cupBoostHeute(stand, spiel);
}

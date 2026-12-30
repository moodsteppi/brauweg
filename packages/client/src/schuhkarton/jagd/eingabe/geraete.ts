/** Alles, was mithört, womit jemand spielt: Gerät, Controller und die Navigation durch Seiten und Fenster. Einmal, egal wie viele es brauchen. */
import { useEffect } from 'react';

import { horcheGeraet } from './geraet';
import { horcheNavigation } from './navigation';
import { horchePads } from './padquelle';

let zahl = 0, weg: (() => void)[] = [];
export function verbindeGeraete(): () => void {
  if (zahl++ === 0) weg = [horcheGeraet(), horchePads(), horcheNavigation()];
  return () => {
    if (--zahl > 0) return;
    for (const f of weg) f();
    weg = [];
  };
}
export const useGeraete = (): void => { useEffect(verbindeGeraete, []); };

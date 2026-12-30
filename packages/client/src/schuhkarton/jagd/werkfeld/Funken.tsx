/** Schnipsel nach einem guten Zug: Sie springen dort aus dem Werkfeld auf den Betrachter zu, wo man gerade etwas richtig gemacht hat. */
import { useRef, type ReactNode } from 'react';

import { useBau, useBilder, useWerkstatt, type Ort } from '../minispiele/Buehne';
import { baueFunken, FUNKEN, JE_FUNKE } from './hand';

/** `nach`: so viele Sekunden später erst, etwa wenn das Geworfene ankommt. */
export interface Funke extends Ort { nr: number; nach: number }
const DAUER = 0.6;

export function Funken({ funken }: { funken: readonly Funke[] }): ReactNode {
  const { sanft } = useWerkstatt(), schnipsel = useBau(baueFunken, []), seit = useRef(new Map<number, { um: number; platz: number }>());
  useBilder((zeit) => {
    for (const nr of seit.current.keys()) if (!funken.some((f) => f.nr === nr)) seit.current.delete(nr);
    for (const f of funken) if (!seit.current.has(f.nr)) { const belegt = new Set([...seit.current.values()].map((s) => s.platz)); seit.current.set(f.nr, { um: zeit + f.nach, platz: Array.from({ length: FUNKEN }, (_, i) => i).find((i) => !belegt.has(i)) ?? 0 }); }
    const da = new Set<number>();
    for (const f of funken) {
      const { um, platz } = seit.current.get(f.nr)!, t = (zeit - um) / DAUER;
      if (t < 0 || t >= 1) continue;
      da.add(platz);
      const weit = 1 - (1 - t) ** 3;
      for (let i = 0; i < JE_FUNKE; i++) {
        const w = ((i * 360) / JE_FUNKE + 12) * (Math.PI / 180), r = sanft ? 46 : 14 + 74 * weit;
        schnipsel[platz * JE_FUNKE + i]!.setze(f.x + Math.sin(w) * r, f.y - Math.cos(w) * r, sanft ? { z: 50, dreh: i * 40, s: t < 0.7 ? 1 : (1 - t) / 0.3 } : { z: 34 + 90 * Math.sin(t * 2.4), dreh: i * 40 + t * 260, kipp: i * 50 + t * 300, s: t < 0.55 ? 1.15 : (1 - t) * 2.5 });
      }
    }
    for (let p = 0; p < FUNKEN; p++) if (!da.has(p)) for (let i = 0; i < JE_FUNKE; i++) if (schnipsel[p * JE_FUNKE + i]!.ort) schnipsel[p * JE_FUNKE + i]!.weg();
  });
  return null;
}

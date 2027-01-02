/** Wann das Ergebnis erscheint: Wer selbst als Letzter entkommt, beendet damit die Runde und sähe seinen Fluchtfilm sonst nie. */
import { useEffect, useState } from 'react';

import type { Spielablauf } from './spielablauf';

/** `beginnt` (ms): So lange darf der Film nach dem Ende der Runde auf sich warten lassen; das Bild läuft dem Server ein wenig nach. `hoechstens`: Danach kommt das Ergebnis auf jeden Fall. */
export const ABSPANN = { beginnt: 600, takt: 100, hoechstens: 11_000 } as const;

export function useAbspann(amEnde: boolean, ablauf: Spielablauf): boolean {
  const [vorbei, setVorbei] = useState(false);
  useEffect(() => {
    if (!amEnde) { setVorbei(false); return; }
    const s = ablauf.sicht, frei = s !== null && s.stand.some((e) => e.id === s.ich.mensch && e.lage === 'frei');
    let seit = 0;
    const fertig = (): boolean => !ablauf.flieht && (!frei || ablauf.gesehen || seit >= ABSPANN.beginnt);
    if (fertig()) { setVorbei(true); return; }
    const uhr = setInterval(() => {
      seit += ABSPANN.takt;
      if (!fertig() && seit < ABSPANN.hoechstens) return;
      clearInterval(uhr);
      setVorbei(true);
    }, ABSPANN.takt);
    return () => clearInterval(uhr);
  }, [amEnde, ablauf]);
  return amEnde && vorbei;
}

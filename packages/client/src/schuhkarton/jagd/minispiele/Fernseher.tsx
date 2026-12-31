/** Jemand hat den Fernseher angemacht. Kein Rätsel: ein Druck auf den roten Knopf, und es ist Ruhe. */
import { useRef, type ReactNode } from 'react';

import type { FernseherAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueFernseher, HOCH, KNOPF, QUER, scheibe, TIEF } from '../werkfeld/fernseher';
import { pocht } from '../werkfeld/regung';
import { Buehne, Taste, entlang, klemme, nach, useBau, useBilder, useHand, useSeit, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

/** So lange (s) fällt das Bild zum Strich zusammen, und so lange bleibt der danach noch stehen. */
const FAELLT = 0.16, STRICH = 0.22;

export function Fernseher({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<FernseherAufgabe>): ReactNode {
  const wo = hoch ? HOCH : QUER, s = scheibe(hoch), { sanft } = useWerkstatt(), teile = useBau((m) => baueFernseher(m, hoch), [hoch]), hand = useHand('zeigt', -24, 0.84);
  const ruht: Ort = { x: wo.x + 70, y: wo.y + 96 }, handOrt = useRef<Ort>(ruht), tief = useRef(0), ausUm = useSeit(fertig);

  useBilder((t) => {
    const v = t % 1.4, da = { x: wo.x + 6, y: wo.y + 10 }, tippt = vormachen && v > 0.5 && v < 0.8;
    const ziel = vormachen ? entlang([[0, ruht], [0.5, da], [0.75, da], [1.3, ruht]], v) : { x: ruht.x + 60, y: ruht.y + 280 };
    handOrt.current = nach(handOrt.current, ziel);
    tief.current += ((fertig ? 1 : tippt ? 0.5 : 0) - tief.current) * 0.5;
    teile.knopf.setze(wo.x, wo.y, { z: 3 - TIEF * tief.current });
    if (vormachen) teile.ring.setze(wo.x, wo.y, { s: sanft ? 1 : pocht(t, 0.06) }); else teile.ring.weg();
    hand.setze(handOrt.current, tippt, undefined, 34);

    const u = fertig ? t - ausUm : 0, zu = fertig ? klemme(u / (sanft ? 0.01 : FAELLT)) : 0, rest = fertig && !sanft ? 1 - klemme((u - FAELLT) / STRICH) : 0;
    if (zu < 0.5) {
      const x = s.x + s.b * 0.3 * Math.sin(t * 0.55), y = s.y - 60 - 18 * Math.sin(t * 1.7);
      teile.ufo.setze(x, y, { dreh: -5 * Math.sin(t * 1.3) }); teile.strahl.setze(x, y + 12, { sx: 0.7 + 0.3 * Math.sin(t * 0.9) });
    } else { teile.ufo.weg(); teile.strahl.weg(); }
    if (zu > 0) { teile.oben.setze(s.x, s.y - s.h / 2, { sy: zu }); teile.unten.setze(s.x, s.y + s.h / 2, { sy: zu }); } else { teile.oben.weg(); teile.unten.weg(); }
    if (zu >= 1 && rest > 0) teile.strich.setze(s.x, s.y, { sx: rest }); else teile.strich.weg();
  });

  const drueck = (): void => { if (stand()) ziehe({ spiel: 'fernseher' }, wo); };
  useTasten((code) => {
    if (code !== 'Space' && code !== 'Enter') return false;
    drueck();
    return true;
  });

  return (
    <Buehne finger={{ jeder: true, runter: (o) => { if (Math.hypot(o.x - wo.x, o.y - wo.y) < KNOPF + 40) drueck(); } }}>
      {!hoch && <Taste x={wo.x} y={wo.y + KNOPF + 34} an="leer" />}
    </Buehne>
  );
}

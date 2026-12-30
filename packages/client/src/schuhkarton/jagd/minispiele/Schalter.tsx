/** Jemand hat das Licht ausgemacht: vier Schalter, und jeder legt seine Nachbarn mit um. Hell ist es erst, wenn alle an sind. */
import { useRef, type ReactNode } from 'react';

import type { SchalterAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueSchalter, HOCH, KIPPT, QUER } from '../werkfeld/schalter';
import { Buehne, Taste, Zeigertasten, entlang, klemme, nach, useBau, useBilder, useHand, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

/** So hell ist es mit null bis vier Birnen. Schalter und Birnen muss man immer sehen. */
const HELL = [0.56, 0.68, 0.8, 0.9, 1.04] as const;

export function Schalter({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<SchalterAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, { werk, sanft } = useWerkstatt(), teile = useBau((m) => baueSchalter(m, hoch), [hoch]), hand = useHand('zeigt', -24, 0.84);
  const mitte = (nr: number): Ort => ({ x: l.x + nr * l.je, y: l.y }), ruht: Ort = { x: mitte(1).x + 34, y: l.y + l.h + 60 }, handOrt = useRef<Ort>(ruht), um = useRef(0), hell = useRef(HELL[0] as number);
  /** Wie weit jeder Hebel gerade umliegt: 1 ist oben, an. */
  const liegt = useRef<number[]>([]);

  useBilder((t) => {
    const dt = klemme(t - um.current, 0, 0.05), an = stand()?.aufgabe.an ?? null, wie = an ? an.filter(Boolean).length : 0;
    um.current = t;
    for (let nr = 0; nr < 4; nr++) {
      const soll = an?.[nr] ? 1 : -1, alt = liegt.current[nr] ?? soll, k = (liegt.current[nr] = sanft ? soll : alt + klemme(soll - alt, -dt * 15, dt * 15)), o = mitte(nr);
      const h = teile.hebel[nr]!, b = teile.birnen[nr]!, oben = k > 0, hat = an?.[nr] ?? false;
      h[oben ? 'an' : 'aus'].setze(o.x, o.y, { z: 16, kipp: -k * KIPPT }); h[oben ? 'aus' : 'an'].weg();
      b[hat ? 'an' : 'aus'].setze(o.x, o.y - l.birne); b[hat ? 'aus' : 'an'].weg();
    }
    hell.current += ((fertig ? HELL[4] : HELL[wie]!) - hell.current) * 0.2;
    werk.hell(hell.current);
    const v = t % 1.4, tippt = vormachen && an !== null, da = { x: mitte(1).x + 4, y: l.y + 18 };
    const ziel = tippt ? entlang([[0, ruht], [0.5, da], [0.75, da], [1.3, ruht]], v) : vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 };
    handOrt.current = nach(handOrt.current, ziel);
    hand.setze(handOrt.current, tippt && v > 0.5 && v < 0.8, undefined, 60);
  });

  const lege = (nr: number): void => { if (stand()) ziehe({ spiel: 'schalter', nr }, { x: mitte(nr).x, y: l.y - l.birne }); };
  useTasten((code) => {
    const nr = Number(/^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1] ?? 0) - 1;
    if (nr < 0) return false;
    lege(nr);
    return true;
  });

  return (
    <Buehne finger={{
      jeder: true,
      // Die ganze Spalte zählt, auch die Birne darüber.
      runter: (o) => { const nr = Math.round((o.x - l.x) / l.je); if (nr >= 0 && nr < 4 && Math.abs(o.y - (l.y - l.birne / 2)) < l.h + l.birne / 2 + 14) lege(nr); },
    }} zeiger={{ ab: mitte(0), halte: [0, 1, 2, 3].map(mitte) }}>
      {!hoch && [0, 1, 2, 3].map((nr) => <Taste key={nr} x={mitte(nr).x} y={l.y + l.h + 24} an={String(nr + 1)} />)}
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}

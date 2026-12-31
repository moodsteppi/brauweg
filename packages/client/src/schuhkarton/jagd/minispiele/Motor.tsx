/** Der Motor vom Raumschiff dröhnt: fünf Stecker ziehen, aber keinen, der gerade Funken sprüht. Jeder hat seinen eigenen Takt, und im grünen Augenblick geht es. */
import { useRef, type ReactNode } from 'react';

import { steckerlauf } from '@brauweg/schuhkarton-kern/jagd/spiele/motor';
import type { MotorAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { baueMotorbrett, HOCH, HOEHE, LAEMPCHEN, QUER } from '../werkfeld/motor';
import { bogen, kette, pocht } from '../werkfeld/regung';
import { Buehne, Taste, Zeigertasten, klemme, nach, useBau, useBilder, useHand, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

const { motor: Z } = SPIEL;
/** So viele Sekunden, bevor er wieder funkt, wird das Lämpchen schon rot: Wer dann erst losdrückt, käme zu spät. */
const VORWARNUNG = 0.15;

export function Motor({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<MotorAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, { werk, sanft } = useWerkstatt(), teile = useBau((m) => baueMotorbrett(m, hoch), [hoch]), hand = useHand('greift', -24, 0.84), handOrt = useRef<Ort>(l.ruht), um = useRef(0), hell = useRef(0.8);
  /** Wie weit jeder schon herunterhängt. */
  const unten = useRef<number[]>([]);

  useBilder((t) => {
    const dt = klemme(t - um.current, 0, 0.05), s = stand(), a = s?.aufgabe ?? null;
    um.current = t;
    let spruehen = 0, frei: number | null = null, reif = false;
    l.stecker.forEach((p, i) => {
      const raus = fertig || (a?.raus[i] ?? false), lauf = a && s ? steckerlauf(a, i, s.zeit) : 0, funkt = !raus && lauf < Z.funkt, bald = !raus && !funkt && a !== null && (1 - lauf) * a.stecker[i]!.takt < VORWARNUNG;
      const k = (unten.current[i] = sanft ? Number(raus) : klemme((unten.current[i] ?? Number(raus)) + (raus ? dt : -dt) * 3.4)), weich = k * k * (3 - 2 * k);
      if (funkt) spruehen++;
      if (!raus && frei === null) { frei = i; reif = !funkt && !bald; }
      const bebt = funkt && !sanft ? 1 : 0, x = p.x + bebt * 1.7 * Math.sin(t * 71 + i), y = p.y + bebt * 1.7 * Math.sin(t * 59 + i * 2), haengt = { x: p.x + (i % 2 ? -9 : 9), y: p.y + l.haengt * weich + (raus ? 3 * Math.sin(t * 2.4 + i) * weich : 0) };
      if (k > 0) { teile.steckt[i]!.weg(); teile.haengt[i]!.setze(haengt.x, haengt.y, { z: HOEHE + 14 + 44 * Math.sin(Math.PI * weich), dreh: (i % 2 ? -1 : 1) * 150 * weich + 5 * Math.sin(t * 2.1 + i) }); } else { teile.haengt[i]!.weg(); teile.steckt[i]!.setze(x, y, { z: HOEHE, s: raus || funkt || bald || sanft ? 1 : pocht(t, 0.05) }); }
      // Das Kabel kommt von unten. Gezogen macht es einen Bogen, denn der Stecker liegt jetzt tiefer.
      const w = ((i % 2 ? -1 : 1) * 150 * weich * Math.PI) / 180, an = k > 0 ? { x: haengt.x + Math.sin(w) * 34, y: haengt.y - Math.cos(w) * 34 } : { x, y: y + 40 }, von = l.kabel[i]!, seite = (i % 2 ? -1 : 1) * 46 * weich;
      kette(teile.kabel[i]!, (q) => bogen([von, l.unten], [von + seite, l.unten - 70], [an.x + Math.sin(w) * 40 + seite, an.y + (k > 0 ? -Math.cos(w) * 40 : 60)], [an.x, an.y], q), () => HOEHE + 12 + 20 * Math.sin(Math.PI * weich));
      const zeigt = funkt ? Math.floor(t * (sanft ? 3 : 15) + i * 0.7) % 2 : -1;
      teile.funken[i]!.forEach((f, j) => { if (j === zeigt) f.setze(x, y, { z: HOEHE + 36, dreh: sanft ? 0 : (Math.floor(t * 15) * 67 + i * 40) % 360, s: 0.92 + (sanft ? 0 : 0.12 * Math.sin(t * 43 + i)) }); else f.weg(); });
      const da = raus ? 'aus' : funkt || bald ? 'funkt' : 'ruht';
      for (const n of ['funkt', 'ruht', 'aus'] as const) if (n === da) teile.lampen[i]![n].setze(p.x, p.y - LAEMPCHEN, { z: 4 }); else teile.lampen[i]![n].weg();
    });
    hell.current += ((fertig ? 1.04 : 0.82 + 0.025 * spruehen) - hell.current) * 0.2;
    werk.hell(hell.current);
    // Vorgemacht wird das Warten: Sie schwebt vor dem Stecker und zieht erst, wenn er Ruhe gibt.
    const vor = vormachen && frei !== null ? l.stecker[frei]! : null, ziel = vor ? (reif ? { x: vor.x + 6, y: vor.y + 22 } : { x: vor.x + 34, y: vor.y + 74 }) : vormachen ? l.ruht : { x: l.ruht.x + 60, y: l.ruht.y + 280 };
    handOrt.current = nach(handOrt.current, ziel);
    hand.setze(handOrt.current, vor !== null && reif, undefined, 70);
  });

  const zieh = (i: number): void => { const s = stand(), p = l.stecker[i]!; if (s) ziehe({ spiel: 'motor', stecker: i, um: s.zeit }, p); };
  useTasten((code) => {
    const nr = Number(/^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1] ?? 0) - 1;
    if (nr < 0) return false;
    zieh(nr);
    return true;
  });

  return (
    <Buehne finger={{
      jeder: true,
      runter: (o) => {
        const nah = l.stecker.map((p, i) => ({ i, weit: Math.max(Math.abs(o.x - p.x) / l.nahX, Math.abs(o.y - p.y) / l.nahY) })).sort((p, q) => p.weit - q.weit)[0]!;
        if (nah.weit <= 1) zieh(nah.i);
      },
    }} zeiger={{ ab: l.stecker[0]!, halte: [...l.stecker] }}>
      {!hoch && l.stecker.map((p, i) => <Taste key={i} x={p.x} y={p.y + 64} an={String(i + 1)} />)}
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}

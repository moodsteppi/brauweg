/** Die Badewanne läuft über: zwei Räder, und das Wasser rüttelt immer an einem davon. Genau das dreht man ein Stück zu. Mit jedem guten Druck wird der Strahl dünner. */
import { useRef, type ReactNode } from 'react';

import type { WanneAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { pocht } from '../werkfeld/regung';
import { baueArmatur, HOCH, JE_DRUCK, NAH, OBENAUF, QUER, RAD } from '../werkfeld/wanne';
import { Buehne, Taste, Zeigertasten, klemme, nach, useBau, useBilder, useHand, useTasten, useWerkstatt, type Offenteil, type Ort } from './Buehne';

/** So lange (s) spritzt es, wenn man am falschen gedreht hat. */
const SPRITZT = 0.55;

export function Wanne({ fertig, hoch, vormachen, stand, ziehe }: Offenteil<WanneAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, { sanft } = useWerkstatt(), teile = useBau((m) => baueArmatur(m, hoch), [hoch]), hand = useHand('greift', -24, 0.84), handOrt = useRef<Ort>(l.ruht), um = useRef(0);
  const winkel = useRef<[number, number]>([0, 0]), dick = useRef(1), daneben = useRef<{ griff: 0 | 1; seit: number } | null>(null), falsch = useRef<0 | 1 | null>(null);

  useBilder((t) => {
    const dt = klemme(t - um.current, 0, 0.05), a = stand()?.aufgabe ?? null, plan = a?.plan ?? [], dran = a?.dran ?? 0, offen = plan.length ? 1 - dran / plan.length : 1, jetzt = !fertig && a ? plan[dran] ?? null : null;
    um.current = t;
    if (falsch.current !== null) { daneben.current = { griff: falsch.current, seit: t }; falsch.current = null; }
    const patzer = daneben.current && t - daneben.current.seit < SPRITZT ? daneben.current : null;
    l.rad.forEach((p, i) => {
      // Zugedreht wird rechtsherum. Wie weit, folgt aus dem, was geschafft ist: So stimmt es auch, wenn der Server einen Zug zurücknimmt.
      const soll = plan.slice(0, dran).filter((g) => g === i).length * JE_DRUCK, ist = winkel.current[i]!, klappert = jetzt === i;
      winkel.current[i as 0 | 1] = sanft ? soll : ist + (soll - ist) * Math.min(1, dt * 16);
      const bebt = klappert && !sanft ? 1 : 0, nein = patzer?.griff === i && !sanft ? 9 * Math.sin((t - patzer.seit) * 40) * (1 - (t - patzer.seit) / SPRITZT) : 0;
      teile.raeder[i]!.setze(p.x + bebt * 2.2 * Math.sin(t * 73), p.y + bebt * 2.2 * Math.sin(t * 61 + 1), { dreh: winkel.current[i]! + bebt * 7 * Math.sin(t * 44) + nein, s: klappert && sanft ? 1.05 : 1 });
      if (klappert) teile.kranz[i]!.setze(p.x, p.y, { z: 24, dreh: sanft ? 0 : (t * 70) % 360, s: sanft ? 1 : pocht(t, 0.04) }); else teile.kranz[i]!.weg();
    });
    const ziel = fertig ? 0 : 0.28 + 0.72 * offen;
    dick.current += (ziel - dick.current) * (sanft ? 1 : 0.2);
    const flattert = sanft ? 0 : 0.05 * Math.sin(t * 31);
    if (dick.current > 0.04) teile.strahl.setze(l.hahn.x, l.hahn.y + 14, { z: 52, sx: dick.current * (1 + flattert), sz: dick.current }); else teile.strahl.weg();
    // Unten spritzt es auf, je mehr herauskommt, desto höher. Am Ende fallen nur noch einzelne Tropfen.
    teile.tropfen.forEach((d, i) => {
      if (fertig) {
        const v = (t * 0.9) % 1;
        if (i === 0) d.setze(l.hahn.x, l.hahn.y + 20 + (l.unten - l.hahn.y - 20) * v * v, { z: 54, s: 1 - 0.3 * v }); else d.weg();
        return;
      }
      const v = sanft ? (i * 0.37) % 1 : (t * 1.7 + i * 0.37) % 1, w = i % 2 ? 1 : -1, weit = (26 + ((i * 29) % 58)) * (0.5 + 0.5 * offen);
      d.setze(l.hahn.x + w * (14 + weit * v), l.unten - 12 - 88 * (0.4 + 0.6 * offen) * v * (1 - v) * 2, { z: 58 + 4 * i, s: (1 - 0.5 * v) * (0.5 + 0.5 * offen) });
    });
    // Am falschen gedreht, spritzt es dort heraus.
    teile.spritzer.forEach((d, i) => {
      if (!patzer) { d.weg(); return; }
      const v = klemme((t - patzer.seit) / SPRITZT), w = (i / teile.spritzer.length) * 2 * Math.PI, p = l.rad[patzer.griff]!, r = RAD * 0.5 + 78 * v;
      d.setze(p.x + Math.cos(w) * r, p.y + Math.sin(w) * r + 60 * v * v, { z: OBENAUF + 20 * Math.sin(Math.PI * v), s: 1.2 * (1 - v * 0.8) });
    });
    const vor = vormachen && jetzt !== null ? l.rad[jetzt]! : null, v = t % 1, dreht = vor !== null && v > 0.35 && v < 0.75, dorthin = vor ? (dreht ? { x: vor.x + 34, y: vor.y + 18 } : { x: vor.x + 6, y: vor.y - 34 }) : vormachen ? l.ruht : { x: l.ruht.x + 60, y: l.ruht.y + 280 };
    handOrt.current = nach(handOrt.current, dorthin);
    hand.setze(handOrt.current, dreht, undefined, OBENAUF + 14);
  });

  const drehe = (griff: 0 | 1): void => {
    const s = stand();
    if (!s) return;
    if (s.aufgabe && s.aufgabe.plan[s.aufgabe.dran] !== griff) falsch.current = griff;
    ziehe({ spiel: 'wanne', griff }, l.rad[griff]);
  };
  useTasten((code) => {
    const nr = Number(/^(?:Digit|Numpad)([12])$/.exec(code)?.[1] ?? 0);
    if (!nr) return false;
    drehe(nr === 1 ? 0 : 1);
    return true;
  });

  return (
    <Buehne finger={{
      jeder: true,
      runter: (o) => {
        const weit = l.rad.map((p) => Math.hypot(o.x - p.x, o.y - p.y)), griff = weit[0]! <= weit[1]! ? 0 : 1;
        if (weit[griff]! <= NAH) drehe(griff);
      },
    }} zeiger={{ ab: l.rad[0], halte: [...l.rad] }}>
      {!hoch && l.rad.map((p, i) => <Taste key={i} x={p.x} y={p.y + RAD + 34} an={String(i + 1)} />)}
      {!hoch && <Zeigertasten x={34} y={326} />}
    </Buehne>
  );
}

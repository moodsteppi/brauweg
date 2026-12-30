/** Jemand hat das Licht ausgemacht: vier Schalter, und jeder legt seine Nachbarn mit um. Hell ist es erst, wenn alle an sind. */
import { memo, useRef, type ReactNode } from 'react';

import type { SchalterAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, STRICH, Taste, Wand, Zeigertasten, entlang, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

/** Mitte des ersten Schalters, Abstand zum nächsten, halbe Breite und Höhe eines Schalters, und wie weit darüber seine Birne hängt. */
interface Leiste { x: number; y: number; je: number; b: number; h: number; birne: number }
const QUER: Leiste = { x: 153, y: 232, je: 138, b: 52, h: 76, birne: 132 }, HOCH: Leiste = { x: 216, y: 236, je: 96, b: 42, h: 88, birne: 176 };
const NACHT = '#17131f', AN = '#6fae4e';

/** Ein Kippschalter: oben und grün ist an, unten und rot ist aus. Die Lage sagt es auch ohne Farbe. */
const Kippschalter = memo(function Kippschalter({ an, b, h }: { an: boolean; b: number; h: number }): ReactNode {
  return (
    <>
      <path d={`M${-b} ${-h}H${b}V${h}H${-b}Z`} fill={FARBE.tinte} opacity="0.3" transform="translate(4 7)" />
      <path d={`M${-b} ${-h}H${b}V${h}H${-b}Z`} fill={FARBE.creme} {...STRICH} strokeWidth="4" />
      {[-1, 1].map((s) => <path key={s} d={`M-5 ${s * (h - 11)}H5M0 ${s * (h - 11) - 5}V${s * (h - 11) + 5}`} {...STRICH} strokeWidth="2.4" />)}
      <rect x="-19" y={-h + 24} width="38" height={2 * h - 48} rx="19" fill={an ? '#c9e6b4' : '#d8c3a5'} {...STRICH} />
      <g className="skm-kippt" style={{ transform: `translateY(${(an ? -1 : 1) * (h - 45)}px)` }}>
        <circle r="25" cy="5" fill={FARBE.tinte} opacity="0.35" /><circle r="25" fill={an ? AN : FARBE.terrakotta} {...STRICH} strokeWidth="4" />
        <path d={an ? 'M0 -9V9' : 'M-7 0A7 7 0 1 0 7 0A7 7 0 1 0 -7 0'} fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" />
      </g>
    </>
  );
});
/** Die Birne dazu. Leuchtet sie, hat sie Strahlen. */
const Birne = memo(function Birne({ an }: { an: boolean }): ReactNode {
  return (
    <>
      {an && <><circle r="62" fill="#ffe08a" opacity="0.35" /><path className="skm-wink" d="M0 -40V-52M35 -20L45 -26M-35 -20L-45 -26M35 20L45 26M-35 20L-45 26" {...STRICH} stroke="#ffe08a" strokeWidth="6" /></>}
      <path d="M-11 20H11V34H-11Z" fill="#9aa5ab" {...STRICH} /><path d="M0 -28A24 24 0 0 1 13 16H-13A24 24 0 0 1 0 -28Z" fill={an ? '#ffe08a' : '#6d6672'} {...STRICH} strokeWidth="4" />
      <path d="M-7 14L-4 -4L0 4L4 -4L7 14" fill="none" stroke={an ? FARBE.terrakotta : FARBE.tinte} strokeWidth="2.6" strokeLinejoin="round" />
    </>
  );
});

export function Schalter({ gesperrt, fertig, hoch, vormachen, stand, ziehe }: Offenteil<SchalterAufgabe>): ReactNode {
  const l = hoch ? HOCH : QUER, hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const mitte = (nr: number): Ort => ({ x: l.x + nr * l.je, y: l.y }), ruht: Ort = { x: mitte(1).x + 34, y: l.y + l.h + 60 }, handOrt = useRef<Ort>(ruht);
  const an = stand()?.aufgabe.an ?? null, hell = an ? an.filter(Boolean).length : 0;

  useBilder((t) => {
    const p = handOrt.current, v = t % 1.4, tippt = vormachen && an !== null, da = { x: mitte(1).x + 4, y: l.y + 18 };
    const ziel = tippt ? entlang([[0, ruht], [0.5, da], [0.75, da], [1.3, ruht]], v) : vormachen ? ruht : { x: ruht.x + 60, y: ruht.y + 280 }, druck = tippt && v > 0.5 && v < 0.8;
    handOrt.current = { x: p.x + (ziel.x - p.x) * 0.24, y: p.y + (ziel.y - p.y) * 0.24 };
    setze(hand.current, handOrt.current, druck ? ' scale(0.94)' : ''); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = druck ? '1' : '0';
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
      <Wand farbe="#c8b6d2" linie="#b7a3c4" />
      <path d="M-900 330H1620V1060H-900Z" fill="#8f7a9c" /><path d="M-900 330H1620" {...STRICH} strokeWidth="5" opacity={hoch ? 0 : 1} />
      {/* So dunkel ist es noch. Darüber liegen Birnen und Schalter: Die sieht man immer. */}
      <rect className="skm-nacht" x="-900" y="-700" width="2520" height="1760" fill={NACHT} style={{ opacity: fertig ? 0 : 0.68 - hell * 0.14 }} />
      {/* Ein Kabel hält sie zusammen: Wer hier drückt, trifft auch daneben. */}
      <path d={`M${l.x} ${l.y}H${l.x + 3 * l.je}`} stroke={FARBE.tinte} strokeWidth="15" /><path d={`M${l.x} ${l.y}H${l.x + 3 * l.je}`} stroke={FARBE.senf} strokeWidth="7" />
      {[0, 1, 2, 3].map((nr) => {
        const o = mitte(nr);
        return (
          <g key={nr} data-schalter={nr} data-an={an?.[nr] || undefined}>
            <path d={`M${o.x} ${o.y - l.h}V${o.y - l.birne + 30}`} stroke={FARBE.tinte} strokeWidth="9" /><path d={`M${o.x} ${o.y - l.h}V${o.y - l.birne + 30}`} stroke={an?.[nr] ? '#ffe08a' : '#8d8296'} strokeWidth="3.4" />
            <g transform={`translate(${o.x} ${o.y - l.birne})`}><Birne an={an?.[nr] ?? false} /></g>
            <g transform={`translate(${o.x} ${o.y})`}><Kippschalter an={an?.[nr] ?? false} b={l.b} h={l.h} /></g>
            {!hoch && <Taste x={o.x} y={o.y + l.h + 24} an={String(nr + 1)} />}
          </g>
        );
      })}
      {!hoch && <Zeigertasten x={34} y={326} />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-24} s={0.84} className={gesperrt ? 'skm-aua' : undefined} />
    </Buehne>
  );
}

/** Den Damm aufkurbeln: Links steigt und fällt der Druck, rechts zählen die Zähne. Gedreht wird mit einem Tipp, solange er im Grünen steht. Einfaches Bild, bis es direkt an der Welle in der Welt gespielt wird. */
import { useRef } from 'react';

import { gibtNach, wasserdruck } from '@brauweg/schuhkarton-kern/jagd/knack/kurbeln';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { GRUEN, RAND, SAND, Svg, type Aufgabe, type Spielteil } from './teil';

const ROHR = { x: 60, b: 52, y: 14, h: 112 } as const;

export const kurbeln: Spielteil<Aufgabe<'kurbeln'>> = {
  zieht: false,
  taste: 'leer',
  hand(tisch) {
    const ruck = (): void => { tisch.tu({ spiel: 'kurbeln', um: tisch.zeit() }); };
    return { runter: ruck, taste: (t) => { if (t === 'druck') ruck(); } };
  },
  Bild({ aufgabe: a, tisch }) {
    const wasser = useRef<SVGRectElement>(null), kurbel = useRef<SVGGElement>(null);
    useBilder(() => {
      const { aufgabe } = tisch.bild(), zeit = tisch.zeit(), h = ROHR.h * wasserdruck(aufgabe, zeit);
      wasser.current!.setAttribute('y', (ROHR.y + ROHR.h - h).toFixed(1));
      wasser.current!.setAttribute('height', h.toFixed(1));
      wasser.current!.setAttribute('fill', gibtNach(aufgabe, zeit) ? GRUEN : FARBE.terrakotta);
      kurbel.current!.setAttribute('transform', `translate(230 70) rotate(${(aufgabe.zaehne * 90).toFixed(0)})`);
    });
    return (
      <Svg>
        <rect x={ROHR.x} y={ROHR.y} width={ROHR.b} height={ROHR.h} rx="8" fill={SAND} {...RAND} />
        <rect ref={wasser} x={ROHR.x + 5} width={ROHR.b - 10} rx="4" />
        {/* Darunter lässt sie sich drehen. */}
        <path d={`M${ROHR.x - 12} ${ROHR.y + ROHR.h * (1 - KNACK.kurbeln.leicht)}h${ROHR.b + 24}`} {...RAND} strokeDasharray="9 8" />
        <g ref={kurbel}><circle r="34" fill={SAND} {...RAND} /><path d="M0 0H54" {...RAND} strokeWidth="13" /><circle cx="54" r="11" fill={FARBE.senf} {...RAND} /></g>
        {Array.from({ length: a.anzahl }, (_, i) => <circle key={i} cx={306} cy={28 + i * 28} r="8" fill={i < a.zaehne ? GRUEN : FARBE.creme} {...RAND} strokeWidth="3.5" />)}
      </Svg>
    );
  },
};

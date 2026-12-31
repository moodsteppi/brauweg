/** Den Damm aufkurbeln: Gespielt wird an der Welle in der Welt (modelle/wildgarten/kurbelblick.ts), dort steht das Manometer. Hier ist nur der große Knopf dazu; er leuchtet, solange sie nachgibt, und dreht sich mit jedem Zahn. */
import { useRef } from 'react';

import { gibtNach, wasserdruck } from '@brauweg/schuhkarton-kern/jagd/knack/kurbeln';

import { t } from '../../../i18n';
import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { GRUEN, RAND, Svg, type Aufgabe, type Spielteil } from './teil';

/** Mitte und Halbmesser vom Handrad; der Ring darum zeigt den Druck, damit man es auch dort sieht, wo man drückt. */
const RAD = { x: 74, y: 70, r: 40, ring: 58 } as const, UMFANG = 2 * Math.PI * RAD.ring;

export const kurbeln: Spielteil<Aufgabe<'kurbeln'>> = {
  zieht: false,
  taste: 'leer',
  hand(tisch) {
    const ruck = (): void => { tisch.tu({ spiel: 'kurbeln', um: tisch.zeit() }); };
    return { runter: ruck, taste: (was) => { if (was === 'druck') ruck(); } };
  },
  Bild({ aufgabe: a, tisch }) {
    const knopf = useRef<SVGRectElement>(null), ring = useRef<SVGCircleElement>(null), rad = useRef<SVGGElement>(null), dreht = useRef(a.zaehne);
    useBilder(() => {
      const { aufgabe } = tisch.bild(), zeit = tisch.zeit(), gruen = gibtNach(aufgabe, zeit), farbe = gruen ? GRUEN : FARBE.terrakotta;
      knopf.current!.setAttribute('fill', gruen ? '#a9dd86' : FARBE.creme);
      ring.current!.setAttribute('stroke', farbe);
      ring.current!.setAttribute('stroke-dasharray', `${(UMFANG * wasserdruck(aufgabe, zeit)).toFixed(1)} ${UMFANG.toFixed(1)}`);
      dreht.current += (aufgabe.zaehne - dreht.current) * 0.22;
      rad.current!.setAttribute('transform', `translate(${RAD.x} ${RAD.y}) rotate(${(dreht.current * 300).toFixed(1)})`);
    });
    return (
      <Svg>
        <rect ref={knopf} x="4" y="6" width="352" height="128" rx="30" {...RAND} />
        <circle cx={RAD.x} cy={RAD.y} r={RAD.ring} fill="none" stroke={FARBE.tinte} strokeWidth="13" opacity="0.16" />
        <circle ref={ring} cx={RAD.x} cy={RAD.y} r={RAD.ring} fill="none" strokeWidth="11" strokeLinecap="round" transform={`rotate(-90 ${RAD.x} ${RAD.y})`} />
        <g ref={rad}><circle r={RAD.r} fill="#c3cfd2" {...RAND} /><path d={`M0 0V${-RAD.r + 6}`} {...RAND} strokeWidth="11" /><circle r="8" fill={FARBE.tinte} /><circle cy={-RAD.r + 7} r="13" fill={FARBE.terrakotta} {...RAND} /></g>
        <text x="152" y="66" fill={FARBE.tinte} style={{ fontSize: 40 }}>{t('schuhkarton.jagd.tat.kurbeln')}</text>
        {Array.from({ length: a.anzahl }, (_, i) => <circle key={i} cx={164 + i * 36} cy={98} r="12" fill={i < a.zaehne ? GRUEN : FARBE.creme} {...RAND} strokeWidth="4" />)}
      </Svg>
    );
  },
};

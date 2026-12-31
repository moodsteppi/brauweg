/** Ein Schieberegler und eine verborgene Stelle. Je näher, desto mehr Striche; beim fünften bleiben, dann klickt es von selbst. */
import { useRef } from 'react';

import { striche } from '@brauweg/schuhkarton-kern/jagd/knack/tresor';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { GRUEN, HAKEN, RAND, SAND, Schlossbild, Svg, type Aufgabe, type Spielteil } from './teil';

const { striche: { length: ALLE }, halten } = KNACK.tresor;
const LEISTE = { x: 34, b: 292, y: 108 } as const;
/** So schnell schieben die Pfeiltasten: Quer durch die Zone dauert es länger, als ein Mensch zum Loslassen braucht. */
const TEMPO = 0.42;
const rund = (stand: number): number => Math.round(Math.min(1, Math.max(0, stand)) * 1000) / 1000;

export const tresor: Spielteil<Aufgabe<'tresor'>> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let finger: number | null = null, rest = 0;
    const schiebe = (stand: number): void => { if (tisch.bild().aufgabe.stand !== stand) tisch.sammle({ spiel: 'tresor', stand, um: tisch.zeit() }); };
    // Der Regler kommt zum Finger, egal wie hoch der auf der Karte liegt.
    const nach = ([x]: readonly [number, number]): void => { finger = rund((x - LEISTE.x) / LEISTE.b); schiebe(finger); };
    return {
      runter: nach, zieht: nach,
      hoch() { finger = null; tisch.leere(); },
      bild(dt) {
        const { x } = tisch.pfeile(), { stand } = tisch.bild().aufgabe;
        if (finger !== null) { schiebe(finger); return; }
        if (!x) { rest = 0; return; }
        // Der Stand hat drei Stellen. Was ein halb gezogener Stick darunter schiebt, zählt im nächsten Bild mit.
        const genau = stand + rest + x * TEMPO * dt, neu = rund(genau);
        rest = neu === rund(stand) ? genau - stand : 0;
        schiebe(neu);
      },
    };
  },
  Bild({ tisch }) {
    const regler = useRef<SVGGElement>(null), balken = useRef<SVGGElement>(null), schloss = useRef<SVGGElement>(null), ring = useRef<SVGCircleElement>(null), war = useRef(-1);
    useBilder(() => {
      const { aufgabe: a } = tisch.bild(), n = striche(a), drin = a.drinSeit !== null && !a.offen;
      regler.current!.setAttribute('transform', `translate(${(LEISTE.x + a.stand * LEISTE.b).toFixed(1)} ${LEISTE.y})`);
      ring.current!.setAttribute('stroke-dasharray', `${a.offen ? 100 : drin ? Math.min(100, ((tisch.zeit() - a.drinSeit!) / halten) * 100).toFixed(0) : 0} 200`);
      if (n === war.current) return;
      if (war.current >= 0 && n > war.current) fuehle('druck');
      war.current = n;
      [...balken.current!.children].forEach((b, i) => b.firstElementChild!.toggleAttribute('data-an', i < n));
      schloss.current!.toggleAttribute('data-wackelt', n === ALLE);
    });
    return (
      <Svg>
        <g ref={balken}>
          {Array.from({ length: ALLE }, (_, i) => {
            const h = 20 + i * 10, letzter = i === ALLE - 1;
            return (
              <g key={i} transform={`translate(${28 + i * 40} 72)`}><g className="skk-strich">
                {letzter && <path className="skk-strahl" d="M-7 -64l-9 -5M41 -64l9 -5M17 -70v-0.1" {...RAND} />}
                <rect y={-h} width={letzter ? 36 : 28} height={h} rx="7" fill={FARBE.creme} {...RAND} strokeWidth={letzter ? 5 : 3.5} />
                {letzter && <path d={HAKEN} transform={`translate(18 ${-h / 2}) scale(1.35)`} fill="none" {...RAND} />}
              </g></g>
            );
          })}
        </g>
        <g transform="translate(292 40)">
          <circle r="33" fill="none" stroke={FARBE.tinte} strokeWidth="11" opacity="0.2" />
          <circle ref={ring} r="33" fill="none" stroke={GRUEN} strokeWidth="9" pathLength="100" strokeLinecap="butt" transform="rotate(-90)" />
          <g ref={schloss} className="skk-wackler"><Schlossbild x={0} y={-3} s={0.86} auf={false} /></g>
        </g>
        <rect x={LEISTE.x - 14} y={LEISTE.y - 10} width={LEISTE.b + 28} height="20" rx="10" fill={SAND} {...RAND} />
        <path d={Array.from({ length: 11 }, (_, i) => `M${LEISTE.x + i * (LEISTE.b / 10)} ${LEISTE.y - 4}v8`).join('')} stroke={FARBE.tinte} strokeWidth="2.5" opacity="0.4" />
        <g ref={regler}>
          <rect x="-21" y="-24" width="42" height="48" rx="13" fill={FARBE.terrakotta} {...RAND} /><path d="M-8 -11V11M0 -13V13M8 -11V11" {...RAND} stroke={FARBE.creme} />
        </g>
      </Svg>
    );
  },
};

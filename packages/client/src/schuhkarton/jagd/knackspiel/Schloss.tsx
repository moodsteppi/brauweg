/** Drei Stifte im Schloss: Der Zeiger pendelt, getippt wird, solange er im Grünen steht. Nach jedem Treffer liegt das Grüne woanders. */
import { useRef } from 'react';

import { gruen, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knack/schloss';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { DUNKELGRUEN, GRUEN, RAND, SAND, Schlossbild, Svg, type Aufgabe, type Spielteil } from './teil';

const BAHN = { x: 86, b: 258, y: 34, h: 48 } as const;
const ortX = (anteil: number): number => BAHN.x + anteil * BAHN.b;

export const schloss: Spielteil<Aufgabe<'schloss'>> = {
  zieht: false,
  taste: 'leer',
  hand(tisch) {
    const tippe = (): void => { tisch.tu({ spiel: 'schloss', um: tisch.zeit() }); };
    return { runter: tippe, taste: (t) => { if (t === 'druck') tippe(); } };
  },
  Bild({ aufgabe: a, gesperrt, tisch }) {
    const dietrich = useRef<SVGGElement>(null), blieb = useRef<number | null>(null);
    useBilder(() => {
      const { aufgabe, gesperrt: zu, fertig } = tisch.bild(), ort = zeigerOrt(aufgabe, tisch.zeit());
      // Nach einem Fehler und am Ende bleibt der Dietrich, wo er war: So sieht man, woran es lag.
      blieb.current = zu || fertig ? blieb.current ?? ort : null;
      dietrich.current!.setAttribute('transform', `translate(${ortX(blieb.current ?? ort).toFixed(1)} ${BAHN.y})`);
    });
    const { von, bis } = gruen(a), x = ortX(von), b = (bis - von) * BAHN.b, war = a.treffer > 0 ? a.felder[a.treffer - 1]! : null;
    return (
      <Svg>
        <Schlossbild x={38} y={50} s={1.15} auf={a.treffer >= a.felder.length} />
        {a.felder.map((_, i) => <circle key={i} cx={20 + i * 18} cy="116" r="6.5" fill={i < a.treffer ? GRUEN : FARBE.creme} {...RAND} strokeWidth="3.5" />)}
        <rect x={BAHN.x - 8} y={BAHN.y} width={BAHN.b + 16} height={BAHN.h} rx="14" fill={SAND} {...RAND} />
        {/* Zacken an den Rändern: Das Feld ist auch ohne Farbe zu finden. */}
        {a.treffer < a.felder.length && (
          <g className="skk-feld" key={a.treffer}>
            <rect x={x} y={BAHN.y + 2} width={b} height={BAHN.h - 4} rx="7" fill={GRUEN} />
            <path d={`M${x} ${BAHN.y - 9}v10M${x + b} ${BAHN.y - 9}v10M${x} ${BAHN.y + BAHN.h - 1}v10M${x + b} ${BAHN.y + BAHN.h - 1}v10`} {...RAND} stroke={DUNKELGRUEN} strokeWidth="5" />
          </g>
        )}
        {war !== null && <rect key={`war${a.treffer}`} className="skk-verblasst" x={ortX(war)} y={BAHN.y - 6} width={b} height={BAHN.h + 12} rx="9" fill={FARBE.senf} />}
        <g ref={dietrich}>
          <path d={`M0 -14V${BAHN.h + 14}`} {...RAND} strokeWidth="13" /><path d={`M0 -14V${BAHN.h + 14}`} {...RAND} stroke={FARBE.creme} strokeWidth="6" />
          <circle cy={BAHN.h + 22} r="12" fill={FARBE.terrakotta} {...RAND} />
          {gesperrt && <path d={`M-7 ${BAHN.h + 15}l14 14m0 -14l-14 14`} {...RAND} stroke={FARBE.creme} />}
        </g>
      </Svg>
    );
  },
};

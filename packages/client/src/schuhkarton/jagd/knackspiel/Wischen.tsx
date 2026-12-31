/** Staub von der Klappe wischen, zwei Schichten. Putzen tut nur, was sich bewegt; einen Fehler gibt es nicht. */
import { useRef } from 'react';

import { staubfeld } from '@brauweg/schuhkarton-kern/jagd/knack/wischen';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { aufKarte, EISEN, RAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { spalten, zeilen, lappen: R } = KNACK.wischen, FELDER = Array.from({ length: spalten * zeilen }, (_, i) => staubfeld(i));
/** So schnell führen die Pfeiltasten den Lappen, in Einheiten der Karte je Sekunde. */
const TEMPO = 720;
/** Hier liegt er, bis ihn jemand nimmt: Der erste Strich nach rechts trifft gleich zwei Reihen. */
const ANFANG: Stelle = [34, KNACKFELD.h / zeilen];
/** Weniger ist nur ein zitternder Finger. */
const RUCK = 1.5;

interface Lappenhand extends Hand { lappen(): Stelle; liegt(): boolean }
export const wischen: Spielteil<Aufgabe<'wischen'>, Lappenhand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let ort = ANFANG, finger = false, unten = false, benutzt = false;
    const putze = (nach: Stelle): void => {
      const weit = Math.hypot(nach[0] - ort[0], nach[1] - ort[1]);
      ort = nach;
      // Wer zu früh aufsetzt, fängt an, sobald es zählt.
      if (!tisch.frei()) { unten = false; return; }
      if (unten && weit < RUCK) return;
      benutzt = true;
      tisch.sammle({ spiel: 'wischen', punkte: [...nach], neu: !unten, um: tisch.zeit() });
      unten = true;
    };
    return {
      lappen: () => ort,
      liegt: () => !benutzt,
      runter(o) { finger = true; unten = false; putze(aufKarte(o)); },
      zieht: (o) => putze(aufKarte(o)),
      hoch() { finger = unten = false; tisch.leere(); },
      bild(dt) {
        const { x, y } = tisch.pfeile();
        if (finger) { if (!unten) putze(ort); return; }
        if (x || y) putze(aufKarte([ort[0] + x * TEMPO * dt, ort[1] + y * TEMPO * dt])); else if (unten) { unten = false; tisch.leere(); }
      },
    };
  },
  Bild({ tisch, hand }) {
    const dick = useRef<SVGGElement>(null), duenn = useRef<SVGGElement>(null), lappen = useRef<SVGGElement>(null), war = useRef<number[]>([]);
    useBilder(() => {
      const { staub } = tisch.bild().aufgabe, [x, y] = hand.lappen();
      staub.forEach((n, i) => {
        if (war.current[i] === n) return;
        war.current[i] = n;
        dick.current!.children[i]!.setAttribute('visibility', n > 1 ? 'visible' : 'hidden');
        duenn.current!.children[i]!.setAttribute('visibility', n > 0 ? 'visible' : 'hidden');
      });
      lappen.current!.setAttribute('transform', `translate(${x} ${y})`);
      lappen.current!.toggleAttribute('data-ruht', hand.liegt());
    });
    const flocken = FELDER.map(([x, y], i) => <circle key={i} cx={x + ((i * 7) % 5) - 2} cy={y + ((i * 5) % 7) - 3} r={24 + ((i * 3) % 4)} />);
    return (
      <Svg>
        <defs>
          <clipPath id="skk-klappe"><rect x="3" y="3" width="354" height="134" rx="14" /></clipPath>
          <pattern id="skk-flusen" width="26" height="22" patternUnits="userSpaceOnUse">
            <rect width="26" height="22" fill="#8d8478" /><path d="M4 6q4 -5 8 0t7 1M15 17q3 -4 7 -1" stroke="#5e564d" strokeWidth="2.4" fill="none" strokeLinecap="round" /><circle cx="6" cy="16" r="2" fill="#c9bfb0" />
          </pattern>
        </defs>
        <rect x="3" y="3" width="354" height="134" rx="14" fill={EISEN} />
        {/* Darunter blitzt es: Man sieht, wo es schon sauber ist. */}
        <path d="M60 137L120 3H150L90 137ZM250 137L310 3H322L262 137Z" fill={FARBE.creme} opacity="0.75" />
        <circle cx="180" cy="70" r="40" fill={FARBE.senf} {...RAND} /><path d="M180 48a13 13 0 0 1 7 24l5 22h-24l5 -22a13 13 0 0 1 7 -24Z" fill={FARBE.tinte} />
        <g clipPath="url(#skk-klappe)">
          <g ref={duenn} fill="#b3a998" opacity="0.72">{flocken}</g>
          <g ref={dick} fill="url(#skk-flusen)" opacity="0.94">{flocken}</g>
        </g>
        <rect x="3" y="3" width="354" height="134" rx="14" fill="none" {...RAND} />
        <g ref={lappen} className="skk-lappen">
          <g>
            <path d={`M${-R - 4} -12Q-20 -${R + 5} -4 -${R}Q12 -${R + 7} ${R + 2} -14Q${R + 9} 2 ${R} 14Q10 ${R + 7} -6 ${R}Q-22 ${R + 5} ${-R - 3} 12Q${-R + 3} 0 ${-R - 4} -12Z`} fill={FARBE.terrakotta} {...RAND} />
            <path d="M-14 -8Q-2 -14 12 -7M-15 4Q0 -3 14 6" fill="none" stroke={FARBE.creme} strokeWidth="3.5" strokeLinecap="round" />
          </g>
        </g>
      </Svg>
    );
  },
};

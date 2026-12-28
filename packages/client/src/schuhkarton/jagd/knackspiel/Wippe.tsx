/**
 * Der Schlüssel liegt auf einem Brett, das kippen will. Wer unten links oder rechts hält, zieht diese Seite an ihrer Schnur herunter, und
 * der Schlüssel rutscht dorthin. Nur die Zeit im mittleren Drittel zählt. Pfeile stehen hier nirgends: Sie ließen offen, ob das Brett
 * oder der Schlüssel gemeint ist.
 */
import { useRef } from 'react';

import type { Seite, WippeAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { jetzt, useBilder } from '../minispiele/Buehne';
import { DUNKELGRUEN, GRUEN, RAND, SAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { mitte, halten, kippt, kraft } = KNACK.wippe;
const X = KNACKFELD.b / 2, BRETT = { y: 58, halb: 150, dick: 14, /** Hier läge der Schlüssel bei `lage` 1. */ weit: 142 } as const;
const KISSEN = { x: 62, y: 114, b: 104, h: 40 } as const, SCHNUR = 140;
/** Grad je Einheit Kippen: Man sieht, wohin es gleich rutscht, und kein Ende stößt an ein Kissen. */
const NEIGUNG = 0.55;
/** So lange sieht man ihn fallen. */
const FALL = 0.45;

const kippen = (a: WippeAufgabe): number => { const druck = a.druck === null ? 0 : a.druck === 'links' ? -kraft : kraft; return Math.max(-18, Math.min(18, kippt * a.lage + druck)) * NEIGUNG; };

export const wippe: Spielteil<Aufgabe<'wippe'>> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch): Hand {
    let finger: Seite | null = null;
    // In jedem Bild verglichen: Lehnt der Server einen Druck ab, geht er so gleich noch einmal hinaus.
    const gleiche = (): void => {
      const { x } = tisch.pfeile(), druck = finger ?? (x < 0 ? 'links' : x > 0 ? 'rechts' : null);
      if (tisch.frei() && tisch.bild().aufgabe.druck !== druck) tisch.tu({ spiel: 'wippe', druck, um: tisch.zeit() });
    };
    const halte = ([x]: readonly [number, number]): void => { finger = x < X ? 'links' : 'rechts'; gleiche(); };
    return { runter: halte, zieht: halte, hoch() { finger = null; gleiche(); }, bild: gleiche };
  },
  Bild({ tisch }) {
    const brett = useRef<SVGGElement>(null), schluessel = useRef<SVGGElement>(null), ring = useRef<SVGCircleElement>(null), seile = useRef<SVGPathElement>(null), kissen = useRef<SVGGElement>(null);
    const lauf = useRef({ um: jetzt(), winkel: 0, lage: 0, fiel: null as number | null });
    useBilder((um) => {
      const l = lauf.current, { aufgabe: a, gesperrt } = tisch.bild(), dt = Math.min(0.1, um - l.um), geht = gesperrt ? 0 : kippen(a);
      l.um = um;
      if (!gesperrt) { l.fiel = null; l.lage = a.lage; } else l.fiel ??= um;
      l.winkel += (geht - l.winkel) * Math.min(1, dt * 16);
      const w = (l.winkel * Math.PI) / 180, ende = (s: number): [number, number] => [X + s * SCHNUR * Math.cos(w), BRETT.y + s * SCHNUR * Math.sin(w)];
      brett.current!.setAttribute('transform', `translate(${X} ${BRETT.y}) rotate(${l.winkel.toFixed(2)})`);
      const seit = l.fiel === null ? null : um - l.fiel, s = Math.sign(l.lage) || 1;
      // Erst fällt er vom Ende, dann liegt er wieder da und blinkt, bis es weitergeht.
      schluessel.current!.setAttribute('transform', seit !== null && seit < FALL
        ? `translate(${(s * (BRETT.weit + 40 * seit)).toFixed(1)} ${(-20 + 620 * seit * seit).toFixed(1)}) rotate(${(s * 300 * seit).toFixed(0)})`
        : `translate(${(a.lage * BRETT.weit).toFixed(1)} -20)`);
      schluessel.current!.toggleAttribute('data-wartet', seit !== null && seit >= FALL);
      ring.current!.setAttribute('stroke-dasharray', `${Math.min(100, (a.gehalten / halten) * 100).toFixed(1)} 200`);
      ring.current!.parentElement!.toggleAttribute('data-zaehlt', !gesperrt && Math.abs(a.lage) <= mitte);
      const druck = gesperrt ? null : a.druck, tief = (seite: Seite): number => (druck === seite ? 6 : 0), [lx, ly] = ende(-1), [rx, ry] = ende(1), oben = KISSEN.y - KISSEN.h / 2;
      seile.current!.setAttribute('d', `M${lx.toFixed(1)} ${ly.toFixed(1)}L${KISSEN.x} ${oben + tief('links')}M${rx.toFixed(1)} ${ry.toFixed(1)}L${KNACKFELD.b - KISSEN.x} ${oben + tief('rechts')}`);
      (['links', 'rechts'] as const).forEach((seite, i) => { const k = kissen.current!.children[i]!; k.toggleAttribute('data-an', druck === seite); });
    });
    const m = mitte * BRETT.weit;
    return (
      <Svg>
        <path d={`M${X - 26} 134L${X} ${BRETT.y}L${X + 26} 134Z`} fill={SAND} {...RAND} />
        <path ref={seile} fill="none" {...RAND} strokeWidth="3.5" />
        <g ref={kissen}>
          {[KISSEN.x, KNACKFELD.b - KISSEN.x].map((x) => (
            <g key={x} className="skk-kissen">
              <rect x={x - KISSEN.b / 2} y={KISSEN.y - KISSEN.h / 2 + 6} width={KISSEN.b} height={KISSEN.h} rx="14" fill={FARBE.tinte} />
              <g>
                <rect x={x - KISSEN.b / 2} y={KISSEN.y - KISSEN.h / 2} width={KISSEN.b} height={KISSEN.h} rx="14" fill={FARBE.creme} {...RAND} />
                {/* Ein Fingerabdruck: Hier liegt der Daumen. */}
                <path d={`M${x - 13} ${KISSEN.y + 9}V${KISSEN.y}a13 13 0 0 1 26 0V${KISSEN.y + 9}M${x - 6.5} ${KISSEN.y + 12}V${KISSEN.y}a6.5 6.5 0 0 1 13 0V${KISSEN.y + 12}M${x} ${KISSEN.y}V${KISSEN.y + 13}`} fill="none" stroke={FARBE.tinte} strokeWidth="3" strokeLinecap="round" />
              </g>
            </g>
          ))}
        </g>
        <g ref={brett}>
          <rect x={-BRETT.halb} y={-BRETT.dick / 2} width={2 * BRETT.halb} height={BRETT.dick} rx="6" fill={FARBE.terrakotta} {...RAND} />
          {/* Das mittlere Drittel: Pfosten an beiden Seiten, dazwischen gestreift. */}
          <rect x={-m} y={-BRETT.dick / 2} width={2 * m} height={BRETT.dick} fill={GRUEN} {...RAND} />
          <path d={Array.from({ length: 7 }, (_, i) => `M${-m + 8 + i * ((2 * m - 12) / 6)} 5l5 -10`).join('')} stroke={DUNKELGRUEN} strokeWidth="3" strokeLinecap="round" />
          <path d={`M${-m} -8V-40M${m} -8V-40`} {...RAND} strokeWidth="5" /><path d={`M${-m} -40h15l-4 6l4 6h-15ZM${m} -40h-15l4 6l-4 6h15Z`} fill={GRUEN} {...RAND} strokeWidth="3" />
          <g ref={schluessel} className="skk-schluessel">
            {[{ stroke: FARBE.tinte, strokeWidth: 13 }, { stroke: FARBE.senf, strokeWidth: 5.5 }].map((s, i) => <path key={i} d="M-9 0a8.5 8.5 0 1 0 -17 0a8.5 8.5 0 1 0 17 0H24M15 0V9M23 0V9" fill="none" strokeLinecap="round" strokeLinejoin="round" {...s} />)}
          </g>
        </g>
        <g transform={`translate(${X} 104)`}>
          <g className="skk-uhr">
            <circle r="21" fill={FARBE.creme} {...RAND} strokeWidth="14" />
            <circle r="21" fill="none" stroke={FARBE.creme} strokeWidth="7" />
            <circle ref={ring} r="21" fill="none" stroke={GRUEN} strokeWidth="7" pathLength="100" strokeLinecap="butt" transform="rotate(-90)" />
            <path d="M-8 1V-4a8 8 0 0 1 16 0V1" fill="none" stroke={FARBE.tinte} strokeWidth="4" /><rect x="-11" y="0" width="22" height="13" rx="3" fill={FARBE.senf} stroke={FARBE.tinte} strokeWidth="3" />
          </g>
        </g>
      </Svg>
    );
  },
};

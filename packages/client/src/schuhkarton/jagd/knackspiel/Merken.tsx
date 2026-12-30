/** Acht Klappen, hinter dreien ein Zahnrad. Erst stehen alle offen, dann muss man sie wiederfinden; die Reihenfolge ist egal. */
import { useRef } from 'react';

import { zeigt } from '@brauweg/schuhkarton-kern/jagd/knack/merken';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { Auswahl, DUNKELGRUEN, GRUEN, HAKEN, RAND, ROT, SAND, Svg, Wahlrahmen, Ziffer, type Aufgabe, type Hand, type Spielteil } from './teil';

const { klappen } = KNACK.merken, SPALTEN = klappen / 2, B = KNACKFELD.b / SPALTEN, H = KNACKFELD.h / 2;
/** Acht Zähne, damit niemand es für eine Blume hält: eckig und mit einem Loch. */
const RAD = Array.from({ length: 8 }, (_, i) => { const w = (i * 45 * Math.PI) / 180, p = (r: number, d: number): string => `${(Math.cos(w + d) * r).toFixed(1)} ${(Math.sin(w + d) * r).toFixed(1)}`; return `${p(17, -0.27)}L${p(25, -0.18)}L${p(25, 0.18)}L${p(17, 0.27)}`; });
const ZAHNRAD = `M${RAD.join('L')}Z`;

const ORTE = Array.from({ length: klappen }, (_, i): Stelle => [((i % SPALTEN) + 0.5) * B, (Math.floor(i / SPALTEN) + 0.5) * H]);

interface Merkhand extends Hand { falsch(): number | null; /** Diese Klappe meinen Pfeile oder Stick. */ gewaehlt(): number | null }
export const merken: Spielteil<Aufgabe<'merken'>, Merkhand> = {
  zieht: false,
  taste: 'wahl',
  satz: (a, zeit) => (zeigt(a, zeit) ? null : 'merken.wo'),
  hand(tisch) {
    let falsch: number | null = null;
    const wahl = new Auswahl();
    const tippe = (feld: number): void => {
      const a = tisch.bild().aufgabe;
      // Solange sie offen stehen, ist jeder Tipp zu früh, und Gefundenes bleibt gefunden.
      if (feld >= klappen || zeigt(a, tisch.zeit()) || a.gefunden.includes(feld)) return;
      if (tisch.frei()) falsch = a.ziele.includes(feld) ? null : feld;
      tisch.tu({ spiel: 'merken', feld, um: tisch.zeit() });
    };
    return {
      falsch: () => falsch,
      gewaehlt: () => wahl.nr,
      runter([x, y]) { wahl.nr = null; if (x >= 0 && x < KNACKFELD.b && y >= 0 && y < KNACKFELD.h) tippe(Math.floor(x / B) + SPALTEN * Math.floor(y / H)); },
      taste: (was) => { if (typeof was === 'number') tippe(was - 1); else if (was !== 'druck') wahl.schiebe(was, ORTE); else if (wahl.nr === null) wahl.erste(ORTE); else tippe(wahl.nr); },
    };
  },
  Bild({ aufgabe: a, gesperrt, tisch, hand }) {
    const tueren = useRef<(SVGGElement | null)[]>([]), rahmen = useRef<SVGGElement | null>(null);
    useBilder(() => {
      const { aufgabe } = tisch.bild(), alle = zeigt(aufgabe, tisch.zeit());
      tueren.current.forEach((g, i) => g?.toggleAttribute('data-offen', alle || aufgabe.gefunden.includes(i)));
      const nr = hand.gewaehlt();
      rahmen.current!.setAttribute('visibility', nr === null ? 'hidden' : 'visible');
      if (nr !== null) rahmen.current!.setAttribute('transform', `translate(${(nr % SPALTEN) * B} ${Math.floor(nr / SPALTEN) * H})`);
    });
    return (
      <Svg>
        {Array.from({ length: klappen }, (_, i) => {
          const da = a.gefunden.includes(i);
          return (
            <g key={i} transform={`translate(${(i % SPALTEN) * B} ${Math.floor(i / SPALTEN) * H})`}>
              <rect x="5" y="4" width={B - 10} height={H - 8} rx="9" fill={da ? GRUEN : '#5b4a3f'} {...RAND} />
              {a.ziele.includes(i) && (
                <g transform={`translate(${B / 2} ${H / 2})`}>
                  <path d={ZAHNRAD} fill={FARBE.senf} {...RAND} strokeWidth="3" /><circle r="6.5" fill="#5b4a3f" {...RAND} strokeWidth="3" />
                </g>
              )}
              {gesperrt && hand.falsch() === i && <path d={`M${B / 2 - 12} ${H / 2 - 12}l24 24m0 -24l-24 24`} {...RAND} stroke={ROT} strokeWidth="9" />}
              {da && <g transform={`translate(${B - 18} ${H - 17})`}><circle r="10" fill={FARBE.creme} stroke={DUNKELGRUEN} strokeWidth="3" /><path d={HAKEN} transform="scale(.68)" fill="none" stroke={DUNKELGRUEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></g>}
              <g className="skk-tuer" ref={(g) => { tueren.current[i] = g; }}>
                <rect x="5" y="4" width={B - 10} height={H - 8} rx="9" fill={SAND} {...RAND} />
                <path d={`M16 ${H / 2 - 13}H${B - 16}M16 ${H / 2 + 15}H${B - 16}`} stroke={FARBE.tinte} strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
                <circle cx={B / 2} cy={H - 20} r="6" fill={FARBE.terrakotta} {...RAND} strokeWidth="3" />
              </g>
              <Ziffer x={17} y={17} n={i + 1} />
            </g>
          );
        })}
        <Wahlrahmen halter={(g) => { rahmen.current = g; }} x={5} y={4} breit={B - 10} hoch={H - 8} rund={9} />
      </Svg>
    );
  },
};

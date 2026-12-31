/**
 * Den Dietrich durch einen Schlitz ziehen, von rechts nach links um drei Ecken. Gezogen wird am Griff rechts neben der Spitze, damit der
 * Finger nichts verdeckt; er bewegt sie eins zu eins. An der Wand geht es zurück an die letzte Ecke, und der Finger muss neu zupacken.
 */
import { useRef } from 'react';

import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useBilder } from '../minispiele/Buehne';
import { aufKarte, GRUEN, HAKEN, RAND, ROT, SAND, Svg, ZACKEN, type Aufgabe, type Hand, type Spielteil } from './teil';

const { schlitz, griffAb } = KNACK.draht;
/** Mitte des Griffs, von der Spitze aus: Sein linker Rand ist genau dort, wo ein Finger ansetzen darf. */
const GRIFF = { weg: griffAb + 21, r: 21 } as const;
/** So nah an der Spitze oder am Draht packt die Maus zu; sie verdeckt nichts. */
const MAUS = 24;
/** Tempo der Pfeiltasten. Quer und hoch stehen im Verhältnis der Ecken: Zwei Tasten zugleich ziehen den Schlitz entlang. */
const TEMPO: Stelle = [76, 112];
/** Kleinere Bewegungen lohnen keinen Punkt. */
const RUCK = 0.6;

interface Drahthand extends Hand { /** Hat ihn gerade jemand? */ packt(): boolean; /** So oft schon daneben gegriffen. */ daneben(): number }
export const draht: Spielteil<Aufgabe<'draht'>, Drahthand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    // Wer zu früh aufsetzt, hat ihn, sobald es zählt. Der Finger, der angestoßen ist, gehört nicht dazu: Er muss erst weg.
    let versatz: Stelle | null = null, wartet: { ort: Stelle; maus: boolean } | null = null, daneben = 0;
    // Tasten, die schon lagen, als das Spiel kam oder als man anstieß, zählen erst nach dem Loslassen.
    let losgelassen = false, zieht = false;
    // Ein halb gezogener Stick kommt je Bild keinen ganzen Ruck weit: Was fehlt, zählt im nächsten mit.
    const rest: [number, number] = [0, 0];
    const ziehe = (nach: Stelle): boolean => {
      const [x, y] = aufKarte(nach), [sx, sy] = tisch.bild().aufgabe.spitze;
      if (Math.hypot(x - sx, y - sy) < RUCK) return true;
      return tisch.sammle({ spiel: 'draht', punkte: [x, y], um: tisch.zeit() }) !== 'fehler' && tisch.frei();
    };
    const packe = (ort: Stelle, maus: boolean): void => {
      if (!tisch.frei()) { wartet = { ort, maus }; return; }
      wartet = null;
      const [sx, sy] = tisch.bild().aufgabe.spitze, dx = ort[0] - sx;
      if (dx >= griffAb || (maus && dx >= -MAUS && Math.abs(ort[1] - sy) <= MAUS)) versatz = [sx - ort[0], sy - ort[1]]; else daneben++;
    };
    return {
      packt: () => versatz !== null || zieht,
      daneben: () => daneben,
      runter: packe,
      zieht(ort) {
        if (wartet) wartet.ort = ort;
        if (versatz && !(tisch.frei() && ziehe([ort[0] + versatz[0], ort[1] + versatz[1]]))) versatz = null;
      },
      hoch() { versatz = wartet = null; tisch.leere(); },
      bild(dt) {
        const { x, y } = tisch.pfeile(), zog = zieht;
        zieht = false;
        if (wartet && tisch.frei()) packe(wartet.ort, wartet.maus);
        if (!x && !y) { losgelassen = true; rest[0] = rest[1] = 0; if (zog) tisch.leere(); return; }
        if (versatz || !losgelassen || !tisch.frei()) return;
        const [sx, sy] = tisch.bild().aufgabe.spitze;
        rest[0] += x * TEMPO[0] * dt; rest[1] += y * TEMPO[1] * dt;
        if (Math.hypot(...rest) < RUCK) { zieht = zog; return; }
        const nach: Stelle = [sx + rest[0], sy + rest[1]];
        rest[0] = rest[1] = 0;
        zieht = losgelassen = ziehe(nach);
      },
    };
  },
  Bild({ aufgabe: { bahn }, tisch, hand }) {
    const werkzeug = useRef<SVGGElement>(null), griff = useRef<SVGGElement>(null), weg = useRef<SVGPathElement>(null), zack = useRef<SVGGElement>(null), ecken = useRef<SVGGElement>(null);
    const zuletzt = useRef<Stelle | null>(null);
    useBilder(() => {
      const { aufgabe: a, gesperrt, fertig } = tisch.bild(), [x, y] = a.spitze;
      werkzeug.current!.setAttribute('transform', `translate(${x} ${y})`);
      weg.current!.setAttribute('stroke-dasharray', `${(a.weit * 100).toFixed(1)} 200`);
      zack.current!.setAttribute('visibility', gesperrt && zuletzt.current ? 'visible' : 'hidden');
      if (!gesperrt) { zuletzt.current = a.spitze; zack.current!.setAttribute('transform', `translate(${x} ${y})`); }
      [...ecken.current!.children].forEach((e, i) => e.toggleAttribute('data-an', i < a.bogen));
      const g = griff.current!, n = hand.daneben();
      g.toggleAttribute('data-ruht', !hand.packt() && !gesperrt && !fertig);
      if (n > 0) g.setAttribute('data-daneben', String(n % 2));
    });
    const linie = `M${bahn.map((p) => p.join(' ')).join('L')}`, ziel = bahn.at(-1)!;
    return (
      <Svg>
        <rect x="-4" y="3" width="256" height="134" rx="14" fill={SAND} {...RAND} />
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d={linie} stroke={FARBE.tinte} strokeWidth={schlitz + 8} />
          <path d={linie} stroke={FARBE.creme} strokeWidth={schlitz} />
          <path className="skk-spur" d={linie} stroke={FARBE.tinte} strokeWidth="4" strokeDasharray="1 11" opacity="0.45" />
          <path ref={weg} d={linie} pathLength="100" stroke={GRUEN} strokeWidth="9" />
        </g>
        <g ref={ecken}>{bahn.slice(1, -1).map(([x, y], i) => <g key={i} className="skk-ecke" transform={`translate(${x} ${y})`}><circle r="8" fill={GRUEN} {...RAND} strokeWidth="3" /></g>)}</g>
        <g transform={`translate(${ziel[0]} ${ziel[1]})`}><circle r="14" fill={GRUEN} {...RAND} /><path d={HAKEN} fill="none" {...RAND} stroke={FARBE.creme} /></g>
        <g ref={zack}><path d={ZACKEN} fill={ROT} {...RAND} strokeWidth="3" /></g>
        <g ref={werkzeug}>
          <path d={`M0 0H${GRIFF.weg}`} {...RAND} strokeWidth="11" /><path d={`M0 0H${GRIFF.weg}`} {...RAND} stroke={FARBE.creme} strokeWidth="4.5" />
          <circle r="6" fill={FARBE.terrakotta} {...RAND} strokeWidth="3" />
          <g transform={`translate(${GRIFF.weg} 0)`}>
            <g ref={griff} className="skk-griff">
              <circle className="skk-puls" r={GRIFF.r} fill="none" stroke={FARBE.terrakotta} strokeWidth="6" />
              <circle r={GRIFF.r} fill={FARBE.terrakotta} {...RAND} /><path d="M-7 -9V9M0 -11V11M7 -9V9" {...RAND} stroke={FARBE.creme} strokeWidth="3.5" />
            </g>
          </g>
        </g>
      </Svg>
    );
  },
};

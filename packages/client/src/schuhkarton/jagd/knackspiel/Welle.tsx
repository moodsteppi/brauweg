/**
 * Eine Schnur in Wellen soll in die Rille im Deckel. Der Finger zieht irgendwo auf der Karte: quer werden die Wellen länger oder kürzer, hoch
 * und runter höher oder flacher, beides zugleich. Wo sie schon in der Rille liegt, ist sie grün; die beiden Pfeile unten sagen, was noch fehlt.
 */
import { useRef } from 'react';

import { passtZu, welleBei } from '@brauweg/schuhkarton-kern/jagd/knack/welle';
import type { Stelle, Wellenform } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { pfeilhand } from './pfeilhand';
import { GRUEN, RAND, SAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { wellen: W, hoehe: H } = KNACK.welle;
/** So viel bringt eine Einheit der Karte: Vom Anfang zum Ziel ist es nie weiter als ein Daumen reicht. */
const ZUG = { wellen: 1 / 75, hoehe: 0.5 } as const;
/** Dasselbe für die Pfeiltasten, je Sekunde. */
const TASTE = { wellen: 0.9, hoehe: 22 } as const;

const fein = (v: number, { von, bis }: { von: number; bis: number }): number => Math.round(Math.min(bis, Math.max(von, v)) * 1000) / 1000;
/** Als Linienzug über die ganze Karte. */
const zug = (f: Wellenform): string => `M${Array.from({ length: KNACKFELD.b / 4 + 1 }, (_, i) => `${i * 4} ${welleBei(f, i * 4).toFixed(1)}`).join('L')}`;

interface Wellenhand extends Hand { benutzt(): boolean }
export const welle: Spielteil<Aufgabe<'welle'>, Wellenhand> = {
  zieht: true,
  taste: 'pfeile',
  hand(tisch) {
    let letzter: Stelle | null = null, roh: Wellenform | null = null, benutzt = false, zog = false;
    const pfeile = pfeilhand(tisch);
    const zieh = (wellen: number, hoehe: number): void => {
      if (!tisch.frei()) return;
      const { hier } = tisch.bild().aufgabe;
      // Ungerundet weitergezählt, sonst bliebe ein langsamer Finger stehen; am Anschlag nicht darüber hinaus.
      roh ??= hier;
      roh = { wellen: Math.min(W.bis, Math.max(W.von, roh.wellen + wellen)), hoehe: Math.min(H.bis, Math.max(H.von, roh.hoehe + hoehe)) };
      const neu = { wellen: fein(roh.wellen, W), hoehe: fein(roh.hoehe, H) };
      if (neu.wellen === hier.wellen && neu.hoehe === hier.hoehe) return;
      benutzt = true;
      tisch.sammle({ spiel: 'welle', ...neu, um: tisch.zeit() });
    };
    return {
      benutzt: () => benutzt,
      runter(ort) { letzter = ort; roh = null; },
      zieht(ort) { if (letzter) zieh(-(ort[0] - letzter[0]) * ZUG.wellen, -(ort[1] - letzter[1]) * ZUG.hoehe); letzter = ort; },
      hoch() { letzter = roh = null; tisch.leere(); },
      bild(dt) {
        const { x, y } = pfeile();
        if (letzter) return;
        if (x || y) { zog = true; zieh(-x * TASTE.wellen * dt, -y * TASTE.hoehe * dt); } else if (zog) { zog = false; roh = null; tisch.leere(); }
      },
    };
  },
  Bild({ aufgabe: { ziel }, tisch, hand }) {
    const schnur = useRef<SVGGElement>(null), passt = useRef<SVGGElement>(null), griff = useRef<SVGGElement>(null), war = useRef(0), stand = useRef('');
    useBilder(() => {
      const { aufgabe: a, fertig } = tisch.bild(), jetzt = `${a.hier.wellen} ${a.hier.hoehe} ${fertig}`;
      griff.current!.toggleAttribute('data-ruht', !hand.benutzt());
      if (jetzt === stand.current) return;
      stand.current = jetzt;
      // Geschafft: Sie rutscht ganz hinein.
      const d = zug(fertig ? ziel : a.hier), p = passtZu(a), n = Number(p.wellen) + Number(p.hoehe);
      for (const e of schnur.current!.querySelectorAll('path')) e.setAttribute('d', d);
      schnur.current!.toggleAttribute('data-gut', n === 2);
      [p.wellen, p.hoehe].forEach((gut, i) => passt.current!.children[i]!.toggleAttribute('data-gut', gut));
      if (n > war.current) fuehle('druck');
      war.current = n;
    });
    const rille = zug(ziel);
    return (
      <Svg>
        <defs>
          <clipPath id="skk-deckel"><rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" /></clipPath>
          <mask id="skk-rille" maskUnits="userSpaceOnUse" x="0" y="0" width={KNACKFELD.b} height={KNACKFELD.h}><path d={rille} fill="none" stroke="#fff" strokeWidth="20" /></mask>
        </defs>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill={SAND} />
        <g clipPath="url(#skk-deckel)" fill="none" strokeLinejoin="round">
          <path d={rille} stroke={FARBE.tinte} strokeWidth="26" /><path d={rille} stroke="#5b4a3f" strokeWidth="19" />
          <path d={rille} stroke={FARBE.creme} strokeWidth="2.5" strokeDasharray="7 7" opacity="0.8" />
          <g ref={schnur} className="skk-welle">
            <path stroke={FARBE.tinte} strokeWidth="13" /><path stroke={FARBE.terrakotta} strokeWidth="7" />
            <g mask="url(#skk-rille)"><path stroke={GRUEN} strokeWidth="7" /></g>
            <path stroke={FARBE.creme} strokeWidth="2.5" strokeDasharray="3 8" opacity="0.7" />
          </g>
        </g>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill="none" {...RAND} />
        <circle cx="5" cy={KNACKFELD.h / 2} r="9" fill={FARBE.senf} {...RAND} />
        <g ref={passt}>
          {['M-7 0H7M-4 -3L-7 0L-4 3M4 -3L7 0L4 3', 'M0 -7V7M-3 -4L0 -7L3 -4M-3 4L0 7L3 4'].map((d, i) => (
            <g key={i} className="skk-mass" transform={`translate(${KNACKFELD.b - 49 + i * 30} ${KNACKFELD.h - 19})`}><circle r="13" fill={FARBE.creme} {...RAND} strokeWidth="3" /><path d={d} fill="none" {...RAND} strokeWidth="3" /></g>
          ))}
        </g>
        <g ref={griff} className="skk-zieh" transform={`translate(${KNACKFELD.b / 2} ${KNACKFELD.h / 2})`}>
          <circle className="skk-puls" r="22" fill="none" stroke={FARBE.terrakotta} strokeWidth="6" />
          <circle r="22" fill={FARBE.creme} {...RAND} /><path d="M-13 0H13M0 -13V13M-9 -4L-13 0L-9 4M9 -4L13 0L9 4M-4 -9L0 -13L4 -9M-4 9L0 13L4 9" fill="none" {...RAND} strokeWidth="3.5" />
        </g>
      </Svg>
    );
  },
};

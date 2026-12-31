/**
 * Ein Schloss, das nur der Hand des Alien aufgeht. Vor der Lampe stehen Gabel, Knopf oder Löffel und ein Fingerhut; näher an der Lampe wird ihr Schatten größer, seitlich
 * wandert er mit. Der Finger nimmt das nächste Ding und behält den Abstand zu ihm, er darf es auch an seinem Schatten fassen. Mit Tasten wählt der Druck das Ding.
 */
import { useRef, type ReactNode, useState } from 'react';

import type { Schattending } from '@brauweg/schuhkarton-kern/jagd/knack/aufgaben';
import { dingOrt, sitzt, wurf } from '@brauweg/schuhkarton-kern/jagd/knack/schatten';
import type { Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACK, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { jetzt, klemme, useBilder } from '../minispiele/Buehne';
import { pfeilhand } from './pfeilhand';
import { aufKarte, EISEN, GRUEN, HAKEN, RAND, Svg, Wahlring, Ziffer, type Aufgabe, type Hand, type Spielteil } from './teil';

const { wand: WAND, lampe: [LX] } = KNACK.schatten;
/** Weiter weg meint niemand mehr eines der Dinge. */
const GREIFT = 70;
/** Tempo der Pfeiltasten, in Einheiten der Karte je Sekunde: in die Tiefe langsamer, dort ist der Weg kurz. */
const TEMPO = { quer: 130, tief: 42 } as const;
/** Kleinere Bewegungen lohnen keinen Zug. */
const RUCK = 0.4;
/** So groß stehen die Dinge selbst auf dem Tisch, gemessen an ihrem Schatten bei Größe 1. */
const DING = 0.66;

/** Die Umrisse, Fuß bei 0, nach oben wachsend. Ihr Schatten ist genau dieselbe Form. */
const FORM: Readonly<Record<Schattending, string>> = {
  gabel: 'M-2.5 0V-22C-9-23-11.5-27-11.5-33V-46a3.3 3.3 0 0 1 6.6 0V-34h1.6V-49a3.3 3.3 0 0 1 6.6 0V-34h1.6V-46a3.3 3.3 0 0 1 6.6 0V-33C11.5-27 9-23 2.5-22V0Z',
  knopf: 'M0 0a14 14 0 1 1 .01 0Z',
  loeffel: 'M-2.8 0V-8C-10-10-13-16-13-22C-13-31-7-36 0-36S13-31 13-22C13-16 10-10 2.8-8V0Z',
  fingerhut: 'M-8 0L-6.5-13a6.5 7 0 0 1 13 0L8 0Z',
};
const KLEID: Readonly<Record<Schattending, ReactNode>> = {
  gabel: <path d="M0-3V-20" stroke={FARBE.creme} strokeWidth="1.6" strokeLinecap="round" />,
  knopf: <><circle cy="-14" r="9.5" fill="none" stroke={FARBE.tinte} strokeWidth="1.8" opacity="0.4" />{[[-3.5, -17.5], [3.5, -17.5], [-3.5, -10.5], [3.5, -10.5]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" fill={FARBE.tinte} />)}</>,
  loeffel: <path d="M-6-25C-5-30-1-31 2-31" fill="none" stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round" />,
  fingerhut: <><path d="M-7.5-3.5H7.5" stroke={FARBE.tinte} strokeWidth="1.8" />{[[-3, -8], [2, -8], [-0.5, -12], [4, -12], [-4.5, -12]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="1" fill={FARBE.tinte} />)}</>,
};
const FARBEN: Readonly<Record<Schattending, string>> = { gabel: EISEN, knopf: FARBE.terrakotta, loeffel: FARBE.blaugrau, fingerhut: FARBE.senf };

const amFuss = ([x, y]: Stelle): string => `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(DING * (0.86 + (y - 99) / 110)).toFixed(3)})`;
const anDerWand = (ort: Stelle): string => { const { x, gross } = wurf(ort); return `translate(${x.toFixed(1)} ${WAND}) scale(${gross.toFixed(3)})`; };

interface Dinghand extends Hand { hat(): number | null; wahl(): number | null; benutzt(): boolean }
export const schatten: Spielteil<Aufgabe<'schatten'>, Dinghand> = {
  zieht: true,
  taste: 'wahl',
  hand(tisch) {
    let griff: { nr: number; versatz: Stelle; mal: number } | null = null, wahl: number | null = null, mitTasten = false, benutzt = false, zog = false, rest: Stelle = [0, 0];
    const pfeile = pfeilhand(tisch);
    const lege = (nr: number, ort: Stelle): void => {
      const [x, y] = dingOrt(aufKarte(ort)), [ax, ay] = tisch.bild().aufgabe.dinge[nr]!.ort;
      if (!tisch.frei() || Math.hypot(x - ax, y - ay) < RUCK) return;
      benutzt = true;
      tisch.sammle({ spiel: 'schatten', nr, ort: [x, y], um: tisch.zeit() });
    };
    /** Womit die Tasten anfangen: das erste, das noch nicht passt. */
    const erstes = (): number => Math.max(0, tisch.bild().aufgabe.dinge.findIndex((d) => !sitzt(d)));
    return {
      hat: () => griff?.nr ?? null,
      wahl: () => (mitTasten ? wahl : null),
      benutzt: () => benutzt,
      runter(ort) {
        const { dinge } = tisch.bild().aufgabe, amSchatten = ort[1] < WAND - 4;
        const weit = dinge.map(({ ort: [x, y] }) => { const s = wurf([x, y]); return amSchatten ? Math.hypot(ort[0] - s.x, (ort[1] - WAND + 20 * s.gross) * 0.5) : Math.hypot(ort[0] - x, (ort[1] - y + 8) * 0.7); }), nr = weit.indexOf(Math.min(...weit)), [x, y] = dinge[nr]!.ort;
        mitTasten = false;
        // Wer am Schatten zieht, bewegt das Ding um so viel weniger, wie der Schatten größer ist.
        const mal = amSchatten ? 1 / wurf([x, y]).gross : 1;
        griff = weit[nr]! > GREIFT ? null : { nr, mal, versatz: [x - ort[0] * mal, y - ort[1] * mal] };
      },
      zieht(ort) { if (griff) lege(griff.nr, [ort[0] * griff.mal + griff.versatz[0], ort[1] * griff.mal + griff.versatz[1]]); },
      hoch() { griff = null; tisch.leere(); },
      taste(was) {
        const gezeigt = mitTasten, { length } = tisch.bild().aufgabe.dinge;
        mitTasten = true;
        rest = [0, 0];
        wahl ??= erstes();
        if (was === 'druck' && gezeigt) wahl = (wahl + 1) % length; else if (typeof was === 'number' && was >= 1 && was <= length) wahl = was - 1;
      },
      bild(dt) {
        const { x, y } = pfeile();
        if ((!x && !y) || griff) { if (zog) tisch.leere(); zog = false; rest = [0, 0]; return; }
        mitTasten = zog = true;
        wahl ??= erstes();
        rest = [rest[0] + x * TEMPO.quer * dt, rest[1] + y * TEMPO.tief * dt];
        if (Math.hypot(...rest) < RUCK) return;
        const [ax, ay] = tisch.bild().aufgabe.dinge[wahl]!.ort;
        lege(wahl, [ax + rest[0], ay + rest[1]]);
        rest = [0, 0];
      },
    };
  },
  Bild({ aufgabe: { dinge }, tisch, hand }) {
    const wuerfe = useRef<SVGGElement>(null), sachen = useRef<SVGGElement>(null), umriss = useRef<SVGGElement>(null), auge = useRef<SVGGElement>(null), pupille = useRef<SVGGElement>(null), lid = useRef<SVGPathElement>(null), kegel = useRef<SVGPathElement>(null);
    const [ecke] = useState(() => augenort(dinge));
    const lauf = useRef({ gut: 0, zu: 1, um: jetzt(), blick: [0, 0] as [number, number], fertig: -1 });
    useBilder((um) => {
      const l = lauf.current, { aufgabe: a, fertig } = tisch.bild(), dt = Math.min(0.1, um - l.um), passt = a.dinge.map(sitzt), gut = passt.filter(Boolean).length, hat = hand.hat(), wahl = hand.wahl();
      l.um = um;
      a.dinge.forEach((d, i) => {
        const s = wuerfe.current!.children[i]!, e = sachen.current!.children[i]!;
        s.setAttribute('transform', anDerWand(fertig ? d.ziel : d.ort));
        s.toggleAttribute('data-gut', passt[i]);
        e.setAttribute('transform', amFuss(d.ort));
        e.toggleAttribute('data-gut', passt[i]);
        e.toggleAttribute('data-hat', hat === i);
        e.toggleAttribute('data-wahl', wahl === i);
        e.toggleAttribute('data-ruht', !hand.benutzt() && wahl === null && !passt[i]);
      });
      if (gut > l.gut && l.gut > 0) fuehle('druck');
      l.gut = gut;
      const alle = gut === a.dinge.length;
      umriss.current!.toggleAttribute('data-gut', alle);
      // Das Auge im Schloss schaut dem Schatten nach, blinzelt ab und zu, und wenn die Hand stimmt, zwinkert es.
      if (fertig && l.fertig < 0) l.fertig = um;
      const wer = wurf(a.dinge[hat ?? wahl ?? 0]!.ort), dx = wer.x - ecke[0], dy = WAND - 30 - ecke[1], weit = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 12);
      l.blick = [l.blick[0] + ((dx / weit) * 5 - l.blick[0]) * k, l.blick[1] + ((dy / weit) * 5 - l.blick[1]) * k];
      pupille.current!.setAttribute('transform', `translate(${l.blick[0].toFixed(1)} ${l.blick[1].toFixed(1)}) scale(${alle ? 1.25 : 1})`);
      const zu = alle || fertig ? (Math.sin((um - Math.max(0, l.fertig)) * 14) > 0.2 ? 1 : 0) : um % 2.6 < 0.1 ? 1 : 0.28;
      l.zu += (zu - l.zu) * Math.min(1, dt * 26);
      lid.current!.setAttribute('d', `M-15 0A15 15 0 0 1 15 0Q0 ${(-13 + 26 * klemme(l.zu)).toFixed(1)} -15 0Z`);
      auge.current!.toggleAttribute('data-gut', alle);
      kegel.current!.setAttribute('opacity', (0.62 + 0.05 * Math.sin(um * 11) + 0.03 * Math.sin(um * 23)).toFixed(3));
    });
    const formen = dinge.map(({ art, ziel }) => <path key={art} d={FORM[art]} transform={anDerWand(ziel)} vectorEffect="non-scaling-stroke" />);
    return (
      <Svg>
        <defs>
          <radialGradient id="skk-licht" gradientUnits="userSpaceOnUse" cx={LX} cy="70" r="190"><stop offset="0.25" stopColor="#fff3c4" /><stop offset="1" stopColor="#cdb98d" /></radialGradient>
          <mask id="skk-aussen" maskUnits="userSpaceOnUse" x="0" y="0" width={KNACKFELD.b} height={KNACKFELD.h}><rect width={KNACKFELD.b} height={KNACKFELD.h} fill="#fff" /><g fill="#000">{formen}</g></mask>
          <clipPath id="skk-wand"><path d={`M6 ${WAND}V17A11 11 0 0 1 17 6H${KNACKFELD.b - 17}A11 11 0 0 1 ${KNACKFELD.b - 6} 17V${WAND}Z`} /></clipPath>
        </defs>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill="#8a5f45" />
        <g clipPath="url(#skk-wand)">
          <rect width={KNACKFELD.b} height={WAND} fill="url(#skk-licht)" />
          <g ref={umriss} className="skk-umriss">
            <g className="skk-innen">{formen}</g>
          </g>
          <g ref={wuerfe} className="skk-wurf">{dinge.map(({ art }) => <path key={art} d={FORM[art]} />)}</g>
          <g mask="url(#skk-aussen)" className="skk-strichel">{formen}</g>
        </g>
        <path ref={kegel} d={`M${LX - 26} 137L30 ${WAND}H${KNACKFELD.b - 30}L${LX + 26} 137Z`} fill="#ffe9a3" />
        <path d={`M4 ${WAND}H${KNACKFELD.b - 4}`} {...RAND} />
        <g transform={`translate(${LX} 139)`}><ellipse rx="34" ry="9" fill="#ffe27a" {...RAND} /><ellipse rx="20" ry="4.5" fill="#fff" /></g>
        <rect x="3" y="3" width={KNACKFELD.b - 6} height={KNACKFELD.h - 6} rx="14" fill="none" {...RAND} />
        <g ref={auge} className="skk-schlossauge" transform={`translate(${ecke[0]} ${ecke[1]})`}>
          <path className="skk-augenbuegel" d="M-11-14V-19a11 11 0 0 1 22 0V-14" fill="none" stroke={FARBE.tinte} strokeWidth="10" /><path className="skk-augenbuegel" d="M-11-14V-19a11 11 0 0 1 22 0V-14" fill="none" stroke={EISEN} strokeWidth="4" />
          <circle className="skk-augenrand" r="21" {...RAND} /><circle r="15" fill={FARBE.creme} />
          <g ref={pupille}><circle r="7.5" fill={FARBE.tuerkis} /><circle r="4" fill={FARBE.tinte} /><circle cx="2" cy="-2" r="1.5" fill={FARBE.creme} /></g>
          <path ref={lid} className="skk-lid" /><circle r="15" fill="none" stroke={FARBE.tinte} strokeWidth="3" />
        </g>
        <g ref={sachen}>
          {dinge.map(({ art }, i) => (
            <g key={art} className="skk-sache">
              <ellipse className="skk-fuss" rx="17" ry="6" /><circle className="skk-puls" cy="-14" r="22" fill="none" stroke={FARBE.creme} strokeWidth="6" />
              <g><path d={FORM[art]} stroke={FARBE.tinte} strokeWidth="9" strokeLinejoin="round" /><path d={FORM[art]} fill={FARBEN[art]} />{KLEID[art]}</g>
              <g transform="translate(0 -16) scale(2)"><Wahlring r={18} /></g>
              <g transform="translate(24 -30) scale(1.8)"><Ziffer x={0} y={0} n={i + 1} /></g>
              <g className="skk-hak" transform="translate(20 -4)"><circle r="10" fill={GRUEN} stroke={FARBE.tinte} strokeWidth="4" /><path d={HAKEN} transform="scale(.6)" fill="none" stroke={FARBE.creme} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></g>
            </g>
          ))}
        </g>
      </Svg>
    );
  },
};
/** Wo das Auge des Schlosses sitzt: oben in der Ecke, dort ist nie ein Teil der Hand. */
const AUGE = { rand: 34, y: 44 } as const;
/** In welcher Ecke: dort, wo kein Schatten anfängt, sonst läge es darüber. */
const augenort = (dinge: Aufgabe<'schatten'>['dinge']): Stelle => { const x = dinge.map((d) => wurf(d.ort).x); return [KNACKFELD.b - Math.max(...x) >= Math.min(...x) ? KNACKFELD.b - AUGE.rand : AUGE.rand, AUGE.y]; };

/**
 * Am Bügel feilen, während der Wachkäfer des Alien darunter schläft. Halten feilt, egal wo auf der Karte. Solange er schnarcht, hört er nichts; kurz bevor er damit
 * aussetzt, bläht sich die Blase an seiner Nase, und ein Auge zuckt. Alles, was man wissen muss, sieht man ihm an, auch ohne Ton.
 */
import { useRef } from 'react';

import { nochSo, schnarcht } from '@brauweg/schuhkarton-kern/jagd/knack/kaefer';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { jetzt, klemme, useBilder, weich } from '../minispiele/Buehne';
import { Rundkissen, schwinge } from './mehrteile';
import { EISEN, GRUEN, RAND, Svg, type Aufgabe, type Hand, type Spielteil } from './teil';

const { feilen, warnt } = KNACK.kaefer;
/** Hier sägt die Feile am linken Schenkel des Bügels, und hier dreht er sich auf. */
const KERBE = { x: 118, y: 52 } as const, BUEGEL = 'M118 84V56a47 43 0 0 1 94 0V84', ANGEL = '212 80';
const KISSEN = { x: 300, y: 70, r: 34, ring: 44 } as const, KX = 165, KY = 79;

export const kaefer: Spielteil<Aufgabe<'kaefer'>> = {
  zieht: true,
  taste: 'leer',
  hand(tisch): Hand {
    let finger = false;
    // In jedem Bild verglichen wie an der Wippe: Lehnt der Server einen Druck ab, geht er so gleich noch einmal hinaus.
    const gleiche = (): void => {
      const feilt = finger || tisch.druck();
      if (tisch.frei() && tisch.bild().aufgabe.feilt !== feilt) tisch.tu({ spiel: 'kaefer', feilt, um: tisch.zeit() });
    };
    return { runter() { finger = true; gleiche(); }, hoch() { finger = false; gleiche(); }, taste: gleiche, bild: gleiche };
  },
  Bild({ tisch }) {
    const feile = useRef<SVGGElement>(null), funken = useRef<SVGGElement>(null), kerbe = useRef<SVGPathElement>(null), buegel = useRef<SVGGElement>(null), ring = useRef<SVGCircleElement>(null), kissen = useRef<SVGGElement>(null);
    const tier = useRef<SVGGElement>(null), panzer = useRef<SVGGElement>(null), kopf = useRef<SVGGElement>(null), blase = useRef<SVGCircleElement>(null), platzt = useRef<SVGPathElement>(null), lider = useRef<SVGGElement>(null), blick = useRef<SVGGElement>(null), zett = useRef<SVGGElement>(null), fuehler = useRef<SVGGElement>(null);
    const lauf = useRef({ um: jetzt(), feilt: 0, sieg: 0, stand: 0, wach: 0, auge: [0, 0] as [number, number], gross: 4, schlief: true, platzte: -9, weckte: -9, zappelte: false, laut: 1, offen: 0 });
    useBilder((um) => {
      const l = lauf.current, { aufgabe: a, gesperrt, fertig } = tisch.bild(), dt = Math.min(0.1, um - l.um), zu = (von: number, nach: number, tempo: number): number => von + (nach - von) * Math.min(1, dt * tempo);
      l.um = um;
      const schlaeft = !gesperrt && schnarcht(a), rest = schlaeft ? nochSo(a, tisch.zeit()) : 0, gleich = schlaeft && !fertig && rest < warnt ? klemme(1 - rest / warnt) : 0, feilt = a.feilt && !gesperrt && !fertig;
      if (l.schlief && !schlaeft && !gesperrt) l.platzte = um;
      if (gesperrt && !l.zappelte) { l.weckte = um; if (l.schlief) l.platzte = um; }
      l.zappelte = gesperrt;
      l.schlief = schlaeft;

      // Feile, Funken, Kerbe und der Ring um das Kissen.
      l.feilt = zu(l.feilt, feilt ? 1 : 0, 22);
      feile.current!.setAttribute('transform', `translate(${(-30 * (1 - l.feilt) + 13 * Math.sin(um * 34) * l.feilt).toFixed(1)} ${(-3 * (1 - l.feilt)).toFixed(1)})`);
      [...funken.current!.children].forEach((e, i) => { const t = (um * 3.4 + i * 0.29) % 1; e.setAttribute('transform', `translate(${(-(6 + 9 * (i % 3)) * t + (i % 2) * 7).toFixed(1)} ${(-10 * t + 44 * t * t).toFixed(1)})`); e.setAttribute('opacity', (l.feilt * (1 - t)).toFixed(2)); });
      l.stand = zu(l.stand, a.gefeilt / feilen, 16);
      kerbe.current!.setAttribute('d', `M${KERBE.x - 12} ${KERBE.y - 5}L${(KERBE.x - 9 + 19 * l.stand).toFixed(1)} ${KERBE.y}L${KERBE.x - 12} ${KERBE.y + 5}Z`);
      kerbe.current!.setAttribute('visibility', l.stand > 0.02 ? 'visible' : 'hidden');
      ring.current!.setAttribute('stroke-dasharray', `${(100 * klemme(l.stand)).toFixed(1)} 200`);
      kissen.current!.firstElementChild!.toggleAttribute('data-an', a.feilt && !gesperrt);
      l.offen = zu(l.offen, fertig ? 1 : 0, 20);
      buegel.current!.setAttribute('transform', `rotate(${(24 * l.offen).toFixed(1)} ${ANGEL}) translate(0 ${(-5 * l.offen).toFixed(1)})`);

      // Der Käfer: Er atmet tief, solange er schnarcht. Aufgewacht reißt er die Flügel auf.
      const wach = gesperrt ? 1 : 0, atem = Math.sin(um * 7.5);
      l.wach = zu(l.wach, wach, wach ? 30 : 9);
      l.laut = zu(l.laut, schlaeft && gleich === 0 ? 1 : 0, 14);
      const seit = um - l.weckte, huepft = gesperrt ? -11 * Math.sin(Math.PI * klemme(seit / 0.2)) + 2 * schwinge(seit - 0.2, 40, 6) : 0;
      tier.current!.setAttribute('transform', `translate(${KX} ${(KY + huepft).toFixed(1)}) scale(${(1 - 0.035 * atem * l.laut).toFixed(3)} ${(1 + 0.07 * atem * l.laut).toFixed(3)})`);
      const [links, rechts] = [panzer.current!.children[0]!, panzer.current!.children[1]!], auf = 24 * l.wach;
      links.setAttribute('transform', `rotate(${(-auf).toFixed(1)} 0 -40)`);
      rechts.setAttribute('transform', `rotate(${auf.toFixed(1)} 0 -40)`);
      kopf.current!.setAttribute('transform', `translate(0 ${(1.6 * atem * l.laut - 4 * l.wach).toFixed(1)})`);
      // Kurz vor der Pause zuckt ein Auge, in der Pause blinzelt er damit, und wach sind beide weit offen.
      const pause = !schlaeft && !gesperrt, zuckt = gleich > 0 ? (Math.sin(um * 46) > 0 ? 0.42 : 0.1) * (0.4 + 0.6 * gleich) : 0;
      l.auge = [zu(l.auge[0], gesperrt ? 1 : 0, 34), zu(l.auge[1], gesperrt ? 1 : pause ? 0.5 : zuckt, 34)];
      [...lider.current!.children].forEach((e, i) => { const o = l.auge[i]!, y = -7 + 15 * (1 - o); e.setAttribute('d', `M-8.5 -8.5H8.5V${y.toFixed(1)}Q0 ${(y + 3 * (1 - o) + 1).toFixed(1)} -8.5 ${y.toFixed(1)}Z`); });
      blick.current!.setAttribute('transform', `translate(${(gesperrt ? 3 * Math.sin(seit * 16) : 2.6 * Math.sin(um * 5)).toFixed(1)} 0)`);
      tier.current!.toggleAttribute('data-wach', gesperrt);
      fuehler.current!.setAttribute('transform', `translate(0 ${(-4 * l.wach).toFixed(1)}) scale(1 ${(0.62 + 0.38 * Math.max(l.wach, pause ? 0.7 : 0)).toFixed(2)})`);

      // Die Blase geht mit dem Atem auf und ab. Wird sie groß, ist gleich Schluss.
      l.gross = schlaeft ? (gleich > 0 ? 8 + 10 * weich(gleich) : zu(l.gross, 6 + 3 * atem, 18)) : 0;
      blase.current!.setAttribute('r', l.gross.toFixed(1));
      blase.current!.setAttribute('cx', (6 + l.gross * 0.8).toFixed(1));
      blase.current!.setAttribute('cy', (-8 + l.gross * 0.35).toFixed(1));
      blase.current!.toggleAttribute('data-gleich', gleich > 0);
      const p = (um - l.platzte) / 0.16;
      platzt.current!.setAttribute('visibility', p >= 0 && p < 1 ? 'visible' : 'hidden');
      platzt.current!.setAttribute('transform', `translate(20 -2) scale(${(0.7 + 0.7 * klemme(p)).toFixed(2)})`);
      [...zett.current!.children].forEach((e, i) => { const t = (um * 0.85 + i / 3) % 1; e.setAttribute('transform', `translate(${(KX + 26 + 42 * t).toFixed(1)} ${(KY - 20 - 27 * t + 3 * Math.sin(t * 9)).toFixed(1)}) rotate(${(12 * Math.sin(t * 7 + i)).toFixed(0)}) scale(${(0.6 + 0.6 * t).toFixed(2)})`); e.setAttribute('opacity', (l.laut * Math.min(1, 5 * t, 3.4 * (1 - t))).toFixed(2)); });
    });
    return (
      <Svg>
        <rect x="3" y="3" width="354" height="134" rx="14" fill="#6d6791" {...RAND} />
        <path d="M5 112H355" stroke={FARBE.tinte} strokeWidth="3" opacity="0.35" /><path d="M20 22h26M20 30h15M322 126h20M330 118h12" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" opacity="0.25" />
        <g ref={buegel}>
          <path d={BUEGEL} fill="none" stroke={FARBE.tinte} strokeWidth="25" /><path d={BUEGEL} fill="none" stroke={EISEN} strokeWidth="16.5" /><path d="M113 80V56a52 48 0 0 1 32-43" fill="none" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
          <path ref={kerbe} fill="#6d6791" stroke={FARBE.tinte} strokeWidth="3" strokeLinejoin="round" />
        </g>
        <rect x="92" y="78" width="146" height="54" rx="13" fill={FARBE.senf} {...RAND} />
        <path d="M104 88h50M104 122h24" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" opacity="0.55" />
        <path d="M165 96a8 8 0 0 1 5 14.5l3 12h-16l3-12a8 8 0 0 1 5-14.5Z" fill={FARBE.tinte} />
        <g ref={tier} className="skk-wachkaefer">
          <path d="M-27-6l-9 7M-14-3l-5 6M27-6l9 7M14-3l5 6" fill="none" {...RAND} strokeWidth="4.5" />
          {/* Unter den Flügeln blinkt sein Alarm. */}
          <ellipse className="skk-alarm" cy="-22" rx="22" ry="19" fill={FARBE.pflaume} {...RAND} />
          <g ref={panzer}>
            {([-1, 1] as const).map((s) => (
              <g key={s}><g transform={`scale(${s} 1)`}>
                <path d="M0-45C20-45 34-32 35-12Q35-5 27-4L0-6Z" fill={FARBE.tuerkis} {...RAND} />
                <path d="M7-38C17-36 25-29 28-20" fill="none" stroke={FARBE.creme} strokeWidth="3" strokeLinecap="round" opacity="0.75" /><circle cx="23" cy="-11" r="3" fill={FARBE.tinte} opacity="0.45" /><circle cx="14" cy="-27" r="2.5" fill={FARBE.tinte} opacity="0.45" />
              </g></g>
            ))}
          </g>
          <g ref={kopf}>
            <g transform="translate(0 -25)"><g ref={fuehler} fill="none" {...RAND} strokeWidth="3.5"><path d="M-9 0C-12-9-17-13-23-14M9 0C12-9 17-13 23-14" /><circle className="skk-lampe" cx="-24" cy="-14" r="3.5" /><circle className="skk-lampe" cx="24" cy="-14" r="3.5" /></g></g>
            <path d="M-23-12C-23-23-13-28 0-28S23-23 23-12S12 2 0 2S-23-1-23-12Z" fill="#3f4a66" {...RAND} />
            {([-10.5, 10.5] as const).map((x) => <circle key={x} cx={x} cy="-14" r="8" fill={FARBE.creme} />)}
            <g ref={blick}><circle className="skk-iris" cx="-10.5" cy="-14" r="4" /><circle className="skk-iris" cx="10.5" cy="-14" r="4" /></g>
            <g ref={lider} fill="#59678c">{[-10.5, 10.5].map((x) => <path key={x} transform={`translate(${x} -14)`} stroke={FARBE.tinte} strokeWidth="2.5" strokeLinejoin="round" clipPath="url(#skk-auge)" />)}</g>
            <clipPath id="skk-auge"><circle r="8" /></clipPath>
            {([-10.5, 10.5] as const).map((x) => <circle key={x} cx={x} cy="-14" r="8" fill="none" stroke={FARBE.tinte} strokeWidth="2.5" />)}
            <g fill="none" stroke={FARBE.creme} strokeWidth="2.5" strokeLinecap="round"><path className="skk-ruht" d="M-5-3q5 4 10 0" /><path className="skk-staunt" d="M-4-1a4 3.5 0 1 1 8 0a4 3.5 0 1 1-8 0Z" /></g>
            <circle ref={blase} className="skk-blase" strokeWidth="3" /><path ref={platzt} d="M9 0H15M6.5 6.5L11 11M0 9V15M-6.5 6.5L-11 11M-9 0H-15M-6.5-6.5L-11-11M0-9V-15M6.5-6.5L11-11" stroke={FARBE.creme} strokeWidth="4" strokeLinecap="round" visibility="hidden" />
          </g>
        </g>
        <g ref={zett} className="skk-zett" textAnchor="middle" fill={FARBE.creme} stroke={FARBE.tinte}>{[0, 1, 2].map((i) => <text key={i}>Z</text>)}</g>
        <g transform={`translate(${KERBE.x - 10} ${KERBE.y + 6})`}><g ref={funken} fill="#ffd84d">{[0, 1, 2, 3, 4].map((i) => <circle key={i} r="2.5" stroke={FARBE.tinte} strokeWidth="1" />)}</g></g>
        <clipPath id="skk-werkbank"><rect x="5" y="5" width="350" height="130" rx="12" /></clipPath>
        <g clipPath="url(#skk-werkbank)"><g ref={feile}>
          <path d={`M46 ${KERBE.y - 6}H${KERBE.x + 18}L${KERBE.x + 25} ${KERBE.y}L${KERBE.x + 18} ${KERBE.y + 6}H46Z`} fill={EISEN} {...RAND} />
          <path d={Array.from({ length: 9 }, (_, i) => `M${54 + i * 9} ${KERBE.y + 4}l5-8`).join('')} stroke={FARBE.tinte} strokeWidth="2" opacity="0.55" />
          <path d={`M14 ${KERBE.y - 8}q-6 8 0 16h26q7-1 7-8t-7-8Z`} fill={FARBE.terrakotta} {...RAND} />
        </g></g>
        <circle cx={KISSEN.x} cy={KISSEN.y} r={KISSEN.ring} fill="none" stroke={FARBE.tinte} strokeWidth="14" /><circle cx={KISSEN.x} cy={KISSEN.y} r={KISSEN.ring} fill="none" stroke={FARBE.creme} strokeWidth="7" />
        <circle ref={ring} cx={KISSEN.x} cy={KISSEN.y} r={KISSEN.ring} fill="none" stroke={GRUEN} strokeWidth="7" pathLength="100" strokeDasharray="0 200" transform={`rotate(-90 ${KISSEN.x} ${KISSEN.y})`} />
        <g ref={kissen}>
          <Rundkissen x={KISSEN.x} y={KISSEN.y - 2} r={KISSEN.r - 2}>
            {/* Ein Fingerabdruck wie auf den Kissen der Wippe: Hier liegt der Daumen. */}
            <path d="M-15 11V1a15 15 0 0 1 30 0V11M-7.5 15V1a7.5 7.5 0 0 1 15 0V15M0 1V16" fill="none" stroke={FARBE.tinte} strokeWidth="3.5" strokeLinecap="round" />
          </Rundkissen>
        </g>
      </Svg>
    );
  },
};

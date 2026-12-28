/** Das Regal kippt: acht Bücher fallen, der Wäschekorb fängt sie auf. Wo er stand, als ein Buch unten ankam, entscheidet. */
import { memo, useRef, useState, type ReactNode } from 'react';

import { fallhoehe } from '@brauweg/schuhkarton-kern/jagd/spiele/buecher';
import type { BuecherAufgabe, Buch } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { Buehne, Druckring, Hand, Pappe, STRICH, Taste, Wand, gehalten, jetzt, pfeil, setze, useBilder, useTasten, type Offenteil, type Ort } from './Buehne';

const { buecher: Z } = SPIEL;
/** Von wo bis wo Bücher fallen können, das Brett, von dem sie rutschen, und der Rand des Korbs. */
interface Zimmer { x0: number; b: number; brett: number; rand: number; boden: number; ruht: number }
const QUER: Zimmer = { x0: 60, b: 600, brett: 96, rand: 268, boden: 340, ruht: 330 };
const HOCH: Zimmer = { x0: 168, b: 384, brett: -22, rand: 316, boden: 396, ruht: 400 };
/** Höchstens so oft geht eine Stellung hinaus, und so schnell schieben die Tasten (Breiten je Sekunde). */
const TAKT = 1 / 15, SCHIEBT = 1.35;
const EINBAND = [FARBE.terrakotta, '#4f86a8', FARBE.senf, FARBE.pflaume, '#5f9460'] as const;

const klemme = (x: number): number => Math.max(0.1, Math.min(0.9, x));

/** Ein aufgeklapptes oder geschlossenes Buch, Mitte bei (0, 0). */
const Band = memo(function Band({ nr }: { nr: number }): ReactNode {
  return (
    <>
      <path d="M-27 -20H25V22H-27Z" fill={EINBAND[nr % EINBAND.length]} {...STRICH} strokeWidth="4" /><path d="M-20 13H25V22H-20Q-27 17 -20 13Z" fill={FARBE.creme} {...STRICH} />
      <path d="M-18 -20V12" {...STRICH} /><path d={nr % 3 === 0 ? 'M-8 -10H16M-8 -1H8' : nr % 3 === 1 ? 'M4 -13L11 -4L4 5L-3 -4Z' : 'M-8 -12H16V4H-8Z'} fill="none" stroke={FARBE.creme} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
});

const Schlafzimmer = memo(function Schlafzimmer({ hoch, gerade }: { hoch: boolean; gerade: boolean }): ReactNode {
  const { brett, boden } = hoch ? HOCH : QUER, buch = (i: number): ReactNode => { const h = 44 + ((i * 37) % 23), b = 17 + ((i * 13) % 9); return <path key={i} transform={i % 6 === 4 ? `rotate(-9 ${-440 + i * 27} -6)` : undefined} d={`M${-440 + i * 27} -6V${-6 - h}h${b}V-6Z`} fill={EINBAND[(i * 3) % EINBAND.length]} {...STRICH} strokeWidth="2.6" />; };
  return (
    <>
      <Wand farbe="#a9bfd0" linie="#9ab1c4" />
      {Array.from({ length: 60 }, (_, i) => <path key={i} transform={`translate(${-560 + (i % 12) * 160 + (Math.floor(i / 12) % 2) * 80} ${-420 + Math.floor(i / 12) * 150})`} d="M0 -9L3 -3L9 0L3 3L0 9L-3 3L-9 0L-3 -3Z" fill="#d6e2ea" />)}
      <Pappe d={`M-900 ${boden - 26}H1620V1060H-900Z`} farbe="#cbb08a" /><path d={`M-900 ${boden - 12}H1620`} stroke="#ab8f69" strokeWidth="4" />
      {/* Das Brett hängt schief, bis alles gefangen ist: Von dort kommen die Bücher. */}
      <g transform={`translate(360 ${brett})`}><g className="skm-haengt" style={{ transform: `rotate(${gerade ? 0 : hoch ? -3 : -2.2}deg)` }}>
        <path d="M-470 -84H470V0H-470Z" fill="#7a5234" {...STRICH} strokeWidth="4" />
        {Array.from({ length: 33 }, (_, i) => buch(i))}
        <Pappe d="M-482 -8H482V14H-482Z" farbe="#a4703f" rand={4} schatten={8} />
        <path d="M-300 14V34L-272 14M300 14V34L272 14" fill="#8a5c32" {...STRICH} />
      </g></g>
    </>
  );
});

const Korb = memo(function Korb({ breit, voll }: { breit: number; voll: number }): ReactNode {
  const h = breit / 2, tief = 74;
  return (
    <>
      <path d={`M${-h + 6} 0H${h - 6}L${h - 20} 20H${-h + 20}Z`} fill="#7d5a35" {...STRICH} />
      {/* Was schon drin ist, schaut heraus. */}
      {Array.from({ length: Math.min(voll, 8) }, (_, i) => <g key={i} className="skm-plumps" style={{ transform: `translate(${(-0.33 + (i % 4) * 0.22) * breit}px, ${i < 4 ? 6 : -14}px) rotate(${((i * 47) % 40) - 20}deg)` }}><g transform="scale(0.66)"><Band nr={i} /></g></g>)}
      <path d={`M${-h + 5} 8H${h - 5}L${h - 20} ${tief}H${-h + 20}Z`} fill="#e2b878" {...STRICH} strokeWidth="4" />
      <path d={[0.32, 0.58, 0.84].map((k) => `M${-h + 7 + k * 14} ${8 + k * (tief - 8)}H${h - 7 - k * 14}`).join('') + Array.from({ length: 7 }, (_, i) => `M${(-0.42 + i * 0.14) * breit} 8L${(-0.36 + i * 0.12) * breit} ${tief}`).join('')} fill="none" stroke="#b08244" strokeWidth="4" />
      <path d={`M${-h} -8H${h}V10H${-h}Z`} fill="#c99a5f" {...STRICH} strokeWidth="4" />
    </>
  );
});

export function Buecher({ punkte, gesperrt, fertig, hoch, vormachen, stand, ziehe, schau }: Offenteil<BuecherAufgabe>): ReactNode {
  const zimmer = hoch ? HOCH : QUER, { x0, b, brett, rand, boden, ruht } = zimmer;
  const korb = useRef<SVGGElement>(null), fallend = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), pfeile = useRef<SVGGElement>(null);
  const wo = useRef(0.5), gesendet = useRef<{ x: number; um: number } | null>(null), letztes = useRef(jetzt()), vorher = useRef(-Infinity);
  const [daneben, setzeDaneben] = useState<{ x: number; nr: number } | null>(null);
  const px = (x: number): number => x0 + x * b;

  const unten = useTasten((code) => pfeil(code)?.x !== undefined && pfeil(code)!.x !== 0);
  useBilder((t) => {
    const dt = Math.min(0.05, t - letztes.current), richtung = gehalten(unten.current).x;
    letztes.current = t;
    if (richtung) wo.current = klemme(wo.current + richtung * SCHIEBT * dt);
    const vorab = stand(), x = wo.current;
    if (vorab && !fertig) {
      // Genau im Augenblick, in dem ein Buch ankommt, muss der Server wissen, wo der Korb steht: Dazwischen rechnet er sich eine Linie.
      for (const { landet } of vorab.aufgabe.plan) if (landet > vorher.current && landet <= vorab.zeit) { if (ziehe({ spiel: 'buecher', x, um: landet }) !== 'nichts') gesendet.current = { x, um: landet }; }
      const alt = gesendet.current;
      if (!alt || (Math.abs(alt.x - x) > 0.004 && vorab.zeit - alt.um >= TAKT)) { if (ziehe({ spiel: 'buecher', x, um: vorab.zeit }) !== 'nichts') gesendet.current = { x, um: vorab.zeit }; }
      vorher.current = vorab.zeit;
    }
    const regung = schau({ x: px(x), y: rand - 8 }), s = regung ? stand() : vorab;
    if (s) {
      const { aufgabe: a, zeit } = s;
      if (regung === 'fehler') { const weg = a.plan[a.dran - 1]; if (weg) setzeDaneben({ x: weg.x, nr: a.dran }); }
      [...(fallend.current?.children ?? [])].forEach((e, i) => {
        const buch: Buch | undefined = a.plan[a.dran + i], h = buch ? fallhoehe(a, buch, zeit) : 0, nr = a.dran + i, da = buch !== undefined && buch.landet - Math.max(zeit, a.steht) < Z.faellt + 0.35;
        (e as SVGElement).style.opacity = da ? '1' : '0';
        // Erst schaut es über die Kante, dann fällt es, immer schneller.
        if (buch) setze(e as SVGGElement, { x: px(buch.x), y: brett - 14 + (rand - brett + 14) * (0.3 * h + 0.7 * h * h) }, ` rotate(${h > 0 ? ((nr % 2 ? 1 : -1) * 200 * h).toFixed(1) : (6 * Math.sin(t * 30)).toFixed(1)}) scale(${hoch ? 0.92 : 1.08})`);
        const bild = String(nr % EINBAND.length);
        if ((e as SVGElement).dataset.nr !== bild) { (e as SVGElement).dataset.nr = bild; [...e.children].forEach((k, j) => { (k as SVGElement).style.display = String(j) === bild ? '' : 'none'; }); }
      });
    }
    setze(korb.current, { x: px(x), y: rand });

    // Die Hand ruckelt nur am Korb, damit man sieht, dass er sich schieben lässt; fangen muss man selbst.
    if (vormachen && s) wo.current = 0.5 + 0.06 * Math.sin(t * 4);
    const weg = vormachen ? 0 : 280;
    setze(hand.current, { x: px(wo.current), y: ruht + weg }); setze(ring.current, { x: px(wo.current), y: ruht });
    if (ring.current) ring.current.style.opacity = vormachen ? '1' : '0';
    setze(pfeile.current, { x: px(wo.current), y: rand + 38 });
  });

  const folgt = (o: Ort): void => { wo.current = klemme((o.x - x0) / b); };
  return (
    <Buehne finger={{ runter: folgt, zieht: folgt, schwebt: folgt }}>
      <Schlafzimmer hoch={hoch} gerade={fertig} />
      {daneben && gesperrt && <g key={daneben.nr} transform={`translate(${px(daneben.x)} ${boden - 8})`}><g className="skm-taucht-auf"><path d="M0 -44L10 -24L32 -30L25 -10L46 0H-46L-25 -10L-32 -30L-10 -24Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" /><g transform="rotate(16) scale(0.95)"><Band nr={(daneben.nr - 1) % EINBAND.length} /></g></g></g>}
      <g ref={korb}><g className={gesperrt ? 'skm-nein' : undefined}><Korb breit={Z.korb * b} voll={punkte} /></g></g>
      <g ref={fallend}>{[0, 1, 2].map((i) => <g key={i} opacity="0">{EINBAND.map((_, j) => <g key={j}><Band nr={j} /></g>)}</g>)}</g>
      {!fertig && <g ref={pfeile}>{[-1, 1].map((r) => <path key={r} transform={`translate(${r * (Z.korb * b * 0.5 + 12)} 0) scale(${r} 1)`} className="skm-wink" d="M-10 -8H5V-19L26 0L5 19V8H-10Z" fill={FARBE.creme} {...STRICH} />)}</g>}
      {!hoch && <g><Taste x={34} y={334} an={180} /><Taste x={68} y={334} an={0} /></g>}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="flach" dreh={-8} s={0.8} />
    </Buehne>
  );
}

/**
 * Das Licht ist aus: vier Kabel zum passenden Stecker ziehen. Jede Farbe hat ihre Form, und die Form steht groß auf beiden Enden;
 * so geht es auch, ohne Farben zu unterscheiden. Mit jedem Kabel wird es heller, beim letzten geht das Licht an.
 */
import { memo, useId, useRef, useState, type ReactNode } from 'react';

import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { Form, Kabelende, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Band, Buehne, Druckring, Hand, Pappe, SPIELFARBE, STRICH, Wand, Zeigertasten, entlang, setze, useBilder, type Ort, type Spielteil } from './Buehne';
import { kabelVoraus } from './voraus';

/** Wo die Enden sitzen und wie weit neben der Mitte es noch greift oder steckt: Ziele von 150 × 70, hochkant 150 × 96. */
interface Kastenmass { links: number; rechts: number; oben: number; je: number; nahX: number; nahY: number; ruht: Ort }
const QUER: Kastenmass = { links: 176, rechts: 544, oben: 100, je: 70, nahX: 75, nahY: 35, ruht: { x: 372, y: 326 } };
const HOCH: Kastenmass = { links: 232, rechts: 462, oben: 50, je: 100, nahX: 75, nahY: 48, ruht: { x: 372, y: 430 } };
const DUNKEL = [0.62, 0.5, 0.38, 0.24, 0] as const;

const FORM: Record<Form, string> = {
  kreis: 'M0 -15A15 15 0 1 1 0 15A15 15 0 1 1 0 -15Z', dreieck: 'M0 -17L18 14H-18Z', quadrat: 'M-14 -14H14V14H-14Z',
  stern: 'M0 -19L5.6 -6.5L19 -5.6L8.6 3.2L12 16.5L0 9.4L-12 16.5L-8.6 3.2L-19 -5.6L-5.6 -6.5Z',
};

const Kasten = memo(function Kasten({ hoch }: { hoch: boolean }): ReactNode {
  if (hoch) return (
    <>
      <Wand farbe="#a98f66" linie="#927850" />
      <Pappe d="M166 -122H568V420H166Z" farbe={FARBE.blaugrau} /><path d="M180 -108H554V406H180Z" fill="#cbbd9b" {...STRICH} />
      <Band x={172} y={-116} dreh={-40} /><Band x={174} y={414} dreh={42} />
    </>
  );
  return (
    <>
      <Wand farbe="#a98f66" linie="#927850" />
      <Pappe d="M52 48H668V372H52Z" farbe={FARBE.blaugrau} /><path d="M70 64H650V356H70Z" fill="#cbbd9b" {...STRICH} />
      <path d="M668 60L760 40V384L668 362Z" fill="#7fb0bf" {...STRICH} /><path d="M690 150Q712 146 734 142M690 180Q712 178 734 174" fill="none" stroke={FARBE.tinte} strokeWidth="4" strokeLinecap="round" />
      <Band x={58} y={52} dreh={-40} /><Band x={60} y={366} dreh={42} />
      {/* Sicherungen in der Mitte, nur zum Ansehen. */}
      {[0, 1, 2].map((i) => <g key={i} opacity="0.55"><path d={`M${318 + i * 32} 74H${340 + i * 32}V100H${318 + i * 32}Z`} fill={FARBE.creme} {...STRICH} strokeWidth="2.4" /><path d={`M${329 + i * 32} 80V90`} {...STRICH} /></g>)}
    </>
  );
});

function Ende({ ende, x, y, rechts, dunkel }: { ende: Kabelende; x: number; y: number; rechts?: boolean; dunkel?: boolean }): ReactNode {
  return (
    <g transform={`translate(${x} ${y})`}>
      {rechts
        ? <Pappe d="M-26 -30H52V30H-26Q-38 0 -26 -30Z" farbe={FARBE.creme} schatten={3} />
        : <><path d="M30 -9H50M30 9H50" stroke={FARBE.tinte} strokeWidth="9" strokeLinecap="round" /><path d="M31 -9H49M31 9H49" stroke={FARBE.senf} strokeWidth="4" strokeLinecap="round" /><Pappe d="M-46 -30H26Q36 0 26 30H-46Z" farbe={FARBE.creme} schatten={3} /></>}
      <path d={FORM[ende.form]} transform={rechts ? 'translate(14 0) scale(1.28)' : 'translate(-10 0) scale(1.28)'} fill={SPIELFARBE[ende.farbe]} {...STRICH} opacity={dunkel ? 0.5 : 1} />
    </g>
  );
}

const schwung = (von: Ort, bis: Ort): string => {
  const w = Math.max(40, Math.abs(bis.x - von.x) * 0.45);
  return `M${von.x.toFixed(1)} ${von.y.toFixed(1)}C${(von.x + w).toFixed(1)} ${(von.y + 14).toFixed(1)} ${(bis.x - w).toFixed(1)} ${(bis.y + 14).toFixed(1)} ${bis.x.toFixed(1)} ${bis.y.toFixed(1)}`;
};

export function Kabel({ aufgabe, punkte, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'kabel' }>>): ReactNode {
  const { links: LINKS, rechts: RECHTS, oben, je, nahX, nahY, ruht: RUHT } = hoch ? HOCH : QUER, zeile = (i: number): number => oben + i * je;
  const nr = useId().replace(/\W/g, '');
  const hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), lampe = useRef<SVGRadialGradientElement>(null), losesKabel = useRef<SVGGElement>(null);
  /** Das Kabel am Finger. Die Stelle liegt daneben in einem Ref, damit nicht jede Bewegung neu zeichnet. */
  const [zieht, setzeZieht] = useState<number | null>(null);
  const finger = useRef<Ort | null>(null), handOrt = useRef<Ort>(RUHT);
  const lage = aufgabe && kabelVoraus(aufgabe, unterwegs);
  const naechstes = lage ? lage.verbunden.indexOf(null) : -1;
  const ziel = lage && naechstes >= 0 ? lage.stecker.findIndex((s) => s.farbe === lage.kabel[naechstes]!.farbe && s.form === lage.kabel[naechstes]!.form) : -1;
  const gezogen = zieht ?? (vormachen && naechstes >= 0 ? naechstes : null);

  useBilder((t) => {
    const h = handOrt.current;
    let ort: Ort | null = finger.current, drueckt = false;
    if (!ort && vormachen) {
      const von = { x: LINKS + 40, y: zeile(Math.max(0, naechstes)) }, nach = { x: RECHTS - 34, y: zeile(Math.max(0, ziel)) }, v = t % 2.6;
      ort = lage ? entlang([[0, RUHT], [0.5, von], [0.8, von], [1.7, nach], [2.1, nach], [2.6, RUHT]], v) : RUHT;
      drueckt = lage !== null && v > 0.6 && v < 1.9;
    }
    const nach = ort ?? RUHT, k = finger.current ? 1 : 0.22;
    handOrt.current = { x: h.x + (nach.x - h.x) * k, y: h.y + (nach.y - h.y) * k };
    const o = handOrt.current;
    setze(hand.current, o); setze(ring.current, o);
    if (ring.current) ring.current.style.opacity = drueckt ? '1' : '0';
    lampe.current?.setAttribute('cx', o.x.toFixed(0)); lampe.current?.setAttribute('cy', o.y.toFixed(0));
    if (losesKabel.current && gezogen !== null) {
      const los = finger.current !== null || drueckt, von = { x: LINKS + 28, y: zeile(gezogen) };
      losesKabel.current.style.opacity = los ? '1' : '0';
      for (const p of losesKabel.current.querySelectorAll('path')) p.setAttribute('d', schwung(von, o));
    }
  });

  const nahe = (o: Ort, x: number): number => [0, 1, 2, 3].findIndex((i) => Math.abs(o.x - x) <= nahX && Math.abs(o.y - zeile(i)) <= nahY);
  const greift = (o: Ort): void => {
    const i = nahe(o, LINKS);
    if (!lage || gesperrt || i < 0 || lage.verbunden[i] !== null) return;
    finger.current = o;
    setzeZieht(i);
  };
  const laesstLos = (o: Ort): void => {
    const kabel = zieht, stecker = nahe(o, RECHTS);
    finger.current = null;
    setzeZieht(null);
    if (kabel === null || !lage || stecker < 0) return;
    const zug = { spiel: 'kabel', kabel, stecker } as const;
    melde(zug, spielZug(lage, zug, 0), { x: RECHTS - 30, y: zeile(stecker) });
  };

  const hell = fertig || punkte >= 4;
  return (
    <Buehne finger={{ runter: greift, zieht: (o) => { if (finger.current) finger.current = o; }, hoch: laesstLos }}
      zeiger={{ zieht: true, ab: { x: LINKS, y: zeile(0) }, halte: [LINKS, RECHTS].flatMap((x) => [0, 1, 2, 3].map((i) => ({ x, y: zeile(i) }))) }}>
      <defs>
        <radialGradient ref={lampe} id={`taschenlampe${nr}`} gradientUnits="userSpaceOnUse" cx="360" cy="300" r="210">
          <stop offset="0" stopColor="#141226" stopOpacity="0" /><stop offset="0.45" stopColor="#141226" stopOpacity="0.35" /><stop offset="1" stopColor="#141226" />
        </radialGradient>
      </defs>
      <Kasten hoch={hoch} />
      <rect className="skm-dunkel" x="-900" y="-700" width="2520" height="1760" fill={`url(#taschenlampe${nr})`} opacity={hell ? 0 : DUNKEL[Math.min(punkte, 4)]} />
      {hell && <g className="skm-licht"><circle cx="360" cy="200" r="560" fill="#fff0b3" opacity="0.4" /></g>}
      <g className="skm-birne" data-an={hell || undefined} transform={hoch ? 'translate(0 -204)' : undefined}>
        <circle className="skm-schein" cx="360" cy="170" r="66" fill="#ffe48a" opacity="0" />
        <path d="M348 104H372V134H348Z" fill={FARBE.senf} {...STRICH} /><circle cx="360" cy="162" r="30" fill={hell ? '#ffe48a' : '#8f8a97'} {...STRICH} strokeWidth="4" /><path d="M350 168L356 154L364 154L370 168" fill="none" {...STRICH} />
      </g>
      {lage?.kabel.map((k, i) => {
        const s = lage.verbunden[i];
        if (s === null || s === undefined) return null;
        const d = schwung({ x: LINKS + 28, y: zeile(i) }, { x: RECHTS - 24, y: zeile(s) });
        return <g key={i} className="skm-steckt"><path d={d} fill="none" stroke={FARBE.tinte} strokeWidth="17" strokeLinecap="round" /><path d={d} fill="none" stroke={SPIELFARBE[k.farbe]} strokeWidth="10" strokeLinecap="round" /></g>;
      })}
      {lage && gezogen !== null && <g ref={losesKabel} opacity="0"><path fill="none" stroke={FARBE.tinte} strokeWidth="17" strokeLinecap="round" /><path fill="none" stroke={SPIELFARBE[lage.kabel[gezogen]!.farbe]} strokeWidth="10" strokeLinecap="round" /></g>}
      {lage && (
        <g className="skm-taucht-auf">
          {lage.kabel.map((k, i) => <Ende key={i} ende={k} x={LINKS} y={zeile(i)} />)}
          {lage.stecker.map((s, i) => {
            const an = lage.verbunden.includes(i);
            return <g key={i}><Ende ende={s} x={RECHTS} y={zeile(i)} rechts /><circle cx={RECHTS + 78} cy={zeile(i)} r="13" fill={an ? '#ffe48a' : '#6d6876'} {...STRICH} />{an && <path d={`M${RECHTS + 72} ${zeile(i)}l5 6l9 -11`} fill="none" {...STRICH} />}</g>;
          })}
        </g>
      )}
      {!hoch && <Zeigertasten x={34} y={326} />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff={zieht !== null ? 'greift' : 'zeigt'} dreh={-24} s={0.84} />
    </Buehne>
  );
}

/** Der Teekessel pfeift: Halten gießt ein, im grünen Feld loslassen. Dreimal. */
import { memo, useId, useRef, type ReactNode } from 'react';

import { spielSchritt, spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { Becher, KesselAufgabe, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Band, Buehne, Druckring, Hand, Pappe, STRICH, Taste, Wand, jetzt, setze, useBilder, useTasten, type Ort, type Spielteil } from './Buehne';

/** Becher: Mitte, Innenseite oben und unten. Der Füllstand läuft genau zwischen `rand` und `boden`. */
const BECHER = { x: 416, rand: 166, boden: 306, oben: 60, unten: 47 } as const;
const HERD: Ort = { x: 172, y: 236 }, SCHWEBT: Ort = { x: 248, y: 172 };
const KIPPT = 34;
const TEE = '#b8682f', TEE_HELL = '#d98f4e';
const VORGEMACHT: Becher = { von: 0.66, bis: 0.84, tempo: 0.65 };
const hoehe = (stand: number): number => BECHER.boden - Math.min(1, Math.max(0, stand)) * (BECHER.boden - BECHER.rand);
const breite = (y: number): number => BECHER.unten + ((BECHER.boden - y) / (BECHER.boden - BECHER.rand)) * (BECHER.oben - BECHER.unten);

const Kueche = memo(function Kueche(): ReactNode {
  return (
    <>
      <Wand farbe="#e6cfa0" linie="#d3b67e" />
      <Pappe d="M-900 314H1620V1060H-900Z" farbe="#c99a5f" />
      <path d="M-900 336H1620" stroke="#a97b43" strokeWidth="3" strokeDasharray="26 14" />
      {/* Fliesen aus Papier hinter dem Herd. */}
      <g opacity="0.8">
        {[0, 1, 2, 3].map((i) => [0, 1].map((j) => <rect key={`${i}${j}`} x={62 + i * 56} y={92 + j * 56} width="50" height="50" rx="4" fill={(i + j) % 2 ? '#cfe0e0' : FARBE.creme} stroke="#b9a987" strokeWidth="2" />))}
      </g>
      <Band x={62} y={96} dreh={-38} /><Band x={284} y={96} dreh={36} />
      {/* Herd mit Flamme. */}
      <Pappe d="M76 296H268V356H76Z" farbe={FARBE.creme} />
      <circle cx="112" cy="328" r="11" fill={FARBE.blaugrau} {...STRICH} /><circle cx="152" cy="328" r="11" fill={FARBE.blaugrau} {...STRICH} />
      <path d="M112 328V320M152 328L158 322" {...STRICH} />
      <path d="M108 292H236" stroke={FARBE.tinte} strokeWidth="9" strokeLinecap="round" />
      <g className="skm-flamme"><path d="M128 288Q122 278 132 268Q134 276 142 272Q148 280 142 288ZM162 288Q154 276 168 262Q172 274 182 270Q188 280 180 288ZM200 288Q194 278 206 268Q208 276 214 274Q220 282 214 288Z" fill={FARBE.terrakotta} stroke={FARBE.senf} strokeWidth="3" strokeLinejoin="round" /></g>
    </>
  );
});

/** Hochkant steht das Tablett mit den fertigen Tassen vorn auf dem Tisch statt rechts daneben. */
const TABLETT_VORN = 'translate(-300 124)';
const Tasse = ({ x, voll }: { x: number; voll: boolean }): ReactNode => (
  <g transform={`translate(${x} 304)`}>
    {voll
      ? (
        <g className="skm-kommt-an">
          <path d="M22 -34C40 -36 40 -10 19 -12" fill="none" {...STRICH} strokeWidth="7" />
          <path d="M-24 -46H24L19 0H-19Z" fill={FARBE.creme} {...STRICH} />
          <path d="M-21 -40H21L20.4 -31H-20.4Z" fill={TEE} />
          <path d="M-7 -19Q0 -12 7 -19" fill="none" {...STRICH} strokeWidth="2.6" /><circle cx="-9" cy="-24" r="2" fill={FARBE.tinte} /><circle cx="9" cy="-24" r="2" fill={FARBE.tinte} />
          <path className="skm-dampf" d="M-8 -54Q-14 -62 -8 -70M8 -54Q2 -62 8 -70" fill="none" stroke={FARBE.creme} strokeWidth="5" strokeLinecap="round" />
        </g>
      )
      : <ellipse cy="-2" rx="25" ry="5" fill={FARBE.creme} {...STRICH} />}
  </g>
);

export function Kessel({ aufgabe, punkte, gesperrt, fertig, hoch, vormachen, melde, fehler }: Spielteil<Extract<SpielSicht, { art: 'kessel' }>>): ReactNode {
  const nr = useId().replace(/\W/g, '');
  const kanne = useRef<SVGGElement>(null), hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null);
  const strahl = useRef<SVGPathElement>(null), tee = useRef<SVGPathElement>(null), spiegel = useRef<SVGPathElement>(null), feld = useRef<SVGGElement>(null), pfiff = useRef<SVGGElement>(null);
  const drueckt = useRef(false);
  /** Es fließt: dieselbe Aufgabe, die der Server hat, nur mit der Uhr des Geräts. */
  const fliesst = useRef<KesselAufgabe | null>(null);
  const lage = useRef({ x: HERD.x, y: HERD.y, kippt: 0, stand: 0, um: 0 });
  const becher = aufgabe?.becher ?? null;
  /** Der Becher ist dran. Ist sein Loslassen noch unterwegs, steht er schon auf dem Tablett, und der nächste ist unbekannt. */
  const dran = !fertig && (aufgabe === null || (becher !== null && punkte === aufgabe.voll));
  const zeigt = becher ?? VORGEMACHT;

  const laesstLos = (): void => {
    drueckt.current = false;
    const a = fliesst.current;
    if (!a) return;
    fliesst.current = null;
    const zug = { spiel: 'kessel', haelt: false } as const;
    const { stand } = lage.current;
    melde(zug, spielZug(a, zug, jetzt()), { x: BECHER.x, y: hoehe(stand) }, undefined, stand < zeigt.von ? 'frueh' : 'spaet');
  };

  useTasten((code) => { if (code !== 'Space' && code !== 'Enter') return false; drueckt.current = true; return true; }, laesstLos);
  useBilder((t) => {
    const l = lage.current, dt = Math.min(0.05, t - l.um);
    l.um = t;
    if (drueckt.current && !fliesst.current && dran && becher && !gesperrt) {
      const zug = { spiel: 'kessel', haelt: true } as const;
      const a: KesselAufgabe = { art: 'kessel', becher: [becher], voll: 0, haeltSeit: null };
      melde(zug, spielZug(a, zug, t));
      fliesst.current = a;
    }
    const a = fliesst.current;
    if (a && spielSchritt(a, t) === 'falsch') { fliesst.current = null; drueckt.current = false; fehler(); }
    // Vormachen: drücken, bis zur Mitte des grünen Felds, loslassen.
    const runde = (zeigt.von + zeigt.bis) / 2 / zeigt.tempo, v = vormachen ? (t % (runde + 1.7)) - 0.7 : -1;
    const giesst = fliesst.current !== null || (vormachen && v >= 0 && v < runde);
    if (fliesst.current) l.stand = (t - fliesst.current.haeltSeit!) * zeigt.tempo;
    else if (vormachen) l.stand = v < 0 ? 0 : Math.min(v, runde) * zeigt.tempo;
    else l.stand = Math.max(0, l.stand - dt * 4);

    const ziel = fertig || (vormachen && aufgabe === null && v < -0.35) ? HERD : SCHWEBT, zieht = 1 - Math.exp(-dt * 12);
    l.x += (ziel.x - l.x) * zieht; l.y += (ziel.y - l.y) * zieht;
    l.kippt += ((giesst ? KIPPT : 0) - l.kippt) * (1 - Math.exp(-dt * 26));
    kanne.current?.setAttribute('transform', `translate(${l.x.toFixed(1)} ${l.y.toFixed(1)}) rotate(${l.kippt.toFixed(1)})`);
    setze(hand.current, { x: l.x - 14 + l.kippt * 0.9, y: l.y - 62 });
    setze(ring.current, { x: l.x - 14 + l.kippt * 0.9, y: l.y - 56 });
    if (ring.current) ring.current.style.opacity = vormachen && giesst ? '1' : '0';
    const y = hoehe(l.stand), b = breite(y);
    if (strahl.current) {
      strahl.current.style.opacity = giesst ? '1' : '0';
      strahl.current.setAttribute('d', `M${(l.x + 91).toFixed(1)} ${(l.y + 12).toFixed(1)}Q${BECHER.x - 6} ${BECHER.rand - 24} ${BECHER.x - 4} ${y.toFixed(1)}`);
    }
    tee.current?.setAttribute('d', l.stand < 0.01 ? '' : `M${BECHER.x - b} ${y.toFixed(1)}Q${BECHER.x} ${(y + Math.sin(t * 14) * (giesst ? 5 : 1.5)).toFixed(1)} ${BECHER.x + b} ${y.toFixed(1)}L${BECHER.x + BECHER.unten} ${BECHER.boden}H${BECHER.x - BECHER.unten}Z`);
    spiegel.current?.setAttribute('d', l.stand < 0.01 ? '' : `M${BECHER.x - b + 2} ${y.toFixed(1)}H${BECHER.x + b - 2}`);
    feld.current?.toggleAttribute('data-drin', l.stand >= zeigt.von && l.stand <= zeigt.bis);
    if (pfiff.current) pfiff.current.style.opacity = giesst || fertig ? '0' : '1';
  });

  const oben = hoehe(zeigt.bis), unten = hoehe(zeigt.von), mitte = (oben + unten) / 2;
  const umriss = `M${BECHER.x - BECHER.oben - 3} ${BECHER.rand - 6}H${BECHER.x + BECHER.oben + 3}L${BECHER.x + BECHER.unten} ${BECHER.boden + 6}H${BECHER.x - BECHER.unten}Z`;
  return (
    <Buehne finger={{ runter: () => { drueckt.current = true; }, hoch: laesstLos }}>
      <Kueche />
      <g transform={hoch ? TABLETT_VORN : undefined}>
        <Pappe d="M512 306H706L696 324H522Z" farbe={FARBE.blaugrau} />
        {[546, 609, 672].map((x, i) => <Tasse key={x} x={x} voll={i < punkte} />)}
      </g>
      {dran && (
        <g key={punkte} className="skm-schiebt-ein">
          <clipPath id={`becher${nr}`}><path d={umriss} /></clipPath>
          <path d={`M${BECHER.x + 56} 196C${BECHER.x + 104} 190 ${BECHER.x + 100} 262 ${BECHER.x + 51} 258`} fill="none" stroke={FARBE.tinte} strokeWidth="18" />
          <path d={`M${BECHER.x + 56} 196C${BECHER.x + 104} 190 ${BECHER.x + 100} 262 ${BECHER.x + 51} 258`} fill="none" stroke={FARBE.creme} strokeWidth="11" />
          <path d={umriss} fill={FARBE.creme} />
          <g clipPath={`url(#becher${nr})`}>
            <path ref={tee} fill={TEE} />
            <g ref={feld} className="skm-gruenes-feld">
              <rect x={BECHER.x - 80} y={oben} width="160" height={unten - oben} fill="#6fae4e" />
              <path d={`M${BECHER.x - 80} ${oben}H${BECHER.x + 80}M${BECHER.x - 80} ${unten}H${BECHER.x + 80}`} stroke="#2f6123" strokeWidth="3" strokeDasharray="9 6" />
            </g>
            <path ref={spiegel} stroke={TEE_HELL} strokeWidth="5" strokeLinecap="round" />
          </g>
          <path d={umriss} fill="none" {...STRICH} strokeWidth="4" />
          {/* Zwei Papierpfeile zeigen auf das Feld: Es ist auch ohne Farbe zu finden. */}
          <path d={`M${BECHER.x - 92} ${mitte - 11}L${BECHER.x - 72} ${mitte}L${BECHER.x - 92} ${mitte + 11}Z`} fill="#6fae4e" {...STRICH} />
        </g>
      )}
      {gesperrt && <g className="skm-spritzt">{[-62, -34, 6, 40, 70].map((x, i) => <path key={x} d={`M${BECHER.x + x} ${156 - (i % 3) * 13}q-8 13 0 18q8 -5 0 -18Z`} fill={TEE} {...STRICH} strokeWidth="2.4" />)}<path d={`M${BECHER.x - 84} 316q30 -10 70 -3q50 -9 96 3q-20 10 -80 8q-60 3 -86 -8Z`} fill={TEE} {...STRICH} strokeWidth="2.4" /></g>}
      <path ref={strahl} fill="none" stroke={TEE} strokeWidth="11" strokeLinecap="round" />
      <g ref={kanne}>
        <path d="M46 -8Q70 -14 78 -38L94 -34Q88 14 48 30Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" />
        <path d="M-58 48C-70 6 -50 -36 0 -36C50 -36 70 6 58 48Q0 60 -58 48Z" fill={FARBE.terrakotta} {...STRICH} strokeWidth="4" />
        <path d="M-40 -2Q-34 -22 -14 -26" fill="none" stroke="#e39a86" strokeWidth="7" strokeLinecap="round" />
        <path d="M-52 24Q0 38 52 24" fill="none" stroke={FARBE.creme} strokeWidth="6" strokeDasharray="2 13" strokeLinecap="round" />
        <path d="M-24 -35Q0 -52 24 -35Z" fill={FARBE.senf} {...STRICH} /><circle cy="-49" r="6" fill={FARBE.creme} {...STRICH} />
        <path d="M-42 -28C-44 -76 14 -82 38 -30" fill="none" stroke={FARBE.tinte} strokeWidth="14" strokeLinecap="round" />
        <path d="M-42 -28C-44 -76 14 -82 38 -30" fill="none" stroke={FARBE.senf} strokeWidth="7" strokeLinecap="round" />
        <g ref={pfiff}><g className="skm-pfiff"><path d="M90 -48q8 -12 2 -22M102 -44q16 -6 18 -20M106 -32q14 4 24 -4" fill="none" stroke={FARBE.creme} strokeWidth="8" strokeLinecap="round" /><path d="M90 -48q8 -12 2 -22M102 -44q16 -6 18 -20M106 -32q14 4 24 -4" fill="none" stroke={FARBE.tinte} strokeWidth="2.6" strokeLinecap="round" /></g></g>
      </g>
      {!hoch && <Taste x={371} y={366} an="leer" />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="greift" dreh={38} s={0.86} />
    </Buehne>
  );
}

/** Die Waschmaschine ist fertig: neun Socken an der Leine, vier Paare antippen, eine bleibt übrig. Farbe und Muster gehören zusammen. */
import { memo, useId, useRef, useState, type ReactNode } from 'react';

import { spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { Muster, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { FARBE } from '../../farben';
import { Band, Buehne, Druckring, Hand, Pappe, SPIELFARBE, STRICH, Wand, Zeigertasten, entlang, jetzt, setze, useBilder, type Ort, type Spielteil } from './Buehne';
import { sockenVoraus } from './voraus';

/** Quer oben fünf, unten vier auf Lücke; hochkant drei Leinen zu dreien. Der Punkt ist die Wäscheklammer. */
const QUER: readonly Ort[] = Array.from({ length: 9 }, (_, i) => (i < 5 ? { x: 96 + i * 126, y: 74 + Math.abs(i - 2) * -3 } : { x: 159 + (i - 5) * 126, y: 214 + Math.abs(i - 6.5) * -3 }));
/** Trefferfeld um die Mitte der Socke: 124 × 138. */
const NAH = { x: 62, y: 69 } as const;
const LEINEN_HOCH = [-92, 74, 240] as const;
const HOCH: readonly Ort[] = Array.from({ length: 9 }, (_, i) => ({ x: 232 + (i % 3) * 128, y: LEINEN_HOCH[Math.floor(i / 3)]! }));
const KORB_QUER: Ort = { x: 662, y: 300 }, KORB_HOCH: Ort = { x: 470, y: 410 }, RUHT_QUER: Ort = { x: 584, y: 330 }, RUHT_HOCH: Ort = { x: 420, y: 440 };
const SOCKE = 'M-23 2H23V62C23 70 30 76 40 82C54 90 50 112 32 112H4C-14 112 -23 100 -23 84Z';

const Hof = memo(function Hof({ hoch }: { hoch: boolean }): ReactNode {
  const leinen = hoch ? LEINEN_HOCH.map((y) => `M-900 ${y - 34}Q360 ${y + 26} 1620 ${y - 34}`).join('') : 'M-900 40Q360 100 1620 40M-900 176Q360 244 1620 176';
  return (
    <>
      <Wand farbe="#bcd6d8" linie="#a8c7ca" />
      <path d="M-900 330Q-200 296 360 326T1620 318V1060H-900Z" transform={hoch ? 'translate(0 56)' : undefined} fill={FARBE.blattgruen} {...STRICH} />
      <Pappe d="M560 -8q14 -28 44 -20q22 -26 52 -4q34 -4 34 26q-4 20 -34 18H584q-30 0 -24 -20Z" farbe={FARBE.creme} schatten={3} />
      <Pappe d="M-34 66q14 -24 40 -16q20 -22 44 -2q26 0 24 22q-4 14 -26 14H-10q-28 0 -24 -18Z" farbe={FARBE.creme} schatten={3} />
      <path d={leinen} fill="none" stroke={FARBE.tinte} strokeWidth="6" />
      <path d={leinen} fill="none" stroke={FARBE.creme} strokeWidth="2.4" />
      {!hoch && <><Band x={-30} y={62} dreh={-14} lang={46} /><Band x={748} y={62} dreh={14} lang={46} /></>}
    </>
  );
});

const Korb = memo(function Korb(): ReactNode {
  return <><Pappe d="M612 288H712L700 352H624Z" farbe="#d6a868" /><path d="M618 306H708M621 324H704M640 290L646 350M662 290V350M684 290L678 350" fill="none" stroke="#a97b43" strokeWidth="4" /><path d="M606 278H718V294H606Z" fill="#c99a5f" {...STRICH} /></>;
});

const Stoff = ({ id, muster }: { id: string; muster: Muster }): ReactNode => {
  const hell = { fill: 'none', stroke: FARBE.creme, strokeWidth: 6 } as const;
  if (muster === 'streifen') return <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse"><path d="M8 0V16" {...hell} /></pattern>;
  if (muster === 'ringel') return <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse"><path d="M0 9H18" {...hell} strokeWidth="7" /></pattern>;
  if (muster === 'punkte') return <pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="5" fill={FARBE.creme} /><circle cx="17" cy="17" r="5" fill={FARBE.creme} /></pattern>;
  if (muster === 'karo') return <pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 0H11V11H0ZM11 11H22V22H11Z" fill={FARBE.creme} /></pattern>;
  return <pattern id={id} width="30" height="30" patternUnits="userSpaceOnUse"><path d="M15 3L18.4 11L27 11.6L20.4 17L22.6 25.6L15 21L7.4 25.6L9.6 17L3 11.6L11.6 11Z" fill={FARBE.creme} /></pattern>;
};

export function Socken({ aufgabe, unterwegs, gesperrt, fertig, hoch, vormachen, melde }: Spielteil<Extract<SpielSicht, { art: 'socken' }>>): ReactNode {
  const PLATZ = hoch ? HOCH : QUER, KORB = hoch ? KORB_HOCH : KORB_QUER, RUHT = hoch ? RUHT_HOCH : RUHT_QUER;
  const nr = useId().replace(/\W/g, '');
  const hand = useRef<SVGGElement>(null), ring = useRef<SVGGElement>(null), handOrt = useRef<Ort>(RUHT), tippt = useRef<{ wo: Ort; um: number } | null>(null);
  const [gewaehlt, waehle] = useState<number | null>(null);
  const [falsch, setzeFalsch] = useState<readonly number[]>([]);
  const lage = aufgabe && sockenVoraus(aufgabe, unterwegs);
  const mitte = (i: number): Ort => ({ x: PLATZ[i]!.x, y: PLATZ[i]!.y + 58 });

  // Vorgemacht wird mit dem ersten Paar, das da hängt.
  const paar = ((): [number, number] | null => {
    if (!vormachen || !lage) return null;
    for (let a = 0; a < lage.socken.length; a++) for (let b = a + 1; b < lage.socken.length; b++) {
      if (lage.weg[a] || lage.weg[b]) continue;
      if (lage.socken[a]!.farbe === lage.socken[b]!.farbe && lage.socken[a]!.muster === lage.socken[b]!.muster) return [a, b];
    }
    return null;
  })();

  useBilder((t) => {
    const h = handOrt.current, letzter = tippt.current;
    let ziel = RUHT, druck = false;
    if (letzter && t - letzter.um < 0.45) { ziel = letzter.wo; druck = t - letzter.um < 0.16; } else if (paar) {
      const a = mitte(paar[0]), b = mitte(paar[1]), v = t % 2.8;
      ziel = entlang([[0, RUHT], [0.6, a], [1, a], [1.5, b], [1.9, b], [2.5, RUHT]], v);
      druck = (v > 0.65 && v < 0.95) || (v > 1.55 && v < 1.85);
    }
    const k = letzter && t - letzter.um < 0.45 ? 0.55 : 0.2;
    handOrt.current = { x: h.x + (ziel.x - h.x) * k, y: h.y + (ziel.y - h.y) * k };
    setze(hand.current, handOrt.current, druck ? ' scale(0.94)' : ''); setze(ring.current, handOrt.current);
    if (ring.current) ring.current.style.opacity = paar && druck ? '1' : '0';
  });

  const tipptAn = (o: Ort): void => {
    tippt.current = { wo: o, um: jetzt() };
    if (!lage || gesperrt) return;
    const i = PLATZ.findIndex((_, j) => { const m = mitte(j); return !lage.weg[j] && Math.abs(o.x - m.x) <= NAH.x && Math.abs(o.y - m.y) <= NAH.y; });
    if (i < 0) return;
    if (gewaehlt === null || lage.weg[gewaehlt]) { waehle(i); return; }
    waehle(null);
    if (gewaehlt === i) return;
    const zug = { spiel: 'socken', a: gewaehlt, b: i } as const;
    if (melde(zug, spielZug(lage, zug, 0), mitte(i)) === 'fehler') setzeFalsch([gewaehlt, i]);
  };

  return (
    <Buehne finger={{ runter: tipptAn }} zeiger={{ ab: mitte(0), halte: PLATZ.map((_, i) => mitte(i)).filter((_, i) => !lage?.weg[i]) }}>
      <Hof hoch={hoch} />
      {lage && lage.socken.map((s, i) => {
        const weg = lage.weg[i]!, p = PLATZ[i]!, id = `stoff${nr}${i}`, an = gewaehlt === i && !weg;
        return (
          <g key={i} className="skm-socke" data-weg={weg || undefined} data-an={an || undefined} style={{ transform: weg ? `translate(${KORB.x}px, ${KORB.y - 24}px) scale(0.42)` : `translate(${p.x}px, ${p.y}px)` }}>
            <g className={gesperrt && falsch.includes(i) ? 'skm-nein' : 'skm-weht'} style={{ animationDelay: `${i * -0.37}s` }}>
              <defs><Stoff id={id} muster={s.muster} /></defs>
              <path d={SOCKE} fill={FARBE.tinte} opacity="0.2" transform="translate(4 6)" />
              {an && <path d={SOCKE} fill="none" stroke="#fff6cf" strokeWidth="17" strokeLinejoin="round" />}
              <path d={SOCKE} fill={SPIELFARBE[s.farbe]} /><path d={SOCKE} fill={`url(#${id})`} /><path d={SOCKE} fill="none" {...STRICH} strokeWidth={an ? 5 : 3.4} />
              <path d="M-25 0H25V15H-25Z" fill={FARBE.creme} {...STRICH} />
              {fertig && !weg && <g><circle cx="-8" cy="38" r="8" fill={FARBE.creme} {...STRICH} /><circle cx="12" cy="38" r="8" fill={FARBE.creme} {...STRICH} /><circle cx="-6" cy="40" r="3" fill={FARBE.tinte} /><circle cx="14" cy="40" r="3" fill={FARBE.tinte} /><path d="M-6 58Q2 51 10 58" fill="none" stroke={FARBE.creme} strokeWidth="9" strokeLinecap="round" /><path d="M-6 58Q2 51 10 58" fill="none" {...STRICH} /></g>}
              {!weg && <path d="M-7 -14H7L5 10H-5Z" fill={FARBE.senf} {...STRICH} strokeWidth="2.6" />}
            </g>
          </g>
        );
      })}
      <g transform={hoch ? `translate(${KORB.x - KORB_QUER.x} ${KORB.y - KORB_QUER.y})` : undefined}><Korb /></g>
      {!hoch && <Zeigertasten x={34} y={326} />}
      <Druckring ref={ring} />
      <Hand ref={hand} griff="zeigt" dreh={-24} s={0.84} />
    </Buehne>
  );
}

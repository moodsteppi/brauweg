/**
 * Den Sternring stellen: Um ihn kreisen drei Sterne, und er hat drei Marken. Der Finger dreht ihn mit, und losgelassen wird, wenn jede Marke auf ihrem Stern steht. Gedreht wird am Ring in der Welt; auf der Karte
 * geht es auch, dort schiebt man nach links und rechts. Sitzt es, werden die Sterne grün. Hat ein Alien das Summen gehört, erscheint daran ein Ohr.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { daneben, kurzum, MARKENTREFFER, sternwinkel } from '@brauweg/schuhkarton-kern/jagd/knack/marken';
import { KNACK } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { fuehle } from '../../oberflaeche/fuehlbar';
import { useBilder } from '../minispiele/Buehne';
import { EIGENER_RING, ringmitte } from '../modelle/planet/ringblick';
import { Horchbild } from '../oberflaeche/Bilder';
import { RAND, Svg, type Aufgabe, type Bildprops, type Hand, type Spielteil, type Tisch } from './teil';

const Z = KNACK.marken, r3 = (v: number): number => Math.round(v * 1000) / 1000;
/** So lange (s) bleiben das Ohr und der Satz stehen. */
const MERKT = 1.8;
/** Wer nur antippt, hat nicht gezielt: Erst nach so viel Drehung (Bogenmaß) oder so langem Halten (s) zählt das Loslassen. */
const GEZIELT = { dreht: 0.06, haelt: 0.3 } as const;
/** Auf der Karte: So viele Einheiten sind ein Bogenmaß. Mit Pfeilen oder Stick dreht er so schnell (Bogenmaß je Sekunde). */
const JE_BOGEN = 62, PFEILTEMPO = 2.6;
/** Der Ring auf dem Bildschirm ist so viel größer als der in der Welt: Die Sterne sind noch darin. Mindestens so groß (px) ist sein Halbmesser. */
const UM_DEN_RING = 1.6, MINDESTENS = 96;

interface Ringhand extends Hand { fasse(w: number): void; fuehre(w: number): void; lass(): void }
function ringhand(tisch: Tisch<Aufgabe<'marken'>>): Ringhand {
  let wo = 0, hielt: { ab: number; weit: number } | null = null;
  const dreh = (um: number): void => { EIGENER_RING.winkel = kurzum(EIGENER_RING.winkel + um); if (hielt) hielt.weit += Math.abs(um); };
  const setz = (): void => { if (tisch.frei()) tisch.tu({ spiel: 'marken', winkel: r3(EIGENER_RING.winkel), um: tisch.zeit() }); };
  const fasse = (w: number): void => { wo = w; hielt = { ab: tisch.zeit(), weit: 0 }; };
  const fuehre = (w: number): void => { const d = kurzum(w - wo); wo = w; dreh(d); };
  const lass = (): void => { const h = hielt; hielt = null; if (h && (h.weit >= GEZIELT.dreht || tisch.zeit() - h.ab >= GEZIELT.haelt)) setz(); };
  let karte: number | null = null;
  return {
    fasse, fuehre, lass,
    runter([x]) { karte = x; hielt = { ab: tisch.zeit(), weit: 0 }; },
    zieht([x]) { if (karte !== null) dreh((x - karte) / JE_BOGEN); karte = x; },
    hoch() { if (karte === null) return; karte = null; lass(); },
    taste(was) { if (was === 'druck') setz(); },
    bild(dt) { const { x } = tisch.pfeile(); if (x !== 0) dreh(x * PFEILTEMPO * dt); },
  };
}

/** Die runde Fläche über dem Ring. Nur sie nimmt den Finger an: Daneben läuft man wie immer weg. */
function Ring({ tisch, hand }: Bildprops<Aufgabe<'marken'>, Ringhand>): ReactNode {
  const flaeche = useRef<HTMLDivElement>(null), rahmen = useRef<HTMLDivElement>(null), ohr = useRef<HTMLSpanElement>(null), [mass, setMass] = useState({ b: 390, h: 844 }), finger = useRef<number | null>(null), gespuert = useRef<number | null>(null);
  useLayoutEffect(() => {
    const miss = (): void => { const { clientWidth: b, clientHeight: h } = flaeche.current!; if (b > 0 && h > 0) setMass({ b, h }); };
    miss();
    window.addEventListener('resize', miss);
    return () => window.removeEventListener('resize', miss);
  }, []);
  // Geht er weg, dreht hier niemand mehr: Sonst kreisten die Sterne für immer um die Scheibe.
  useEffect(() => () => { EIGENER_RING.sterne = null; EIGENER_RING.sitzt = false; EIGENER_RING.summtUm = null; }, []);
  useBilder(() => {
    const { aufgabe: a } = tisch.bild(), zeit = tisch.zeit();
    EIGENER_RING.sterne = sternwinkel(a, zeit);
    EIGENER_RING.sitzt = daneben(a, EIGENER_RING.winkel, zeit) <= Z.genau;
    EIGENER_RING.summtUm = a.summtUm;
    rahmen.current!.dataset.lage = a.treffer === 0 && a.summtUm === null && finger.current === null ? 'wartet' : 'ruht';
    ohr.current!.hidden = a.gehoertUm === null || zeit - a.gehoertUm > MERKT;
    if (a.summtUm !== null && a.summtUm !== gespuert.current && zeit - a.summtUm < MERKT) fuehle('warnung');
    gespuert.current = a.summtUm;
  });
  const m = ringmitte(mass.b / mass.h), gross = Math.max(MINDESTENS, m.r * mass.h * UM_DEN_RING);
  const wohin = (e: PointerEvent): number => { const k = rahmen.current!.getBoundingClientRect(); return Math.atan2(e.clientX - k.left - k.width / 2, k.top + k.height / 2 - e.clientY); };
  const lass = (e: PointerEvent, zaehlt: boolean): void => { if (finger.current !== e.pointerId) return; finger.current = null; if (zaehlt) hand.lass(); };
  return (
    <div ref={flaeche} className="skk-welt">
      <div ref={rahmen} className="skk-ring skk-sternring" data-lage="wartet" style={{ left: m.x * mass.b - gross, top: m.y * mass.h - gross, width: 2 * gross, height: 2 * gross }}
        onPointerDown={(e) => { if (e.button > 0 || finger.current !== null) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ } hand.fasse(wohin(e)); }}
        onPointerMove={(e) => { if (finger.current === e.pointerId) hand.fuehre(wohin(e)); }} onPointerUp={(e) => lass(e, true)} onPointerCancel={(e) => lass(e, false)} onLostPointerCapture={(e) => lass(e, false)} onContextMenu={(e) => e.preventDefault()}>
        <svg viewBox="-100 -100 200 200" aria-hidden="true">
          <g className="skk-ringhand" transform="scale(0.72)"><path d="M-31 -54A62 62 0 0 1 54 -31" fill="none" stroke={FARBE.tinte} strokeWidth="15" strokeLinecap="round" /><path d="M-31 -54A62 62 0 0 1 54 -31" fill="none" stroke={FARBE.terrakotta} strokeWidth="9" strokeLinecap="round" /><path d="M40 -32L66 -8L70 -42Z" fill={FARBE.terrakotta} stroke={FARBE.tinte} strokeWidth="4" strokeLinejoin="round" /></g>
        </svg>
        <span ref={ohr} className="skk-ohr" hidden><Horchbild /></span>
      </div>
    </div>
  );
}

const STERN = 'M0 -24L7 -8L24 -7L11 4L15 21L0 12L-15 21L-11 4L-24 -7L-7 -8Z';
export const marken: Spielteil<Aufgabe<'marken'>, Ringhand> = {
  zieht: true,
  taste: 'pfeile',
  satz: ({ summtUm }, zeit) => (summtUm !== null && zeit - summtUm < MERKT ? 'fehler.marken' : null),
  hand: ringhand,
  Welt: Ring,
  Bild: ({ aufgabe }) => (
    <Svg>
      <rect x="4" y="14" width="352" height="112" rx="30" fill={FARBE.creme} {...RAND} />
      {Array.from({ length: MARKENTREFFER }, (_, i) => <path key={i} d={STERN} transform={`translate(${116 + i * 64} 70) scale(1.15)`} fill={i < aufgabe.treffer ? FARBE.senf : 'none'} {...RAND} />)}
      <path d="M58 46L34 70L58 94M302 46L326 70L302 94" fill="none" {...RAND} strokeWidth={9} />
    </Svg>
  ),
};

/**
 * Was alle kurzen Spiele der Menschen gemeinsam haben: der Vertrag zwischen Karte und Spiel und die Teile, die mehrfach vorkommen.
 *
 * Jedes Spiel liegt in einer eigenen Datei und besteht aus einer Hand (was Finger und Tasten bewirken) und einem Bild. Beide sehen die
 * Aufgabe durch den Tisch: so, wie sie in diesem Augenblick ist, mit allem, was noch zum Server unterwegs ist. Gezeichnet wird im Feld
 * KNACKFELD (360 x 140), Orte aus dem Kern stimmen darin eins zu eins. React zeichnet, was sich in Stufen ändert; was sich fließend
 * bewegt, schreibt das Bild selbst in jedem Bild an seine Stelle (useBilder).
 */
import type { ReactNode } from 'react';

import type { KnackArt, KnackZug, Knackaufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';

import { FARBE } from '../../farben';
import { useGeraet } from '../eingabe/geraet';
import { Padzeichen, tastenname } from '../oberflaeche/Zeichen';
import type { Knackbild, Regung, Sammelzug } from './knackbuch';

export type Aufgabe<S extends KnackArt> = Extract<Knackaufgabe, { art: S }>;

export interface Tisch<A extends Knackaufgabe = Knackaufgabe> {
  /** Wie es jetzt steht; nur zum Lesen. */
  bild(): Knackbild<A>;
  zeit(): number;
  /** Zählt ein Zug jetzt? */
  frei(): boolean;
  /** Ein Zug, sofort hinaus. */
  tu(zug: KnackZug): Regung;
  /** Ein Stück Weg, das mit anderen zusammen hinausgeht. */
  sammle(zug: Sammelzug): Regung;
  /** Was noch wartet, geht jetzt hinaus. */
  leere(): void;
  /** Wohin Pfeiltasten (je Richtung -1, 0 oder 1; von zwei entgegengesetzten gilt die spätere) oder der Stick zeigen, der auch nur ein wenig. */
  pfeile(): { x: number; y: number };
  /** Leertaste oder A liegt noch. */
  druck(): boolean;
}
export type Taste = 'druck' | 'links' | 'rechts' | 'hoch' | 'runter' | number;
export interface Hand {
  /** Ein Finger setzt auf, oder er liegt von eben noch da. */
  runter?(ort: Stelle, maus: boolean): void;
  zieht?(ort: Stelle): void;
  hoch?(): void;
  /** Das Mausrad über der Karte, in Rasten; nach oben ist mehr als 0. */
  rad?(ort: Stelle, rasten: number): void;
  /** Einmal je Druck. */
  taste?(taste: Taste): void;
  /** In jedem Bild: Was liegt, wirkt weiter. `dt` in Sekunden. */
  bild?(dt: number): void;
}
export interface Bildprops<A extends Knackaufgabe, H extends Hand = Hand> { aufgabe: A; gesperrt: boolean; tisch: Tisch<A>; hand: H }
export interface Spielteil<A extends Knackaufgabe, H extends Hand = Hand> {
  /** Der Finger bleibt liegen und gehört dem Spiel. Bei den anderen wird aus einem Zug wieder Laufen. */
  zieht: boolean;
  /** Welche Tasten es sind. `wahl`: Pfeile suchen aus, der Druck nimmt es; am PC geht es auch mit den Ziffern, die auf den Sachen stehen. */
  taste: 'leer' | 'pfeile' | 'wahl';
  /** Ein anderer Satz als am Anfang, wenn sich mitten im Spiel ändert, was zu tun ist: sein Schlüssel in den Texten. */
  satz?(aufgabe: A, zeit: number): string | null;
  hand(tisch: Tisch<A>): H;
  Bild(p: Bildprops<A, H>): ReactNode;
  /** Was davon nicht auf der Karte liegt, sondern über dem ganzen Spiel, dort, wo in der Welt die Sache steht. */
  Welt?(p: Bildprops<A, H>): ReactNode;
}

export const GRUEN = '#6fae4e', DUNKELGRUEN = '#2f6123', SAND = '#d8c49b', EISEN = '#b9c2c6', ROT = '#a83a1c';
export const RAND = { stroke: FARBE.tinte, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;
export const FELD = `0 0 ${KNACKFELD.b} ${KNACKFELD.h}`;

const zwischen = (v: number, bis: number): number => Math.round(Math.min(bis, Math.max(0, v)) * 10) / 10;
/** Auf die Karte geholt und gerundet, wie es hinausgeht: So rechnen Gerät und Server mit demselben Punkt. */
export const aufKarte = ([x, y]: Stelle): Stelle => [zwischen(x, KNACKFELD.b), zwischen(y, KNACKFELD.h)];

export const Svg = ({ children }: { children: ReactNode }): ReactNode => <svg className="skk-bild" viewBox={FELD} aria-hidden="true">{children}</svg>;

/** Der Ring um das Runde, das die Tasten gerade meinen; zu sehen, sobald darüber `data-wahl` steht. */
export const Wahlring = ({ r }: { r: number }): ReactNode => <g className="skk-wahlring" fill="none"><circle r={r} stroke={FARBE.tinte} strokeWidth="9" /><circle r={r} stroke="#ffd84d" strokeWidth="5" /></g>;

/** Ein Vorhängeschloss; der Bügel springt mit `auf` hoch. */
export const Schlossbild = ({ x, y, s, auf }: { x: number; y: number; s: number; auf: boolean }): ReactNode => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <g className="skk-buegel" data-auf={auf || undefined}>
      <path d="M-15 2V-14a15 15 0 0 1 30 0V2" fill="none" stroke={FARBE.tinte} strokeWidth="13" />
      <path d="M-15 2V-14a15 15 0 0 1 30 0V2" fill="none" stroke={EISEN} strokeWidth="6" />
    </g>
    <rect x="-25" y="-2" width="50" height="40" rx="8" fill={FARBE.senf} {...RAND} />
    <path d="M0 12a5 5 0 0 1 3 9l2 8H-5l2-8a5 5 0 0 1 3-9Z" fill={FARBE.tinte} />
  </g>
);

/** Womit man hier spielt, über dem Rand der Karte; mit dem Finger steht dort nichts. */
export function Spieltasten({ art }: { art: 'leer' | 'pfeile' | 'wahl' }): ReactNode {
  const geraet = useGeraet();
  if (geraet === 'pad') return <kbd data-pad aria-hidden="true">{art !== 'leer' && <Padzeichen an="stickLinks" />}{art !== 'pfeile' && <Padzeichen an="ja" />}</kbd>;
  return geraet === 'tasten' && art !== 'wahl' ? <kbd aria-hidden="true">{tastenname(art)}</kbd> : null;
}

/** Der Rahmen um das, was Pfeile oder Stick gerade meinen. */
export const Wahlrahmen = ({ halter, x, y, breit, hoch, rund }: { halter: (g: SVGGElement | null) => void; x: number; y: number; breit: number; hoch: number; rund: number }): ReactNode => (
  <g ref={halter} visibility="hidden" fill="none">
    {([[FARBE.tinte, 11], ['#ffd84d', 6]] as const).map(([farbe, dick]) => <rect key={dick} x={x} y={y} width={breit} height={hoch} rx={rund} stroke={farbe} strokeWidth={dick} />)}
  </g>
);
/** Merkt sich, was Pfeile oder Stick meinen: der nächste Ort in dieser Richtung. Vor dem ersten Druck ist nichts gewählt. */
export class Auswahl {
  nr: number | null = null;
  /** `orte`: null, was es nicht mehr gibt. */
  schiebe(t: Taste, orte: readonly (Stelle | null)[]): void {
    const p = ({ links: [-1, 0], rechts: [1, 0], hoch: [0, -1], runter: [0, 1] } as const)[t as 'links'];
    if (!p) return;
    const von = this.nr === null ? null : orte[this.nr] ?? null;
    if (!von) { this.erste(orte); return; }
    let best = Infinity;
    orte.forEach((o, i) => {
      if (!o || i === this.nr) return;
      const vor = (o[0] - von[0]) * p[0] + (o[1] - von[1]) * p[1], quer = Math.abs((o[0] - von[0]) * p[1]) + Math.abs((o[1] - von[1]) * p[0]), w = vor + 2 * quer;
      if (vor > 2 && w < best) { best = w; this.nr = i; }
    });
  }
  /** Der linke oberste. */
  erste(orte: readonly (Stelle | null)[]): void {
    this.nr = orte.reduce<number | null>((b, o, i) => (o && (b === null || o[0] + o[1] < orte[b]![0] + orte[b]![1]) ? i : b), null);
  }
}

/** Die Zifferntaste dazu, nur mit der Tastatur zu sehen. */
export const Ziffer = ({ x, y, n }: { x: number; y: number; n: number }): ReactNode => useGeraet() !== 'tasten' ? null : (
  <g className="skk-ziffer" transform={`translate(${x} ${y})`}>
    <rect x="-9" y="-10" width="18" height="20" rx="5" fill={FARBE.tinte} stroke={FARBE.creme} strokeWidth="1.5" />
    <text y="5" textAnchor="middle" fill={FARBE.creme}>{n}</text>
  </g>
);

/** Hier ist man angestoßen. */
export const ZACKEN = 'M0 -19L5 -8L16 -12L10 -2L20 5L8 7L9 19L0 10L-9 19L-8 7L-20 5L-10 -2L-16 -12L-5 -8Z';
export const HAKEN = 'M-8 1L-2 7L9 -7';

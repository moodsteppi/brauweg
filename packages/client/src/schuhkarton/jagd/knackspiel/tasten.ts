/** Tasten und Controller auf der Karte zum Knacken: Leertaste oder A, Pfeile oder linker Stick, dazu am PC die Ziffern. */
import { useLayoutEffect, useRef, useState } from 'react';

import { FENSTER } from '../eingabe/navigation';
import { empfangePad, RANG } from '../eingabe/padquelle';
import { kreuzVon, NULL, type Ausschlag, type Kreuz } from '../eingabe/padwerte';
import type { Taste } from './teil';

const PFEILE: Record<string, readonly [taste: Taste, x: number, y: number]> = { ArrowLeft: ['links', -1, 0], ArrowRight: ['rechts', 1, 0], ArrowUp: ['hoch', 0, -1], ArrowDown: ['runter', 0, 1] };
/** Bricht das Knacken ab. */
const ABBRECHEN = 'KeyQ';
/** Was diese Taste auf der Karte bedeutet; undefined: nichts, sie gehört jemand anderem. */
function tasteFuer(code: string): Taste | undefined {
  if (code === 'Space' || code === 'KeyE') return 'druck';
  const ziffer = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  return ziffer ? Number(ziffer[1]) : PFEILE[code]?.[0];
}

/**
 * Tasten auf der Karte. Sie hört vor allen anderen zu und gibt nichts davon weiter: Dieselben Pfeile laufen sonst los und brächen das
 * Knacken ab, die Leertaste spränge, und eine Ziffer täte, was sie in der Anzeige tut. Liefert die Pfeile, die gerade liegen. Beim Controller
 * gehört der linke Stick der Karte, umsehen kann man sich weiter mit dem rechten.
 */
export function useTasten(taste: (t: Taste) => void, lass: () => void, abbrechen?: () => void): Pfeile {
  const [{ unten, liegt }] = useState(() => { const unten = new Set<string>(), liegt: Pfeile = { unten, stick: NULL, druck: false }; return { unten, liegt }; }), neu = useRef({ taste, lass, abbrechen });
  useLayoutEffect(() => { neu.current = { taste, lass, abbrechen }; });
  // Schon mit dem ersten Bild der Karte, nicht erst danach.
  useLayoutEffect(() => {
    const runter = (e: KeyboardEvent): void => {
      const ab = e.code === ABBRECHEN && neu.current.abbrechen, was = tasteFuer(e.code);
      if ((was === undefined && !ab) || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest(FENSTER))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (ab) { ab(); return; }
      if (was === undefined) return;
      if (PFEILE[e.code]) unten.add(e.code);
      if (was === 'druck') liegt.druck = true;
      neu.current.taste(was);
    };
    const hoch = (e: KeyboardEvent): void => { unten.delete(e.code); if (tasteFuer(e.code) === 'druck') liegt.druck = false; };
    // Wer das Fenster wechselt, lässt Taste und Finger woanders los.
    const weg = (): void => { unten.clear(); liegt.druck = false; neu.current.lass(); };
    let zeigt: Kreuz | null = null;
    const abPad = empfangePad({
      rang: RANG.kleinesSpiel, blickFrei: true, lass() { zeigt = null; liegt.stick = NULL; liegt.druck = false; neu.current.lass(); },
      bild(p) {
        const k = kreuzVon(p);
        // Das Steuerkreuz schiebt so weit wie ein ganz ausgelenkter Stick.
        liegt.stick = p.links === NULL && k ? KREUZ[k] : p.links;
        // Wer mit demselben Druck die Karte geöffnet hat, drückt hier noch nicht.
        if (p.neu.has('ja') || p.neu.has('rt')) liegt.druck = true; else if (!p.unten.has('ja') && !p.unten.has('rt')) liegt.druck = false;
        if (p.neu.has('nein')) { neu.current.abbrechen?.(); return; }
        if (k && k !== zeigt) neu.current.taste(k);
        zeigt = k;
        if (p.neu.has('ja') || p.neu.has('rt')) neu.current.taste('druck');
      },
    });
    window.addEventListener('keydown', runter, true); window.addEventListener('keyup', hoch, true); window.addEventListener('blur', weg);
    return () => { abPad(); liegt.stick = NULL; liegt.druck = false; window.removeEventListener('keydown', runter, true); window.removeEventListener('keyup', hoch, true); window.removeEventListener('blur', weg); };
  }, [unten, liegt]);
  return liegt;
}
export interface Pfeile { readonly unten: Set<string>; /** Der linke Stick oder das Steuerkreuz, Länge höchstens 1. */ stick: Ausschlag; /** Leertaste oder A liegt noch. */ druck: boolean }
const KREUZ: Readonly<Record<Kreuz, Ausschlag>> = { links: { x: -1, y: 0 }, rechts: { x: 1, y: 0 }, hoch: { x: 0, y: -1 }, runter: { x: 0, y: 1 } };
export function pfeile({ unten, stick }: Omit<Pfeile, 'druck'>): { x: number; y: number } {
  if (stick.x || stick.y) return stick;
  let x = 0, y = 0;
  // In der Reihenfolge, in der sie gedrückt wurden: Beim schnellen Wechsel liegt die alte oft noch.
  for (const code of unten) { const [, dx, dy] = PFEILE[code]!; if (dx) x = dx; if (dy) y = dy; }
  return { x, y };
}

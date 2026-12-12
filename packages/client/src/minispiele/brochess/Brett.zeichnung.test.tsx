import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Brett } from './Brett';
import stil from './BroChess.module.css';
import type { BroChessSicht, BroChessZug } from './sicht';

/*
 * Das Brett mit der rechten Maustaste: Feld faerben, Pfeil ziehen, abraeumen.
 * Die Regeln der Zeichnung selbst prueft zeichnung.test.ts — hier geht es
 * darum, dass die Zeiger am Brett richtig ankommen und dass dabei kein Zug an
 * den Server geht.
 *
 * jsdom misst nichts: Jedes Element hat die Groesse 0, und das Brett faende
 * unter keinem Punkt ein Feld. Darum bekommt es hier feste 800 × 800 Pixel,
 * ein Feld ist also 100 breit, und Weiss sitzt unten (a8 links oben).
 */

const SEITE = 800;
const ZUEGE: BroChessZug[] = [
  { type: 'zug', von: 'e2', nach: 'e3' },
  { type: 'zug', von: 'e2', nach: 'e4' },
];

function sicht(): BroChessSicht {
  const brett = Array.from({ length: 64 }, () => '');
  brett[12] = 'P'; // e2
  return {
    zuschauer: false,
    fen: 'probe',
    brett,
    amZug: 'w',
    meineFarbe: 'w',
    weissSitz: 0,
    schach: false,
    letzterZug: null,
    ende: null,
    verlauf: [],
    uhr: null,
    geschlagen: { w: [], b: [] },
    vorsprung: 0,
    vorab: {},
    secretDame: null,
    dreiSchach: null,
    chess960: null,
    huegel: null,
    nebel: null,
  };
}

/** Mitte eines Feldes in Pixeln, von Weiss aus gesehen. */
function mitte(feld: string): { clientX: number; clientY: number } {
  const linie = 'abcdefgh'.indexOf(feld[0]!);
  const reihe = Number(feld[1]);
  return { clientX: linie * 100 + 50, clientY: (8 - reihe) * 100 + 50 };
}

function aufbau(): { brett: HTMLElement; onZug: ReturnType<typeof vi.fn>; feld: (name: string) => HTMLElement } {
  const onZug = vi.fn();
  const { container } = render(<Brett sicht={sicht()} zuege={ZUEGE} onZug={onZug} />);
  const brett = container.querySelector<HTMLElement>('[role="group"]')!;
  return { brett, onZug, feld: (name) => brett.querySelector<HTMLElement>(`[data-feld="${name}"]`)! };
}

/** Rechtsklick auf `von`, ziehen nach `nach`, loslassen — `von === nach` ist ein Klick aufs Feld. */
function rechts(brett: HTMLElement, von: string, nach: string, tasten: Partial<PointerEventInit> = {}): void {
  fireEvent.pointerDown(brett, { pointerId: 1, button: 2, buttons: 2, ...mitte(von), ...tasten });
  if (nach !== von) fireEvent.pointerMove(brett, { pointerId: 1, buttons: 2, ...mitte(nach) });
  fireEvent.pointerUp(brett, { pointerId: 1, button: 2, ...mitte(nach) });
}

const pfeile = (brett: HTMLElement): string[] =>
  [...brett.querySelectorAll('[data-pfeil]')].map((p) => `${p.getAttribute('data-pfeil')}:${p.getAttribute('data-farbe')}`);

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, SEITE, SEITE));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('BroChess: Zeichnen mit der rechten Maustaste', () => {
  it('faerbt ein Feld rot und nimmt die Farbe beim zweiten Klick wieder weg', () => {
    const { brett, feld, onZug } = aufbau();
    rechts(brett, 'd5', 'd5');
    expect(feld('d5').className).toContain(stil.markiert_rot);
    rechts(brett, 'd5', 'd5');
    expect(feld('d5').className).not.toContain(stil.markiert_rot);
    expect(onZug).not.toHaveBeenCalled();
  });

  it('waehlt die Farbe ueber Shift, Strg und Alt', () => {
    const { brett, feld } = aufbau();
    rechts(brett, 'a1', 'a1', { shiftKey: true });
    rechts(brett, 'b1', 'b1', { ctrlKey: true });
    rechts(brett, 'c1', 'c1', { altKey: true });
    expect(feld('a1').className).toContain(stil.markiert_gruen);
    expect(feld('b1').className).toContain(stil.markiert_orange);
    expect(feld('c1').className).toContain(stil.markiert_blau);
  });

  it('malt beim Ziehen einen Pfeil und nimmt ihn mit derselben Geste wieder weg', () => {
    const { brett, onZug } = aufbau();
    rechts(brett, 'g1', 'f3');
    expect(pfeile(brett)).toEqual(['g1f3:orange']);
    rechts(brett, 'e2', 'e4', { shiftKey: true });
    expect(pfeile(brett)).toEqual(['g1f3:orange', 'e2e4:gruen']);
    rechts(brett, 'g1', 'f3');
    expect(pfeile(brett)).toEqual(['e2e4:gruen']);
    // Ein Pfeil entlang eines legalen Zugs ist trotzdem kein Zug.
    expect(onZug).not.toHaveBeenCalled();
  });

  it('zeigt den Pfeil schon waehrend des Ziehens und verwirft ihn neben dem Brett', () => {
    const { brett } = aufbau();
    fireEvent.pointerDown(brett, { pointerId: 1, button: 2, buttons: 2, ...mitte('a1') });
    fireEvent.pointerMove(brett, { pointerId: 1, buttons: 2, ...mitte('a4') });
    expect(pfeile(brett)).toEqual(['a1a4:orange']);
    fireEvent.pointerUp(brett, { pointerId: 1, button: 2, clientX: SEITE + 40, clientY: 40 });
    expect(pfeile(brett)).toEqual([]);
  });

  it('raeumt mit einem Linksklick alles ab', () => {
    const { brett, feld } = aufbau();
    rechts(brett, 'd5', 'd5');
    rechts(brett, 'g1', 'f3');
    fireEvent.pointerDown(brett, { pointerId: 2, button: 0, buttons: 1, ...mitte('h8') });
    fireEvent.pointerUp(brett, { pointerId: 2, button: 0, ...mitte('h8') });
    expect(feld('d5').className).not.toContain(stil.markiert_rot);
    expect(pfeile(brett)).toEqual([]);
  });

  it('unterdrueckt das Menue des Browsers auf dem Brett', () => {
    const { brett } = aufbau();
    // fireEvent meldet false, wenn jemand preventDefault gerufen hat.
    expect(fireEvent.contextMenu(brett)).toBe(false);
  });

  it('bricht das Ziehen einer Figur ab, wenn die rechte Taste dazukommt', () => {
    const { brett, onZug } = aufbau();
    fireEvent.pointerDown(brett, { pointerId: 1, button: 0, buttons: 1, ...mitte('e2') });
    fireEvent.pointerMove(brett, { pointerId: 1, buttons: 1, clientX: 450, clientY: 500 });
    // Rechte Taste dazu: Der Browser meldet das als Bewegung mit buttons = 3.
    fireEvent.pointerMove(brett, { pointerId: 1, buttons: 3, ...mitte('e4') });
    fireEvent.pointerUp(brett, { pointerId: 1, button: 0, ...mitte('e4') });
    expect(onZug).not.toHaveBeenCalled();
  });

  it('zieht weiterhin mit der linken Taste', () => {
    const { brett, onZug } = aufbau();
    fireEvent.pointerDown(brett, { pointerId: 1, button: 0, buttons: 1, ...mitte('e2') });
    fireEvent.pointerMove(brett, { pointerId: 1, buttons: 1, ...mitte('e4') });
    fireEvent.pointerUp(brett, { pointerId: 1, button: 0, ...mitte('e4') });
    expect(onZug).toHaveBeenCalledWith({ type: 'zug', von: 'e2', nach: 'e4' });
  });
});

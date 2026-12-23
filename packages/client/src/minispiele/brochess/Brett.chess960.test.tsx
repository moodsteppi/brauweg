import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Brett } from './Brett';
import stil from './BroChess.module.css';
import type { BroChessSicht, BroChessZug } from './sicht';

/*
 * Der goldene Rochade-Ring und das Abschicken ohne Vorwegnahme gehoeren nur
 * zur Chess960-Rochade. Vorab-Ziele liegen in jedem Modus auch auf eigenen
 * Figuren (Zurueckschlagen vormerken) — die zeigen den Schlag-Ring.
 */

function sicht(figuren: Record<string, string>, teil: Partial<BroChessSicht>): BroChessSicht {
  const brett = Array.from({ length: 64 }, () => '');
  for (const [feld, figur] of Object.entries(figuren)) {
    brett[(Number(feld[1]) - 1) * 8 + 'abcdefgh'.indexOf(feld[0]!)] = figur;
  }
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
    ...teil,
  };
}

function aufbau(s: BroChessSicht, zuege: BroChessZug[] = []) {
  const onZug = vi.fn();
  const { container } = render(<Brett sicht={s} zuege={zuege} onZug={onZug} />);
  const feld = (name: string): HTMLElement => container.querySelector<HTMLElement>(`[data-feld="${name}"]`)!;
  // Klick ohne Zeiger (detail 0) ist der Tastaturweg des Bretts.
  return { onZug, feld, tippe: (name: string) => fireEvent.click(feld(name), { detail: 0 }) };
}

const FIGUREN = { g1: 'K', h1: 'R', g2: 'P', f1: 'B' };
const VORAB = { g1: ['h1', 'g2'], f1: ['g2'] };

afterEach(cleanup);

describe('BroChess: Ring auf eigenen Figuren', () => {
  it('zeigt im normalen Schach bei Vorab-Zielen den Schlag-Ring, auch König auf Turm', () => {
    const { feld, tippe } = aufbau(sicht(FIGUREN, { amZug: 'b', vorab: VORAB }));
    tippe('g1');
    for (const ziel of ['h1', 'g2']) {
      expect(feld(ziel).classList).toContain(stil.zielSchlag);
      expect(feld(ziel).classList).not.toContain(stil.zielRochade);
    }
  });

  it('zeigt im Chess960 den Rochade-Ring nur für König auf eigenen Turm', () => {
    const { feld, tippe } = aufbau(sicht(FIGUREN, { amZug: 'b', vorab: VORAB, chess960: { nummer: 100 } }));
    tippe('g1');
    expect(feld('h1').classList).toContain(stil.zielRochade);
    expect(feld('g2').classList).toContain(stil.zielSchlag);
    tippe('f1');
    expect(feld('g2').classList).toContain(stil.zielSchlag);
  });
});

describe('BroChess: Abschicken auf ein Feld mit eigener Figur', () => {
  const zug: BroChessZug = { type: 'zug', von: 'g1', nach: 'h1' };

  it('nimmt die Chess960-Rochade nicht vorweg', () => {
    const { feld, tippe, onZug } = aufbau(sicht(FIGUREN, { chess960: { nummer: 100 } }), [zug]);
    tippe('g1');
    tippe('h1');
    expect(onZug).toHaveBeenCalledWith(zug);
    expect(feld('g1').textContent).toContain('♚');
    expect(feld('h1').textContent).toContain('♜');
  });

  it('nimmt ohne Chess960 jeden Zug vorweg', () => {
    const { feld, tippe, onZug } = aufbau(sicht(FIGUREN, {}), [zug]);
    tippe('g1');
    tippe('h1');
    expect(onZug).toHaveBeenCalledWith(zug);
    expect(feld('g1').textContent).not.toContain('♚');
    expect(feld('h1').textContent).toContain('♚');
  });
});

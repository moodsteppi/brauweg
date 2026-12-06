import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { Card, SkatRoundView } from '../protocol';
import { skatTippText } from './SkatTipp';

/*
 * Der Satz am Skat-Uebungstisch (SkatTipp.tsx) — aus der Sicht gelesen: Ob man
 * bedienen muss, steht in der Zahl der erlaubten Karten, der Reizwert in der
 * Reizhilfe des Servers.
 */

const karte = (id: number): Card => ({ id, suit: 'H', rank: '7' });
const hand = [karte(1), karte(2), karte(3), karte(4)];

const BASIS = {
  seat: 0,
  phase: 'stich',
  isMyTurn: true,
  declarer: 1,
  hand,
  legal: hand,
  trick: [],
  reiz: { wert: 18, gebot: 18, amZug: 0, rolle: 'hoerer', stufen: [18] },
  reizHilfe: [
    { spiel: 'C', grundwert: 12, spitzen: 1, mit: false, maxWert: 24 },
    { spiel: 'H', grundwert: 10, spitzen: 2, mit: true, maxWert: 30 },
    { spiel: 'grand', grundwert: 24, spitzen: 1, mit: false, maxWert: 48 },
    { spiel: 'null', grundwert: 0, spitzen: 0, mit: false, maxWert: 23 },
  ],
} as unknown as SkatRoundView;

const text = (aenderung: Partial<SkatRoundView>, meinSitz = 0): string =>
  render(<>{skatTippText({ ...BASIS, ...aenderung }, meinSitz)}</>).container.textContent ?? '';

describe('skatTippText', () => {
  it('beim Reizen: der hoechste Farbspielwert aus der Reizhilfe, nicht der Grand', () => {
    const satz = text({ phase: 'reizen' });
    expect(satz).toContain('30');
    expect(satz).not.toContain('48');
    expect(satz).toContain('„Weg"');
  });

  it('beim Reizen der anderen: nur zusehen', () => {
    expect(text({ phase: 'reizen', reiz: { ...BASIS.reiz, amZug: 2 } })).toContain('Die anderen reizen');
  });

  it('weniger erlaubte Karten als auf der Hand: bedienen', () => {
    const trick = [{ seat: 1, card: karte(9) }] as unknown as SkatRoundView['trick'];
    expect(text({ trick, legal: hand.slice(0, 2) })).toContain('Bedienen');
  });

  it('als Alleinspieler beim Ausspielen: Trumpf ziehen', () => {
    expect(text({ declarer: 0 })).toContain('Spiel Trumpf');
  });

  it('als Gegenspieler ohne Bedienpflicht: schmieren', () => {
    const trick = [{ seat: 1, card: karte(9) }] as unknown as SkatRoundView['trick'];
    expect(text({ trick })).toContain('Augen dazu');
  });

  it('im Ramsch: keine Partner, wenig Augen', () => {
    const satz = text({ gameType: { kind: 'ramsch' }, declarer: null });
    expect(satz).toContain('Ramsch');
    expect(satz).not.toContain('Partner');
  });

  it('nach der Abrechnung: kein Tipp', () => {
    expect(text({ phase: 'vorbei' })).toBe('');
  });
});

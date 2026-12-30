import { describe, expect, it } from 'vitest';

import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { plaetze } from './Ergebnis';

type Wo = 'frei' | 'raus' | 'haus' | 'karton';
const reihe = (sieger: 'menschen' | 'alien' | 'unentschieden' | null, lagen: Wo[], entkommen?: unknown): string[] =>
  plaetze({ ergebnis: sieger && { sieger, grund: 'geteilt' }, stand: lagen.map((lage, id) => ({ id, lage, faenge: 0 })), zusatz: entkommen === undefined ? {} : { wertung: { entkommen } } } as unknown as Sicht)
    .map((p) => `${p.platz ?? '-'}:${p.mensch ?? 'alien'}`);

describe('Wer auf welchem Platz steht', () => {
  it('gewinnen die Menschen, ist Erster, wer zuerst draußen war; das Alien steht unten', () => {
    expect(reihe('menschen', ['frei', 'raus', 'frei', 'frei'], [3, 0, 2])).toEqual(['1:3', '2:0', '3:2', '-:1', '-:alien']);
  });
  it('gewinnt das Alien, ist es Erster, danach kommt, wer trotzdem entkam', () => {
    expect(reihe('alien', ['raus', 'frei', 'haus', 'karton'], [1])).toEqual(['1:alien', '2:1', '-:0', '-:2', '-:3']);
    expect(reihe('alien', ['raus', 'raus'], [])).toEqual(['1:alien', '-:0', '-:1']);
  });
  it('auch bei Gleichstand gibt es jeden Platz nur einmal: oben das Alien, dahinter die Entkommenen', () => {
    expect(reihe('unentschieden', ['raus', 'frei', 'frei', 'raus'], [2, 1])).toEqual(['1:alien', '2:2', '3:1', '-:0', '-:3']);
  });
  it('ohne Ergebnis hat niemand einen Platz', () => {
    expect(reihe(null, ['frei', 'haus'], [0])).toEqual(['-:0', '-:1', '-:alien']);
  });
  it('fehlt die Reihenfolge oder jemand darin, fehlt trotzdem keiner', () => {
    expect(reihe('menschen', ['frei', 'frei', 'raus'])).toEqual(['1:0', '2:1', '-:2', '-:alien']);
    expect(reihe('menschen', ['frei', 'frei', 'frei'], ['x', 2, null])).toEqual(['1:2', '2:0', '3:1', '-:alien']);
  });
});

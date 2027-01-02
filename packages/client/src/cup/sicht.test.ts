// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CUP_REITER_BIS, cupReiterSichtbar, reiterFolge } from './sicht';

describe('Cup in der unteren Leiste', () => {
  it('ersetzt mit der neuen Startseite BroRemote und lässt es bei fünf Reitern', () => {
    // Tom, 20.12.2026: „Cup ersetzt BroRemote, nur 5 Tabs".
    expect(reiterFolge(true, true)).toEqual(['shop', 'cup', 'spielen', 'blatt', 'clan']);
  });

  it('bringt BroRemote nach dem Cup zurück', () => {
    expect(reiterFolge(false, true)).toEqual(['shop', 'spiele', 'spielen', 'blatt', 'clan']);
  });

  it('nimmt der alten Startseite die Spieleliste nicht weg', () => {
    expect(reiterFolge(true, false)).toEqual(['shop', 'spiele', 'spielen', 'cup', 'blatt', 'clan']);
  });

  it('steht bis einschließlich 11.01.2027 Berliner Zeit', () => {
    expect(cupReiterSichtbar(Date.parse('2027-01-11T23:59:00+01:00'))).toBe(true);
    expect(cupReiterSichtbar(CUP_REITER_BIS)).toBe(false);
  });
});

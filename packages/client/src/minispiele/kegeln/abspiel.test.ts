import { afterEach, describe, expect, it } from 'vitest';
import { setzeSprachwahl } from '../../i18n';
import { ansage, buehnenZeit, istSplit, phaseZu, physikZeit, ZEITLUPE } from './abspiel';

afterEach(() => setzeSprachwahl('de'));

describe('Abspielen eines Wurfs', () => {
  const plan = { start: 1, ankunft: 2.2 };

  it('läuft die Physikzeit stetig und steigend ab, mit Zeitlupe am Einschlag', () => {
    let vorher = -1;
    for (let t = 0; t < 12; t += 0.01) {
      const p = physikZeit(t, plan);
      expect(p).toBeGreaterThanOrEqual(vorher);
      vorher = p;
    }
    // In der Zeitlupe vergeht die Physik langsamer als die Bühne
    const a = buehnenZeit(2.2, plan), b = buehnenZeit(2.3, plan);
    expect((b - a)).toBeCloseTo(0.1 / ZEITLUPE, 5);
  });

  it('kehrt buehnenZeit die physikZeit um', () => {
    for (const p of [0.5, 2.15, 2.25, 2.4, 4]) expect(physikZeit(buehnenZeit(p, plan), plan)).toBeCloseTo(p, 6);
  });

  it('durchläuft alle Phasen in der richtigen Reihenfolge', () => {
    const folge: string[] = [];
    for (let t = 0; t < 14; t += 0.02) {
      const ph = phaseZu(t, plan, 4.5);
      if (folge[folge.length - 1] !== ph) folge.push(ph);
    }
    expect(folge).toEqual(['anlauf', 'rollen', 'einschlag', 'nachlauf', 'staunen', 'abraeumen', 'fertig']);
  });

  it('sagt Strike, Spare, Rinne und Split richtig an', () => {
    expect(ansage(0x3ff, 0x3ff, true, false).art).toBe('strike');
    expect(ansage(0b1100000000, 0b1100000000, false, false).art).toBe('spare');
    expect(ansage(0x3ff, 0, true, true).text).toBe('Rinne …');
    // 7-10-Split: Kegel 1 fällt, 7 und 10 bleiben
    expect(istSplit((1 << 6) | (1 << 9))).toBe(true);
    expect(istSplit((1 << 0) | (1 << 9))).toBe(false);
    expect(istSplit((1 << 6) | (1 << 7))).toBe(false);
    expect(ansage(0x3ff, 0x3ff & ~((1 << 6) | (1 << 9)), true, false).text).toBe('8 · Split!');
  });

  it.each([
    ['de', 'Rinne …', 'Daneben', '1 Kegel', '3 Kegel'],
    ['en', 'Gutter …', 'Missed', '1 pin', '3 pins'],
  ] as const)('sagt den Wurf in der gewählten Sprache an (%s)', (sprache, rinne, daneben, einer, drei) => {
    setzeSprachwahl(sprache);
    expect([
      ansage(0x3ff, 0, true, true).text,
      ansage(0x3ff, 0, true, false).text,
      ansage(0b1111, 0b1, false, false).text,
      ansage(0b1111, 0b111, false, false).text,
    ]).toEqual([rinne, daneben, einer, drei]);
  });
});

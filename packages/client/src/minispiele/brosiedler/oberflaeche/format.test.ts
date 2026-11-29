/**
 * Probe der Zahlen und Zeiten der Brosiedler-Oberfläche, auf Deutsch und
 * Englisch — Tausendertrenner, Vorzeichen, grobe Dauern.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { bilanz, dauer, jeMinute, menge, prozent, taler, vorWann } from './format';
import { MAX_BILDABSTAND, MAX_TAKTE_JE_BILD, Taktgeber } from './taktgeber';
import { tageszeit, wetter } from './stimmung';

describe('Formatierung', () => {
  afterEach(() => setzeSprachwahl('de'));

  it('Taler und Mengen: abgerundet, mit Tausendertrenner', () => {
    setzeSprachwahl('de');
    expect(taler(1234.9)).toBe('1.234');
    expect(taler(-5.2)).toBe('-6');
    expect(menge(3.999999)).toBe('3');
    expect(menge(-2)).toBe('0');
    setzeSprachwahl('en');
    expect(taler(1234.9)).toBe('1,234');
  });

  it('Bilanz mit Vorzeichen, unter 10 mit einer Nachkommastelle', () => {
    setzeSprachwahl('de');
    expect(bilanz(12.4)).toBe('+12');
    expect(bilanz(-0.5)).toBe('−0,5');
    expect(bilanz(6)).toBe('+6');
    expect(bilanz(0.01)).toBe('±0');
    expect(jeMinute(-3.5)).toBe('−3,5/min');
    // Genau an der Rundungsgrenze: nie „+0“ oder „−0“, sondern die gerundete Zahl oder ±0.
    expect(bilanz(0.05)).toBe('+0,1');
    expect(bilanz(-0.05)).toBe('−0,1');
    expect(bilanz(0.049)).toBe('±0');
    expect(bilanz(-0.04)).toBe('±0');
    expect(bilanz(9.96)).toBe('+10');
    expect(bilanz(2.04)).toBe('+2');
    setzeSprachwahl('en');
    expect(bilanz(-0.5)).toBe('−0.5');
  });

  it('Prozent', () => {
    setzeSprachwahl('de');
    expect(prozent(0.456).replace(/\s/g, ' ')).toBe('46 %');
    expect(prozent(2).replace(/\s/g, ' ')).toBe('100 %');
  });

  it('Dauer: so grob wie nötig', () => {
    setzeSprachwahl('de');
    expect(dauer(45)).toBe('45 s');
    expect(dauer(125)).toBe('2 min');
    expect(dauer(3600)).toBe('1 h');
    expect(dauer(3 * 3600 + 7 * 60)).toBe('3 h 7 min');
    expect(dauer(26 * 3600)).toBe('1 T 2 h');
    setzeSprachwahl('en');
    expect(dauer(26 * 3600)).toBe('1 d 2 h');
  });

  it('vorWann', () => {
    setzeSprachwahl('de');
    expect(vorWann(1000, 30_000)).toBe('gerade eben');
    expect(vorWann(0, 2 * 3600 * 1000)).toBe('vor 2 h');
    setzeSprachwahl('en');
    expect(vorWann(0, 5 * 60 * 1000)).toBe('5 min ago');
  });
});

describe('Taktgeber', () => {
  it('teilt Bildzeit in ganze Takte, der Rest bleibt als Anteil', () => {
    const t = new Taktgeber();
    expect(t.bild(0.2)).toBe(0);
    expect(t.bild(0.2)).toBe(0);
    expect(t.anteil).toBeCloseTo(0.4, 5);
    let summe = 0;
    for (let i = 0; i < 60; i++) summe += t.bild(1 / 60);
    expect(summe).toBe(1);
  });

  it('Tempo ×3 rechnet dreimal so viele Takte, Pause keine', () => {
    const t = new Taktgeber();
    t.tempo = 3;
    let summe = 0;
    for (let i = 0; i < 120; i++) summe += t.bild(1 / 60);
    expect(summe).toBe(6);
    t.tempo = 0;
    expect(t.bild(10)).toBe(0);
  });

  it('ein langer Bildabstand zählt nur begrenzt — keine Todesspirale', () => {
    const t = new Taktgeber();
    t.tempo = 3;
    const n = t.bild(30);
    expect(n).toBeLessThanOrEqual(MAX_TAKTE_JE_BILD);
    expect(n).toBe(Math.floor(MAX_BILDABSTAND * 3));
    expect(t.bild(Number.NaN)).toBe(0);
    t.zuruecksetzen();
    expect(t.anteil).toBe(0);
  });
});

describe('Stimmung', () => {
  it('Tageszeit läuft mit dem Takt und bleibt in 0–1', () => {
    expect(tageszeit(0)).toBeGreaterThan(0.25);
    expect(tageszeit(0)).toBeLessThan(0.5);
    for (const tk of [0, 100, 5000, 99999]) {
      expect(tageszeit(tk)).toBeGreaterThanOrEqual(0);
      expect(tageszeit(tk)).toBeLessThan(1);
    }
  });

  it('Die Nacht ist kurz: höchstens ein Sechstel des Tages dunkel, und die Zeit springt nicht', () => {
    let dunkel = 0;
    let vorher = tageszeit(0);
    for (let tk = 1; tk <= 24 * 60; tk++) {
      const t = tageszeit(tk);
      if (t > 0.84 || t < 0.22) dunkel++;
      const schritt = (t - vorher + 1) % 1;
      expect(schritt).toBeLessThan(0.01);
      vorher = t;
    }
    expect(dunkel / (24 * 60)).toBeLessThan(0.17);
    expect(tageszeit(0)).toBeCloseTo(0.32, 5);
  });

  it('Wetter: anfangs klar, danach fest aus Saat und Zeit', () => {
    expect(wetter(10, 7)).toBe('klar');
    expect(wetter(5000, 7)).toBe(wetter(5000, 7));
    const arten = new Set(Array.from({ length: 200 }, (_, i) => wetter(1000 + i * 480, 3)));
    expect(arten.has('klar')).toBe(true);
    expect(arten.size).toBeGreaterThan(2);
  });
});

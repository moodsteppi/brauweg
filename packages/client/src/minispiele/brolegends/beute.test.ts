/**
 * Was Robbe, Yeti und Drache bringen, steht als Satz im Regelwerk und in der Übersicht. Die Zahlen darin müssen aus
 * `BEUTE` im Kern kommen: Bis zum 25.12.2026 standen sie fest im Wörterbuch, und ein nachgestellter Wert hätte das
 * Regelwerk in zwei Sprachen still falsch gemacht.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setzeSprachwahl } from '../../i18n';
import de from '../../i18n/de/brolegends';
import en from '../../i18n/en/brolegends';
import { drachenkraftText, malWort, monsterText } from './karteninfo';
import { BEUTE, STUFE_MAX, type Welt, erzeugeWelt, heldMaxHp, heldSchaden, schade } from './kern/welt';
import type { MonsterTyp } from './kern/karte';

/** `BEUTE` ist nur für den Typprüfer fest; `afterEach` stellt die echten Werte wieder her. */
const echt = structuredClone(BEUTE);
const stelle = (neu: { robbe: { heilung: number }; yeti: { dauer: number; faktor: number }; drache: { anteil: number; hoechstens: number } }): void => {
  Object.assign(BEUTE, structuredClone(neu));
};
const NACHGESTELLT = { robbe: { heilung: 0.25 }, yeti: { dauer: 37.5, faktor: 1.35 }, drache: { anteil: 0.08, hoechstens: 7 } };

const saetze = (): string[] => [monsterText('robbe'), monsterText('yeti'), monsterText('drache'), drachenkraftText(2)];

beforeEach(() => setzeSprachwahl('de'));
afterEach(() => {
  stelle(echt);
  setzeSprachwahl('de');
});

describe('Texte zur Beute der Monster', () => {
  it('stehen Zeichen für Zeichen wie vor den Lücken da', () => {
    expect(saetze()).toEqual([
      'Heilt dich sofort um 15 % deines Lebens.',
      '45 Sekunden lang treffen deine Auto-Angriffe 20 % härter.',
      'Drachenfeuer für dein ganzes Team: je Drache 10 % mehr Schaden und Leben, bis zu dreimal, bis zum Ende.',
      'Je besiegtem Drachen 10 % mehr Schaden und Leben, bis zu dreimal: gerade +20 %.',
    ]);
    setzeSprachwahl('en');
    expect(saetze()).toEqual([
      'Instantly heals you for 15% of your health.',
      'For 45 seconds your auto attacks hit 20% harder.',
      'Dragon Fire for your whole team: 10% more damage and health per dragon, up to three times, until the end.',
      '10% more damage and health per dragon beaten, up to three times: +20% right now.',
    ]);
  });

  it('ziehen mit, wenn der Kern nachgestellt wird', () => {
    stelle(NACHGESTELLT);
    expect(saetze()).toEqual([
      'Heilt dich sofort um 25 % deines Lebens.',
      '37,5 Sekunden lang treffen deine Auto-Angriffe 35 % härter.',
      'Drachenfeuer für dein ganzes Team: je Drache 8 % mehr Schaden und Leben, bis zu 7-mal, bis zum Ende.',
      'Je besiegtem Drachen 8 % mehr Schaden und Leben, bis zu 7-mal: gerade +16 %.',
    ]);
    setzeSprachwahl('en');
    expect(saetze()).toEqual([
      'Instantly heals you for 25% of your health.',
      'For 37.5 seconds your auto attacks hit 35% harder.',
      'Dragon Fire for your whole team: 8% more damage and health per dragon, up to 7 times, until the end.',
      '8% more damage and health per dragon beaten, up to 7 times: +16% right now.',
    ]);
  });

  it('haben in keinem Wörterbuch eine feste Zahl', () => {
    for (const woerter of [de, en] as Record<string, string>[]) {
      for (const key of ['monster.robbe.text', 'monster.yeti.text', 'monster.drache.text', 'drachenkraft.text']) {
        expect(woerter[`brolegends.${key}`], key).not.toMatch(/\d|dreimal|three times/);
      }
    }
  });

  it('schreiben kleine Anzahlen als Wort', () => {
    expect([1, 2, 3, 4, 5, 6].map(malWort)).toEqual(['einmal', 'zweimal', 'dreimal', 'viermal', 'fünfmal', '6-mal']);
  });
});

describe('Der Kern rechnet mit denselben Werten', () => {
  /** Ein ausgewachsener Pinguin: Die Erfahrung fürs Monster hebt dann keine Stufe mehr und ändert kein Leben. */
  function duell(): Welt {
    const w = erzeugeWelt(7, [{ name: 'Anna', figur: 'basis', bot: false }, { name: 'Bert', figur: 'basis', bot: false }]);
    for (const h of w.helden) {
      h.stufe = STUFE_MAX;
      h.maxHp = heldMaxHp(h);
      h.hp = h.maxHp;
    }
    return w;
  }
  const erlege = (w: Welt, typ: MonsterTyp): void => {
    const m = w.monster.find((x) => x.typ === typ)!;
    m.tot = false;
    m.hp = m.maxHp;
    schade(w, m, 99999, w.helden[0]!.id);
  };

  it.each([['wie ausgeliefert', echt], ['nachgestellt', NACHGESTELLT]])('%s', (_, werte) => {
    stelle(werte);
    const w = duell();
    const h = w.helden[0]!;
    const schadenVorher = heldSchaden(h);
    const lebenVorher = h.maxHp;

    h.hp = 100;
    erlege(w, 'robbe');
    expect(h.hp).toBeCloseTo(100 + lebenVorher * werte.robbe.heilung, 5);

    erlege(w, 'yeti');
    expect(h.yetiUhr).toBe(werte.yeti.dauer);
    expect(heldSchaden(h)).toBeCloseTo(schadenVorher * werte.yeti.faktor, 5);
    h.yetiUhr = 0;

    for (let i = 0; i < werte.drache.hoechstens + 2; i++) erlege(w, 'drache');
    expect(h.drache).toBe(werte.drache.hoechstens);
    const faktor = 1 + werte.drache.anteil * werte.drache.hoechstens;
    expect(heldSchaden(h)).toBeCloseTo(schadenVorher * faktor, 5);
    // Leben ist gerundet.
    expect(Math.abs(h.maxHp - lebenVorher * faktor)).toBeLessThanOrEqual(1);
  });
});

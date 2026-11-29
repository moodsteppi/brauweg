// @vitest-environment node
/**
 * Brosiedler-Oberfläche: Ursachen und Sprünge (29.11.2026) — wer ein
 * Problem sieht, soll auch sehen, wo es behoben wird.
 */
import { describe, expect, it } from 'vitest';

import { empfohleneInsel, hinweisSprung, hinweisZiel } from './hinweise';
import { geplanteBelegung } from './routenentwurf';
import { behebe, dienstGebaeude, erzeugerVon } from './spruenge';

describe('Sprünge zur Ursache', () => {
  it('findet zu Ware und Dienst das liefernde Gebäude', () => {
    expect(erzeugerVon('bretter')).toBe('saegewerk');
    expect(erzeugerVon('most')).toBe('mosterei');
    expect(erzeugerVon('fisch')).toBe('fischer');
    expect(dienstGebaeude('kapelle')).toBe('kapelle');
  });

  it('schlägt je Grund den passenden Weg vor — und nichts Gesperrtes', () => {
    const sicht = { eigen: { freigeschaltet: ['marktplatz', 'mosterei'] } } as never;
    expect(behebe({ art: 'ware', id: 'most', grund: 'kein_markt' }, sicht)).toEqual([{ art: 'bauen', gebaeude: 'marktplatz' }]);
    expect(behebe({ art: 'ware', id: 'most', grund: 'nicht_hergestellt' }, sicht)).toEqual([
      { art: 'bauen', gebaeude: 'mosterei' },
      { art: 'haendler', ware: 'most' },
    ]);
    // Die Brauerei ist hier noch gesperrt: Dann bleibt nur der Händler.
    expect(behebe({ art: 'ware', id: 'bier', grund: 'nicht_hergestellt' }, sicht)).toEqual([{ art: 'haendler', ware: 'bier' }]);
    expect(behebe({ art: 'dienst', id: 'marktplatz', grund: 'keine_strasse' }, sicht)).toEqual([{ art: 'strasse' }]);
    expect(behebe({ art: 'dienst', id: 'kapelle', grund: 'nicht_gebaut' }, sicht)).toEqual([]);
    expect(behebe({ art: 'ware', id: 'fisch', grund: null }, sicht)).toEqual([]);
  });
});

describe('Hinweis zur zweiten Insel', () => {
  const insel = (id: number, besitzer: number, x: number, fruchtbarkeiten: string[]) => ({ id, besitzer, mitteX: x, mitteY: 0, fruchtbarkeiten });

  it('springt in die Inselliste statt in die Bauleiste', () => {
    expect(hinweisSprung('insel')).toBe('inseln');
    expect(hinweisSprung('route')).toBe('schiffe');
    expect(hinweisSprung('markt')).toBeNull();
    expect(hinweisZiel('insel', { ich: 0, gebaeude: [] } as never)).toBeNull();
  });

  it('empfiehlt die nächste freie Insel mit dem, was daheim nicht wächst', () => {
    const s = {
      ich: 0,
      eigen: { heimat: 0 },
      inseln: [
        insel(0, 0, 0, ['obst', 'lehm']),
        insel(1, -1, 10, ['obst']),
        insel(2, -1, 40, ['hopfen', 'obst']),
        insel(3, -1, 20, ['erz']),
        insel(4, 1, 5, ['hopfen']),
      ],
    } as never;
    // Hopfen geht vor Erz, auch wenn die Erzinsel näher liegt; die fremde Insel 4 zählt nicht.
    expect(empfohleneInsel(s)).toEqual({ insel: 2, fehlt: ['hopfen'] });
  });

  it('nimmt die nächste freie, wenn nirgends etwas Neues wächst, und null ohne freie', () => {
    const s = { ich: 0, eigen: { heimat: 0 }, inseln: [insel(0, 0, 0, ['obst']), insel(1, -1, 30, ['obst']), insel(2, -1, 10, [])] } as never;
    expect(empfohleneInsel(s)).toEqual({ insel: 2, fehlt: [] });
    expect(empfohleneInsel({ ich: 0, eigen: { heimat: 0 }, inseln: [insel(0, 0, 0, [])] } as never)).toBeNull();
  });
});

describe('Geplante Belegung des Laderaums', () => {
  it('rechnet wie der Kern: erst entladen, dann bis zur Menge auffüllen', () => {
    const halte = [
      { insel: 0, laden: [{ ware: 'holz', menge: 20 }, { ware: 'bretter', menge: 20 }], entladen: ['wein'] },
      { insel: 1, laden: [{ ware: 'wein', menge: 30 }], entladen: ['holz', 'bretter'] },
    ] as never;
    const b = geplanteBelegung(halte, 80);
    // Am ersten Halt geht der Wein von Halt 2 von Bord, Holz und Bretter kommen drauf.
    expect(b.nachHalt).toEqual([40, 30]);
    expect(b.hoechstens).toBe(40);
    expect(b.gekappt).toBe(false);
  });

  it('meldet, wenn mehr geplant ist, als in den Laderaum passt', () => {
    const halte = [
      { insel: 0, laden: [{ ware: 'holz', menge: 40 }, { ware: 'ziegel', menge: 40 }], entladen: [] },
      { insel: 1, laden: [], entladen: ['holz'] },
    ] as never;
    const b = geplanteBelegung(halte, 60);
    expect(b.hoechstens).toBe(60);
    expect(b.gekappt).toBe(true);
  });
});

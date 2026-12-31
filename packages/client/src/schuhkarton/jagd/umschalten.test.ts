/** Der Wechsel der Güte: nie mehr als ein Stück je Augenblick, und wer vorher geht, lässt nichts zurück. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';

import { Jagdvorrat } from './modelle/vorrat';
import { wechsle } from './umschalten';

let log: string[];
const vorrat = (n: number) => ({ schritt: vi.fn(() => { log.push('bau'); return --n > 0; }), entsorgen: vi.fn() });
const szene = { entsorgen: vi.fn() };
const starte = (n = 3, mehr: Partial<Parameters<typeof wechsle>[0]> = {}) => {
  const v = vorrat(n), danach = vi.fn(() => { log.push('danach'); });
  const ab = wechsle({
    vorrat: v, szene: () => { log.push('szene'); return szene; },
    waerme: function* () { for (let i = 0; i < 2; i++) { log.push('warm'); yield; } },
    tausche: () => { log.push('tausch'); }, danach, ...mehr,
  } as Parameters<typeof wechsle>[0]);
  return { v, ab, danach };
};
beforeEach(() => { vi.useFakeTimers(); log = []; szene.entsorgen.mockClear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Wechsel der Güte', () => {
  it('tut je Augenblick nur ein Stück und tauscht erst, wenn alles steht', () => {
    starte();
    expect(log).toEqual([]);
    const jeSchritt: number[] = [];
    while (vi.getTimerCount() > 0) { const vorher = log.length; vi.advanceTimersToNextTimer(); jeSchritt.push(log.length - vorher); }
    expect(log).toEqual(['bau', 'bau', 'bau', 'szene', 'warm', 'warm', 'tausch', 'danach']);
    // Nur das letzte Modell und die Szene darum fallen zusammen.
    expect(jeSchritt.filter((n) => n > 1)).toEqual([2]);
    expect(szene.entsorgen).not.toHaveBeenCalled();
  });

  it('baut auch den echten Vorrat einzeln, mit freiem Augenblick nach jedem Modell', () => {
    const echt = new Jagdvorrat('niedrig'), schritt = vi.spyOn(echt, 'schritt'), alles = vi.spyOn(echt, 'alles');
    const ab = wechsle({ vorrat: echt, szene: () => szene, waerme: function* () { yield; }, tausche: () => undefined, danach: () => echt.entsorgen() });
    for (let i = 1; i <= 5; i++) { vi.advanceTimersToNextTimer(); expect(schritt).toHaveBeenCalledTimes(i); }
    vi.runAllTimers();
    // Haus, Tunnel, Rohre, Tropfstadt, Dinge, Flitzer, Spuren, zwei Aliens, Kreatur, Wirkung, Waffen, Ameisen, die Kulissen der Fluchtfilme und jede Figur.
    expect(schritt).toHaveBeenCalledTimes(14 + SKINS.length);
    expect(alles).not.toHaveBeenCalled();
    ab();
  });

  it('verlässt man die Runde vorher, bleibt nichts liegen', () => {
    const frueh = starte();
    vi.advanceTimersByTime(31);
    frueh.ab();
    expect(frueh.v.entsorgen).toHaveBeenCalledOnce();

    const spaet = starte(1);
    vi.advanceTimersByTime(61);
    spaet.ab();
    // Der Vorrat gehört jetzt der Szene; die räumt ihn mit weg.
    expect([szene.entsorgen.mock.calls.length, spaet.v.entsorgen.mock.calls.length, vi.getTimerCount()]).toEqual([1, 0, 0]);
    expect(log).not.toContain('tausch');

    log = [];
    const nachher = starte(1);
    while (!log.includes('tausch')) vi.advanceTimersToNextTimer();
    nachher.ab();
    nachher.ab();
    expect(nachher.danach).toHaveBeenCalledOnce();
  });

  it('geht der Bau schief, läuft die alte Szene weiter', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { v, danach } = starte(1, { szene: () => { throw new Error('kein Platz'); } });
    vi.runAllTimers();
    expect([v.entsorgen.mock.calls.length, danach.mock.calls.length, log.includes('tausch')]).toEqual([1, 0, false]);
  });
});

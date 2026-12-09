import { beforeEach, describe, expect, it } from 'vitest';

import { CUP_PUNKTE, CUPS } from '@brauweg/game-kart';

import { POKALE, POKAL_PUNKTE, pokalEintragen, pokalFolge, pokalFrei, pokalStand, sterneGesamt } from './pokal';
import { STRECKEN } from './strecken';

class Ablage {
  private d = new Map<string, string>();
  getItem(k: string): string | null {
    return this.d.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.d.set(k, v);
  }
  removeItem(k: string): void {
    this.d.delete(k);
  }
}

describe('Pokale allein', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = new Ablage();
  });

  it('sind dieselben wie im Modul, mit denselben Punkten, und jede Strecke gibt es', () => {
    expect(Object.fromEntries(POKALE.map((p) => [p.name, [...p.strecken]]))).toEqual(Object.fromEntries(Object.entries(CUPS).map(([k, v]) => [k, [...v]])));
    expect([...POKAL_PUNKTE]).toEqual([...CUP_PUNKTE]);
    for (const p of POKALE) for (const s of p.strecken) expect(STRECKEN[s], s).toBeDefined();
  });

  it('Sterne je Endplatz, das Beste bleibt, die Krone nur für Gold auf Schwer', () => {
    expect(pokalEintragen('bro', 4, 'leicht')).toMatchObject({ sterne: 0, mehr: false, frei: null });
    expect(pokalEintragen('bro', 3, 'leicht')).toMatchObject({ sterne: 1, mehr: true });
    expect(pokalEintragen('bro', 1, 'mittel')).toMatchObject({ sterne: 3, mehr: true, krone: false });
    expect(pokalEintragen('bro', 2, 'schwer')).toMatchObject({ sterne: 2, mehr: false });
    expect(pokalStand('bro')).toEqual({ sterne: 3, krone: false });
    expect(pokalEintragen('bro', 1, 'schwer').krone).toBe(true);
    expect(pokalEintragen('bro', 1, 'schwer').krone).toBe(false);
    expect(pokalStand('bro')).toEqual({ sterne: 3, krone: true });
  });

  it('der nächste Pokal wird mit dem ersten Stern frei, und das wird genau einmal gemeldet', () => {
    expect(pokalFrei('bro')).toBe(true);
    expect(pokalFrei('stern')).toBe(false);
    expect(pokalFrei('gibtsnicht')).toBe(false);
    expect(pokalEintragen('bro', 5, 'gemischt').frei).toBeNull();
    expect(pokalFrei('stern')).toBe(false);
    expect(pokalEintragen('bro', 3, 'gemischt').frei?.name).toBe('stern');
    expect(pokalFrei('stern')).toBe(true);
    expect(pokalEintragen('bro', 1, 'gemischt').frei).toBeNull();
    expect(sterneGesamt()).toBe(3);
  });

  it('Endstand nach Punkten, bei Gleichstand zählt das letzte Rennen', () => {
    expect(pokalFolge([30, 30, 20, 40], [2, 1, 4, 3])).toEqual([3, 1, 0, 2]);
  });
});

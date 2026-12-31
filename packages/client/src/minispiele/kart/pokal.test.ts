import { beforeEach, describe, expect, it } from 'vitest';

import { CUP_PUNKTE, CUPS, ZUFALLSCUP, zufallsStrecken as modul_strecken } from '@brauweg/game-kart';

import { POKALE, POKAL_PUNKTE, pokaleAbgleichen, pokalEintragen, pokalFolge, pokalFrei, pokalStand, setzePokalLeitung, sterneGesamt, ZUFALL_TOPF, zufallsStrecken, zusammenfuehren } from './pokal';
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
  /** Das Konto am Server, wie `/api/kart/pokale` es führt: nur nach oben. */
  let konto: Record<string, { sterne: number; krone: boolean }> = {};
  beforeEach(() => {
    (globalThis as { localStorage?: unknown }).localStorage = new Ablage();
    konto = {};
    setzePokalLeitung({
      holen: async () => ({ pokale: { ...konto } }),
      melden: async (p) => {
        konto = zusammenfuehren(konto, p);
        return { pokale: { ...konto } };
      },
    });
  });

  it('gleicht Gerät und Konto nach oben ab: Konto aufs neue Gerät, Gerät ans Konto', async () => {
    // Am Handy freigefahren: Das neue Gerät kennt nichts, das Konto zwei Sterne im Bro-Cup.
    konto = { bro: { sterne: 2, krone: false } };
    expect(pokalFrei('stern')).toBe(false);
    expect(await pokaleAbgleichen()).toBe(true);
    expect(pokalFrei('stern')).toBe(true);
    // Offline gefahren: Das Gerät hat mehr; der Abgleich meldet es, ohne am Gerät etwas zu ändern.
    pokalEintragen('stern', 1, 'schwer');
    konto = { bro: { sterne: 2, krone: false } };
    expect(await pokaleAbgleichen()).toBe(false);
    expect(konto.stern).toEqual({ sterne: 3, krone: true });
    // Ohne Netz bleibt es beim Gerätestand.
    setzePokalLeitung({ holen: () => Promise.reject(new Error('offline')), melden: () => Promise.reject(new Error('offline')) });
    expect(await pokaleAbgleichen()).toBe(false);
    expect(pokalStand('stern').sterne).toBe(3);
  });

  it('sind dieselben wie im Modul, mit denselben Punkten, und jede Strecke gibt es', () => {
    expect(Object.fromEntries(POKALE.filter((p) => !p.zufall).map((p) => [p.name, [...p.strecken]]))).toEqual(Object.fromEntries(Object.entries(CUPS).map(([k, v]) => [k, [...v]])));
    expect([...POKAL_PUNKTE]).toEqual([...CUP_PUNKTE]);
    for (const p of POKALE) for (const s of p.strecken) expect(STRECKEN[s], s).toBeDefined();
  });

  it('Zufallscup: immer frei, vier verschiedene Strecken aus demselben Topf wie im Modul', () => {
    // Zuerst, wie „Zufall“ vor den Strecken — und außerhalb der Kette: Bro bleibt ohne Stern frei, Stern braucht
    // einen im Bro-Cup, und ein Stern im Zufallscup schaltet nichts frei.
    expect(POKALE[0]?.name).toBe(ZUFALLSCUP);
    expect(pokalFrei(ZUFALLSCUP)).toBe(true);
    expect(pokalFrei('bro')).toBe(true);
    expect(pokalFrei('stern')).toBe(false);
    expect(pokalEintragen(ZUFALLSCUP, 1, 'leicht').frei).toBeNull();
    expect(pokalFrei('stern')).toBe(false);
    // Derselbe Topf wie im Modul: Ziehen dort 200 Saaten, kommen genau diese Strecken vor.
    const modul = new Set<string>();
    for (let saat = 1; saat <= 200; saat += 1) modul_strecken(saat).forEach((x) => modul.add(x));
    expect([...modul].sort()).toEqual([...ZUFALL_TOPF].sort());
    for (let i = 0; i < 50; i += 1) {
      const z = zufallsStrecken();
      expect(z).toHaveLength(4);
      expect(new Set(z).size).toBe(4);
      for (const s of z) expect(STRECKEN[s], s).toBeDefined();
    }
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

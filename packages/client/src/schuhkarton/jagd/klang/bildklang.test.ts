import { describe, expect, it, vi } from 'vitest';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';
import { GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { Bildklang, gangstaerke, klaengeZum, landestaerke } from './bildklang';
import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';

const KUECHE = { ...STATIONEN.rohr, y: 0 }, TROCKEN = { fest: [], nass: false };

describe('Klang aus dem Bild', () => {
  it('Schleichen ist viel leiser als Rennen, und Tempo macht nie leiser', () => {
    const db = (v: number): number => 20 * Math.log10(gangstaerke(v) / gangstaerke(MENSCH.tempo));
    expect(gangstaerke(MENSCH.tempo)).toBe(1);
    expect(db(MENSCH.leise)).toBeLessThan(-9);
    expect(db(0.2)).toBeGreaterThan(-18);
    for (let v = 0; v < 6; v += 0.1) expect(gangstaerke(v + 0.1)).toBeGreaterThanOrEqual(gangstaerke(v));
  });
  it('wer tiefer fällt, landet lauter, aber nie beliebig laut', () => {
    expect([0, 1, 3, 40].map(landestaerke)).toEqual([0.75, 0.95, expect.closeTo(1.35), 1.5]);
  });
  it('derselbe Schritt klingt nach dem Boden, auf dem er landet', () => {
    const fuss = { art: 'fuss', tempo: MENSCH.tempo } as const;
    expect(klaengeZum(fuss, KUECHE, TROCKEN)).toEqual([{ name: 'schritt_stein', staerke: 1 }]);
    expect(klaengeZum(fuss, KUECHE, { fest: [], nass: true })).toEqual([{ name: 'schritt_wasser', staerke: 1 }]);
  });
  it('in Gras, Busch und Heckengang raschelt jeder Schritt dazu, beim Schleichen nicht', () => {
    for (const g of GRUEN) {
      // Im hohlen Baum steht man auf Harz, nicht auf Gras.
      const boden = g.art === 'baumloch' ? 'schritt_stein' : 'schritt_gras', namen = (tempo: number): string[] => klaengeZum({ art: 'fuss', tempo }, { x: g.x, y: 0, z: g.z }, TROCKEN).map((k) => k.name);
      expect(namen(MENSCH.tempo), `${g.art} ${g.nr}`).toEqual([boden, 'versteck_laub']);
      expect(namen(MENSCH.leise), `${g.art} ${g.nr}`).toEqual([boden]);
    }
  });
  it('der Aufprall nach dem Wurf ist Körper und Boden zusammen', () => {
    expect(klaengeZum({ art: 'ruecken', tempo: 0 }, KUECHE, TROCKEN).map((k) => k.name)).toEqual(['aufprall', 'schritt_stein']);
  });
  it('klingt dort, wo die Figur im Bild steht', () => {
    const klinge = vi.fn();
    new Bildklang(klinge).tritt({ art: 'fuss', tempo: 4.8 }, KUECHE, 1.5);
    expect(klinge).toHaveBeenCalledExactlyOnceWith('schritt_stein', { x: KUECHE.x, y: 1.5, z: KUECHE.z }, 1);
  });
  it('Gartentüren klingen einmal je Bewegung, und nicht, wenn das Bild gerade erst dorthin springt', () => {
    const klinge = vi.fn(), b = new Bildklang(klinge), namen = (): string[] => klinge.mock.calls.map(([n]) => n as string);
    b.gartentueren([true, false], false);
    b.gartentueren([true, false], false);
    expect(namen()).toEqual([]);
    b.gartentueren([true, true], false);
    b.gartentueren([true, true], false);
    b.gartentueren([false, true], false);
    expect(namen()).toEqual(['tuer_auf', 'tuer_zu']);
    b.gartentueren([true, false], true);
    expect(namen()).toHaveLength(2);
  });
});

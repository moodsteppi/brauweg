// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import { GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';
import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Laubregung, type Fuesse } from './laub';
import { baueGras, FUESSE } from './modelle/gras';

const DT = 1 / 60;
const steckt = (art: string, tempo: number, mensch = 0): Fuesse => { const g = GRUEN.find((e) => e.art === art)!; return { mensch: mensch as MenschId, x: g.x, y: 0, z: g.z, tempo }; };

describe('Was sich im Grünen regt', () => {
  it('aus Busch und Hecke fliegen Blätter, solange jemand läuft; wer steht oder schleicht, bei dem fliegt nichts, und im Gras auch nicht', () => {
    for (const [art, tempo, fliegt] of [['busch', MENSCH.tempo, true], ['heckengang', MENSCH.tempo * 0.7, true], ['busch', MENSCH.leise, false], ['heckengang', 0, false], ['gras', MENSCH.tempo, false]] as const) {
      const spritzt = vi.fn(), laub = new Laubregung(() => undefined, { spritzt });
      for (let i = 0; i < 60; i++) laub.bild([steckt(art, tempo)], DT);
      if (fliegt) { expect(spritzt.mock.calls.length, art).toBeGreaterThan(2); expect(spritzt.mock.calls.length, art).toBeLessThan(6); } else expect(spritzt, `${art} ${tempo}`).not.toHaveBeenCalled();
    }
  });
  it('das Gras weicht zuerst denen aus, die darin sind', () => {
    const gras = vi.fn(), alle = [...Array.from({ length: FUESSE }, (_, i) => ({ ...steckt('busch', 4, i), x: 50, z: -9 })), steckt('gras', 4, 5)];
    new Laubregung(gras, { spritzt: vi.fn() }).bild(alle, DT);
    expect(gras.mock.calls[0]![0][0]).toBe(alle.at(-1));
  });
});

describe('Das hohe Gras', () => {
  /** Was an der Grafikkarte ankommt. */
  const fuesse = (m: ReturnType<typeof baueGras>): { x: number; y: number; z: number; w: number }[] => { const s = { uniforms: {} as Record<string, { value: never }>, vertexShader: '', fragmentShader: '' }; (m.netz.material as unknown as { onBeforeCompile: (s: unknown) => void }).onBeforeCompile(s); return s.uniforms['uFuesse']!.value; };
  it('steht nur dort, wo der Kern Gras hat, und auf jeder Fläche dicht', () => {
    for (const guete of ['hoch', 'niedrig'] as const) {
      const m = baueGras(guete, false), a = m.netz.instanceMatrix.array, je = new Map<number, number>();
      for (let i = 0; i < m.netz.count; i++) {
        const g = GRUEN.find((e) => e.art === 'gras' && Math.abs(a[i * 16 + 12]! - e.x) <= e.b / 2 && Math.abs(a[i * 16 + 14]! - e.z) <= e.t / 2);
        expect(g, `${a[i * 16 + 12]} ${a[i * 16 + 14]}`).toBeDefined(); je.set(g!.nr, (je.get(g!.nr) ?? 0) + 1);
      }
      for (const g of GRUEN) if (g.art === 'gras' && !g.wild) expect(je.get(g.nr)! / (g.b * g.t), `${g.nr}`).toBeGreaterThan(guete === 'hoch' ? 2.2 : 1.6);
      m.entsorgen();
    }
  });
  it('wackelt um den, der läuft, hört auf, wenn er stehen bleibt, und liegt danach nur noch auseinander', () => {
    const m = baueGras('niedrig', false), f = fuesse(m), lauf = (tempo: number, s: number): void => { for (let t = 0; t < s; t += DT) m.stelle([steckt('gras', tempo)], DT); };
    lauf(MENSCH.tempo * 0.7, 0.6); expect(f[0]!.z).toBeGreaterThan(0.95); expect(f[0]!.w).toBe(1); expect(f[1]!.w).toBe(0);
    lauf(MENSCH.leise, 0.8); expect(f[0]!.z).toBeLessThan(0.02); expect(f[0]!.w).toBe(1);
    m.stelle([], DT); expect([f[0]!.z, f[0]!.w]).toEqual([0, 0]);
    m.entsorgen();
  });
});

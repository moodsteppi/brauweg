/** Das Labyrinth unter dem Riesenbett: Was man dort sieht, hört und beleuchtet, gegen den Grundriss im Kern. */
import { describe, expect, it } from 'vitest';

import { FEST, istFrei, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BETT, BETTARTEN, bettfach, BETTSTUECKE, BETTTUEREN, unterBett } from '@brauweg/schuhkarton-kern/jagd/bett';
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { AM_KABEL, BETTLICHT, LAEMPCHEN } from '../bettlicht';
import { davor, KOERPER, mitFreiblick } from '../freiblick';
import { BETTBAU, istBettwand, KLEINKRAM } from './bett';

const FAECHER = Array.from({ length: BETT.spalten * BETT.reihen }, (_, i) => bettfach(i % BETT.spalten, Math.floor(i / BETT.spalten)));
const namen = (p: { x: number; z: number }, y: number, w: number, weit = 2.8, hoch = 5.2): string[] => davor({ x: p.x - Math.sin(w) * weit, y: y + hoch, z: p.z - Math.cos(w) * weit }, { ...p, y }).map((k) => k.name);

describe('Unter dem Bett', () => {
  it('jede Art von Stück hat ein Gesicht, und das Bett darüber gehört nicht dazu', () => {
    for (const art of BETTARTEN) expect(BETTBAU[art as keyof typeof BETTBAU], art).toBeTypeOf('function');
    expect(BETTARTEN.has('riesenbett')).toBe(false);
  });

  it('wer darunter ist, sieht das Bett nicht mehr, wohin er auch schaut, und es löst sich nie mehr auf als zugleich geht', () => {
    let meist = 0;
    for (const p of FAECHER.filter((q) => istFrei(q.x, 0, q.z, FEST))) for (let w = 0; w < 6.3; w += 0.3) {
      const weg = namen(p, 0, w);
      expect(weg, `${p.x}/${p.z}`).toContain('riesenbett');
      meist = Math.max(meist, weg.length);
    }
    expect(meist).toBeGreaterThan(1); expect(meist).toBeLessThanOrEqual(8);
    // Wer oben liegt, behält es unter den Füßen. Und wer weit weg steht, sieht es ganz.
    expect(namen({ x: 7, z: 5 }, BETT.oben, 0.5)).not.toContain('riesenbett');
    expect(namen({ x: 18, z: 15 }, 0, Math.PI)).not.toContain('riesenbett');
  });

  it('jede Wand fällt für sich allein weg und nimmt keine andere mit', () => {
    const waende = MOEBEL.filter(istBettwand);
    expect(waende.length).toBeGreaterThan(20);
    for (const m of waende) {
      const k = KOERPER.find((q) => q.name === m.id)!;
      expect(k.geist, m.id).toBe(false);
      for (const n of waende) if (n !== m && n.y - n.dicke === 0 && m.y - m.dicke === 0) expect(n.x > k.x0 && n.x < k.x1 && n.z > k.z0 && n.z < k.z1, `${m.id} nimmt ${n.id} mit`).toBe(false);
    }
  });

  it('dunkel ist es genau dort, wo die Regel jemanden unter dem Bett sieht', () => {
    const m = /h < ([\d.-]+) && h > ([\d.-]+) && o\.x > ([\d.-]+) && o\.x < ([\d.-]+) && o\.y > ([\d.-]+) && o\.y < ([\d.-]+)/.exec(BETTLICHT)!, [hoch, tief, x0, x1, z0, z1] = m.slice(1).map(Number) as [number, number, number, number, number, number];
    for (let x = -0.35; x < 14; x += 0.37) for (let z = 0.15; z < 13; z += 0.37) for (const y of [0, 1.3, BETT.oben]) expect(y < hoch && y > tief && x > x0 && x < x1 && z > z0 && z < z1, `${x}/${y}/${z}`).toBe(unterBett({ x, y, z }));
    // Das hängt nur an dem, was zum Haus gehört: Hand und Arm des Alien bleiben hell, auch wenn sie hineingreifen.
    expect(mitFreiblick('void main() {}', true)).toContain('freiesBett();');
    expect(mitFreiblick('void main() {}')).not.toContain('freiesBett();');
  });

  it('jedes Lämpchen hängt an einem Gerät oder liegt auf einer Wand, und kein Fach liegt ganz im Dunkeln', () => {
    for (const l of LAEMPCHEN) {
      const an = BETTSTUECKE.filter((s) => Math.abs(l.x - s.x) < s.b / 2 + 0.25 && Math.abs(l.z - s.z) < s.t / 2 + 0.25);
      expect(an.some((s) => (AM_KABEL.includes(l) ? s.y === BETT.innen : s.art === 'geraetewand')), `${l.x}/${l.z}`).toBe(true);
    }
    const { kante, decke, fuss } = BETTTUEREN, tuer = [{ x: bettfach(kante.spalte, 0).x, z: BETT.z1 }, { x: bettfach(decke.spalte, 0).x, z: BETT.z1 }, { x: BETT.x1, z: bettfach(0, fuss.reihe).z }];
    for (const p of FAECHER.filter((q) => istFrei(q.x, 0, q.z, FEST))) expect(LAEMPCHEN.some((l) => Math.hypot(l.x - p.x, l.z - p.z) < l.weit) || tuer.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3), `${p.x}/${p.z}`).toBe(true);
  });

  it('was herumliegt, ist flach oder steckt in einer Ecke, in die niemand passt', () => {
    const { socken, tagebuch, murmel, staubmaeuse } = KLEINKRAM;
    for (const p of [socken, tagebuch]) expect(istFrei(p.x, 0, p.z, FEST)).toBe(true);
    for (const [x, z] of [[murmel.x, murmel.z], ...staubmaeuse] as const) {
      expect(unterBett({ x: x!, z: z! })).toBe(true);
      expect(istFrei(x!, 0, z!, FEST), `${x}/${z}`).toBe(false);
      expect(BETTSTUECKE.some((s) => Math.abs(x! - s.x) < s.b / 2 && Math.abs(z! - s.z) < s.t / 2), `${x}/${z} steckt in einer Wand`).toBe(false);
    }
    expect(MENSCH.radius).toBeGreaterThan(murmel.r);
  });
});

/** Wann man etwas spürt: mit dem Bild und nicht mit der Leitung, und nur, was dieses Gerät ohnehin zeigt. */
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { EreignisInhalt, EreignisSicht, MenschId, Punkt3, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const gespuert = vi.hoisted(() => [] as { rang: number; pulse: { ms: number; kraft: number }[] }[]);
vi.mock('../../oberflaeche/fuehlbar', () => ({ spuere: (g: never) => { gespuert.push(g); return true; } }));
import { VERSATZ } from '../../abgleich';
import { GEISTERT } from '../klang/zuordnung';
import { GLAESER, GLASPLATZ } from '../modelle/glaslage';
import { verbindeGefuehl } from './anschluss';

let zeit = 0, ereignis: (e: EreignisSicht) => void, schritt: (ort: Punkt3, staerke: number) => void, klinge: (name: string, ort: Punkt3, staerke?: number) => void, weg: () => void, sicht: Sicht;
function verbinde(rolle: Rolle, f: (s: Sicht) => void = () => undefined): void {
  const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  r.schritt();
  sicht = structuredClone(r.sichtFuer(rolle === 'alien' ? 0 : 1, r.letztesEreignis));
  f(sicht);
  zeit = 100;
  weg = verbindeGefuehl({
    beiEreignis: (h) => { ereignis = h; return () => { ereignis = () => undefined; }; }, beiAlienschritt: (h) => { schritt = h; return () => { schritt = () => undefined; }; },
    beiKlang: (h) => { klinge = h; return () => { klinge = () => undefined; }; },
    ablauf: { get sicht() { return sicht; }, serverzeit: () => zeit },
  }, rolle, { ohr: () => ({ x: 0, y: 40, z: 0 }) });
}
const melde = (e: EreignisInhalt, um = zeit): void => ereignis({ ...e, um });
const vergeht = (s: number): void => { zeit += s; vi.advanceTimersByTime(s * 1000); };
const ich = (): number => sicht.ich.mensch!, hier = (): Punkt3 => sicht.ich.figur!;
beforeEach(() => { vi.useFakeTimers(); gespuert.length = 0; });
afterEach(() => { weg(); vi.useRealTimers(); });

describe('Menschen', () => {
  it('der Schlag kommt erst, wenn die Faust im Bild unten ist', () => {
    verbinde('mensch');
    melde({ art: 'schlag', ...hier() } as EreignisInhalt);
    vergeht(VERSATZ / 2); expect(gespuert).toHaveLength(0);
    vergeht(VERSATZ); expect(gespuert).toHaveLength(1);
  });
  it('die eigene Landung sofort, die eines anderen gar nicht', () => {
    verbinde('mensch');
    melde({ art: 'landung', mensch: ich(), hoehe: 3, ...hier() } as EreignisInhalt);
    expect(gespuert).toHaveLength(1);
    melde({ art: 'landung', mensch: (ich() + 1) as never, hoehe: 3, ...hier() } as EreignisInhalt);
    vergeht(1); expect(gespuert).toHaveLength(1);
  });
  it('Schritte sind nah stärker als fern, und die vom Spuk zählen nicht', () => {
    verbinde('mensch');
    const { x, z } = hier();
    schritt({ x: x + 2, y: 0, z }, 0.8); schritt({ x: x + 10, y: 0, z }, 0.8); schritt({ x: x + 40, y: 0, z }, 0.8); schritt({ x, y: 0, z }, GEISTERT);
    expect(gespuert).toHaveLength(2);
    expect(gespuert[0]!.pulse[0]!.kraft).toBeGreaterThan(gespuert[1]!.pulse[0]!.kraft);
  });
  it('wer nur noch zuschaut, spürt keine Schritte mehr', () => { verbinde('mensch', (s) => { s.ich.figur = null; }); schritt({ x: 0, y: 0, z: 0 }, 0.8); expect(gespuert).toHaveLength(0); });
  it('die Horchwelle spürt man, wenn sie einen erreicht, und einmal', () => {
    verbinde('mensch');
    const { x, z } = hier();
    sicht.alien.horcht = { x: x + 20, z, seit: zeit } as never;
    vergeht(0.1); expect(gespuert).toHaveLength(0);
    for (let i = 0; i < 60; i++) vergeht(0.1);
    expect(gespuert).toHaveLength(1);
  });
  it('die eigene Sabotage spürt man ganz, die eines anderen nur von nahem; gemeint ist immer die jüngste', () => {
    const weitWeg = { x: 500, y: 0, z: 0 }, streich = (mensch: number, seit: number): Sicht['streiche'][number] => ({ nr: 0, stufe: 'laeuft', seit, mensch }) as never;
    verbinde('mensch', (s) => { s.streiche = [streich(s.ich.mensch! + 1, 1), streich(s.ich.mensch!, 2)]; });
    klinge('auto_kracht', weitWeg); expect(gespuert).toHaveLength(1);
    sicht.streiche.push(streich(ich() + 1, 3)); klinge('auto_kracht', weitWeg); expect(gespuert).toHaveLength(1);
    klinge('auto_kracht', hier()); expect(gespuert).toHaveLength(2); expect(gespuert[1]!.rang).toBeLessThan(gespuert[0]!.rang);
    weg(); klinge('auto_kracht', hier()); expect(gespuert).toHaveLength(2);
  });
  it('im Glas spürt man den eigenen Plumps und den eigenen Deckel, nicht die der anderen und nicht das Klopfen', () => {
    verbinde('mensch', (s) => { s.ich.figur = null; });
    const meins = GLASPLATZ[ich() as MenschId], anderes = GLASPLATZ[((ich() + 1) % GLAESER.length) as MenschId];
    for (const n of ['glas_rein', 'deckel_schraubt', 'glas_klopft']) klinge(n, anderes); expect(gespuert).toHaveLength(0);
    for (const n of ['glas_rein', 'deckel_schraubt', 'glas_klopft']) klinge(n, meins); expect(gespuert).toHaveLength(2);
  });
  it('aus einer neuen Runde kommt nichts von der alten nach', () => {
    verbinde('mensch');
    vergeht(0.05); melde({ art: 'schlag', ...hier() } as EreignisInhalt, zeit + 0.3);
    sicht = { ...sicht, takt: sicht.takt - 1 };
    vergeht(1); expect(gespuert).toHaveLength(0);
  });
});
describe('Alien', () => {
  it('sieht das Neueste und spürt es sofort', () => { verbinde('alien'); melde({ art: 'schlag', x: 0, y: 0, z: 0 } as EreignisInhalt); expect(gespuert).toHaveLength(1); });
  it('die eigenen Schritte brummen nicht mit', () => { verbinde('alien'); schritt?.({ x: 0, y: 0, z: 0 }, 1); expect(gespuert).toHaveLength(0); });
});

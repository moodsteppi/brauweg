import { FEST } from '@brauweg/schuhkarton-kern/jagd/arena';
import { menschSchritt, neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { lauftempo, Nachlauf, type Fingerzeig } from './nachlauf';
import { beiSteuerung, holeSteuerung, setzeSteuerung, vergissSteuerung } from './steuerung';
import { LEISE } from './stick';

/** Ein freies Stück Boden mitten im Haus. */
const HIER = { x: 24, y: 0, z: 20 };
const zeig = (von: Punkt, x: number, z: number): Fingerzeig => ({ boden: { x, z }, weit: Math.hypot(x - von.x, z - von.z) });

/** Lässt die echte Figur laufen, bis `sekunden` um sind. */
function lauf(n: Nachlauf, sekunden: number, finger: (f: Punkt) => Fingerzeig | null = () => null, figur = neueLauffigur(HIER)): typeof figur {
  for (let i = 0; i < sekunden / DT; i++) figur = menschSchritt(figur, { ...n.richtung(figur, finger(figur)), springen: false }, DT, FEST).figur;
  return figur;
}

describe('dem Finger nachlaufen', () => {
  it('nah an der Figur steht sie, dann schleicht sie, und weiter weg rennt sie', () => {
    expect([0, 0.2].map(lauftempo)).toEqual([0, 0]);
    for (const w of [0.3, 0.5, 0.75]) { expect(lauftempo(w)).toBeGreaterThan(0.2); expect(lauftempo(w)).toBeLessThan(LEISE); }
    expect(lauftempo(0.76)).toBeGreaterThan(LEISE);
    expect([1.1, 5, Infinity].map(lauftempo)).toEqual([1, 1, 1]);
  });
  it('sie läuft zum Finger, hält darunter an und steht, sobald er abhebt', () => {
    const n = new Nachlauf(), da = lauf(n, 3, (f) => zeig(f, 26, 20));
    expect(Math.abs(da.x - 26)).toBeLessThan(0.35); expect(da.tempo).toBeLessThan(0.05);
    const unterwegs = lauf(n, 0.4, (f) => zeig(f, 30, 20)); expect(unterwegs.tempo).toBeGreaterThan(2);
    expect(n.richtung(unterwegs, null)).toEqual({ x: 0, z: 0 }); expect(n.ziel).toBeNull();
  });
  it('ein Tipp schickt sie bis dorthin, und dann ist Schluss', () => {
    const n = new Nachlauf(); n.geheZu(zeig(HIER, 27, 20));
    expect(n.richtung(HIER, null).x).toBeCloseTo(1); expect(n.ziel).toMatchObject({ x: 27, z: 20, leise: false });
    expect(Math.abs(lauf(n, 3).x - 27)).toBeLessThan(0.5); expect(n.ziel).toBeNull();
  });
  it('steht etwas im Weg, lässt sie es, statt dagegenzulaufen', () => {
    const n = new Nachlauf(); n.geheZu({ boden: { x: 27, z: 20 }, weit: 3 });
    for (let i = 0; i < 0.6 / DT; i++) n.richtung(HIER, null);
    expect(n.richtung(HIER, null)).toEqual({ x: 0, z: 0 }); expect(n.ziel).toBeNull();
  });
  it('ein Tipp auf sie selbst, ein neuer Finger oder ein Halt beenden den Lauf', () => {
    const n = new Nachlauf(), los = (): void => n.geheZu(zeig(HIER, 27, 20)), steht = (): void => expect(n.richtung(HIER, null)).toEqual({ x: 0, z: 0 });
    los(); n.geheZu(zeig(HIER, 24.1, 20)); steht();
    los(); n.richtung(HIER, zeig(HIER, 22, 20)); steht();
    los(); n.halt(); steht();
  });
  it('mit Umschalt schleicht sie, wie weit der Zeiger auch weg ist', () => {
    const n = new Nachlauf(), r = n.richtung(HIER, zeig(HIER, 30, 20), true);
    expect(r.x).toBeLessThan(LEISE); expect(n.ziel!.leise).toBe(true);
  });
});

describe('gemerkte Steuerung', () => {
  beforeEach(() => { localStorage.clear(); vergissSteuerung(); });
  it('voreingestellt laufen Menschen mit dem Stick, und das Alien führt der Finger', () => {
    expect([holeSteuerung('mensch'), holeSteuerung('alien')]).toEqual(['stick', 'finger']);
    localStorage.setItem('schuhkarton-steuerung-mensch', 'quatsch'); vergissSteuerung(); expect(holeSteuerung('mensch')).toBe('stick');
  });
  it('jede Rolle für sich, auch nach dem Neuladen, und wer zuhört, erfährt nur echte Wechsel', () => {
    const h = vi.fn(), ab = beiSteuerung(h);
    setzeSteuerung('mensch', 'finger'); setzeSteuerung('mensch', 'finger'); expect(h).toHaveBeenCalledTimes(1);
    vergissSteuerung(); expect([holeSteuerung('mensch'), holeSteuerung('alien')]).toEqual(['finger', 'finger']);
    ab(); setzeSteuerung('alien', 'stick'); expect(h).toHaveBeenCalledTimes(1); vergissSteuerung(); expect(holeSteuerung('alien')).toBe('stick');
  });
  it('ohne Ablage gilt sie bis zum Neuladen', () => {
    const wirf = (): never => { throw new Error('gesperrt'); };
    const lies = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(wirf), schreib = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(wirf);
    expect(holeSteuerung('alien')).toBe('finger'); setzeSteuerung('alien', 'stick'); expect(holeSteuerung('alien')).toBe('stick');
    lies.mockRestore(); schreib.mockRestore();
  });
});

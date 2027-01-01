/** Wie die Karte auf die echte Welt schaut und was sie danach wegräumt. Grafikkarte und Modelle sind Stellvertreter, die mitschreiben: Das ganze Haus zu bauen dauert Sekunden, und das prüft schon modelle/haus.test.ts. */
import { Group, Mesh, MeshBasicMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class Zeichner {
  static alle: Zeichner[] = [];
  static kaputt = false;
  readonly domElement = document.createElement('canvas');
  readonly shadowMap = {};
  readonly setSize = vi.fn();
  readonly dispose = vi.fn();
  readonly forceContextLoss = vi.fn();
  /** Je Bild: wo die Ecken des Bodens auf dem Bildschirm landen, und wie viel in der Szene steht. */
  readonly bilder: { kamera: PerspectiveCamera; szene: Scene }[] = [];
  constructor() { if (Zeichner.kaputt) throw new Error('Error creating WebGL context.'); Zeichner.alle.push(this); }
  setPixelRatio(): void {}
  render(szene: Scene, kamera: PerspectiveCamera): void { kamera.updateMatrixWorld(); this.bilder.push({ szene, kamera: kamera.clone() }); }
}
vi.mock('three', async (echt) => ({ ...(await echt<typeof import('three')>()), WebGLRenderer: vi.fn(function () { return new Zeichner(); }) }));

const { haus, dinge } = vi.hoisted(() => ({ haus: vi.fn(), dinge: vi.fn() }));
vi.mock('./modelle/auswahl', () => ({ JAGDMODELLE: { haus, dinge } }));

import { DINGE } from '@brauweg/schuhkarton-kern/jagd/arena';

import { baueKartenwelt, type Weltvorgabe } from './kartenwelt';
import { PLAN } from './oberflaeche/kartendinge';

let bild: (() => void)[] = [];
const zeichne = (): void => { for (const f of bild.splice(0)) f(); };
const halter = (): HTMLElement => { const h = document.createElement('div'); Object.defineProperties(h, { clientWidth: { value: 500 }, clientHeight: { value: 400 } }); return h; };
const vorgabe = (mehr: Partial<Weltvorgabe> = {}): Weltvorgabe => ({ halter: halter(), guete: 'niedrig', plan: PLAN, melde: () => undefined, signal: new AbortController().signal, ...mehr });
/** Ein Modell aus zwei Netzen: eines steht da, das andere ist auf den Boden gemalt. */
const modell = () => { const gruppe = new Group(), steht = new Mesh(undefined, new MeshBasicMaterial()), gemalt = new Mesh(undefined, new MeshBasicMaterial({ transparent: true, depthWrite: false })); gruppe.add(steht, gemalt); return { gruppe, steht, gemalt, ansicht: vi.fn(), stelle: vi.fn(), aktualisieren: vi.fn(), entsorgen: vi.fn() }; };
beforeEach(() => {
  haus.mockReset().mockImplementation(modell); dinge.mockReset().mockImplementation(modell);
  Zeichner.alle = []; Zeichner.kaputt = false; bild = [];
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => bild.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => { bild = []; });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Die echte Welt von oben', () => {
  it('zeigt genau das Stück Boden wie der Plan, zeichnet nur auf Anfrage und räumt am Ende alles weg', async () => {
    const stand: number[] = [], v = vorgabe({ melde: (n) => stand.push(n) }), w = (await baueKartenwelt(v))!, [z] = Zeichner.alle;
    const [h, d] = [haus, dinge].map((m) => m.mock.results[0]!.value as ReturnType<typeof modell>) as [ReturnType<typeof modell>, ReturnType<typeof modell>];
    // Von oben wie das Alien, und jedes Ding steht an seinem Platz.
    expect(h.ansicht.mock.lastCall).toEqual(['alien']);
    expect((d.stelle.mock.lastCall![0] as { dinge: unknown[] }).dinge).toHaveLength(DINGE.length);
    expect([h.gemalt.renderOrder < h.steht.renderOrder, d.gemalt.renderOrder < d.steht.renderOrder]).toEqual([true, true]);
    expect(v.halter.children).toHaveLength(1);
    expect(stand.at(-1)).toBeLessThan(1);
    zeichne();
    expect(z!.bilder).toHaveLength(0);

    for (const a of [{ x: -19, z: -18, b: 106, t: 84.8 }, { x: 20, z: 5, b: 20, t: 16 }]) {
      // Dreimal gefragt, einmal gezeichnet.
      w.zeige({ ...a, x: 0 }); w.zeige({ ...a, x: 1 }); w.zeige(a);
      zeichne();
      const { kamera } = z!.bilder.at(-1)!, wo = (x: number, zz: number): number[] => { const p = new Vector3(x, 0, zz).project(kamera); return [p.x, p.y]; };
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0.25, 0.7]] as const) expect(wo(a.x + x * a.b, a.z + y * a.t)).toEqual([expect.closeTo(x * 2 - 1, 5), expect.closeTo(1 - y * 2, 5)]);
    }
    expect(z!.bilder).toHaveLength(2);
    expect(stand.at(-1)).toBe(1);
    expect(z!.setSize).toHaveBeenCalledTimes(1);
    zeichne();
    expect(z!.bilder).toHaveLength(2);

    w.zeige({ x: 0, z: 0, b: 10, t: 8 });
    w.entsorgen(); w.entsorgen();
    zeichne();
    expect([z!.bilder.length, v.halter.children.length, z!.dispose.mock.calls.length, z!.forceContextLoss.mock.calls.length, ...[h, d].map((m) => m.entsorgen.mock.calls.length)]).toEqual([2, 0, 1, 1, 1, 1]);
  });
  it('geht die Karte zu, während gebaut wird, bleibt nichts übrig', async () => {
    const ab = new AbortController(), v = vorgabe({ signal: ab.signal, melde: () => ab.abort() });
    expect(await baueKartenwelt(v)).toBeNull();
    expect([haus.mock.calls.length, v.halter.children.length, Zeichner.alle[0]!.forceContextLoss.mock.calls.length]).toEqual([0, 0, 1]);
  });
  it('ohne WebGL sagt sie es dem, der sie gerufen hat', async () => {
    Zeichner.kaputt = true;
    await expect(baueKartenwelt(vorgabe())).rejects.toThrow('WebGL');
  });
});

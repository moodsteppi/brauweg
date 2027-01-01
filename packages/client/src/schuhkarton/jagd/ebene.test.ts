// @vitest-environment node
/** Die Garage liegt im Bild tiefer als im Kern: Der Übergang darf nirgends springen, sonst springt jede Figur, die hindurchgeht. */
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { RUTSCHBAHN, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { AUSSENWAND, GARAGE, GARAGENTIEFE, GARAGENTOR, INNEN, TREPPE, TUNNELLUKE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { STADTEINGANG, stadtOrt, TORHOEHE } from '@brauweg/schuhkarton-kern/jagd/stadt';

import { bildhoehe, BODEN_GLSL, bodenhoehe, ebeneVon, insBild, tiefe } from './ebene';
import { anRampe } from './modelle/gangbogen';
import { BRETTERLOCH } from './modelle/garagenwege';

const TOR = (GARAGENTOR.von + GARAGENTOR.bis) / 2;

describe('Höhen im Bild', () => {
  it('im Haus und im Garten ist alles, wie es im Kern ist', () => {
    for (const p of [{ x: 20, z: 20 }, { x: 60, z: 44 }, { x: GARAGE.x0 - 2, z: 52 }, { x: GARAGE.x1 + 2, z: 55 }, { x: 30, z: 60 }]) { expect(tiefe(p)).toBe(0); expect(bildhoehe({ ...p, y: 1.3 })).toBe(1.3); }
  });
  it('in der Garage steht man tiefer, auch auf ihren Möbeln', () => {
    expect(bildhoehe({ ...STATIONEN.motor, y: 0 })).toBe(-GARAGENTIEFE);
    expect(insBild({ x: 47, y: 2, z: 57 })).toEqual({ x: 47, y: 2 - GARAGENTIEFE, z: 57 });
  });
  it('durch das Bretterloch und über die Rutsche geht es ohne Sprung hinunter', () => {
    let vorher = 0;
    for (let z = INNEN.z1 - 0.5; z < GARAGE.z0 + 0.5; z += 0.05) { const y = bildhoehe({ x: BRETTERLOCH.x, y: 0, z }); expect(vorher - y).toBeGreaterThanOrEqual(0); expect(vorher - y).toBeLessThan(0.08); vorher = y; }
    expect(vorher).toBe(-GARAGENTIEFE);
    const bahn = RUTSCHBAHN.map(insBild);
    for (const [i, p] of bahn.entries()) if (i) expect(p.y, `${p.x} ${p.z}`).toBeLessThanOrEqual(bahn[i - 1]!.y + 1e-9);
  });
  it('im Spinnentunnel vom Bad in die Garage geht es erst eben und hinter der Luke gleichmäßig hinab, auch dicht an der Wand', () => {
    for (const z of [VERBINDUNG.z0 + 0.3, 53.4, VERBINDUNG.z1 - 0.3]) {
      const hoehen = Array.from({ length: 200 }, (_, i) => bodenhoehe({ x: VERBINDUNG.x0 - 1 + i * 0.05, z }));
      for (const [i, y] of hoehen.entries()) if (i) { expect(y).toBeLessThanOrEqual(hoehen[i - 1]! + 1e-9); expect(hoehen[i - 1]! - y).toBeLessThan(0.02); }
      expect(hoehen[0]).toBe(0); expect(hoehen.at(-1)).toBe(-GARAGENTIEFE);
    }
    expect(bodenhoehe({ x: TUNNELLUKE.bis, z: 53.4 })).toBe(0);
    expect(BODEN_GLSL).toContain(VERBINDUNG.z0.toFixed(4));
  });
  it('was im Spinnentunnel am Boden liegt, liegt auf der Rampe und nicht halb darin', () => {
    const mitte = { x: 34, z: 53.4 }, hier = (): Matrix4 => new Matrix4().makeRotationY(0.7).setPosition(mitte.x, bodenhoehe(mitte), mitte.z), gekippt = anRampe(hier(), mitte);
    for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0.4, -0.4]] as const) { const p = new Vector3(x, 0, z).applyMatrix4(gekippt); expect(p.y).toBeCloseTo(bodenhoehe(p)); }
    // Was hoch darüber hängt, und alles in den Zimmern, bleibt gerade.
    expect(anRampe(hier(), mitte, 0).elements).toEqual(hier().elements); expect(anRampe(hier(), { x: 30, z: 53.4 }).elements).toEqual(hier().elements);
  });
  it('durch die Tür des Alien geht es eben auf das Podest und dann Stufe um Stufe hinab', () => {
    const hoehen = Array.from({ length: 80 }, (_, i) => bodenhoehe({ x: TOR, z: INNEN.z1 - 0.3 + i * 0.1 }));
    for (const [i, y] of hoehen.entries()) if (i) { expect(y).toBeLessThanOrEqual(hoehen[i - 1]! + 1e-9); expect(hoehen[i - 1]! - y).toBeLessThan(0.31); }
    expect(hoehen[0]).toBe(0); expect(hoehen.at(-1)).toBe(-GARAGENTIEFE);
    expect(bodenhoehe(TREPPE[0]!)).toBeCloseTo(0);
  });
  it('die Leitung in der Wand liegt auf Höhe der Küche und mündet auf dem Boden der Garage', () => {
    expect(bildhoehe({ x: 51.6, y: ROHREBENE, z: INNEN.z1 + 0.3 })).toBe(0);
    expect(bildhoehe({ x: 51.6, y: ROHREBENE, z: GARAGE.z0 })).toBeCloseTo(-GARAGENTIEFE);
  });
  it('im Spinnentunnel springt man so hoch wie überall, auch wo die Rampe schon tief liegt', () => {
    for (const x of [32.5, 34, 35.3]) for (const y of [0.4, 1.2, 2.5]) expect(bildhoehe({ x, y, z: 53.4 }) - bildhoehe({ x, y: 0, z: 53.4 })).toBeCloseTo(y);
  });
  it('nach Tropfstadt geht es eben hinein, und das Pflaster liegt eine Stufe darunter', () => {
    const tor = stadtOrt(0, TORHOEHE, 0.5), markt = stadtOrt(10.9, 0.3, 3);
    expect(Math.hypot(tor.x - STADTEINGANG.x, tor.z - STADTEINGANG.z)).toBeCloseTo(0.5);
    expect([bildhoehe(tor), ebeneVon(tor.y)]).toEqual([expect.closeTo(0), 'stadt']); expect(bildhoehe(markt)).toBeCloseTo(0.3 - TORHOEHE);
  });
  it('die Grafikkarte rechnet mit denselben Zahlen', () => {
    for (const n of [INNEN.z1, GARAGE.x0 - AUSSENWAND, GARAGE.x1 + AUSSENWAND, GARAGENTOR.von, GARAGENTOR.bis, GARAGENTIEFE]) expect(BODEN_GLSL).toContain(n.toFixed(4));
  });
});

/** Der Film durch das Wurmloch: Er sitzt in der Kapsel fest, die Faust trifft den Knopf, niemand steckt im Boden, und der große Planet ist wirklich der aus dem Glaskasten. */
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import { Euler, Matrix4, Mesh, Quaternion, Vector3, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { baueMensch } from '../../../modelle/mensch';
import { KNOPFGRIFF } from '../../../modelle/mensch/fluchthaltungen';
import { HALBMESSER } from '../planet/shader';
import { HUEFTE } from './drehbuch';
import { gekippt, KAPSEL, KNOPF, KUGEL, kugelboden, WURMFILM, WURMSTUDIO, WURMZEITEN as Z } from './wurm';
import { baueWurmkulisse } from './wurmbau';
import { himmelstoff } from './wurmstoffe';

const TAKT = 1 / 60, bilder = (von: number, bis: number): number[] => Array.from({ length: Math.floor((bis - von) / TAKT) }, (_, i) => von + i * TAKT);
const dreh = (p: { gier?: number | undefined; neigt?: number | undefined; rollt?: number | undefined }): Quaternion => new Quaternion().setFromEuler(new Euler(p.neigt ?? 0, p.gier ?? 0, p.rollt ?? 0, 'YXZ'));
/** Ein Punkt an der Figur, von ihren Füßen aus, in den Maßen der Kapsel. */
function inKapsel(t: number, an: Vector3): Vector3 {
  const { figur: f, wurm } = WURMFILM.bild(t), k = wurm!.kapsel!;
  return an.clone().sub(new Vector3(0, HUEFTE, 0)).applyQuaternion(dreh(f!)).add(new Vector3(f!.x - WURMSTUDIO.x, f!.y - WURMSTUDIO.y + HUEFTE, f!.z - WURMSTUDIO.z)).sub(new Vector3(k.x, k.y, k.z)).applyQuaternion(dreh(k).invert());
}

describe('Der Film durch das Wurmloch', () => {
  it('die Winkel der Kapsel sind dieselbe Drehung wie erst kippen, dann um die eigene Achse', () => {
    for (const [kipp, um] of [[0.3, 0.2], [0.98, 0.95], [1.02, 2.5], [0.98, 3.6]] as const) {
      const soll = new Quaternion().setFromRotationMatrix(new Matrix4().makeRotationX(kipp).multiply(new Matrix4().makeRotationY(um)));
      expect(soll.angleTo(dreh(gekippt(kipp, um)))).toBeLessThan(1e-6);
    }
  });
  it('er sitzt darin wie angewachsen, in jeder Lage, und passt hinein', () => {
    const erste = inKapsel(Z.sitzt + 0.01, new Vector3());
    for (const t of bilder(Z.sitzt + 0.01, Z.springt)) {
      expect(inKapsel(t, new Vector3()).distanceTo(erste), `bei ${t.toFixed(2)}`).toBeLessThan(1e-6);
      // Im Sitzen ist der Scheitel rund einen Meter über den Füßen.
      expect(inKapsel(t, new Vector3(0, 1.05, 0)).length()).toBeLessThan(KAPSEL.r);
    }
  });
  it('die Faust landet auf dem Knopf', () => {
    const faust = inKapsel(Z.knopf, new Vector3(KNOPFGRIFF.x, KNOPFGRIFF.y, KNOPFGRIFF.z));
    expect(Math.hypot(faust.x - KNOPF.x, faust.z - KNOPF.z)).toBeLessThan(0.05);
    expect(faust.y - KNOPF.y).toBeGreaterThan(0.05); expect(faust.y - KNOPF.y).toBeLessThan(0.2);
    expect(WURMFILM.bild(Z.knopf).figur!.haltung).toBe('haut_drauf');
    expect([WURMFILM.bild(Z.knopf - 0.1).wurm!.kapsel!.knopf, WURMFILM.bild(Z.knopf).wurm!.kapsel!.knopf]).toEqual([0, 1]);
  });
  it.each([...SKINS])('Figur %i: Die Hand kommt beim Knopf an, auch mit kurzen Armen', (farbe) => {
    const m = baueMensch({ farbe, guete: 'niedrig' }), g = m.gruppe;
    for (let t = Z.zu; t <= Z.knopf + 0.1; t += TAKT) { const f = WURMFILM.bild(t).figur!; m.zustand(f.haltung, f.tempo); m.aktualisieren(TAKT); }
    g.updateMatrixWorld(true);
    let nah = Infinity; const p = new Vector3();
    g.traverse((o) => { if (/^hand[LR]$/.test(o.name)) nah = Math.min(nah, o.getWorldPosition(p).distanceTo(new Vector3(KNOPFGRIFF.x, KNOPFGRIFF.y, KNOPFGRIFF.z))); });
    expect(nah).toBeLessThan(0.05);
    m.entsorgen();
  });
  it('die Kapsel steht auf dem Planeten und nicht darin, und er danach auch', () => {
    for (const t of bilder(Z.landung, Z.dauer)) expect(WURMFILM.bild(t).wurm!.kapsel!.y, `bei ${t.toFixed(2)}`).toBeGreaterThan(KAPSEL.unten - 1e-6);
    expect(WURMFILM.bild(Z.dauer - 0.01).wurm!.kapsel!.y).toBeCloseTo(KAPSEL.unten);
    const f = WURMFILM.bild(Z.steht + 0.01).figur!, x = f.x - WURMSTUDIO.x, z = f.z - WURMSTUDIO.z;
    expect(f.y - WURMSTUDIO.y).toBeCloseTo(kugelboden(x, z)); expect(Math.hypot(x, f.y - WURMSTUDIO.y + KUGEL, z)).toBeCloseTo(KUGEL);
  });
  it('der Sturz geht immer näher heran und endet dicht über dem Boden, nie darin', () => {
    const weit = bilder(Z.faellt, Z.landung).map((t) => { const { x, y, z } = WURMFILM.bild(t).wurm!.auge; return Math.hypot(x, y, z); });
    weit.slice(1).forEach((w, i) => { expect(w).toBeLessThan(weit[i]! + 1e-9); });
    expect(weit[0]).toBeGreaterThan(2.5 * HALBMESSER); expect(weit.at(-1)).toBeLessThan(1.06 * HALBMESSER); expect(weit.at(-1)).toBeGreaterThan(HALBMESSER);
  });
  it('das Alien sieht man erst, wenn die Luke aufgeht', () => {
    for (const t of bilder(0, Z.auf)) expect(WURMFILM.bild(t).wurm!.alien).toBeNull();
    expect(WURMFILM.bild(Z.dauer - 0.01).wurm!.alien!.kommt).toBe(1);
  });
  it('der Himmel rechnet mit den Funktionen des Planeten aus dem Glaskasten, und dessen Hauptprogramm heißt dort anders', () => {
    const { fragmentShader: f, uniforms, defines } = himmelstoff();
    for (const name of ['vec3 weltall(', 'float kugel(', 'vec3 erde(', 'float rausch(']) expect(f).toContain(name);
    // Zwei Hauptprogramme darf es nicht geben, und keine Bedingung bleibt offen: Beides merkt sonst erst die Grafikkarte, und dann ist der Himmel weg.
    expect(f.split('#undef main')[1]!.match(/void main\(\)/g)).toHaveLength(1);
    expect(f.indexOf('#define main')).toBeLessThan(f.indexOf('void main()'));
    expect(f.match(/^\s*#if/gm)?.length ?? 0).toBe(f.match(/^\s*#endif/gm)?.length ?? 0);
    // Festwerte in Großbuchstaben, die der Planet sonst von seinen Scheiben bekommt, müssen auch hier gesetzt sein.
    const fest = new Set([...f.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').matchAll(/<\s*([A-Z][A-Z_]{3,})\b/g)].map((m) => m[1]!));
    for (const name of fest) expect(name in (defines ?? {}) || new RegExp(`const (int|float) ${name}\\b`).test(f), name).toBe(true);
    // Was das geliehene Stück an Werten erwartet, muss auch da sein.
    for (const [, name] of f.matchAll(/uniform \w+ (\w+)/g)) expect(Object.keys(uniforms), name).toContain(name);
  });
  it.each(['hoch', 'niedrig'] as const)('die Kulisse (%s) kostet wenig und zeigt nur, was ins Bild gehört', (guete) => {
    const k = baueWurmkulisse({ guete }), sichtbar = (): number => { let n = 0; k.gruppe.traverseVisible((o) => { if (o instanceof Mesh) n++; }); return n; };
    k.stelle(null, 0); expect(k.gruppe.visible).toBe(false);
    for (const t of [0.5, 1.8, 3, 4.1, 4.7, 6, 7.3, 9.5]) { k.stelle(WURMFILM.bild(t).wurm!, t); expect(sichtbar(), `bei ${t}`).toBeLessThanOrEqual(7); }
    let ecken = 0; k.gruppe.traverse((o) => { if (o instanceof Mesh) { const g = (o as Mesh).geometry; ecken += (g.index?.count ?? g.attributes.position!.count) / 3; } });
    expect(ecken).toBeLessThan(guete === 'hoch' ? 62000 : 38000);
    k.gruppe.traverse((o) => { if (o instanceof Mesh && (o.material as ShaderMaterial).isShaderMaterial) expect(o.frustumCulled).toBe(false); });
    k.entsorgen();
  });
});

/** Die Luftblase gehört zu jeder Figur, ploppt genau einmal auf und lässt draußen nichts zurück. Dazu die Haltungen im Wasser, soweit sie an festen Orten greifen müssen. */
import { InstancedMesh, Matrix4, Vector3, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';

import { baueMensch } from '../../modelle/mensch';
import { FLOSSENGRIFF } from '../../modelle/mensch/wasserhaltungen';
import { BLASE, BLASENMASS, Luftblasen, ploppt } from './luftblase';

const BILD = 1 / 60;
const punkte = (m: ReturnType<typeof baueMensch>): Vector3[] => {
  m.gruppe.updateMatrixWorld(true);
  const netz = m.gruppe.children.find((c) => c.name === 'mensch') as SkinnedMesh, a = netz.geometry.getAttribute('position');
  return Array.from({ length: a.count }, (_, i) => netz.applyBoneTransform(i, new Vector3().fromBufferAttribute(a, i)));
};

describe('Luftblase', () => {
  it.each(SKINS)('Figur %i: Das ganze Gesicht ist darin, und weit um den Kopf herum schlottert sie nicht', (skin) => {
    const m = baueMensch({ farbe: skin, guete: 'niedrig' }), [hoch, vorn, r] = BLASENMASS[skin as SkinId];
    m.zustand('taucht');
    for (let i = 0; i < 40; i++) m.aktualisieren(BILD);
    const { breit, hoch: halb, ort } = m.kopf, mitte = new Vector3(0, hoch, vorn);
    for (const [x, y, z] of [[breit, 0, 0], [0, halb, 0], [0, 0, breit], [0, -halb * 0.9, breit * 0.4]] as const) expect(new Vector3(x, y, z).distanceTo(mitte), `${x} ${y} ${z}`).toBeLessThan(r);
    const zurueck = new Matrix4().copy(ort).invert(), weit = Math.max(...punkte(m).map((p) => p.applyMatrix4(zurueck)).filter((p) => p.y > -halb * 0.5 && Math.abs(p.x) < r).map((p) => p.distanceTo(mitte)));
    expect(r).toBeLessThan(weit + 0.09);
    m.entsorgen();
  });

  it('ploppt auf, steht ruhig und platzt; wer schon drin ist, dem ploppt keine auf', () => {
    const wechsel: boolean[] = [], b = new Luftblasen((_, hinein) => wechsel.push(hinein)), kopf = new Matrix4().makeTranslation(0, 1, 0), [blasen, kugeln] = b.gruppe.children as [InstancedMesh, InstancedMesh];
    const spiele = (sekunden: number, drin: boolean, id = 1): void => { for (let i = 0; i < sekunden / BILD; i++) { b.beginne(BILD); b.setze({ id, skin: 0, figur: new Matrix4(), kopf, drin }); b.fertig(); } };
    spiele(0.2, false); expect([blasen.visible, wechsel.length]).toEqual([false, 0]);
    spiele(3, true); expect([blasen.count, wechsel]).toEqual([1, [true]]);
    expect(kugeln.count).toBeGreaterThan(0);
    spiele(BLASE.platzt + 0.05, false); expect([blasen.visible, wechsel]).toEqual([false, [true, false]]);
    expect(kugeln.count, 'es tropft').toBeGreaterThan(0);
    spiele(BLASE.tropft + 2, false); expect(kugeln.visible, 'und hört auf').toBe(false);
    spiele(0.2, true, 2); expect(wechsel).toHaveLength(2);
    b.entsorgen();
  });
  it('schießt beim Aufploppen über und federt sich ein', () => {
    const l = Array.from({ length: 60 }, (_, i) => ploppt(i * BILD));
    expect(l[0]).toBe(0); expect(Math.max(...l)).toBeGreaterThan(1.1); expect(Math.abs(l.at(-1)! - 1)).toBeLessThan(0.01);
  });
});

describe('Am Fisch', () => {
  it.each(SKINS)('Figur %i: Eine Hand bleibt an der Flosse, geradeaus und in der Kurve', (skin) => {
    const m = baueMensch({ farbe: skin, guete: 'niedrig' }), griff = new Vector3(FLOSSENGRIFF.x, FLOSSENGRIFF.y, FLOSSENGRIFF.z);
    for (const dreht of [0, 1.8, -1.8]) {
      for (let i = 0; i < 90; i++) { m.gruppe.rotation.y += dreht * BILD; m.zustand('haengt_am_fisch', 4.5); m.aktualisieren(BILD); }
      const nah = Math.min(...punkte(m).map((p) => p.distanceTo(griff)));
      expect(nah, `dreht ${dreht}`).toBeLessThan(0.05);
    }
    m.entsorgen();
  });
});

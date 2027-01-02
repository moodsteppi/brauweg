/** Wer am Damm kurbelt, hat beide Hände am Griff. Gemessen wird am fertigen Modell: wo der Griff im Bild ist und wo die Hände der Figur daneben sind. */
import { Mesh, Vector3, type Bone, type Object3D, type SkinnedMesh } from 'three';
import { afterAll, describe, expect, it } from 'vitest';

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { DurchgangSicht, MenschSicht, Sicht, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DAMM, WILDFLUCHTEN } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { baueMensch } from '../../../modelle/mensch';
import { Stoffsatz } from '../../../modelle/stil-haus';
import { Figuren } from '../../figuren';
import type { Ablaufbild } from '../../spielablauf';
import { Wildfluchten, type Dammbild } from './fluchtorte';
import { KURBELFORM, KURBELGROESSE } from './kurbelmass';

const BILD = 1 / 60, { davor } = WILDFLUCHTEN.papierboot, NR = DURCHGAENGE.find((d) => d.art === 'papierboot')!.nr;
/** Näher (m) muss die Hand der Mittellinie des Griffs immer sein. Der Griff selbst ist 4,5 cm dick, von der Mitte gemessen. */
const DARAN = 0.045;
const weg = new Wildfluchten('niedrig', new Stoffsatz('niedrig')), modelle = new Map(SKINS.map((farbe) => [farbe as number, baueMensch({ farbe, guete: 'niedrig' })]));
weg.setze([{ nr: NR, zustand: 'verriegelt', riegel: 3, auf: 2, fortschritt: 0, farbe: 0, drin: true } as unknown as DurchgangSicht]);
let kurbel: Object3D | undefined;
weg.gruppe.traverse((o) => { if (o.name === 'wild-damm-kurbel') kurbel = o; if (o instanceof Mesh && 'skeleton' in o) kurbel ??= (o as SkinnedMesh).skeleton.bones.find((b) => b.name === 'wild-damm-kurbel'); });
afterAll(() => { weg.netz.entsorgen(); for (const m of modelle.values()) m.entsorgen(); });

interface Person { id: number; skin: SkinId; x?: number; z?: number; winkel?: number; zustand?: string }
/** Spielt am Damm: Je Bild steht erst die Kurbel, dann stellen sich die Figuren dazu, wie in der Szene. */
function amDamm(...leute: Person[]): { bild: (b: Partial<Dammbild>, lage?: string) => void; figuren: Figuren } {
  const figuren = new Figuren(modelle), menschen = leute.map(({ id, x = davor.x + 0.25, z = davor.z - 0.3, winkel = 2.4, zustand = 'knackt' }) => ({ id, x, y: 0, z, winkel, tempo: 0, vy: 0, amBoden: true, zustand, gang: null, blinkt: false }) as unknown as MenschSicht);
  weg.setzeDamm(null);
  return { figuren, bild: ({ weit = 0.2, kurbel: wo = 0, fern }, lage = 'kurbelt') => {
    const s = { ich: { mensch: null, rolle: 'mensch' }, sitze: leute.map((l) => ({ mensch: l.id, skin: l.skin })), stand: [], dinge: [], streiche: [], eimer: { lage: 'steht' }, damm: { lage, seit: 0, weit, quietschUm: null }, menschen } as unknown as Sicht;
    weg.setzeDamm({ weit, kurbel: wo, gedreht: Math.abs(wo), quietschUm: null, ...(fern ? { fern } : {}) });
    figuren.kurbel = weg.drehe(BILD);
    figuren.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null, frisch: false } as unknown as Ablaufbild, BILD, () => false, true, []);
    weg.aktualisieren(BILD);
  } };
}
const P = new Vector3(), A = new Vector3(), B = new Vector3();
const handort = (skin: number, name: string): Vector3 => { const g = modelle.get(skin)!.gruppe; g.updateMatrixWorld(true); return new Vector3().setFromMatrixPosition(g.getObjectByName(name)!.matrixWorld); };
/** So weit ist die Hand von der Mittellinie des Griffs weg, wie er im Bild gerade steht. */
function abstand(skin: number, name: string): number {
  const m = (kurbel as Bone).matrix, { arm, griff } = KURBELFORM, g = KURBELGROESSE;
  A.set(0, arm * g, -griff.von * g).applyMatrix4(m); B.set(0, arm * g, -griff.bis * g).applyMatrix4(m).sub(A);
  P.copy(handort(skin, name)).sub(A);
  return P.addScaledVector(B, -Math.max(0, Math.min(1, P.dot(B) / B.lengthSq()))).length();
}
const HAENDE = ['handL', 'handR'] as const, weitab = (skin: number): number => Math.max(...HAENDE.map((h) => abstand(skin, h)));

describe('Hände an der Kurbel', () => {
  it('der Griff im Modell ist dort, wo die Maße ihn nennen', () => {
    const punkte: Vector3[] = [];
    weg.gruppe.traverse((o) => {
      if (!(o instanceof Mesh) || !('skeleton' in o)) return;
      const nr = (o as SkinnedMesh).skeleton.bones.findIndex((b) => b.name === 'wild-damm-kurbel'), { position, skinIndex } = o.geometry.attributes;
      for (let i = 0; i < position!.count; i++) if (skinIndex!.getX(i) === nr && position!.getZ(i) < -KURBELFORM.griff.von * KURBELGROESSE) punkte.push(new Vector3().fromBufferAttribute(position as never, i));
    });
    expect(punkte.length).toBeGreaterThan(20);
    const mitte = punkte.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / punkte.length);
    expect(mitte.x).toBeCloseTo(0, 2); expect(mitte.y).toBeCloseTo(KURBELFORM.arm * KURBELGROESSE, 2);
    expect(Math.min(...punkte.map((p) => p.z))).toBeLessThan(-KURBELFORM.griff.bis * KURBELGROESSE);
  });
  it.each([['ein Mensch', 0], ['der mit den kürzesten Armen', 1], ['ein Pinguin', 5], ['der Astronaut', 8], ['der Churro', 13]] as const)('%s dreht mit, rechts herum und links herum, auch wenn es schnell geht', (_n, skin) => {
    for (const sinn of [1, -1]) {
      const d = amDamm({ id: 1, skin });
      for (let i = 0; i < 40; i++) d.bild({ kurbel: 0 });
      let max = 0;
      const wege = HAENDE.map((h) => handort(skin, h)), gesamt = [0, 0];
      // Zwei Umdrehungen in einer Sekunde.
      for (let i = 1; i <= 75; i++) { d.bild({ kurbel: (sinn * i) / 30 }); max = Math.max(max, weitab(skin)); HAENDE.forEach((h, j) => { const p = handort(skin, h); gesamt[j]! += p.distanceTo(wege[j]!); wege[j] = p; }); }
      expect(max, `Drehsinn ${sinn}`).toBeLessThan(DARAN);
      for (const g of gesamt) expect(g, 'beide Hände gehen ganz herum').toBeGreaterThan(2 * 2 * Math.PI * KURBELFORM.arm * KURBELGROESSE * 0.9);
    }
  });
  it('alle Figuren haben in jeder Stellung beide Hände daran, und steht sie, halten sie still', () => {
    for (const skin of SKINS) {
      const d = amDamm({ id: 1, skin });
      for (let i = 0; i < 40; i++) d.bild({});
      for (let n = 0; n < 12; n++) { for (let i = 0; i < 25; i++) d.bild({ kurbel: n / 12 }); expect(weitab(skin), `Figur ${skin} bei ${n}/12`).toBeLessThan(DARAN); }
      const vorher = HAENDE.map((h) => handort(skin, h));
      for (let i = 0; i < 60; i++) d.bild({ kurbel: 11 / 12 });
      HAENDE.forEach((h, j) => expect(handort(skin, h).distanceTo(vorher[j]!)).toBeLessThan(0.004));
    }
  });
  it('von einem anderen kommt nur sechsmal je Sekunde ein Stand: Kurbel und Hände laufen dazwischen gleichmäßig weiter', () => {
    const d = amDamm({ id: 2, skin: 5 }), schritte: number[] = [];
    let war = 0;
    for (let i = 0; i < 180; i++) { const stand = Math.floor(i / 10) * 0.33; d.bild({ kurbel: stand, fern: true }); const wo = d.figuren.kurbel!; if (i > 90) { schritte.push(wo - war); expect(weitab(5)).toBeLessThan(DARAN); } war = wo; }
    expect(Math.min(...schritte)).toBeGreaterThan(Math.max(...schritte) * 0.6);
  });
  it('wer anfängt, tritt weich heran und schaut zum Damm, und wer aufhört, geht weich zurück', () => {
    const d = amDamm({ id: 1, skin: 0 }), ort = (): Vector3 => modelle.get(0)!.gruppe.position.clone(), von = ort;
    for (let i = 0; i < 5; i++) d.bild({}, 'zu');
    const ab = ort();
    expect(ab.x).toBeCloseTo(davor.x + 0.25, 5);
    let war = ab, schritt = 0;
    const weiter = (n: number, lage: string): void => { for (let i = 0; i < n; i++) { d.bild({}, lage); schritt = Math.max(schritt, von().distanceTo(war)); war = von(); } };
    weiter(40, 'kurbelt');
    expect(war.x).toBeCloseTo(DAMM.kurbel.x, 3); expect(Math.sin(modelle.get(0)!.gruppe.rotation.y)).toBeCloseTo(0, 3); expect(Math.cos(modelle.get(0)!.gruppe.rotation.y)).toBeGreaterThan(0.99);
    weiter(40, 'zu');
    expect(war.distanceTo(ab)).toBeLessThan(0.001);
    expect(schritt).toBeLessThan(0.06);
  });
  it('kurbeln zwei, hält einer den Griff; der andere macht daneben, was er sonst am Schloss tut, und wer nur am Schloss steht, auch', () => {
    const d = amDamm({ id: 1, skin: 0 }, { id: 2, skin: 5, x: davor.x - 0.8 });
    for (let i = 0; i < 40; i++) d.bild({});
    expect(weitab(0)).toBeLessThan(DARAN); expect(modelle.get(5)!.gruppe.position.x).toBeCloseTo(davor.x - 0.8, 5);
    const e = amDamm({ id: 1, skin: 0 });
    for (let i = 0; i < 40; i++) e.bild({}, 'zu');
    expect(modelle.get(0)!.gruppe.position.x).toBeCloseTo(davor.x + 0.25, 5);
  });
});

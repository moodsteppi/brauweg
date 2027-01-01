// @vitest-environment node
/** Die kleine Welt im Terrarium als Modell: Sie liegt, wo die Regeln sie haben, und sie kostet wenig. */
import { FELS, GLASDECKE, GLASHAUS, VERSATZ } from '@brauweg/schuhkarton-kern/jagd/biosphaere';
import type { InstancedMesh, Mesh, ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { baueBiosphaerenleben } from './biosphaerenleben';

const netze = (guete: 'hoch' | 'niedrig'): { leben: ReturnType<typeof baueBiosphaerenleben>; netze: Mesh[] } => { const leben = baueBiosphaerenleben(guete), netze: Mesh[] = []; leben.gruppe.traverse((o) => { if ((o as Mesh).isMesh) netze.push(o as Mesh); }); return { leben, netze }; };
const ecken = (m: Mesh): number => (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) * ((m as InstancedMesh).isInstancedMesh ? (m as InstancedMesh).count : 1);

describe('Was sich im Terrarium bewegt', () => {
  it('sind zwei Zeichenaufrufe, mehr nicht, und auf niedriger Güte ohne Nebel und Strahlen', () => {
    const hoch = netze('hoch'), niedrig = netze('niedrig'), summe = (n: Mesh[]): number => n.reduce((s, m) => s + ecken(m), 0) / 3;
    expect([hoch.netze.length, niedrig.netze.length]).toEqual([2, 2]);
    expect(summe(hoch.netze)).toBeLessThan(9000); expect(summe(niedrig.netze)).toBeLessThan(summe(hoch.netze));
  });
  it('bleibt im Glas, bis auf die Klappe', () => {
    const { netze: [luft] } = netze('hoch'), p = luft!.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) for (const w of [p.getX(i), p.getY(i), p.getZ(i)]) expect(Number.isFinite(w)).toBe(true);
    luft!.geometry.computeBoundingBox();
    // Gezeichnet ist es im eigenen Maß; wo es im Zimmer steht, weiß die Gruppe.
    luft!.updateWorldMatrix(true, false);
    const k = luft!.geometry.boundingBox!.clone().applyMatrix4(luft!.matrixWorld);
    expect(k.min.x).toBeGreaterThan(GLASHAUS.x0 - 0.6); expect(k.max.x).toBeLessThan(GLASHAUS.x1 + 0.6); expect(k.min.z).toBeGreaterThan(GLASHAUS.z0 - 0.6); expect(k.max.z).toBeLessThan(GLASHAUS.z1 + 0.6); expect(k.max.y).toBeLessThan(GLASDECKE + 0.6);
    expect(VERSATZ.y + FELS.dach).toBeLessThan(k.max.y);
  });
  it('lässt sich aus der Ferne weg und kommt mit der Klappe zurecht', () => {
    const { leben, netze: alle } = netze('hoch');
    const bild = (weg: number, klappe: number) => leben.stelle({ zeit: 12, klappe, kamera: { x: (GLASHAUS.x0 + GLASHAUS.x1) / 2 + weg, y: 3, z: (GLASHAUS.z0 + GLASHAUS.z1) / 2 }, fuesse: [] });
    bild(0, 0); const nah = alle.filter((m) => m.visible).length;
    bild(0, 2.5); for (const m of alle) if ((m.material as ShaderMaterial).uniforms) for (const u of Object.values((m.material as ShaderMaterial).uniforms)) if (typeof u.value === 'number') expect(Number.isFinite(u.value)).toBe(true);
    bild(40, 0); expect(alle.filter((m) => m.visible).length).toBeLessThan(nah);
  });
});

/** Die Klappe im Filter: Der Kiesel steckt, solange der Weg offen ist, die Algen wachsen davor zu und reißen wieder ab, und jedes Mal hört man genau das. */
import { Vector3, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { FILTERKLAPPE } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import type { DurchgangSicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { gezeichneteEcken, Stoffsatz } from '../../../modelle/stil-haus';
import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import type { Filterstand } from './filter';
import { ALGENZEIT } from './filteralgen';
import { baueAquarium, type Aquariummodell } from './index';

const baue = (): Aquariummodell => { const m = baueAquarium('niedrig', new Stoffsatz('niedrig'), false); m.aktualisieren(0, 0); return m; };
const warte = (m: Aquariummodell, s: number): void => { for (let t = 0; t < s; t += 1 / 30) m.aktualisieren(1 / 30, 0); };
/** Was von Algen und Kiesel gerade gezeichnet wird, je Gelenk seine Ecken in der Welt. */
function davor(m: Aquariummodell): Map<string, Vector3[]> {
  m.gruppe.updateMatrixWorld(true);
  const da = new Map<string, Vector3[]>();
  m.gruppe.traverse((o) => {
    const n = o as SkinnedMesh; if (!n.isSkinnedMesh || n.name !== 'flaechen') return;
    const ort = n.geometry.getAttribute('position'), haut = n.geometry.getAttribute('skinIndex'); n.skeleton.update();
    for (const i of new Set(gezeichneteEcken(n.geometry))) { const g = n.skeleton.bones[haut.getX(i)]!.name; if (/algen|kiesel/.test(g)) da.set(g, [...(da.get(g) ?? []), n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i))]); }
  });
  return da;
}
const arten = (m: Aquariummodell): string[] => [...davor(m).keys()].map((g) => g.replace(/^aquarium-|\d$/g, '')).filter((g, i, l) => l.indexOf(g) === i).sort();

/** Der Durchgang, wie ihn der Server schickt. */
const tor = (wie: Filterstand): DurchgangSicht => ({ nr: 0, zustand: wie === 'offen' ? 'offen' : 'verriegelt', farbe: 0, riegel: 0, auf: 0, fortschritt: 0, geflickt: wie === 'algen' }) as unknown as DurchgangSicht;

describe('Der Filter', () => {
  it('ist zu, offen mit dem Kiesel, zugewachsen und wieder offen; gezeichnet wird nur, was da ist', () => {
    const m = baue(), namen = (): string[] => m.hole().map((l) => l.name);
    m.filter(tor('zu'), true); warte(m, 1); expect(arten(m)).toEqual([]); expect(namen()).toEqual([]);
    m.filter(tor('offen'), true); warte(m, 1.2); expect(arten(m)).toEqual(['kiesel']); expect(namen()).toEqual(['kiesel_klemmt']);
    m.filter(tor('algen'), true); warte(m, ALGENZEIT.waechst + 0.3); expect(arten(m)).toEqual(['algen']); expect(namen()).toEqual(['algen_wachsen']);
    m.filter(tor('offen'), true); warte(m, 0.5); expect(arten(m)).toEqual(['algen', 'kiesel']); warte(m, ALGENZEIT.reisst); expect(arten(m)).toEqual(['kiesel']); expect(namen()).toEqual(['algen_reissen']);
    m.entsorgen();
  });
  it('zugewachsen decken die Algen die Öffnung zu, hängen davor und nicht im Rad, und nichts flackert', () => {
    const m = baue(); m.filter(tor('algen'), true); warte(m, 2);
    const p = [...davor(m).values()].flat();
    for (let i = 0; i < 8; i++) { const w = (i / 8) * 2 * Math.PI, x = FILTERKLAPPE.x + 0.5 * Math.cos(w), y = FILTERKLAPPE.y + 0.5 * Math.sin(w); expect(Math.min(...p.map((e) => Math.hypot(e.x - x, e.y - y))), `bei ${i}`).toBeLessThan(0.3); }
    expect(Math.max(...p.map((e) => e.z))).toBeLessThan(FILTERKLAPPE.z - 0.7); expect(Math.min(...p.map((e) => e.z))).toBeGreaterThan(FILTERKLAPPE.z - 1.8);
    const l = leereListe(); sammle(l, m.gruppe, 'aquarium');
    expect(flackerstellen(fertigeListe(l), () => true).map(String).filter((s) => /algen|kiesel/.test(s))).toEqual([]);
    m.entsorgen();
  });
  it('steht er zu Beginn einer Runde schon anders, wächst nichts und klingt nichts', () => {
    const m = baue(); m.filter(tor('algen'), true); warte(m, 2); m.neu(); m.filter(tor('zu'), true); warte(m, 0.1);
    expect(arten(m)).toEqual([]); expect(m.hole()).toEqual([]);
    m.entsorgen();
  });
});

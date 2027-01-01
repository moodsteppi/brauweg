// @vitest-environment jsdom
/** Die Ameisenstadt im Bild: Nichts flackert, die Last passt aufs Handy, die Statue steht, wo sie soll, und was der Schwarm weiß, sieht man auch. */
import { Box3, InstancedBufferGeometry, Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { BAUMLOCH, HARZBODEN, RIESENBAUM } from '@brauweg/schuhkarton-kern/jagd/wildgarten';

import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import { boden, erde, FEST, FUTTERSTELLEN, GAENGE, HOEHLE, hohl, imStrom, KAMMERN as ALLE, NESTER, STATUE, STROM } from './ameisengrund';
import { baueAmeisenstadt, DREHUNG, insBau, type Ameisenstadt } from './ameisenstadt';
import { ameisenwelt } from './ameisenwelt';
import { BOGENMASS, STRASSEN, Strassenlauf, weicheAus } from './ameisenstrasse';
import { gezeichneteEcken } from '../../../modelle/stil-haus';

const insBild = (x: number, y: number, z: number): Vector3 => { const c = Math.cos(DREHUNG), s = Math.sin(DREHUNG); return new Vector3(RIESENBAUM.x + x * c + z * s, y, RIESENBAUM.z - x * s + z * c); };
function blick(von: readonly [number, number, number], nach: readonly [number, number, number]): PerspectiveCamera { const k = new PerspectiveCamera(68, 390 / 844, 0.05, 200); k.position.copy(insBild(...von)); k.lookAt(insBild(...nach)); k.updateMatrixWorld(true); return k; }
const VON_OBEN = blick([0, 2.75, 2.05], [0, -2.5, -1.4]);
const stelle = (s: Ameisenstadt, kamera = VON_OBEN, zeit = 20): void => { for (let i = 0; i < 300; i++) s.stelle({ zeit, kamera, startwert: 7, figur: null }, 0.05); };
const last = (g: Object3D): { aufrufe: number; dreiecke: number } => {
  let aufrufe = 0, dreiecke = 0;
  g.traverseVisible((o) => { if (!(o instanceof Mesh)) return; const n = ((o.geometry.index ? gezeichneteEcken(o.geometry).length : Math.min(o.geometry.getAttribute('position').count, o.geometry.drawRange.count)) / 3) * (o.geometry instanceof InstancedBufferGeometry ? o.geometry.instanceCount : 1); if (n > 0) { aufrufe++; dreiecke += n; } });
  return { aufrufe, dreiecke };
};

describe('Ameisenstadt', () => {
  it('nichts liegt in einer Ebene mit etwas anderem', () => {
    const s = baueAmeisenstadt({ guete: 'hoch' }); stelle(s); const l = leereListe();
    // Ameisen und Lasten stellt erst der Stoff an ihren Platz. Der Deckel malt nichts.
    sammle(l, s.gruppe, 'ameisen', (o) => o.name !== 'harzdeckel' && !(o instanceof Mesh && o.geometry instanceof InstancedBufferGeometry));
    expect(flackerstellen(fertigeListe(l), () => true)).toEqual([]);
    s.entsorgen();
  }, 240_000);
  it.each([['hoch', 205_000], ['niedrig', 128_000]] as const)('die Last bei Güte %s', (guete, grenze) => {
    const s = baueAmeisenstadt({ guete }); stelle(s); const l = last(s.gruppe);
    if (process.env.ZAHLEN) console.log(guete, l);
    expect(l.aufrufe).toBeLessThanOrEqual(32); expect(l.dreiecke).toBeLessThan(grenze);
    // Wer weit weg ist, bezahlt nichts; wer draußen am falschen Ende steht, nur den Raum.
    s.stelle({ zeit: 21, kamera: blick([0, 2, -8.5], [0, 0, 0]), startwert: 7, figur: null }, 0.05); expect(last(s.gruppe).dreiecke).toBeLessThan(14_000);
    s.stelle({ zeit: 21, kamera: blick([0, 2, 30], [0, 0, 0]), startwert: 7, figur: null }, 0.05); expect(last(s.gruppe).aufrufe).toBe(0);
    s.stelle(null, 0.05); expect(last(s.gruppe).aufrufe).toBe(0);
    s.entsorgen();
  }, 60_000);
  it('alles bleibt unter dem Harz und in der Höhle, und die Statue ragt über alles', () => {
    const s = baueAmeisenstadt({ guete: 'niedrig' }), unten = s.gruppe.getObjectByName('unten')!, statue = s.gruppe.getObjectByName('statue')!; stelle(s);
    s.gruppe.position.set(0, 0, 0); s.gruppe.rotation.set(0, 0, 0); s.gruppe.updateMatrixWorld(true);
    const fest = new Box3(); unten.traverse((o) => { if (o instanceof Mesh && !(o.geometry instanceof InstancedBufferGeometry) && /* Den Tropfen schiebt erst der Stoff an seinen Platz. */ !['kronenschein', 'flecken', 'ameisenglas'].includes(o.name)) fest.union(new Box3().setFromObject(o)); });
    expect(fest.max.y).toBeLessThan(0); expect(fest.min.y).toBeGreaterThan(-HARZBODEN.tief - 0.6);
    const leib = new Box3(); statue.traverse((o) => { if (o instanceof Mesh && (o.name === 'koenigin' || o.name === 'antlitz')) leib.union(new Box3().setFromObject(o)); });
    expect(leib.max.y).toBeLessThan(-0.25); expect(leib.max.y - leib.min.y).toBeGreaterThan(2.8);
    s.entsorgen();
  }, 60_000);
  it('örtlich zeigt +z zum Loch im Stamm', () => { const p = insBau({ x: RIESENBAUM.x + Math.cos(BAUMLOCH.w), y: 1, z: RIESENBAUM.z + Math.sin(BAUMLOCH.w) }); expect(p.x).toBeCloseTo(0); expect(p.z).toBeCloseTo(1); });
  it('wer auf dem Harz landet, schreckt sie auf, und die Krone wird heller', () => {
    const s = baueAmeisenstadt({ guete: 'niedrig' }); stelle(s); expect(s.unruhe()).toBeLessThan(0.05);
    s.erschrecke({ x: RIESENBAUM.x, y: 0, z: RIESENBAUM.z }, 20.2); for (let t = 20; t < 24; t += 0.1) s.stelle({ zeit: t, kamera: VON_OBEN, startwert: 7, figur: null }, 0.1);
    expect(s.unruhe()).toBeGreaterThan(0.4); s.entsorgen();
  }, 60_000);
});

describe('Grundriss', () => {
  const w = ameisenwelt(), frei = (x: number, z: number): boolean => { const i = Math.floor((x - w.ab) / w.zelle), k = Math.floor((z - w.ab) / w.zelle); return w.frei[k * w.n + i] === 1; };
  it('jede Kammer ist ausgegraben, die Erde ringsum höher als ihr Boden, und von überall kommt man überallhin', () => {
    for (const k of ALLE) { expect(hohl(k.x, k.z), k.name).toBeLessThan(0); for (let i = 0; i < 12; i++) { const x = k.x + Math.sin(i * 0.5236) * (k.r + 0.3), z = k.z + Math.cos(i * 0.5236) * (k.r + 0.3); if (hohl(x, z) > 0.05) expect(erde(x, z) - boden(x, z), k.name).toBeGreaterThan(0.3); } }
    const start = w.frei.indexOf(1), da = new Set([start]), offen = [start];
    while (offen.length) { const c = offen.pop()!; for (const o of [1, -1, w.n, -w.n]) if (w.frei[c + o] === 1 && !da.has(c + o)) { da.add(c + o); offen.push(c + o); } }
    expect(da.size).toBe(w.frei.filter((f) => f === 1).length); expect(da.size).toBeGreaterThan(1800);
    for (const k of ALLE) expect(ALLE.some(() => da.has(w.frei.findIndex((f, c) => f === 1 && Math.hypot(w.ab + ((c % w.n) + 0.5) * w.zelle - k.x, w.ab + (Math.floor(c / w.n) + 0.5) * w.zelle - k.z) < k.r * 0.9))), k.name).toBe(true);
  });
  it('wo man arbeitet, isst und schläft, ist frei; durch Statue und Maschinen läuft niemand', () => {
    for (const p of [...FUTTERSTELLEN, ...NESTER]) expect(frei(p.x, p.z), `${p.x},${p.z}`).toBe(true);
    for (const f of FEST) expect(frei(f.x, f.z), `${f.x},${f.z}`).toBe(false);
    expect(Math.hypot(STATUE.x - ALLE[0]!.x, STATUE.z - ALLE[0]!.z) + STATUE.r).toBeLessThan(ALLE[0]!.r);
    expect(GAENGE.every((g) => g.zug.every(([x, z]) => Math.hypot(x, z) < HOEHLE.r))).toBe(true); expect(imStrom(STROM.zug[4]![0], STROM.zug[4]![1])).toBeLessThan(0);
  });
});

describe('Die Straße im Garten', () => {
  it('hin leer, zurück beladen, auf zwei Bahnen, und keine springt', () => {
    const e = STRASSEN[0]!, l = new Strassenlauf(e.punkte, e.zahl, 5, ['blatt']); const a = [0, 0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 900; i++) { l.tick(); for (let k = 0; k < l.n; k += 13) { l.ort(l.vs[k]!, 0, a); l.ort(l.s[k]!, 0, b); expect(Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!)).toBeLessThan(0.16); if (l.hin[k]! > 0) expect(l.last[k]).toBe(0); } }
    expect(l.hin.filter((h) => h > 0).length).toBeGreaterThan(l.n * 0.3); expect(l.hin.filter((h) => h < 0).length).toBeGreaterThan(l.n * 0.3); expect(l.last.some((w2) => w2 > 0)).toBe(true);
  });
  it('fließt um einen Menschen herum und schließt sich hinter ihm wieder', () => {
    let naechste = Infinity, vorher: readonly [number, number] | null = null;
    for (let x = -3; x <= 3; x += 0.02) { const p = weicheAus(x, 0.05, 0, 0, 1, 1); naechste = Math.min(naechste, Math.hypot(...p)); if (vorher) expect(Math.hypot(p[0] - vorher[0], p[1] - vorher[1])).toBeLessThan(0.4); vorher = p; }
    expect(naechste).toBeGreaterThanOrEqual(BOGENMASS - 1e-6);
    expect(weicheAus(2.9, 0.05, 0, 0, 1, 1)).toEqual([2.9, 0.05]); expect(weicheAus(0.2, 0.1, 0, 0, 1, 0)).toEqual([0.2, 0.1]);
  });
});

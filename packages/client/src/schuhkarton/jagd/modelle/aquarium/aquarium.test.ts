/** Das große Aquarium gegen die Maße des Kerns: Worauf man steht, ist da und eben; wo man schwimmt, ist frei; Tiere bleiben im Wasser; und das Ganze kostet nicht mehr, als ein Handy trägt. */
import { PerspectiveCamera, Ray, SkinnedMesh, Vector3, type InstancedBufferGeometry, type Mesh, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';

import { BECKEN, DECKEL, FILTERKLAPPE, RIFFHOEHLE, RIFFSIMS, STEGBRETT, UNTERWASSERKISTEN, WASSERHAUT, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { KASTENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { fischlage, imWasser, neueFische } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import type { DurchgangSicht, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { gezeichneteEcken, Stoffsatz, wuerfel, type Guete } from '../../../modelle/stil-haus';
import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import { auskunft } from '../raumblick';
import { baueAquarium, type Aquariummodell } from './index';
import { kieshoehe, WASSER } from './mass';
import { Schwarm } from './schwarm';
import { halme } from './wald';

/** Gemalt ist das Glas in der Mitte seiner Dicke: Bis dahin sieht man eine Flossenspitze noch im Wasser. */
const vorDerScheibe = (p: Vector3): boolean => p.x > BECKEN.x0 + BECKEN.glas / 2 && p.x < BECKEN.x1 && p.z > BECKEN.z0 + BECKEN.glas / 2 && p.z < BECKEN.z1 && p.y > 0 && p.y < WASSER.y1;
const netze = (m: Aquariummodell): Mesh[] => { const l: Mesh[] = []; m.gruppe.traverse((o) => { if ((o as Mesh).isMesh) l.push(o as Mesh); }); return l; };
const baue = (guete: Guete): Aquariummodell => { const m = baueAquarium(guete, new Stoffsatz(guete), false); m.aktualisieren(0.03, 0); return m; };
/** Alle gezeichneten Ecken des Gebastelten in der Welt, mit ihrem Gelenk. */
function ecken(m: Aquariummodell): { gelenk: string; p: Vector3 }[] {
  m.gruppe.updateMatrixWorld(true);
  const n = netze(m).find((e) => e.name === 'flaechen') as SkinnedMesh, ort = n.geometry.getAttribute('position'), haut = n.geometry.getAttribute('skinIndex');
  n.skeleton.update();
  return [...new Set(gezeichneteEcken(n.geometry))].map((i) => ({ gelenk: n.skeleton.bones[haut.getX(i)]!.name, p: n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)) }));
}
const schaut = (m: Aquariummodell, von: Punkt3, nach: Punkt3, tief = false): boolean => {
  const k = new PerspectiveCamera(60, 0.5, 0.1, 300); k.position.set(von.x, von.y, von.z); k.lookAt(nach.x, nach.y, nach.z); k.updateMatrixWorld(true); Object.assign(auskunft(k), { tief });
  const teil = m.gruppe.children[0] as unknown as { update(k: PerspectiveCamera): void; inhalt: { visible: boolean } };
  teil.update(k); return teil.inhalt.visible;
};

describe('Das große Aquarium', () => {
  // Die Schilder am Filter gibt es je Hausfarbe einmal, zu sehen ist immer nur eines davon: dafür tausend mehr.
  it.each([['hoch', 60_000], ['niedrig', 25_000]] as const)('kostet bei Güte %s höchstens %i Dreiecke und acht Aufrufe, auch zugewachsen und mit dem Kiesel im Rad', (guete, grenze) => {
    for (const d of [{ zustand: 'verriegelt' }, { zustand: 'offen' }, { zustand: 'verriegelt', geflickt: true }] as const) {
      const m = baue(guete); m.filter({ nr: 0, riegel: 4, auf: 0, fortschritt: 0, farbe: 1, drin: false, ...d }, true); for (let i = 0; i < 80; i++) m.aktualisieren(1 / 30, 0);
      const zahl = netze(m).map((n) => (gezeichneteEcken(n.geometry).length / 3) * ((n.geometry as InstancedBufferGeometry).isInstancedBufferGeometry ? (n.geometry as InstancedBufferGeometry).instanceCount : 1)).reduce((a, b) => a + b, 0);
      expect(zahl, JSON.stringify(d)).toBeLessThan(grenze); expect(netze(m).length).toBeLessThanOrEqual(8);
      m.entsorgen();
    }
  });
  it('zeigt die Höhle von innen und von außen: Ihre Haut schaut nach beiden Seiten und ist nicht umgestülpt', () => {
    const m = baue('niedrig'), n = netze(m).find((e) => e.name === 'flaechen') as SkinnedMesh, ort = n.geometry.getAttribute('position');
    m.gruppe.updateMatrixWorld(true); n.skeleton.update();
    const p = gezeichneteEcken(n.geometry).map((i) => n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i))), treffer = new Vector3();
    /** Wie weit es in diese Richtung bis zur nächsten Fläche ist, die einen anschaut. */
    const frei = (von: Punkt3, nach: readonly [number, number, number]): number => {
      const s = new Ray(new Vector3(von.x, von.y, von.z), new Vector3(...nach).normalize()); let weit = Infinity;
      for (let i = 0; i + 2 < p.length; i += 3) if (s.intersectTriangle(p[i]!, p[i + 1]!, p[i + 2]!, true, treffer)) weit = Math.min(weit, treffer.distanceTo(s.origin));
      return weit;
    };
    const drin = { x: 49.2, y: 1.1, z: 62 }, h = RIFFHOEHLE;
    for (const [weg, hoechstens] of [[[0, 0, -1], drin.z - h.z0], [[0, 0, 1], h.z1 - drin.z], [[0, 1, 0], h.hoch - drin.y + 0.2], [[-1, 0, 0], drin.x - h.x0 + 0.1]] as const) expect(frei(drin, weg), weg.join()).toBeLessThan(hoechstens);
    // Zum Mund hinaus ist der Weg frei, und von Norden steht der Fels davor.
    expect(frei(drin, [1, 0, 0])).toBeGreaterThan(h.x1 - drin.x + 0.5); expect(frei({ x: 49.2, y: 1.1, z: h.z0 - 1.6 }, [0, 0, 1])).toBeLessThan(1.9);
    m.entsorgen();
  });
  it('wird nur gezeichnet, wenn jemand in den Terrarienraum hineinsieht', () => {
    const m = baue('niedrig');
    expect(schaut(m, { x: 56, y: 3, z: 51 }, { x: 56, y: 3, z: 60 })).toBe(true); expect(schaut(m, { x: 58, y: 3, z: 61 }, { x: 50, y: 3, z: 61 })).toBe(true);
    expect(schaut(m, { x: 10, y: 3, z: 10 }, { x: 10, y: 3, z: 0 })).toBe(false); expect(schaut(m, { x: 56, y: 3, z: 51 }, { x: 56, y: 3, z: 40 })).toBe(false);
    m.entsorgen();
  });
  it('wer wegschaut, zahlt auch keine Rechenzeit: Dann steht alles still', () => {
    const m = baue('niedrig'), fisch = (): string => { const n = netze(m).find((e) => e.name === 'flaechen') as SkinnedMesh; return n.skeleton.bones.filter((b) => /fisch|klein|rad/.test(b.name)).map((b) => b.matrix.elements.map((v) => v.toFixed(4))).join(); }, schwarm = (): string => Array.from(netze(m).find((e) => e.name === 'aquariumschwarm')!.geometry.getAttribute('aOrt').array.slice(0, 30)).join();
    schaut(m, { x: 56, y: 3, z: 51 }, { x: 56, y: 3, z: 40 });
    const still = [fisch(), schwarm()]; for (let i = 0; i < 20; i++) m.aktualisieren(1 / 30, 0); expect([fisch(), schwarm()]).toEqual(still);
    schaut(m, { x: 56, y: 3, z: 51 }, { x: 56, y: 3, z: 60 });
    m.aktualisieren(1 / 30, 0); expect(fisch()).not.toBe(still[0]); expect(schwarm()).not.toBe(still[1]);
    m.entsorgen();
  });
  it('worauf man steht, ist eben und so hoch wie in den Regeln; der Kies verschluckt niemandem die Füße', () => {
    const e = ecken(baue('hoch')).filter((q) => q.gelenk === 'aquarium-fest' || q.gelenk === 'aquarium-wand').map(({ p }) => p), nah = (x: number, z: number, r: number): Vector3[] => e.filter((p) => Math.abs(p.x - x) < r && Math.abs(p.z - z) < r);
    expect(nah((RIFFSIMS.x0 + RIFFSIMS.x1) / 2, 62.6, 2).some((p) => Math.abs(p.y - RIFFSIMS.hoehe) < 0.01)).toBe(true);
    expect(nah((STEGBRETT.x0 + STEGBRETT.x1) / 2, (STEGBRETT.z0 + STEGBRETT.z1) / 2, 1.1).some((p) => Math.abs(p.y - STEGBRETT.hoehe) < 0.01)).toBe(true);
    for (const k of UNTERWASSERKISTEN.filter((q) => q.y === 0)) expect(kieshoehe(k.x, k.z), `${k.x} ${k.z}`).toBeLessThan(0.16);
    for (let x = WASSER.x0; x < WASSER.x1; x += 0.2) for (let z = WASSER.z0; z < WASSER.z1; z += 0.2) { expect(kieshoehe(x, z)).toBeGreaterThan(0); expect(kieshoehe(x, z)).toBeLessThanOrEqual(0.31); }
  });

  it('aus keiner Kiste wächst Seegras', () => {
    let n = 7;
    const alle = halme(() => (n = (n * 16807) % 2147483647) / 2147483647, true);
    for (const k of UNTERWASSERKISTEN) expect(alle.filter((h) => Math.abs(h.y - k.y) < 0.5 && Math.abs(h.x - k.x) < KASTENMASS.b / 2 + 0.1 && Math.abs(h.z - k.z) < KASTENMASS.t / 2 + 0.25), `${k.x} ${k.z}`).toEqual([]);
  });
  it('frei ist, was man durchquert: beide Wasserhäute, der Mund der Höhle und ihr Inneres; und mitten im Becken steht nichts Festes', () => {
    const e = ecken(baue('hoch')).filter((q) => /fest|wand/.test(q.gelenk)).map(({ p }) => p), drin = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): string[] => e.filter((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && p.z > z0 && p.z < z1).slice(0, 3).map((p) => p.toArray().map((v) => v.toFixed(2)).join(' '));
    for (const h of [WASSERHAUT.unten, WASSERHAUT.oben]) expect(drin(h.x0 + 0.1, h.x1 - 0.1, h.y0 + 0.15, h.y1 - 0.5, BECKEN.z0 - 0.5, BECKEN.z0 + 1)).toEqual([]);
    expect(drin(51.2, 53, 0.3, 1.5, RIFFHOEHLE.mund.z0 + 0.15, RIFFHOEHLE.mund.z1 - 0.15)).toEqual([]);
    expect(drin(48.9, 51, 0.4, 1.7, 61, 63)).toEqual([]);
    // Über der Kuppel vom Wrack bis unter den Spiegel, und vor dem Filter.
    expect(drin(52.6, 62.4, 2.2, 11, 59, 62.9)).toEqual([]);
    expect(drin(FILTERKLAPPE.x - 0.6, FILTERKLAPPE.x + 0.6, FILTERKLAPPE.y - 0.6, FILTERKLAPPE.y + 0.6, 60, FILTERKLAPPE.z - 1)).toEqual([]);
    expect(Math.max(...e.filter((p) => Math.hypot(p.x - WRACK.x, p.z - WRACK.z) < 0.8).map((p) => p.y))).toBeLessThan(WRACK.hoehe + 0.15);
  });
  it('auf dem Deckel steht man eben und frei bis zur Zimmerdecke, und durch die Luke passt man hindurch', () => {
    const e = ecken(baue('hoch')).filter((q) => q.gelenk === 'aquarium-deckel').map(({ p }) => p), L = DECKEL.luke, B = BECKEN;
    // Auf dem Rahmen sind die Füße genau auf seiner Höhe; was sonst herumliegt, ist flach oder steht ganz am Rand.
    expect(e.some((p) => Math.abs(p.y - DECKEL.hoehe) < 0.005 && p.z < B.z0 + 0.4)).toBe(true);
    const hoch = e.filter((p) => p.y > DECKEL.hoehe + 0.12 && p.x > B.x0 + 1.2 && p.x < B.x1 - 0.5 && p.z > B.z0 + 0.4 && p.z < B.z1 - 0.5);
    expect(hoch.slice(0, 3).map((p) => p.toArray().map((v) => v.toFixed(2)).join(' '))).toEqual([]);
    expect(e.filter((p) => p.x > L.x0 + 0.1 && p.x < L.x1 - 0.1 && p.z > L.z0 + 0.1 && p.z < L.z1 - 0.1 && p.y < DECKEL.hoehe + 0.9)).toEqual([]);
    // Wo das Kabel über die Kante kommt, steht kein Pfosten.
    expect(e.filter((p) => Math.abs(p.x - 55.5) < 0.8 && p.z < B.z0 + 0.4 && p.y > DECKEL.hoehe + 0.1 && p.y < 11.8)).toEqual([]);
  });
  it('die Klappe schwingt auf, wenn das Rad steht, und fällt wieder zu', () => {
    const m = baue('niedrig'), d = (zustand: 'zu' | 'offen' | 'verriegelt', mehr = {}): DurchgangSicht => ({ nr: 0, zustand, riegel: 3, auf: 0, fortschritt: 0, farbe: 1, drin: false, ...mehr }), breit = (): number => { const p = ecken(m).filter((q) => q.gelenk === 'aquarium-klappe').map((q) => q.p); return Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)); }, zu = breit();
    m.filter(d('offen'), true); for (let i = 0; i < 60; i++) m.aktualisieren(1 / 30, 0);
    expect(breit()).toBeLessThan(zu * 0.75);
    m.filter(d('verriegelt', { geflickt: true }), true); for (let i = 0; i < 60; i++) m.aktualisieren(1 / 30, 0);
    expect(breit()).toBeCloseTo(zu, 1);
  });
  it('Schlösser und Farbe verraten den Ausgang erst, wenn er freigeschaltet ist', () => {
    const m = baue('niedrig'), teil = (was: RegExp): number => new Set(ecken(m).filter((q) => was.test(q.gelenk)).filter((q, _, l) => l.some((e) => e.gelenk === q.gelenk && e.p.distanceTo(q.p) > 0.05)).map((q) => q.gelenk)).size, d = (zustand: 'unbekannt' | 'verriegelt', auf = 0): DurchgangSicht => ({ nr: 0, zustand, riegel: 3, auf, fortschritt: 0, farbe: 2, drin: false });
    m.filter(d('unbekannt'), false); m.aktualisieren(0.03, 0); expect([teil(/schloss-filter/), teil(/filter-farbe/)]).toEqual([0, 0]);
    m.filter(d('verriegelt'), false); m.aktualisieren(0.03, 0); expect([teil(/schloss-filter/), teil(/filter-farbe/)]).toEqual([3, 0]);
    m.filter(d('verriegelt', 1), true); for (let i = 0; i < 50; i++) m.aktualisieren(1 / 30, 0); expect([teil(/schloss-filter/), teil(/filter-farbe/)]).toEqual([2, 1]);
  });
  it('die Reitfische sind dort, wo der Kern sie hat, und bleiben dabei ganz im Wasser', () => {
    const m = baue('niedrig');
    for (let zeit = 0; zeit < 40; zeit += 2.3) {
      m.stelle({ zeit, fische: neueFische(), geritten: () => null, leute: [], hand: null }); m.aktualisieren(0.03, 0);
      const e = ecken(m);
      for (let nr = 0; nr < 4; nr++) {
        const p = e.filter((q) => q.gelenk.startsWith(`fisch-${nr}-`)).map((q) => q.p), l = fischlage(nr, zeit), mitte = p.reduce((s, q) => s.add(q), new Vector3()).divideScalar(p.length);
        expect(mitte.distanceTo(new Vector3(l.x, l.y, l.z)), `Fisch ${nr} bei ${zeit}`).toBeLessThan(0.9);
        expect(p.filter((q) => !vorDerScheibe(q)).length, `Fisch ${nr} bei ${zeit}`).toBe(0);
      }
    }
  });
  it('der Schwarm bleibt im Wasser, hält zusammen und weicht aus, wenn etwas Großes kommt', () => {
    const s = new Schwarm(wuerfel(3)); for (let i = 0; i < 600; i++) s.schritt(1 / 30, i / 30, []);
    const ort = (i: number): Vector3 => new Vector3().fromArray(s.x, i * 3), alle = Array.from({ length: s.zahl }, (_, i) => ort(i)).filter((_, i) => s.art[i] === 0), mitte = alle.reduce((a, b) => a.add(b), new Vector3()).divideScalar(alle.length);
    for (let i = 0; i < s.zahl; i++) expect(imWasser(ort(i))).toBe(true);
    expect(Math.max(...alle.map((p) => p.distanceTo(mitte)))).toBeLessThan(3.5);
    const nah = (): number => Array.from({ length: s.zahl }, (_, i) => ort(i)).filter((p) => p.distanceTo(mitte) < 0.9).length, vorher = nah();
    for (let i = 0; i < 20; i++) s.schritt(1 / 30, 20 + i / 30, [mitte]);
    expect(nah()).toBeLessThan(vorher / 2);
  });
  it('wer durch die Luke fällt, macht beim Auftreffen einen Platscher, und das Ereignis danach keinen zweiten', () => {
    const m = baue('niedrig'), stand = (y: number): void => { m.stelle({ zeit: 1, fische: [], geritten: () => null, leute: [{ x: 61, y, z: 63 }], hand: null }); m.aktualisieren(1 / 30, 0); };
    const zahl = (): number => { let n = 0; m.gruppe.traverse((o) => { const u = ((o as Mesh).material as ShaderMaterial | undefined)?.uniforms?.uPlatsch; if (u) n = (u.value as { w: number }[]).filter((v) => v.w > -90).length; }); return n; };
    stand(10.6); expect(zahl()).toBe(0);
    stand(10.1); expect(zahl()).toBe(1);
    stand(9.5); m.hindurch({ x: 61, y: 9, z: 63 }); expect(zahl()).toBe(1);
    // Wer oben am Spiegel schwimmt, spritzt nicht.
    m.neu(); for (let i = 0; i < 60; i++) stand(9); expect(zahl()).toBe(0);
    m.entsorgen();
  });
  it('für das Alien sind Scheiben und Ferne unten', () => {
    const m = baue('niedrig'); m.aktualisieren(0.03, 1);
    expect(ecken(m).some((q) => /aquarium-(wand|ferne)/.test(q.gelenk))).toBe(false);
    m.entsorgen();
  });
  it.each(['hoch', 'niedrig'] as const)('nichts flackert, Güte %s', (guete) => {
    const m = baue(guete), l = leereListe();
    sammle(l, m.gruppe, 'aquarium');
    expect(flackerstellen(fertigeListe(l), () => true)).toEqual([]);
  }, 120_000);
});

/** Der kleine Planet: fünf Scheiben in einem Aufruf, nichts geladen, bevor man hinschaut, für das Alien weg, und der feste Teil steht dort, wo der Kern ihn als Hindernis kennt. */
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { Group, PerspectiveCamera, SkinnedMesh, Texture, Vector3, type Bone, type Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { KONSOLE } from '@brauweg/schuhkarton-kern/jagd/technik';
import { PLANETARIUM as P, PLANETENSTUFE as S, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';

import { Bastler } from '../../../modelle/stil-haus';
import { fertigeListe, flackerstellen, leereListe, sammle } from '../flackersuche';
import type { Haus } from '../formen';
import type { Sichtgruppe } from '../raumblick';
import { BILDER, MITTE, Planetenfenster, SCHEIBE } from './fenster';
import { GLASRAND } from './shader';
import { HOECHSTENS, STUFEN, stufeFuer } from './sparbild';
import { bauePlanetentisch } from './tisch';

function tisch(guete: 'hoch' | 'niedrig') {
  const k = new Bastler(), h = { terrarien: { k, ...Object.fromEntries(['boden', 'fest', 'krone', 'wand', 'oben', 'loch'].map((w) => [w, k.gelenk(w)])) } } as unknown as Haus, gruppe = new Group();
  bauePlanetentisch(h);
  const fertig = k.fertig(gruppe, guete, 0.6);
  gruppe.name = 'planet';
  return { gruppe, fertig, gelenke: k.gelenke as readonly Bone[] };
}
function ecken({ gruppe, fertig, gelenke }: ReturnType<typeof tisch>): { gelenk: string; p: Vector3 }[] {
  gruppe.updateMatrixWorld(true);
  const n = fertig.netze[0] as SkinnedMesh, ort = n.geometry.getAttribute('position'), haut = n.geometry.getAttribute('skinIndex');
  n.skeleton.update();
  return Array.from({ length: ort.count }, (_, i) => ({ gelenk: gelenke[haut.getX(i)]!.name, p: n.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)) }));
}
const zeichne = (f: Planetenfenster): void => (f.netz.onBeforeRender as () => void)();
// Mit u = 0 braucht das Zeichnen weder Maler noch Kamera.

describe('Der kleine Planet', () => {
  it('lädt nichts, bevor er zum ersten Mal gezeichnet wird, dann jedes Bild einmal', () => {
    const geholt: string[] = [], fertig: (() => void)[] = [], f = new Planetenfenster(false, (pfad, da) => { geholt.push(pfad); fertig.push(da); return new Texture(); });
    f.aktualisieren(1, 0);
    expect(geholt).toEqual([]);
    zeichne(f); zeichne(f);
    expect(geholt.map((g) => g.split('/').at(-1))).toEqual(BILDER.map((b) => `${b}.webp`));
    // Erst wenn alle da sind, zeigt er die Karte.
    for (const [i, da] of fertig.entries()) { expect(f.netz.material.uniforms.uDa!.value, `${i}`).toBe(0); da(); }
    expect(f.netz.material.uniforms.uDa!.value).toBe(1);
    f.entsorgen();
  });
  it('die Bilder liegen bereit und wiegen zusammen höchstens 600 kB', () => {
    const groesse = BILDER.map((b) => statSync(resolve(__dirname, `../../../../../public/spiele/schuhkarton/planet/${b}.webp`)).size);
    expect(Math.min(...groesse)).toBeGreaterThan(5_000);
    expect(groesse.reduce((a, b) => a + b)).toBeLessThanOrEqual(600 * 1024);
  });
  it('die Scheiben sind zehn Dreiecke in einem Netz, zeigen nach außen und stehen im Glas', () => {
    const f = new Planetenfenster(), g = f.netz.geometry, ort = g.getAttribute('position'), nach = g.getAttribute('normal'), index = g.index!;
    expect(index.count).toBe(30);
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((e) => new Vector3().fromBufferAttribute(ort, index.getX(i + e))) as [Vector3, Vector3, Vector3];
      const n = new Vector3().fromBufferAttribute(nach, index.getX(i)), vorn = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      expect(vorn.dot(n), `${i}`).toBeCloseTo(1, 5);
      expect(n.dot(a.clone().sub(new Vector3(MITTE.x, MITTE.y, MITTE.z))), `${i}`).toBeGreaterThan(0);
    }
    for (let i = 0; i < ort.count; i++) {
      expect(Math.max(Math.abs(ort.getX(i) - P.x), Math.abs(ort.getZ(i) - P.z))).toBeLessThanOrEqual(P.glas);
      expect(ort.getY(i)).toBeGreaterThanOrEqual(SCHEIBE.unten - 1e-5); expect(ort.getY(i)).toBeLessThanOrEqual(P.hoehe);
    }
    f.entsorgen();
  });
  it('für das Alien ist er weg; mit weniger Bewegung dreht er sich langsamer', () => {
    const f = new Planetenfenster(), ruhig = new Planetenfenster(true);
    f.aktualisieren(1, 1); expect(f.netz.visible).toBe(false);
    f.aktualisieren(1, 0); expect(f.netz.visible).toBe(true);
    ruhig.aktualisieren(2, 0);
    expect(ruhig.netz.material.uniforms.uZeit!.value).toBeLessThan(f.netz.material.uniforms.uZeit!.value / 3);
    f.entsorgen(); ruhig.entsorgen();
  });
  it('die Inkursion läuft im zweiten Programm; bei 0 ist wieder alles wie vorher, und währenddessen sieht auch das Alien hinein', () => {
    const f = new Planetenfenster(), heil = f.netz.material;
    f.aktualisieren(1, 1);
    expect([f.netz.visible, f.schein.visible]).toEqual([false, false]);
    f.stelleInkursion(0.775, 3);
    expect(f.netz.material).not.toBe(heil);
    expect(f.netz.material.fragmentShader).toContain('uErde');
    // Beide Programme teilen sich die Werte, die Bilder werden also nicht zweimal gesetzt.
    expect(f.netz.material.uniforms).toBe(heil.uniforms);
    expect(f.netz.material.uniforms.uU!.value).toBe(0.775);
    expect([f.netz.visible, f.schein.visible]).toEqual([true, true]);
    f.aktualisieren(1, 1);
    expect(f.netz.visible).toBe(true);
    f.stelleInkursion(0, 4);
    expect(f.netz.material).toBe(heil);
    expect([f.netz.visible, f.schein.visible]).toEqual([false, false]);
    f.entsorgen();
  });
  it('die Trümmer kommen erst mit dem Stoß, in zwei Aufrufen, am alten Handy mit höchstens 8000 Dreiecken', () => {
    for (const fein of [true, false]) {
      const f = new Planetenfenster(false, undefined, fein), t = f.teile.flatMap((x) => { const alle: Object3D[] = []; x.traverse((o) => alle.push(o)); return alle; }).filter((x) => x.name === 'planetenbrocken' || x.name === 'planetenkorn') as Mesh[];
      expect(t).toHaveLength(2);
      expect(t.map((x) => x.visible)).toEqual([false, false]);
      f.stelleInkursion(0.6, 0); expect(t.map((x) => x.visible)).toEqual([false, false]);
      f.stelleInkursion(0.8, 0); expect(t.map((x) => x.visible)).toEqual([true, true]);
      const dreiecke = t[0]!.geometry.index!.count / 3;
      if (!fein) expect(dreiecke).toBeLessThanOrEqual(8000);
      f.stelleInkursion(0, 0); expect(t.map((x) => x.visible)).toEqual([false, false]);
      f.entsorgen();
    }
  });
  it('am alten Handy rechnet er immer in ein kleineres Bild und zeigt nur das', () => {
    const f = new Planetenfenster(false, undefined, false), zeigt = f.netz.material;
    for (const u of [0, 0.5, 0]) {
      f.stelleInkursion(u, 0);
      const { material: m } = f.netz;
      // Der freie Blick hängt sich an den ersten Stoff: Trüge ihn das Netz auch in der Inkursion, klaffte mitten darin das Loch zur eigenen Figur.
      if (u > 0) expect(m).not.toBe(zeigt); else expect(m).toBe(zeigt);
      expect(m.uniforms).toBe(zeigt.uniforms);
      expect(m.fragmentShader).toContain('tBild'); expect(m.fragmentShader).not.toContain('tFarbe');
    }
    f.entsorgen();
  });
  it('und je größer der Kasten im Bild, desto gröber: Ganz nah kostet er höchstens, was die gröbste Stufe für das ganze Bild braucht', () => {
    const B = 585, H = 1266, stufe = (weit: number, was: 'heil' | 'bruch' = 'heil'): number => stufeFuer(B, H, 1 / (2 * weit * Math.tan((27 * Math.PI) / 180)), 3.4, was);
    let vorher = 0; for (const weit of [0.6, 1, 2, 3, 4, 6, 9, 14, 30]) { const s = stufe(weit); expect(STUFEN).toContain(s); expect(s).toBeGreaterThanOrEqual(vorher); expect(stufe(weit, 'bruch')).toBeLessThanOrEqual(Math.min(s, 0.6)); vorher = s; }
    expect(stufe(1)).toBe(0.4); expect(stufe(14)).toBe(0.7); expect(B * H * stufe(1) ** 2).toBeLessThan(HOECHSTENS.heil * 1.4);
  });
  it('gezeichnet wird davon nur, was jemand sehen kann: nichts im Wohnzimmer oder mit dem Rücken dazu, und was fliegt, nur während der Inkursion', () => {
    const f = new Planetenfenster(), fest = f.teile.slice(0, 2), [kasten, flug, kabel] = f.teile.slice(2, 5) as [Sichtgruppe, Sichtgruppe, Sichtgruppe], da = (ort: readonly [number, number, number], nach: readonly [number, number, number]): [boolean, boolean] => {
      const k = new PerspectiveCamera(54, 390 / 844, 0.1, 200); k.position.set(...ort); k.lookAt(...nach); k.updateMatrixWorld(); for (const g of [kasten, flug, kabel]) g.update(k); expect(kabel.inhalt.children.map((o) => o.name)).toEqual(['planetenkabel']); expect(fest.map((o) => [o.name, o.visible, o.parent])).toEqual([['planetentechnik', true, null], ['planetenhebel', true, null]]); raum = kabel.inhalt.visible; return [kasten.inhalt.visible, flug.visible && flug.inhalt.visible];
    };
    let raum = false;
    const P: [number, number, number] = [MITTE.x, MITTE.y, MITTE.z], VOR: [number, number, number] = [52, 4, 52.4];
    expect(da(VOR, P)).toEqual([true, false]); f.stelleInkursion(0.7, 0); expect(da(VOR, P)).toEqual([true, true]);
    expect(da(VOR, [40, 4, 52.4])).toEqual([false, false]); expect(da([15, 4, 40], P)).toEqual([false, false]); expect(da([20, 4, 12], P)).toEqual([false, false]);
    // Das Alien schaut von oben hinein, und durch die offene Tür der Küche sieht man ihn auch.
    expect(da([57, 70, 60], P)).toEqual([true, true]); expect(da([(TERRARIENTUER.von + TERRARIENTUER.bis) / 2, 4, 40], P)).toEqual([true, true]);
    // Die Kabel reichen durch den ganzen Raum: mit dem Rücken zu den Scheiben noch da, im Wohnzimmer nicht.
    da(VOR, [40, 4, 52.4]); expect(raum).toBe(true); da([20, 4, 12], [20, 4, 0]); expect(raum).toBe(false); da(VOR, P); expect(raum).toBe(true);
    f.entsorgen();
  });
  it.each([true, false])('das Vorwärmen findet alles, was erst die Inkursion zeigt: Es hält nichts davon versteckt als `visible` (fein: %s)', (fein) => {
    const f = new Planetenfenster(false, undefined, fein), k = new PerspectiveCamera(54, 390 / 844, 0.1, 200), gezeigt = new Set<unknown>();
    k.position.set(57, 70, 60); k.lookAt(MITTE.x, MITTE.y, MITTE.z); k.updateMatrixWorld();
    for (const t of f.teile) t.traverse((o) => { o.visible = true; });
    for (const t of f.teile) t.traverseVisible((o) => { if ('update' in o) (o as Sichtgruppe).update(k); });
    for (const t of f.teile) t.traverseVisible((o) => { if ((o as Mesh).isMesh) gezeigt.add((o as Mesh).material); });
    for (const u of [0.1, 0.3, 0.7, 0.97]) { f.stelleInkursion(u, 0); for (const t of f.teile) t.traverseVisible((o) => { if ((o as Mesh).isMesh) expect(gezeigt.has((o as Mesh).material), `${o.name} bei ${u}`).toBe(true); }); }
    f.entsorgen();
  });
  it('mit weniger Bewegung steht das Flackern', () => {
    const f = new Planetenfenster(true);
    f.stelleInkursion(0.775, 2);
    const hell = f.schein.material.uniforms.uHell!.value as number;
    f.stelleInkursion(0.775, 2.37);
    expect(f.schein.material.uniforms.uHell!.value).toBe(hell);
    expect(f.netz.material.uniforms.uFunk!.value).toBe(0);
    f.entsorgen();
  });
  it('der Hebel legt sich zwischen seinen beiden Anschlägen um den ganzen Winkel', () => {
    const f = new Planetenfenster();
    f.stelleHebel(0);
    const ab = f.hebel.netz.rotation.z;
    f.stelleHebel(1);
    expect(f.hebel.netz.rotation.z - ab).toBeCloseTo(P.hebel.winkel);
    f.stelleHebel(7);
    expect(f.hebel.netz.rotation.z - ab).toBeCloseTo(P.hebel.winkel);
    // Er sitzt auf dem Rand: außerhalb des Glases, innerhalb der Platte.
    expect(Math.abs(P.hebel.z - P.z)).toBeGreaterThan(P.glas);
    expect(Math.abs(P.hebel.z - P.z)).toBeLessThan(P.tisch);
    f.entsorgen();
  });
  it.each(['hoch', 'niedrig'] as const)('was bei Güte %s feststeht, steht über der Konsole, auf dem Tisch oder in der Stufe, und für das Alien bleibt über der Platte nur der dünne Rahmen', (guete) => {
    const alle = ecken(tisch(guete));
    const daneben = alle.filter(({ p: { x, y, z } }) => y > 0.06
      && !(Math.max(Math.abs(x - P.x), Math.abs(z - P.z)) <= P.tisch + 0.03 && y > P.boden - P.platte - 0.03)
      && !(Math.max(Math.abs(x - P.x), Math.abs(z - P.z)) <= KONSOLE.halb + 0.03)
      && !(Math.abs(x - S.x) <= S.b / 2 + 0.03 && Math.abs(z - S.z) <= S.t / 2 + 0.03 && y <= S.hoehe + 0.03));
    expect(daneben.slice(0, 4).map(({ p }) => p.toArray().map((v) => v.toFixed(2)).join(' '))).toEqual([]);
    // Alles Breite über den Büchern ist für das Alien weg; stehen bleiben nur Pfosten, Leisten und Eckkugeln am Rand des Glases.
    expect(alle.filter(({ gelenk, p }) => p.y > P.boden - P.platte - 0.03 && gelenk !== 'oben' && Math.max(Math.abs(p.x - P.x), Math.abs(p.z - P.z)) < P.glas - 0.2 && p.y > P.boden)).toEqual([]);
  });
  it.each(['hoch', 'niedrig'] as const)('bei Güte %s liegt nichts in einer Ebene mit etwas anderem', (guete) => {
    const t = tisch(guete), l = leereListe();
    sammle(l, t.gruppe, 'planet');
    expect(flackerstellen(fertigeListe(l))).toEqual([]);
  });
  it('kostet als festes Modell höchstens 3000 Dreiecke', () => {
    const t = tisch('hoch');
    expect(t.fertig.netze.reduce((s, n) => s + (n as Mesh).geometry.index!.count / 3, 0)).toBeLessThan(3000);
  });
});

it('bricht am Glasrand nur fein: Von der Mitte nach außen kommt kein Stück des Bildes zweimal', () => {
  for (const halb of [SCHEIBE.halb, (SCHEIBE.oben - SCHEIBE.unten) / 2]) {
    const wohin = (r: number) => { const t = Math.min(1, Math.max(0, (r - 1 + GLASRAND.breit) / GLASRAND.breit)), biegt = t * t * (3 - 2 * t); return r * halb - biegt * biegt * GLASRAND.zug; };
    for (let i = 1; i <= 400; i++) expect(wohin(i / 400) - wohin((i - 1) / 400)).toBeGreaterThan(0.3 * halb / 400);
  }
});

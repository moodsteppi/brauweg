/** Wie das Werkfeld über das Haus kommt. Gezeichnet wird hier nichts, nur mitgeschrieben, was wann drankäme. */
import { Bone, Group, PerspectiveCamera, Scene, type Object3D, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';

import { DURCHGAENGE, MOEBEL } from '@brauweg/schuhkarton-kern/jagd/arena';

import { Bastler } from '../../modelle/stil-haus';
import { baueHaus } from '../modelle/haus';
import { lose, losOrt } from '../modelle/klappern';
import { Werkbild } from './werkbild';
import { Werkfeld } from './werkfeld';

function stift() {
  const tat: string[] = [], namen = new Map<Object3D, string>();
  const r = {
    autoClear: true, breite: 800,
    render(s: Object3D) { tat.push(namen.get(s) ?? 'blende'); },
    clearDepth() { tat.push('tiefe'); },
    getDrawingBufferSize(v: { set(x: number, y: number): unknown }) { return v.set(r.breite, 400); },
    copyFramebufferToTexture() { tat.push('festhalten'); },
  };
  return { r: r as unknown as WebGLRenderer & { breite: number }, tat, namen, lies: (): string[] => tat.splice(0) };
}

describe('Das Werkbild', () => {
  it('auf dem Flug gilt die Tiefe des Hauses; davor zeichnet es das Haus nur noch einmal und danach nur sein Bild', () => {
    const { r, namen, lies } = stift(), bild = new Werkbild(), feld = new Werkfeld('kabel', false, 'niedrig'), haus = new Scene(), k = new PerspectiveCamera(), zeichneHaus = (): void => r.render(haus, k);
    namen.set(haus, 'haus').set(feld.szene, 'feld');
    bild.dazu(r, k, 0.016, false);
    expect(lies()).toEqual([]);
    bild.feld = feld;
    bild.dazu(r, k, 0.016, false);
    // Ein Stuhl, an dem die Kamera vorbeifliegt, steht noch davor.
    expect(lies()).toEqual(['feld']);
    bild.dazu(r, k, 0.016, true);
    expect(lies()).toEqual(['blende', 'tiefe', 'feld']);
    bild.allein(r, k, 0.016, zeichneHaus);
    expect(lies()).toEqual(['haus', 'festhalten', 'blende', 'tiefe', 'feld']);
    for (let i = 0; i < 3; i++) { bild.allein(r, k, 0.016, zeichneHaus); expect(lies()).toEqual(['blende', 'tiefe', 'feld']); }
    // Die Fläche ist eine andere geworden: Das alte Bild passt nicht mehr.
    r.breite = 500;
    bild.dazu(r, k, 0.016, true); lies();
    bild.allein(r, k, 0.016, zeichneHaus);
    expect(lies().slice(0, 2)).toEqual(['haus', 'festhalten']);
    expect(r.autoClear).toBe(true);
    // Danach wird es wieder hell, und dann ist nichts mehr davon da.
    bild.feld = null;
    for (let i = 0; i < 40; i++) bild.dazu(r, k, 0.016, false);
    lies(); bild.dazu(r, k, 0.016, false);
    expect(lies()).toEqual([]);
    feld.entsorgen(); bild.entsorgen();
  });

  it('nimmt dem Haus für dieses eine Bild, was im Werkfeld steht, und gibt es genau so zurück', () => {
    const bild = new Werkbild(), k = new Bastler(), haus = new Group(), traeger = k.gelenk('kueche'), kessel = MOEBEL.find((m) => m.art === 'kessel')!, topf = MOEBEL.find((m) => m.art === 'topf')!;
    for (const m of [kessel, topf]) lose(k, traeger, { art: 'steht', ort: { x: m.x, y: 5.5, z: m.z }, weit: 1, hoch: 1 }, () => undefined);
    const [, amKessel, amTopf] = k.gelenke as [Bone, Bone, Bone], regal = new Bone();
    regal.name = 'sabotage-regal';
    haus.add(traeger, amKessel, amTopf, regal);
    amKessel.matrix.makeRotationX(0.1);
    const vorher = amKessel.matrix.clone(), weg = (): string[] => { const l: string[] = []; bild.ohneErsetztes(haus, () => haus.traverse((o) => { if ((o as Bone).isBone && o.matrix.determinant() === 0) l.push(o === amKessel ? 'kessel' : o === amTopf ? 'topf' : o.name); })); return l; };
    expect(weg()).toEqual([]);
    for (const [spiel, was] of [['kessel', 'kessel'], ['suppe', 'topf'], ['teller', 'sabotage-regal'], ['socken', undefined]] as const) { bild.feld = { spiel } as Werkfeld; expect(weg(), spiel).toEqual(was ? [was] : []); }
    expect(amKessel.matrix.equals(vorher)).toBe(true);
    bild.entsorgen();
  });

  it('am echten Haus fehlen beim Müll genau die zwei Tonnendeckel und vor dem Klo dessen Deckel, sonst nichts', () => {
    const bild = new Werkbild(), haus = baueHaus({ guete: 'niedrig' });
    // Manches im Haus ist ohnehin gerade unsichtbar; es zählt nur, was dazukommt.
    const fort = (): Bone[] => { const l: Bone[] = []; bild.ohneErsetztes(haus.gruppe, () => haus.gruppe.traverse((o) => { if ((o as Bone).isBone && o.matrix.determinant() === 0) l.push(o as Bone); })); return l; }, vorher = new Set(fort());
    bild.feld = { spiel: 'muell' } as Werkfeld;
    expect(fort().filter((b) => !vorher.has(b)).map((b) => losOrt(b)?.x)).toEqual([42.9, 44.75]);
    // Vor dem Klo ist es der offene Deckel, an dessen Stelle der vom Spiel klappt.
    bild.feld = { spiel: 'harpune' } as Werkfeld;
    expect(fort().filter((b) => !vorher.has(b)).map((b) => b.name)).toEqual([`teil-${DURCHGAENGE.find((d) => d.art === 'toilette')!.nr}-0`]);
    haus.entsorgen(); bild.entsorgen();
  });
});

/**
 * Flackert etwas? Liegen zwei Flächen in derselben Ebene übereinander, sieht man mal die eine, mal die andere, sobald sich die Kamera rührt. Diese Probe geht alle
 * Netze durch, wie die Szene sie zeichnet, und nennt jede Stelle mit Ort, Farben und Größe. Wer hier etwas findet: Die beiden trennen (ein, zwei Zentimeter reichen
 * überall) oder weglassen, was hinten liegt. Ein Versatz im Stoff hülfe nur in eine Richtung.
 */
import { Group, InstancedBufferGeometry, Mesh, PerspectiveCamera, ShaderChunk, ShaderLib, type LOD, type Material, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { DINGE, DURCHGAENGE, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HEBTUM, KNALLUM, LOSUM } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { BRETTER } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { stadtOrt } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { TUNNELNETZE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangZustand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FARBEIMER, FEHLSTART } from '@brauweg/schuhkarton-kern/jagd/werte';

import { amBoden, Bastler, FLECK, lage, type Anstrich } from '../../modelle/stil-haus';
import { insBild } from '../ebene';
import { baueDinge } from './dinge';
import { fertigeListe, flackerstellen, leereListe, sammle } from './flackersuche';
import { baueFlitzer } from './flitzer';
import { kasten } from './formen';
import { baueHaus } from './haus';
import { baueRohre } from './rohrbau';
import { baueStadt } from './stadt';
import { baueTunnel } from './tunnelbau';

const stellen = (teile: readonly Object3D[], ...da: [] | [() => boolean]): string[] => { const l = leereListe(); for (const t of teile) sammle(l, t, t.name); return flackerstellen(fertigeListe(l), ...da); };
/** Im Tunnel, im Rohr und am Wagen kommt die Kamera überall hin. */
const ueberall = (): boolean => true;

/** Haus und Sachen darin, wie sie nach drei Sekunden stehen. Verriegelte Ausgänge hat das Alien geflickt: Dann klebt noch etwas mehr daran (waffenspur.ts). */
function runde(rolle: 'mensch' | 'alien', guete: 'hoch' | 'niedrig', zustand: DurchgangZustand, kaputt = false): string[] {
  const h = baueHaus({ guete }), d = baueDinge({ guete });
  h.ansicht(rolle);
  h.durchgaenge(DURCHGAENGE.map(({ nr, hinaus }) => ({ nr, zustand, riegel: 3, auf: 0, fortschritt: 0, farbe: hinaus && zustand !== 'zu' ? 0 : null, drin: false, ...(hinaus && zustand === 'verriegelt' && { geflickt: true as const }) })));
  for (let i = 0; i < 90; i++) h.aktualisieren(1 / 30);
  d.stelle({ dinge: DINGE.map(({ nr, x, z }) => ({ nr, x, z, lage: kaputt ? 'kaputt' : 'steht', seit: 0, von: { x, z } })), zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] });
  const l = stellen([h.gruppe, d.gruppe]);
  h.entsorgen(); d.entsorgen();
  return l;
}

describe('Nichts liegt in einer Ebene mit etwas anderem', () => {
  it('die Suche findet, was flackert, und nur das', () => {
    const probe = (bau: (k: Bastler) => void): string[] => { const k = new Bastler(), g = new Group(); g.name = 'probe'; k.bei(lage(21, 0, 11), () => bau(k)); const f = k.fertig(g, 'niedrig'), l = stellen([g]); f.entsorgen(); return l; };
    const rot = { farbe: '#c2604f' }, blau = { farbe: '#5f97a8' }, brett = (k: Bastler, wo: number, a: Anstrich): void => k.bei(amBoden(0, wo, 0), () => k.blatt(kasten(1, 1), a));
    expect(probe((k) => { brett(k, 1, rot); brett(k, 1, blau); })).toHaveLength(1);
    expect(probe((k) => { brett(k, 1, rot); brett(k, 1.0005, blau); }), 'ein halber Millimeter reicht nicht').toHaveLength(1);
    expect(probe((k) => { brett(k, 1, rot); brett(k, 1.02, blau); }), 'zwei Zentimeter reichen').toEqual([]);
    expect(probe((k) => { brett(k, 1, rot); brett(k, 1, rot); }), 'dasselbe zweimal sieht niemand').toEqual([]);
    expect(probe((k) => { k.quader(2, 2, 2, { farbe: '#dba63c' }); brett(k, 1, rot); brett(k, 1, blau); }), 'in einer Kiste sieht es niemand').toEqual([]);
    expect(probe((k) => { k.quader(1, 1, 1, rot); k.bei(lage(0, 1, 0), () => k.quader(1, 1, 1, blau)); }), 'eine Kiste auf der anderen').toEqual([]);
    // Schatten und Scheine rückt ihr Stoff ein paar Millimeter zur Kamera hin: Dicht unter einem Blatt kommen sie mal hindurch und mal nicht.
    const mitSchein = (wo: number) => (k: Bastler): void => { brett(k, 1, rot); k.bei(amBoden(0, 1 + wo, 0), () => k.fleck(FLECK.schein, 0.8, 0.8, '#5f97a8', 0.5, 0.5)); };
    expect(probe(mitSchein(-0.004)), 'ein Schein vier Millimeter darunter').toHaveLength(1);
    expect(probe(mitSchein(-0.012)), 'zwölf Millimeter darunter').toEqual([]);
    expect(probe(mitSchein(0.004)), 'darüber').toEqual([]);
  });
  it.each([['mensch', 'niedrig', 'zu'], ['mensch', 'hoch', 'offen'], ['alien', 'niedrig', 'offen'], ['mensch', 'hoch', 'verriegelt'], ['mensch', 'niedrig', 'zu', true]] as const)('im Haus und im Garten: %s, Güte %s, Ausgänge %s', (rolle, guete, zustand, kaputt?: boolean) => {
    expect(runde(rolle, guete, zustand, kaputt)).toEqual([]);
  }, 240_000);
  it.each([['mensch', 'offen'], ['alien', 'verstopft']] as const)('nach dem Fehlstart: %s. Das Loch im Rolltor ist %s, das Raumschiff liegt schief, das Seil hängt', (rolle, wie) => {
    const h = baueHaus({ guete: 'hoch' }), stand = { seil: 1, flugzeug: 0, fehlstarts: 2, start: 5, loch: 5 + FEHLSTART.kracht, gummi: wie === 'verstopft' ? 30 : null, bretter: BRETTER.map(() => ({ knarrt: null, kippt: null })) };
    h.ansicht(rolle);
    for (let i = 0; i < 90; i++) { h.flieger(stand, 40 + i / 30, null); h.aktualisieren(1 / 30); }
    expect(stellen([h.gruppe])).toEqual([]);
    h.entsorgen();
  }, 240_000);
  // Das Ziegeldach gibt es nur für eine Kamera draußen, und von jeder aus nur die Seiten, die zu ihr schauen: deshalb zwei, über Eck.
  it.each(['hoch', 'niedrig'] as const)('am Haus von außen, mit Dach: Güte %s', (guete) => {
    const h = baueHaus({ guete }), dach = h.gruppe.getObjectByName('ziegeldach') as LOD;
    h.ansicht('mensch');
    for (const [x, z] of [[130, -60], [-60, 130]] as const) {
      const k = new PerspectiveCamera(60, 1.6, 0.1, 500);
      k.position.set(x, 40, z); k.lookAt(34, 14, 30); k.updateMatrixWorld(true);
      h.aktualisieren(1 / 30); dach.update(k);
      expect(stellen([h.gruppe], ueberall).filter((s) => /ziegeldach/.test(s)), `von ${x}, ${z}`).toEqual([]);
    }
    h.entsorgen();
  }, 240_000);
  it.each(['hoch', 'niedrig'] as const)('an allem, was der Alien hochhebt: Güte %s', (guete) => {
    const d = baueDinge({ guete });
    d.stelle({ dinge: DINGE.map(({ nr, x, z }) => ({ nr, x, z, lage: 'gehoben', seit: 0, von: { x, z } })), zeit: 10, hand: () => null, gemeint: [], werkzeuge: [] });
    expect(stellen([d.gruppe], ueberall)).toEqual([]);
    d.entsorgen();
  }, 240_000);
  it('während die Sabotagen laufen', () => {
    const h = baueHaus({ guete: 'hoch' });
    h.ansicht('mensch');
    for (const t of [1.5, 4, 9]) {
      h.sabotagen(STREICHE.map(({ nr }) => ({ nr, bereit: false, t })), new Set(), 1 / 30);
      h.aktualisieren(1 / 30);
      expect(stellen([h.gruppe]), `nach ${t} s`).toEqual([]);
    }
    h.entsorgen();
  }, 240_000);
  it('während der Farbeimer kippt, unten liegt und der nächste hinaufkommt', () => {
    const h = baueHaus({ guete: 'hoch' });
    h.ansicht('mensch');
    for (const [lage, t] of [['kippt', LOSUM - 0.1], ['liegt', KNALLUM + 2], ['winde', HEBTUM + 0.3], ['winde', FARBEIMER.pause - 1]] as const) {
      h.eimer({ lage, seit: 0, mal: 1 }, t);
      h.aktualisieren(1 / 30);
      expect(stellen([h.gruppe]), `nach ${t} s`).toEqual([]);
    }
    h.entsorgen();
  }, 240_000);
  it('was man von hinten sieht, weicht hinter das zurück, woran es stößt: mehr, als die Tiefe dort auflöst, und weniger, als ein Blatt über seinem Grund liegt', () => {
    const k = new Bastler(), g = new Group();
    k.quader(1, 1, 1, { farbe: '#dba63c' });
    const f = k.fertig(g, 'niedrig'), s = { uniforms: {}, vertexShader: ShaderLib.toon.vertexShader, fragmentShader: ShaderLib.toon.fragmentShader };
    let stoff: Material | null = null;
    g.traverse((o) => { if (o.name === 'flaechen') stoff = (o as Mesh).material as Material; });
    stoff!.onBeforeCompile(s as never, null as never);
    f.entsorgen();
    const zahlen = /#include <project_vertex>\s+float hinten = dot\(normalize\(transformedNormal\), mvPosition\.xyz\)[^]*?if \(hinten > 0\.0\) gl_Position = .*min\(\(([\d.]+) \+ ([\d.]+) \* fernab\) \/ hinten/.exec(s.vertexShader);
    expect(zahlen).not.toBeNull();
    // Diese beiden Namen kommen aus three.js: Hießen sie nach einem Wechsel der Version anders, bliebe das Bild schwarz.
    expect(ShaderChunk.defaultnormal_vertex).toContain('vec3 transformedNormal');
    expect(ShaderChunk.project_vertex).toContain('vec4 mvPosition');
    for (const d of [0.3, 1, 3, 10, 25, 40]) {
      const zurueck = +zahlen![1]! + +zahlen![2]! * d, stufe = (d * d) / (0.12 * 2 ** 24);
      expect(zurueck, `${d} m`).toBeGreaterThan(1.5 * stufe);
      expect(zurueck, `${d} m`).toBeLessThan(0.003);
    }
  });
  it('in jedem Tunnel', () => {
    const m = baueTunnel({ guete: 'hoch' });
    for (const [netz, n] of TUNNELNETZE.entries()) { m.stelle({ netz, figur: n.loecher[0]!, zeit: 5, hand: null, welle: null }); expect(stellen([m.gruppe], ueberall), `Netz ${netz}`).toEqual([]); }
    m.entsorgen();
  }, 240_000);
  it('in den Rohren und am Flitzer', () => {
    const m = baueRohre({ guete: 'hoch' }), f = baueFlitzer({ guete: 'hoch' });
    m.stelle({ figur: ROHRLOECHER[0]!, zeit: 5, hand: null, welle: null } as unknown as Parameters<typeof m.stelle>[0]); f.gruppe.visible = true;
    expect(stellen([m.gruppe], ueberall)).toEqual([]);
    expect(stellen([f.gruppe], ueberall)).toEqual([]);
    m.entsorgen(); f.entsorgen();
  }, 240_000);
  // Jeder Wurf stellt andere Häuser und Läden nebeneinander.
  it.each([7, 4, 6, 23])('in der Tropfstadt unter der Wanne, Wurf %s', (wurf) => {
    const m = baueStadt({ guete: 'hoch' });
    m.bereite(wurf, true);
    // Ein Blick über die ganze Stadt, damit Boot und Räder dort stehen, wo sie hingehören.
    const kamera = new PerspectiveCamera(100, 2, 0.1, 200), mitte = insBild(stadtOrt(4, 0.5, 2.6)), von = insBild(stadtOrt(-2.2, 4.4, 5.6));
    kamera.position.set(von.x, von.y, von.z); kamera.lookAt(mitte.x, mitte.y, mitte.z); kamera.updateMatrixWorld(true);
    m.gruppe.updateMatrixWorld(true);
    m.stelle({ zeit: 3, lage: { wurf, druck: 0.4, fund: { art: 'murmel', ort: 4, mensch: null, fertig: false }, unruhe: {} }, frontWeg: 0, figur: mitte, kamera, menschen: [{ id: 0, ort: mitte, tempo: 0 }] }, 0.05);
    const l = leereListe();
    // Die Käfer stellt erst der Shader an ihren Platz, hier säßen sie alle aufeinander.
    sammle(l, m.gruppe, 'stadt', (o) => !(o instanceof Mesh && o.geometry instanceof InstancedBufferGeometry));
    expect(flackerstellen(fertigeListe(l), ueberall)).toEqual([]);
    m.entsorgen();
  }, 240_000);
});

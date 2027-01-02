// @vitest-environment jsdom
/** Käfig, Seil, Bretter, Steigrohr und Rolltor: was in welchem Augenblick da ist, und dass es dort steht, wo die Regeln es haben. */
import { Group, Vector3, type Bone, type SkinnedMesh } from 'three';
import { describe, expect, it } from 'vitest';

import { FLIEGERWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BRETTER_MASS as BRETTER, DECKENRING_MASS as DECKENRING, KAEFIG_MASS as KAEFIG, LOCH_MASS as LOCH, ROLLTOR_MASS as ROLLTOR, STEIGROHR_MASS as STEIGROHR } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { DurchgangSicht, Fliegerstand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FLIEGER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Bastler } from '../../modelle/stil-haus';
import { HAKENFLUG } from '../klang/fliegerklaenge';
import { brettlage, Fliegerecke } from './fliegerecke';
import type { Abteil, Haus, Ort } from './formen';

const ORTE: readonly Ort[] = ['schlafzimmer', 'flur', 'wohnzimmer', 'kueche', 'garage', 'garten'];
const leeresHaus = (): Haus => Object.fromEntries(ORTE.map((o): [Ort, Abteil] => { const k = new Bastler(), je = (was: string): Bone => k.gelenk(`${was}-${o}`); return [o, { k, boden: je('boden'), fest: je('fest'), oben: je('oben'), wand: je('wand'), flach: je('flach') } as unknown as Abteil]; })) as Haus;
const STAND: Fliegerstand = { seil: null, flugzeug: 0, fehlstarts: 0, start: null, loch: null, gummi: null, bretter: [{ knarrt: null, kippt: null }, { knarrt: null, kippt: null }] };
const kaefig = (mehr: Partial<DurchgangSicht>): DurchgangSicht[] => [{ nr: FLIEGERWEG.nr, zustand: 'verriegelt', riegel: 4, auf: 0, fortschritt: 0, farbe: 4, drin: true, ...mehr }];

function baue() {
  const h = leeresHaus(), ecke = new Fliegerecke(h, true), gruppe = new Group(), fertig = h.garage.k.fertig(gruppe, 'niedrig', 0.9);
  const gelenk = (name: string): Bone => h.garage.k.gelenke.find((b) => b.name === name)!;
  /** Alle Eckpunkte an diesen Gelenken, in den Maßen des Kerns. */
  const punkte = (passt: RegExp): Vector3[] => {
    for (const b of h.garage.k.gelenke) b.matrixWorldNeedsUpdate = true;
    gruppe.updateMatrixWorld(true);
    const aus: Vector3[] = [];
    gruppe.traverse((o) => {
      const n = o as SkinnedMesh;
      if (!n.isSkinnedMesh) return;
      const { position: ort, skinIndex: an } = n.geometry.attributes;
      for (let i = 0; i < ort!.count; i++) { const b = n.skeleton.bones[an!.getX(i)]!; if (passt.test(b.name)) aus.push(new Vector3().fromBufferAttribute(ort as never, i).applyMatrix4(b.matrix)); }
    });
    return aus;
  };
  const weg = (tief = 0): Set<string> => new Set([...ecke.verborgen(tief)].map((b) => b.name));
  const lauf = (s: number, tief = 0): void => { for (let t = 0; t < s; t += 0.05) ecke.aktualisieren(0.05, tief); };
  return { ecke, gelenk, punkte, weg, lauf, ende: () => fertig.entsorgen() };
}

describe('Die Ecke mit dem Papierflugzeug', () => {
  it('der Käfig steht, wo man anstößt, und für das Alien ist er so niedrig wie andere Möbel', () => {
    const { ecke, punkte, lauf, ende } = baue();
    ecke.setze(kaefig({})); ecke.setzeStand(STAND, 10, null); lauf(1);
    const p = punkte(/^kaefig$/);
    expect(Math.min(...p.map((e) => e.x))).toBeGreaterThan(KAEFIG.x - KAEFIG.b / 2 - 0.2);
    expect(Math.max(...p.map((e) => e.x))).toBeLessThan(KAEFIG.x + KAEFIG.b / 2 + 0.35);
    expect(Math.max(...p.map((e) => e.z))).toBeLessThan(KAEFIG.z + KAEFIG.t / 2 + 0.2);
    expect(Math.max(...punkte(/^(kaefig|kaefigtuer-.|hakenkanone|haken-geladen)$/).map((e) => e.y))).toBeGreaterThan(KAEFIG.hoehe - 0.1);
    lauf(1, 1);
    expect(Math.max(...punkte(/^(kaefig|kaefigtuer-.|hakenkanone|haken-geladen)$/).map((e) => e.y))).toBeLessThan(2.9);
    ende();
  });
  it('jedes geknackte Schloss fällt ab, und offen schwingen die Türen auf und die Kanone schaut zum Ring', () => {
    const { ecke, gelenk, lauf, ende } = baue();
    ecke.setze(kaefig({})); ecke.setzeStand(STAND, 10, null); lauf(0.1);
    const zu = gelenk('kaefigtuer-0').matrix.clone();
    ecke.setze(kaefig({ zustand: 'offen' })); lauf(2);
    expect(gelenk('kaefigtuer-0').matrix.equals(zu)).toBe(false);
    const m = gelenk('hakenkanone').matrix, von = new Vector3(0, 0, 0).applyMatrix4(m), hin = new Vector3(0, 0, 1).applyMatrix4(m).sub(von), ring = new Vector3(DECKENRING.x, DECKENRING.y, DECKENRING.z).sub(von).normalize();
    expect(hin.normalize().distanceTo(ring)).toBeLessThan(0.02);
    ende();
  });
  it('das Seil hängt erst nach dem Treffer, von der Decke fast bis zum Boden, und dann steckt in der Kanone kein Haken mehr', () => {
    const { ecke, punkte, weg, lauf, ende } = baue();
    ecke.setze(kaefig({ zustand: 'offen' })); ecke.setzeStand(STAND, 10, null); lauf(1);
    expect(weg().has('kletterseil')).toBe(true);
    expect(weg().has('haken-geladen')).toBe(false);
    // Der Haken sitzt sofort in voller Größe im Ring, das Seil fällt erst noch herunter.
    const hoch = (teil: RegExp): number => { const y = punkte(teil).map((e) => e.y); return Math.max(...y) - Math.min(...y); };
    ecke.setzeStand({ ...STAND, seil: 10 }, 10 + HAKENFLUG + 0.03, null); lauf(0.01);
    expect(weg().has('seilhaken')).toBe(false);
    expect(hoch(/^seilhaken$/)).toBeGreaterThan(0.9); expect(hoch(/^kletterseil$/)).toBeLessThan(1);
    ecke.setzeStand({ ...STAND, seil: 10 }, 12, null); lauf(1);
    expect(weg().has('kletterseil')).toBe(false);
    expect(weg().has('haken-geladen')).toBe(true);
    const y = punkte(/^kletterseil$/).map((e) => e.y);
    expect(Math.min(...y)).toBeLessThan(0.5);
    expect(Math.max(...y)).toBeGreaterThan(DECKENRING.y - 0.5);
    ende();
  });
  it('nach dem Abflug ist das Brett leer, bis ein neues Papierflugzeug dahängt', () => {
    const { ecke, weg, lauf, ende } = baue();
    ecke.setzeStand({ ...STAND, flugzeug: 100 + FLIEGER.neues }, 101, null); lauf(0.2);
    expect(weg().has('papierflieger')).toBe(true);
    ecke.setzeStand({ ...STAND, flugzeug: 100 + FLIEGER.neues }, 100 + FLIEGER.neues + 1, null); lauf(0.2);
    expect(weg().has('papierflieger')).toBe(false);
    ende();
  });
  it('die Bretter liegen eben da, wo man steht; für das Alien bleibt nur der Rand', () => {
    const { ecke, punkte, weg, lauf, ende } = baue();
    ecke.setzeStand(STAND, 10, null); lauf(0.1);
    for (const b of BRETTER) {
      const p = punkte(new RegExp(`^luftbrett-${b.name}$`)), oben = p.filter((e) => Math.abs(e.y - b.y) < 0.06);
      expect(Math.min(...oben.map((e) => e.x))).toBeCloseTo(b.x - b.b / 2, 0);
      expect(Math.max(...oben.map((e) => e.z))).toBeCloseTo(b.z + b.t / 2, 0);
      expect(weg(0).has(`luftbrett-geist-${b.name}`)).toBe(true);
      expect(weg(1).has(`luftbrett-${b.name}`)).toBe(true);
      expect(weg(1).has(`luftbrett-geist-${b.name}`)).toBe(false);
    }
    ende();
  });
  it('vor dem Kippen zittert ein Brett, dann hängt es an der freien Kante hinunter und kommt wieder hoch', () => {
    for (const [i, b] of BRETTER.entries()) {
      const mit = (s: { knarrt: number | null; kippt: number | null }, zeit: number): number => new Vector3(b.x + (b.weg.x * b.b) / 2, b.y, b.z).applyMatrix4(brettlage(i, { bretter: BRETTER.map((_, j) => (j === i ? s : { knarrt: null, kippt: null })) }, zeit, true)).y - b.y;
      expect(mit({ knarrt: null, kippt: null }, 5)).toBeCloseTo(0, 5);
      expect(mit({ knarrt: 0, kippt: null }, 5)).toBeLessThan(-0.05);
      expect(mit({ knarrt: 0, kippt: null }, 5)).toBeGreaterThan(-0.3);
      expect(mit({ knarrt: null, kippt: 0 }, 1)).toBeLessThan(-0.9);
      expect(mit({ knarrt: null, kippt: 0 }, 4)).toBeCloseTo(0, 5);
    }
  });
  it('das Steigrohr reicht vom Boden bis unter das Dach, und seine Öffnungen zeigen zum Zimmer', () => {
    const { punkte, ende } = baue(), p = punkte(/^(steigrohr|fest-garage)$/).filter((e) => Math.hypot(e.x - STEIGROHR.x, e.z - STEIGROHR.z) < STEIGROHR.radius + 0.4);
    expect(Math.min(...p.map((e) => e.y))).toBeLessThan(0.05);
    expect(Math.max(...p.map((e) => e.y))).toBeGreaterThan(STEIGROHR.hoehe - 0.1);
    // Vor beiden Öffnungen ist auf Körperhöhe nichts im Weg.
    for (const y of [0, STEIGROHR.oben.y]) expect(p.filter((e) => e.y > y + 0.3 && e.y < y + 1.2 && e.z < STEIGROHR.z - STEIGROHR.radius * 0.75 && Math.abs(e.x - STEIGROHR.x) < 0.3)).toEqual([]);
    ende();
  });
});

describe('Das Rolltor', () => {
  it('ist heil, bis das Schiff hineinkracht; danach ist genau dort offen, wo man hindurchfliegt, für jeden, der hinschaut', () => {
    const { ecke, punkte, weg, lauf, ende } = baue();
    ecke.setzeStand(STAND, 10, null); lauf(0.1);
    expect(ecke.loch).toBe(false);
    expect([...weg()].filter((n) => n.startsWith('rolltor'))).toEqual(expect.arrayContaining(['rolltor-loch', 'rolltor-rand', 'rolltor-truemmer']));
    ecke.setzeStand({ ...STAND, loch: 9, start: 6, fehlstarts: 2 }, 10, null); lauf(0.1);
    expect(ecke.loch).toBe(true);
    expect(weg().has('rolltor-heil')).toBe(true);
    const imWeg = punkte(/^rolltor-(loch|rand)$/).filter((e) => Math.abs(e.x - ROLLTOR.x) < 0.25 && Math.hypot((e.y - LOCH.y) / LOCH.hoch, (e.z - LOCH.z) / LOCH.breit) < 0.97);
    expect(imWeg.map((e) => `${e.x.toFixed(2)} ${e.y.toFixed(2)} ${e.z.toFixed(2)}`)).toEqual([]);
    expect(weg().has('rolltor-gummi')).toBe(true);
    ende();
  });
  it('mit Kaugummi verstopft ist es ganz zu, und platzt er, ist es wieder offen', () => {
    const { ecke, punkte, weg, lauf, ende } = baue(), offen = { ...STAND, loch: 9, start: 6, fehlstarts: 2 };
    ecke.setzeStand({ ...offen, gummi: 9.5 }, 10, null); lauf(0.1);
    expect(weg().has('rolltor-gummi')).toBe(false);
    // Rundherum steht die Blase über den Rand des Lochs hinaus.
    const p = punkte(/^rolltor-gummi$/);
    expect(Math.max(...p.map((e) => e.y))).toBeGreaterThan(LOCH.y + LOCH.hoch);
    expect(Math.min(...p.map((e) => e.z))).toBeLessThan(LOCH.z - LOCH.breit);
    expect(Math.max(...p.map((e) => e.z))).toBeGreaterThan(LOCH.z + LOCH.breit);
    ecke.setzeStand(offen, 11, null); lauf(0.1);
    expect(weg().has('rolltor-gummi')).toBe(true);
    ende();
  });
});

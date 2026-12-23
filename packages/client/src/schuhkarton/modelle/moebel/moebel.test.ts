// @vitest-environment node
/**
 * Wacht über das, was man den Möbeln im Bild erst spät ansieht: Maße, ebene
 * Stapelflächen, Kosten je Stück und dass nichts im Speicher liegen bleibt.
 */
import { Box3, Matrix4, Mesh, Vector3, type BufferGeometry, type SkinnedMesh } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { baueMoebel, MOEBELARTEN, type Guete, type MoebelArt, type Moebelmodell, type MoebelZustand } from '../moebel';
import { MASSE } from './masse';

const GUETEN: Guete[] = ['hoch', 'niedrig'];
const ZUSTAENDE: MoebelZustand[] = ['normal', 'gezogen', 'verdeckt', 'offen', 'wackelt'];
/** Zeichenfläche am Handy: 120.000 Dreiecke fürs ganze Bild, rund 25 Möbel, dazu Haus, Alien und Menschen. */
const DREIECKE_NIEDRIG = 1900;
const DREIECKE_HOCH = 4200;

const offen: Moebelmodell[] = [];
const baue = (art: MoebelArt, guete: Guete = 'hoch'): Moebelmodell => { const m = baueMoebel(art, { guete }); offen.push(m); return m; };
afterEach(() => { for (const m of offen.splice(0)) m.entsorgen(); });

const netze = (m: Moebelmodell): Mesh[] => {
  const aus: Mesh[] = [];
  m.gruppe.traverseVisible((o) => { if (o instanceof Mesh) aus.push(o); });
  return aus;
};
const laufe = (m: Moebelmodell, sekunden: number): void => { for (let k = 0; k < sekunden * 60; k++) m.aktualisieren(1 / 60); };
/** Alle Ecken der Farbflächen (ohne Umrisslinie) in Weltmaßen, mit Knochen. */
function ecken(m: Moebelmodell): Vector3[] {
  m.gruppe.updateMatrixWorld(true);
  return netze(m).flatMap((n) => {
    const g = n.geometry, index = g.getIndex()!, da = new Set<number>();
    (n as SkinnedMesh).skeleton?.update();
    for (let k = 0; k < (g.userData.flaeche as number); k++) da.add(index.getX(k));
    return [...da].map((e) => n.getVertexPosition(e, new Vector3()).applyMatrix4(n.matrixWorld));
  });
}
const kasten = (m: Moebelmodell): Box3 => new Box3().setFromPoints(ecken(m));

describe.each(GUETEN)('Möbel in Güte %s', (guete) => {
  it.each(MOEBELARTEN)('%s: Form, Maß und Kosten stimmen', (art) => {
    const m = baue(art, guete), [b, t, h] = MASSE[art];
    expect(m.masse).toEqual({ b, t, h });
    expect(netze(m)).toHaveLength(1);
    const g = netze(m)[0]!.geometry as BufferGeometry;
    for (const name of ['position', 'normal', 'color', 'aLinie']) expect([...g.getAttribute(name).array].every(Number.isFinite), name).toBe(true);
    expect(g.getIndex()!.count / 3).toBeLessThan(guete === 'hoch' ? DREIECKE_HOCH : DREIECKE_NIEDRIG);

    const { min, max } = kasten(m), luft = 0.03;
    expect(max.y).toBeLessThanOrEqual(h + luft);
    // Mindestens fast so hoch wie angesagt: Sonst schwebt, was darauf steht.
    expect(max.y).toBeGreaterThan(h - 0.03);
    if (art !== 'turmseil') expect(min.y).toBeGreaterThanOrEqual(-0.012);
    expect(Math.max(max.x, -min.x)).toBeLessThanOrEqual(b / 2 + luft);
    // Die Scheiben der Pappfigur brauchen von oben die Tiefe eines Menschen.
    expect(Math.max(max.z, -min.z)).toBeLessThanOrEqual(art === 'pappfigur' ? 0.25 : t / 2 + luft);
  });

  it.each(MOEBELARTEN)('%s: hält in jedem Zustand Boden und Zahlen', (art) => {
    for (const z of ZUSTAENDE) {
      const m = baue(art, guete);
      m.aktualisieren(1 / 60);
      m.zustand(z);
      for (let k = 0; k < 8; k++) {
        laufe(m, 0.15);
        const { min, max } = kasten(m);
        expect(Number.isFinite(min.y + max.y), z).toBe(true);
        if (art !== 'turmseil') expect(min.y, `${z} taucht in den Boden`).toBeGreaterThan(-0.045);
      }
    }
  });
});

describe('Stapeln', () => {
  it.each(['tisch', 'kommode', 'hocker', 'kiste', 'lieferkiste', 'sofa', 'fernseher', 'buch', 'stuhl'] as const)('%s trägt oben eben und auf voller Höhe', (art) => {
    const m = baue(art), h = MASSE[art][2], oben = ecken(m).filter((p) => p.y > h - 0.02);
    const flaeche = new Box3().setFromPoints(oben), g = flaeche.getSize(new Vector3());
    expect(Math.max(...oben.map((p) => p.y))).toBeCloseTo(h, 1);
    expect(g.x).toBeGreaterThan(MASSE[art][0] * 0.75);
  });
});

describe('Zustände', () => {
  it('wechselt weich statt zu springen', () => {
    for (const [art, z] of [['schrank', 'offen'], ['tisch', 'gezogen'], ['kommode', 'offen'], ['kiste', 'offen']] as const) {
      const m = baue(art);
      m.aktualisieren(1 / 60);
      let vorher = ecken(m), groesster = 0, gesamt = 0;
      const start = vorher;
      m.zustand(z);
      for (let k = 0; k < 120; k++) {
        m.aktualisieren(1 / 60);
        const jetzt = ecken(m);
        jetzt.forEach((p, e) => { groesster = Math.max(groesster, p.distanceTo(vorher[e]!)); gesamt = Math.max(gesamt, p.distanceTo(start[e]!)); });
        vorher = jetzt;
      }
      expect(gesamt, art).toBeGreaterThan(0.05);
      expect(groesster, art).toBeLessThan(gesamt * 0.25);
    }
  });

  it('findet nach jedem Zustand genau in die Ruhelage zurück', () => {
    for (const art of MOEBELARTEN.filter((a) => a !== 'turmseil')) {
      const m = baue(art, 'niedrig');
      m.aktualisieren(1 / 60);
      const ruhe = ecken(m);
      for (const z of ZUSTAENDE.slice(1)) {
        m.zustand(z);
        laufe(m, 0.7);
        m.zustand('normal');
        laufe(m, 4);
        expect(netze(m), `${art} ${z}`).toHaveLength(1);
        const weg = Math.max(...ecken(m).map((p, e) => p.distanceTo(ruhe[e]!)));
        expect(weg, `${art} nach ${z}`).toBeLessThan(0.002);
      }
    }
  });

  it('verdeckt: die Decke umschließt das Möbel und kostet genau einen Aufruf mehr', () => {
    for (const art of MOEBELARTEN) {
      const m = baue(art), vorher = kasten(m);
      m.aktualisieren(1 / 60);
      m.zustand('verdeckt');
      laufe(m, 3);
      const frei = art === 'bodenloch' || art === 'turmseil';
      expect(netze(m), art).toHaveLength(frei ? 1 : 2);
      if (!frei) expect(kasten(m).max.y, art).toBeGreaterThan(vorher.max.y);
    }
  });

  it('zieht Teppich und Decke am Rand hoch, ohne dass sich Flächen quer spannen', () => {
    for (const art of ['teppich', 'decke'] as const) {
      const m = baue(art);
      const laengste = (): number => {
        const n = netze(m)[0] as SkinnedMesh, index = n.geometry.getIndex()!;
        m.gruppe.updateMatrixWorld(true);
        n.skeleton.update();
        const p = Array.from({ length: n.geometry.getAttribute('position').count }, (_, e) => n.getVertexPosition(e, new Vector3()));
        let l = 0;
        for (let k = 0; k < index.count; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) l = Math.max(l, p[index.getX(k + a)]!.distanceTo(p[index.getX(k + b)]!));
        return l;
      };
      expect(laengste(), art).toBeLessThan(0.9);
      m.zustand('gezogen');
      expect(kasten(m).max.y, art).toBeGreaterThan(0.2);
      expect(laengste(), art).toBeLessThan(0.9);
    }
  });

  it('bleibt ruhig, wenn die Szene denselben Zustand in jedem Bild meldet', () => {
    const [a, b] = [baue('tisch'), baue('tisch')];
    for (const m of [a, b]) { m.aktualisieren(1 / 60); m.zustand('wackelt'); }
    for (let k = 0; k < 90; k++) { a.zustand('wackelt'); a.aktualisieren(1 / 60); b.aktualisieren(1 / 60); }
    expect(ecken(a)).toEqual(ecken(b));
  });

  it('steht sofort richtig, wenn der Zustand schon beim Aufbau feststeht', () => {
    const [sofort, spaeter] = [baue('schrank'), baue('schrank')];
    sofort.zustand('offen');
    spaeter.aktualisieren(1 / 60);
    spaeter.zustand('offen');
    laufe(spaeter, 4);
    const ziel = ecken(spaeter);
    expect(Math.max(...ecken(sofort).map((p, e) => p.distanceTo(ziel[e]!)))).toBeLessThan(0.003);
  });

  it('übersteht einen langen Aussetzer ohne auszubrechen', () => {
    const m = baue('schrank');
    m.zustand('normal');
    m.aktualisieren(1 / 60);
    m.zustand('offen');
    m.aktualisieren(30);
    m.aktualisieren(Number.NaN);
    const { min, max } = kasten(m);
    expect(max.x - min.x).toBeLessThan(3);
  });

  it('lässt die Gruppe in Ruhe, denn die gehört der Szene', () => {
    const m = baue('ball');
    m.gruppe.position.set(3, 1, 2);
    m.zustand('gezogen');
    laufe(m, 1);
    m.gruppe.updateMatrix();
    expect(m.gruppe.matrix).toEqual(new Matrix4().makeTranslation(3, 1, 2));
  });
});

describe('Teilen und Freigeben', () => {
  it('teilt Geometrie je Art und ein Material für alles', () => {
    const [a, b, c] = [baue('kiste'), baue('kiste'), baue('ball')].map((m) => netze(m)[0]!);
    expect(a!.geometry).toBe(b!.geometry);
    expect(a!.material).toBe(c!.material);
    expect(baue('kiste', 'niedrig') && netze(offen.at(-1)!)[0]!.geometry).not.toBe(a!.geometry);
  });

  it('gibt erst mit dem letzten Stück frei, auch bei doppeltem Entsorgen', () => {
    const a = baue('sofa'), b = baue('sofa'), g = netze(a)[0]!.geometry, stoff = netze(a)[0]!.material as { addEventListener: (n: string, f: () => void) => void };
    const [form, farbe] = [vi.fn(), vi.fn()];
    g.addEventListener('dispose', form);
    stoff.addEventListener('dispose', farbe);
    a.entsorgen();
    a.entsorgen();
    expect(form).not.toHaveBeenCalled();
    b.entsorgen();
    expect(form).toHaveBeenCalledTimes(1);
    expect(farbe).toHaveBeenCalledTimes(1);
    expect(netze(baue('sofa'))[0]!.geometry).not.toBe(g);
  });
});

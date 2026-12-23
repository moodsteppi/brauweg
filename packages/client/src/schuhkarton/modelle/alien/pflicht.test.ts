import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type BufferGeometry } from 'three';

import {
  ANLAESSE, baueAlien, PFLICHT_DAUER, PFLICHTSTUFEN, SITZ_ARENA, STOESSE, stosswert,
  type Alien, type Guete, type PflichtAngaben, type PflichtStufe,
} from '../alien';
import { flackern } from './nebenraum';
import { FORT, leeresBild, pflichtbild, Pflichtlauf, type Pflichtbild } from './pflicht';

const BILD = 1 / 30;
const laufe = (a: { aktualisieren(dt: number): void }, sekunden: number, bild = BILD) => {
  const n = Math.round(sekunden / bild);
  for (let i = 0; i < n; i++) a.aktualisieren(bild);
};
const DAUER: Record<PflichtStufe, number> = { ...PFLICHT_DAUER, weg: 6 };
const jaeger = (guete: Guete = 'niedrig') => {
  const a = baueAlien({ guete, sitz: SITZ_ARENA });
  a.stimmung('jagt');
  a.blick({ x: 8, y: 0, z: 5 });
  a.hand({ x: 8, y: 0, z: 5 }, 0);
  return a;
};
/** Spielt alle Stufen bis zur genannten und bleibt dort `seit` Sekunden nach ihrem Beginn stehen. */
function spieleBis(a: Alien, stufe: PflichtStufe, seit: number, spiel: PflichtAngaben['spiel'] = 'kessel'): void {
  for (const s of PFLICHTSTUFEN) {
    a.pflicht({ stufe: s, spiel, seit: 0 });
    laufe(a, s === stufe ? seit : DAUER[s]);
    if (s === stufe) return;
  }
}
/** Eckpunkte, wie die Grafikkarte sie verbiegt, samt dem Bild aus dem Nebenraum. */
function ecken(a: Alien, jede = 5): Vector3[] {
  const m = a.gruppe.getObjectByName('alien-koerper') as SkinnedMesh;
  a.gruppe.updateMatrixWorld(true);
  m.skeleton.update();
  const lage = m.geometry.getAttribute('position'), aus: Vector3[] = [];
  for (let i = 0; i < lage.count; i += jede) aus.push(m.applyBoneTransform(i, new Vector3().fromBufferAttribute(lage, i)).applyMatrix4(m.matrixWorld));
  return aus;
}
const nebenraum = (a: Alien) => a.gruppe.getObjectByName('alien-nebenraum') as Mesh<BufferGeometry>;
const weiteste = (p: Vector3[], q: Vector3[]) => Math.max(...p.map((x, i) => x.distanceTo(q[i]!)));
const kopf = (a: Alien) => {
  a.gruppe.updateMatrixWorld(true);
  return a.gruppe.getObjectByName('kopf')!.matrixWorld.elements;
};
/** Wie viel vom Alien selbst zu sehen ist: alles außer Stuhl, der hinter z = 24 stehen bleibt. */
const inDerArena = (p: Vector3[]) => p.filter((e) => e.z < 16 && e.distanceTo(p[0]!) > 1e-6).length;

describe('Pflicht des Alien: Zahlen', () => {
  it('hat Stöße nur innerhalb ihrer Stufe, der Reihe nach', () => {
    for (const s of ['ruf', 'geht', 'kommt'] as const) {
      const zeiten = STOESSE[s].map((x) => x.zeit);
      expect(zeiten).toEqual([...zeiten].sort((a, b) => a - b));
      expect(zeiten.every((t) => t > 0 && t < PFLICHT_DAUER[s])).toBe(true);
    }
    // Wer geht, wird leiser; wer kommt, lauter.
    const schritte = (s: PflichtStufe) => STOESSE[s].filter((x) => x.art === 'schritt').map((x) => x.staerke);
    expect(schritte('geht')).toEqual([...schritte('geht')].sort((a, b) => b - a));
    expect(schritte('kommt')).toEqual([...schritte('kommt')].sort((a, b) => a - b));
  });

  it('wackelt nach jedem Stoß kurz und sonst nicht', () => {
    for (const s of STOESSE.geht) {
      const danach = Math.max(...Array.from({ length: 12 }, (_, i) => Math.abs(stosswert('geht', s.zeit + i * 0.01))));
      expect(danach).toBeGreaterThan(s.staerke * 0.4);
    }
    expect(stosswert('geht', 0.2)).toBe(0);
    expect(stosswert('ruf', 2)).toBe(0);
    expect(stosswert('weg', 5)).toBe(0);
  });

  it('setzt den Fuß genau auf dem Stoß auf', () => {
    // Der Körper federt zwischen den Schritten; auf dem Schritt selbst ist er am tiefsten.
    const hoehe = (t: number) => pflichtbild(leeresBild(), { stufe: 'geht', spiel: 'kessel', seit: t }).y;
    for (const s of STOESSE.geht.filter((x) => x.art === 'schritt')) {
      expect(hoehe(s.zeit)).toBeLessThan(hoehe(s.zeit - 0.08));
      expect(hoehe(s.zeit)).toBeLessThan(hoehe(s.zeit + 0.08));
    }
  });

  it('schließt jede Stufe ohne Sprung an die vorige an', () => {
    const an = (stufe: PflichtStufe, seit: number, spiel: PflichtAngaben['spiel']) => pflichtbild(leeresBild(), { stufe, spiel, seit });
    // Bei `kommt` wechselt der Nebenraum vom Anlass zum Schatten; das blendet der Pflichtlauf über.
    const koerper: (keyof Pflichtbild)[] = ['x', 'y', 'z', 'steht', 'stuhlX', 'stuhlZ', 'kopfHoch'];
    for (const spiel of ANLAESSE) {
      for (const [vor, nach] of [['geht', 'weg'], ['weg', 'kommt']] as const) {
        const [a, b] = [an(vor, DAUER[vor], spiel), an(nach, 0, spiel)];
        // Durch die Tür ist durch die Tür: Sein letzter Schritt federt ungesehen aus.
        expect(Math.min(a.x, b.x)).toBeGreaterThan(FORT);
        for (const k of koerper.filter((x) => x !== 'y')) expect(Math.abs(a[k] - b[k]), `${spiel} ${vor}/${nach} ${k}`).toBeLessThan(0.05);
      }
      const ende = an('kommt', PFLICHT_DAUER.kommt, spiel), leer = leeresBild();
      for (const k of [...koerper, 'dreh', 'licht', 'schatten', 'schau', 'lauschen', 'neigung'] as const) expect(Math.abs(ende[k] - leer[k]), k).toBeLessThan(0.05);
    }
  });

  it('zeigt beim Wechsel mitten in der Stufe zuerst genau das letzte Bild', () => {
    for (const von of PFLICHTSTUFEN) {
      for (const nach of [...PFLICHTSTUFEN, null]) {
        if (von === nach) continue;
        for (const t of [0.4, 1.1, 1.7]) {
          const l = new Pflichtlauf();
          l.setze({ stufe: von, spiel: 'suppe', seit: 0 });
          for (let i = 0; i < 60 * t; i++) l.schritt(1 / 60);
          const vorher = { ...l.bild };
          l.setze(nach && { stufe: nach, spiel: 'suppe', seit: 0 });
          l.schritt(0);
          for (const k of Object.keys(vorher) as (keyof Pflichtbild)[]) expect(l.bild[k], `${von} ${t} -> ${nach} ${k}`).toBeCloseTo(vorher[k], 6);
          for (let i = 0; i < 120; i++) l.schritt(1 / 60);
          if (!nach) expect(l.bild).toEqual(leeresBild());
        }
      }
    }
  });

  it('lässt beim Rufen den Körper stehen: Die Greifhand gehört noch dem Spiel', () => {
    for (const spiel of ANLAESSE) {
      for (let t = 0; t <= 4; t += 0.05) {
        const b = pflichtbild(leeresBild(), { stufe: 'ruf', spiel, seit: t });
        expect([b.x, b.y, b.z, b.dreh]).toEqual([0, 0, 0, 0]);
      }
    }
  });

  it('regt sich bei jedem Anlass anders', () => {
    const spur = (spiel: PflichtAngaben['spiel']) => Array.from({ length: 30 }, (_, i) => {
      const b = pflichtbild(leeresBild(), { stufe: 'ruf', spiel, seit: 2.3 + i * 0.05 });
      return [b.kopfHoch, b.kopfSeit, b.nicken * 5, b.neigung * 10, b.schauX / 10, b.schauY / 10];
    }).flat();
    ANLAESSE.forEach((p, i) => ANLAESSE.slice(i + 1).forEach((q) => {
      const [a, b] = [spur(p), spur(q)];
      expect(Math.max(...a.map((x, k) => Math.abs(x - b[k]!))), `${p}/${q}`).toBeGreaterThan(1);
    }));
  });

  it('blitzt höchstens dreimal je Sekunde', () => {
    // Grenze für Lichtempfindliche: nicht mehr als drei Blitze in einer Sekunde.
    const an = Array.from({ length: 600 }, (_, i) => flackern(i / 100) > 0.3);
    for (let ab = 0; ab + 100 < an.length; ab++) {
      let blitze = 0;
      for (let i = ab + 1; i < ab + 100; i++) if (an[i] && !an[i - 1]) blitze++;
      expect(blitze).toBeLessThanOrEqual(3);
    }
  });
});

describe('Pflicht des Alien: Modell', () => {
  it.each(['hoch', 'niedrig'] as const)('kostet bei Güte %s höchstens einen Zeichenaufruf mehr und bleibt im Rahmen', (guete) => {
    const zaehle = (a: Alien) => {
      let aufrufe = 0, dreiecke = 0;
      a.gruppe.traverseVisible((o) => {
        if (!(o as Mesh).isMesh) return;
        aufrufe++;
        dreiecke += (o as Mesh).geometry.index!.count / 3;
      });
      return { aufrufe, dreiecke };
    };
    const a = jaeger(guete);
    laufe(a, 0.5);
    expect(zaehle(a).aufrufe).toBe(2);
    for (const s of PFLICHTSTUFEN) {
      a.pflicht({ stufe: s, spiel: 'suppe', seit: 1 });
      laufe(a, 0.2);
      expect(zaehle(a).aufrufe).toBeLessThanOrEqual(3);
      expect(zaehle(a).dreiecke).toBeLessThan(guete === 'hoch' ? 46000 : 25000);
    }
    a.pflicht(null);
    laufe(a, 1.2);
    expect(zaehle(a).aufrufe).toBe(2);
  });

  it('lässt den Platz leer: nur der Stuhl bleibt', () => {
    const a = jaeger();
    laufe(a, 2);
    expect(inDerArena(ecken(a))).toBeGreaterThan(100);
    spieleBis(a, 'weg', 1);
    const da = ecken(a, 1);
    // Verstecktes fällt auf einen Punkt zusammen; was übrig ist, gehört zum Stuhl am Sitzplatz.
    const haufen = new Map<string, number>();
    for (const p of da) haufen.set(p.toArray().map((x) => x.toFixed(3)).join(), (haufen.get(p.toArray().map((x) => x.toFixed(3)).join()) ?? 0) + 1);
    const uebrig = da.filter((p) => haufen.get(p.toArray().map((x) => x.toFixed(3)).join())! < 100);
    expect(uebrig.length).toBeGreaterThan(20);
    expect(uebrig.length).toBeLessThan(da.length * 0.08);
    expect(uebrig.every((p) => p.z > 20 && p.x > -6 && p.x < 20)).toBe(true);
    expect(nebenraum(a).visible).toBe(true);
  });

  it('lässt fallen, was es trägt, und nimmt bis zur Rückkehr nichts an', () => {
    const a = jaeger();
    const szene = new Group();
    szene.add(a.gruppe);
    const last = new Mesh(new BoxGeometry(0.5, 1, 0.5), new MeshBasicMaterial());
    last.position.set(8, 0.5, 5);
    szene.add(last);
    laufe(a, 1.5);
    a.halten(last);
    a.pflicht({ stufe: 'ruf', spiel: 'fliege', seit: 0 });
    laufe(a, 1);
    // Beim Rufen darf es zu Ende bringen, was die Hand gerade tut.
    expect(last.parent).not.toBe(szene);
    a.pflicht({ stufe: 'geht', spiel: 'fliege', seit: 0 });
    expect(last.parent).toBe(szene);
    a.halten(last);
    expect(last.parent).toBe(szene);
    const b = jaeger();
    laufe(b, 1.5);
    b.pflicht({ stufe: 'ruf', spiel: 'fliege', seit: 0 });
    laufe(b, 1);
    b.pflicht({ stufe: 'geht', spiel: 'fliege', seit: 0 });
    for (let i = 0; i < 20; i++) {
      a.hand({ x: 3, y: 0, z: 3 }, 1);
      a.zweite({ x: 5, y: 0, z: 3 }, 1);
      a.aktualisieren(BILD);
      b.aktualisieren(BILD);
    }
    expect(weiteste(ecken(a), ecken(b))).toBeLessThan(0.05);
  });

  it('nimmt die Hand schnell aus der Arena', () => {
    const a = jaeger();
    laufe(a, 2);
    spieleBis(a, 'ruf', 4);
    a.pflicht({ stufe: 'geht', spiel: 'kessel', seit: 0 });
    laufe(a, 0.5);
    expect(ecken(a).filter((p) => p.z < 11.9 && p.y < 7 && p.x > 0 && p.x < 24)).toHaveLength(0);
  });

  it('greift während des Rufens genauso genau wie sonst', () => {
    for (const spiel of ANLAESSE) {
      const a = jaeger();
      laufe(a, 1.5);
      a.pflicht({ stufe: 'ruf', spiel, seit: 0 });
      const ziel = new Vector3(9, 0.6, 6);
      laufe(a, 2);
      for (let i = 0; i < 40; i++) (a.hand(ziel, 1), a.aktualisieren(BILD));
      expect(Math.min(...ecken(a, 1).map((p) => p.distanceTo(ziel))), spiel).toBeLessThan(0.35);
    }
  });

  it('trifft auch, während eine abgebrochene Pflicht noch ausklingt', () => {
    const a = jaeger();
    laufe(a, 1.5);
    spieleBis(a, 'geht', 0.9);
    a.pflicht(null);
    const ziel = new Vector3(9, 0.6, 6);
    // Kurz bevor es wieder sitzt: Der Körper ist noch unterwegs, die Hand schon am Ziel.
    for (let i = 0; i < 40; i++) (a.hand(ziel, 1), a.aktualisieren(BILD));
    expect(Math.min(...ecken(a, 1).map((p) => p.distanceTo(ziel)))).toBeLessThan(0.35);
  });

  it.each([['ruf', 2.6], ['geht', 1.2], ['weg', 3], ['kommt', 1.4], ['kommt', 2.4]] as const)('zeigt einem späten Gerät in %s nach %s s dasselbe', (stufe, seit) => {
    const [frueh, spaet] = [jaeger(), jaeger()];
    laufe(frueh, 3);
    spieleBis(frueh, stufe, seit, 'socken');
    spaet.pflicht({ stufe, spiel: 'socken', seit });
    laufe(spaet, 0.2);
    laufe(frueh, 0.2);
    // Atem und Fühler haben keinen gemeinsamen Takt, deshalb nicht auf den Punkt.
    const [p, q] = [ecken(frueh), ecken(spaet)];
    const abstand = p.map((x, i) => x.distanceTo(q[i]!)).sort((x, y) => x - y);
    expect(abstand[Math.floor(abstand.length * 0.95)]!).toBeLessThan(1);
    const [f, g] = [nebenraum(frueh), nebenraum(spaet)];
    expect(g.visible).toBe(f.visible);
    if (f.visible) {
      const [u, w] = [f, g].map((n) => n.geometry.getAttribute('position').array);
      const [c, d] = [f, g].map((n) => n.geometry.getAttribute('color').array);
      // Durchsichtiges darf liegen, wo es will.
      const daneben = Array.from(u!, (x, i) => {
        const k = Math.floor(i / 3) * 4 + 3;
        return Math.abs(c![k]! - d![k]!) + (c![k]! > 0.01 ? Math.abs(x - w![i]!) : 0);
      });
      expect(Math.max(...daneben)).toBeLessThan(0.05);
    }
  });

  it('ist auch nach langem Wegsein sofort dabei', () => {
    const a = jaeger();
    let bilder = 0;
    const setze = Pflichtlauf.prototype.schritt;
    Pflichtlauf.prototype.schritt = function (dt) {
      bilder++;
      return setze.call(this, dt);
    };
    try {
      a.pflicht({ stufe: 'weg', spiel: 'suppe', seit: 60 });
    } finally {
      Pflichtlauf.prototype.schritt = setze;
    }
    // Zeitraffer über die letzten 2,5 s und nicht über die ganze Minute.
    expect(bilder).toBeLessThanOrEqual(75);
  });

  it('springt nirgends, auch nicht beim Wechsel mitten in der Stufe', () => {
    const wege: [PflichtStufe, number, PflichtStufe | null][] = [
      ['ruf', 1.2, 'geht'], ['ruf', 0.5, null], ['geht', 0.5, 'weg'], ['geht', 1, 'kommt'], ['geht', 1.3, null], ['kommt', 0.9, 'weg'], ['kommt', 1.5, null],
    ];
    for (const [von, t, nach] of wege) {
      const a = jaeger();
      laufe(a, 1.5);
      a.pflicht({ stufe: von, spiel: 'kabel', seit: 0 });
      laufe(a, t);
      const vorher = ecken(a);
      a.pflicht(nach && { stufe: nach, spiel: 'kabel', seit: 0 });
      a.aktualisieren(0);
      expect(weiteste(vorher, ecken(a)), `${von} ${t} -> ${nach}`).toBeLessThan(0.05);
    }
  });

  it('wendet den ersten Blick nach der Rückkehr in die Arena', () => {
    const a = jaeger();
    laufe(a, 2);
    spieleBis(a, 'kommt', 2.3);
    const e = kopf(a);
    // Die Nase zeigt zum Karton (nach -z) und nach unten, und der Kopf sitzt wieder über dem Platz.
    expect(e[10]!).toBeLessThan(-0.9);
    expect(e[9]!).toBeLessThan(0);
    expect(Math.abs(e[12]! - SITZ_ARENA.mitte)).toBeLessThan(5);
    expect(e[14]!).toBeGreaterThan(16);
  });

  it('holt nach, was ein Gerät im Hintergrund verpasst hat', () => {
    const [a, b] = [new Pflichtlauf(), new Pflichtlauf()];
    for (const l of [a, b]) (l.setze({ stufe: 'geht', spiel: 'kessel', seit: 0 }), l.schritt(0));
    for (let i = 0; i < 90; i++) a.schritt(1 / 60);
    b.schritt(1.5);
    b.schritt(0);
    a.schritt(0);
    for (const k of Object.keys(a.bild) as (keyof Pflichtbild)[]) expect(b.bild[k]).toBeCloseTo(a.bild[k], 6);
  });

  it('geht das Puppenhaus nichts an', () => {
    const [a, b] = [baueAlien({ guete: 'niedrig' }), baueAlien({ guete: 'niedrig' })];
    b.pflicht({ stufe: 'geht', spiel: 'kessel', seit: 1 });
    for (const x of [a, b]) laufe(x, 1.5);
    expect(weiteste(ecken(a), ecken(b))).toBe(0);
    expect(b.gruppe.getObjectByName('alien-nebenraum')).toBeUndefined();
    expect(b.gruppe.getObjectByName('stuhl')).toBeUndefined();
  });

  it('verdaut unsinnige Angaben', () => {
    const a = jaeger();
    for (const p of [
      { stufe: 'geht', spiel: 'kessel', seit: Number.NaN }, { stufe: 'ruf', spiel: 'quatsch', seit: -4 }, { stufe: 'quatsch', spiel: 'kessel', seit: 3 },
      { stufe: 'kommt', spiel: 'kabel', seit: 1e9 }, { stufe: 'weg', spiel: 'socken', seit: Number.POSITIVE_INFINITY },
    ]) {
      a.pflicht(p as PflichtAngaben);
      laufe(a, 0.4);
      expect(ecken(a, 11).every((e) => Number.isFinite(e.x + e.y + e.z))).toBe(true);
    }
    const spaet = jaeger();
    spaet.pflicht({ stufe: 'weg', spiel: 'kessel', seit: 1e9 });
    laufe(spaet, 0.2);
    expect(ecken(spaet, 11).every((e) => Number.isFinite(e.x + e.y + e.z))).toBe(true);
    a.entsorgen();
    expect(nebenraum(a)).toBeUndefined();
  });
});

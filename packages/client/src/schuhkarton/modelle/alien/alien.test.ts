import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SkinnedMesh, SpotLight, Vector3, type Bone } from 'three';

import { baueAlien, baueGesten, sichtkreis, STIMMUNGEN, type Alien, type Guete } from '../alien';
import { hautVorn, kopfFeld } from './kopfform';
import { stimmungAus } from './stimmungen';

const laufe = (a: { aktualisieren(dt: number): void }, sekunden: number, bild = 1 / 60) => {
  for (let t = 0; t < sekunden; t += bild) a.aktualisieren(bild);
};
const koerper = (a: Alien) => a.gruppe.getObjectByName('alien-koerper') as SkinnedMesh;
/** Eckpunkte so, wie die Grafikkarte sie verbiegt. */
function ecken(a: Alien, jede = 1): Vector3[] {
  const m = koerper(a);
  a.gruppe.updateMatrixWorld(true);
  m.skeleton.update();
  const lage = m.geometry.getAttribute('position');
  const aus: Vector3[] = [];
  for (let i = 0; i < lage.count; i += jede) {
    const v = new Vector3().fromBufferAttribute(lage, i);
    aus.push(m.applyBoneTransform(i, v).applyMatrix4(m.matrixWorld));
  }
  return aus;
}
const kiste = (b: number, h: number, t: number) =>
  new Mesh(new BoxGeometry(b, h, t), new MeshBasicMaterial());

describe('Alien', () => {
  it.each<[Guete, number]>([
    ['hoch', 45000],
    ['niedrig', 25000],
  ])('bleibt bei Güte %s unter %i Dreiecken und zwei festen Zeichenaufrufen', (guete, grenze) => {
    const a = baueAlien({ guete });
    laufe(a, 1);
    let dreiecke = 0;
    let aufrufe = 0;
    a.gruppe.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      aufrufe++;
      dreiecke += m.geometry.index!.count / 3;
    });
    expect(aufrufe).toBe(2);
    expect(dreiecke).toBeLessThan(grenze);
    a.entsorgen();
  });

  it('taucht hinter z = 9 auf und ist als Kopf etwa 7 breit', () => {
    const a = baueAlien({ guete: 'niedrig' });
    laufe(a, 4);
    const kopf = ecken(a).filter((p) => p.y > 6.6 && p.y < 10.4 && Math.abs(p.x - 9) < 4.2);
    const xs = kopf.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(6.6);
    expect(Math.min(...kopf.map((p) => p.z))).toBeGreaterThan(9);
  });

  it.each(['hoch', 'niedrig'] as const)('rechnet in jeder Stimmung gültige Lagen (%s)', (guete) => {
    const a = baueAlien({ guete });
    for (const s of STIMMUNGEN) {
      a.stimmung(s);
      a.blick({ x: 9, y: 0.5, z: 2 });
      for (const dt of [0, 1 / 120, 0.4, 5, Number.NaN, -1]) a.aktualisieren(dt);
      laufe(a, 0.5);
      expect(ecken(a, 7).every((p) => Number.isFinite(p.x + p.y + p.z) && p.length() < 60)).toBe(true);
    }
  });

  it('bringt die Fingerkuppen überall auf dem Tisch an den Greifpunkt', () => {
    const a = baueAlien({ guete: 'niedrig' });
    for (const [x, z] of [[0.5, 0.5], [9, 2.5], [17.5, 4.5], [-11, -8], [29, -8], [29, 16]] as const) {
      const ziel = new Vector3(x, 0.8, z);
      a.blick(ziel);
      a.hand(ziel, 1);
      laufe(a, 2);
      // Zwei Kuppen schließen am Ziel, also liegt Haut dicht daneben.
      const naechste = Math.min(...ecken(a).map((p) => p.distanceTo(ziel)));
      expect(naechste).toBeLessThan(0.3);
    }
  });

  it('nimmt ein Objekt auf und hängt es beim Loslassen zurück, ohne dass es springt', () => {
    const a = baueAlien({ guete: 'niedrig' });
    const zimmer = new Group();
    zimmer.position.set(6, 0.2, 0);
    zimmer.rotation.y = 0.4;
    const sofa = kiste(2, 1, 0.8);
    zimmer.add(sofa);
    sofa.position.set(1, 0.5, 2);
    const stelle = sofa.getWorldPosition(new Vector3());
    a.hand(stelle, 0);
    laufe(a, 2);
    a.halten(sofa);
    a.hand({ x: 9, y: 4, z: 2 }, 1);
    laufe(a, 2);
    const oben = sofa.getWorldPosition(new Vector3());
    // Gegriffen wird knapp unter der Oberkante, die Mitte hängt also tiefer.
    expect(oben.distanceTo(new Vector3(9, 3.9, 2))).toBeLessThan(0.15);
    a.halten(null);
    expect(sofa.parent).toBe(zimmer);
    expect(sofa.getWorldPosition(new Vector3()).distanceTo(oben)).toBeLessThan(1e-6);
    a.halten(null);
    laufe(a, 0.1);
  });

  it('lässt los, wenn jemand anders das Objekt umhängt', () => {
    const a = baueAlien({ guete: 'niedrig' });
    const welt = new Group();
    const ding = kiste(1, 1, 1);
    welt.add(ding);
    a.halten(ding);
    laufe(a, 0.2);
    const fremd = new Group();
    fremd.add(ding);
    laufe(a, 0.2);
    a.halten(null);
    expect(ding.parent).toBe(fremd);
  });

  it('schaut dorthin, wohin es schauen soll — erst die Augen, dann der Kopf', () => {
    const a = baueAlien({ guete: 'niedrig' });
    a.blick({ x: 9, y: 0.8, z: 2 });
    laufe(a, 4);
    // Mittlere Verschiebung der dunklen Pupillenecken gegenüber dem Kopf.
    const pupille = () => {
      const m = koerper(a);
      const c = m.geometry.getAttribute('color');
      const l = m.geometry.getAttribute('aUmriss');
      a.gruppe.updateMatrixWorld(true);
      m.skeleton.update();
      const s = new Vector3();
      let n = 0;
      const tinte = [0.026, 0.023, 0.032];
      for (let i = 0; i < c.count; i++) {
        if (l.getX(i) !== 0 || Math.abs(c.getX(i) - tinte[0]!) > 0.002) continue;
        s.add(m.applyBoneTransform(i, new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'), i)));
        n++;
      }
      return s.divideScalar(n);
    };
    const start = pupille().x;
    a.blick({ x: 16, y: 0.8, z: 2 });
    a.aktualisieren(1 / 60);
    expect(Math.abs(pupille().x - start)).toBeLessThan(0.05);
    laufe(a, 0.35);
    const augen = pupille().x - start;
    expect(augen).toBeGreaterThan(0.12);
    laufe(a, 2);
    expect(pupille().x - start).toBeGreaterThan(augen);
  });

  it('hält den Kopf aus der Sichtlinie der eigenen Hand und aus dem Weg des Arms', () => {
    for (const x of [3, 9, 12, 15]) {
      for (const hand of [
        { x: 9, y: 5, z: 8 },
        { x: 6, y: 5, z: 6 },
        { x: 9, y: 3, z: 4 },
      ]) {
        const a = baueAlien({ guete: 'niedrig' });
        a.blick({ x, y: 0.8, z: 2.5 });
        a.hand(hand, 0);
        laufe(a, 4);
        const m = koerper(a);
        const { bones } = m.skeleton;
        const lage = bones.find((b) => b.name === 'kopf')!.matrix;
        const inv = lage.clone().invert();
        const wovon = m.geometry.getAttribute('skinIndex');
        const drin = ecken(a).filter((p, i) => {
          if (bones[wovon.getX(i)]!.name !== 'arm1') return false;
          p.applyMatrix4(inv);
          return kopfFeld(p.x, p.y, p.z) < 0;
        });
        expect(drin.length, `Blick ${x}, Hand ${hand.x}/${hand.z}`).toBe(0);

        // Wo die Hand auf halbem Weg schwebt, liegt sie neben der Linie von der Kamera des Angeschauten (3,1 hinter ihm) zum Gesicht.
        if (hand.z !== 8) continue;
        const kamera = 2.5 - 3.1, t = (hand.z - kamera) / (lage.elements[14]! - kamera);
        const quer = hand.x - (x + (lage.elements[12]! - x) * t);
        // Bei x = 15 schaut es weit an seiner Hand vorbei; im Spiel folgt der Blick der Hand, siehe nächster Test.
        if (x !== 15) expect(quer).toBeGreaterThan(x === 12 ? 0.7 : 2);
      }
    }
  });

  it('rückt das Gesicht neben die Hand, die über dem angeschauten Menschen schwebt', () => {
    for (const x of [1, 3, 9, 12, 15, 17]) for (const z of [1, 2.5, 4]) for (const y of [1.2, 3, 5]) {
      const a = baueAlien({ guete: 'niedrig' });
      a.blick({ x, y: 0.8, z });
      a.hand({ x, y, z }, 0);
      laufe(a, 4);
      const kopf = koerper(a).skeleton.bones.find((b) => b.name === 'kopf')!.matrix.elements;
      const kamera = z - 3.1, t = (z - kamera) / (kopf[14]! - kamera);
      const quer = Math.abs(x - (x + (kopf[12]! - x) * t)), hoch = Math.abs(1.75 + (kopf[13]! - 1.75) * t - (y + 1.5));
      // Halbe Handbreite 1,4, die Augen sitzen 1,8 neben der Kopfmitte; t rechnet auf die Höhe der Hand um.
      const frei = 1.4 + 1.8 * t;
      // In der linken Zimmerhälfte bleibt das äußere Auge hinter den Fingern, das zweite ist frei.
      const anteil = x < 9 ? 0.6 : 0.8;
      expect(quer > frei * anteil || hoch > 2.5, `Hand bei ${x}/${y}/${z}: quer ${quer.toFixed(2)} von ${frei.toFixed(2)}`).toBe(true);
    }
  });

  it('legt im Schlaf den Kopf auf den Tisch, nicht hinein', () => {
    const a = baueAlien({ guete: 'niedrig' });
    laufe(a, 3);
    a.stimmung('schlafend');
    laufe(a, 6);
    const kopf = ecken(a).filter((p) => p.z > 8 && p.z < 13.5 && Math.abs(p.x - 9) < 2);
    const tief = Math.min(...kopf.map((p) => p.y));
    expect(tief).toBeGreaterThan(-0.5);
    expect(tief).toBeLessThan(0.35);
    expect(a.gruppe.getObjectByName('schlafblasen')!.visible).toBe(true);
    a.stimmung('ruhig');
    laufe(a, 6);
    expect(a.gruppe.getObjectByName('schlafblasen')!.visible).toBe(false);
  });

  it('schaltet die Lampe über die Helligkeit, nicht über ein neues Licht', () => {
    const a = baueAlien({ guete: 'hoch', lampenlicht: true });
    const licht = a.gruppe.getObjectByName('taschenlampe') as SpotLight;
    laufe(a, 1);
    expect([licht.visible, licht.intensity, licht.shadow.autoUpdate]).toEqual([true, 0, false]);
    a.lampe(true);
    laufe(a, 2);
    expect(licht.intensity).toBeGreaterThan(2);
    expect(a.gruppe.getObjectByName('lichtkegel')!.visible).toBe(true);
    a.lampe(false);
    laufe(a, 1);
    expect([licht.visible, licht.intensity]).toEqual([true, 0]);
  });

  it('bringt von sich aus kein Licht mit, nur den Kegel: Das Zimmer beleuchtet die Szene', () => {
    const a = baueAlien({ guete: 'hoch' });
    a.lampe(true);
    laufe(a, 2);
    expect(a.gruppe.getObjectByName('taschenlampe')).toBeUndefined();
    expect(a.gruppe.getObjectByName('lichtkegel')!.visible).toBe(true);
    a.entsorgen();
  });

  it('hat ein Geschenk aus dem Regal sofort in der Hand, statt es heranfliegen zu lassen', () => {
    const a = baueAlien({ guete: 'niedrig' });
    a.hand({ x: 12, y: 4, z: 3 }, 1);
    laufe(a, 2);
    const geschenk = kiste(1, 1, 1);
    a.halten(geschenk);
    a.aktualisieren(1 / 60);
    expect(geschenk.getWorldPosition(new Vector3()).distanceTo(new Vector3(12, 3.9, 3))).toBeLessThan(0.1);
    a.halten(null);
    expect(geschenk.parent).toBeNull();
  });

  it('greift und fasst auch dann richtig zu, wenn die Szene es ums Haus gedreht hat', () => {
    const a = baueAlien({ guete: 'niedrig' });
    const dreher = new Group().add(a.gruppe);
    dreher.rotation.y = Math.PI / 2;
    dreher.position.set(6.5, 0, 11.5);
    dreher.updateMatrixWorld(true);
    const welt = new Group();
    const brett = kiste(3, 1, 0.5);
    brett.position.set(8, 0.7, 2);
    welt.add(brett);
    a.hand({ x: 8, y: 1, z: 2 }, 0);
    laufe(a, 2);
    a.halten(brett);
    a.hand({ x: 8, y: 1, z: 2 }, 1);
    laufe(a, 2);
    // Zwei Kuppen fassen die schmale Seite: Haut liegt vor und hinter dem Brett.
    const nah = ecken(a).filter((p) => Math.abs(p.x - 8) < 0.2 && Math.abs(p.y - 1) < 0.2);
    expect(nah.some((p) => p.z > 2.2 && p.z < 2.5)).toBe(true);
    expect(nah.some((p) => p.z < 1.8 && p.z > 1.5)).toBe(true);
  });

  it('läuft bei 30 und 120 Bildern gleich schnell', () => {
    const [a, b] = [baueAlien({ guete: 'niedrig' }), baueAlien({ guete: 'niedrig' })];
    for (const [x, bild] of [[a, 1 / 30], [b, 1 / 120]] as const) {
      x.hand({ x: 4, y: 1, z: 2 }, 0.5);
      laufe(x, 0.3 - bild / 2, bild);
    }
    const knochen = (x: Alien) =>
      new Vector3().setFromMatrixPosition((koerper(x).skeleton.bones as Bone[]).at(-20)!.matrix);
    expect(knochen(a).distanceTo(knochen(b))).toBeLessThan(0.35);
  });

  it('räumt auf und gibt Gehaltenes zurück', () => {
    const szene = new Group();
    const a = baueAlien({ guete: 'niedrig' });
    szene.add(a.gruppe);
    const ding = kiste(1, 1, 1);
    szene.add(ding);
    a.halten(ding);
    let frei = 0;
    koerper(a).geometry.addEventListener('dispose', () => frei++);
    a.entsorgen();
    expect(frei).toBe(1);
    expect(szene.children).toEqual([ding]);
  });
});

describe('Gesten', () => {
  it('stellt ein gehobenes Objekt mit der Unterseite genau auf den Platz', () => {
    const a = baueAlien({ guete: 'niedrig' });
    const g = baueGesten(a);
    const welt = new Group();
    const ding = kiste(0.8, 0.8, 0.8);
    ding.position.set(8, 0.6, 3);
    welt.add(ding);
    let fertig = 0;
    g.heben(ding).abstellen({ x: 11, y: 0.2, z: 1 }).ruhe().dann(() => fertig++);
    for (let t = 0; t < 6; t += 1 / 60) {
      g.aktualisieren(1 / 60);
      a.aktualisieren(1 / 60);
    }
    expect(fertig).toBe(1);
    expect(g.laeuft).toBe(false);
    expect(ding.parent).toBe(welt);
    expect(ding.position.distanceTo(new Vector3(11, 0.6, 1))).toBeLessThan(0.08);
  });

  it('kippt das Haus und bringt es zurück; Abbrechen gibt alles frei', () => {
    const a = baueAlien({ guete: 'niedrig' });
    const g = baueGesten(a);
    const winkel: number[] = [];
    g.kippen({
      kante: { x: 18, y: 3.2, z: 2.5 },
      drehpunkt: { x: 0, y: 0, z: 0 },
      winkel: 0.2,
      beiWinkel: (w) => winkel.push(w),
    });
    for (let t = 0; t < 5; t += 1 / 60) g.aktualisieren(1 / 60);
    expect(Math.max(...winkel)).toBeCloseTo(0.2);
    expect(winkel.at(-1)).toBeCloseTo(0);

    const ding = kiste(1, 1, 1);
    const welt = new Group().add(ding);
    g.heben(ding);
    for (let t = 0; t < 1.2; t += 1 / 60) g.aktualisieren(1 / 60);
    expect(ding.parent).not.toBe(welt);
    g.dann(() => g.abbrechen());
    for (let t = 0; t < 2; t += 1 / 60) g.aktualisieren(1 / 60);
    expect(ding.parent).toBe(welt);
    expect(g.laeuft).toBe(false);
  });
});

describe('Kleinteile', () => {
  it('findet die Haut unter Mund und Augen', () => {
    for (const [x, y] of [[0, -1.3], [2, 0.4], [-1.3, -0.9]] as const) {
      expect(kopfFeld(x, y, hautVorn(x, y))).toBeCloseTo(0, 3);
    }
  });

  it('übersetzt Stimmungsnamen, ohne am Unbekannten zu scheitern', () => {
    expect(stimmungAus('muede')).toBe('müde');
    expect(stimmungAus(' Verliebt ')).toBe('verliebt');
    expect(stimmungAus('neugierig')).toBe('neugierig');
    expect(stimmungAus('gibt-es-nicht')).toBe('ruhig');
    // So heißen sie in den Spielregeln.
    expect(['ruhig', 'froh', 'suchend', 'erschrocken', 'traurig', 'schlaeft'].map(stimmungAus)).toEqual([
      'ruhig', 'froh', 'neugierig', 'erschrocken', 'traurig', 'schlafend',
    ]);
  });

  it('blendet den Sichtkreis ganz aus, damit er dann nichts kostet', () => {
    const k = sichtkreis(3);
    k.staerke(0);
    laufe(k, 2);
    expect(k.gruppe.visible).toBe(false);
    k.staerke(1);
    laufe(k, 0.2);
    expect(k.gruppe.visible).toBe(true);
    k.entsorgen();
  });
});

import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SkinnedMesh, SpotLight, Vector3, type Bone } from 'three';

import {
  baueAlien, baueGesten, baueJagdgesten, sichtkreis, SITZ_ARENA, STIMMUNGEN,
  type Alien, type Guete, type Punkt,
} from '../alien';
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

/** Maße der Vorderwand aus dem Regelwerk der Fangjagd. */
const WAND = { innen: 12, aussen: 12.35, hoehe: 7.5 };
const arena = (guete: Guete = 'niedrig') => baueAlien({ guete, sitz: SITZ_ARENA });

/** Zählt Ecken eines Arms in der Vorderwand und im Kopf und misst den Abstand der Haut zu `ziel`. */
function armPruefer(a: Alien, seite: 1 | -1 = 1) {
  const m = koerper(a);
  const { bones } = m.skeleton;
  const lage = m.geometry.getAttribute('position'), nummern = m.geometry.getAttribute('skinIndex');
  const kopf = bones.find((b) => b.name === 'kopf')!;
  const [erste, zweite] = [bones.findIndex((b) => b.name === 'arm1'), bones.findIndex((b) => b.name === 'arm-1')];
  const bis = bones.findIndex((b) => b.name === 'handschatten');
  const eigene: number[] = [];
  for (let i = 0; i < lage.count; i++) {
    const n = nummern.getX(i);
    if (seite === 1 ? n >= erste && n < zweite : n >= zweite && n < bis) eigene.push(i);
  }
  const v = new Vector3();
  return (ziel: Vector3) => {
    a.gruppe.updateMatrixWorld(true);
    m.skeleton.update();
    const zumKopf = kopf.matrix.clone().invert();
    const aus = { wand: 0, kopf: 0, nah: Infinity };
    for (const i of eigene) {
      m.applyBoneTransform(i, v.fromBufferAttribute(lage, i));
      aus.nah = Math.min(aus.nah, v.distanceTo(ziel));
      if (v.z > WAND.innen && v.z < WAND.aussen && v.y < WAND.hoehe && v.x > -0.35 && v.x < 24.35) aus.wand++;
      v.applyMatrix4(zumKopf);
      if (kopfFeld(v.x, v.y, v.z) < 0) aus.kopf++;
    }
    return aus;
  };
}
const knochen = (a: Alien, name: string) => koerper(a).skeleton.bones.find((b) => b.name === name)!;
/** Halbmesser eines Bodenzeichens; 0 = nicht zu sehen. */
const weite = (a: Alien, name: string) => new Vector3().setFromMatrixScale(knochen(a, name).matrix).x;

describe('Alien in der Arena', () => {
  it.each(['hoch', 'niedrig'] as const)('kostet bei Güte %s nicht mehr als am Puppenhaus', (guete) => {
    const zaehle = (a: Alien) => {
      let aufrufe = 0, dreiecke = 0;
      a.gruppe.traverseVisible((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        aufrufe++;
        dreiecke += m.geometry.index!.count / 3;
      });
      return { aufrufe, dreiecke };
    };
    const [haus, neu] = [zaehle(baueAlien({ guete })), zaehle(arena(guete))];
    expect(neu.aufrufe).toBeLessThanOrEqual(haus.aufrufe);
    expect(neu.dreiecke).toBeLessThanOrEqual(haus.dreiecke);
  });

  it('sitzt hinter z = 16', () => {
    const a = arena();
    laufe(a, 4);
    const k = knochen(a, 'kopf').matrix.elements;
    expect(k[14]).toBeGreaterThan(16);
    expect(k[13]).toBeGreaterThan(12);
  });

  it('erreicht jeden Punkt des Felds, ohne durch Vorderwand oder Gesicht zu greifen', () => {
    const a = arena();
    const miss = armPruefer(a);
    const ziel = new Vector3();
    const fehler: string[] = [];
    for (const x of [-0.6, 2, 7, 12, 17, 22, 24.6]) {
      for (const z of [-0.6, 1.5, 5, 9, 10.8, 11.4]) {
        for (const y of [0, 2.5, 5, 7.5, 9]) {
          ziel.set(x, y, z);
          a.blick(ziel);
          a.hand(ziel, 1);
          laufe(a, 1.6, 1 / 30);
          const m = miss(ziel);
          if (m.wand || m.kopf || m.nah > 0.35) fehler.push(`${x}/${y}/${z} ${JSON.stringify(m)}`);
        }
      }
    }
    expect(fehler).toEqual([]);
  });

  it('legt die Hand auf den Rand, wenn das Ziel in der Vorderwand läge', () => {
    const a = arena();
    const miss = armPruefer(a);
    for (const z of [12.1, 12.6]) {
      for (const x of [-0.6, 12, 24.6]) {
        for (const y of [0, 5, 9]) {
          const ziel = new Vector3(x, y, z);
          a.blick(ziel);
          a.hand(ziel, 1);
          laufe(a, 1.6, 1 / 30);
          const m = miss(new Vector3(x, Math.max(y, WAND.hoehe), z));
          expect(m.nah, `${x}/${y}/${z}`).toBeLessThan(0.35);
          expect(m.kopf).toBe(0);
        }
      }
    }
  });

  it('schaut beim Jagen der Hand nach und sonst dem Blickziel', () => {
    // Die Nase zeigt in Blickrichtung; ihr x-Anteil sagt, zu welcher Seite.
    const nase = (stimmung: string) => {
      const a = arena();
      a.stimmung(stimmung);
      a.blick({ x: 2, y: 0, z: 3 });
      a.hand({ x: 12, y: 3, z: 6 }, 0);
      laufe(a, 3);
      const e = knochen(a, 'kopf').matrix.elements;
      return e[8]! / Math.abs(e[10]!);
    };
    expect(Math.abs(nase('jagt') - nase('triumphiert'))).toBeGreaterThan(0.15);
  });

  it('kneift geblendet die Augen zu und sieht danach wieder', () => {
    const a = arena();
    const g = baueJagdgesten(a);
    const beide = { aktualisieren: (dt: number) => (g.aktualisieren(dt), a.aktualisieren(dt)) };
    a.stimmung('jagt');
    laufe(beide, 2);
    const offen = ecken(a);
    g.geblendet();
    laufe(beide, 1);
    const zu = ecken(a);
    expect(g.laeuft).toBe('geblendet');
    expect(Math.max(...zu.map((p, i) => p.distanceTo(offen[i]!)))).toBeGreaterThan(3);
    laufe(beide, 1.6);
    expect(g.laeuft).toBeNull();
  });
});

describe('Jagdgesten', () => {
  function spiel() {
    const a = arena();
    a.stimmung('jagt');
    const g = baueJagdgesten(a);
    const beide = { aktualisieren: (dt: number) => (g.aktualisieren(dt), a.aktualisieren(dt)) };
    const szene = new Group();
    szene.add(a.gruppe);
    const mensch = (p: Punkt) => {
      const m = kiste(0.45, 1.05, 0.45);
      m.position.set(p.x, p.y + 0.52, p.z);
      szene.add(m);
      return m;
    };
    for (let i = 0; i < 90; i++) (g.fuehren({ x: 8, y: 0, z: 5 }), beide.aktualisieren(1 / 60));
    return { a, g, beide, szene, mensch, handY: () => new Vector3().setFromMatrixPosition(knochen(a, 'handschatten').matrix) };
  }

  it('macht den Handschatten im Anlauf Bild für Bild kleiner, lange vor dem Zupacken', () => {
    const { a, g, beide } = spiel();
    const vorher = weite(a, 'handschatten');
    g.greifen({ x: 8, y: 0, z: 5 });
    const weiten: number[] = [];
    laufe({ aktualisieren: (dt) => (beide.aktualisieren(dt), weiten.push(weite(a, 'handschatten'))) }, 0.44);
    for (let i = 1; i < weiten.length; i++) expect(weiten[i]!).toBeLessThanOrEqual(weiten[i - 1]! + 1e-6);
    // Nach 0,2 von 0,45 s ist er sichtbar geschrumpft: So viel Zeit bleibt zum Ausweichen.
    expect(weiten[11]!).toBeLessThan(vorher * 0.8);
    // Am Ende zeigt er den Umkreis, in dem sie zupackt (0,55 m, mit weichem Rand).
    expect(weiten.at(-1)!).toBeLessThan(0.7);
  });

  it('macht ihn dabei dunkler', () => {
    const { a, g, beide } = spiel();
    const stoff = (a.gruppe.getObjectByName('alien-umriss') as SkinnedMesh).material as MeshBasicMaterial;
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '' };
    stoff.onBeforeCompile(shader as never, null as never);
    const blass = shader.uniforms.uSchatten!.value;
    g.greifen({ x: 8, y: 0, z: 5 });
    laufe(beide, 0.4);
    expect(shader.uniforms.uSchatten!.value).toBeGreaterThan(blass * 2);
  });

  it('meldet den Zugriff genau einmal, zur Zeit und mit der Hand am Ziel', () => {
    const { a, g, beide } = spiel();
    const miss = armPruefer(a);
    let zeit = 0, nah = 9;
    const rufe: number[] = [];
    const ziel = new Vector3(9, 2.5, 7);
    g.greifen(ziel, { beiZugriff: () => rufe.push(zeit) });
    laufe({ aktualisieren: (dt) => ((zeit += dt), beide.aktualisieren(dt), zeit > 0.45 && zeit < 0.55 && (nah = Math.min(nah, miss(new Vector3(9, 3.25, 7)).nah))) }, 1.5);
    expect(rufe).toHaveLength(1);
    expect(rufe[0]).toBeCloseTo(0.45, 1);
    expect(nah).toBeLessThan(0.45);
    expect(g.laeuft).toBeNull();
  });

  it('steigt mit `seit` dort ein, wo der Server schon ist', () => {
    const { g, beide } = spiel();
    let zeit = 0, zugriff = -1;
    g.greifen({ x: 8, y: 0, z: 5 }, { dauer: 0.9, seit: 0.6, beiZugriff: () => (zugriff = zeit) });
    laufe({ aktualisieren: (dt) => ((zeit += dt), beide.aktualisieren(dt)) }, 1);
    expect(zugriff).toBeCloseTo(0.3, 1);
  });

  it('trägt einen Menschen zum Glas und wirft ihn hinein', () => {
    const { g, beide, mensch, szene } = spiel();
    const m = mensch({ x: 8, y: 0, z: 5 });
    g.greifen({ x: 8, y: 0, z: 5 }, { beiZugriff: () => g.tragen(m) });
    laufe(beide, 0.7);
    expect(g.laeuft).toBe('tragen');
    expect(m.parent).not.toBe(szene);
    for (let i = 0; i < 60; i++) (g.fuehren({ x: 5, y: 0, z: 9 }), beide.aktualisieren(1 / 60));
    m.updateWorldMatrix(true, false);
    const ort = m.getWorldPosition(new Vector3());
    expect(ort.y).toBeGreaterThan(1);
    expect(Math.hypot(ort.x - 5, ort.z - 9)).toBeLessThan(0.8);
    let drin = 0;
    g.einwerfen({ x: 4, y: 0, z: 10.8 }, { beiEinwurf: () => drin++ });
    laufe(beide, 1.3);
    expect(drin).toBe(1);
    expect(m.parent).toBe(szene);
    m.getWorldPosition(ort);
    expect(Math.hypot(ort.x - 4, ort.z - 10.8)).toBeLessThan(0.9 - 0.2);
    expect(ort.y).toBeLessThan(0.6);
    expect(g.laeuft).toBeNull();
  });

  it('lässt den Menschen sofort los, wenn es geblendet wird', () => {
    const { g, beide, mensch, szene } = spiel();
    const m = mensch({ x: 8, y: 0, z: 5 });
    g.tragen(m);
    laufe(beide, 0.3);
    g.geblendet();
    expect(m.parent).toBe(szene);
    expect(g.laeuft).toBe('geblendet');
  });

  it('klopft mit einer Druckwelle, die am Regelradius stehen bleibt', () => {
    const { a, g, beide } = spiel();
    let schlaege = 0, groesste = 0;
    g.klopfen({ x: 8, y: 0, z: 5 }, { beiSchlag: () => schlaege++ });
    laufe(beide, 0.3);
    expect(weite(a, 'druckwelle')).toBe(0);
    laufe({ aktualisieren: (dt) => (beide.aktualisieren(dt), (groesste = Math.max(groesste, weite(a, 'druckwelle')))) }, 1.2);
    expect(schlaege).toBe(1);
    expect(groesste).toBeGreaterThan(2.4);
    expect(groesste).toBeLessThanOrEqual(2.5);
    expect(weite(a, 'druckwelle')).toBe(0);
  });

  it('verliert beim Fehlgriff einen Knopf, der liegen bleibt und wieder verschwindet', () => {
    const { a, g, beide } = spiel();
    const lage = () => knochen(a, 'fundknopf').matrix.elements;
    g.fehlgriff({ x: 8, y: 0, z: 5 });
    laufe(beide, 0.2);
    expect(weite(a, 'fundknopf')).toBe(0);
    laufe(beide, 1.1);
    expect(g.laeuft).toBeNull();
    // Er hüpft noch zweimal, wenn die Hand schon weiterzieht.
    laufe(beide, 0.7);
    expect(weite(a, 'fundknopf')).toBeGreaterThan(0.5);
    expect(lage()[13]).toBeLessThan(0.2);
    laufe(beide, 3);
    expect(weite(a, 'fundknopf')).toBe(0);
  });

  it('rüttelt mit dem Fortschritt stärker und reißt erst bei 1 ab', () => {
    const { g, beide, mensch, szene } = spiel();
    const leiter = mensch({ x: 3.2, y: 0, z: 6 });
    let weit = 0;
    g.abreissen({ x: 3.2, y: 2.9, z: 6 }, { objekt: leiter, beiVersatz: (x) => (weit = Math.max(weit, Math.abs(x))) });
    g.fortschritt(0.1);
    laufe(beide, 1);
    const anfangs = weit;
    g.fortschritt(0.95);
    laufe(beide, 1);
    expect(weit).toBeGreaterThan(anfangs * 2);
    expect(leiter.parent).toBe(szene);
    g.fortschritt(1);
    laufe(beide, 0.1);
    expect(leiter.parent).not.toBe(szene);
    laufe(beide, 1);
    expect(leiter.parent).toBe(szene);
    expect(g.laeuft).toBeNull();
  });

  it.each(['loslassen', 'abbrechen', 'geblendet'] as const)('stellt das Bauwerk nach %s wieder gerade', (wie) => {
    const { g, beide } = spiel();
    let stand = [9, 9];
    g.abreissen({ x: 3.2, y: 2.9, z: 6 }, { beiVersatz: (x, z) => (stand = [x, z]) });
    g.fortschritt(0.7);
    laufe(beide, 0.63);
    expect(stand).not.toEqual([0, 0]);
    g[wie]();
    laufe(beide, 0.5);
    expect(stand).toEqual([0, 0]);
  });

  it('kündigt das Schütteln an, packt den Rand mit beiden Händen und stellt die Kiste zurück', () => {
    const { a, g, beide } = spiel();
    const [rechts, links] = [armPruefer(a), armPruefer(a, -1)];
    let versatz = 0, groesster = 0;
    g.schuetteln({ beiVersatz: (x) => ((versatz = x), (groesster = Math.max(groesster, Math.abs(x)))) });
    laufe(beide, 1.45);
    expect(groesster).toBeLessThan(0.12);
    const y = WAND.hoehe - 0.9;
    // Je eine Kuppe auf der Innenseite der Wand, keine in ihr.
    for (const [miss, x] of [[rechts, 17.5], [links, 6.5]] as const) {
      const m = miss(new Vector3(x, y, WAND.innen));
      expect(m.nah).toBeLessThan(0.3);
      expect(m.wand).toBe(0);
    }
    laufe(beide, 1);
    expect(groesster).toBeGreaterThan(0.4);
    laufe(beide, 1.2);
    expect(versatz).toBe(0);
    expect(g.laeuft).toBeNull();
  });

  it('verdaut unsinnige Angaben', () => {
    const { a, g, beide } = spiel();
    g.greifen({ x: Number.NaN, y: 0, z: 1 }, { seit: Number.NaN });
    laufe(beide, 0.2);
    g.fortschritt(Number.NaN);
    g.loslassen();
    g.einwerfen({ x: 4, y: 0, z: 10.8 });
    g.aktualisieren(Number.NaN);
    laufe(beide, 1.5);
    expect(ecken(a, 11).every((p) => Number.isFinite(p.x + p.y + p.z))).toBe(true);
  });
});

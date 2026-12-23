/**
 * Prüft die fertigen Figuren von außen: Jede Prüfung baut sie, lässt sie laufen und misst die Ecken und
 * Knochen, die auch gezeichnet würden. Wie es aussieht, zeigt nur die Probeseite (proben/mensch.html).
 */
import { BoxGeometry, Bone, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { baueMensch, type Menschfigur, type MenschZeichenname, type MenschZustandsname } from '../mensch';
import { FIGUREN, type FigurNummer } from './figuren';
import { KERNZEICHEN, ZEICHEN } from './zeichen';
import { KERNZUSTAENDE, ZUSTAENDE, type Zustandsname } from './zustaende';

const BILD = 1 / 60;
const NUMMERN: readonly FigurNummer[] = [0, 1, 2];
const zustandsnamen = Object.keys(ZUSTAENDE) as Zustandsname[];
const TEMPO: Partial<Record<Zustandsname, number>> = { laufen: 2.4, schleichen: 0.8, ziehen: 0.8, schieben: 0.8, tragen: 1.9, rennen: 3.2 };

const rechne = (m: Menschfigur, sekunden: number, dt = BILD): void => { for (let n = Math.round(sekunden / dt); n > 0; n--) m.aktualisieren(dt); };
const netze = (m: Menschfigur): SkinnedMesh[] => m.gruppe.children.filter((k): k is SkinnedMesh => k instanceof SkinnedMesh);

/** Alle Ecken des Farbnetzes in der Welt, so wie die Grafikkarte sie setzt. */
function ecken(m: Menschfigur, jede = 1): Vector3[] {
  m.gruppe.updateMatrixWorld(true);
  const netz = netze(m)[0]!, ort = netz.geometry.getAttribute('position');
  netz.skeleton.update();
  const aus: Vector3[] = [];
  for (let i = 0; i < ort.count; i += jede) aus.push(netz.applyBoneTransform(i, new Vector3().fromBufferAttribute(ort, i)).applyMatrix4(netz.matrixWorld));
  return aus;
}

/** Zehen und Ferse beider Schuhe in der Welt. Einer der beiden Punkte trägt den Fuß. */
function auftritt(m: Menschfigur, nummer: FigurNummer): Vector3[] {
  m.gruppe.updateMatrixWorld(true);
  const [, hoch, lang] = FIGUREN[nummer].schuh;
  return ['schuhL', 'schuhR'].flatMap((name) => [lang * 0.85, -lang * 0.45].map((z) => new Vector3(0, -hoch * 1.25, z).applyMatrix4(m.gruppe.getObjectByName(name)!.matrixWorld)));
}

/** Bewegt die Figur und misst, wie weit aufgesetzte Punkte dabei wandern. */
function rutschweg(nummer: FigurNummer, zustand: Zustandsname, bahn: (t: number, g: Object3D) => void, dt = BILD): { schlimmstes: number; jeMeter: number } {
  const m = baueMensch({ farbe: nummer, guete: 'niedrig' });
  let vorher: Vector3[] = [], weg = 0, summe = 0, schlimmstes = 0;
  const ort = new Vector3();
  for (let n = 0; n * dt < 4; n++) {
    const t = n * dt;
    bahn(t, m.gruppe);
    m.zustand(zustand, 0);
    m.aktualisieren(dt);
    const jetzt = auftritt(m, nummer);
    // Die erste Sekunde ist Anlaufen, das prüft der Test darunter.
    if (t > 1) {
      weg += m.gruppe.position.distanceTo(ort);
      jetzt.forEach((p, i) => {
        const v = vorher[i]!;
        if (p.y > 0.003 || v.y > 0.003) return;
        const s = Math.hypot(p.x - v.x, p.z - v.z);
        summe += s;
        schlimmstes = Math.max(schlimmstes, s);
      });
    }
    ort.copy(m.gruppe.position);
    vorher = jetzt;
  }
  m.entsorgen();
  return { schlimmstes, jeMeter: summe / weg };
}

describe('Mensch: Füße', () => {
  const gerade = (v: number) => (t: number, g: Object3D): void => { g.position.set(0, 0, v * t); };
  const kreis = (v: number, r: number) => (t: number, g: Object3D): void => {
    const w = (v * t) / r;
    g.position.set(r - r * Math.cos(w), 0, r * Math.sin(w));
    g.rotation.y = w;
  };
  const faelle: [string, Zustandsname, (t: number, g: Object3D) => void][] = [
    ['langsam', 'laufen', gerade(0.7)], ['normal', 'laufen', gerade(1.6)], ['schnell', 'laufen', gerade(2.6)], ['Flucht', 'rennen', gerade(3.6)],
    ['schleichend', 'schleichen', gerade(0.8)], ['rückwärts ziehend', 'ziehen', gerade(-0.7)], ['schiebend', 'schieben', gerade(0.7)],
    ['tragend', 'tragen', gerade(1.8)], ['in der Kurve', 'laufen', kreis(2, 1.2)], ['seitwärts', 'laufen', (t, g) => g.position.set(1.2 * t, 0, 0)],
    ['mit wechselndem Tempo', 'laufen', (t, g) => g.position.set(0, 0, 1.8 * t - 0.35 * Math.cos(t * 3))],
  ];
  for (const [name, zustand, bahn] of faelle) it(`rutschen nicht: ${name}`, () => {
    for (const n of NUMMERN) {
      const { schlimmstes, jeMeter } = rutschweg(n, zustand, bahn);
      expect(schlimmstes, `Figur ${n}, je Bild`).toBeLessThan(0.004);
      expect(jeMeter, `Figur ${n}, je Meter Weg`).toBeLessThan(0.03);
    }
  });

  it('rutschen auch bei 30 Bildern je Sekunde nicht', () => {
    for (const n of NUMMERN) expect(rutschweg(n, 'laufen', gerade(2.2), 1 / 30).jeMeter, `Figur ${n}`).toBeLessThan(0.03);
  });

  it('die Schrittlänge folgt dem Tempo', () => {
    const schritte = (v: number): number => {
      const m = baueMensch({ farbe: 0, guete: 'niedrig' });
      let oben = false, zahl = 0;
      for (let t = 0; t < 4; t += BILD) {
        m.gruppe.position.z = v * t;
        m.zustand('laufen', v);
        m.aktualisieren(BILD);
        const y = Math.min(...auftritt(m, 0).slice(0, 2).map((p) => p.y));
        if (!oben && y > 0.02) { oben = true; zahl++; } else if (y < 0.004) oben = false;
      }
      m.entsorgen();
      return (v * 4) / zahl;
    };
    const [langsam, mittel, schnell] = [0.6, 1.4, 2.8].map(schritte) as [number, number, number];
    expect(mittel).toBeGreaterThan(langsam * 1.2);
    expect(schnell).toBeGreaterThan(mittel * 1.2);
  });
});

describe('Mensch: Haltungen', () => {
  it.each(NUMMERN)('Figur %i: jeder Zustand ist frei von ungültigen Zahlen und bleibt über dem Boden', (n) => {
    const m = baueMensch({ farbe: n, guete: 'niedrig' });
    for (const z of zustandsnamen) {
      m.zustand(z, TEMPO[z] ?? 0);
      for (let i = 0; i < 5; i++) {
        rechne(m, 0.43);
        for (const p of ecken(m, 7)) {
          if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`Figur ${n}, ${z}: ungültige Ecke`);
          // Beim Graben sticht der Löffel mit Absicht in den Boden.
          if (z !== 'graben' && p.y < -0.03) throw new Error(`Figur ${n}, ${z}: Ecke ${(-p.y * 100).toFixed(1)} cm unter dem Boden`);
        }
      }
    }
    m.entsorgen();
  }, 20_000);

  it('kein Zustandswechsel springt', () => {
    // Größter Weg eines sichtbaren Knochens in einem Bild, über alle Paare. Zum Vergleich: Beim Zappeln und
    // Laufen selbst sind es bis 0,11; gemessen wurden beim Wechsel höchstens 0,16. Ein Sprung läge bei 0,4 und mehr.
    const m = baueMensch({ farbe: 1, guete: 'niedrig' }), knochen = m.gruppe.children.filter((k): k is Bone => k instanceof Bone);
    const lage = (): (Vector3 | null)[] => knochen.map((k) => (k.matrix.getMaxScaleOnAxis() > 0.05 ? new Vector3().setFromMatrixPosition(k.matrix) : null));
    let schlimmster = 0, wo = '';
    for (const von of zustandsnamen) for (const nach of zustandsnamen) {
      if (von === nach) continue;
      m.zustand(von, TEMPO[von] ?? 0);
      rechne(m, 0.8, 1 / 30);
      let vorher = lage();
      m.zustand(nach, TEMPO[nach] ?? 0);
      for (let i = 0; i < 6; i++) {
        m.aktualisieren(BILD);
        const jetzt = lage();
        jetzt.forEach((p, k) => { const v = vorher[k], s = p && v ? p.distanceTo(v) : 0; if (s > schlimmster) { schlimmster = s; wo = `${von} → ${nach}`; } });
        vorher = jetzt;
      }
    }
    m.entsorgen();
    expect(schlimmster, wo).toBeLessThan(0.18);
  }, 20_000);

  it('alle drei sind ungefähr 1,1 hoch und unterscheiden sich im Umriss', () => {
    const masse = NUMMERN.map((farbe) => {
      const m = baueMensch({ farbe, guete: 'hoch' });
      rechne(m, 1);
      const alle = ecken(m), rumpf = alle.filter((p) => p.y > 0.25 && p.y < 0.45);
      const aus = { hoch: Math.max(...alle.map((p) => p.y)), breit: Math.max(...rumpf.map((p) => p.x)) - Math.min(...rumpf.map((p) => p.x)) };
      m.entsorgen();
      return aus;
    });
    for (const { hoch } of masse) { expect(hoch).toBeGreaterThan(0.85); expect(hoch).toBeLessThan(1.25); }
    expect(masse[0]!.hoch).toBeGreaterThan(masse[1]!.hoch * 1.15);
    expect(masse[1]!.breit).toBeGreaterThan(masse[0]!.breit * 1.2);
  });

  it('versteht die Namen des Auftrags und die des Regelkerns', () => {
    const m = baueMensch({ farbe: 2, guete: 'niedrig' });
    for (const z of [...zustandsnamen, ...Object.keys(KERNZUSTAENDE)] as MenschZustandsname[]) { m.zustand(z, 1); m.aktualisieren(BILD); }
    for (const z of [...Object.keys(ZEICHEN), ...Object.keys(KERNZEICHEN)] as MenschZeichenname[]) { m.zeichen(z); m.aktualisieren(BILD); }
    for (const p of ecken(m, 9)) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    m.entsorgen();
  });
});

describe('Mensch: Zeichen und Tragen', () => {
  const blase = (m: Menschfigur): Mesh => m.gruppe.children.find((k): k is Mesh => k instanceof Mesh && !(k instanceof SkinnedMesh))!;

  it('die Sprechblase geht auf, bleibt nach dem letzten Ruf kurz stehen und verschwindet', () => {
    const m = baueMensch({ farbe: 0, guete: 'niedrig' });
    rechne(m, 0.2);
    expect(blase(m).visible).toBe(false);
    m.zeichen('hilf');
    rechne(m, 1);
    expect(blase(m).visible).toBe(true);
    rechne(m, 3);
    expect(blase(m).visible).toBe(false);
    m.zeichen('ja');
    rechne(m, 0.5);
    m.zeichen(null);
    rechne(m, 1);
    expect(blase(m).visible).toBe(false);
    m.entsorgen();
  });

  it('trägt die Last vor dem Bauch, verkleinert zu Großes und gibt es unverändert zurück', () => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' }), schrank = new Mesh(new BoxGeometry(1.4, 1.4, 0.6), new MeshBasicMaterial());
      m.tragen(schrank);
      m.zustand('tragen', 0);
      rechne(m, 1);
      expect(schrank.parent).toBe(m.gruppe);
      expect(schrank.scale.x * 1.4).toBeLessThan(0.6);
      expect(schrank.position.z).toBeGreaterThan(0.15);
      expect(schrank.position.y).toBeGreaterThan(0.02);
      m.tragen(null);
      expect(schrank.parent).toBeNull();
      expect(schrank.scale.x).toBe(1);
      m.entsorgen();
    }
  });
});

describe('Mensch: Last fürs Gerät', () => {
  it('bleibt mit allen dreien unter 20 % der erlaubten Dreiecke am Handy', () => {
    const dreiecke = (guete: 'hoch' | 'niedrig'): number => NUMMERN.reduce<number>((summe, farbe) => {
      const m = baueMensch({ farbe, guete });
      expect(netze(m)).toHaveLength(2);
      const s = netze(m).reduce((a, k) => a + (k.geometry.index?.count ?? 0) / 3, 0);
      m.entsorgen();
      return summe + s;
    }, 0);
    expect(dreiecke('niedrig')).toBeLessThan(24_000);
    expect(dreiecke('hoch')).toBeLessThan(45_000);
  });

  it('entsorgen gibt Geometrie, Werkstoffe und Skelett frei und nimmt die Figur aus der Szene', () => {
    const m = baueMensch({ farbe: 1, guete: 'hoch' }), szene = new Group();
    szene.add(m.gruppe);
    m.zeichen('ja');
    m.aktualisieren(BILD);
    const frei = vi.fn(), teile = m.gruppe.children.filter((k): k is Mesh => k instanceof Mesh);
    const quellen = new Set(teile.flatMap((k) => [k.geometry, ...[k.material].flat()]));
    for (const q of quellen) (q as { addEventListener: (a: 'dispose', b: () => void) => void }).addEventListener('dispose', frei);
    m.entsorgen();
    expect(frei.mock.calls.length).toBeGreaterThanOrEqual(quellen.size);
    expect(szene.children).toHaveLength(0);
    expect(m.gruppe.children).toHaveLength(0);
  });
});

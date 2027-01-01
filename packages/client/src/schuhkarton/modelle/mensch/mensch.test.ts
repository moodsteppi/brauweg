/**
 * Prüft die fertigen Figuren von außen: Jede Prüfung baut sie, lässt sie laufen und misst die Ecken und
 * Knochen, die auch gezeichnet würden. Wie es aussieht, zeigt nur die Probeseite (jagd/proben/mensch.html).
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Bone, Group, Mesh, MeshBasicMaterial, Raycaster, SkinnedMesh, Vector3, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { TIEFE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';

import { baueMensch, type Menschfigur, type MenschZustandsname } from '../mensch';
import { Aufrappeln } from './aufprall';
import { STERNE } from './benommen';
import { FIGUREN, type FigurNummer } from './figuren';
import { JAGDZUSTAENDE, KANTENABSTAND, ZIEHDAUER } from './jagdzustaende';
import { NETZSPRUENGE } from './netzhaltungen';
import { KLUFTEN } from './pinguine';
import { KERNZUSTAENDE, ZUSTAENDE, type Zustandsname } from './zustaende';

const BILD = 1 / 60;
const NUMMERN = SKINS;
/** Alle, die dieselbe Figur in anderen Kleidern sind. */
const PINGUINE = NUMMERN.filter((n) => FIGUREN[n].kluft);
const zustandsnamen = Object.keys(ZUSTAENDE) as Zustandsname[];
const TEMPO: Partial<Record<Zustandsname, number>> = { laufen: 2.4, quetscht: 1, kriecht: 2, unangreifbar: 4.2 };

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
  // Die 4 mm gelten bis 3,6 m/s. Bei 4,2 m/s sind es im Bild des Aufsetzens bis 5,5 mm, weil der Schuh da noch keine
  // 3 mm hoch ist und schon als aufgesetzt zählt; ganz unten ruht er. Je Meter gilt für alle dieselbe Grenze.
  const faelle: [string, Zustandsname, (t: number, g: Object3D) => void, number?][] = [
    ['langsam', 'laufen', gerade(0.7)], ['normal', 'laufen', gerade(1.6)], ['schnell', 'laufen', gerade(2.6)], ['Flucht', 'laufen', gerade(3.6)],
    ['rückwärts', 'laufen', gerade(-0.7)], ['in der Kurve', 'laufen', kreis(2, 1.2)], ['seitwärts', 'laufen', (t, g) => g.position.set(1.2 * t, 0, 0)],
    ['Fangjagd', 'laufen', gerade(4.2), 0.006], ['Fangjagd, enge Kurve', 'laufen', kreis(4.2, 2.5), 0.006], ['Fangjagd, unangreifbar', 'unangreifbar', gerade(4.2), 0.006],
    ['mit wechselndem Tempo', 'laufen', (t, g) => g.position.set(0, 0, 1.8 * t - 0.35 * Math.cos(t * 3))],
  ];
  for (const [name, zustand, bahn, grenze = 0.004] of faelle) it(`rutschen nicht: ${name}`, () => {
    for (const n of NUMMERN) {
      const { schlimmstes, jeMeter } = rutschweg(n, zustand, bahn);
      expect(schlimmstes, `Figur ${n}, je Bild`).toBeLessThan(grenze);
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

/**
 * Auf der Kreatur ist der Ort der Figur deren Rücken, rund 80 cm über dem Boden oder vor der Wand (ritthaltungen.ts): Die Schuhe liegen mit Absicht links und rechts an ihrem Leib,
 * also ein paar Zentimeter darunter. Tiefer als so weit (m) sollen sie trotzdem nicht hängen, sonst steckten sie in ihr.
 */
const IM_SATTEL: Readonly<Record<string, number>> = { auf_dem_tier: 0.08, an_der_wand: 0.08, segelt: 0.08 };

describe('Mensch: Haltungen', () => {
  it.each(NUMMERN)('Figur %i: jeder Zustand ist frei von ungültigen Zahlen und bleibt über dem Boden', (n) => {
    const m = baueMensch({ farbe: n, guete: 'niedrig' });
    for (const z of zustandsnamen) {
      m.zustand(z, TEMPO[z] ?? 0);
      for (let i = 0; i < 5; i++) {
        rechne(m, 0.43);
        for (const p of ecken(m, 7)) {
          if (!Number.isFinite(p.x + p.y + p.z)) throw new Error(`Figur ${n}, ${z}: ungültige Ecke`);
          if (p.y < -(IM_SATTEL[z] ?? 0.03)) throw new Error(`Figur ${n}, ${z}: Ecke ${(-p.y * 100).toFixed(1)} cm unter dem Boden`);
        }
      }
    }
    m.entsorgen();
  }, 20_000);

  it('in der Hand zieht sie sich zusammen, bis der Druck sitzt, und streckt sich dann; in einem kurzen Takt genauso, nur schneller, und nie mit einem Sprung', () => {
    for (const z of ['zappelt', 'haengt_im_auto'] as const) for (const lang of [0.4, 0.75, 1.1]) {
      const m = baueMensch({ farbe: 1, guete: 'niedrig' }), knochen = m.gruppe.children.filter((k): k is Bone => k instanceof Bone), breite: number[][] = [];
      const lage = (): (Vector3 | null)[] => knochen.map((k) => (k.matrix.getMaxScaleOnAxis() > 0.05 ? new Vector3().setFromMatrixPosition(k.matrix) : null));
      m.zustand(z, 0); rechne(m, 0.5);
      let vorher = lage(), weitester = 0;
      for (let t = 0; t < 12 * lang; t += BILD) {
        const u = (t / lang) % 1;
        m.zustand(z, u); m.aktualisieren(BILD);
        const jetzt = lage(), da = jetzt.filter((p) => p !== null), mitte = da.reduce((a, p) => a.add(p), new Vector3()).divideScalar(da.length);
        jetzt.forEach((p, i) => { const v = vorher[i]; if (p && v) weitester = Math.max(weitester, p.distanceTo(v)); });
        vorher = jetzt;
        // Wie weit sie sich breitmacht: im Mittel der Abstand aller Gelenke von ihrer Mitte.
        (breite[Math.floor(u * 10)] ??= []).push(da.reduce((a, p) => a + p.distanceTo(mitte), 0) / da.length);
      }
      const mittel = (i: number): number => breite[i]!.reduce((a, b) => a + b) / breite[i]!.length;
      expect(mittel(7) - mittel(5), `${z}, ${lang} s: ${breite.map((_, i) => mittel(i).toFixed(3)).join(' ')}`).toBeGreaterThan(z === 'zappelt' ? 0.04 : 0.02);
      // Im schnellsten Takt ist der Ruck so hart wie ein Satz ins Versteck, und dieselbe Grenze gilt („kein Zustandswechsel springt“).
      expect(weitester, `${z}, ${lang} s`).toBeLessThan(0.36);
      m.entsorgen();
    }
  });

  it('auch mitten im Satz ins Versteck bleibt alles über dem Boden', () => {
    for (const n of NUMMERN) for (const z of zustandsnamen.filter((name) => /^(hebt|rutscht)_/.test(name))) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' });
      m.zustand('laufen', 4);
      rechne(m, 0.5);
      m.zustand(z, 4);
      for (let i = 0; i < 13; i++) { m.aktualisieren(BILD); for (const p of ecken(m, 5)) if (p.y < -0.05) throw new Error(`Figur ${n}, ${z}, Bild ${i}: Ecke ${(-p.y * 100).toFixed(1)} cm unter dem Boden`); }
      m.entsorgen();
    }
  }, 20_000);

  it('beim Tanzen zählt die Uhr der Szene: Wer später hinsieht, sieht dieselbe Stelle, und zum Jubeln tanzt er von selbst', () => {
    const lage = (m: Menschfigur): number[] => { m.gruppe.updateMatrixWorld(true); return m.gruppe.children.flatMap((k) => (k instanceof Bone ? k.matrixWorld.elements : [])); };
    const bis = (von: number, ziel: number): number[] => { const m = baueMensch({ farbe: 13, guete: 'niedrig' }); for (let t = von; t < ziel + 1e-6; t += 1 / 60) { m.zustand('tanzen', t); m.aktualisieren(1 / 60); } const l = lage(m); m.entsorgen(); return l; };
    const frueh = bis(1 / 60, 4), spaet = bis(3 - 2 / 60, 4);
    frueh.forEach((w, i) => expect(Math.abs(w - spaet[i]!), `Wert ${i}`).toBeLessThan(0.03));
    const m = baueMensch({ farbe: 13, guete: 'niedrig' }); m.zustand('jubelt'); for (let i = 0; i < 60; i++) m.aktualisieren(1 / 60);
    const vorher = lage(m); for (let i = 0; i < 18; i++) m.aktualisieren(1 / 60);
    expect(lage(m)).not.toEqual(vorher);
    m.entsorgen();
  });
  it('kein Zustandswechsel springt', () => {
    // Größter Weg eines sichtbaren Knochens in einem Bild, über alle Paare. Zum Vergleich: Beim Zappeln und
    // Laufen selbst sind es bis 0,11; gemessen wurden beim Wechsel höchstens 0,16. Ein Sprung läge bei 0,4 und mehr.
    const m = baueMensch({ farbe: 1, guete: 'niedrig' }), knochen = m.gruppe.children.filter((k): k is Bone => k instanceof Bone);
    const lage = (): (Vector3 | null)[] => knochen.map((k) => (k.matrix.getMaxScaleOnAxis() > 0.05 ? new Vector3().setFromMatrixPosition(k.matrix) : null));
    // Ein Satz ins Versteck dauert zwei Zehntel und beginnt am Boden. Für ihn gilt das enge Maß von dort aus und dorthin zurück; aus der Luft oder aus
    // einem anderen Satz heraus kommt er höchstens einmal vor und darf dann schneller umschlagen, solange er nicht springt.
    const satz = (z: string): boolean => /_(hinein|heraus)$/.test(z), boden = (z: string): boolean => ['stehen', 'laufen', 'knackt'].includes(z);
    const ebene = (z: string): number => (NETZSPRUENGE as readonly string[]).indexOf(z), imSprung = (z: string): boolean => z.startsWith('netz_') && z !== 'netz_lauert';
    let schlimmster = 0, schlimmsterJagd = 0, schlimmsterSatz = 0, wo = '', woJagd = '', woSatz = '';
    for (const von of zustandsnamen) for (const nach of zustandsnamen) {
      if (von === nach) continue;
      // Die Blätter zum Hochschnellen wachsen nur an der Wanne, der Damm ist draußen: Von der Kurbel stößt sich nie jemand in einem Bild von einem Blatt ab.
      if (von === 'dreht_kurbel' && nach === 'stoesst') continue;
      // Und durch das Lasernetz kommt nur, wer davor in der Hocke wartet oder eben schon durch die Ebene davor ist.
      if (imSprung(nach) && von !== 'netz_lauert' && !(ebene(von) >= 0 && ebene(nach) >= 0 && Math.abs(ebene(von) - ebene(nach)) === 1)) continue;
      m.zustand(von, TEMPO[von] ?? 0);
      rechne(m, 0.8, 1 / 30);
      const jagd = von in JAGDZUSTAENDE || nach in JAGDZUSTAENDE, hart = (satz(von) || satz(nach)) && !boden(von) && !boden(nach);
      let vorher = lage();
      m.zustand(nach, TEMPO[nach] ?? 0);
      for (let i = 0; i < 6; i++) {
        m.aktualisieren(BILD);
        const jetzt = lage();
        jetzt.forEach((p, k) => { const v = vorher[k], s = p && v ? p.distanceTo(v) : 0; if (hart) { if (s > schlimmsterSatz) { schlimmsterSatz = s; woSatz = `${von} → ${nach}`; } } else if (jagd) { if (s > schlimmsterJagd) { schlimmsterJagd = s; woJagd = `${von} → ${nach}`; } } else if (s > schlimmster) { schlimmster = s; wo = `${von} → ${nach}`; } });
        vorher = jetzt;
      }
    }
    m.entsorgen();
    expect(schlimmster, wo).toBeLessThan(0.18);
    expect(schlimmsterJagd, woJagd).toBeLessThan(0.22);
    expect(schlimmsterSatz, woSatz).toBeLessThan(0.36);
  }, 20_000);

  it('alle sind ungefähr 1,1 hoch und unterscheiden sich im Umriss', () => {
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
    // 3 steht in der Statur zwischen 0 und 1, 4 ist zierlich.
    expect(masse[3]!.breit).toBeGreaterThan(masse[0]!.breit);
    expect(masse[3]!.breit).toBeLessThan(masse[1]!.breit);
    expect(masse[4]!.breit).toBeLessThan(masse[3]!.breit);
    // Der Pinguin ist kurz und rund.
    expect(masse[5]!.breit).toBeGreaterThan(masse[4]!.breit * 1.1);
    expect(masse[5]!.hoch).toBeLessThan(masse[0]!.hoch);
    // Der Dino ist klein, und mit seiner Mütze ragt der Koch über alle anderen Kinder seiner Statur.
    expect(masse[6]!.hoch).toBeLessThan(masse[4]!.hoch);
    expect(masse[7]!.hoch).toBeGreaterThan(masse[4]!.hoch + 0.05);
  });

  it('von oben zeigt die Krempe nach hinten, die Locken und die Kochmütze sind breiter als der Kopf, und der Dino hat Zacken und Schwanz', () => {
    const kopf = (farbe: FigurNummer): { vorn: number; hinten: number; breit: number; schwanz: number } => {
      const m = baueMensch({ farbe, guete: 'niedrig' });
      m.aktualisieren(BILD);
      const alle = ecken(m), oben = alle.filter((p) => p.y > 0.62), weit = (w: (p: Vector3) => number): number => Math.max(...oben.map(w));
      m.entsorgen();
      return { vorn: weit((p) => p.z), hinten: weit((p) => -p.z), breit: weit((p) => p.x) + weit((p) => -p.x), schwanz: Math.max(...alle.filter((p) => p.y < 0.4).map((p) => -p.z)) };
    };
    const hut = kopf(3), locken = kopf(4), pinguin = kopf(5), dino = kopf(6), koch = kopf(7);
    expect(pinguin.vorn, 'der Schnabel zeigt, wohin er schaut').toBeGreaterThan(FIGUREN[5].kopf[2] + 0.06);
    expect(pinguin.breit, 'die Ohrenschützer stehen ab').toBeGreaterThan(FIGUREN[5].kopf[0] * 2 + 0.06);
    expect(hut.hinten).toBeGreaterThan(hut.vorn + 0.08);
    expect(locken.breit).toBeGreaterThan(FIGUREN[4].kopf[0] * 2 * 1.35);
    expect(koch.breit).toBeGreaterThan(FIGUREN[7].kopf[0] * 2 * 1.35);
    expect(dino.hinten, 'die Zacken stehen hinten über die Kapuze').toBeGreaterThan(FIGUREN[6].kopf[2] * 1.11 + 0.03);
    // Nur sein Schwanz schaut unten weit heraus; daran erkennt man ihn auch, wenn der Kopf verdeckt ist.
    for (const n of NUMMERN) if (n !== 6) expect(dino.schwanz, `Schwanz neben Figur ${n}`).toBeGreaterThan(kopf(n).schwanz + 0.08);
  });

  it('im Liegen legen sich Zacken und Schwanz an, und die Kochmütze weicht dem Boden aus', () => {
    for (const n of [6, 7] as const) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' });
      m.zustand('liegt', 1.2);
      for (let t = 0; t < 0.9; t += BILD) { m.zustand('liegt', 1.2 - t); m.aktualisieren(BILD); }
      expect(Math.min(...ecken(m).map((p) => p.y)), `Figur ${n}`).toBeGreaterThan(-0.02);
      m.entsorgen();
    }
  });

  it('Pinguine watscheln: Sie wiegen sich viel weiter zur Seite als die anderen', () => {
    const wiegt = (farbe: FigurNummer): number => {
      const m = baueMensch({ farbe, guete: 'niedrig' });
      let links = 0, rechts = 0;
      m.zustand('laufen', 1.6);
      rechne(m, 1);
      for (let i = 0; i < 90; i++) { m.aktualisieren(BILD); const brust = ecken(m, 3).filter((p) => p.y > 0.5 && p.y < 0.6), mitte = (Math.max(...brust.map((p) => p.x)) + Math.min(...brust.map((p) => p.x))) / 2; links = Math.min(links, mitte); rechts = Math.max(rechts, mitte); }
      m.entsorgen();
      return rechts - links;
    };
    const kind = wiegt(1);
    for (const n of PINGUINE) expect(wiegt(n), `Figur ${n}`).toBeGreaterThan(kind * 1.5);
  });

  it('versteht die Namen des Auftrags und die des Regelkerns', () => {
    const m = baueMensch({ farbe: 2, guete: 'niedrig' });
    for (const z of [...zustandsnamen, ...Object.keys(KERNZUSTAENDE)] as MenschZustandsname[]) { m.zustand(z, 1); m.aktualisieren(BILD); }
    for (const p of ecken(m, 9)) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    m.entsorgen();
  });
});

describe('Mensch: Fangjagd', () => {
  const punkt = (m: Menschfigur, name: string): Vector3 => { m.gruppe.updateMatrixWorld(true); return new Vector3().setFromMatrixPosition(m.gruppe.getObjectByName(name)!.matrixWorld); };
  const HAENDE = ['handL', 'handR'] as const;

  it('macht sich in Türspalt und Kriechgang klein genug für das Haus', () => {
    const umriss = (m: Menschfigur) => { const e = ecken(m, 3); return { hoch: Math.max(...e.map((p) => p.y)), breit: Math.max(...e.map((p) => p.x)) - Math.min(...e.map((p) => p.x)) }; };
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' });
      rechne(m, 1);
      const steht = umriss(m);
      m.zustand('kriecht', 2);
      rechne(m, 1);
      let hoch = 0;
      for (let i = 0; i < 30; i++) { rechne(m, BILD); hoch = Math.max(hoch, umriss(m).hoch); }
      // Sonst schaute die Haartolle oben aus den Dielen.
      expect(hoch, `Figur ${n} kriecht`).toBeLessThan(TIEFE - 0.25);
      m.zustand('quetscht', 1);
      rechne(m, 1);
      expect(umriss(m).breit, `Figur ${n} quetscht sich`).toBeLessThan(steht.breit);
      m.entsorgen();
    }
  });

  it.each([0.5, 1, 1.6])('zieht sich an einer %f m hohen Kante hoch, die Hände bleiben darauf liegen', (kante) => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' }), bilder = Math.round(ZIEHDAUER / BILD);
      m.zustand('springt');
      rechne(m, 0.3);
      // Bei 1,6 m hängt sie nach dem Absprung schon höher; von dort sind es noch höchstens 0,7 m.
      const rest = Math.min(kante, 0.7);
      let schlimmstes = 0;
      for (let i = 1; i <= bilder; i++) {
        m.zustand('zieht_hoch', rest / ZIEHDAUER);
        m.gruppe.position.set(0, (rest * i) / bilder, (KANTENABSTAND + 0.1) * (i / bilder));
        m.aktualisieren(BILD);
        if (i > bilder * 0.45 && i < bilder * 0.75) for (const h of HAENDE) schlimmstes = Math.max(schlimmstes, Math.abs(punkt(m, h).y - rest));
      }
      expect(schlimmstes, `Figur ${n}: Hand zur Kante`).toBeLessThan(0.12);
      m.zustand('stehen');
      rechne(m, 0.5);
      for (const p of auftritt(m, n)) expect(Math.abs(p.y - rest)).toBeLessThan(0.02);
      m.entsorgen();
    }
  });

  it('federt nach dem Fall ein, nach einem tieferen tiefer, und steht danach wieder wie zuvor', () => {
    const kopf = (m: Menschfigur): number => Math.max(...ecken(m, 5).map((p) => p.y)) - m.gruppe.position.y;
    const tiefe = (hoehe: number): number => {
      const m = baueMensch({ farbe: 1, guete: 'niedrig' });
      rechne(m, 1);
      const steht = kopf(m);
      m.gruppe.position.y = hoehe;
      m.aktualisieren(BILD);
      for (let v = 0, y = hoehe; y > 0;) { v += 22 * BILD; y = Math.max(0, y - v * BILD); m.zustand('faellt'); m.gruppe.position.y = y; m.aktualisieren(BILD); }
      m.zustand('stehen');
      let tief = steht;
      for (let i = 0; i < 20; i++) { m.aktualisieren(BILD); tief = Math.min(tief, kopf(m)); }
      rechne(m, 1.2);
      expect(Math.abs(kopf(m) - steht)).toBeLessThan(0.02);
      m.entsorgen();
      return steht - tief;
    };
    const flach = tiefe(0.6), tief = tiefe(2.5);
    expect(flach).toBeGreaterThan(0.04);
    expect(tief).toBeGreaterThan(flach * 1.25);
  });

  it('blinkt nur, solange sie unangreifbar ist, und hat danach wieder ihre eigenen Farben', () => {
    const m = baueMensch({ farbe: 0, guete: 'niedrig' });
    const licht = (): number => (netze(m)[0]!.material as unknown as { emissive: { r: number } }).emissive.r;
    const linie = (): number => (netze(m)[1]!.material as MeshBasicMaterial).color.getHex(), tinte = linie();
    const blitze = (sekunden: number): number => {
      let zahl = 0, an = false;
      for (let i = 0; i < sekunden * 60; i++) { m.aktualisieren(BILD); const hell = licht() > 0.1; if (hell && !an) zahl++; an = hell; }
      return zahl;
    };
    expect(blitze(1)).toBe(0);
    m.unangreifbar(true);
    m.zustand('laufen', 4.2);
    // Weniger als drei Blitze je Sekunde: Schnelleres Flackern kann Anfälle auslösen.
    expect(blitze(2)).toBe(5);
    m.unangreifbar(false);
    m.aktualisieren(BILD);
    expect(licht()).toBe(0);
    expect(linie()).toBe(tinte);
    m.zustand('unangreifbar', 4.2);
    expect(blitze(2)).toBe(5);
    m.zustand('stehen');
    m.aktualisieren(BILD);
    expect(licht()).toBe(0);
    m.entsorgen();
  });

});

describe('Mensch: benommen', () => {
  const benommen = (m: Menschfigur): Object3D => m.gruppe.getObjectByName('benommen')!;
  /** So viele Sterne kreisen gerade: Ihre Knochen sind die ersten fünf, und wer weg ist, ist winzig. */
  const sterne = (m: Menschfigur): number => benommen(m).children.filter((k): k is Bone => k instanceof Bone).slice(0, STERNE).filter((k) => new Vector3().setFromMatrixScale(k.matrix).x > 0.05).length;
  const liege = (m: Menschfigur, von: number, bis: number, dauer: number): void => { for (let t = von; t < bis; t += BILD) { m.zustand('liegt', dauer - t); m.aktualisieren(BILD); } };

  it('liegt sie, kreisen fünf Sterne, und einer nach dem anderen verschwindet, bis sie steht', () => {
    for (const dauer of [1.25, 7]) {
      const m = baueMensch({ farbe: 0, guete: 'niedrig' }), gezaehlt: number[] = [];
      m.zustand('stehen');
      rechne(m, 0.3);
      expect(benommen(m).visible).toBe(false);
      for (let i = 0; i < 20; i++) { liege(m, (i / 20) * dauer, ((i + 1) / 20) * dauer, dauer); gezaehlt.push(sterne(m)); }
      expect(Math.max(...gezaehlt)).toBe(5);
      const abwaerts = gezaehlt.slice(gezaehlt.indexOf(5));
      expect(abwaerts).toEqual([...abwaerts].sort((a, b) => b - a));
      expect(new Set(abwaerts).size, `${dauer} s`).toBeGreaterThanOrEqual(5);
    }
  });

  it('drückt sie sich hoch, stemmt sie sich mit jedem Druck ein Stück auf, und lässt sie nach, sackt sie zurück; vom Ruckeln der Leitung hebt sie sich nicht', () => {
    const m = baueMensch({ farbe: 1, guete: 'niedrig' });
    let rest = 6.2, uhr = 0;
    /** Wo der Kopf ist: Nach den Sternen kommen die Knochen der beiden Spiralaugen. */
    const kopf = (): number => new Vector3().setFromMatrixPosition(benommen(m).children.filter((k): k is Bone => k instanceof Bone)[STERNE]!.matrix).y;
    /** `jeSekunde` Drücke; die Zeit kommt in Stufen von einem Takt. */
    const lauf = (sekunden: number, jeSekunde: number): number => {
      let hoch = 0, naechster = jeSekunde ? 0 : Infinity;
      for (let t = 0; t < sekunden; t += BILD) {
        if (t >= naechster) { rest -= 0.2; naechster += 1 / jeSekunde; }
        rest -= BILD; uhr += BILD;
        m.zustand('liegt', rest + (uhr % 0.05)); m.aktualisieren(BILD);
        if (t > sekunden - 0.3) hoch = Math.max(hoch, kopf());
      }
      return hoch;
    };
    const flach = lauf(1.2, 0), flink = lauf(1.2, 4);
    expect(flink - flach).toBeGreaterThan(0.15);
    const ruhig = lauf(1.6, 0);
    expect(ruhig - flach).toBeLessThan(0.05);
  });

  it('hat sie alles gespart, hält sie sich oben, bis sie steht, auch wenn niemand mehr drückt', () => {
    const muehe = (drucke: number): number => {
      const a = new Aufrappeln();
      let rest = 6.2;
      a.beginne(rest);
      for (let i = 0; i < drucke; i++) for (let t = 0; t < 0.2; t += BILD) { if (t === 0) rest -= 0.2; rest -= BILD; a.schritt(rest, BILD); }
      for (let t = 0; t < 1; t += BILD) { rest -= BILD; a.schritt(rest, BILD); }
      return a.muehe;
    };
    expect(muehe(15)).toBeGreaterThan(0.6);
    expect(muehe(13)).toBeLessThan(0.3);
  });

  it('steht sie wieder, ist ihr noch einen Augenblick flau, dann ist alles weg und sie so groß wie zuvor', () => {
    const m = baueMensch({ farbe: 2, guete: 'niedrig' });
    m.zustand('liegt', 1.25);
    m.pralle(1, false);
    m.aktualisieren(BILD);
    expect(m.gruppe.scale.y).toBeLessThan(0.75);
    expect(m.gruppe.scale.x).toBeGreaterThan(1.15);
    liege(m, 0, 1.25, 1.25);
    m.zustand('stehen');
    rechne(m, 0.2);
    expect(benommen(m).visible).toBe(true);
    rechne(m, 1.6);
    expect(benommen(m).visible).toBe(false);
    expect(m.gruppe.scale.toArray()).toEqual([1, 1, 1]);
  });
});

describe('Mensch: Pinguine in Verkleidung', () => {
  it('jeder Pinguin hat seine eigene Kluft, und keine bleibt übrig', () => {
    expect(new Set(PINGUINE.map((n) => FIGUREN[n].kluft)).size).toBe(PINGUINE.length);
    expect(PINGUINE).toHaveLength(Object.keys(KLUFTEN).length);
    // Leib und Beine sind bei allen dieselben: Verkleidet läuft niemand anders.
    for (const n of PINGUINE) for (const mass of ['bein', 'arm', 'rumpf', 'tiefe', 'schuh', 'kopf'] as const) expect(FIGUREN[n][mass], `Figur ${n}: ${mass}`).toEqual(FIGUREN[5][mass]);
  });

  it('das Glas des Astronauten ist der einzige Aufruf, den eine Figur mehr braucht, und mit ihm kostet keine über ein Fünftel mehr als der erste Pinguin', () => {
    for (const guete of ['hoch', 'niedrig'] as const) {
      const last = NUMMERN.map((farbe) => {
        const m = baueMensch({ farbe, guete }), teile = m.gruppe.children.filter((k): k is Mesh => k instanceof Mesh);
        const aus = { aufrufe: teile.length, dreiecke: teile.reduce((a, k) => a + (k.geometry.index?.count ?? 0) / 3, 0) };
        m.entsorgen();
        return aus;
      });
      expect(last.map((l) => l.aufrufe)).toEqual(NUMMERN.map((n) => (FIGUREN[n].kluft === 'astronaut' ? 3 : 2)));
      // So viele hatte er, bevor die anderen dazukamen.
      for (const n of PINGUINE) expect(last[n]!.dreiecke, `Figur ${n}, ${guete}`).toBeLessThanOrEqual(1.2 * (guete === 'hoch' ? 8_136 : 6_036));
    }
  });

  it('in keiner Haltung greift der Astronaut durch sein Glas', () => {
    const m = baueMensch({ farbe: 8, guete: 'niedrig' }), glas = m.gruppe.getObjectByName('glas') as Mesh, mitte = new Vector3(), hand = new Vector3();
    glas.geometry.computeBoundingBox();
    const halb = glas.geometry.boundingBox!.max.y;
    let nah = Infinity, wo = '';
    for (const z of zustandsnamen) {
      m.zustand(z, TEMPO[z] ?? 0);
      // Beim Wechsel dürfen sie streifen, danach nicht mehr.
      rechne(m, 0.5);
      for (let i = 0; i < 30; i++) {
        rechne(m, 0.07, 0.035);
        m.gruppe.updateMatrixWorld(true);
        mitte.setFromMatrixPosition(glas.matrixWorld);
        for (const name of ['handL', 'handR']) { const d = hand.setFromMatrixPosition(m.gruppe.getObjectByName(name)!.matrixWorld).distanceTo(mitte); if (d < nah) { nah = d; wo = z; } }
      }
    }
    m.entsorgen();
    expect(nah, wo).toBeGreaterThan(halb);
  });

  it('der Umhang des Ritters steckt in keiner Haltung im Leib', () => {
    const m = baueMensch({ farbe: 12, guete: 'niedrig' }), netz = netze(m)[0]!, index = netz.geometry.index!, knochen = netz.skeleton.bones;
    const an = netz.geometry.getAttribute('skinIndex'), schwer = netz.geometry.getAttribute('skinWeight'), umhang = knochen.findIndex((k) => k.name === 'umhang');
    const ganzAm = (i: number): boolean => [0, 1, 2, 3].some((k) => an.getComponent(i, k) === umhang && schwer.getComponent(i, k) > 0.9);
    // Der Leib hängt an den ersten vier Knochen, das sind die des Rumpfs.
    const amRumpf = (i: number): boolean => [0, 1, 2, 3].every((k) => schwer.getComponent(i, k) < 0.01 || an.getComponent(i, k) < 4);
    const stoff = Array.from({ length: an.count }, (_, i) => i).filter(ganzAm), leib: number[] = [];
    for (let i = 0; i < index.count; i += 3) { const d = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (d.every(amRumpf)) leib.push(...d); }
    const strahl = new Raycaster(), werkstoff = new MeshBasicMaterial({ side: DoubleSide });
    const schlimm: string[] = [];
    for (const z of zustandsnamen) {
      m.zustand(z, TEMPO[z] ?? 0);
      let tief = 0;
      for (let n = 0; n < 4; n++) {
        rechne(m, 0.41);
        const alle = ecken(m), form = new BufferGeometry().setFromPoints(alle);
        form.setIndex(new BufferAttribute(new Uint32Array(leib), 1));
        const rumpf = new Mesh(form, werkstoff), achse = knochen.slice(0, 4).map((k) => new Vector3().setFromMatrixPosition(k.matrixWorld));
        for (const i of stoff) {
          const p = alle[i]!, von = achse.slice(0, 3).map((a, k) => { const b = achse[k + 1]!, l = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(l) / l.lengthSq())); return a.clone().addScaledVector(l, t); }).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0]!;
          const weit = von.distanceTo(p);
          strahl.set(von, p.clone().sub(von).normalize());
          for (const t of strahl.intersectObject(rumpf)) tief = Math.max(tief, t.distance - weit);
        }
        form.dispose();
      }
      if (tief > 0.01) schlimm.push(`${z}: ${(tief * 100).toFixed(1)} cm`);
    }
    werkstoff.dispose();
    m.entsorgen();
    expect(schlimm).toEqual([]);
  }, 60_000);
});

describe('Mensch: Last fürs Gerät', () => {
  it('keine Figur hat mehr Dreiecke als vor der Fangjagd', () => {
    // Gemessen am Stand davor, Farbe und Umriss zusammen. Ab 3 kamen alle später dazu und dürfen höchstens so viel kosten wie die teuerste alte.
    const vorher = { hoch: [12_864, 12_592, ...Array<number>(12).fill(14_340)], niedrig: [6_456, 6_552, ...Array<number>(12).fill(7_172)] };
    for (const guete of ['hoch', 'niedrig'] as const) for (const farbe of NUMMERN) {
      const m = baueMensch({ farbe, guete }), zahl = netze(m).reduce((a, k) => a + (k.geometry.index?.count ?? 0) / 3, 0);
      m.entsorgen();
      expect(zahl, `Figur ${farbe}, ${guete}`).toBeLessThanOrEqual(vorher[guete][farbe]!);
    }
  });

  it('braucht am Handy zu dritt unter 20 % der erlaubten Dreiecke, zu fünft unter 30 % und zu sechst unter 33 %', () => {
    const dreiecke = (guete: 'hoch' | 'niedrig'): number[] => NUMMERN.map((farbe) => {
      const m = baueMensch({ farbe, guete });
      expect(netze(m)).toHaveLength(2);
      const s = netze(m).reduce((a, k) => a + (k.geometry.index?.count ?? 0) / 3, 0);
      m.entsorgen();
      return s;
    }).sort((a, b) => b - a), summe = (zahlen: number[]): number => zahlen.reduce((a, b) => a + b, 0);
    const niedrig = dreiecke('niedrig');
    // Immer die teuersten, damit es für jede Auswahl gilt: Mehr als sechs stehen nie im Bild, denn zu acht sind zwei Aliens dabei.
    expect(summe(niedrig.slice(0, 3))).toBeLessThan(24_000);
    expect(summe(niedrig.slice(0, 5))).toBeLessThan(36_000);
    expect(summe(niedrig.slice(0, 6))).toBeLessThan(39_600);
    expect(summe(dreiecke('hoch').slice(0, 5))).toBeLessThan(45_000);
  });

  it('entsorgen gibt Geometrie, Werkstoffe und Skelett frei und nimmt die Figur aus der Szene', () => {
    const m = baueMensch({ farbe: 1, guete: 'hoch' }), szene = new Group();
    szene.add(m.gruppe);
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

/**
 * Prüft die fertigen Figuren von außen: Jede Prüfung baut sie, lässt sie laufen und misst die Ecken und
 * Knochen, die auch gezeichnet würden. Wie es aussieht, zeigt nur die Probeseite (proben/mensch.html).
 */
import { BoxGeometry, Bone, Group, Mesh, MeshBasicMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { baueMensch, type Menschfigur, type MenschZeichenname, type MenschZustandsname } from '../mensch';
import { FIGUREN, type FigurNummer } from './figuren';
import { AUSSTIEG, JAGDZUSTAENDE, KANTENABSTAND, ZIEHDAUER } from './jagdzustaende';
import { KLETTERABSTAND, KLETTERARTEN, kletterlage } from './klettern';
import { KERNZEICHEN, ZEICHEN } from './zeichen';
import { KERNZUSTAENDE, ZUSTAENDE, type Zustandsname } from './zustaende';

const BILD = 1 / 60;
const NUMMERN: readonly FigurNummer[] = [0, 1, 2];
const zustandsnamen = Object.keys(ZUSTAENDE) as Zustandsname[];
const TEMPO: Partial<Record<Zustandsname, number>> = { laufen: 2.4, schleichen: 0.8, ziehen: 0.8, schieben: 0.8, tragen: 1.9, rennen: 3.2, klettert_leiter: 2.8, klettert_netz: 2.8, klettert_seil: 2.2, traegt_brett: 3.4, traegt_ballon: 3.4, unangreifbar: 4.2 };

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
    ['langsam', 'laufen', gerade(0.7)], ['normal', 'laufen', gerade(1.6)], ['schnell', 'laufen', gerade(2.6)], ['Flucht', 'rennen', gerade(3.6)],
    ['schleichend', 'schleichen', gerade(0.8)], ['rückwärts ziehend', 'ziehen', gerade(-0.7)], ['schiebend', 'schieben', gerade(0.7)],
    ['tragend', 'tragen', gerade(1.8)], ['in der Kurve', 'laufen', kreis(2, 1.2)], ['seitwärts', 'laufen', (t, g) => g.position.set(1.2 * t, 0, 0)],
    ['Fangjagd', 'laufen', gerade(4.2), 0.006], ['Fangjagd, enge Kurve', 'laufen', kreis(4.2, 2.5), 0.006], ['Fangjagd, unangreifbar', 'unangreifbar', gerade(4.2), 0.006],
    ['mit Brett', 'traegt_brett', gerade(3.4)], ['mit Ballon', 'traegt_ballon', gerade(3.4)],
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
    // In der Fangjagd sind es bis 0,197: Lässt sie den Ballon los, schlägt der Ellbogen um, die Hand selbst kommt auf 0,16.
    const m = baueMensch({ farbe: 1, guete: 'niedrig' }), knochen = m.gruppe.children.filter((k): k is Bone => k instanceof Bone);
    const lage = (): (Vector3 | null)[] => knochen.map((k) => (k.matrix.getMaxScaleOnAxis() > 0.05 ? new Vector3().setFromMatrixPosition(k.matrix) : null));
    let schlimmster = 0, schlimmsterJagd = 0, wo = '', woJagd = '';
    for (const von of zustandsnamen) for (const nach of zustandsnamen) {
      // Vom Sofa aus klettert und zieht sich niemand hoch: Das Sofa gibt es nur im alten Spiel, die Kante nur in der Jagd.
      if (von === nach || (von === 'sofa' && nach in JAGDZUSTAENDE)) continue;
      m.zustand(von, TEMPO[von] ?? 0);
      rechne(m, 0.8, 1 / 30);
      const jagd = von in JAGDZUSTAENDE || nach in JAGDZUSTAENDE;
      let vorher = lage();
      m.zustand(nach, TEMPO[nach] ?? 0);
      for (let i = 0; i < 6; i++) {
        m.aktualisieren(BILD);
        const jetzt = lage();
        jetzt.forEach((p, k) => { const v = vorher[k], s = p && v ? p.distanceTo(v) : 0; if (jagd) { if (s > schlimmsterJagd) { schlimmsterJagd = s; woJagd = `${von} → ${nach}`; } } else if (s > schlimmster) { schlimmster = s; wo = `${von} → ${nach}`; } });
        vorher = jetzt;
      }
    }
    m.entsorgen();
    expect(schlimmster, wo).toBeLessThan(0.18);
    expect(schlimmsterJagd, woJagd).toBeLessThan(0.2);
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

describe('Mensch: Fangjagd', () => {
  const punkt = (m: Menschfigur, name: string): Vector3 => { m.gruppe.updateMatrixWorld(true); return new Vector3().setFromMatrixPosition(m.gruppe.getObjectByName(name)!.matrixWorld); };
  const HAENDE = ['handL', 'handR'] as const;

  it.each([['leiter', 2.8], ['netz', 2.8], ['seil', 2.2]] as const)('klettert an %s: Hände und Füße greifen im Wechsel und rutschen nicht', (art, tempo) => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' }), bau = FIGUREN[n];
      // Erst ein Stück laufen: Was dabei gemessen wird, darf den Griff an der Leiter nicht verschieben.
      for (let i = 0; i < 60; i++) { m.gruppe.position.x = i * 0.07; m.zustand('laufen', 4.2); m.aktualisieren(BILD); }
      let vorher: Vector3[] = [], fest = 0, schlimmstes = 0, daneben = 0, beideLos = 0;
      const gegriffen = [0, 0];
      let losVorher = [false, false];
      for (let i = 0; i < 180; i++) {
        const y = (i * tempo) / 60, k = kletterlage(bau, KLETTERARTEN[art], y);
        m.gruppe.position.y = y;
        m.zustand(`klettert_${art}`, tempo);
        m.aktualisieren(BILD);
        const jetzt = HAENDE.map((h) => punkt(m, h)), los = [k.haende.L.los > 0, k.haende.R.los > 0];
        // Die erste halbe Sekunde ist der Wechsel aus dem Stand.
        if (i > 30) {
          if (los[0] && los[1]) beideLos++;
          jetzt.forEach((p, s) => {
            if (!los[s] && losVorher[s]) gegriffen[s]!++;
            if (los[s] || losVorher[s]) return;
            fest++;
            schlimmstes = Math.max(schlimmstes, Math.abs(p.y - vorher[s]!.y));
            daneben = Math.max(daneben, Math.abs(p.y - y - [k.haende.L.y, k.haende.R.y][s]!));
          });
        }
        vorher = jetzt;
        losVorher = los;
      }
      m.entsorgen();
      expect(fest, `Figur ${n}: Hände halten auch einmal fest`).toBeGreaterThan(60);
      expect(schlimmstes, `Figur ${n}: Weg einer haltenden Hand je Bild`).toBeLessThan(0.015);
      expect(daneben, `Figur ${n}: Hand neben der Sprosse`).toBeLessThan(0.02);
      expect(gegriffen[0]).toBeGreaterThan(5);
      expect(Math.abs(gegriffen[0]! - gegriffen[1]!)).toBeLessThanOrEqual(1);
      expect(beideLos / 149, `Figur ${n}: Anteil ohne Griff`).toBeLessThan(0.5);
    }
  });

  it('hängt still, wenn sie auf der Leiter anhält, und die Hände liegen an der Sprosse', () => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' });
      m.gruppe.position.y = 1;
      m.zustand('klettert_leiter', 0);
      rechne(m, 1.5);
      const vorher = HAENDE.map((h) => punkt(m, h));
      rechne(m, 0.5);
      HAENDE.forEach((h, i) => {
        expect(punkt(m, h).distanceTo(vorher[i]!)).toBeLessThan(0.005);
        expect(Math.abs(punkt(m, h).z - KLETTERABSTAND)).toBeLessThan(0.12);
      });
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

  it('steigt mit beiden Füßen über den Rand', () => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' });
      rechne(m, 0.5);
      const hoch = [0, 0];
      m.zustand('steigt_aus');
      for (let i = 1; i <= 60; i++) {
        m.gruppe.position.z = (AUSSTIEG.weg * i) / 60;
        m.aktualisieren(BILD);
        // Auf halbem Weg liegt der Rand. Gemessen wird, wo der Schuh ihn überquert.
        ['schuhL', 'schuhR'].forEach((s, k) => { const p = punkt(m, s); if (Math.abs(p.z - AUSSTIEG.weg / 2) < 0.09) hoch[k] = Math.max(hoch[k]!, p.y); });
      }
      for (const h of hoch) expect(h, `Figur ${n}`).toBeGreaterThan(AUSSTIEG.rand);
      m.entsorgen();
    }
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

  it('trägt das Brett neben dem Kopf und den Ballon darüber, auch im Sprung, und gibt beide unverändert zurück', () => {
    for (const n of NUMMERN) {
      const m = baueMensch({ farbe: n, guete: 'niedrig' }), brett = new Mesh(new BoxGeometry(2, 0.06, 0.3)), ballon = new Mesh(new BoxGeometry(0.6, 1.2, 0.6));
      for (const [last, zustand] of [[brett, 'traegt_brett'], [ballon, 'traegt_ballon']] as const) {
        m.tragen(last);
        m.zustand(zustand, 3.4);
        rechne(m, 1);
        for (const z of [zustand, 'springt', 'faellt'] as const) {
          m.zustand(z, 3.4);
          rechne(m, 0.4);
          m.gruppe.updateMatrixWorld(true);
          const mitte = last.getWorldPosition(new Vector3()), kopf = Math.max(...ecken(m, 9).map((p) => p.y));
          expect(last.parent, z).toBe(m.gruppe);
          if (last === brett) expect(Math.abs(mitte.x), `Figur ${n}, ${z}`).toBeGreaterThan(FIGUREN[n].kopf[0]);
          else expect(mitte.y + 0.2, `Figur ${n}, ${z}`).toBeGreaterThan(kopf);
        }
        m.tragen(null);
        expect(last.parent).toBeNull();
        expect(last.scale.x).toBe(1);
        expect(last.quaternion.w).toBe(1);
      }
      m.entsorgen();
    }
  });
});

describe('Mensch: Last fürs Gerät', () => {
  it('keine Figur hat mehr Dreiecke als vor der Fangjagd', () => {
    // Gemessen am Stand davor, Farbe und Umriss zusammen. Hammer, Klebeband und Sterne sind an anderer Stelle eingespart.
    const vorher = { hoch: [12_864, 12_592, 14_340], niedrig: [6_456, 6_552, 7_172] };
    for (const guete of ['hoch', 'niedrig'] as const) for (const farbe of NUMMERN) {
      const m = baueMensch({ farbe, guete }), zahl = netze(m).reduce((a, k) => a + (k.geometry.index?.count ?? 0) / 3, 0);
      m.entsorgen();
      expect(zahl, `Figur ${farbe}, ${guete}`).toBeLessThanOrEqual(vorher[guete][farbe]!);
    }
  });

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

/** Was dem Blick im Weg steht, muss weg, und zwar genau das; und das Licht des Alien muss an denselben Mauern enden wie dessen Sicht im Kern. */
import { Group, Mesh, MeshToonMaterial, PerspectiveCamera, ShaderLib, SkinnedMesh, Vector2, Vector3, type Vector4 } from 'three';
import { describe, expect, it } from 'vitest';

import { fachMitte, freieSicht, HANDHOCH, HOCHPLATTEN, imIrrgang, INNEN, KARTON, MAUER, MOEBEL, PAPPE, RUTSCHBAHN, RUTSCHE, TUEREN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE, GARAGENTIEFE, GARAGENTOR, inGarage, TREPPE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import { BAD, HEIZRAUM } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { TERRARIENRAUM, TERRARIENTUER } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { DECKMOEBEL, gedeckt } from '@brauweg/schuhkarton-kern/jagd/deckung';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DECKUNG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { insBild } from './ebene';
import { davor, Freiblick, KOERPER, mitFreiblick, mitFreiecke, wandZwischen } from './freiblick';
import { baueHaus } from './modelle/haus';
import { JAGDMODELLE } from './modelle/auswahl';
import { STUECKMASS, STUECKORT } from '../modelle/stil-haus';

/** So steht die Kamera eines Menschen, der von ihr weg in Richtung (dx, dz) schaut. */
const hinter = (p: Punkt, dx: number, dz: number, weit = 4.3): { x: number; y: number; z: number } => ({ x: p.x - dx * weit, y: 3, z: p.z - dz * weit });
const namen = (p: Punkt, dx: number, dz: number): string[] => davor(hinter(p, dx, dz), { ...p, y: 0 }).map((k) => k.name).sort();

/** Dasselbe in der Garage, wo alles tiefer liegt. */
const drunten = (p: Punkt, dx: number, dz: number, y = -GARAGENTIEFE): string[] => davor({ ...hinter(p, dx, dz), y: y + 3 }, { ...p, y }).map((k) => k.name).sort();

describe('Im Weg', () => {
  it('kennt jede Seite des Schuhkartons, jede Mauer und jedes Möbel, hinter dem man verschwindet', () => {
    const da = KOERPER.map((k) => k.name);
    for (const m of MOEBEL) expect(da.includes(m.id), m.id).toBe(m.dicke > 1.6);
    for (const p of HOCHPLATTEN) expect(da, p.art).toContain(p.art);
    expect(da).toEqual(expect.arrayContaining(['karton-west', 'karton-ost', 'karton-nord', 'karton-sued', 'mauer-x', 'mauer-z', 'west', 'ost', 'nord', 'sued']));
  });
  it('mitten im Zimmer steht nichts davor', () => {
    expect(namen({ x: 48, z: 33 }, 0, -1)).toEqual([]);
    expect(namen({ x: 20, z: 15 }, 0, -1)).toEqual([]);
  });
  it('wer mit dem Rücken zu einer Wand steht, sieht sich trotzdem: im Schuhkarton und davor, an der Mauer, an der Außenwand', () => {
    expect(namen({ x: KARTON.x0 + 0.6, z: 33 }, 1, 0)).toEqual(['karton-west']);
    expect(namen({ x: KARTON.x1 + PAPPE.dicke + 0.6, z: 36 }, 1, 0)).toContain('karton-ost');
    // Die Seite vor einem bleibt stehen.
    expect(namen({ x: KARTON.x0 + 0.6, z: 33 }, -1, 0)).not.toContain('karton-west');
    expect(namen({ x: MAUER.x + 1.2, z: 28 }, 1, 0)).toContain('mauer-x');
    expect(namen({ x: 40, z: MAUER.z - 1.2 }, 0, -1)).toContain('mauer-z');
    expect(namen({ x: 26, z: INNEN.z1 - 0.5 }, 0, -1)).toContain('sued');
    // Durch die Mauer im Rücken fehlt nur sie; die vor einem bleibt stehen.
    expect(namen({ x: MAUER.x - 1.2, z: 28 }, 1, 0)).not.toContain('mauer-x');
  });
  it('wer auf dem Tisch steht, dessen Tisch bleibt stehen, auch wenn die Kamera tiefer hängt; wer darunter läuft, sieht hindurch', () => {
    const tisch = HOCHPLATTEN.find((p) => p.art === 'esstisch')!, p = { x: tisch.x + 3, z: tisch.z + 2 };
    const weg = (y: number, kamera: number): string[] => davor({ x: p.x, y: kamera, z: p.z + 6 }, { ...p, y }).map((k) => k.name);
    expect(weg(tisch.y, tisch.y - 1)).not.toContain('esstisch');
    expect(weg(tisch.y, tisch.y + 4)).not.toContain('esstisch');
    expect(weg(0, tisch.y + 3)).toContain('esstisch');
  });
  it('durch eine offene Tür schaut man, ohne dass die Mauer verschwindet', () => {
    const t = TUEREN.find((e) => e.achse === 'x' && e.von > MAUER.z)!;
    expect(namen({ x: MAUER.x + 1.4, z: (t.von + t.bis) / 2 }, 1, 0)).not.toContain('mauer-x');
  });
  it('im Kleiderschrank steht nie mehr im Weg, als sich zugleich auflösen kann', () => {
    let meist = 0;
    for (let s = 0; s < 6; s++) for (let r = 0; r < 3; r++) for (let w = 0; w < 6.3; w += 0.2) meist = Math.max(meist, namen(fachMitte(s, r), Math.sin(w), Math.cos(w)).length);
    expect(meist).toBeGreaterThan(1); expect(meist).toBeLessThanOrEqual(8);
  });
  it('in der Garage auch nicht, auch nicht in ihren Ecken', () => {
    let meist = 0;
    for (let x = GARAGE.x0 + 0.6; x < GARAGE.x1; x += 1.7) for (let z = GARAGE.z0 + 0.6; z < GARAGE.z1; z += 1.7) for (let w = 0; w < 6.3; w += 0.4) meist = Math.max(meist, drunten({ x, z }, Math.sin(w), Math.cos(w)).length);
    expect(meist).toBeGreaterThan(3); expect(meist).toBeLessThanOrEqual(8);
  });
  it('was am Schuhkarton hängt, verschwindet mit seiner Seite: der Aufkleber, das Seil, die Flicken', () => {
    const h = baueHaus({ guete: 'hoch' }), schwebt: string[] = [];
    h.ansicht('mensch'); h.aktualisieren(0);
    h.gruppe.updateMatrixWorld(true);
    const nah = (v: Vector3): boolean => { const l = Math.min(v.x - KARTON.x0, KARTON.x1 - v.x, v.z - KARTON.z0, KARTON.z1 - v.z); return l < 0.02 && l > -PAPPE.dicke - 0.5; };
    h.gruppe.traverse((o) => {
      if (!(o instanceof SkinnedMesh) || o.name === 'flecken') return;
      const ort = o.geometry.getAttribute('position'), knochen = o.geometry.getAttribute('skinIndex'), v = new Vector3();
      for (let i = 0; i < ort.count; i++) {
        const name = o.skeleton.bones[knochen.getX(i)]!.name;
        if (!/^(fest|oben|krone)-wohnzimmer$|^(sperre|frei|seil)-/.test(name) || v.fromBufferAttribute(ort, i).y < 0.25 || !nah(v)) continue;
        if (!KOERPER.some((k) => k.name.startsWith('karton-') && v.x >= k.x0 && v.x <= k.x1 && v.z >= k.z0 && v.z <= k.z1 && v.y <= k.y1)) schwebt.push(`${name} ${v.toArray().map((e) => e.toFixed(2)).join()}`);
      }
    });
    expect(schwebt).toEqual([]);
    h.entsorgen();
  });
  it('steckt die Kamera in einem Möbel, ist es sofort ganz weg, sonst bleibt ein Umriss', () => {
    const f = new Freiblick(), k = new PerspectiveCamera(62, 0.5, 0.12, 140), r = KOERPER.find((e) => e.geist && e.teile.length === 1 && e.teile[0]!.unten <= 0.1)!.teile[0]!, hoch = (f as unknown as { u: { uFreiHoch: { value: Vector4[] } } }).u.uFreiHoch.value;
    const staerke = (y: number): number => { k.position.set(r.x, y, r.z); f.stelle(k, { x: r.x, y: 0, z: r.z + r.t / 2 + 1 }, 390, 844, false, 0); return Math.max(0, ...hoch.filter((h) => h.w < 0).map((h) => h.z)); };
    expect(staerke((r.unten + r.oben) / 2)).toBe(2);
    expect(staerke(r.oben + 1)).toBe(1);
  });
  it('ein Möbel nimmt nie die Wand mit, an der es lehnt', () => {
    const halb = MAUER.dicke / 2;
    for (const k of KOERPER.filter((e) => !/^(mauer|karton|garage|terrarien|bad|heiz|tunnel)-|^(west|ost|nord|sued)$/.test(e.name))) {
      if (k.z0 > INNEN.z1 || k.x0 > INNEN.x1) {
        const r = k.x0 > INNEN.x1 ? GARAGE : k.name === 'kessel' ? HEIZRAUM : k.x0 < BAD.x1 ? BAD : TERRARIENRAUM;
        expect(k.x0, k.name).toBeGreaterThan(r.x0); expect(k.x1, k.name).toBeLessThan(r.x1);
        expect(k.z0, k.name).toBeGreaterThan(r.z0); expect(k.z1, k.name).toBeLessThan(r.z1);
        continue;
      }
      expect(k.x0, k.name).toBeGreaterThan(INNEN.x0); expect(k.x1, k.name).toBeLessThan(INNEN.x1);
      expect(k.z0, k.name).toBeGreaterThan(INNEN.z0); expect(k.z1, k.name).toBeLessThan(INNEN.z1);
      expect(k.x1 < MAUER.x - halb || k.x0 > MAUER.x + halb, k.name).toBe(true);
      expect(k.z1 < MAUER.z - halb || k.z0 > MAUER.z + halb, k.name).toBe(true);
    }
  });
  it('in der Garage fällt eine Wand samt ihrer Fassade weg, jede bis auf den Sockel über ihrem eigenen Boden', () => {
    const mitte = { x: 79, z: 37.3 };
    expect(drunten({ x: GARAGE.x1 - 0.6, z: 40.3 }, -1, 0)).toEqual(expect.arrayContaining(['garage-ost', 'garage-ost-aussen']));
    expect(drunten({ x: 72.8, z: GARAGE.z0 + 1.6 }, 0, 1)).toEqual(expect.arrayContaining(['garage-nord', 'garage-nord-aussen']));
    expect(drunten({ x: 72.8, z: GARAGE.z1 - 0.6 }, 0, -1)).toEqual(expect.arrayContaining(['garage-sued', 'garage-sued-aussen']));
    expect(drunten({ x: GARAGE.x0 + 0.6, z: 34.3 }, 1, 0)).toEqual(expect.arrayContaining(['garage-west', 'ost']));
    expect(drunten(mitte, 1, 0).filter((n) => /garage|ost/.test(n))).toEqual([]);
    for (const k of KOERPER.filter((e) => e.name.startsWith('garage-'))) expect(k.y0, k.name).toBeCloseTo(k.name.endsWith('-aussen') ? 0.2 : 0.2 - GARAGENTIEFE);
    // Innen und außen teilen sich die Mauer ohne Lücke, und kein Stück gehört zu beiden.
    const [innen, aussen] = ['garage-nord', 'garage-nord-aussen'].map((n) => KOERPER.find((k) => k.name === n)!);
    expect(aussen!.z1).toBe(innen!.z0);
  });
  it('wer durch den Spinnentunnel läuft, dem bleibt das Gewölbe stehen, und schaut man von der Seite hinein, geht nur diese Wand weg', () => {
    const halb = (VERBINDUNG.z0 + VERBINDUNG.z1) / 2;
    for (let x = VERBINDUNG.x0 + 0.1; x <= VERBINDUNG.x1 + 2; x += 0.25) for (const r of [-1, 1]) {
      const f = insBild({ x, y: 0, z: halb }), k = { x: x + r * 1.1, z: halb };
      expect(davor({ ...k, y: insBild({ ...k, y: 0 }).y + 1.35 }, f).map((e) => e.name).filter((n) => /^(tunnel|heiz|bad|garage)-/.test(n)), `${x} ${r}`).toEqual([]);
    }
    const x = 31.35, mitte = insBild({ x, y: 0, z: halb }), von = (z: number): string[] => davor({ x, y: mitte.y + 2.6, z }, mitte).map((k) => k.name).filter((n) => /^(tunnel|heiz|bad|garage)-/.test(n)).sort();
    expect(von(halb - 3.5)).toEqual(['heiz-sued', 'tunnel-nord']); expect(von(halb + 3.5)).toEqual(['bad-kerbe', 'tunnel-sued']);
  });
  it('im Heizraum geht die Wand weg, hinter der die Kamera steht, und der Kessel wird durchscheinend', () => {
    const von = (x: number, z: number, f: Punkt3): string[] => davor({ x, y: 3, z }, f).map((k) => k.name), mitte = { x: 30.6, y: 0, z: 49.6 };
    expect(von(30.6, 45, mitte)).toEqual(expect.arrayContaining(['sued', 'heiz-nord'])); expect(von(26, 49.6, mitte)).toContain('heiz-west'); expect(von(30.6, 50.9, mitte).filter((n) => /-/.test(n))).toEqual([]);
    expect(von(35, 49.6, { x: 32.9, y: 0, z: 49.6 })).toContain('kessel'); expect(KOERPER.find((k) => k.name === 'kessel')!.geist).toBe(true);
  });
  it('was in der Garage steht, steht im Bild auf ihrem Boden, und wer auf dem Podest steht, dem fehlt nichts unter den Füßen', () => {
    for (const m of MOEBEL.filter((e) => e.dicke > 1.6 && inGarage(e))) expect(KOERPER.find((k) => k.name === m.id)!.teile[0]!.oben, m.id).toBeCloseTo(m.y - GARAGENTIEFE);
    const podest = TREPPE[0]!;
    expect(davor({ x: podest.x + 5, y: 3, z: podest.z }, { x: podest.x, y: 0, z: podest.z })).toEqual([]);
  });
  it('auf der Rutsche bleibt das Blech stehen; erst unten gibt der obere Teil der Spule den Blick frei', () => {
    const { mitte } = RUTSCHE, auf = (i: number): Punkt3 => insBild(RUTSCHBAHN[i]!), ende = RUTSCHBAHN.length - 3, von = (f: Punkt3, y: number): string[] => davor({ x: mitte.x, y: f.y + y, z: mitte.z }, f).map((k) => k.name).filter((n) => n.startsWith('rutsche'));
    // Oben auf der Spirale fehlt nichts, auch wenn die Kamera über dem Glaskern steht.
    expect(von(auf(8), 3)).toEqual([]);
    expect(von(auf(ende), 4)).toEqual(['rutsche-oben']);
    // Wer daneben steht, für den geht sie im Ganzen weg wie jedes andere Ding.
    expect(davor({ x: mitte.x, y: 1, z: mitte.z - 3.4 }, { x: mitte.x, y: -GARAGENTIEFE, z: mitte.z + 3.6 }).map((k) => k.name)).toContain('rutsche');
    expect(davor({ x: mitte.x, y: 1, z: mitte.z - 3.4 }, { x: mitte.x, y: -GARAGENTIEFE, z: mitte.z + 3.6 }).map((k) => k.name)).not.toContain('rutsche-oben');
  });
  it('wandZwischen fragt nach Wänden zwischen zwei Stellen am Boden', () => {
    expect(wandZwischen({ x: KARTON.x0 - 3, z: 34 }, { x: KARTON.x0 + 1, z: 34 })).toBe(true);
    expect(wandZwischen({ x: KARTON.x0 + 2, z: 34 }, { x: KARTON.x1 - 2, z: 35 })).toBe(false);
    // Zwischen Küche und Garage steht die Mauer, und auch das große Tor darin ist für Menschen zu.
    const tor = (GARAGENTOR.von + GARAGENTOR.bis) / 2;
    expect(wandZwischen({ x: 66, z: 39.3 }, { x: 71, z: 39.3 })).toBe(true);
    expect(wandZwischen({ x: 67, z: tor }, { x: 71, z: tor })).toBe(true);
    expect(wandZwischen({ x: 72, z: 39.3 }, { x: 72, z: 24.3 })).toBe(false);
    // Zu den Terrarien steht eine Tür offen, daneben die Wand.
    const offen = (TERRARIENTUER.von + TERRARIENTUER.bis) / 2;
    expect(wandZwischen({ x: offen, z: 45 }, { x: offen, z: 49 })).toBe(false);
    expect(wandZwischen({ x: 50, z: 45 }, { x: 50, z: 49 })).toBe(true);
  });
});

/** Dieselbe Rechnung wie `freiTuer` im Zusatz, für den Vergleich mit dem Kern. */
const tuer = (hier: readonly [number, number], dort: readonly [number, number], achse: 'x' | 'z'): number => {
  const bei = MAUER[achse], a = hier[0] - bei, b = dort[0] - bei;
  if (a * b >= 0) return 1;
  const l = hier[1] + (dort[1] - hier[1]) * (a / (a - b)), d = Math.max(...TUEREN.filter((t) => t.achse === achse).map((t) => Math.min(l - t.von, t.bis - l)));
  const w = 0.05 + 0.05 * Math.abs(b), s = Math.min(1, Math.max(0, (d + w) / (2 * w)));
  return s * s * (3 - 2 * s);
};

/** Dieselbe Rechnung wie `freiDeckung` im Zusatz: 0 im Schatten eines Möbels, 1 hell. */
const weich = (a: number, b: number, w: number): number => { const s = Math.min(1, Math.max(0, (w - a) / (b - a))); return s * s * (3 - 2 * s); };
const deckung = (hand: Punkt, o: Punkt): number => {
  const weit = Math.hypot(o.x - hand.x, o.z - hand.z), nah = 1 - weich(DECKUNG.nah - 0.25, DECKUNG.nah + 0.15, weit);
  if (imIrrgang(o)) return nah;
  return Math.max(nah, Math.min(...DECKMOEBEL.map((k) => {
    const ab = [Math.max(k.x0 - o.x, o.x - k.x1), Math.max(k.z0 - o.z, o.z - k.z1)] as const, dahinter = Math.hypot(Math.max(0, ab[0]), Math.max(0, ab[1]));
    if (Math.max(...ab) < 0.02 || dahinter > DECKUNG.dicht || (k.y <= HANDHOCH && hand.x > k.x0 && hand.x < k.x1 && hand.z > k.z0 && hand.z < k.z1)) return 1;
    const [dx, dz] = [o.x - hand.x, o.z - hand.z].map((d) => (Math.abs(d) < 0.001 ? 0.001 : d)) as [number, number], p = [(k.x0 - hand.x) / dx, (k.z0 - hand.z) / dz] as const, q = [(k.x1 - hand.x) / dx, (k.z1 - hand.z) / dz] as const;
    const durch = Math.min(1, Math.max(p[0], q[0]), Math.max(p[1], q[1])) - Math.max(0, Math.min(p[0], q[0]), Math.min(p[1], q[1]));
    return 1 - weich(0, 0.35, durch * Math.hypot(dx, dz)) * weich(0, 0.3, DECKUNG.dicht - dahinter);
  })));
};

describe('Licht', () => {
  it('lässt dunkel, was ein hohes Möbel oder der Kleiderschrank verdeckt, und sonst nichts', () => {
    let hell = 0, dunkel = 0;
    for (const hand of [{ x: 11, z: 38 }, { x: 11, z: 44 }, { x: 3, z: 45.4 }, { x: 40, z: 9 }, { x: 60, z: 10 }, { x: 24, z: 10 }, { x: 21, z: 4 }, { x: 46, z: 30 }]) for (let x = 0.4; x < 68; x += 0.55) for (let z = 0.4; z < 46; z += 0.55) {
      const licht = deckung(hand, { x, z }), auf = DECKMOEBEL.some((k) => x > k.x0 - 0.03 && x < k.x1 + 0.03 && z > k.z0 - 0.03 && z < k.z1 + 0.03);
      // Auf und in den Möbeln steht am Boden niemand, und am weichen Rand darf beides sein.
      if (Math.hypot(x - hand.x, z - hand.z) > 9.5 || (auf && !imIrrgang({ x, z })) || (licht > 0.03 && licht < 0.97)) continue;
      const zu = gedeckt(hand, { x, z });
      // Dasselbe gilt für einen Blick, der ein Möbel nur an der Ecke streift.
      if ([[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].some(([a, b]) => gedeckt(hand, { x: x + a!, z: z + b! }) !== zu)) continue;
      expect(licht < 0.5, `${hand.x},${hand.z} -> ${x.toFixed(2)},${z.toFixed(2)}`).toBe(zu);
      if (licht > 0.5) hell++; else dunkel++;
    }
    expect(Math.min(hell, dunkel)).toBeGreaterThan(300);
  });
  it('fällt genau dorthin, wohin das Alien im Kern freie Sicht hat', () => {
    let hell = 0, dunkel = 0;
    for (const hand of [{ x: 28, z: 34 }, { x: 40, z: 12 }, { x: 25, z: 20 }, { x: 50, z: 26 }, { x: 33, z: 24.4 }]) for (let x = 1; x < 68; x += 1.7) for (let z = 1; z < 46; z += 1.7) {
      // In der Mauer selbst steht niemand.
      if (Math.abs(x - MAUER.x) < 0.8 || Math.abs(z - MAUER.z) < 0.8) continue;
      const licht = tuer([hand.x, hand.z], [x, z], 'x') * tuer([hand.z, hand.x], [z, x], 'z');
      // Am weichen Rand darf beides sein.
      if (licht > 0.05 && licht < 0.95) continue;
      expect(licht > 0.5, `${hand.x},${hand.z} -> ${x},${z}`).toBe(freieSicht(hand, { x, z }));
      if (licht > 0.5) hell++; else dunkel++;
    }
    expect(Math.min(hell, dunkel)).toBeGreaterThan(300);
  });
  it('der Zusatz trägt Mauern und Türen des Kerns', () => {
    const text = mitFreiblick('void main() {}');
    for (const { von, bis } of TUEREN) expect(text).toContain(`${von.toFixed(2)}, ${bis.toFixed(2)}`);
    for (const bei of [MAUER.x, MAUER.z]) expect(text).toContain(`${bei.toFixed(2)}, vec4(`);
    for (const k of DECKMOEBEL) expect(text).toContain(`freiMoebel(hand, o, vec4(${[k.x0, k.x1, k.z0, k.z1].map((n) => n.toFixed(2)).join(', ')})`);
    expect(text).not.toMatch(/DECKMOEBEL|SCHRANK|BETT|DICHT|\bNAH\b|KOERPER|\bM[XZ]\b|TUER[XZ]|ZEICHEN|\bDURCH\b/);
  });
});

describe('Ganze Gegenstände', () => {
  it('jede Ecke eines Gegenstands kennt dessen Mitte und Maß und liegt darin: Sonst löste er sich mitten im Bild halb auf', () => {
    for (const modell of [baueHaus({ guete: 'hoch' }), JAGDMODELLE.dinge({ guete: 'hoch' })]) {
      let frei = 0;
      modell.gruppe.traverse((o) => {
        const stueck = o instanceof Mesh ? o.geometry.getAttribute('aStueck') : undefined, halb = stueck && (o as Mesh).geometry.getAttribute('aHalb'), ort = stueck && (o as Mesh).geometry.getAttribute('position');
        if (!stueck || !halb || !ort) return;
        for (let i = 0; i < stueck.count; i++) {
          // Wände und Böden sind länger, als das Maß reicht; sie werden geschnitten und nicht als Ganzes durchscheinend.
          if (stueck.getW(i) < 0.5) continue;
          frei++;
          for (const a of ['getX', 'getY', 'getZ'] as const) if (Math.abs(ort[a](i) - stueck[a](i) * STUECKORT) > halb[a](i) * STUECKMASS + 0.06) throw new Error(`${o.name}: Ecke ${i} (${[ort.getX(i), ort.getY(i), ort.getZ(i)].map((n) => n.toFixed(2)).join()}) liegt außerhalb ihres Stücks, Maß ${[halb.getX(i), halb.getY(i), halb.getZ(i)].map((n) => (n * STUECKMASS).toFixed(2)).join()}`);
        }
      });
      expect(frei).toBeGreaterThan(1000);
      modell.entsorgen();
    }
  });
  it('der Zusatz für die Ecken steht nur einmal darin, nur wo es Stücke gibt, und ohne Platzhalter', () => {
    const ohne = 'void main() {\n  x;\n}', mit = mitFreiecke(`mat4 stueckLage;\n${ohne}`);
    expect(mitFreiecke(ohne)).toBe(ohne);
    expect(mitFreiecke(mit)).toBe(mit);
    expect(mit.match(/void main\(\)/g)).toHaveLength(1);
    expect(mit).not.toMatch(/\b(?:KOERPER|STUECKORT|STUECKMASS|VORFIGUR|NEBENAN|NEBENHER|SACHT|VARYINGS)\b/);
    expect(mitFreiblick('void main() {}', true)).not.toMatch(/\b(?:VARYINGS|GEGENSTAND|WAND|NAHES)\b/);
  });
});

describe('Übergänge', () => {
  const werte = (f: Freiblick): Record<string, { value: Vector4 }> => {
    const stoff = new MeshToonMaterial(), g = new Group(), s = { uniforms: {} as Record<string, { value: Vector4 }>, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
    g.add(new Mesh(undefined, stoff)); f.anwenden(g); stoff.onBeforeCompile(s as never, null as never);
    return s.uniforms;
  };
  it('eine Wand geht und kommt weich, und beim ersten Bild ist sie sofort weg', () => {
    const f = new Freiblick(), u = werte(f), k = new PerspectiveCamera(62, 2, 0.12, 140), weg = (): number => (u.uFreiHoch!.value as unknown as Vector4[])[0]!.z;
    const schau = (x: number, z: number, dt: number): void => { const p = { x, y: 0, z }; k.position.copy(hinter(p, 1, 0) as never); k.lookAt(x, 0.6, z); f.stelle(k, p, 844, 390, false, dt); };
    schau(KARTON.x0 + 0.6, 33, 0);
    expect(weg()).toBe(1);
    schau(KARTON.x0 + 6.5, 33, 0.016);
    expect(weg()).toBeGreaterThan(0.5);
    expect(weg()).toBeLessThan(1);
    for (let i = 0; i < 60; i++) schau(KARTON.x0 + 6.5, 33, 0.016);
    expect(weg()).toBe(0);
  });
  it('was der Kamera auf der Nase sitzt, ist weg, der Boden um die Figur nie', () => {
    const f = new Freiblick(), u = werte(f), k = new PerspectiveCamera(62, 2, 0.12, 140), p = { x: 48, y: 0, z: 33 }, von = hinter(p, 0, -1);
    k.position.set(von.x, von.y, von.z); k.lookAt(48, 0.6, 33);
    f.stelle(k, p, 844, 390, false, 0);
    const nah = u.uFreiNah!.value as unknown as Vector2;
    expect(nah.x).toBeGreaterThan(1);
    // Der nächste Boden am unteren Bildrand liegt weiter weg.
    expect(nah.y).toBeLessThan(von.y / Math.sin((62 * Math.PI) / 360 + Math.atan2(2.4, 4.3)) * Math.cos((62 * Math.PI) / 360));
    expect(u.uFreiOben!.value.w).toBeGreaterThan(-von.y);
  });
  it('der Fußboden löst sich nie auf, auch nicht dicht vor der Kamera; nur wer in einem Gang steckt, sieht hindurch', () => {
    const f = new Freiblick(), u = werte(f) as unknown as Record<string, { value: number }>, k = new PerspectiveCamera(62, 0.46, 0.12, 140);
    // So tief steht die Kamera beim steilsten Blick hinauf.
    k.position.set(26, 0.45, 34.8); k.lookAt(26, 2.5, 29);
    f.stelle(k, { x: 26, y: 0, z: 29.4 }, 390, 844, false, 0);
    expect(u.uFreiBoden!.value).toBeGreaterThan(-0.45 + 0.05);
    expect(u.uFreiBoden!.value).toBeLessThan(-0.45 + 0.2);
    f.stelle(k, { x: 26, y: -1.2, z: 29.4 }, 390, 844, false, 0);
    expect(u.uFreiBoden!.value).toBeLessThan(-100);
    // Im Zusatz steht der Boden vor allem, was etwas verschwinden lässt.
    const text = mitFreiblick('void main() {}'), ab = text.indexOf('void freierBlick');
    const boden = text.indexOf('hoch < uFreiBoden', ab);
    expect(boden).toBeGreaterThan(ab);
    // Davor verschwindet nur, was über einem Gang liegt, und auch das nur für den, der darin läuft.
    expect(text.slice(ab, boden).split('\n').filter((z) => z.includes('discard')).every((z) => z.includes('uFreiOberwelt.x > 0.0'))).toBe(true);
    expect(text.indexOf('discard', boden)).toBeGreaterThan(boden);
  });
  it('durchscheinend wird, was aus dem Pappstoff von three ist, außer dem Haus', () => {
    const toon = ShaderLib.toon.fragmentShader;
    expect(toon).not.toContain('vViewPosition');
    expect(mitFreiblick(toon)).toContain('korn < uFreiDurch');
    for (const name of ['vMuster', 'vGlanz']) expect(mitFreiblick(`varying vec3 ${name};\n${toon}`)).not.toContain('korn < uFreiDurch');
  });
  it('durchsicht geht von fest bis fast weg, nie ganz', () => {
    const f = new Freiblick(), d = werte(f).uFreiDurch as unknown as { value: number };
    f.durchsicht(0); expect(d.value).toBe(0);
    f.durchsicht(1); expect(d.value).toBeGreaterThan(0.8); expect(d.value).toBeLessThan(1);
  });
});

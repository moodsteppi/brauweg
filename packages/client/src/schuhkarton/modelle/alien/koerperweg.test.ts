import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';

import { GRUND, freieSicht, INNEN, KARTONMITTE, MAUER, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGE, GARAGENTIEFE, GARAGENTOR, HINDERNISSE, VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Gangart } from './gangart';
import { GEISTERWEG, Koerperweg, platzDa } from './koerperweg';
import { Netzbauer } from './netz';

const BILD = 1 / 30;
/** In jedem Zimmer zwei Stellen, der Reihe nach quer durchs Haus. */
const RUNDGANG: readonly Punkt[] = [
  { x: 27, z: 34 }, { x: 55, z: 34 }, { x: 40, z: 12 }, { x: 62, z: 18 }, { x: 12, z: 8 }, { x: 28, z: 16 }, { x: 13, z: 37 }, { x: 64, z: 43 }, { x: 3, z: 3 }, { x: 27, z: 34 },
];
const am = (k: Koerperweg, ort: Punkt, sekunden: number, je?: () => void): void => { for (let i = sekunden / BILD; i > 0; i--) { k.schritt(BILD, { ort }); je?.(); } };

describe('Der Weg des Körpers', () => {
  it('kennt Mauern, den Schuhkarton und den Rand', () => {
    expect(platzDa(27, 27)).toBe(true);
    // Im Garten hat es zwischen den Bäumen Platz, dorthin läuft es den Ausbrechern nach.
    expect(platzDa(42, -5)).toBe(true);
    // Die Hecken, an denen Menschen hochklettern, reichen ihm nur bis ans Knie; ein hoher Zaun hält es auf.
    for (const art of ['efeumauer', 'holzstoss', 'zaun'] as const) { const h = HINDERNISSE.find((x) => x.art === art && x.z < 0)!; expect(platzDa(h.x, h.z), art).toBe(art !== 'zaun'); }
    for (const [x, z] of [[MAUER.x, 5], [5, MAUER.z], [(KARTONMITTE.x0 + KARTONMITTE.x1) / 2, (KARTONMITTE.z0 + KARTONMITTE.z1) / 2], [INNEN.x0 + 0.5, 30], [GRUND.x0 + 0.5, 20]] as const) expect(platzDa(x, z), `${x}/${z}`).toBe(false);
  });

  it('folgt der Hand durch alle Zimmer, geht nur als Geist durch Mauern und Möbel, wo es außen herum weit wäre, und ist dann langsamer', () => {
    const k = new Koerperweg();
    let alt: Punkt | null = null, wege = 0, geist = false;
    for (const hand of RUNDGANG) {
      am(k, hand, 6, () => {
        if (k.geist === 0) expect(platzDa(k.x, k.z, 1.55), `${k.x}/${k.z}`).toBe(true);
        // In der Mauer selbst ist es nie fest.
        else if (Math.min(Math.abs(k.x - MAUER.x), Math.abs(k.z - MAUER.z)) < 0.3) expect(k.geist, `${k.x}/${k.z}`).toBeGreaterThan(0.6);
        // Beim ersten Mal steht es sofort da, danach läuft oder schwebt es; versetzt wird es nie. Nur quer durchs ganze Haus muss es sich auch als Geist beeilen, sonst fehlte seiner Hand der Arm.
        if (alt) expect(Math.hypot(k.x - alt.x, k.z - alt.z)).toBeLessThan((k.geist === 0 && !geist ? 18 : 24) * BILD);
        if (k.geist > 0 && !geist) wege++;
        geist = k.geist > 0;
        alt = { x: k.x, z: k.z };
      });
      const weit = Math.hypot(hand.x - k.x, hand.z - k.z);
      expect(weit, `${hand.x}/${hand.z}`).toBeGreaterThan(3);
      // In den Schuhkarton tritt es nicht, dort muss der Arm weit hinüber. Am weitesten reicht er in die Ecke unter dem Riesenbett, neben dem das Terrarium steht.
      expect(weit, `${hand.x}/${hand.z}`).toBeLessThan(hand.x === 3 ? 13 : 11);
      expect(freieSicht(k, hand, 0.5)).toBe(true);
      expect(Math.cos(Math.atan2(hand.x - k.x, hand.z - k.z) - k.winkel)).toBeGreaterThan(0.95);
      expect(k.tempo).toBeLessThan(0.1);
    }
    expect(wege).toBeGreaterThan(3);
    expect(GEISTERWEG.tempo).toBeLessThan(17);
  });

  it('läuft Ausbrechern auch durch den Garten nach, über die Hecken hinweg, statt an der ersten stehen zu bleiben', () => {
    for (const weg of [[[50, 5], [50, -6], [40, -8], [26, -8], [10, -8]], [[25, 28], [25, 18], [6, 18], [-7, 18], [-8, 6]], [[60, 28], [50, 20], [62, 20], [75, 20], [75, 34]]] as const) {
      const k = new Koerperweg();
      // Durch die Türen passt es nicht: Rechts geistert es durch die Außenwand.
      for (const [x, z] of weg) am(k, { x, z }, 3);
      const [x, z] = weg.at(-1)!;
      expect(Math.hypot(k.x - x, k.z - z), `${x}/${z} von ${k.x.toFixed(1)}/${k.z.toFixed(1)}`).toBeLessThan(9);
    }
  });

  it('steht bei den Terrarien in der Gasse zwischen den Tischen oder vor dem Glas, nie im Aquarium, und langt von dort in jede Ecke', () => {
    expect([platzDa(42, 57.5), platzDa(58, 55.7), platzDa(50, 60), platzDa(60, 63), platzDa(46, 52)]).toEqual([true, true, false, false, false]);
    for (const hand of [{ x: 41, z: 63 }, { x: 46.5, z: 62 }, { x: 49, z: 63 }, { x: 55, z: 62 }, { x: 62, z: 63 }, { x: 63, z: 50 }, { x: 40, z: 49 }]) {
      const k = new Koerperweg();
      am(k, { x: 57, z: 40 }, 1); am(k, hand, 5);
      expect(platzDa(k.x, k.z, 1.55), `${hand.x}/${hand.z}`).toBe(true);
      expect(Math.hypot(hand.x - k.x, hand.z - k.z), `${hand.x}/${hand.z} von ${k.x.toFixed(1)}/${k.z.toFixed(1)}`).toBeLessThan(11);
    }
  });

  it('geht durch seine Tür in die Garage, gleichmäßig die Treppe hinunter, und ebenso wieder hinauf', () => {
    // Aus der Küche selbst ist es um Tisch und Türrahmen herum weit, da schwebt es wie überall geradeaus. Hier steht es schon in der Tür.
    const mitte = (GARAGENTOR.von + GARAGENTOR.bis) / 2, k = new Koerperweg(), KUECHE = { x: INNEN.x1 - 8, z: mitte }, UNTEN = { x: GARAGE.x0 + 13, z: mitte };
    am(k, KUECHE, 2);
    for (const [hand, boden] of [[UNTEN, -GARAGENTIEFE], [KUECHE, 0]] as const) {
      let vorher = k.boden, inDerMauer = 0;
      am(k, hand, 6, () => {
        if (k.x > INNEN.x1 && k.x < GARAGE.x0) { inDerMauer++; expect([k.geist, k.z > GARAGENTOR.von && k.z < GARAGENTOR.bis]).toEqual([0, true]); }
        expect(Math.abs(k.boden - vorher)).toBeLessThan(0.2);
        vorher = k.boden;
      });
      expect(inDerMauer).toBeGreaterThan(0);
      expect(k.boden).toBeCloseTo(boden, 1);
      expect(Math.hypot(hand.x - k.x, hand.z - k.z)).toBeLessThan(11);
    }
  });

  it('für den Spinnentunnel vom Bad zu den Terrarien ist es viel zu groß: Seine Hand langt hinein, und will sie weiter, schwebt es ihr durch die Wand nach', () => {
    const k = new Koerperweg(), z = (VERBINDUNG.z0 + VERBINDUNG.z1) / 2;
    for (const x of [25, 30, 34, 38, 43]) {
      am(k, { x, z }, 5, () => { if (k.geist === 0) expect(platzDa(k.x, k.z, 1.55), `${k.x}/${k.z}`).toBe(true); });
      expect(Math.hypot(x - k.x, z - k.z), `${x} von ${k.x.toFixed(1)}/${k.z.toFixed(1)}`).toBeLessThan(11); expect(k.geist).toBe(0);
    }
    // Beide Enden des Tunnels liegen auf der Höhe des Hauses.
    expect(k.boden).toBeCloseTo(0, 1);
  });

  it('bleibt stehen, solange die Hand in der Nähe bleibt', () => {
    const k = new Koerperweg();
    am(k, { x: 27, z: 34 }, 2);
    const vorher = { x: k.x, z: k.z };
    am(k, { x: 27.8, z: 34.4 }, 2);
    expect(Math.hypot(k.x - vorher.x, k.z - vorher.z)).toBeLessThan(0.05);
  });

  it('erreicht jede Station von überall', () => {
    for (const [spiel, ort] of Object.entries(STATIONEN)) for (const von of RUNDGANG.slice(0, 5)) {
      const k = new Koerperweg();
      am(k, von, 0.1);
      for (let i = 0; i < 7 / BILD; i++) k.schritt(BILD, { ort, winkel: 1 });
      expect(Math.hypot(k.x - ort.x, k.z - ort.z), spiel).toBeLessThan(0.1);
      expect(Math.cos(k.winkel - 1)).toBeGreaterThan(0.99);
    }
  });
});

describe('Schritte', () => {
  const gehe = () => {
    const wurzel = new Group(), g = new Gangart(new Netzbauer(), wurzel, false), k = new Koerperweg();
    const fuss = (seite: number) => new Vector3().setFromMatrixPosition(wurzel.getObjectByName(`fuss${seite}`)!.matrix);
    const bild = (ort: Punkt): void => { k.schritt(BILD, { ort }); g.schritt(BILD, k); wurzel.position.set(0, 0, 0); g.lege(wurzel, 0, 4.2, 0); };
    return { g, k, fuss, bild };
  };

  it('setzt die Füße abwechselnd auf und lässt den stehenden, wo er steht', () => {
    const { g, fuss, bild } = gehe(), tritte: Vector3[] = [];
    g.beiAufsetzen = (o, s) => { tritte.push(new Vector3(o.x, o.y, o.z)); expect(s).toBeGreaterThan(0.3); expect(s).toBeLessThanOrEqual(1); };
    // Vom Flur ins Schlafzimmer liegt die Tür fast auf dem Weg: Das läuft es.
    for (let i = 0; i < 20; i++) bild({ x: 62, z: 18 });
    const alt = [fuss(1), fuss(-1)];
    let gerutscht = 0;
    for (let i = 0; i < 3 / BILD; i++) {
      bild({ x: 12, z: 8 });
      const neu = [fuss(1), fuss(-1)];
      neu.forEach((p, n) => { if (p.y === 0 && alt[n]!.y === 0) gerutscht = Math.max(gerutscht, p.distanceTo(alt[n]!)); alt[n] = p; });
      // Einer trägt immer.
      expect(Math.min(...neu.map((p) => p.y))).toBe(0);
    }
    expect(gerutscht).toBeLessThan(1e-6);
    expect(tritte.length).toBeGreaterThan(5);
    expect(tritte.every((p) => p.y === 0)).toBe(true);
    expect(Math.min(...tritte.slice(1).map((p, i) => p.distanceTo(tritte[i]!)))).toBeGreaterThan(0.5);
  });

  it('schwebt als Geist mit hängenden Beinen und setzt danach sacht wieder auf, ohne Schlag', () => {
    const { g, k, fuss, bild } = gehe(), tritte: number[] = [];
    for (let i = 0; i < 20; i++) bild({ x: 13, z: 37 });
    let bilder = 0, geister = 0, zurueck = 0;
    while (geister === 0 || k.geist > 0) {
      if (k.geist > 0 && geister++ === 0) g.beiAufsetzen = (_, s) => { tritte.push(s); };
      bild({ x: 64, z: 43 });
      if (k.geist === 1) for (const seite of [1, -1]) {
        const f = fuss(seite);
        expect(f.y).toBeCloseTo(k.hoehe);
        zurueck = Math.max(zurueck, ((k.x - f.x) * k.vx + (k.z - f.z) * k.vz) / k.tempo);
      }
      expect(++bilder).toBeLessThan(4 / BILD);
    }
    // Länger als ein Augenblick, sonst sähe man den Geist nicht.
    expect(geister * BILD).toBeGreaterThan(0.6);
    expect(zurueck).toBeGreaterThan(0.6);
    expect([fuss(1).y, fuss(-1).y]).toEqual([0, 0]);
    expect(tritte).toHaveLength(1);
    expect(tritte[0]).toBeLessThan(0.5);
  });
});

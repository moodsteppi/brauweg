import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';

import { GRUND, freieSicht, INNEN, KLEINHAUS, MAUER, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { HINDERNISSE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Gangart } from './gangart';
import { Koerperweg, platzDa } from './koerperweg';
import { Netzbauer } from './netz';

const BILD = 1 / 30;
/** In jedem Zimmer zwei Stellen, der Reihe nach quer durchs Haus. */
const RUNDGANG: readonly Punkt[] = [
  { x: 27, z: 34 }, { x: 55, z: 34 }, { x: 40, z: 12 }, { x: 62, z: 18 }, { x: 12, z: 8 }, { x: 28, z: 16 }, { x: 13, z: 37 }, { x: 64, z: 43 }, { x: 3, z: 3 }, { x: 27, z: 34 },
];
const am = (k: Koerperweg, ort: Punkt, sekunden: number, je?: () => void): void => { for (let i = sekunden / BILD; i > 0; i--) { k.schritt(BILD, { ort }); je?.(); } };

describe('Der Weg des Körpers', () => {
  it('kennt Mauern, das kleine Haus und den Rand', () => {
    expect(platzDa(27, 34)).toBe(true);
    // Im Garten hat es Platz, dorthin läuft es den Ausbrechern nach.
    expect(platzDa(22, -8)).toBe(true);
    // Die Hecken, an denen Menschen hochklettern, reichen ihm nur bis ans Knie; ein hoher Zaun hält es auf.
    for (const art of ['rankhecke', 'holzstoss', 'zaun'] as const) { const h = HINDERNISSE.find((x) => x.art === art && x.z < 0)!; expect(platzDa(h.x, h.z), art).toBe(art !== 'zaun'); }
    for (const [x, z] of [[MAUER.x, 5], [5, MAUER.z], [(KLEINHAUS.x0 + KLEINHAUS.x1) / 2, (KLEINHAUS.z0 + KLEINHAUS.z1) / 2], [INNEN.x0 + 0.5, 30], [GRUND.x0 + 0.5, 20]] as const) expect(platzDa(x, z), `${x}/${z}`).toBe(false);
  });

  it('folgt der Hand durch alle Zimmer und geht dabei nie durch Mauern oder Möbel', () => {
    const k = new Koerperweg();
    let alt: Punkt | null = null;
    for (const hand of RUNDGANG) {
      am(k, hand, 6, () => {
        expect(platzDa(k.x, k.z, 1.55), `${k.x}/${k.z}`).toBe(true);
        // Beim ersten Mal steht es sofort da, danach läuft es und springt nie.
        if (alt) expect(Math.hypot(k.x - alt.x, k.z - alt.z)).toBeLessThan(18 * BILD);
        alt = { x: k.x, z: k.z };
      });
      const weit = Math.hypot(hand.x - k.x, hand.z - k.z);
      expect(weit, `${hand.x}/${hand.z}`).toBeGreaterThan(3);
      // Ins kleine Haus kommt es nicht hinein, dort muss der Arm weit hinüber.
      expect(weit, `${hand.x}/${hand.z}`).toBeLessThan(11);
      expect(freieSicht(k, hand, 0.5)).toBe(true);
      expect(Math.cos(Math.atan2(hand.x - k.x, hand.z - k.z) - k.winkel)).toBeGreaterThan(0.95);
      expect(k.tempo).toBeLessThan(0.1);
    }
  });

  it('läuft Ausbrechern auch durch den Garten nach, über die Hecken hinweg, statt an der ersten stehen zu bleiben', () => {
    for (const weg of [[[50, 5], [50, -6], [40, -8], [26, -8], [10, -8]], [[25, 28], [25, 18], [6, 18], [-7, 18], [-8, 6]], [[60, 28], [50, 20], [62, 20], [75, 20], [75, 34]]] as const) {
      const k = new Koerperweg();
      // Durchs Werkstatttor passt es nicht: Rechts geht es durch die Haustür außen herum und braucht dafür länger.
      for (const [x, z] of weg) am(k, { x, z }, 8);
      const [x, z] = weg.at(-1)!;
      expect(Math.hypot(k.x - x, k.z - z), `${x}/${z} von ${k.x.toFixed(1)}/${k.z.toFixed(1)}`).toBeLessThan(9);
    }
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
    for (let i = 0; i < 20; i++) bild({ x: 27, z: 34 });
    const alt = [fuss(1), fuss(-1)];
    let gerutscht = 0;
    for (let i = 0; i < 3 / BILD; i++) {
      bild({ x: 55, z: 34 });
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
});

/**
 * Wächter für die feste Dreiecksliste (stil-haus.ts): Beim Drehen der Kamera darf kein Indexpuffer neu zur Grafikkarte, und die gezeichneten Abschnitte
 * müssen genau die Stücke sein, die das Blickfeld für sichtbar hält.
 */
import { BoxGeometry, Group, Matrix4, Mesh, PerspectiveCamera, type BufferGeometry, type LOD, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';

import { Bastler, gezeichneteEcken, type Blick } from '../../modelle/stil-haus';
import { baueHaus } from './haus';
import { auskunft, Blickfeld } from './raumblick';

type Ort = readonly [number, number, number];
const kamera = (von: Ort, nach: Ort): PerspectiveCamera => { const k = new PerspectiveCamera(62, 844 / 390, 0.12, 460); k.position.set(...von); k.lookAt(...nach); k.updateMatrixWorld(); return k; };
/** Rundum aus drei Zimmern, aus dem Garten und von oben. */
const BLICKE: readonly PerspectiveCamera[] = [
  ...([[17, 2.4, 11], [51, 2.4, 34], [17, 2.4, 34]] as const).flatMap((von) => [[20, 0], [-20, 0], [0, 20], [0, -20]].map(([x, z]) => kamera(von, [von[0] + x!, 1.5, von[2] + z!]))),
  kamera([26, 3, -8], [26, 2, 30]), kamera([34, 40, 50], [34, 0, 20]),
];

describe('Die feste Dreiecksliste', () => {
  it.each(['hoch', 'niedrig'] as const)('beim Drehen der Kamera geht bei Güte %s kein Indexpuffer im Haus neu zur Grafikkarte', (guete) => {
    const h = baueHaus({ guete });
    h.ansicht('mensch');
    h.aktualisieren(0);
    const puffer = new Map<BufferGeometry, number>();
    h.gruppe.traverse((o) => { const g = (o as Mesh).geometry; if (g?.index) puffer.set(g, g.index.version); });
    expect(puffer.size).toBeGreaterThan(10);
    const bilder = new Set<string>();
    // Zweimal herum: Auch der Rückweg zu schon Gezeigtem schreibt nichts.
    for (const k of [...BLICKE, ...BLICKE]) {
      const frage = (o: Object3D): void => { if ((o as LOD).isLOD) (o as LOD).update(k); for (const kind of o.children) frage(kind); };
      h.gruppe.updateMatrixWorld(true);
      frage(h.gruppe);
      h.aktualisieren(1 / 30);
      bilder.add([...puffer.keys()].map((g) => gezeichneteEcken(g).length).join());
    }
    // Sonst hätte sich gar nichts bewegt, und die Probe sagte nichts.
    expect(bilder.size).toBeGreaterThan(5);
    expect([...puffer].filter(([g, version]) => g.index!.version !== version).length).toBe(0);
    h.entsorgen();
  }, 120_000);

  it('gezeichnet werden genau die Stücke, die das Blickfeld für sichtbar hält', () => {
    // Ein Würfel mitten in jedem Feld von 6 × 6 m: So ist jeder für sich ein Stück der Liste.
    const feldVon = (x: number, z: number): string => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;
    const k = new Bastler(), fest = k.gelenk('fest'), alle: string[] = [];
    k.an(fest, () => {
      for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) {
        k.bei(new Matrix4().makeTranslation(i * 6 + 3, 0, j * 6 + 3), () => k.quader(1, 1, 1));
        alle.push(feldVon(i * 6 + 3, j * 6 + 3));
      }
    });
    const eltern = new Group(), fertig = k.fertig(eltern, 'niedrig', 0, undefined, [fest]);
    const flaechen = fertig.netze[0]!.geometry, ort = flaechen.getAttribute('position');
    const gezeichnet = (): string[] => [...new Set(gezeichneteEcken(flaechen).map((e) => feldVon(ort.getX(e), ort.getZ(e))))].sort();
    expect(gezeichnet()).toEqual([...alle].sort());

    const feld = new Blickfeld(), anzahl = new Set<number>();
    for (const blick of [...BLICKE, ...BLICKE]) {
      // Keine Wand löst sich auf: Sonst verdeckte von hier kaum eine etwas.
      auskunft(blick).weg = 0;
      feld.setze(blick);
      const sichtbar = new Set<string>();
      const mithoeren: Blick = {
        blick: { intersectsSphere: (kugel) => { const ja = feld.blick.intersectsSphere(kugel); if (ja) sichtbar.add(feldVon(kugel.center.x, kugel.center.z)); return ja; } } as Blick['blick'],
        frei: feld.frei,
        nah: feld.nah,
      };
      fertig.siehe(mithoeren);
      expect(gezeichnet(), blick.position.toArray().join()).toEqual([...sichtbar].sort());
      // Und von jedem sichtbaren Würfel alle zwölf Dreiecke, keines doppelt.
      expect(gezeichneteEcken(flaechen).length).toBe(sichtbar.size * new BoxGeometry().index!.count);
      anzahl.add(sichtbar.size);
    }
    expect(Math.min(...anzahl)).toBeLessThan(alle.length / 2);
    expect(anzahl.size).toBeGreaterThan(3);
    fertig.entsorgen();
  });
});

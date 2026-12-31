/** Der Klang zum Schritt sitzt auf dem Bild, in dem der Schuh den Boden berührt. Gemessen an den Knochen, nicht an der Rechnung dahinter. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { baueMensch, type Menschfigur, type MenschZustandsname } from '../mensch';
import { FIGUREN } from './figuren';
import { GRIFFWEG, KRIECHTAKT, ZIEHDAUER } from './jagdzustaende';
import type { Tritt } from './tritte';

const BILD = 1 / 60;

/** Höhe der Sohle beider Schuhe über dem Boden: der tiefere Punkt von Ferse und Zehe. */
function sohlen(m: Menschfigur): number[] {
  m.gruppe.updateMatrixWorld(true);
  const [, hoch, lang] = FIGUREN[0].schuh;
  return ['schuhL', 'schuhR'].map((name) => Math.min(...[lang * 0.85, -lang * 0.45].map((z) => new Vector3(0, -hoch * 1.25, z).applyMatrix4(m.gruppe.getObjectByName(name)!.matrixWorld).y)));
}

function laufe(zustand: MenschZustandsname, tempo: number, sekunden: number, bewege: (m: Menschfigur, dt: number) => void, dt = BILD): { tritte: (Tritt & { bild: number })[]; sohlen: number[][] } {
  const m = baueMensch({ farbe: 0, guete: 'niedrig' }), tritte: (Tritt & { bild: number })[] = [], hoehen: number[][] = [];
  let bild = 0;
  m.horche((t) => tritte.push({ ...t, bild }));
  m.aktualisieren(dt);
  for (bild = 0; bild < Math.round(sekunden / dt); bild += 1) {
    bewege(m, dt);
    m.zustand(zustand, tempo);
    m.aktualisieren(dt);
    hoehen.push(sohlen(m));
  }
  m.entsorgen();
  return { tritte, sohlen: hoehen };
}
const vorwaerts = (tempo: number) => (m: Menschfigur, dt: number): void => { m.gruppe.position.z += tempo * dt; };

describe('Füße', () => {
  it.each([[1.6, 'schleicht'], [2.8, 'geht'], [4.8, 'rennt']])('bei %s m/s (%s) gibt es je Aufsetzen im Bild genau einen Klang, höchstens zwei Bilder daneben', (tempo) => {
    const { tritte, sohlen: h } = laufe('laeuft', tempo, 5, vorwaerts(tempo));
    // Aufsetzen, am Schuh gemessen: eben noch in der Luft, jetzt am Boden.
    const boden = 0.02, auf: number[] = [];
    for (let i = 1; i < h.length; i += 1) for (const s of [0, 1]) if (h[i]![s]! <= boden && h[i - 1]![s]! > boden) auf.push(i);
    // Die erste Sekunde ist Anlaufen, am Ende kann einer schon klingen, dessen Bild noch fehlt.
    const mitte = (x: number): boolean => x > 60 && x < h.length - 6;
    const klang = tritte.filter((t) => t.art === 'fuss' && mitte(t.bild)), bild = auf.filter(mitte);
    expect(bild.length).toBeGreaterThan(8);
    expect(Math.abs(klang.length - bild.length)).toBeLessThanOrEqual(1);
    for (const t of klang) expect(Math.min(...auf.map((a) => Math.abs(a - t.bild))), `Bild ${t.bild}`).toBeLessThanOrEqual(2);
    for (const t of klang) expect(t.tempo).toBeCloseTo(tempo, 1);
  });

  it('die Zahl der Schritte hängt am Weg, nicht an der Bildrate', () => {
    const zahl = [1 / 30, 1 / 60, 1 / 120].map((dt) => laufe('laeuft', 4.8, 5, vorwaerts(4.8), dt).tritte.length);
    expect(Math.max(...zahl) - Math.min(...zahl)).toBeLessThanOrEqual(1);
  });

  it('wer steht, tritt nicht auf', () => {
    expect(laufe('steht', 0, 3, () => undefined).tritte).toEqual([]);
  });
});

describe('Hände und Rücken', () => {
  it('beim Klettern greift abwechselnd eine Hand, alle halbe Griffweite eine; wer still hängt, ist still', () => {
    const tempo = 1.8, { tritte } = laufe('klettert', tempo, 3, (m, dt) => { m.gruppe.position.y += tempo * dt; });
    expect(new Set(tritte.map((t) => t.art))).toEqual(new Set(['griff']));
    expect(tritte[0]!.bild).toBe(0);
    expect(Math.abs(tritte.length - 1 - (tempo * 3) / (GRIFFWEG / 2))).toBeLessThanOrEqual(1);
    expect(laufe('klettert', 0, 3, () => undefined).tritte).toHaveLength(1);
  });

  it('an der Kante greift erst die Hand, dann kommt das Knie, beides, ehe sie oben steht', () => {
    const { tritte } = laufe('zieht_hoch', 0, ZIEHDAUER, () => undefined);
    expect(tritte.map((t) => t.art)).toEqual(['griff', 'knie']);
    expect(tritte[1]!.bild * BILD).toBeGreaterThan(0.15);
  });

  it('beim Kriechen zwei Berührungen je Runde', () => {
    const { tritte } = laufe('kriecht', 1, 4, vorwaerts(1));
    expect(Math.abs(tritte.length - 4 * KRIECHTAKT * 2)).toBeLessThanOrEqual(1);
  });

  it('wer weggeworfen wurde, schlägt genau einmal auf; wer sich nur hinlegt, nicht', () => {
    const m = baueMensch({ farbe: 0, guete: 'niedrig' }), arten: string[] = [];
    m.horche((t) => arten.push(t.art));
    for (const z of ['fliegt', 'liegt', 'liegt', 'steht', 'liegt'] as const) { m.zustand(z, 0); for (let i = 0; i < 5; i += 1) m.aktualisieren(BILD); }
    expect(arten).toEqual(['ruecken']);
    m.entsorgen();
  });
});

// @vitest-environment node
/** Die kleinen Szenen der Krachmacher: rechtzeitig fertig, nirgends ein Sprung, und am Ende liegt alles, wo es lag. */
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import type { KrachArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KRACHARTEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { AUFPRALL, BEBT, bebt, DAUER, DOSENPLATZ, note, NOTENZEIT, szene, type Mass, type Tritt } from './krachbewegung';

const ARTEN = Object.keys(KRACHARTEN) as KrachArt[];
const MASSE: Readonly<Record<KrachArt, readonly [number, number]>> = { ente: [0.7, 0.7], folie: [2.6, 1.8], glocke: [3.6, 0.3], diele: [1.6, 0.9], kruemel: [2, 2], dosen: [1.1, 1.1], klavier: [2.6, 1], murmeln: [1.6, 1.6] };
const mass = (art: KrachArt, nr = 3, fein = true): Mass => ({ nr, lang: MASSE[art][0], tief: MASSE[art][1], platz: 1.5, fein });
const TRITTE: readonly Tritt[] = [{ w: 1.2, x: -0.3 }, { w: -1.9, x: 0.4 }, { w: 0.1, x: 0 }, { w: 3, x: 0.1 }];
const weg = (m: Matrix4): boolean => m.elements[0] === 0 && m.elements[1] === 0 && m.elements[2] === 0;
/** Ein Punkt neben dem Ursprung des Teils: Er merkt auch, wenn es sich nur dreht. */
const punkt = (m: Matrix4): Vector3 => new Vector3(0.1, 0.1, 0.1).applyMatrix4(m);

describe('Die Szenen der Krachmacher', () => {
  it.each(ARTEN)('%s: Vor der nächsten Auslösung ist alles vorbei, und jedes Teil liegt genau wie zuvor', (art) => {
    expect(DAUER[art]).toBeLessThan(KRACHARTEN[art].pause);
    for (const fein of [true, false]) for (const tritt of TRITTE) {
      const { ruhe, lege } = szene(art, mass(art, 5, fein));
      ruhe.forEach((r, i) => { for (const t of [DAUER[art], DAUER[art] + 0.01, 60]) expect(lege(t, i, tritt).elements, `Teil ${i}`).toEqual(r.elements); });
    }
  });

  it.each(ARTEN)('%s: Es rührt sich kräftig, und nichts springt von einem Bild zum nächsten', (art) => {
    for (const tritt of TRITTE) {
      const { ruhe, lege } = szene(art, mass(art));
      const bewegt = ruhe.map((r, i) => {
        let weit = 0, sprung = 0, wann = 0, vorher: Matrix4 | null = null;
        for (let t = 0; t <= DAUER[art] + 0.02; t += 1 / 240) {
          const m = lege(t, i, tritt), p = punkt(m), schritt = vorher && !weg(m) && !weg(vorher) ? p.distanceTo(punkt(vorher)) : 0;
          if (!(schritt <= sprung)) { sprung = schritt; wann = t; }
          if (!weg(m)) weit = Math.max(weit, weg(r) ? 1 : p.distanceTo(punkt(r)));
          vorher = m;
        }
        // Platzt eine Blase oder dreht sich eine Taste auf den Rücken, ist das ein Sprung mit Absicht.
        if (!(art === 'folie' && i > 4) && art !== 'klavier') expect(sprung, `Teil ${i} bei ${wann.toFixed(3)} s`).toBeLessThan(0.09);
        return weit;
      });
      // Eine Handbreit für das, was am weitesten kommt; gerührt hat sich mehr als eines.
      expect(Math.max(...bewegt)).toBeGreaterThan(art === 'klavier' ? 0.04 : 0.12);
      expect(bewegt.filter((b) => b > 0.01).length).toBeGreaterThan(1);
    }
  });

  it.each(ARTEN)('%s: Nichts versinkt im Boden', (art) => {
    for (const tritt of TRITTE) { const { ruhe, lege } = szene(art, mass(art)); ruhe.forEach((_, i) => { let tief = 1; for (let t = 0; t < DAUER[art]; t += 1 / 60) tief = Math.min(tief, lege(t, i, tritt).elements[13]!); expect(tief, `Teil ${i}`).toBeGreaterThan(-0.01); }); }
  });

  it.each(ARTEN)('%s: Die Zeiten für den Ton liegen in der Szene, der Reihe nach, und das Lauteste ist auch laut', (art) => {
    const l = AUFPRALL[art];
    expect(l.length).toBeGreaterThan(2);
    l.forEach((a, i) => { expect(a.um).toBeGreaterThanOrEqual(i ? l[i - 1]!.um : 0); expect(a.um).toBeLessThan(DAUER[art]); expect(a.staerke).toBeGreaterThan(0); expect(a.staerke).toBeLessThanOrEqual(1); });
    expect(Math.max(...l.map((a) => a.staerke))).toBeGreaterThan(0.85);
  });

  it('der Dosenturm fällt um: Jede Dose liegt auf der Seite, die oberste am weitesten vom Fuß weg, und keine steckt in einer anderen', () => {
    /** Fünf Punkte auf der Achse einer Dose. */
    const achse = (m: Matrix4): Vector3[] => [0.05, 0.15, 0.25, 0.35, 0.45].map((y) => new Vector3(0, y, 0).applyMatrix4(m));
    for (const nr of [17, 24, 37, 39]) for (let w = -3; w < 3.2; w += 0.4) {
      const { lege } = szene('dosen', mass('dosen', nr)), l = DOSENPLATZ.map((_, i) => achse(lege(2.4, i, { w, x: 0 })));
      for (const [i, p] of l.entries()) { expect(Math.max(...p.map((e) => Math.abs(e.y - 0.245))), `Dose ${i}`).toBeLessThan(0.02); }
      expect(l[0]![2]!.x * Math.sin(w) + l[0]![2]!.z * Math.cos(w)).toBeGreaterThan(0.6);
      for (const [i, a] of l.entries()) for (const [j, b] of l.entries()) if (j > i) expect(Math.min(...a.flatMap((p) => b.map((q) => p.distanceTo(q)))), `${nr}: ${i} und ${j}, w ${w.toFixed(1)}`).toBeGreaterThan(0.36);
    }
  });

  it('je zwei Noten steigen auf und sind fort, ehe derselbe Satz wieder an der Reihe ist', () => {
    expect(NOTENZEIT).toBeLessThan(2 * KRACHARTEN.klavier.pause);
    for (const teil of [0, 1, 2, 3]) {
      expect([0, NOTENZEIT, 9].map((t) => weg(note(t, teil, TRITTE[0]!, mass('klavier'))))).toEqual([true, true, true]);
      const hoehen = [0.4, 0.6, 0.8, 1].map((t) => note(t, teil, TRITTE[0]!, mass('klavier')).elements[13]!);
      expect([...hoehen].sort((a, b) => a - b)).toEqual(hoehen); expect(hoehen[3]).toBeGreaterThan(1);
    }
  });

  it('bei einem Beben klappert jedes Teil für sich auf der Stelle und liegt danach wieder', () => {
    const { ruhe } = szene('dosen', mass('dosen')), hoch = (t: number): number[] => ruhe.map((r, i) => bebt(r, t, i, 1).elements[13]! - r.elements[13]!);
    expect(new Set(hoch(0.1).map((y) => y.toFixed(4))).size).toBe(4);
    for (let t = 0; t < BEBT; t += 1 / 60) for (const y of hoch(t)) { expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThan(0.14); }
    ruhe.forEach((r, i) => expect(bebt(r, BEBT, i, 1).elements).toEqual(r.elements));
  });
});

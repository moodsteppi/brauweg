/** Das Lasernetz im Bild: der Taktring, die eigene Uhr, und was die Fäden tun, wenn jemand davor steht, hindurchkommt oder hängenbleibt. */
import { beginneNetz, ebeneX, NETZMITTE, netztakt, platzX } from '@brauweg/schuhkarton-kern/jagd/lasernetz';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import type { Netzgang } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, NETZ } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { gangboden } from './modelle/gangbogen';
import { Lasernetz } from './modelle/lasernetz';
import { netzhaltung, Netzuhr, netzzug, type Netzlage } from './netzbild';
import { TAKTE } from './oberflaeche/Knoepfe';

const gang = (o: Partial<Netzgang> = {}): Netzgang => ({ ...beginneNetz(neueLauffigur({ x: platzX(0), y: 0, z: NETZMITTE }), { x: 1, z: 0 }), ...o });
const lage = (o: Partial<Netzlage> = {}): Netzlage => ({ platz: 1, hin: 1, lage: 'steht', dauer: 0, folge: 0, seit: 0, ...o });

describe('der Taktring', () => {
  it('liegt genau dann im grünen Streifen, wenn ein Druck säße, und fängt danach gleich wieder von außen an', () => {
    for (const folge of [0, 3]) {
      const { erst, takt } = netztakt(folge);
      for (const n of [0, 1, 2]) for (const [d, drin] of [[-0.3, false], [-0.12, true], [0, true], [0.14, true], [0.2, false]] as const) {
        const z = netzzug({ netz: gang({ seit: erst + n * takt + d, folge }) }, 0)!, teil = z.seit / z.lang!;
        expect(z.schon).toBeNull();
        expect(teil >= TAKTE.winden.von - 1e-6 && teil <= 1 + 1e-6, `${folge} ${n} ${d}: ${teil}`).toBe(drin);
      }
    }
  });
  it('wird erst grün, wenn der Druck auch im nächsten Takt noch trifft, und ruht unterwegs', () => {
    const { erst } = netztakt(0), sitzt = (seit: number): boolean => netzzug({ netz: gang({ seit }) }, 0)!.sitzt;
    expect([erst - NETZ.fenster.gut - 0.02, erst - NETZ.fenster.gut + 0.01, erst, erst + NETZ.fenster.gut - DT / 2].map(sitzt)).toEqual([false, true, true, false]);
    for (const l of ['huscht', 'zuckt', 'zurueck'] as const) expect(netzzug({ netz: gang({ lage: l, dauer: 0.6 }) }, 0)).toMatchObject({ sitzt: false, schon: 'gut' });
    expect(netzzug({ netz: null }, 0)).toBeNull();
  });
});

it('die Uhr zählt je Halt von vorn und folgt dem Kern, wenn der berichtigt', () => {
  const u = new Netzuhr(), n = { platz: 1, hin: 1 as const, lage: 'steht' as const, dauer: 0, folge: 0 };
  expect(u.bild(n, 0.1)!.seit).toBe(0);
  expect(u.bild(n, 0.1)!.seit).toBeCloseTo(0.1);
  expect(u.bild({ ...n, seit: 0.19 }, 0.1)!.seit).toBeCloseTo(0.2);
  expect(u.bild({ ...n, seit: 0.9 }, 0.1)!.seit).toBeCloseTo(0.9);
  expect(u.bild({ ...n, lage: 'huscht', dauer: 0.6 }, 0.1)!.seit).toBe(0);
  expect(u.bild(null, 0.1)).toBeNull();
});

it('zu jeder Ebene gehört ihre eigene Bewegung, von beiden Seiten', () => {
  const namen = Array.from({ length: NETZ.ebenen }, (_, nr) => [netzhaltung(lage({ platz: nr, lage: 'huscht', dauer: 0.6 })).name, netzhaltung(lage({ platz: nr + 1, hin: -1, lage: 'huscht', dauer: 0.6 })).name]);
  for (const [hin, her] of namen) expect(hin).toBe(her);
  expect(new Set(namen.map(([n]) => n)).size).toBe(NETZ.ebenen);
});

describe('die Fäden', () => {
  /** Wie nah die Fäden dieser Ebene der Mitte des Gangs kommen, so hoch wie ein Körper. */
  const nah = (l: Lasernetz, nr: number): number => {
    const a = l.netz.geometry.getAttribute('aA').array, boden = gangboden(ebeneX(nr));
    let weg = Infinity;
    for (let i = 0; i < a.length; i += 3) { const y = a[i + 1]! - boden; if (Math.abs(a[i]! - ebeneX(nr)) < 0.15 && y > 0.2 && y < 1.2) weg = Math.min(weg, Math.abs(a[i + 2]! - NETZMITTE)); }
    return weg;
  };
  const laufe = (l: Lasernetz, sekunden: number): void => { for (let t = 0; t < sekunden; t += 1 / 60) l.aktualisieren(1 / 60); };
  it('sind ein einziger Zeichenaufruf ohne Licht', () => {
    const l = new Lasernetz();
    expect(l.netz.children).toHaveLength(0);
    expect(Array.isArray(l.netz.material)).toBe(false);
    expect(l.netz.geometry.instanceCount).toBeLessThan(900);
    for (const n of ['aA', 'aB', 'aArt']) for (const w of l.netz.geometry.getAttribute(n).array) expect(Number.isFinite(w)).toBe(true);
    l.entsorgen();
  });
  it('weichen der Kreatur aus und schließen sich hinter ihr', () => {
    const l = new Lasernetz(), tier = { x: ebeneX(2), z: NETZMITTE };
    l.setze([], [], 0); laufe(l, 1);
    const vorher = nah(l, 0);
    l.setze([], [tier], 0); laufe(l, 0.4);
    expect(nah(l, 2)).toBeGreaterThan(0.6);
    expect(Math.abs(nah(l, 0) - vorher)).toBeLessThan(0.1);
    l.setze([], [], 0); laufe(l, 1.2);
    expect(nah(l, 2)).toBeLessThan(0.5);
    // Wer nebenan im Heizraum vorbeikommt, rührt nichts.
    l.setze([], [{ x: ebeneX(2), z: 50 }], 0); laufe(l, 0.4);
    expect(nah(l, 2)).toBeLessThan(0.5);
    l.entsorgen();
  });
  it('blitzen, wo jemand hängenbleibt, und beruhigen sich wieder', () => {
    const l = new Lasernetz(), hell = (): number => { const c = l.netz.geometry.getAttribute('aArt').array; let m = 0; for (let i = 1; i < c.length; i += 3) m = Math.max(m, c[i]!); return m; };
    l.setze([{ mensch: 0, x: platzX(1), z: NETZMITTE, netz: lage({ seit: 0.1 }) }], [], 0); laufe(l, 0.3);
    const ruhig = hell();
    l.setze([{ mensch: 0, x: platzX(1), z: NETZMITTE, netz: lage({ lage: 'zuckt', dauer: 0.5, seit: 0.02 }) }], [], 0); laufe(l, 0.05);
    expect(hell()).toBeGreaterThan(ruhig + 0.5);
    l.setze([], [], 0); laufe(l, 2);
    expect(hell()).toBeLessThan(ruhig + 0.1);
    l.entsorgen();
  });
});

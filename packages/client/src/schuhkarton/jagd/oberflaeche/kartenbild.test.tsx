/** Die Karte gezeichnet: Was man immer darauf sehen soll, darf in keiner Lage fehlen. */
import { DOMINO, imSchrank, KARTONWAENDE, MOEBEL, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { BAD } from '@brauweg/schuhkarton-kern/jagd/badezimmer';
import { GARAGE, UMRISS } from '@brauweg/schuhkarton-kern/jagd/grund';
import { GRUEN } from '@brauweg/schuhkarton-kern/jagd/gruen';
import { ROHREBENE, ROHRLOECHER, STOPFEN } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { LOECHER, TUNNEL } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NETZFARBEN, ROHRFARBE } from '../modelle/formen';
import { frischeSicht, kenntAusgaenge, stelle, werkzeug } from '../proben/spielbilder';
import { Kartenbild, kartenlage } from './Minikarte';

it.each([
  ['im Haus', { x: 14, y: 0, z: 17 }], ['unter dem Boden', { x: 14, y: -2.2, z: 17 }], ['im Garten', { x: 30, y: 0, z: -4 }], ['in der Wand', { x: 14, y: ROHREBENE, z: 23 }],
])('die Tunnel, die Rohre, der Schuhkarton, die Gänge im Kleiderschrank und unter dem Bett stehen immer darauf und, was freigeschaltet ist, dazu, klein wie groß: %s', (_, ort) => {
  const s = frischeSicht('mensch');
  stelle(s, ort); kenntAusgaenge(s, 'klappe', 'luke'); werkzeug(s, 'luke');
  for (const gross of [false, true]) {
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={gross} />), plan = container.querySelector('[data-tunnel]:not([data-tunnel="spinne"])')!;
    // Jeder Gang zweimal: ein dunkler Rand und darauf die Farbe seines Netzes.
    expect(plan.querySelectorAll('path')).toHaveLength(TUNNEL.length * 2);
    expect(plan.querySelectorAll('circle')).toHaveLength(LOECHER.length);
    // Die Rohre in eigener Farbe und gestrichelt, damit niemand sie für einen Tunnel hält; an jeder Öffnung ein Ring.
    const rohre = container.querySelector('[data-rohr]')!, strich = [...rohre.querySelectorAll(':scope > path')].at(-1)!;
    expect(strich.getAttribute('stroke')).toBe(ROHRFARBE); expect(strich.getAttribute('stroke-dasharray')).toBeTruthy(); expect(NETZFARBEN).not.toContain(ROHRFARBE);
    expect(rohre.querySelectorAll(':scope > circle')).toHaveLength(ROHRLOECHER.length); expect(rohre.querySelectorAll('[data-stopfen]')).toHaveLength(STOPFEN.length);
    expect(container.querySelectorAll('[data-ausgang="zu"]')).toHaveLength(1);
    const mitten = [...container.querySelectorAll('rect')].map((r) => { const [x, y, b, h] = ['x', 'y', 'width', 'height'].map((n) => Number(r.getAttribute(n))) as [number, number, number, number]; return { x: x + b / 2, z: y + h / 2 }; });
    for (const w of KARTONWAENDE) expect(mitten.some((m) => Math.hypot(m.x - w.x, m.z - w.z) < 0.01), w.id).toBe(true);
    expect(container.querySelectorAll('[data-schrank] rect')).toHaveLength(MOEBEL.filter((m) => imSchrank(m)).length);
    expect(container.querySelectorAll('[data-bett] rect').length).toBeGreaterThan(20);
    unmount();
  }
});

// Als die Garage dazukam, reichte die große Karte tiefer als der Rasen: Unten blieb ein blasser Streifen.
it('der Rasen füllt die große Karte bis an jeden Rand', () => {
  const s = frischeSicht('mensch');
  stelle(s, { x: 14, y: 0, z: 17 });
  const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross />), zahl = (wert: string | null): number => Number(wert);
  const [x, y, b, h] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number], rasen = container.querySelector('rect')!;
  const links = zahl(rasen.getAttribute('x')), oben = zahl(rasen.getAttribute('y'));
  expect(links).toBeLessThanOrEqual(x); expect(oben).toBeLessThanOrEqual(y);
  expect(links + zahl(rasen.getAttribute('width'))).toBeGreaterThanOrEqual(x + b); expect(oben + zahl(rasen.getAttribute('height'))).toBeGreaterThanOrEqual(y + h);
  unmount();
});

it('sobald der Garten darauf ist, steht darin, wo man verschwindet: Gras, Büsche und die Gänge durch die Hecken', () => {
  const s = frischeSicht('mensch'), zahl = (art: string): number => GRUEN.filter((g) => g.art === art && !g.wild).length;
  stelle(s, { x: 30, y: 0, z: -4 });
  const { container } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={false} />);
  expect(['data-gras', 'data-heckengang', 'data-gartenbusch'].map((n) => container.querySelector(`[${n}]`)!.childElementCount)).toEqual([zahl('gras'), zahl('heckengang'), zahl('busch')]);
});

it('im Garten liegt die Autostrecke darauf, und ihre Schranke hat ein eigenes Zeichen; im Haus fehlt beides', () => {
  const s = frischeSicht('mensch'), zahl = (ort: { x: number; y: number; z: number }): number[] => {
    stelle(s, ort);
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={false} />), n = ['data-autostrecke', 'data-autotor'].map((a) => container.querySelectorAll(`[${a}]`).length);
    unmount();
    return n;
  };
  expect([zahl({ x: 30, y: 0, z: -4 }), zahl({ x: 14, y: 0, z: 17 })]).toEqual([[1, 1], [0, 0]]);
});

it('der Wildgarten ist immer darauf, mit Fluss und Damm; wer darin ist, für den rückt die kleine Karte dorthin, im Bad davor nicht', () => {
  const s = frischeSicht('mensch'), wo = (x: number, z: number): { da: boolean; feld: number[] } => { stelle(s, { x, y: 0, z }); const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={false} />), svg = container.querySelector('svg')!, aus = { da: ['data-wildgarten', 'data-fluss', 'data-damm', 'data-kippfenster'].every((n) => svg.querySelector(`[${n}]`)), feld: svg.getAttribute('viewBox')!.split(' ').map(Number) }; unmount(); return aus; };
  const haus = wo(14, 17), bad = wo(14, 52), garten = wo(22, 72);
  expect([haus.da, bad.da, garten.da]).toEqual([true, true, true]);
  expect(bad.feld).toEqual(haus.feld);
  expect(garten.feld[2]!).toBeLessThan(haus.feld[2]! * 0.7);
  // Alle Ausschnitte sind gleich geformt, seit die Garage rechts steht etwas breiter, und jeder zeigt den ganzen Garten.
  for (const [x, z, b, t] of [haus.feld, garten.feld] as [number, number, number, number][]) { expect(b / t).toBeCloseTo(1.1, 2); expect([x < -15, x + b > 34, z < 47.4, z + t > 86]).toEqual([true, true, true, true]); }
});

it('kein Raum ist abgeschnitten: Haus, Garage, Bad und Terrarien liegen auf jeder Karte ganz im Bild, mit Platz für Zeichen am Rand', () => {
  const s = frischeSicht('mensch'), feld = (ort: { x: number; y: number; z: number }, gross: boolean): [number, number, number, number] => { stelle(s, ort); const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={gross} />), v = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number]; expect(container.querySelectorAll('[data-garage], [data-terrarienraum], [data-bad]')).toHaveLength(3); unmount(); return v; };
  for (const [x, z, b, t] of [feld({ x: 14, y: 0, z: 17 }, false), feld({ x: 30, y: 0, z: -4 }, false), feld({ x: 14, y: 0, z: 17 }, true)]) {
    for (const r of [UMRISS, GARAGE, BAD, TERRARIENRAUM]) expect([r.x0 - x, x + b - r.x1, r.z0 - z, z + t - r.z1].every((luft) => luft > 3), JSON.stringify(r)).toBe(true);
  }
});

it('der Flitzer steht darauf, solange er dasteht; fährt einer oder hat ihn die Hand, fehlt er', () => {
  const s = frischeSicht('mensch');
  stelle(s, { x: 14, y: 0, z: 17 });
  const da = (o: object | null): number => {
    s.flitzer = o && { x: 40, y: 0, z: 30, winkel: 1, tempo: 0, lage: 'steht', fahrer: null, ...o };
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={false} />), n = container.querySelectorAll('[data-flitzer]').length;
    unmount();
    return n;
  };
  expect([da({}), da({ lage: 'rollt' }), da({ lage: 'faehrt', fahrer: 1 }), da({ lage: 'hand' }), da(null)]).toEqual([1, 1, 0, 0, 0]);
});

describe('wo man sabotieren kann', () => {
  const blitze = (streich?: { bereit: boolean[]; vorbei: boolean[] }, ort = { x: 14, y: 0, z: 17 }): (string | null)[] => {
    const s = frischeSicht('mensch');
    stelle(s, ort);
    if (streich) s.zusatz = { ...s.zusatz, streich };
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={false} />), alle = [...container.querySelectorAll('[data-streich]')].map((e) => e.getAttribute('data-streich'));
    unmount();
    return alle;
  };
  it('steht von Anfang an auf der Karte, auch wenn es noch nicht geht; nur die Dominosteine gehen sofort', () => { expect(blitze()).toEqual(STREICHE.map((_, nr) => (nr === DOMINO ? 'bereit' : 'wartet'))); });
  it('leuchtet, wo es jetzt geht, und verschwindet, wo in dieser Runde nichts mehr geht', () => {
    expect(blitze({ bereit: [false, true, true, false, true, false, false, false], vorbei: [true, false, false, true, false, true, true, true] })).toEqual(['bereit', 'bereit', 'bereit']);
    expect(blitze({ bereit: STREICHE.map(() => false), vorbei: STREICHE.map(() => true) })).toEqual([]);
  });
  it('stört im Garten nicht mehr', () => { expect(blitze(undefined, { x: 30, y: 0, z: -4 })).toEqual([]); });
});

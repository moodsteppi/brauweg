/** Die Karte gezeichnet: Was man immer darauf sehen soll, darf in keiner Lage fehlen. */
import { AUSGAENGE, DOMINO, imSchrank, KARTONWAENDE, MOEBEL, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ROHREBENE, ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { LOECHER, TUNNEL } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { NETZFARBEN, ROHRFARBE } from '../modelle/formen';
import { frischeSicht, stelle } from '../proben/spielbilder';
import { Kartenbild, kartenlage } from './Minikarte';

it.each([
  ['im Haus', { x: 14, y: 0, z: 17 }], ['unter dem Boden', { x: 14, y: -2.2, z: 17 }], ['im Garten', { x: 30, y: 0, z: -4 }], ['in der Wand', { x: 14, y: ROHREBENE, z: 23 }],
])('die Tunnel, die Rohre, der Schuhkarton, die Gänge im Kleiderschrank und alle Ausgänge stehen immer darauf, klein wie groß: %s', (_, ort) => {
  const s = frischeSicht('mensch');
  stelle(s, ort);
  for (const gross of [false, true]) {
    const { container, unmount } = render(<Kartenbild lage={kartenlage(s, 0)!} weg={[]} gross={gross} />), plan = container.querySelector('[data-tunnel]')!;
    // Jeder Gang zweimal: ein dunkler Rand und darauf die Farbe seines Netzes.
    expect(plan.querySelectorAll('path')).toHaveLength(TUNNEL.length * 2);
    expect(plan.querySelectorAll('circle')).toHaveLength(LOECHER.length);
    // Die Rohre in eigener Farbe und gestrichelt, damit niemand sie für einen Tunnel hält; an jeder Öffnung ein Ring.
    const rohre = container.querySelector('[data-rohr]')!, strich = [...rohre.querySelectorAll('path')].at(-1)!;
    expect(strich.getAttribute('stroke')).toBe(ROHRFARBE); expect(strich.getAttribute('stroke-dasharray')).toBeTruthy(); expect(NETZFARBEN).not.toContain(ROHRFARBE);
    expect(rohre.querySelectorAll('circle')).toHaveLength(ROHRLOECHER.length);
    expect(container.querySelectorAll('[data-ausgang]').length).toBeGreaterThanOrEqual(AUSGAENGE.length);
    const mitten = [...container.querySelectorAll('rect')].map((r) => { const [x, y, b, h] = ['x', 'y', 'width', 'height'].map((n) => Number(r.getAttribute(n))) as [number, number, number, number]; return { x: x + b / 2, z: y + h / 2 }; });
    for (const w of KARTONWAENDE) expect(mitten.some((m) => Math.hypot(m.x - w.x, m.z - w.z) < 0.01), w.id).toBe(true);
    expect(container.querySelectorAll('[data-schrank] rect')).toHaveLength(MOEBEL.filter((m) => imSchrank(m)).length);
    unmount();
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
  it('steht von Anfang an auf der Karte, auch wenn es noch nicht geht; die Dominosteine gehen sofort', () => { expect(blitze()).toEqual(STREICHE.map((_, nr) => (nr === DOMINO ? 'bereit' : 'wartet'))); });
  it('leuchtet, wo es jetzt geht, und verschwindet, wo in dieser Runde nichts mehr geht', () => {
    expect(blitze({ bereit: [false, true, true, false], vorbei: [true, false, false, true] })).toEqual(['bereit', 'bereit']);
    expect(blitze({ bereit: STREICHE.map(() => false), vorbei: STREICHE.map(() => true) })).toEqual([]);
  });
  it('stört im Garten nicht mehr', () => { expect(blitze(undefined, { x: 30, y: 0, z: -4 })).toEqual([]); });
});

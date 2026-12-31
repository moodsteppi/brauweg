/** Die Modelle aller Werkfelder, der Pannen und der Waffen: Sie stehen in der Welt, wo man sie anfasst, kosten wenig und hinterlassen nichts. */
import { cleanup, render } from '@testing-library/react';
import { Box3, BufferGeometry, Material, PerspectiveCamera, Vector3, type Mesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PflichtSicht, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { DURCHGAENGE, STATIONEN, WAFFE_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { istWaffenspiel, SPIELE, WAFFENSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { richtungAus } from '../kamera';
import { Minispiel } from '../minispiele/Minispiel';
import { durchblick, endlage } from './lage';
import { JE } from './modell';
import type { Werkfeld } from './werkfeld';

/** Eine echte Aufgabe dieser Art, so wie der Server sie schickt. */
function pflicht(art: SpielArt): { pflicht: PflichtSicht; zeit: number } {
  const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] }), { alien } = r.welt;
  r.schritt();
  while (alien.pflicht) r.schritt();
  if (istWaffenspiel(art)) {
    r.welt.durchgaenge[DURCHGAENGE.find((d) => WAFFE_FUER[d.art] === art)!.nr]!.zustand = 'offen';
    // Das Loch im Rolltor zählt erst, wenn es da ist und das Seil hängt.
    if (art === 'kaugummi') Object.assign(r.welt.flieger, { seil: r.welt.zeit, start: r.welt.zeit - 9, loch: r.welt.zeit - 6, fehlstarts: 2 });
    r.schritt();
    Object.assign(r.welt.waffen.find((w) => w.art === art)!, { lage: 'hand' }); alien.waffe = { art, seit: r.welt.zeit };
  } else r.welt.pannen = [{ spiel: art, seit: r.welt.zeit }];
  Object.assign(alien.hand, STATIONEN[art]);
  r.handeln(0, istWaffenspiel(art) ? { art: 'zumachen' } : { art: 'reparieren', spiel: art });
  while ((alien.pflicht as PflichtSicht | null)?.stufe !== 'weg') r.schritt();
  return { pflicht: structuredClone(r.sichtFuer(0, r.letztesEreignis).alien.pflicht!), zeit: r.welt.zeit };
}
const MASS = { quer: [844, 390], hoch: [390, 844] } as const;
let wie: keyof typeof MASS = 'quer', werk: Werkfeld | null = null;
const haenge = (w: Werkfeld | null): void => { werk = w; };
const zeige = (art: SpielArt, guete: 'hoch' | 'niedrig' = 'niedrig') => render(<Minispiel {...pflicht(art)} pannen={istWaffenspiel(art) ? [] : [{ spiel: art, seit: 0 }]} guete={guete} haenge={haenge} tu={() => undefined} />);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'] });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: 0, top: 0, width: MASS[wie][0], height: MASS[wie][1] }) as DOMRect);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const netze = (): Mesh[] => { const l: Mesh[] = []; werk!.szene.traverse((o) => { if ((o as Mesh).isMesh) l.push(o as Mesh); }); return l; };

describe.each([...SPIELE, ...WAFFENSPIELE])('Werkfeld %s', (art) => {
  it('hinterlässt nichts: Jede Form und jeder Stoff, der auf die Grafikkarte kam, wird auch wieder frei', () => {
    wie = 'quer';
    const frei = new Set<unknown>();
    for (const c of [BufferGeometry, Material]) { const echt = c.prototype.dispose; vi.spyOn(c.prototype, 'dispose').mockImplementation(function (this: never) { frei.add(this); echt.call(this); }); }
    zeige(art); vi.advanceTimersByTime(500);
    const da = netze(), w = werk!;
    expect(da.length).toBeGreaterThan(0);
    cleanup();
    expect(werk).toBeNull();
    for (const n of da) for (const e of [n.geometry, n.material].flat()) expect(frei.has(e), `${n.name} ${(e as { type: string }).type}`).toBe(true);
    expect(w.gruppe.children).toEqual([]);
  });
  it.each(['quer', 'hoch'] as const)('kostet auf einem schwachen Gerät %s wenig: höchstens zwei Dutzend Zeichenaufrufe und 45 000 Dreiecke', (so) => {
    wie = so;
    zeige(art); vi.advanceTimersByTime(300);
    const da = netze().filter((n) => n.visible);
    expect(da.reduce((s, n) => s + (Array.isArray(n.material) ? n.geometry.groups.length : 1), 0)).toBeLessThanOrEqual(24);
    expect(da.reduce((s, n) => s + (n.geometry.index?.count ?? n.geometry.attributes.position!.count) / 3, 0)).toBeLessThan(45_000);
  });
  it.each(['quer', 'hoch'] as const)('steht %s dort in der Welt, wohin die Kamera fliegt: Was sie sieht, trifft auch der Finger', (so) => {
    wie = so;
    zeige(art); vi.advanceTimersByTime(300);
    const [b, h] = MASS[so], seiten = b / h, { ort, gier, neigung, oeffnung } = endlage(art, seiten), hin = richtungAus(gier, neigung), k = new PerspectiveCamera(oeffnung, seiten, 0.1, 100), d = durchblick(art, seiten);
    k.position.set(ort.x, ort.y, ort.z); k.lookAt(ort.x + hin.x, ort.y + hin.y, ort.z + hin.z); k.updateMatrixWorld();
    const { feld } = werk!.lage;
    for (const u of [0.1, 0.5, 0.9]) for (const v of [0.1, 0.5, 0.9]) {
      // Den Weg der Teile gehen: in Hundertsteln der Einheiten, y nach oben, durch die Gruppe des Werkfelds, durch die echte Kamera.
      const o = { x: feld.x + u * feld.b, y: feld.y + v * feld.h }, p = new Vector3(o.x * JE, -o.y * JE, 16 * JE).applyMatrix4(werk!.gruppe.matrix).project(k), da = d.aufFeld((p.x + 1) / 2, (1 - p.y) / 2);
      expect(Math.hypot(da.x - o.x, da.y - o.y)).toBeLessThan(1e-3);
    }
    // Und das Gebaute hat Tiefe: Es ist kein flaches Bild auf einer Karte.
    const kiste = new Box3().setFromObject(werk!.gruppe), l = werk!.lage, dick = Math.abs((kiste.max.x - kiste.min.x) * l.vorn.x) + Math.abs((kiste.max.y - kiste.min.y) * l.vorn.y) + Math.abs((kiste.max.z - kiste.min.z) * l.vorn.z);
    expect(dick / l.mass).toBeGreaterThan(20);
  });
});

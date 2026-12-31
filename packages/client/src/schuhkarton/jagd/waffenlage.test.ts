// @vitest-environment node
import { ausgangOrt, DURCHGAENGE, STATIONEN, WAFFE_FUER, WAFFENPLAETZE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, DurchgangSicht, WaffenArt, WaffeStand } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WAFFENSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { insBild } from './ebene';
import { ANSCHLAG, HAENGT } from './modelle/waffen';
import { amKoerper, nochOffen, waffenlagen, zielOrt, type Stand, type Waffenblick } from './waffenlage';

const nr = (art: WaffenArt): number => DURCHGAENGE.find((d) => WAFFE_FUER[d.art] === art)!.nr;
const waffe = (art: WaffenArt, lage: WaffeStand['lage'] = 'liegt'): WaffeStand => ({ art, durchgang: nr(art), ...WAFFENPLAETZE[art], lage, seit: 10 });
const HAND = { x: 30, y: 4, z: 30 }, KOERPER: Stand = { x: 30, z: 36, boden: 0, winkel: 0 };
const blick = (mehr: Partial<Waffenblick>): Waffenblick => ({ waffen: [], durchgaenge: DURCHGAENGE.map((d) => ({ nr: d.nr, farbe: d.hinaus ? 1 : null })), aliens: [], zeit: 12, hand: () => HAND, koerper: () => KOERPER, ...mehr });
const alien = (art: WaffenArt | null, pflicht: AlienSicht['pflicht'] = null, sitz = 0): Waffenblick['aliens'][number] => ({ nr: sitz, waffe: art && { art, seit: 10 }, pflicht });

describe('Wo die Waffen im Bild sind', () => {
  it('liegt sie, dann an ihrem Platz in der Farbe ihres Ausgangs', () => {
    expect(waffenlagen(blick({ waffen: WAFFENSPIELE.map((a) => waffe(a)) }))).toEqual(WAFFENSPIELE.map((art) => ({ art, farbe: 1, seit: 2, ort: insBild({ ...WAFFENPLAETZE[art], y: 0 }), ziel: null, schiesst: false, von: null })));
  });
  it('trägt es sie, hängt sie unter der Hand und zeigt zum Ausgang; ist die Hand fort, sieht man sie nicht', () => {
    const b = blick({ waffen: [waffe('netz', 'hand')], aliens: [alien('netz')] });
    const [w] = waffenlagen(b), ziel = zielOrt(waffe('netz')), weit = (p: { x: number; z: number }): number => Math.hypot(p.x - ziel.x, p.z - ziel.z);
    expect(w).toMatchObject({ ort: { y: HAND.y + HAENGT }, ziel, schiesst: false });
    // Etwas vor der Hand, zum Ausgang hin: Unter ihr sähe man sie von oben nicht.
    expect(weit(HAND) - weit(w!.ort)).toBeCloseTo(1.1, 5);
    expect(waffenlagen({ ...b, hand: () => null })).toEqual([]);
  });
  it('bei zweien trägt sie genau das, dem sie gehört', () => {
    const b = blick({ waffen: [waffe('netz', 'hand')], aliens: [alien(null), alien('netz', null, 5)], hand: (n) => (n === 5 ? HAND : { x: 0, y: 0, z: 0 }) });
    expect(waffenlagen(b)).toHaveLength(1);
    expect(Math.hypot(waffenlagen(b)[0]!.ort.x - HAND.x, waffenlagen(b)[0]!.ort.z - HAND.z)).toBeLessThan(1.2);
  });
  it('macht es zu, hält es sie vor sich und schießt erst, wenn es davorsteht', () => {
    const spielt = (stufe: 'geht' | 'weg' | 'kommt', koerper: Stand) => waffenlagen(blick({ waffen: [waffe('magnet', 'hand')], aliens: [alien('magnet', { stufe, spiel: 'magnet' })], koerper: () => koerper, hand: () => null }))[0]!;
    const da: Stand = { ...STATIONEN.magnet, boden: 0, winkel: Math.PI };
    expect(spielt('weg', da)).toMatchObject({ schiesst: true, ziel: zielOrt(waffe('magnet')) });
    expect(spielt('weg', { ...da, z: da.z + 6 }).schiesst).toBe(false);
    expect([spielt('geht', da).schiesst, spielt('kommt', da).schiesst]).toEqual([false, false]);
    // Vor der Brust, auf der Seite, zu der es schaut.
    const { ort } = spielt('weg', da), a = insBild(ausgangOrt(nr('magnet')));
    expect(Math.hypot(ort.x - a.x, ort.z - a.z)).toBeLessThan(Math.hypot(da.x - a.x, da.z - a.z));
  });
  it('rechnet einen Punkt am Körper ins Haus: Dessen Vorderseite ist −z', () => {
    const p = amKoerper({ x: 10, z: 10, boden: 0.5, winkel: 0 }, { x: 0, y: 1, z: -2 });
    expect([p.x, p.y, p.z].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([10, 1.5, 12]);
    expect(ANSCHLAG.z).toBeLessThan(0);
  });
});

it('solange noch jemand im Ausgang steckt, bleibt er im Bild offen', () => {
  const d = DURCHGAENGE.map((e) => ({ nr: e.nr, zustand: e.hinaus ? 'verriegelt' : 'zu' }) as DurchgangSicht), klappe = nr('magnet');
  expect(nochOffen({ durchgaenge: d, menschen: [{ gang: null }] })).toBe(d);
  const da = nochOffen({ durchgaenge: d, menschen: [{ gang: klappe }] });
  expect(da.filter((e) => e.zustand === 'offen').map((e) => e.nr)).toEqual([klappe]);
});

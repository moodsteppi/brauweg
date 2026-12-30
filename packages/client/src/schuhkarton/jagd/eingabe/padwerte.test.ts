// @vitest-environment node
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { KENNUNG, Probepad } from './padprobe';
import { blickkurve, knopfNummer, kreuzVon, laufkurve, liesPad, NULL, PADKNOEPFE, ruehrtSich, type Padknopf } from './padwerte';
import { SCHLEICHEN } from './stick';

const laenge = ({ x, y }: { x: number; y: number }): number => Math.hypot(x, y);
const lies = (pad: Probepad, vorher: Padknopf[] = [], stumm?: Set<Padknopf>) => liesPad(pad, new Set(vorher), stumm);

describe('Sticks', () => {
  it('ein alter Stick, der nie ganz stillsteht, bewegt nichts', () => {
    for (const [x, y] of [[0, 0], [0.12, 0.05], [-0.1, 0.1], [0, -0.16]] as const) { expect(laufkurve(x, y)).toBe(NULL); expect(laenge(blickkurve(x, y))).toBe(0); }
  });
  it('gleich hinter der Totzone hört der Kern schon zu, und je weiter, desto schneller', () => {
    expect(laenge(laufkurve(0.18, 0))).toBeGreaterThan(MENSCH.eingabeTot);
    let vorher = 0;
    for (let v = 0.17; v <= 1; v += 0.01) { const l = laenge(laufkurve(v, 0)); expect(l).toBeGreaterThanOrEqual(vorher); vorher = l; }
  });
  it('halb gezogen schleicht man, ganz gezogen rennt man, auch schräg und auch, wenn er nicht bis 1 kommt', () => {
    expect(laenge(laufkurve(0.45, 0))).toBeLessThanOrEqual(SCHLEICHEN);
    expect(laenge(laufkurve(0.95, 0))).toBe(1);
    expect(laenge(laufkurve(1, 1))).toBeCloseTo(1);
    expect(laufkurve(0.7, 0.7).x).toBeCloseTo(laufkurve(0.7, 0.7).y);
  });
  it('umsehen geht in der Mitte feiner als laufen', () => { expect(laenge(blickkurve(0.4, 0))).toBeLessThan(laenge(laufkurve(0.4, 0)) / 1.5); expect(laenge(blickkurve(0, 1))).toBe(1); });
});

describe('Knöpfe', () => {
  it('A heißt auf jedem Controller ja, auch wo es rechts sitzt', () => {
    expect([knopfNummer('ja', 'xbox'), knopfNummer('ja', 'playstation'), knopfNummer('ja', 'nintendo')]).toEqual([0, 0, 1]);
    expect([knopfNummer('nein', 'xbox'), knopfNummer('nein', 'nintendo')]).toEqual([1, 0]);
    for (const art of ['xbox', 'playstation', 'nintendo'] as const) expect(new Set(PADKNOEPFE.map((k) => knopfNummer(k, art))).size).toBe(PADKNOEPFE.length);
    const p = new Probepad(KENNUNG.nintendo);
    p.knopf('ja');
    expect(p.buttons[1]!.pressed).toBe(true);
    expect([...lies(p).unten]).toEqual(['ja']);
  });
  it('neu ist er nur in dem Bild, in dem er herunterkommt, los in dem, in dem er hochkommt', () => {
    const p = new Probepad();
    p.knopf('ja');
    expect([...lies(p).neu]).toEqual(['ja']);
    expect([...lies(p, ['ja']).neu]).toEqual([]);
    p.knopf('ja', false);
    expect([...lies(p, ['ja']).los]).toEqual(['ja']);
  });
  it('was noch von eben unten ist, zählt erst nach dem Loslassen', () => {
    const p = new Probepad(), stumm = new Set<Padknopf>(['ja', 'rt']);
    p.knopf('ja'); p.knopf('rt', 0.9);
    expect([lies(p, [], stumm).unten.size, lies(p, [], stumm).rt]).toEqual([0, 0]);
    p.ruhe(); lies(p, [], stumm);
    p.knopf('ja');
    expect([...lies(p, [], stumm).neu]).toEqual(['ja']);
  });
  it('Trigger melden, wie weit sie gezogen sind, und zählen ab der Hälfte als gedrückt', () => {
    const p = new Probepad();
    p.knopf('lt', 0.3);
    expect([lies(p).lt, lies(p).unten.has('lt')]).toEqual([0.3, false]);
    p.knopf('lt', 0.7);
    expect(lies(p).unten.has('lt')).toBe(true);
  });
  it('fehlt ihm etwas, ist es eben nicht gedrückt', () => { const s = liesPad({ id: '', axes: [], buttons: [] }, new Set()); expect([s.links, s.unten.size, s.lt]).toEqual([NULL, 0, 0]); });
  it('Steuerkreuz und Stick zeigen dieselben vier Richtungen', () => {
    const p = new Probepad();
    for (const [x, y, wohin] of [[1, 0.2, 'rechts'], [-1, 0, 'links'], [0.1, -1, 'hoch'], [0, 1, 'runter'], [0.4, 0, null]] as const) { p.stick(x, y); expect(kreuzVon(lies(p))).toBe(wohin); }
    p.knopf('nachLinks');
    expect(kreuzVon(lies(p))).toBe('links');
  });
  it('Absicht ist ein Knopf oder ein Stick weit draußen', () => {
    const p = new Probepad();
    p.stick(0.3, 0); expect(ruehrtSich(p)).toBe(false);
    p.stick(0.6, 0); expect(ruehrtSich(p)).toBe(true);
    p.ruhe(); p.knopf('oben'); expect(ruehrtSich(p)).toBe(true);
  });
});

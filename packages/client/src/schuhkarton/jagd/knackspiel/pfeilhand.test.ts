/** Der Stick am Controller an den drei Spielen, die man einstellt: ganz ausgelenkt, halb und noch vom vorigen Spiel. */
import { anteil, knackSchritt, knackZug } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { Gewichte, KnackZug, Knackaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { AUFGABEN } from '../proben/spielbilder';
import { knoten } from './Knoten';
import { pfeilhand } from './pfeilhand';
import type { Hand, Spielteil, Taste, Tisch } from './teil';
import { trennen } from './Trennen';
import { welle } from './Welle';

const DT = 1 / 60;
/** Ein Tisch ohne Karte: Der Stick steht, wo der Test ihn hinschiebt. */
function setze<S extends 'trennen' | 'knoten' | 'welle'>(teil: Spielteil<Extract<Knackaufgabe, { art: S }>, Hand>, art: S, mehr: Partial<Extract<Knackaufgabe, { art: S }>> = {}) {
  const aufgabe = { ...structuredClone(AUFGABEN[art]), ...mehr } as Extract<Knackaufgabe, { art: S }>, zuege: KnackZug[] = [];
  let zeit = 0, stick = { x: 0, y: 0 };
  const tu = (zug: KnackZug): null => { zuege.push(zug); knackZug(aufgabe, zug, zeit); return null; };
  const tisch: Tisch<Extract<Knackaufgabe, { art: S }>> = {
    zeit: () => zeit, frei: () => anteil(aufgabe) < 1, tu, sammle: tu, leere: () => undefined, pfeile: () => stick, druck: () => false,
    bild: () => ({ aufgabe, fortschritt: 0, fertig: false, gesperrt: false }),
  };
  const hand = teil.hand(tisch), warte = (sekunden: number): void => { for (let i = Math.round(sekunden * 60); i > 0; i--) { zeit += DT; knackSchritt(aufgabe, zeit); hand.bild?.(DT); } };
  return {
    aufgabe, zuege, warte,
    schieb: (x: number, y: number, sekunden: number): void => { stick = { x, y }; warte(sekunden); stick = { x: 0, y: 0 }; warte(DT); },
    druck: (t: Taste): void => hand.taste?.(t),
  };
}

describe('Stick', () => {
  it('Was beim Umschalten noch liegt, gilt erst nach dem Loslassen', () => {
    let stick = { x: 1, y: 0 };
    const pfeile = pfeilhand({ pfeile: () => stick });
    expect(pfeile()).toEqual({ x: 0, y: 0 });
    stick = { x: 0, y: 0 }; pfeile(); stick = { x: 1, y: 0 };
    expect(pfeile()).toEqual({ x: 1, y: 0 });
  });
  it('Zwei Pfeile zugleich sind nicht schneller als einer, halb gezogen bleibt halb', () => {
    let stick = { x: 0, y: 0 };
    const pfeile = pfeilhand({ pfeile: () => stick });
    pfeile(); stick = { x: 1, y: -1 };
    expect(Math.hypot(pfeile().x, pfeile().y)).toBeCloseTo(1);
    stick = { x: 0.3, y: 0.4 };
    expect(pfeile()).toEqual({ x: 0.3, y: 0.4 });
  });
  it('Trennen: Auch ganz wenig Stick dreht, nur langsamer', () => {
    const wert = (x: number): number => { const s = setze(trennen, 'trennen', { gewichte: [-0.9, 0, 0] as Gewichte }); s.warte(DT); s.schieb(x, 0, 1.3); return s.aufgabe.gewichte[0] + 0.9; };
    expect(wert(0.03)).toBeGreaterThan(0.01);
    expect(wert(0.5)).toBeCloseTo(wert(1) / 2, 1);
  });
  it('Trennen: Wer den Stick hoch oder runter hält, um auszusuchen, dreht dabei nichts, auch nicht ganz gerade', () => {
    const s = setze(trennen, 'trennen', { gewichte: [0, 0, 0] as Gewichte });
    s.warte(DT); s.druck('runter'); s.schieb(0.3, 0.9, 1);
    expect(s.zuege).toEqual([]);
  });
  it('Knoten: Ein halb gezogener Stick zieht halb so weit, und ein Hauch bleibt nicht hängen', () => {
    const weit = (x: number): number => { const s = setze(knoten, 'knoten', { knoepfe: [[40, 70], [120, 30], [200, 30], [280, 30], [300, 115], [120, 115]] }); s.warte(DT); s.schieb(x, 0, 0.25); return s.aufgabe.knoepfe[0]![0] - 40; };
    expect(weit(1)).toBeGreaterThan(50);
    expect(weit(0.5)).toBeCloseTo(weit(1) / 2, -0.5);
    expect(weit(0.1)).toBeGreaterThan(3);
  });
  it('Welle: Der Stick macht länger und höher zugleich', () => {
    const s = setze(welle, 'welle', { hier: { wellen: 2, hoehe: 30 } });
    s.warte(DT); s.schieb(0.4, -0.4, 0.3);
    expect(s.aufgabe.hier.wellen).toBeLessThan(1.95); expect(s.aufgabe.hier.hoehe).toBeGreaterThan(31);
  });
});

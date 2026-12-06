import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { aktionZuTaste, belegen, belegung, controllerFrei, padName, zuruecksetzen } from './belegung';
import { ersteEingabe, kartVomPad, staerke } from './pads';
import { setzeUmfang } from '../umfang';

/** Ein Controller zum Prüfen: 17 Knöpfe, 4 Achsen, wie das standard-Layout. */
function pad(knoepfe: Record<number, number> = {}, achsen: number[] = [0, 0, 0, 0]): Gamepad {
  return {
    index: 0,
    connected: true,
    axes: achsen,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (knoepfe[i] ?? 0) > 0.5, value: knoepfe[i] ?? 0, touched: false })),
  } as unknown as Gamepad;
}

describe('Tastenbelegung', () => {
  beforeEach(() => zuruecksetzen('kart'));
  afterEach(() => {
    zuruecksetzen('kart');
    setzeUmfang(null);
  });

  it('kennt die Vorgaben des Kartrennens', () => {
    expect(aktionZuTaste('kart', 'ArrowLeft')).toBe('links');
    expect(aktionZuTaste('kart', ' ')).toBe('drift');
    expect(aktionZuTaste('kart', 'E')).toBe('item');
    expect(aktionZuTaste('kart', 'q')).toBeNull();
  });

  it('eine neue Taste ersetzt die alten, Zurücksetzen holt die Vorgabe', () => {
    belegen('kart', 'item', 'tasten', 'q');
    expect(aktionZuTaste('kart', 'q')).toBe('item');
    expect(aktionZuTaste('kart', 'e')).toBeNull();
    zuruecksetzen('kart');
    expect(aktionZuTaste('kart', 'e')).toBe('item');
  });

  it('Controller umbelegen wirkt auf das Lesen', () => {
    expect(kartVomPad(pad({ 0: 1 })).item).toBe(true);
    belegen('kart', 'item', 'pad', { knopf: 3 });
    expect(belegung('kart').item!.pad).toEqual([{ knopf: 3 }]);
    expect(kartVomPad(pad({ 0: 1 })).item).toBe(false);
    expect(kartVomPad(pad({ 3: 1 })).item).toBe(true);
  });

  it('Controller hängen am Umfang', () => {
    setzeUmfang(['kart']);
    expect(controllerFrei()).toBe(false);
    setzeUmfang(['kart', 'controller']);
    expect(controllerFrei()).toBe(true);
  });
});

describe('Controller lesen', () => {
  it('lenkt stufenlos mit dem Stick, mit Totzone in der Mitte', () => {
    expect(kartVomPad(pad({}, [0.1, 0, 0, 0])).lenken).toBe(0);
    const halb = kartVomPad(pad({}, [0.6, 0, 0, 0])).lenken;
    expect(halb).toBeGreaterThan(0.4);
    expect(halb).toBeLessThan(0.6);
    expect(kartVomPad(pad({}, [-1, 0, 0, 0])).lenken).toBe(-1);
    // Steuerkreuz links = voller Einschlag.
    expect(kartVomPad(pad({ 14: 1 })).lenken).toBe(-1);
  });

  it('Trigger zählen ab der Hälfte als gedrückt', () => {
    expect(kartVomPad(pad({ 6: 0.3 })).bremse).toBe(false);
    expect(kartVomPad(pad({ 6: 0.8 })).bremse).toBe(true);
    expect(staerke(pad({ 7: 0.8 }), { knopf: 7 })).toBeCloseTo(0.8);
  });

  it('erkennt die erste Eingabe fürs Umbelegen und benennt sie', () => {
    expect(ersteEingabe(pad())).toBeNull();
    expect(ersteEingabe(pad({ 2: 1 }))).toEqual({ knopf: 2 });
    expect(ersteEingabe(pad({}, [0, 0, 0.9, 0]))).toEqual({ achse: 2, richtung: 1 });
    expect(padName({ knopf: 0 })).toBe('A');
    expect(padName({ achse: 0, richtung: -1 })).toBe('L-Stick ←');
  });
});

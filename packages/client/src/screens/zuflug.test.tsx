import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { anzahlFlieger, useZuflug, zwischenstand, type KopfStand } from './Zuflug';

afterEach(() => localStorage.clear());

describe('Zuflug in den Kopf', () => {
  it('fliegt eins je Einheit, höchstens zehn', () => {
    expect(anzahlFlieger(1)).toBe(1);
    expect(anzahlFlieger(9)).toBe(9);
    expect(anzahlFlieger(250)).toBe(10);
  });

  it('zählt mit jedem Treffer anteilig hoch und endet genau beim Ziel', () => {
    expect(zwischenstand(100, 109, 0, 9)).toBe(100);
    expect(zwischenstand(100, 109, 4, 9)).toBe(104);
    expect(zwischenstand(100, 350, 5, 10)).toBe(225);
    expect(zwischenstand(100, 350, 10, 10)).toBe(350);
  });

  it('merkt sich beim ersten Mal nur den Stand, ohne Flug', () => {
    const { result } = renderHook(() => useZuflug({ trophaeen: 5, muenzen: 100, edelsteine: 3 }, true, 'k1'));
    expect(result.current.anzeige).toEqual({ trophaeen: 5, muenzen: 100, edelsteine: 3 });
    expect(JSON.parse(localStorage.getItem('brauweg.kopfstand.k1')!)).toEqual({ trophaeen: 5, muenzen: 100, edelsteine: 3 });
  });

  it('zeigt Gestiegenes erst, wenn die Startseite zu sehen ist; Ausgegebenes sofort', () => {
    localStorage.setItem('brauweg.kopfstand.k1', JSON.stringify({ trophaeen: 5, muenzen: 100, edelsteine: 3 }));
    let werte: KopfStand = { trophaeen: 8, muenzen: 109, edelsteine: 1 };
    let aktiv = false;
    const { result, rerender } = renderHook(() => useZuflug(werte, aktiv, 'k1'));
    // Nicht auf dem Start: Trophäen und Münzen warten, die ausgegebenen Edelsteine stimmen sofort.
    expect(result.current.anzeige).toEqual({ trophaeen: 5, muenzen: 100, edelsteine: 1 });
    // In jsdom gibt es kein animate — dort springt die Zahl statt zu fliegen.
    aktiv = true;
    act(() => rerender());
    expect(result.current.anzeige).toEqual({ trophaeen: 8, muenzen: 109, edelsteine: 1 });
    expect(JSON.parse(localStorage.getItem('brauweg.kopfstand.k1')!)).toEqual({ trophaeen: 8, muenzen: 109, edelsteine: 1 });
    werte = { ...werte, muenzen: 120 };
    act(() => rerender());
    expect(result.current.anzeige.muenzen).toBe(120);
  });
});

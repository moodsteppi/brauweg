// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { Gesten, type Feld } from './gesten';

const feld = (f: Feld | null) => () => f;

describe('Gesten', () => {
  it('tippt bei kurzem Antippen ohne Bewegung', () => {
    const g = new Gesten();
    g.runter(1, 100, 100, false, 0, false, feld([3, 4]));
    const f = g.hoch(1, feld([3, 4]));
    expect(f.tippen).toBeDefined();
    expect(f.zugEnde).toBeUndefined();
  });

  it('zieht eine Straße und schließt sie beim Loslassen ab', () => {
    const g = new Gesten();
    expect(g.runter(1, 0, 0, false, 0, true, feld([1, 1])).zugStart).toEqual([1, 1]);
    expect(g.bewege(1, 30, 0, feld([2, 1]))!.folge.zug).toEqual([2, 1]);
    const f = g.hoch(1, feld(null));
    // Über dem Himmel losgelassen: Der Zug endet auf dem letzten Feld.
    expect(f.zugEnde).toEqual([2, 1]);
    expect(f.tippen).toBeUndefined();
  });

  it('pointercancel baut keine Straße und tippt nicht', () => {
    const g = new Gesten();
    g.runter(1, 0, 0, false, 0, true, feld([1, 1]));
    g.bewege(1, 30, 0, feld([2, 1]));
    const f = g.abbruch(1);
    expect(f.zugAbbruch).toBe(true);
    expect(f.zugEnde).toBeUndefined();
    expect(f.tippen).toBeUndefined();
    // Ein nachgeschobenes pointerup/lostpointercapture desselben Zeigers bleibt folgenlos.
    expect(g.hoch(1, feld([2, 1]))).toEqual({});
    expect(g.abbruch(1)).toEqual({});
  });

  it('ein abgebrochener Touch ohne Ziehen tippt nicht', () => {
    const g = new Gesten();
    g.runter(1, 0, 0, false, 0, false, feld([1, 1]));
    expect(g.abbruch(1).tippen).toBeUndefined();
  });

  it('der zweite Finger verwirft den Straßenzug ausdrücklich', () => {
    const g = new Gesten();
    g.runter(1, 0, 0, false, 0, true, feld([1, 1]));
    g.bewege(1, 30, 0, feld([2, 1]));
    const f = g.runter(2, 200, 200, false, 0, true, feld([5, 5]));
    expect(f.zugAbbruch).toBe(true);
    expect(f.zugStart).toBeUndefined();
    // Zoomen mit zwei Fingern meldet keine Zugfelder.
    expect(g.bewege(1, 40, 0, feld([3, 1]))!.folge.zug).toBeUndefined();
    expect(g.hoch(2, feld([5, 5]))).toEqual({});
    expect(g.hoch(1, feld([3, 1]))).toEqual({});
  });

  it('nach einer Zweifingergeste rutscht kein Tippen durch, auch ohne Bewegung', () => {
    const g = new Gesten();
    g.runter(1, 100, 100, false, 0, false, feld([1, 1]));
    g.runter(2, 200, 100, false, 0, false, feld([2, 1]));
    g.bewege(2, 203, 100, feld([2, 1]));
    expect(g.hoch(2, feld([2, 1])).tippen).toBeUndefined();
    expect(g.hoch(1, feld([1, 1])).tippen).toBeUndefined();
    // Die nächste Geste beginnt wieder frisch.
    g.runter(3, 50, 50, false, 0, false, feld([1, 1]));
    expect(g.hoch(3, feld([1, 1])).tippen).toBeDefined();
  });

  it('kein Tippen nach Verschieben über die Schwelle oder mit rechter Taste', () => {
    const g = new Gesten();
    g.runter(1, 0, 0, true, 0, false, feld([1, 1]));
    g.bewege(1, 20, 0, feld([1, 1]));
    expect(g.hoch(1, feld([1, 1])).tippen).toBeUndefined();
    g.runter(1, 0, 0, true, 2, false, feld([1, 1]));
    expect(g.hoch(1, feld([1, 1])).tippen).toBeUndefined();
  });
});

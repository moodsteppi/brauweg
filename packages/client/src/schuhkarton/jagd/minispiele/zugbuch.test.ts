import type { PflichtSicht, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SPIEL, SPIELE, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { beforeEach, describe, expect, it } from 'vitest';

import { Zugbuch, fortschritt } from './zugbuch';

type Eigen = NonNullable<PflichtSicht['eigen']>;
const zug = (kabel: number): SpielZug => ({ spiel: 'kabel', kabel, stecker: kabel });
/** Eine Sicht mit so vielen steckenden Kabeln. */
const sicht = (nr: number, stand: number, sperre = 0): Eigen => ({
  seit: 0, nr, sperre, fertig: false,
  aufgabe: { art: 'kabel', kabel: [], stecker: [], verbunden: [0, 1, 2, 3].map((i) => (i < stand ? i : null)) } as unknown as SpielSicht,
});

let raus: [number, SpielZug][];
const buch = (abstand = 0): Zugbuch => { const b = new Zugbuch((nr, z) => raus.push([nr, z]), abstand, 0); b.sicht({ ...sicht(0, 0), aufgabe: { ...sicht(0, 0).aufgabe!, kabel: [1, 2, 3, 4] } as unknown as SpielSicht }, 0); return b; };
beforeEach(() => { raus = []; });

describe('Zugbuch', () => {
  it('zählt einen guten Zug sofort und feiert ihn nur einmal', () => {
    const b = buch();
    expect(b.zug(zug(0), 'gut', 1)).toBe('gut');
    expect(b.punkte).toBe(1);
    expect(b.sicht(sicht(0, 0), 1.05)).toBeNull();
    expect(b.punkte).toBe(1);
    expect(b.sicht(sicht(1, 1), 1.1)).toBeNull();
    expect(b.punkte).toBe(1);
    expect(b.unterwegs).toHaveLength(0);
  });

  it('gibt jedem Zug eine höhere Nummer, auch über die des Servers hinaus', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    b.sicht(sicht(7, 1), 1.1);
    b.zug(zug(1), 'weiter', 2);
    b.zug(zug(1), 'gut', 2);
    expect(raus.map(([nr]) => nr)).toEqual([1, 8, 9]);
  });

  it('hält einen zu dichten Zug zurück, statt ihn abweisen zu lassen', () => {
    const b = buch(SPIEL.kabel.abstand);
    b.zug(zug(0), 'gut', 0.1);
    expect(raus).toHaveLength(0);
    expect(b.punkte).toBe(1);
    b.schicke(0.2);
    expect(raus).toHaveLength(0);
    b.schicke(0.32);
    expect(raus).toHaveLength(1);
    b.zug(zug(1), 'gut', 0.4);
    b.schicke(0.5);
    expect(raus).toHaveLength(1);
    b.schicke(0.64);
    expect(raus.map(([nr]) => nr)).toEqual([1, 2]);
  });

  it('nimmt einen abgelehnten Zug still zurück und feiert ihn später noch einmal', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    expect(b.sicht(sicht(1, 0, 0.8), 1.1)).toBeNull();
    expect(b.punkte).toBe(0);
    expect(b.gesperrt(1.5)).toBe(true);
    expect(b.zug(zug(0), 'gut', 1.5)).toBeNull();
    expect(b.zug(zug(0), 'gut', 2)).toBe('gut');
  });

  it('meldet einen Fehler sofort und den des Servers nicht ein zweites Mal', () => {
    const b = buch();
    expect(b.zug(zug(0), 'falsch', 1)).toBe('fehler');
    expect(raus).toHaveLength(1);
    expect(b.gesperrt(1 + WEG.sperre)).toBe(true);
    expect(b.sicht(sicht(1, 0, 0.75), 1.1)).toBeNull();
    expect(b.gesperrt(1 + WEG.sperre + 0.1)).toBe(false);
  });

  it('zeigt einen Fehler, den nur der Server gesehen hat, und einen Punkt, den er schenkt', () => {
    const b = buch();
    expect(b.sicht(sicht(0, 0, 0.8), 1)).toBe('fehler');
    expect(b.gesperrt(1.5)).toBe(true);
    const c = buch();
    c.zug(zug(0), 'falsch', 1);
    expect(c.sicht(sicht(1, 1), 1.1)).toBe('gut');
    expect(c.gesperrt(1.2)).toBe(false);
  });

  it('zählt dieselbe Runde nicht zweimal, wenn das Spiel sein Ziel selbst nennt', () => {
    const b = buch();
    expect(b.zug(zug(0), 'gut', 1, 1)).toBe('gut');
    b.sicht(sicht(1, 1), 1.1);
    expect(b.zug(zug(0), 'gut', 2, 1)).toBeNull();
    expect(b.punkte).toBe(1);
    // Er geht trotzdem hinaus: Für den Server ist er Bewegung.
    expect(raus).toHaveLength(2);
  });

  it('vergisst einen Zug, der in der Leitung verloren ging', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    b.sicht(sicht(0, 0), 2);
    expect(b.punkte).toBe(1);
    b.sicht(sicht(0, 0), 2.6);
    expect(b.punkte).toBe(0);
  });
});

it('jedes Spiel hat einen Mindestabstand aus den Regeln und einen Fortschritt', () => {
  expect(SPIELE.map((s) => Zugbuch.abstandFuer(s))).toEqual(SPIELE.map((s) => SPIEL[s].abstand));
  expect(fortschritt({ art: 'suppe', runden: 3.999, anzahl: 6, hast: 0 })).toEqual({ stand: 3, anzahl: 6 });
  expect(fortschritt({ art: 'suppe', runden: 6, anzahl: 6, hast: 0 })).toEqual({ stand: 6, anzahl: 6 });
});

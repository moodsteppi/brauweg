import { KNACK, KNACKEN, GLASWERTE } from '@brauweg/schuhkarton-kern/jagd/werte';
import type { KnackZug, Knackaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { beforeEach, describe, expect, it } from 'vitest';

import { AUFGABEN, bildsicht } from '../proben/spielbilder';
import { ANLAUF, Knackbuch, knackstelle, type Knackstelle } from './knackbuch';

let gesendet: KnackZug[], buch: Knackbuch;
const stelle = (aufgabe: Knackaufgabe, mehr: Partial<Knackstelle> = {}, nr = 0, gesperrtBis = 0): Knackstelle =>
  ({ knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe, nr, gesperrtBis }, riegel: 3, auf: 0, fortschritt: 0, ...mehr });
const links: KnackZug = { spiel: 'hebel', seite: 'links' }, rechts: KnackZug = { spiel: 'hebel', seite: 'rechts' };
/** Nach dem Anlauf. */
const T = 10 + ANLAUF;

beforeEach(() => { gesendet = []; buch = new Knackbuch((zug) => gesendet.push(zug)); });

describe('Woran geknackt wird', () => {
  it('Kästchen, Ausgang und Glas, mit dem Stand für alle', () => {
    expect(knackstelle(bildsicht('mensch'))).toBeNull();
    expect(knackstelle(bildsicht('schloss'))).toMatchObject({ riegel: 2, auf: 0, fortschritt: 1 / 3 });
    expect(knackstelle(bildsicht('hebel'))).toMatchObject({ auf: 2, fortschritt: 0.5 });
    expect(knackstelle(bildsicht('befreit'))).toMatchObject({ riegel: 0, auf: 0, fortschritt: 0.6 });
  });
});

describe('Der Zug ist sofort zu sehen', () => {
  it('schnelle Züge hintereinander zählen, auch wenn der Server noch keinen gesehen hat', () => {
    buch.sicht(stelle({ ...AUFGABEN.hebel, dran: null }), 10);
    expect([links, rechts, links].map((z, i) => buch.zug(z, T + i * 0.1))).toEqual(['gut', 'gut', 'gut']);
    expect(buch.bild(T + 0.3)).toMatchObject({ aufgabe: { dran: 'rechts' }, gesperrt: false });
    expect(buch.bild(T + 0.3)!.fortschritt).toBeCloseTo(3 / KNACK.hebel.schritte);
    // Der Server kennt erst zwei davon: Der dritte wird weiter dazugerechnet, keiner doppelt.
    buch.sicht(stelle({ art: 'hebel', dran: 'links' }, { fortschritt: 2 / KNACK.hebel.schritte }, 2), T + 0.35);
    expect(buch.bild(T + 0.35)!.fortschritt).toBeCloseTo(3 / KNACK.hebel.schritte);
  });
  it('am Glas zählt jeder Zug ein Stück vom Glas', () => {
    buch.sicht(stelle({ ...AUFGABEN.hebel, dran: null }, { knack: { ziel: { art: 'glas', nr: 0 }, aufgabe: { art: 'hebel', dran: null }, nr: 0, gesperrtBis: 0 }, riegel: 0 }), 10);
    buch.zug(links, T);
    expect(buch.bild(T)!.fortschritt).toBeCloseTo(1 / GLASWERTE.zuege);
  });
  it('ein Fehler sperrt sofort, und solange geht kein Zug hinaus', () => {
    buch.sicht(stelle({ ...AUFGABEN.pfeile, folge: [...AUFGABEN.pfeile.folge] }), 10);
    expect(buch.zug({ spiel: 'pfeile', richtung: 'runter' }, T)).toBe('fehler');
    expect(buch.bild(T + 0.1)!.gesperrt).toBe(true);
    expect(buch.zug({ spiel: 'pfeile', richtung: 'hoch' }, T + 0.1)).toBeNull();
    expect(gesendet).toHaveLength(1);
    expect(buch.zug({ spiel: 'pfeile', richtung: 'hoch' }, T + KNACKEN.sperre + 0.01)).toBe('gut');
  });
  it('sieht der Server keinen Fehler, ist auch die Sperre weg; sieht er einen, gilt seine', () => {
    const a = (): Knackaufgabe => ({ art: 'hebel', dran: 'rechts' });
    buch.sicht(stelle(a()), 10);
    buch.zug(links, T);
    buch.sicht(stelle({ art: 'hebel', dran: 'links' }, { fortschritt: 0.1 }, 1), T + 0.1);
    expect(buch.bild(T + 0.1)!.gesperrt).toBe(false);
    buch.sicht(stelle(a(), {}, 1, T + 0.6), T + 0.15);
    expect([T + 0.5, T + 0.7].map((z) => buch.bild(z)!.gesperrt)).toEqual([true, false]);
  });
  it('verliert die Leitung einen Zug, vergisst das Gerät ihn wieder', () => {
    buch.sicht(stelle({ art: 'hebel', dran: null }), 10);
    buch.zug(links, T);
    buch.sicht(stelle({ art: 'hebel', dran: null }), T + 1.6);
    expect(buch.bild(T + 1.6)).toMatchObject({ aufgabe: { dran: null }, fortschritt: 0 });
  });
});

describe('Was nur der Server weiß', () => {
  it('nach einem Treffer im Schloss wartet es und zeigt das alte Feld, bis das neue da ist', () => {
    const a: Knackaufgabe = { art: 'schloss', seit: T - 0.5, tempo: 1, von: 0.4, bis: 0.6 };
    buch.sicht(stelle(a), 10);
    expect(buch.zug({ spiel: 'schloss', um: T }, T)).toBe('gut');
    expect(buch.bild(T)).toMatchObject({ wartet: true, aufgabe: { von: 0.4 } });
    expect(buch.zug({ spiel: 'schloss', um: T + 0.05 }, T + 0.05)).toBeNull();
    buch.sicht(stelle({ ...a, von: 0.1, bis: 0.3 }, { fortschritt: 1 / 3 }, 1), T + 0.1);
    expect(buch.bild(T + 0.1)).toMatchObject({ wartet: false, aufgabe: { von: 0.1 } });
  });
  it('nach dem letzten Pfeil wartet es auch, und die ganze Reihe steht als geschafft da', () => {
    buch.sicht(stelle({ art: 'pfeile', folge: ['links', 'hoch'], stelle: 1 }), 10);
    expect(buch.zug({ spiel: 'pfeile', richtung: 'hoch' }, T)).toBe('gut');
    expect(buch.bild(T)).toMatchObject({ wartet: true, aufgabe: { folge: ['links', 'hoch'] } });
  });
  it('die Schraube: halten ist noch kein Treffer, überdreht lässt sie selbst los', () => {
    buch.sicht(stelle({ ...AUFGABEN.schraube }), 10);
    expect(buch.zug({ spiel: 'schraube', haelt: true, um: T }, T)).toBeNull();
    expect(buch.schritt(T + 0.5)).toBeNull();
    expect(buch.schritt(T + 1 / AUFGABEN.schraube.tempo + 0.01)).toBe('fehler');
    expect(gesendet.at(-1)).toMatchObject({ haelt: false });
  });
  it('ein neues Schloss nimmt kurz nichts an: Der letzte schnelle Tipper gehörte noch zum alten', () => {
    buch.sicht(stelle({ art: 'hebel', dran: null }), 10);
    expect(buch.zug(links, 10.1)).toBeNull();
    expect(buch.zug(links, T)).toBe('gut');
    buch.sicht(stelle({ art: 'hebel', dran: null }, { auf: 1 }, 1), T + 1);
    expect(buch.zug(links, T + 1.1)).toBeNull();
    expect(gesendet).toHaveLength(1);
  });
});

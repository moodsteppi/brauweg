import { describe, expect, it } from 'vitest';

import { LEER, alsListe, ausListe, lege, raeume, summe, tippe, weniger, zieleAus } from './zettel';

const ZIELE = zieleAus({ waehlbar: [4, 5], angreifbar: [9], verstaerkbar: [1] });

describe('Zettel im Gebote-Modell', () => {
  it('sammelt die Ziele aus allen drei Listen der Sicht', () => {
    expect([...ZIELE].sort((a, b) => a - b)).toEqual([1, 4, 5, 9]);
    // Eine Sicht von vorher kennt nur `waehlbar`.
    expect([...zieleAus({ waehlbar: [2] })]).toEqual([2]);
  });

  it('legt Kacheln auf dasselbe Feld, bis das Kontingent voll ist', () => {
    let z = tippe(LEER, 9, 3, ZIELE);
    z = tippe(z, 9, 3, ZIELE);
    expect(z.get(9)).toBe(2);
    z = tippe(z, 4, 3, ZIELE);
    expect(summe(z)).toBe(3);
    expect(lege(z, 5, 3, ZIELE)).toBeNull();
  });

  it('räumt ein Feld ab, wenn nichts mehr übrig ist', () => {
    const voll = ausListe([9, 9, 4]);
    const z = tippe(voll, 9, 3, ZIELE);
    expect(z.has(9)).toBe(false);
    expect(summe(z)).toBe(1);
  });

  it('nimmt beim Gedrueckthalten genau eine Kachel zurueck', () => {
    const z = weniger(ausListe([9, 9, 4]), 9);
    expect(alsListe(z)).toEqual([4, 9]);
    expect(alsListe(weniger(z, 4))).toEqual([9]);
    expect(weniger(z, 7)).toBe(z);
  });

  it('nimmt nichts an, was kein Ziel ist', () => {
    expect(tippe(LEER, 7, 3, ZIELE)).toBe(LEER);
    expect(raeume(LEER, 7)).toBe(LEER);
  });

  it('schickt eine sortierte Multimenge ab und liest sie wieder ein', () => {
    const z = ausListe([5, 9, 9]);
    expect(alsListe(z)).toEqual([5, 9, 9]);
    expect(alsListe(ausListe(alsListe(z)))).toEqual([5, 9, 9]);
  });
});

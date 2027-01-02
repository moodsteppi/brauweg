// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { type Gestenkarte, laufe, treffer, zelleVon } from './gesten';

/*
 * Die Karte fuer alle Proben: 5 x 5, Sitz 0 haelt die Ecke unten links (20),
 * rechts daneben liegt ein See (22). Anzeigeindex und Platz sind hier gleich
 * (`platzVon` ist die Identitaet) — die Drehung fuer Sitz 1 ist eine Zeile
 * in der Karte und kein Fall fuer diese Rechnung.
 *
 *   0  1  2  3  4
 *   5  6  7  8  9
 *  10 11 12 13 14
 *  15 16 17 18 19
 *  20 21 ~~ 23 24     20 = eigen, 22 = Wasser; Ziele 15, 21 (Rand) und 20 (eigen)
 */
const spalten = 5;
const karte: Gestenkarte = { spalten, zeilen: 5 };
const ziele = new Set([15, 20, 21]);
const gleich = (zelle: number): number => zelle;
const mitte = (zelle: number) => ({ u: (zelle % spalten) + 0.5, v: Math.floor(zelle / spalten) + 0.5 });

describe('treffer — die gewichteten Trefferflaechen', () => {
  it('trifft in der Mitte eines Ziels das Ziel selbst', () => {
    expect(treffer(karte, ziele, new Set(), false, gleich, mitte(21), 21)).toBe(21);
  });

  it('laesst ein Ziel in ein totes Feld hineinreichen', () => {
    // Tipp knapp im Wasser (22), links davon liegt das Ziel 21.
    expect(treffer(karte, ziele, new Set(), false, gleich, { u: 2.15, v: 4.5 }, 22)).toBe(21);
    // Mitten im Wasser bleibt es Wasser — dort passiert dann nichts.
    expect(treffer(karte, ziele, new Set(), false, gleich, mitte(22), 22)).toBe(22);
  });

  it('meint bei vollem Zettel nur noch belegte Felder', () => {
    // Am oberen Rand von 21 liegt 16 (kein Ziel): bleibt 21.
    expect(treffer(karte, ziele, new Set([21]), true, gleich, { u: 1.5, v: 4.12 }, 21)).toBe(21);
    // Knapp in 16 hinein, 21 belegt und alles verteilt: 21 zieht.
    expect(treffer(karte, ziele, new Set([21]), true, gleich, { u: 1.5, v: 3.85 }, 16)).toBe(21);
    // Am Rand zwischen 15 (frei) und 20 (belegt) gewinnt bei vollem Zettel 20.
    expect(treffer(karte, ziele, new Set([20]), true, gleich, { u: 0.5, v: 3.9 }, 15)).toBe(20);
  });

  it('rechnet mit der Drehung der Karte fuer Sitz 1', () => {
    // Fuer Sitz 1 ist Anzeigeindex i der Platz 24 - i: Platz 21 liegt bei 3.
    const gedreht = (zelle: number): number => 24 - zelle;
    // Knapp unter Anzeigezelle 3, in Zelle 8 (Platz 16, tot): 3 zieht.
    expect(treffer(karte, ziele, new Set(), false, gedreht, { u: 3.5, v: 1.15 }, 8)).toBe(3);
  });
});

describe('laufe — ein Wischen ueber die Karte', () => {
  it('laeuft eine Reihe entlang, jede Zelle einmal', () => {
    const betreten: number[] = [];
    laufe(20, 24, spalten, () => true, (z) => betreten.push(z));
    expect(betreten).toEqual([21, 22, 23, 24]);
  });

  it('fuellt einen Sprung ueber zwei Felder ohne Loch', () => {
    const betreten: number[] = [];
    laufe(21, 23, spalten, () => true, (z) => betreten.push(z));
    expect(betreten).toEqual([22, 23]);
  });

  it('nimmt ueber die Ecke das Zwischenfeld, das die Geste brauchen kann', () => {
    // Von 20 schraeg nach 16: Zwischenfeld 21 (rechts) oder 15 (oben). Taugt
    // nur 15, geht der Weg oben herum.
    const betreten: number[] = [];
    laufe(20, 16, spalten, (z) => z === 15, (z) => betreten.push(z));
    expect(betreten).toEqual([15, 16]);
    // Taugen beide, geht es waagerecht zuerst.
    const beide: number[] = [];
    laufe(20, 16, spalten, () => true, (z) => beide.push(z));
    expect(beide).toEqual([21, 16]);
  });

  it('fragt bei jedem Schritt neu, was taugt', () => {
    // Die Auswahl waechst waehrend des Laufens — `taugt` muss das sehen.
    const genommen = new Set<number>([20]);
    const betreten: number[] = [];
    laufe(
      20,
      12,
      spalten,
      (z) => [...genommen].some((g) => Math.abs(g - z) === 1 || Math.abs(g - z) === spalten),
      (z) => {
        genommen.add(z);
        betreten.push(z);
      },
    );
    expect(betreten).toHaveLength(4);
    expect(betreten.at(-1)).toBe(12);
  });
});

describe('zelleVon', () => {
  it('findet die Zelle unter dem Finger und nichts ausserhalb der Karte', () => {
    expect(zelleVon(karte, { u: 1.2, v: 4.9 })).toBe(21);
    expect(zelleVon(karte, { u: -0.1, v: 2 })).toBeNull();
    expect(zelleVon(karte, { u: 2, v: 5.01 })).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

/*
 * Robins Sammelwuensche vom 28.11.2026, soweit sie Rechnungen sind:
 * Reichweite beim Ziehen, Geschosse im Kampf, Grenzen beim Zoomen.
 */

import type { Kampfbericht } from '../kampfbericht';
import { reichweiteFelder } from '../zuege';
import { anfangsstandNeu, wendeAnNeu } from './abspielen';
import { FLUG_MS, geschosseIm } from './Geschosse';
import { KATALOG } from './testdaten';
import { ZOOM_MAX, begrenze } from './zoom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('Reichweite beim Ziehen', () => {
  it('zeigt bei Reichweite 1 genau die Nachbarn, ohne das eigene Feld', () => {
    // Brett 4 x 5, sechs Reihen darueber (zwei Mitte, vier Gegner).
    const felder = reichweiteFelder(4, 5, 6, 7, 1); // Reihe 1, Spalte 2
    expect(felder).toHaveLength(6);
    expect(felder).not.toContainEqual({ reihe: 1, spalte: 2 });
  });

  it('reicht von der vorderen Reihe ueber die Mitte in die Gegnerhaelfte', () => {
    const felder = reichweiteFelder(4, 5, 6, 2, 3); // vorderste Reihe, Mitte
    const oben = felder.filter((f) => f.reihe < 0);
    expect(oben.length).toBeGreaterThan(0);
    // Drei Felder geradeaus nach vorn: zwei Mittelreihen und die erste
    // Gegnerreihe — weiter nicht.
    expect(Math.min(...felder.map((f) => f.reihe))).toBe(-3);
  });
});

function bericht(ereignisse: Kampfbericht['ereignisse']): Kampfbericht {
  return {
    saat: 1,
    start: [
      { id: 0, seite: 0, einheitId: 'dorfwache', stufe: 1, platz: 40, leben: 100, hoechstesLeben: 100, mana: 0, schild: 0 },
      { id: 1, seite: 1, einheitId: 'sturmrufer', stufe: 1, platz: 5, leben: 100, hoechstesLeben: 100, mana: 0, schild: 0 },
    ],
    ereignisse,
    sieger: 0,
    grund: 'ausgeloescht',
    dauerMs: 5000,
    ueberlebende: [],
    schaden: 2,
  } as unknown as Kampfbericht;
}

describe('Geschosse', () => {
  it('fliegen nur bei Fernkaempfern und landen mit dem Treffer', () => {
    const fern = KATALOG['sturmrufer']!;
    const nah = KATALOG['dorfwache']!;
    expect(fern.reichweite).toBeGreaterThan(1);
    expect(nah.reichweite).toBe(1);
    const b = bericht([
      { art: 'treffer', zeitMs: 1000, wer: 1, ziel: 0, schaden: 5, lebenDanach: 95 },
      { art: 'treffer', zeitMs: 1000, wer: 0, ziel: 1, schaden: 5, lebenDanach: 95 },
      { art: 'treffer', zeitMs: 1000, wer: 1, ziel: 0, schaden: 5, lebenDanach: 90, quelle: 'faehigkeit' },
    ]);
    const figuren = anfangsstandNeu(b).figuren;
    // Kurz vor dem Treffer: nur der eine Fernschuss.
    const jetzt = geschosseIm(b, figuren, KATALOG, 1000 - FLUG_MS / 2, 0);
    expect(jetzt.map((g) => [g.wer, g.trifftMs])).toEqual([[1, 1000]]);
    // Nach dem Treffer ist er weg.
    expect(geschosseIm(b, figuren, KATALOG, 1000, 0)).toEqual([]);
    // Lange davor noch nicht da.
    expect(geschosseIm(b, figuren, KATALOG, 1000 - FLUG_MS - 50, 0)).toEqual([]);
  });

  it('schickt beim gewoehnlichen Heilen einen Funken, nicht bei Wachstum', () => {
    const b = bericht([
      { art: 'heilung', zeitMs: 500, wer: 1, ziel: 0, menge: 5, lebenDanach: 100 },
      { art: 'heilung', zeitMs: 500, wer: 1, ziel: 0, menge: 5, lebenDanach: 100, quelle: 'wachstum' },
    ]);
    const g = geschosseIm(b, anfangsstandNeu(b).figuren, KATALOG, 400, 0);
    expect(g.map((x) => x.art)).toEqual(['funke']);
  });

  it('laesst das Drachenfeuer vom Wirker zum Ziel fliegen und legt nichts quer aufs Ziel', () => {
    const b = bericht([{ art: 'faehigkeit', zeitMs: 600, wer: 1, faehigkeit: 'feuerstrahl', ziele: [0] }]);
    const figuren = anfangsstandNeu(b).figuren;
    const g = geschosseIm(b, figuren, KATALOG, 600, 0);
    expect(g.map((x) => [x.art, x.wer, x.ziel, x.trifftMs])).toEqual([['feuer', 1, 0, 600 + FLUG_MS]]);
    const stand = wendeAnNeu(anfangsstandNeu(b), b.ereignisse[0], 0);
    expect(stand.effekte.map((e) => [e.figur, e.name])).toEqual([[1, 'funken']]);
  });
});

describe('Zoomen', () => {
  it('nie kleiner als die ganze Arena und nie ueber ZOOM_MAX', () => {
    expect(begrenze({ skala: 0.5, x: 0, y: 0 }, 300, 500).skala).toBe(1);
    expect(begrenze({ skala: 9, x: 0, y: 0 }, 300, 500).skala).toBe(ZOOM_MAX);
  });

  it('laesst den Rand der Arena nicht ins Bild rutschen', () => {
    // Ganz herausgezoomt gibt es nichts zu schieben.
    expect(begrenze({ skala: 1, x: 80, y: -40 }, 300, 500)).toEqual({ skala: 1, x: 0, y: 0 });
    // Doppelt: auf jeder Seite ragt eine halbe Arena ueber.
    expect(begrenze({ skala: 2, x: 999, y: -999 }, 300, 500)).toEqual({ skala: 2, x: 150, y: -250 });
  });
});

describe('Stilblatt', () => {
  it('hat die Grundregeln der Bank — ohne sie steht sie als nackte Liste da', () => {
    // Am 29.11.2026 ging der ganze Block mit `.sockel` verloren (#453), und am
    // iPhone stand die Bank als 1.–8. mit riesigen Figuren (Robin, 03.12.).
    // Von der Platte gelesen (wie App.pakete.test.ts): Vitest liefert ein
    // `.module.css` auch mit `?raw` nicht als Text.
    const zeilen = readFileSync(resolve(process.cwd(), 'src/minispiele/tafelrunde/neu/neu.module.css'), 'utf8')
      .split(/\r?\n/)
      .map((z) => z.trimEnd());
    for (const regel of ['.bank {', '.bankplatz {', '.bankEinheit .feldFigur {']) {
      expect(zeilen).toContain(regel);
    }
  });
});

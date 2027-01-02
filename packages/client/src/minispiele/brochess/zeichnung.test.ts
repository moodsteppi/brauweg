// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  LEERE_ZEICHNUNG,
  farbeAus,
  istLeer,
  pfeilForm,
  schalteFeld,
  schaltePfeil,
} from './zeichnung';

const OHNE = { shift: false, strg: false, alt: false };

describe('BroChess: Pfeile und Feldmarkierungen', () => {
  it('waehlt die Farbe wie chess.com: Feld rot, Pfeil orange, Strg tauscht beide', () => {
    expect(farbeAus(OHNE, 'feld')).toBe('rot');
    expect(farbeAus(OHNE, 'pfeil')).toBe('orange');
    expect(farbeAus({ ...OHNE, strg: true }, 'feld')).toBe('orange');
    expect(farbeAus({ ...OHNE, strg: true }, 'pfeil')).toBe('rot');
    expect(farbeAus({ ...OHNE, shift: true }, 'feld')).toBe('gruen');
    expect(farbeAus({ ...OHNE, shift: true }, 'pfeil')).toBe('gruen');
    expect(farbeAus({ ...OHNE, alt: true }, 'feld')).toBe('blau');
    expect(farbeAus({ ...OHNE, alt: true }, 'pfeil')).toBe('blau');
  });

  it('markiert ein Feld, faerbt es um und nimmt es mit derselben Farbe wieder weg', () => {
    const rot = schalteFeld(LEERE_ZEICHNUNG, 'e4', 'rot');
    expect(rot.felder).toEqual({ e4: 'rot' });
    expect(schalteFeld(rot, 'e4', 'gruen').felder).toEqual({ e4: 'gruen' });
    expect(schalteFeld(rot, 'e4', 'rot').felder).toEqual({});
    // Die Ausgangszeichnung bleibt, wie sie war — React vergleicht Objekte.
    expect(LEERE_ZEICHNUNG.felder).toEqual({});
  });

  it('malt einen Pfeil, faerbt ihn um und nimmt ihn mit derselben Farbe wieder weg', () => {
    const einer = schaltePfeil(LEERE_ZEICHNUNG, 'e2', 'e4', 'orange');
    expect(einer.pfeile).toEqual([{ von: 'e2', nach: 'e4', farbe: 'orange' }]);
    expect(schaltePfeil(einer, 'e2', 'e4', 'orange').pfeile).toEqual([]);
    expect(schaltePfeil(einer, 'e2', 'e4', 'blau').pfeile).toEqual([{ von: 'e2', nach: 'e4', farbe: 'blau' }]);
    // Die Gegenrichtung ist ein eigener Pfeil.
    expect(schaltePfeil(einer, 'e4', 'e2', 'orange').pfeile).toHaveLength(2);
  });

  it('legt einen umgefaerbten Pfeil nach oben und macht aus einem Feld keinen Pfeil', () => {
    let z = schaltePfeil(LEERE_ZEICHNUNG, 'a1', 'a8', 'orange');
    z = schaltePfeil(z, 'g1', 'f3', 'orange');
    z = schaltePfeil(z, 'a1', 'a8', 'gruen');
    expect(z.pfeile.map((p) => `${p.von}${p.nach}`)).toEqual(['g1f3', 'a1a8']);
    expect(schaltePfeil(z, 'c3', 'c3', 'rot')).toBe(z);
  });

  it('erkennt eine leere Zeichnung', () => {
    expect(istLeer(LEERE_ZEICHNUNG)).toBe(true);
    expect(istLeer(schalteFeld(LEERE_ZEICHNUNG, 'a1', 'rot'))).toBe(false);
    expect(istLeer(schaltePfeil(LEERE_ZEICHNUNG, 'a1', 'a2', 'rot'))).toBe(false);
    expect(istLeer(schalteFeld(schalteFeld(LEERE_ZEICHNUNG, 'a1', 'rot'), 'a1', 'rot'))).toBe(true);
  });
});

describe('BroChess: Form eines Pfeils', () => {
  it('zieht einen geraden Pfeil vom Figurenrand bis in die Mitte des Zielfelds', () => {
    // e2 → e4 von Weiss aus: Spalte 4, von Zeile 6 nach Zeile 4 (nach oben).
    const { schaft, spitze } = pfeilForm('e2', 'e4', 'w');
    expect(schaft).toBe('M4.5,6.18 L4.5,4.9');
    expect(spitze).toBe('4.5,4.5 4.73,4.9 4.27,4.9');
  });

  it('dreht den Pfeil mit dem Brett, wenn Schwarz unten sitzt', () => {
    // Derselbe Zug zeigt fuer Schwarz nach unten und liegt in Spalte 3.
    const { schaft, spitze } = pfeilForm('e2', 'e4', 'b');
    expect(schaft).toBe('M3.5,1.82 L3.5,3.1');
    expect(spitze.startsWith('3.5,3.5 ')).toBe(true);
  });

  it('knickt beim Springersprung: erst die lange Strecke, dann die kurze', () => {
    // g1 → f3: zwei hoch, eins nach links — die Ecke liegt auf g3.
    const hoch = pfeilForm('g1', 'f3', 'w');
    expect(hoch.schaft).toBe('M6.5,7.18 L6.5,5.5 L5.9,5.5');
    expect(hoch.spitze.startsWith('5.5,5.5 ')).toBe(true);
    // b1 → d2: zwei nach rechts, eins hoch — die Ecke liegt auf d1.
    const quer = pfeilForm('b1', 'd2', 'w');
    expect(quer.schaft).toBe('M1.82,7.5 L3.5,7.5 L3.5,6.9');
  });

  it('laesst eine Schraege gerade, auch wenn sie kein Springersprung ist', () => {
    const { schaft } = pfeilForm('a1', 'h8', 'w');
    expect(schaft.split(' ')).toHaveLength(2);
  });
});

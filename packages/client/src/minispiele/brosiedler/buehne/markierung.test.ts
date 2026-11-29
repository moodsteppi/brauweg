import { describe, expect, it } from 'vitest';

import { anschlussFeld, eingangsRichtung } from './markierung';

function welt(strassen: [number, number][] = []) {
  const breite = 20;
  const hoehe = 20;
  const strasse = new Uint8Array(breite * hoehe);
  for (const [x, y] of strassen) strasse[y * breite + x] = 1;
  return { breite, hoehe, strasse };
}

describe('Anschlussfeld der Bauvorschau', () => {
  it('Eingang folgt der Drehung wie das Modell (0 = +Z, 1 = +X)', () => {
    expect(eingangsRichtung(0)).toEqual([0, 1]);
    expect(eingangsRichtung(1)).toEqual([1, 0]);
    expect(eingangsRichtung(2)).toEqual([0, -1]);
    expect(eingangsRichtung(3)).toEqual([-1, 0]);
    expect(eingangsRichtung(5)).toEqual([1, 0]);
  });

  it('ohne Straße: das Feld vor dem Eingang, Pfeil zum Gebäude, nicht verbunden', () => {
    const a = anschlussFeld(welt(), { x: 5, y: 5, groesse: 2, drehung: 0 });
    expect(a).toEqual({ feld: [5, 7], richtung: [0, -1], strasse: false });
    const b = anschlussFeld(welt(), { x: 5, y: 5, groesse: 3, drehung: 1 });
    expect(b).toEqual({ feld: [8, 6], richtung: [-1, 0], strasse: false });
  });

  it('nimmt eine Straße am Rand, am liebsten die dem Eingang nächste', () => {
    // Straßen links und hinten; der Eingang zeigt nach +Z (vorn): die linke liegt näher.
    const a = anschlussFeld(welt([[4, 6], [5, 4]]), { x: 5, y: 5, groesse: 2, drehung: 0 });
    expect(a).toEqual({ feld: [4, 6], richtung: [1, 0], strasse: true });
    // Ecken zählen nicht (der Kern verbindet nur über die Kanten).
    const b = anschlussFeld(welt([[4, 4]]), { x: 5, y: 5, groesse: 2, drehung: 0 });
    expect(b?.strasse).toBe(false);
  });

  it('am Kartenrand ohne Feld davor: kein Zeichen', () => {
    expect(anschlussFeld(welt(), { x: 0, y: 18, groesse: 2, drehung: 0 })).toBeNull();
  });
});

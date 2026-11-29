import { describe, expect, it } from 'vitest';

import { bauplatzFrei, leseStarteinstellungen, leseZahl } from './vorfuehrungslogik';
import { BODEN, type WeltDaten } from './welt';

function flacheWelt(b = 16, h = 16, wert = 0.4): WeltDaten {
  return {
    breite: b,
    hoehe: h,
    hoehen: new Float32Array((b + 1) * (h + 1)).fill(wert),
    boden: new Uint8Array(b * h).fill(BODEN.wiese),
    baum: new Uint8Array(b * h),
    strasse: new Uint8Array(b * h),
    version: 1,
    gebaeude: [],
    schiffe: [],
  };
}

describe('Bauplatz', () => {
  it('nimmt eine freie, ebene Fläche', () => {
    expect(bauplatzFrei(flacheWelt(), 4, 4, 3)).toBe(true);
    expect(bauplatzFrei(flacheWelt(), 13, 13, 3)).toBe(true);
  });

  it('lehnt Überstand an jedem Rand ab, statt in die nächste Zeile zu rutschen', () => {
    const w = flacheWelt();
    expect(bauplatzFrei(w, 14, 4, 3)).toBe(false);
    expect(bauplatzFrei(w, 4, 14, 3)).toBe(false);
    expect(bauplatzFrei(w, -1, 4, 2)).toBe(false);
    expect(bauplatzFrei(w, 4, -1, 2)).toBe(false);
  });

  it('findet eine schiefe Ecke, die nicht auf der Diagonale liegt', () => {
    const w = flacheWelt();
    // Ecke rechts oben der Fläche 4..5 × 4..5 (Ecken 4..6): (6, 4). Die Diagonale (4,4)–(6,6) bleibt gleich.
    w.hoehen[4 * 17 + 6] = 0.8;
    expect(bauplatzFrei(w, 4, 4, 2)).toBe(false);
  });

  it('prüft auch die Außenkante der Grundfläche', () => {
    const w = flacheWelt();
    w.hoehen[6 * 17 + 5] = 0.6; // unterer Rand der Fläche 4..5 × 4..5
    expect(bauplatzFrei(w, 4, 4, 2)).toBe(false);
  });

  it('lehnt Wasser, Straße, Baum und Gebäude ab', () => {
    const w = flacheWelt();
    w.boden[5 * 16 + 5] = BODEN.wasser;
    expect(bauplatzFrei(w, 4, 4, 2)).toBe(false);
    const s = flacheWelt();
    s.strasse[4 * 16 + 4] = 1;
    expect(bauplatzFrei(s, 4, 4, 2)).toBe(false);
    const b = flacheWelt();
    b.baum[4 * 16 + 5] = 1;
    expect(bauplatzFrei(b, 4, 4, 2)).toBe(false);
    const g = flacheWelt();
    g.gebaeude.push({ id: 1, art: 'kontor', x: 5, y: 5, groesse: 3, drehung: 0, bau: 1, aktiv: false, besitzer: 0 });
    expect(bauplatzFrei(g, 4, 4, 2)).toBe(false);
    expect(bauplatzFrei(g, 1, 1, 2)).toBe(true);
  });
});

describe('Einstellungen aus der Adresse', () => {
  const welt = { breite: 256, hoehe: 256 };
  const lies = (werte: Record<string, string>) => leseStarteinstellungen((n) => werte[n] ?? null, welt, [100, 120]);

  it('lässt 0 zu und lehnt Unendlich, Leeres und Unsinn ab', () => {
    expect(leseZahl('0', 0, 1)).toBe(0);
    expect(leseZahl('Infinity', -10, 10)).toBeNull();
    expect(leseZahl('', 0, 1)).toBeNull();
    expect(leseZahl('abc', 0, 1)).toBeNull();
    expect(leseZahl(null, 0, 1)).toBeNull();
    expect(leseZahl('1.5', 0, 1)).toBeNull();
  });

  it('fällt bei unbekannter Stufe und unbekanntem Wetter auf die Vorgabe zurück', () => {
    const e = lies({ stufe: 'foo', wetter: 'schnee' });
    expect(e.stufe).toBe('auto');
    expect(e.wetter).toBe('klar');
    expect(lies({ stufe: 'mittel', wetter: 'regen' })).toMatchObject({ stufe: 'mittel', wetter: 'regen' });
  });

  it('nimmt Mitternacht und Drehung 0 ernst', () => {
    const e = lies({ zeit: '0', dreh: '0' });
    expect(e.tageszeit).toBe(0);
    expect(e.blick.dreh).toBe(0);
  });

  it('gibt der Kamera nur endliche Werte im Bereich', () => {
    const e = lies({ dreh: 'Infinity', abstand: '-5', x: '9999', z: 'NaN', zeit: '7' });
    for (const v of [e.tageszeit, e.blick.x, e.blick.z, e.blick.dreh, e.blick.abstand]) expect(Number.isFinite(v)).toBe(true);
    expect(e.blick).toEqual({ x: 102, z: 128, dreh: 0.55, abstand: 30 });
    expect(e.tageszeit).toBe(0.4);
  });
});

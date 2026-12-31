/** Was über dem Bild steht, während das Alien horcht: erst die Vorwarnung, dann der Befehl, danach, ob es gut ging. */
import { wellenankunft } from '@brauweg/schuhkarton-kern/jagd/horchen';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { TIEFE } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { HORCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { bildsicht, frischeSicht, ich, insKarton, stelle } from '../proben/spielbilder';
import { horchlage, VORHER } from './horchwarnung';

/** Frei im Wohnzimmer, nicht mehr im Schuhkarton. */
function draussen(): Sicht { const s = frischeSicht('mensch'); stelle(s, { x: 12, y: 0, z: 34 }); return s; }
/** Gerade gedrückt, 30 m weit weg. */
function gehorcht(s: Sicht = draussen()): { s: Sicht; an: number; art: (zeit: number) => string | undefined } {
  s.zeit = 60;
  s.alien.horcht = { x: ich(s).x + 30, z: ich(s).z, seit: 60 + HORCHEN.anlauf };
  return { s, an: wellenankunft(s.alien.horcht, ich(s)), art: (zeit) => { s.zeit = zeit; return horchlage(s, ich(s), [])?.art; } };
}

describe('Horchwarnung', () => {
  it('vom Knopfdruck an sieht man sie kommen, kurz vorher heißt es stehen bleiben, und danach, dass es gut ging', () => {
    const { an, art } = gehorcht(), durch = an + HORCHEN.nachsicht;
    expect([60, an - VORHER - 0.05].map(art)).toEqual(['gleich', 'gleich']);
    expect([an - VORHER + 0.05, an, durch - 0.01].map(art)).toEqual(['jetzt', 'jetzt', 'jetzt']);
    expect([durch + 0.01, durch + 0.5, durch + 2].map(art)).toEqual([undefined, 'gut', undefined]);
    // Wer direkt danebensteht, liest den Befehl sofort und hat noch Zeit zum Anhalten: Die kleine Welle läuft vorweg.
    expect(HORCHEN.anlauf + HORCHEN.nachsicht).toBeGreaterThan(0.7);
  });
  it('wer sich rührt, sieht, dass er zu hören ist; wer steht, dass es so gut ist', () => {
    const { s, an } = gehorcht(); s.zeit = an;
    expect(horchlage(s, { ...ich(s), tempo: 0 }, [])!.laut).toBe(false);
    expect(horchlage(s, { ...ich(s), tempo: 4 }, [])!.laut).toBe(true);
    expect(horchlage(s, { ...ich(s), tempo: 0, amBoden: false }, [])!.laut).toBe(true);
  });
  it('wurde man gehört, steht danach nicht, dass es gut ging', () => {
    const { s, an } = gehorcht(); s.zeit = an + HORCHEN.nachsicht + 0.5;
    expect(horchlage(s, ich(s), [{ mensch: ich(s).id, x: 1, z: 1, um: an }])).toBeNull();
  });
  it('wer an einem Schloss arbeitet, ist auch ganz still zu hören und soll sofort abbrechen', () => {
    const { s, an } = gehorcht(bildsicht('schloss')), da = { ...ich(s), tempo: 0, amBoden: true, zustand: 'knackt' as const };
    for (const zeit of [60, an - VORHER - 0.05, an]) { s.zeit = zeit; expect(horchlage(s, da, [])).toMatchObject({ art: 'finger', laut: true }); }
    expect(horchlage(s, { ...da, zustand: 'steht' }, [])).toMatchObject({ art: 'jetzt', laut: false });
  });
  it('im Versteck ist man sicher, unter der Erde nie', () => {
    const versteckt = gehorcht(); ich(versteckt.s).geheim = { verdeckt: true, gedeckt: false }; expect(versteckt.art(versteckt.an)).toBe('sicher');
    const unten = gehorcht(); ich(unten.s).y = -TIEFE; ich(unten.s).geheim = { verdeckt: true, gedeckt: false };
    expect(unten.art(unten.an)).toBe('unten'); expect(unten.art(unten.an + 0.7)).toBeUndefined();
  });
  it('in den Rohren hilft Stillstehen wie im Zimmer, auch wenn einen dort niemand sieht; nur ist schon der leiseste Schritt zu laut', () => {
    for (const x of [14, -0.6]) {
      const { s, an, art } = gehorcht((() => { const da = draussen(); stelle(da, { x, y: ROHREBENE, z: 23 }); ich(da).geheim = { verdeckt: true, gedeckt: false }; return da; })());
      expect([60, an, an + HORCHEN.nachsicht + 0.5].map(art), `bei ${x}`).toEqual(['gleich', 'jetzt', 'gut']);
      s.zeit = an;
      expect([0, 0.6, 4].map((tempo) => horchlage(s, { ...ich(s), tempo }, [])!.laut), `bei ${x}`).toEqual([false, true, true]);
    }
  });
  it('im Garten hilft Stehenbleiben erst wieder, wenn einen dort etwas deckt', () => {
    const garten = frischeSicht('mensch'); stelle(garten, { x: 43.6, y: 0, z: -9 }); ich(garten).geheim = { verdeckt: false, gedeckt: true };
    const { an, art } = gehorcht(garten); expect(art(an)).toBe('jetzt');
  });
  it('im Schuhkarton, in der Hand und im offenen Garten hilft Stehenbleiben nichts: Dann steht nichts da', () => {
    const karton = draussen(); insKarton(karton, 0); expect(gehorcht(karton).art(60.5)).toBeUndefined();
    const garten = frischeSicht('mensch'); stelle(garten, { x: 30, y: 0, z: -4 }); expect(gehorcht(garten).art(60.5)).toBeUndefined();
    expect(gehorcht(bildsicht('hand')).art(60.5)).toBeUndefined();
  });
});

import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { EreignisInhalt, EreignisSicht, MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';
import { Bildtakt, SPAETESTENS, wartetAufsBild } from './bildtakt';

const ort = { x: 1, y: 0, z: 1 }, mit = (e: EreignisInhalt): EreignisSicht => ({ ...e, um: 1 });
const mensch = { rolle: 'mensch', ich: 1 as MenschId } as const, alien = { rolle: 'alien', ich: null } as const;
const durch = (art: string): number => DURCHGAENGE.find((d) => d.art === art)!.nr;

describe('Wer aufs Bild wartet', () => {
  it('die Hand sieht ein Mensch ein Zehntel später, das Alien seine eigene sofort', () => {
    for (const e of [{ art: 'schlag', dinge: [], ...ort }, { art: 'dingHoch', ding: 0, ...ort }, { art: 'fehlgriff', ranken: false, ...ort }, { art: 'gegriffen', mensch: 1, ...ort }] as const) {
      expect([wartetAufsBild(mit(e as EreignisInhalt), mensch), wartetAufsBild(mit(e as EreignisInhalt), alien)], e.art).toEqual([true, false]);
    }
  });
  it('was die eigene Figur tut, steht schon im Bild; was der Server führt und was andere tun, noch nicht', () => {
    const sprung = (wer: MenschId) => mit({ art: 'sprung', mensch: wer, ...ort }), gang = (art: string, gelaufen: boolean) => mit({ art: 'durchgang', mensch: 1, durchgang: durch(art), rueck: false, ...(gelaufen ? { gelaufen } : {}), ...ort });
    expect([wartetAufsBild(sprung(1), mensch), wartetAufsBild(sprung(2), mensch), wartetAufsBild(sprung(1), alien)]).toEqual([false, true, true]);
    // Wo er selbst hineinlief, lief das Gerät schon voraus; wer im Tunnel „Hoch“ drückt, den bringt erst der Server hinauf.
    expect([wartetAufsBild(gang('rohrloch', true), mensch), wartetAufsBild(gang('klappe', true), mensch), wartetAufsBild(gang('brett', false), mensch), wartetAufsBild(gang('klappe', true), alien)]).toEqual([false, false, true, true]);
  });
  it('keine Warnung und kein Signal wartet', () => {
    for (const e of [{ art: 'griffAnlauf', dauer: 0.5, ...ort }, { art: 'schlagAnlauf', dauer: 0.5, ...ort }, { art: 'endspurt' }, { art: 'schluessel', mensch: 2, kasten: 0, fehlen: 1, ...ort }] as const) {
      expect(wartetAufsBild(mit(e as EreignisInhalt), mensch), e.art).toBe(false);
    }
  });
});

describe('Warteschlange', () => {
  it('gibt in der Reihenfolge heraus, sobald das Bild so weit ist, und jedes nur einmal', () => {
    const da: string[] = [], t = new Bildtakt<string>((w) => da.push(w));
    t.nimm(1, 'a'); t.nimm(1.05, 'b'); t.nimm(1.02, 'c');
    t.bild(0.99); expect(da).toEqual([]);
    t.bild(1.03); expect(da).toEqual(['a', 'c']);
    t.bild(2); t.bild(3); expect(da).toEqual(['a', 'c', 'b']);
  });
  it('wartet ohne Bild nicht ewig, und eine neue Runde fängt leer an', () => {
    const da: string[] = [], t = new Bildtakt<string>((w) => da.push(w));
    t.nimm(1, 'a');
    t.spaetestens(1 + SPAETESTENS - 0.01); expect(da).toEqual([]);
    t.spaetestens(1 + SPAETESTENS); expect(da).toEqual(['a']);
    t.nimm(5, 'b'); t.leeren(); t.bild(9); expect(da).toEqual(['a']);
    expect(t.offen).toBe(0);
  });
});

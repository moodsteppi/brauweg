/** Die drei Aufgaben am Terrarium, bedient wie ein Mensch: Finger, Tasten, und aufhören geht immer. */
import { neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import type { KnackZug, TerrariumArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { TERRARIUMSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { zufallAus } from '@brauweg/schuhkarton-kern/zufall';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import type { Knackstelle } from '../knackspiel/knackbuch';
import { Terrariumspiel } from './Terrariumspiel';

let gesendet: KnackZug[], jetzt: number, bild: Map<number, FrameRequestCallback>, ab: ReturnType<typeof vi.fn>, nr: number;
function warte(sekunden: number): void {
  for (let i = Math.max(1, Math.round(sekunden * 60)); i > 0; i--) act(() => { jetzt += 1 / 60; const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); });
}
function zeige(art: TerrariumArt, horcht = false): HTMLElement {
  const stelle: Knackstelle = { knack: { ziel: { art: 'terrarium', nr: 0 }, aufgabe: neueKnackaufgabe(art, zufallAus(3), jetzt), nr: 0, gesperrtBis: 0 }, riegel: 3, auf: TERRARIUMSPIELE.indexOf(art), fortschritt: 0 } as Knackstelle;
  render(<Terrariumspiel stelle={stelle} zeit={() => jetzt} schicke={(z) => { gesendet.push(structuredClone(z)); return ++nr; }} onAbbrechen={ab} horcht={horcht} />);
  warte(0.8);
  return document.querySelector('.skt')!;
}
beforeEach(() => {
  gesendet = []; jetzt = 10; nr = 0; ab = vi.fn(); bild = new Map(); setzeSprachwahl('de');
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { bild.set(++n, f); return n; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { bild.delete(id); });
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} });
  vi.spyOn(performance, 'now').mockImplementation(() => jetzt * 1000);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 844, 390));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe.each(TERRARIUMSPIELE)('%s', (art) => {
  it('sagt in beiden Sprachen kurz, was zu tun ist, und wie viele Riegel schon auf sind', () => {
    for (const sprache of ['de', 'en'] as const) {
      setzeSprachwahl(sprache);
      const f = zeige(art), satz = screen.getByRole('status').textContent!;
      expect(satz).toMatch(/\S+ \S+/); expect(satz).not.toContain('schuhkarton.'); expect(satz.split(' ').length).toBeLessThanOrEqual(5);
      expect(f.querySelectorAll('.skm-punkte > i')).toHaveLength(3); expect(f.querySelectorAll('.skm-punkte > i[data-an]')).toHaveLength(TERRARIUMSPIELE.indexOf(art));
      cleanup();
    }
  });
  it('mit Q und mit dem Knopf hört man auf; kommt eine Schallwelle, ruft der Knopf', () => {
    zeige(art, true);
    const knopf = screen.getByRole('button');
    expect(knopf.dataset.ruft).toBeDefined();
    fireEvent.keyDown(document.body, { code: 'KeyQ' }); expect(ab).toHaveBeenCalledOnce();
    fireEvent.pointerDown(knopf, { pointerId: 1, button: 0 }); fireEvent.click(knopf);
    expect(ab.mock.calls.length).toBeGreaterThan(1);
  });
});

it('wer den Riegelstift gegen die Wand reißt, macht Lärm: Das Feld sperrt kurz, und danach geht es weiter', () => {
  const f = zeige('haken');
  expect(f.dataset.gesperrt).toBeUndefined();
  fireEvent.keyDown(document.body, { code: 'ArrowUp' });
  for (let t = 0; t < 2.5 && f.dataset.gesperrt === undefined; t += 0.1) warte(0.1);
  fireEvent.keyUp(document.body, { code: 'ArrowUp' });
  expect(gesendet.some((z) => z.spiel === 'haken')).toBe(true);
  expect(f.dataset.gesperrt).toBeDefined();
  expect(screen.getByRole('status').textContent).toBe('Das hat geklirrt! Mach weiter.');
  warte(2);
  expect(f.dataset.gesperrt).toBeUndefined();
});

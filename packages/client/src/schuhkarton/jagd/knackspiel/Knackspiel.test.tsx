/** Die Karte, bedient wie ein Mensch: mit Tasten, mit dem Finger, und weglaufen muss immer gehen. */
import type { KnackZug, Knackaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { AUFGABEN } from '../proben/spielbilder';
import { Knackspiel } from './Knackspiel';
import type { Knackstelle } from './knackbuch';

let gesendet: KnackZug[], jetzt: number, nr: number, weg: ReturnType<typeof vi.fn>;
const stelle = (aufgabe: Knackaufgabe): Knackstelle => ({ knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe, nr, gesperrtBis: 0 }, riegel: 3, auf: 1, fortschritt: 0 });
function zeige(aufgabe: Knackaufgabe) {
  const karte = (a: Knackaufgabe) => <Knackspiel stelle={stelle(a)} zeit={() => jetzt} schicke={(z) => { gesendet.push(z); return nr + gesendet.length; }} onWeg={weg} />;
  const { rerender } = render(karte(aufgabe));
  jetzt += 1;
  return { neu: (a: Knackaufgabe) => rerender(karte(a)) };
}
const karte = (): HTMLElement => document.querySelector('.skk')!;
const taste = (code: string, mehr = {}): boolean => fireEvent.keyDown(document.body, { code, ...mehr });
const finger = (art: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y = 300): void => { fireEvent[art](karte(), { pointerId: 7, pointerType: 'touch', button: 0, clientX: x, clientY: y }); };

beforeEach(() => { gesendet = []; jetzt = 10; nr = 0; weg = vi.fn(); setzeSprachwahl('de'); });
afterEach(cleanup);

describe('Tasten', () => {
  it('Pfeile der Reihe nach; keine davon lässt die Figur loslaufen', () => {
    const laeuft = vi.fn();
    window.addEventListener('keydown', laeuft);
    zeige({ ...AUFGABEN.pfeile, folge: [...AUFGABEN.pfeile.folge], stelle: 0 });
    for (const c of ['ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowRight']) { expect(taste(c)).toBe(false); jetzt += 0.1; }
    expect(gesendet.map((z) => 'richtung' in z && z.richtung)).toEqual(['links', 'hoch', 'hoch', 'rechts']);
    expect(document.querySelectorAll('[data-stand=fertig]')).toHaveLength(4);
    expect(laeuft).not.toHaveBeenCalled();
    taste('KeyW'); expect(laeuft).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', laeuft);
  });
  it('Hebel mit links und rechts, Festhalten zählt einmal', () => {
    zeige({ art: 'hebel', dran: null });
    taste('ArrowLeft'); taste('ArrowLeft', { repeat: true }); taste('ArrowRight');
    expect(gesendet).toEqual([{ spiel: 'hebel', seite: 'links' }, { spiel: 'hebel', seite: 'rechts' }]);
  });
  it('Schloss mit der Leertaste oder E, mit der Zeit, die auf dem Schirm stand', () => {
    zeige({ ...AUFGABEN.schloss });
    taste('Space');
    expect(gesendet).toEqual([{ spiel: 'schloss', um: 11 }]);
  });
});

describe('Finger', () => {
  it('die ganze Karte ist der Knopf fürs Schloss', () => {
    zeige({ ...AUFGABEN.schloss });
    finger('pointerDown', 200); finger('pointerUp', 200);
    expect(gesendet).toHaveLength(1);
  });
  it('beim Hebel zählen die Knöpfe, nicht die Karte', () => {
    zeige({ art: 'hebel', dran: null });
    finger('pointerDown', 200);
    expect(gesendet).toEqual([]);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Links' }), { button: 0, pointerId: 8 });
    expect(gesendet).toEqual([{ spiel: 'hebel', seite: 'links' }]);
  });
  it('wer zieht, läuft weg: Der Finger geht an die Spielfläche, von dort, wo er aufgesetzt hat', () => {
    zeige({ art: 'hebel', dran: null });
    finger('pointerDown', 200); finger('pointerMove', 230);
    expect(weg).not.toHaveBeenCalled();
    finger('pointerMove', 250); finger('pointerMove', 280);
    expect(weg).toHaveBeenCalledTimes(1);
    expect(weg.mock.calls[0]![1]).toEqual({ x: 200, y: 300 });
  });
});

describe('Rückmeldung', () => {
  it('daneben: Die Karte sagt es, und danach geht es weiter', () => {
    zeige({ art: 'hebel', dran: 'links' });
    screen.getByText('Links, rechts, links, rechts!');
    taste('ArrowRight');
    expect(karte().hasAttribute('data-gesperrt')).toBe(true);
    screen.getByText('Daneben! Das war laut.');
  });
  it('drei Schlösser, eines ist schon auf', () => {
    zeige({ art: 'hebel', dran: 'links' });
    expect(document.querySelectorAll('.skk-riegel svg')).toHaveLength(3);
    expect(document.querySelectorAll('.skk-riegel svg[data-auf]')).toHaveLength(1);
  });
});

/** Während der eigenen Flucht bleibt die Anzeige still: nur der Knopf, der den Film überspringt. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { bildsicht } from '../proben/spielbilder';
import { Anzeige } from './Anzeige';
import { STILLE } from './hinweis';
import type { Spielquelle } from './lage';

let weggedrueckt: number, filmt: boolean;
/** Entkommen; `filmt`: Der Fluchtfilm läuft. */
function zeige(): void {
  const sicht = bildsicht('frei'), quelle: Spielquelle = { sicht: () => sicht, blick: () => ({ gier: 0, uebersicht: false, zuschauer: { art: 'haus', ziel: null, filmt }, hinein: false }), gehoert: () => STILLE, imBild: () => null, zug: () => null, gerappelt: () => null };
  render(<Anzeige quelle={quelle} verbunden tu={() => undefined} springen={() => undefined} onZiehen={() => undefined} onGreifen={() => undefined} onSchlag={() => undefined} onHorchen={() => undefined} onReparieren={() => undefined} onUebersicht={() => undefined} onZuschauen={() => undefined} onFilmweg={() => { weggedrueckt++; }} onVerlassen={() => undefined} />);
}
const stand = (): Element | null => document.querySelector('.skj-stand'), zeile = (): Element | null => document.querySelector('.skj-zeile');

beforeEach(() => { weggedrueckt = 0; filmt = true; localStorage.clear(); setzeSprachwahl('de'); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Der Film der eigenen Flucht', () => {
  it('lässt sich mit dem Knopf und mit der Taste überspringen', () => {
    zeige();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Überspringen/ }), { button: 0, pointerId: 1 });
    expect(weggedrueckt).toBe(1);
    fireEvent.keyDown(window, { code: 'Enter' });
    expect(weggedrueckt).toBe(2);
  });
  it('auf Englisch heißt der Knopf Skip', () => { setzeSprachwahl('en'); zeige(); expect(screen.getByRole('button', { name: /Skip/ })).toBeTruthy(); });
  it('Uhr, Schlüssel und Taschen sind solange weg, im Menü und danach sind sie da', () => {
    zeige();
    expect(stand()).toBeNull(); expect(zeile()).toBeNull();
    fireEvent.keyDown(window, { code: 'Escape' });
    expect(stand()).not.toBeNull(); expect(zeile()).not.toBeNull();
    cleanup();
    filmt = false; zeige();
    expect(stand()).not.toBeNull(); expect(zeile()).not.toBeNull();
    expect(screen.queryByRole('button', { name: /Überspringen/ })).toBeNull();
  });
});

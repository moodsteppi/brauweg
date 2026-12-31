/** Seiten und Fenster ohne Finger: Steuerkreuz und Pfeile wandern, A drückt, B geht zurück. In der Runde hört das niemand. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { vergissGeraet } from './geraet';
import { verbindeGeraete } from './geraete';
import { Probepad } from './padprobe';
import type { Padknopf } from './padwerte';

let bild: FrameRequestCallback[] = [], jetzt = 0, pad: Probepad, weg: () => void, ab: () => void;
const weiter = (n = 1): void => { for (let i = 0; i < n; i++) act(() => { jetzt += 16; const alle = bild; bild = []; for (const f of alle) f(jetzt); }); };
const druecke = (k: Padknopf): void => { pad.knopf(k); weiter(2); pad.knopf(k, false); weiter(2); };
const hier = (): string => document.activeElement?.textContent ?? '';
/** Untereinander, jeder Knopf 40 hoch; `data-x` rückt ihn nach rechts. */
beforeEach(() => {
  bild = []; jetzt = 1000; vergissGeraet();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => bild.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { bild = []; });
  vi.spyOn(performance, 'now').mockImplementation(() => jetzt);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const alle = [...document.querySelectorAll('button, input')], n = alle.indexOf(this);
    return new DOMRect(Number(this.getAttribute('data-x') ?? 0) * 200, (n < 0 ? 0 : Number(this.getAttribute('data-y') ?? n)) * 50, 180, 40);
  });
  pad = new Probepad(); ab = pad.steck(); weg = verbindeGeraete();
});
afterEach(() => { weg(); ab(); cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vergissGeraet(); document.documentElement.classList.remove('pad-nav'); });

describe('Auf einer Seite', () => {
  it('mit dem ersten Knopf steht der Rahmen auf dem Hauptknopf, von dort geht es weiter, A drückt', () => {
    const [eins, zwei] = [vi.fn(), vi.fn()];
    render(<main><button type="button" onClick={eins}>oben</button><button type="button" data-pad-haupt onClick={zwei}>Sofort</button><button type="button">unten</button></main>);
    weiter(2); druecke('runter');
    expect([hier(), document.documentElement.classList.contains('pad-nav')]).toEqual(['Sofort', true]);
    druecke('ja'); expect(zwei).toHaveBeenCalledTimes(1);
    druecke('hoch'); expect(hier()).toBe('oben');
    druecke('ja'); expect(eins).toHaveBeenCalledTimes(1);
  });
  it('B drückt den Weg zurück; führt er aus dem Raum, wählt es ihn nur aus', () => {
    const zurueck = vi.fn();
    const { rerender } = render(<main><button type="button">a</button><button type="button" data-pad-zurueck onClick={zurueck}>zurück</button></main>);
    weiter(2); druecke('runter'); druecke('nein');
    expect(zurueck).toHaveBeenCalledTimes(1);
    rerender(<main><button type="button">a</button><button type="button" data-pad-zurueck="waehlen" onClick={zurueck}>Verlassen</button></main>);
    druecke('nein');
    expect([zurueck.mock.calls.length, hier()]).toEqual([1, 'Verlassen']);
  });
  it('die Pfeiltasten wandern genauso; im Textfeld gehören links und rechts dem Text', () => {
    render(<main><button type="button">a</button><input aria-label="Code" /><button type="button">c</button></main>);
    fireEvent.keyDown(window, { code: 'ArrowDown' }); fireEvent.keyDown(document.activeElement!, { code: 'ArrowDown' });
    const feld = screen.getByLabelText('Code');
    expect(document.activeElement).toBe(feld);
    expect(fireEvent.keyDown(feld, { code: 'ArrowRight' })).toBe(true);
    fireEvent.keyDown(feld, { code: 'ArrowDown' });
    expect(hier()).toBe('c');
  });
  it('auf der hineingezoomten Karte gehören die Pfeile der Karte, daneben wieder den Knöpfen', () => {
    render(<main><div data-pfeile data-testid="karte"><button type="button">Zeichen</button></div><button type="button">Fertig</button></main>);
    const [zeichen, fertig] = screen.getAllByRole('button') as [HTMLElement, HTMLElement];
    for (const wo of [document.body, screen.getByTestId('karte'), zeichen]) expect(fireEvent.keyDown(wo, { code: 'ArrowDown' })).toBe(true);
    fertig.focus();
    expect(fireEvent.keyDown(fertig, { code: 'ArrowUp' })).toBe(false);
    expect(hier()).toBe('Zeichen');
  });
});

describe('In der Runde', () => {
  const Runde = ({ menue = false, auf = () => undefined }: { menue?: boolean; auf?: () => void }) => (
    <div className="sk-spiel"><button type="button">Greifen</button>
      {menue && <div role="dialog" className="skj-menue"><input type="range" aria-label="Musik" min={0} max={10} defaultValue={5} /><button type="button" data-pad-haupt onClick={auf}>Weiterspielen</button></div>}
    </div>
  );
  it('wandert nichts, bis ein Fenster offen ist; Start und A schließen es', () => {
    const auf = vi.fn(), { rerender } = render(<Runde />);
    weiter(2); druecke('runter');
    expect(document.activeElement).toBe(document.body);
    expect(fireEvent.keyDown(window, { code: 'ArrowUp' })).toBe(true);
    rerender(<Runde menue auf={auf} />);
    weiter(3);
    expect(hier()).toBe('Weiterspielen');
    druecke('ja'); druecke('start');
    expect(auf).toHaveBeenCalledTimes(2);
  });
  it('auf einem Regler verstellen links und rechts den Wert', () => {
    render(<Runde menue />);
    weiter(2); druecke('hoch'); druecke('hoch');
    const regler = screen.getByLabelText<HTMLInputElement>('Musik');
    expect(document.activeElement).toBe(regler);
    druecke('nachRechts'); druecke('nachRechts'); druecke('nachLinks');
    expect(regler.value).toBe('6');
  });
  it('die Übung ist als Ganzes ein Fenster, aber darin läuft ein Spiel', () => {
    render(<div role="dialog" className="skj-uebung"><div className="sk-spiel"><button type="button">Springen</button></div></div>);
    weiter(2); druecke('runter');
    expect(document.activeElement).toBe(document.body);
  });
});

/** Die Nähte der Spielfläche gegen eine echte Runde: Geistbild und Server bekommen denselben Ort, die Pflicht öffnet das Minispiel. */
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jagd = vi.hoisted(() => ({ start: vi.fn(), entsorgen: vi.fn(), geist: vi.fn() }));
// jsdom hat keine Grafikkarte. Was Szene, Klang und Eingabe tun, prüfen ihre eigenen Tests.
vi.mock('./anschluss', () => ({ starteJagd: jagd.start }));

import { Spielablauf } from './spielablauf';
import { Spielflaeche } from './Spielflaeche';

let runde: Runde, ablauf: Spielablauf, getan: Aktion[], rolle: Rolle;
const post = (): void => ablauf.empfange(JSON.parse(JSON.stringify(runde.sichtFuer(rolle === 'alien' ? 0 : 1))) as Sicht, runde.welt.zeit);
/** Ein Takt der Runde, danach ein Blick der Oberfläche. */
const weiter = (): void => act(() => { runde.schritt(); post(); vi.advanceTimersByTime(60); });
function zeige(r: Rolle, stelle: () => void = () => undefined): void {
  rolle = r;
  stelle();
  post();
  render(<Spielflaeche rolle={r} verbunden ablauf={ablauf} tu={(a) => getan.push(a)} onVerlassen={() => undefined} />);
  act(() => { vi.advanceTimersByTime(60); });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  getan = [];
  ablauf = new Spielablauf((a) => getan.push(a));
  runde = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  jagd.entsorgen.mockReset(); jagd.geist.mockReset();
  jagd.start.mockReset().mockImplementation(() => ({ szene: { kameraMensch: { blickgier: 0 }, geist: jagd.geist, aufSchirm: () => null }, entsorgen: jagd.entsorgen }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Bauen', () => {
  const mitFeder = (x: number, z: number) => (): void => {
    Object.assign(runde.welt.menschen[0]!, neueLauffigur({ x, y: 0, z }, Math.PI));
    runde.welt.menschen[0]!.tasche = ['feder', 'klebeband'];
  };
  const waehleFeder = (): void => {
    fireEvent.keyDown(window, { code: 'KeyB' });
    act(() => { vi.advanceTimersByTime(60); });
    fireEvent.click(screen.getByRole('button', { name: /Sprungfeder/ }));
    act(() => { vi.advanceTimersByTime(60); });
  };

  it('schickt dem Server genau den Ort, an dem das Geistbild steht', () => {
    zeige('mensch', mitFeder(9, 7.5));
    waehleFeder();
    const zuletzt = jagd.geist.mock.calls.at(-1)![0] as { art: string; ort: object; passt: boolean };
    expect(zuletzt).toMatchObject({ art: 'sprungfeder', passt: true });
    fireEvent.keyDown(window, { code: 'KeyE' });
    act(() => { vi.advanceTimersByTime(60); });
    expect(getan.filter((a) => a.art === 'bauen')).toEqual([{ art: 'bauen', bauwerk: 'sprungfeder', ort: zuletzt.ort }]);
    expect(jagd.geist).toHaveBeenLastCalledWith(null);
    // Und der Server nimmt ihn an.
    runde.handeln(1, getan.find((a) => a.art === 'bauen')!);
    runde.schritt();
    expect(runde.welt.baustellen).toHaveLength(1);
  });
});

describe('Das Alien muss weg', () => {
  const buehne = (): Element | null => document.querySelector('.skm-finger');

  it('öffnet das Minispiel mit der Pflicht und räumt es danach weg', () => {
    zeige('alien');
    expect(buehne()).toBeNull();
    act(() => { while (runde.welt.alien.pflicht?.stufe !== 'weg') runde.schritt(); });
    weiter();
    expect(buehne()).not.toBeNull();
    act(() => { while (runde.welt.alien.pflicht) runde.schritt(); });
    weiter();
    expect(buehne()).toBeNull();
    // Beim Verlassen hört die Spielfläche auf zuzuhören.
    cleanup();
    expect(ablauf.beiSicht).toBeNull();
  });

  it('zeigt dem Menschen nie ein Minispiel', () => {
    zeige('mensch');
    act(() => { while (runde.welt.alien.pflicht?.stufe !== 'weg') runde.schritt(); });
    weiter();
    expect(buehne()).toBeNull();
  });
});

describe('Bild', () => {
  it('ist das Gerät zu langsam, läuft dieselbe Jagd weiter und bekommt nur eine andere Szene', () => {
    zeige('mensch', () => {
      Object.assign(runde.welt.menschen[0]!, neueLauffigur({ x: 9, y: 0, z: 7.5 }, Math.PI));
      runde.welt.menschen[0]!.tasche = ['feder', 'klebeband'];
    });
    const [v] = jagd.start.mock.calls[0]!, guete = (): string | null => document.querySelector('.sk-spiel')!.getAttribute('data-guete');
    expect(v.guete).toBe('hoch');
    fireEvent.keyDown(window, { code: 'KeyB' });
    act(() => { vi.advanceTimersByTime(60); });
    act(() => v.zuLangsam());
    expect(guete()).toBe('hoch');
    const geist = vi.fn();
    act(() => v.beiWechsel({ kameraMensch: { blickgier: 0 }, geist, aufSchirm: () => null }));
    expect(guete()).toBe('niedrig');
    expect([jagd.start.mock.calls.length, jagd.entsorgen.mock.calls.length]).toEqual([1, 0]);
    // Das Baurad ist noch offen, und die Vorschau steht in der neuen Szene.
    fireEvent.click(screen.getByRole('button', { name: /Sprungfeder/ }));
    act(() => { vi.advanceTimersByTime(60); });
    expect(geist).toHaveBeenCalledWith(expect.objectContaining({ art: 'sprungfeder' }));
  });

  it('ohne WebGL steht da, woran es liegt', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    jagd.start.mockImplementation(() => { throw new Error('kein WebGL'); });
    zeige('mensch');
    expect(screen.getByRole('alert').textContent).toMatch(/WebGL|3D/);
  });
});

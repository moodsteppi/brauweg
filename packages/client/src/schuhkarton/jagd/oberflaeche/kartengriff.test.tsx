/** Die Karte vor dem Spiel in der Hand: schieben, kneifen, tippen, Tasten, und die zwei Ansichten. Die echte Welt selbst prüft ../kartenwelt.test.ts. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../../i18n';
import type { Kartenwelt, Weltvorgabe } from '../kartenwelt';

const { baue } = vi.hoisted(() => ({ baue: vi.fn<(v: Weltvorgabe) => Promise<Kartenwelt | null>>() }));
vi.mock('../kartenwelt', () => ({ baueKartenwelt: baue }));

import { kartending, PLAN } from './kartendinge';
import { Kartenschau } from './Kartenschau';
import { ZOOM } from './kartenzoom';

const BREIT = 530, HOCH = Math.round((530 * PLAN.t) / PLAN.b);
const flaeche = (): HTMLElement => document.querySelector<HTMLElement>('.skj-hausplan')!;
const sicht = (): { x: number; z: number; b: number; t: number } => { const [x, z, b, tief] = flaeche().querySelector('svg[role=group]')!.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number]; return { x, z, b, t: tief }; };
const zoom = (): number => PLAN.b / sicht().b;
const gewaehlt = (): string | null => document.querySelector('[data-gewaehlt]')?.getAttribute('data-ding') ?? null;
const zeichen = (id: string): Element => document.querySelector(`[data-ding="${id}"]`)!;
/** `um`: die Uhrzeit des Ereignisses in Millisekunden. */
const zeiger = (art: string, id: number, x: number, y: number, um: number, wo: Element = flaeche()): void => act(() => {
  const e = Object.assign(new Event(art, { bubbles: true, cancelable: true }), { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y });
  Object.defineProperty(e, 'timeStamp', { value: um });
  wo.dispatchEvent(e);
});
/** Ein Tipp, wie ihn der Browser meldet: Finger hin, Finger weg, Klick. */
const tippe = (wo: Element, x: number, y: number, um: number): void => { zeiger('pointerdown', 1, x, y, um, wo); zeiger('pointerup', 1, x, y, um + 40, wo); fireEvent.click(wo, { detail: 1, clientX: x, clientY: y }); };
const ansicht = (a: 'plan' | 'echt'): HTMLElement => screen.getByRole('button', { name: t(`schuhkarton.karte.ansicht.${a}`) });
const satz = (): string => document.querySelector('.skj-kartentext p')!.textContent!;

/** `true`: „weniger Bewegung“, dann steht alles sofort. */
let sanft = true, bild: ((um: number) => void)[] = [], uhr = 0;
const bilder = (n: number): void => { for (let i = 0; i < n; i++) act(() => { uhr += 16; for (const f of bild.splice(0)) f(uhr); }); };
beforeEach(() => {
  sanft = true; bild = []; uhr = 1000; localStorage.clear(); baue.mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: sanft }));
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(BREIT);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HOCH);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

describe('Zoomen und Schieben', () => {
  const schau = (): void => { render(<Kartenschau onZu={() => undefined} />); };

  it('zwei Finger zoomen um den Punkt dazwischen, einer schiebt', () => {
    schau();
    expect(zoom()).toBeCloseTo(1, 1);
    const vorher = sicht(), mitte = { x: vorher.x + (260 / BREIT) * vorher.b, z: vorher.z + (170 / HOCH) * vorher.t };
    zeiger('pointerdown', 1, 220, 170, 0); zeiger('pointerdown', 2, 300, 170, 10);
    zeiger('pointermove', 1, 180, 170, 30); zeiger('pointermove', 2, 340, 170, 50);
    const drin = sicht();
    expect(zoom()).toBeCloseTo(2, 1);
    expect(drin.x + (260 / BREIT) * drin.b).toBeCloseTo(mitte.x, 3);
    zeiger('pointerup', 2, 340, 170, 60);
    zeiger('pointermove', 1, 130, 170, 90);
    // Der Finger, der noch liegt, schiebt weiter, ohne Sprung.
    expect(sicht().x - drin.x).toBeCloseTo((50 / BREIT) * drin.b, 3);
    zeiger('pointerup', 1, 130, 170, 400);
  });
  it('wer schiebt, tippt nichts an; wer nur wackelt, schon', () => {
    schau();
    fireEvent.keyDown(window, { key: '+' }); fireEvent.keyDown(window, { key: '+' });
    const vorher = sicht(), da = zeichen('karton');
    zeiger('pointerdown', 1, 200, 150, 0, da); zeiger('pointermove', 1, 230, 160, 20, da); zeiger('pointerup', 1, 230, 160, 300, da);
    fireEvent.click(da, { detail: 1 });
    expect([gewaehlt(), sicht().x < vorher.x]).toEqual([null, true]);
    const jetzt = sicht();
    zeiger('pointerdown', 1, 200, 150, 1000, da); zeiger('pointermove', 1, 204, 153, 1020, da); zeiger('pointerup', 1, 204, 153, 1100, da);
    fireEvent.click(da, { detail: 1 });
    expect([gewaehlt(), sicht()]).toEqual(['karton', jetzt]);
    // Mit Tasten oder Vorleser gilt der Druck auch gleich nach dem Schieben.
    zeiger('pointerdown', 1, 200, 150, 2000); zeiger('pointermove', 1, 260, 150, 2020); zeiger('pointerup', 1, 260, 150, 2300);
    fireEvent.click(zeichen('streich-1'));
    expect(gewaehlt()).toBe('streich-1');
  });
  it('ein Doppeltipp geht hinein und der nächste hinaus; was der erste Tipp gewählt hat, bleibt gewählt', () => {
    schau();
    const da = zeichen('karton');
    tippe(da, 200, 150, 0); tippe(da, 203, 151, 180);
    expect([zoom() > 2.5, gewaehlt()]).toEqual([true, 'karton']);
    // Zwei Tipps mit Pause sind zwei Tipps.
    tippe(da, 200, 150, 2000); tippe(da, 200, 150, 2900);
    expect(zoom()).toBeGreaterThan(2.5);
    tippe(flaeche(), 200, 150, 5000); tippe(flaeche(), 200, 150, 5150);
    expect(zoom()).toBeCloseTo(1, 1);
  });
  it('das Mausrad zoomt um den Zeiger, und die Seite bewegt sich dabei nie', () => {
    schau();
    const rad = new WheelEvent('wheel', { deltaY: -200, clientX: 100, clientY: 80, bubbles: true, cancelable: true }), vorher = sicht();
    act(() => { flaeche().dispatchEvent(rad); });
    expect(rad.defaultPrevented).toBe(true); expect(zoom()).toBeGreaterThan(1.4);
    expect(sicht().x + (100 / BREIT) * sicht().b).toBeCloseTo(vorher.x + (100 / BREIT) * vorher.b, 3);
    const kneift = new Event('gesturestart', { bubbles: true, cancelable: true });
    flaeche().dispatchEvent(kneift);
    expect(kneift.defaultPrevented).toBe(true);
  });
  it('Tasten und Knöpfe: + und − gehen bis zum Anschlag, 0 zeigt alles, Pfeile schieben nur, was näher ist', () => {
    schau();
    const [mehr, weniger] = ['naeher', 'weiter'].map((n) => screen.getByRole('button', { name: t(`schuhkarton.karte.${n as 'naeher'}`) })) as [HTMLElement, HTMLElement], ganz = sicht();
    expect([mehr, weniger].map((b) => b.getAttribute('aria-disabled'))).toEqual(['false', 'true']);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(sicht()).toEqual(ganz);
    for (let i = 0; i < 6; i++) fireEvent.click(mehr);
    expect(zoom()).toBeCloseTo(ZOOM.bis, 1); expect(mehr.getAttribute('aria-disabled')).toBe('true');
    const { x, z } = sicht();
    fireEvent.keyDown(window, { key: 'ArrowRight' }); fireEvent.keyDown(window, { key: 'ArrowUp' });
    expect([sicht().x > x, sicht().z < z]).toEqual([true, true]);
    // Steht man auf einem Knopf daneben, wandern die Pfeile von dort weiter.
    const jetzt = sicht();
    fireEvent.keyDown(screen.getByRole('button', { name: t('schuhkarton.fertig') }), { key: 'ArrowRight' });
    expect(sicht()).toEqual(jetzt);
    fireEvent.keyDown(window, { key: '-' });
    expect(zoom()).toBeLessThan(ZOOM.bis - 1);
    fireEvent.keyDown(window, { key: '0' });
    expect(sicht()).toEqual(ganz);
  });
  it('wer mit der Tabtaste zu einem Zeichen außerhalb springt, sieht es', () => {
    schau();
    for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: '+' });
    const tor = kartending('tor-2')!, drin = (): boolean => { const s = sicht(); return tor.x >= s.x && tor.x <= s.x + s.b && tor.z >= s.z && tor.z <= s.z + s.t; };
    expect(drin()).toBe(false);
    fireEvent.focus(zeichen('tor-2'));
    expect(drin()).toBe(true);
  });
  it('nach dem Loslassen rutscht sie weich aus, und ein Finger hält sie an; bei „weniger Bewegung“ steht sie sofort', () => {
    vi.stubGlobal('requestAnimationFrame', (f: (um: number) => void) => bild.push(f)); vi.stubGlobal('cancelAnimationFrame', () => { bild = []; });
    vi.spyOn(performance, 'now').mockImplementation(() => uhr);
    const wirf = (um: number): number => { for (const [i, x] of [300, 280, 255, 230].entries()) zeiger(i ? 'pointermove' : 'pointerdown', 1, x, 150, um + i * 16); zeiger('pointerup', 1, 230, 150, um + 50); return sicht().x; };
    const { unmount } = render(<Kartenschau onZu={() => undefined} />);
    fireEvent.keyDown(window, { key: '+' }); fireEvent.keyDown(window, { key: '+' });
    const steht = wirf(0);
    bilder(10);
    expect(sicht().x).toBe(steht);
    unmount();

    sanft = false;
    schau();
    fireEvent.keyDown(window, { key: '+' }); fireEvent.keyDown(window, { key: '+' });
    bilder(40);
    expect(zoom()).toBeCloseTo(ZOOM.knopf ** 2, 1);
    const los = wirf(5000);
    bilder(5);
    const rutscht = sicht().x;
    expect(rutscht).toBeGreaterThan(los);
    zeiger('pointerdown', 1, 200, 150, 6000);
    bilder(5);
    expect(sicht().x).toBe(rutscht);
    zeiger('pointerup', 1, 200, 150, 6040);
  });
});

describe('Plan und Echt', () => {
  const welt = { zeige: vi.fn<Kartenwelt['zeige']>(), entsorgen: vi.fn() };
  beforeEach(() => { welt.zeige.mockClear(); welt.entsorgen.mockClear(); vi.stubGlobal('WebGLRenderingContext', class {}); baue.mockImplementation(async (v) => { v.melde(0.5); return welt; }); });
  /** Das erste Bild ist gezeichnet. */
  const fertig = (): void => act(() => { baue.mock.lastCall![0].melde(1); });

  it('geholt wird die echte Welt erst, wenn man sie sehen will; bis dahin bleibt der Plan, und danach liegen dieselben Zeichen darüber', async () => {
    render(<Kartenschau onZu={() => undefined} />);
    const alle = (): string[] => [...document.querySelectorAll('[data-ding]')].map((z) => `${z.getAttribute('data-ding')} ${z.getAttribute('transform')}`), gemalt = (): boolean => document.querySelector('[data-schrank]') !== null, vorher = alle();
    expect([ansicht('plan'), ansicht('echt')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect([baue.mock.calls.length, gemalt()]).toEqual([0, true]);
    fireEvent.click(ansicht('echt'));
    await waitFor(() => expect(welt.zeige).toHaveBeenCalled());
    expect([screen.getByRole('status').textContent, gemalt()]).toEqual([t('schuhkarton.laedt'), true]);
    fertig();
    expect([screen.queryByRole('status'), gemalt(), alle()]).toEqual([null, false, vorher]);
    // Derselbe Ausschnitt für beide.
    fireEvent.keyDown(window, { key: '+' });
    expect(welt.zeige.mock.lastCall![0]).toEqual(sicht());
    fireEvent.click(zeichen('karton'));
    expect(gewaehlt()).toBe('karton');
    // Hinter dem Plan wird nichts gezeichnet, und zurück geht es ohne zu warten.
    fireEvent.click(ansicht('plan'));
    const n = welt.zeige.mock.calls.length;
    fireEvent.keyDown(window, { key: '0' });
    expect([gemalt(), welt.zeige.mock.calls.length]).toEqual([true, n]);
    fireEvent.click(ansicht('echt'));
    expect([baue.mock.calls.length, gemalt(), welt.zeige.mock.lastCall![0]]).toEqual([1, false, sicht()]);
  });
  it('die Wahl bleibt gemerkt, und beim Schließen wird alles freigegeben, auch mitten im Bauen', async () => {
    const { unmount } = render(<Kartenschau onZu={() => undefined} />);
    fireEvent.click(ansicht('echt'));
    await waitFor(() => expect(welt.zeige).toHaveBeenCalled());
    unmount();
    expect(welt.entsorgen).toHaveBeenCalledTimes(1);

    baue.mockImplementation(() => new Promise(() => undefined));
    const zweite = render(<Kartenschau onZu={() => undefined} />);
    expect(ansicht('echt').getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(baue).toHaveBeenCalledTimes(2));
    const { signal } = baue.mock.lastCall![0];
    expect(signal.aborted).toBe(false);
    zweite.unmount();
    expect(signal.aborted).toBe(true);
  });
  it.each([['das Gerät hat gar kein WebGL', false], ['es scheitert beim Bauen', true]])('%s: Dann bleibt der Plan, und es steht da, warum', async (_, versucht) => {
    if (versucht) baue.mockRejectedValue(new Error('WebGL')); else Reflect.deleteProperty(globalThis, 'WebGLRenderingContext');
    render(<Kartenschau onZu={() => undefined} />);
    fireEvent.click(ansicht('echt'));
    await waitFor(() => expect(satz()).toBe(t('schuhkarton.karte.ohneEcht')));
    expect([baue.mock.calls.length, ansicht('plan').getAttribute('aria-pressed'), screen.queryByRole('status'), localStorage.getItem('schuhkarton-karte')]).toEqual([versucht ? 1 : 0, 'true', null, 'plan']);
    fireEvent.click(zeichen('karton'));
    expect(gewaehlt()).toBe('karton');
  });
});

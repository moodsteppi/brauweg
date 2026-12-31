/**
 * Eingang und Raum passen immer ganz auf den Schirm. Ob das in jeder Größe stimmt, misst werkzeug/schuhkarton-passt.mjs in einem echten Browser; hier steht,
 * was sich ohne ihn prüfen lässt: dass nichts rollen darf, nichts zu klein werden kann und die Reihe der Figuren mit jeder Zahl zurechtkommt.
 */
import type { Lobby } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { SKINS, verteileSkins } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Eingang } from './Eingang';
import { Figurenwahl, ueberstand } from './Figurenwahl';
import { Freunde, jeBlatt } from './Freunde';
import { Warteraum } from './Warteraum';

const abruf = vi.hoisted(() => vi.fn());
vi.mock('../../../api', async (echt) => { const m = await echt<typeof import('../../../api')>(); return { ...m, gruppeApi: { ...m.gruppeApi, abruf } }; });

const lobby = (eigene: SkinId = 5): Lobby => ({
  code: 'ABC234', ich: 'p1', gastgeber: 'p1', plaetze: 4, aliens: [], laeuft: false, leute: [{ id: 'p1', name: 'Bo', da: true, skin: eigene }, { id: 'p2', name: 'Kim', da: true, skin: 4 }], bots: verteileSkins([eigene, 4, null, null]).slice(2),
});

beforeEach(() => { abruf.mockReset(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Regeln im Stylesheet', () => {
  const lies = (p: string): string => readFileSync(`src/schuhkarton/oberflaeche/rahmen/${p}`, 'utf8').replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const css = lies('rahmen.css') + lies('figurenwahl.css'), regeln = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map(([, wo, was]) => ({ wo: wo!.trim(), was: was! }));
  /** Der kleinste Wert, den eine Angabe annehmen kann: bei `clamp` der erste, sonst sie selbst. */
  const kleinste = (angabe: string): number | null => { const m = /^(?:clamp\(\s*)?(\d+(?:\.\d+)?)px/.exec(angabe.trim()); return m ? Number(m[1]) : null; };

  it('rollen darf nur die Reihe der Figuren, und nur seitlich; Eingang und Raum haben nichts, was rollt', () => {
    const rollt = regeln.filter((r) => /overflow(?:-[xy])?:[^;]*(?:auto|scroll)/.test(r.was)).map((r) => r.wo);
    // `.sk-rahmen` rollt nur für die Seiten, die nicht in `.sk-ganz` stehen.
    expect(rollt).toEqual(['.sk-rahmen', '.sk-figurenreihe']);
    expect(css).toContain('.sk-rahmen:has(> .sk-ganz) { overflow: visible; }');
    expect(regeln.find((r) => r.wo === '.sk-figurenreihe')!.was).toMatch(/overflow: auto hidden;/);
  });
  it('abgeschnitten wird nur, was dabei Auslassungspunkte bekommt oder bloß für Vorleser dasteht', () => {
    const schnitt = regeln.filter((r) => /overflow: hidden;/.test(r.was));
    expect(schnitt.length).toBeGreaterThan(0);
    for (const r of schnitt) expect(/text-overflow: ellipsis|clip-path: inset\(50%\)/.test(r.was) || r.wo === '.sk .sk-figurenreihe > button', r.wo).toBe(true);
  });
  it('keine Schrift unter 14, kein Knopf unter 44', () => {
    for (const { wo, was } of regeln) {
      for (const [, angabe] of was.matchAll(/font-size:\s*([^;]+)/g)) { const px = kleinste(angabe!); if (px !== null) expect(px, wo).toBeGreaterThanOrEqual(14); }
      if (/button\b(?![^,]*(?:::| svg| small))/.test(wo)) for (const [, angabe] of was.matchAll(/(?:^|[\s;])(?:min-)?(?:height|width):\s*([^;]+)/g)) { const px = kleinste(angabe!); if (px !== null) expect(px, wo).toBeGreaterThanOrEqual(44); }
      for (const [, angabe] of was.matchAll(/--(?:taste|hoch):\s*([^;]+)/g)) expect(kleinste(angabe!), wo).toBeGreaterThanOrEqual(44);
    }
  });
  it('gemessen wird an der eigenen Fläche, nicht am Fenster', () => {
    const teil = lies('rahmen.css'), [, seiten] = /\.sk-ganz \{([\s\S]*)@keyframes sk-erscheint/.exec(teil)!;
    expect(seiten!.replace(/\.sk-aufbau[^{]*\{[^}]*\}/g, '')).not.toMatch(/\d(?:d|s|l)?v[hw]\b/);
    expect(seiten).not.toContain('@media');
  });
});

describe('Ganz auf dem Schirm', () => {
  it('Eingang und Raum stehen in der Fläche, an der sie sich messen', () => {
    const nichts = (): void => undefined;
    const { container } = render(<Eingang code="" setCode={nichts} beschaeftigt meldung="Der Raum ist schon voll." onZurueckZumPlatz={nichts} onSofort={nichts} onAnlegen={nichts} onBeitreten={nichts} onAnleitung={nichts} onKarte={nichts} />);
    expect(container.querySelector(':scope > .sk-ganz > main.sk-eingang')).not.toBeNull();
    // „Verbinde …“ kommt an den Platz der Vorrede: Sonst rückten die Knöpfe unter dem Finger weg.
    expect(screen.getByText('Verbinde …').parentElement).toBe(container.querySelector('.sk-vorrede')!.parentElement);
    cleanup();
    const raum = render(<Warteraum lobby={lobby()} hinweis={null} getrennt={false} senden={nichts} onVerlassen={nichts} />).container;
    expect(raum.querySelector(':scope > .sk-ganz > .sk-warteraum')).not.toBeNull();
    // Bleiben auf kurzen Handys nur die Zeichen, heißt der Knopf für Vorleser trotzdem noch so.
    for (const name of ['Verlassen', 'Link teilen', 'Freunde']) expect(screen.getByRole('button', { name }).querySelector('.sk-wort')).not.toBeNull();
  });
});

describe('Reihe der Figuren', () => {
  const vorher = SKINS.length, vorrat = SKINS as SkinId[];
  afterEach(() => { vorrat.length = vorher; const p = HTMLElement.prototype as Partial<HTMLElement>; delete p.scrollTo; delete p.scrollBy; });
  /** jsdom misst nichts: 300 breit, jede Figur 66 weiter. */
  const vermiss = (): { nach: ReturnType<typeof vi.fn>; um: ReturnType<typeof vi.fn> } => {
    const nach = vi.fn(function (this: HTMLElement, o: { left: number }) { this.scrollLeft = o.left; }), um = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.children.length * 66; });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return [...this.parentElement!.children].indexOf(this) * 66; });
    Object.assign(HTMLElement.prototype, { scrollTo: nach, scrollBy: um });
    return { nach, um };
  };
  const reihe = (): HTMLElement => screen.getByRole('radiogroup', { name: 'Deine Figur' });

  it.each([8, 13, 30])('mit %i Figuren: Alle stehen in einer Reihe, und die eigene rückt in die Mitte', (zahl) => {
    for (let i = vorher; i < zahl; i++) vorrat.push(i as SkinId);
    const { nach } = vermiss(), eigene = (SKINS.length - 2) as SkinId;
    render(<Figurenwahl lobby={lobby(eigene)} senden={() => undefined} />);
    expect(within(reihe()).getAllByRole('radio')).toHaveLength(SKINS.length);
    expect(reihe().children).toHaveLength(SKINS.length);
    expect(nach).toHaveBeenLastCalledWith({ left: eigene * 66 - 120, behavior: 'instant' });
  });
  it('wechselt die Figur, fährt die Reihe dorthin; ändert sich nur etwas anderes, bleibt sie, wo man sie hingewischt hat', () => {
    const { nach } = vermiss(), { rerender } = render(<Figurenwahl lobby={lobby(5)} senden={() => undefined} />);
    nach.mockClear();
    rerender(<Figurenwahl lobby={{ ...lobby(5), plaetze: 6 }} senden={() => undefined} />);
    expect(nach).not.toHaveBeenCalled();
    rerender(<Figurenwahl lobby={lobby(7)} senden={() => undefined} />);
    expect(nach.mock.calls).toEqual([[{ left: 7 * 66 - 120 }]]);
  });
  it('wo es weitergeht, sagt der Rand; am Anschlag nicht mehr', () => {
    expect([ueberstand({ scrollLeft: 0, clientWidth: 300, scrollWidth: 300 }), ueberstand({ scrollLeft: 0, clientWidth: 300, scrollWidth: 800 }), ueberstand({ scrollLeft: 200, clientWidth: 300, scrollWidth: 800 }), ueberstand({ scrollLeft: 498.5, clientWidth: 300, scrollWidth: 800 })])
      .toEqual([{ links: false, rechts: false }, { links: false, rechts: true }, { links: true, rechts: true }, { links: true, rechts: false }]);
    const { um } = vermiss(), { container } = render(<Figurenwahl lobby={lobby(0)} senden={() => undefined} />), feld = container.querySelector<HTMLElement>('.sk-figurenwahl')!;
    // Jede ist 66 breit, zu sehen sind 300: rechts geht es weiter.
    act(() => { reihe().scrollLeft = 0; fireEvent.scroll(reihe()); });
    expect([feld.dataset.links, feld.dataset.rechts]).toEqual([undefined, 'true']);
    // Die Pfeile sind für die Maus; Tastatur und Vorleser gehen von Figur zu Figur.
    const pfeil = container.querySelector<HTMLElement>('.sk-figurenpfeil')!;
    expect([pfeil.getAttribute('aria-hidden'), pfeil.tabIndex]).toEqual(['true', -1]);
    fireEvent.click(pfeil);
    expect(um).toHaveBeenCalledWith({ left: 210 });
    act(() => { reihe().scrollLeft = SKINS.length * 66 - 300; fireEvent.scroll(reihe()); });
    expect([feld.dataset.links, feld.dataset.rechts]).toEqual(['true', undefined]);
  });
});

describe('Freunde blättern', () => {
  it('auf ein Blatt kommt, was passt; die Leiste zum Blättern zählt nur mit, wenn man sie braucht', () => {
    expect([jeBlatt(4, 200), jeBlatt(5, 200), jeBlatt(20, 520), jeBlatt(20, 60), jeBlatt(20, 0), jeBlatt(0, 200)]).toEqual([4, 3, 9, 1, 20, 1]);
  });
  it('zeigt Blatt für Blatt alle, jeden einmal', async () => {
    abruf.mockResolvedValue({ freunde: Array.from({ length: 7 }, (_, i) => ({ id: `f${i}`, name: `Freund ${i + 1}`, online: true })) });
    // Der Schirm ist 300 hoch, im Fenster stehen neben der Liste 100: Es bleiben 200, also drei je Blatt.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.sk-freunde') ? 250 : this.matches('.sk-freunde-liste') ? 150 : 0; });
    render(<Freunde lobby={lobby()} onZu={() => undefined} />);
    await screen.findByText('Freund 1');
    const namen = (): (string | null | undefined)[] => screen.getAllByRole('listitem').map((e) => e.querySelector('b')?.textContent), weiter = (): HTMLElement => screen.getByRole('button', { name: 'Weiter' });
    const gesehen = [namen()];
    screen.getByText('1 von 3');
    fireEvent.click(weiter()); gesehen.push(namen());
    fireEvent.click(weiter()); gesehen.push(namen());
    screen.getByText('3 von 3');
    expect(weiter()).toBeDisabled();
    expect(gesehen.map((x) => x.length)).toEqual([3, 3, 1]);
    expect(gesehen.flat()).toEqual(Array.from({ length: 7 }, (_, i) => `Freund ${i + 1}`));
  });
});

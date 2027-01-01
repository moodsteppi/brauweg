import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl, t } from '../../../i18n';
import { angetippt, kartendinge, LEGENDE, type Eintrag } from './kartendinge';
import { Kartenschau } from './Kartenschau';

const sorten = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.skj-sorten button')];
const zeichen = (): SVGElement[] => [...document.querySelectorAll<SVGElement>('[data-ding]')];
const titel = (): string | undefined => document.querySelector('.skj-kartentext h2')?.textContent ?? undefined;
const gezeigt = (): string[] => [...new Set([...document.querySelectorAll('[data-zeichen]')].map((e) => e.getAttribute('data-zeichen')!))];
const satz = (): string => document.querySelector('.skj-kartentext p')!.textContent!;

describe('Die Karte zum Nachsehen', () => {
  afterEach(() => setzeSprachwahl('de'));

  it('ein Tipp in die Legende zeigt nur, was dazugehört; noch einer, und alles ist wieder da', () => {
    render(<Kartenschau onZu={() => undefined} />);
    const alles = gezeigt(), einzeln: string[] = [];
    for (const knopf of sorten()) {
      fireEvent.click(knopf);
      expect(knopf.getAttribute('aria-pressed')).toBe('true');
      expect(gezeigt().length, knopf.textContent!).toBeGreaterThan(0);
      einzeln.push(...gezeigt());
      fireEvent.click(knopf);
      expect([gezeigt(), titel(), satz()]).toEqual([alles, undefined, t('schuhkarton.karte.tipp')]);
    }
    // Jede Sorte gehört zu genau einem Eintrag, auch eine neue.
    expect(einzeln).toHaveLength(new Set(einzeln).size);
    expect(einzeln).toEqual(expect.arrayContaining([...alles, 'tunnel', 'rohr', 'tor']));
  });
  it.each(['de', 'en'] as const)('die Legende ist kurz: höchstens fünf Einträge, jeder ein oder zwei Wörter: %s', (sprache) => {
    setzeSprachwahl(sprache);
    render(<Kartenschau onZu={() => undefined} />);
    expect(sorten().length).toBeLessThanOrEqual(5);
    for (const { textContent: wort } of sorten()) { expect(wort).not.toContain('schuhkarton.'); expect(wort!.split(' ').length <= 2 && wort!.length <= 11, wort!).toBe(true); }
  });
  it('jedes Zeichen auf der Karte lässt sich antippen und sagt, was es ist; noch einmal, und es ist wieder ruhig', () => {
    render(<Kartenschau onZu={() => undefined} />);
    for (const id of ['streich-1', 'karton', 'kasten-3']) {
      const da = (): SVGElement => zeichen().find((z) => z.getAttribute('data-ding') === id)!;
      fireEvent.click(da());
      expect(da().getAttribute('aria-pressed')).toBe('true');
      expect([titel(), da().getAttribute('aria-label')]).toEqual([titel(), titel()]);
      expect(gezeigt().length).toBeGreaterThan(3);
      fireEvent.click(da());
      expect([titel(), satz()]).toEqual([undefined, t('schuhkarton.karte.tipp')]);
    }
    fireEvent.keyDown(zeichen()[0]!, { key: 'Enter' });
    expect(titel()).toBe(zeichen()[0]!.getAttribute('aria-label'));
  });
  it('jede Sabotage, jeder Ausgang und jeder Tunnel hat einen eigenen Namen, jede Sabotage auch ihren eigenen Satz; einen Dachknopf gibt es nur einmal', () => {
    render(<Kartenschau onZu={() => undefined} />);
    for (const [sorte, namen, saetze] of [['streich', 8, 8], ['ausgang', 14, 14], ['tunnel', 4, 1], ['dach', 1, 1]] as const) {
      const eintrag = (Object.keys(LEGENDE) as Eintrag[]).find((e) => (LEGENDE[e] as readonly string[]).includes(sorte))!, meine = (): SVGElement[] => zeichen().filter((z) => z.getAttribute('data-zeichen') === sorte);
      fireEvent.click(sorten().find((b) => b.textContent === t(`schuhkarton.karte.legende.${eintrag}`))!);
      const gelesen = meine().map((_, i) => { fireEvent.click(meine()[i]!); return [titel()!, satz()] as const; });
      expect([new Set(gelesen.map(([n]) => n)).size, new Set(gelesen.map(([, s]) => s)).size], sorte).toEqual([namen, saetze]);
    }
  });
  it.each(['de', 'en'] as const)('jedes Zeichen hat Namen und Text, kurz genug für den Platz daneben: %s', (sprache) => {
    setzeSprachwahl(sprache);
    render(<Kartenschau onZu={() => undefined} />);
    for (const knopf of [null, ...sorten()]) {
      if (knopf) fireEvent.click(knopf);
      for (const [i] of zeichen().entries()) {
        fireEvent.click(zeichen()[i]!);
        expect(`${titel()} ${satz()}`).not.toMatch(/schuhkarton\.|\{/);
        expect([titel()!.split(' ').length <= 5, satz().length <= 110], satz()).toEqual([true, true]);
      }
    }
  });
  it('der Finger trifft das nächste Zeichen; liegen zwei übereinander, holt der zweite Tipp das andere', () => {
    const dinge = kartendinge(null), auto = dinge.find((d) => d.id === 'streich-0')!, kasten = dinge.find((d) => d.id === 'kasten-6')!, domino = dinge.find((d) => d.id === 'streich-1')!;
    const eins = angetippt(dinge, auto, null), zwei = angetippt(dinge, auto, eins);
    expect([eins, zwei, angetippt(dinge, auto, zwei)]).toEqual([auto.id, kasten.id, auto.id]);
    expect([angetippt(dinge, { x: domino.x - 3, z: domino.z + 2 }, null), angetippt(dinge, domino, domino.id), angetippt(dinge, { x: 48, z: 20 }, domino.id)]).toEqual([domino.id, null, null]);
    // Jedes Zeichen ist erreichbar, wenn man oft genug auf seine Mitte tippt.
    for (const nur of [null, 'wege', 'ausgaenge'] as const) for (const d of kartendinge(nur)) {
      let id: string | null = null;
      for (let i = 0; i < 4 && id !== d.id; i++) id = angetippt(kartendinge(nur), d, id);
      expect(id).toBe(d.id);
    }
  });
  it('zu geht sie mit dem Knopf und mit Escape', () => {
    const zu = vi.fn();
    render(<Kartenschau onZu={zu} />);
    fireEvent.click(screen.getByRole('button', { name: t('schuhkarton.fertig') }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(zu).toHaveBeenCalledTimes(2);
  });
});

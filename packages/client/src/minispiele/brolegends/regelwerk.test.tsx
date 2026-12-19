// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { REITER, Regelwerk, RegelwerkKnopf, faehigkeitenVon } from './Regelwerk';
import { AUTOANGRIFFE } from './kern/autoangriff';
import { ELEMENTE, ELEMENT_REIHE, vorratVon } from './kern/elemente';
import { FAEHIGKEITEN, faehigkeitPer } from './kern/faehigkeiten';
import { GEGENSTAENDE } from './kern/laden';
import { WIRKARTEN, WIRKART_REIHE } from './kern/wirkarten';

afterEach(cleanup);

const reiter = (id: string): HTMLElement => document.querySelector(`[data-reiter="${id}"]`) as HTMLElement;
const text = (): string => document.body.textContent ?? '';

describe('Regelwerk', () => {
  it('führt jede Fähigkeit, die im Draft kommen kann, genau einmal, unter ihrem Element und Platz', () => {
    const alle = ELEMENT_REIHE.flatMap((e) => faehigkeitenVon(e).flatMap((p) => p.ids));
    expect(new Set(alle).size).toBe(alle.length);
    expect([...alle].sort()).toEqual(ELEMENT_REIHE.flatMap(vorratVon).sort());
    for (const id of alle) expect(faehigkeitPer(id), id).not.toBeNull();
    // Was im Kern steht, aber in keinem Vorrat liegt (Spiegeleis, Riesenpanda), kommt im Spiel nicht vor und fehlt hier zu Recht.
    expect(alle.length).toBeLessThanOrEqual(FAEHIGKEITEN.length);
    for (const e of ELEMENT_REIHE) expect(faehigkeitenVon(e)).toHaveLength(4);
  });

  it('zeigt je Element alle Fähigkeiten mit Namen, und der Rang ändert die Zahlen', () => {
    render(<Regelwerk onZu={() => undefined} start="faehigkeiten" />);
    for (const e of ELEMENT_REIHE) {
      fireEvent.click(screen.getByRole('button', { name: ELEMENTE[e].name }));
      for (const { ids } of faehigkeitenVon(e)) for (const id of ids) expect(text(), id).toContain(faehigkeitPer(id)!.name);
    }
    const vorher = text();
    fireEvent.click(screen.getByRole('button', { name: '3' }));
    expect(text()).not.toBe(vorher);
  });

  it('hat für jedes Kapitel einen Reiter mit Inhalt: Elemente, Auto-Angriffe, Händler, Wirkungen', () => {
    render(<Regelwerk onZu={() => undefined} />);
    expect(REITER.map((r) => r.id)).toEqual(['start', 'elemente', 'faehigkeiten', 'auto', 'haendler', 'karte', 'wirkungen']);
    fireEvent.click(reiter('elemente'));
    for (const e of ELEMENT_REIHE) expect(text()).toContain(ELEMENTE[e].kurz);
    fireEvent.click(reiter('auto'));
    for (const e of ELEMENT_REIHE) expect(text()).toContain(AUTOANGRIFFE[e].name);
    fireEvent.click(reiter('haendler'));
    for (const g of GEGENSTAENDE) expect(text(), g.id).toContain(g.name);
    expect(text()).toContain('Wachposten');
    fireEvent.click(reiter('karte'));
    for (const name of ['Robbe', 'Yeti', 'Eisdrache']) expect(text()).toContain(name);
    fireEvent.click(reiter('wirkungen'));
    for (const w of WIRKART_REIHE) expect(text()).toContain(WIRKARTEN[w].text);
  });

  it('der Knopf öffnet das Regelwerk, Escape und „Schließen" machen es zu', () => {
    render(<RegelwerkKnopf />);
    expect(document.querySelector('[data-regelwerk]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Regelwerk/ }));
    expect(document.querySelector('[data-regelwerk]')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(document.querySelector('[data-regelwerk]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Regelwerk/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(document.querySelector('[data-regelwerk]')).toBeNull();
  });

  it('von einem Element führt ein Knopf zu dessen Fähigkeiten', () => {
    const zu = vi.fn();
    render(<Regelwerk onZu={zu} start="elemente" />);
    fireEvent.click(screen.getAllByRole('button', { name: /Fähigkeiten ansehen/ })[1]!);
    expect(reiter('faehigkeiten').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: ELEMENTE[ELEMENT_REIHE[1]!].name }).getAttribute('aria-pressed')).toBe('true');
    expect(zu).not.toHaveBeenCalled();
  });
});

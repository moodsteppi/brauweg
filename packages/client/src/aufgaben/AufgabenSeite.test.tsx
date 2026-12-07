import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AufgabenSeite } from './AufgabenSeite';

/**
 * Die neue Aufgabenseite (02.12.2026) zeichnet nur um, was der Server sagt:
 * Diese Proben halten fest, dass die Wege aus „Heute“ (HeuteNeu.tsx) gleich
 * geblieben sind — Abholen, Öffnen, Reihenfolge, Einstieg bei den Truhen.
 */

const { claimQuest, openChest } = vi.hoisted(() => ({
  claimQuest: vi.fn(() => Promise.resolve({ ok: true })),
  openChest: vi.fn(() => Promise.resolve({ chestId: 'tag', grad: 'holz', coins: 2, stand: 102 })),
}));

// Die Öffnung zieht sonst three.js nach; hier zählt nur, dass sie kommt.
vi.mock('../TruhenOeffnung', () => ({
  TruhenOeffnung: ({ muenzen, onFertig }: { muenzen: number; onFertig: () => void }) => (
    <button type="button" onClick={onFertig}>
      {muenzen} Münzen aus der Truhe
    </button>
  ),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      quests: () =>
        Promise.resolve({
          tag: '2026-12-02',
          offeneBelohnung: 5,
          aufgaben: [
            { id: 'drei-partien', nameKey: 'quest.drei-partien', hinweisKey: 'quest.drei-partien.hint', ziel: 3, fortschritt: 1, fertig: false, abgeholt: false, belohnung: { waehrung: 'coins', betrag: 15 } },
            { id: 'partie-gewinnen', nameKey: 'quest.partie-gewinnen', hinweisKey: 'quest.partie-gewinnen.hint', ziel: 1, fortschritt: 1, fertig: true, abgeholt: true, belohnung: { waehrung: 'coins', betrag: 10 } },
            { id: 'partie-spielen', nameKey: 'quest.partie-spielen', hinweisKey: 'quest.partie-spielen.hint', ziel: 1, fortschritt: 1, fertig: true, abgeholt: false, belohnung: { waehrung: 'coins', betrag: 5 } },
          ],
        }),
      chests: () =>
        Promise.resolve({
          tag: { id: 'tag', art: 'tag', grad: 'holz', von: 1, bis: 3, offen: true, geholt: false, coins: null, abStufe: null, fehltStufen: null },
          stufen: [
            { id: 'stufe-2', art: 'stufe', grad: 'holz', von: 1, bis: 3, offen: false, geholt: false, coins: null, abStufe: 2, fehltStufen: 1 },
          ],
        }),
      claimQuest,
      openChest,
    },
  };
});

// Diese Proben halten den Ablauf ohne Kisten-Rework fest (Truhen statt
// Kisten). Der Umfang ist im Test „alles an", also schaltet die Weiche
// `?kisten=alt` hier zurück; die Kisten-Bildschirme prüft src/kisten/.
beforeEach(() => window.history.replaceState(null, '', '/?kisten=alt'));
afterEach(() => {
  claimQuest.mockClear();
  openChest.mockClear();
  window.history.replaceState(null, '', '/');
});

async function zeige(bereich?: 'aufgaben' | 'truhen'): Promise<{ onClose: () => void; onGuthaben: () => void }> {
  const onClose = vi.fn();
  const onGuthaben = vi.fn();
  render(<AufgabenSeite bereich={bereich} onClose={onClose} onGuthaben={onGuthaben} onRangliste={vi.fn()} />);
  await act(async () => {});
  return { onClose, onGuthaben };
}

describe('Aufgabenseite', () => {
  it('zeigt Abholbares zuerst, Erledigtes zuletzt, und holt über den Server ab', async () => {
    const { onGuthaben } = await zeige();
    const seite = screen.getByRole('dialog', { name: 'Aufgaben und Truhen' });
    const namen = within(seite)
      .getAllByText(/^(Spiel eine Partie|Spiel drei Partien|Gewinn eine Partie)$/)
      .map((el) => el.textContent);
    expect(namen).toEqual(['Spiel eine Partie', 'Spiel drei Partien', 'Gewinn eine Partie']);
    expect(within(seite).getByText('2 von 3 geschafft')).toBeInTheDocument();

    fireEvent.click(within(seite).getByRole('button', { name: /5 Münzen abholen/ }));
    await act(async () => {});
    expect(claimQuest).toHaveBeenCalledWith('partie-spielen');
    expect(onGuthaben).toHaveBeenCalled();
  });

  it('startet bei den Truhen, wenn der Hub dorthin will, und öffnet nur die offene', async () => {
    await zeige('truhen');
    expect(screen.getByRole('tab', { name: /Truhen/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: /Stufe 2, Holz, 1 bis 3 Münzen$/ })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Tagestruhe, Holz, 1 bis 3 Münzen, öffnen/ }));
    await act(async () => {});
    expect(openChest).toHaveBeenCalledWith('tag');
  });

  it('wechselt die Reiter und schließt mit Zurück und Escape', async () => {
    const { onClose } = await zeige();
    fireEvent.click(screen.getByRole('tab', { name: /Truhen/ }));
    expect(screen.getByText('Tagestruhe')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

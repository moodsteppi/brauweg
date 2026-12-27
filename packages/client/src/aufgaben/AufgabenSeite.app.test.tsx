import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/*
 * Pro-Subway gibt es in der App nicht, der Server nennt seine Tagesaufgaben
 * trotzdem. Die Seite lässt sie weg, sonst bliebe „8 von 8“ unerreichbar.
 */

const lage = vi.hoisted(() => ({ app: true }));
vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return {
    ...echt,
    get inApp() {
      return lage.app;
    },
  };
});
vi.mock('../TruhenOeffnung', () => ({ TruhenOeffnung: () => null }));
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  const aufgabe = (id: string, fertig: boolean) => ({
    id,
    nameKey: `quest.${id}`,
    hinweisKey: `quest.${id}.hint`,
    ziel: 1,
    fortschritt: fertig ? 1 : 0,
    fertig,
    abgeholt: false,
    belohnung: { waehrung: 'coins' as const, betrag: 5 },
  });
  return {
    ...echt,
    api: {
      ...echt.api,
      quests: () =>
        Promise.resolve({
          tag: '2026-12-27',
          offeneBelohnung: 5,
          aufgaben: [aufgabe('partie-spielen', false), aufgabe('pro-subway-laufen', false), aufgabe('pro-subway-muenzen', true)],
        }),
      chests: () =>
        Promise.resolve({
          tag: { id: 'tag', art: 'tag', grad: 'holz', von: 1, bis: 3, offen: false, geholt: false, coins: null, abStufe: null, fehltStufen: null },
          stufen: [],
        }),
    },
  };
});

import { AufgabenSeite } from './AufgabenSeite';

// Truhen statt Kisten, wie in AufgabenSeite.test.tsx.
beforeEach(() => window.history.replaceState(null, '', '/?kisten=alt'));
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

it.each([
  ['fehlt in der App', true, 0, '1 von 2 geschafft'],
  ['steht auf der Webseite', false, 1, '1 von 3 geschafft'],
])('eine offene Aufgabe zu Pro-Subway %s', async (_name, app, zahl, stand) => {
  lage.app = app;
  render(<AufgabenSeite onClose={vi.fn()} onGuthaben={vi.fn()} onRangliste={vi.fn()} />);
  await act(async () => {});
  expect(screen.queryAllByText('Lauf eine Runde Pro-Subway')).toHaveLength(zahl);
  expect(screen.getByText(stand)).toBeInTheDocument();
  // Schon geschafft (im Web): Die Belohnung bleibt abholbar.
  expect(screen.getByText('Sammle 15 Münzen im Lauf')).toBeInTheDocument();
});

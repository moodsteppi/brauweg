import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { KistenRegal } from './KistenRegal';

/**
 * Das Regal zeigt die vier Plätze des Servers und schickt jeden Tipp an den
 * Server zurück: wartend → Wahl (aufschließen oder sofort), schließt → Abkürzen-Frage, fertig →
 * öffnen. Ob schon eine aufschließt, sagt der Server — hier nicht.
 */

const { kisten, kisteAufschliessen, kisteOeffnen, kisteAbkuerzen } = vi.hoisted(() => {
  const regal = [
    { id: 'a', art: 'holz', platz: 0, zustand: 'wartet', fertigAb: null, restMs: 3 * 3_600_000, abkuerzenPreis: 18 },
    { id: 'b', art: 'silber', platz: 1, zustand: 'schliesst', fertigAb: '2026-12-07T20:00:00Z', restMs: 161 * 60_000, abkuerzenPreis: 17 },
    { id: 'c', art: 'gold', platz: 2, zustand: 'fertig', fertigAb: '2026-12-07T10:00:00Z', restMs: 0, abkuerzenPreis: 0 },
    null,
  ];
  const fund = {
    kisteId: 'c',
    art: 'gold',
    quelle: 'sieg',
    inhalt: { muenzen: 70, edelsteine: 0, teile: [], joker: [], boosts: [], tischware: null, skin: null, uebrigeTeile: 0 },
    extraEdelsteine: 0,
    fertig: [],
    stand: { coins: 170, gems: 5, broJetons: 0 },
  };
  return {
    kisten: vi.fn(() =>
      Promise.resolve({ regal, tag: { geholt: false, erfuellt: 2, noetig: 5 }, stufen: [], sammlung: [], joker: { selten: 0, episch: 0, legendaer: 0 }, boosts: {}, kauf: [], chancen: [] }),
    ),
    kisteAufschliessen: vi.fn(() => Promise.resolve({ regal })),
    kisteOeffnen: vi.fn(() => Promise.resolve(fund)),
    kisteAbkuerzen: vi.fn(() => Promise.resolve(fund)),
  };
});

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, kisten, kisteAufschliessen, kisteOeffnen, kisteAbkuerzen } };
});

const umgebung = vi.hoisted(() => ({ steine: true }));
vi.mock('../laufzeit', async () => ({ ...(await vi.importActual<object>('../laufzeit')), mitEdelsteinen: () => umgebung.steine }));

afterEach(() => {
  umgebung.steine = true;
  vi.clearAllMocks();
});

it('zeigt die vier Plätze mit Zustand und Restzeit', async () => {
  render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  await screen.findByRole('button', { name: /Holzkiste, antippen zum Aufschließen/ });
  expect(screen.getByRole('button', { name: /Silberkiste, schließt auf, noch 2 Std 41/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Goldkiste, fertig/ })).toBeTruthy();
  expect(screen.getByRole('img', { name: /Leerer Kistenplatz/ })).toBeTruthy();
});

it('wartend antippen fragt: aufschließen oder sofort — fertig antippen öffnet', async () => {
  const guthaben = vi.fn();
  render(<KistenRegal gems={50} onGuthaben={guthaben} />);
  fireEvent.click(await screen.findByRole('button', { name: /Holzkiste/ }));
  expect(await screen.findByRole('dialog', { name: 'Holzkiste' })).toBeTruthy();
  expect(kisteAufschliessen).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Für 18 Edelsteine sofort öffnen' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Aufschließen, dauert 3 Std' }));
  await waitFor(() => expect(kisteAufschliessen).toHaveBeenCalledWith('a'));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Holzkiste' })).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: /Goldkiste, fertig/ })).not.toHaveProperty('disabled', true));
  fireEvent.click(screen.getByRole('button', { name: /Goldkiste, fertig/ }));
  await waitFor(() => expect(kisteOeffnen).toHaveBeenCalledWith('c'));
  expect(await screen.findByRole('dialog', { name: 'Goldkiste' })).toBeTruthy();
  expect(guthaben).toHaveBeenCalled();
});

it('wartend gleich für Edelsteine öffnen, ohne aufzuschließen', async () => {
  render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: /Holzkiste/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Für 18 Edelsteine sofort öffnen' }));
  await waitFor(() => expect(kisteAbkuerzen).toHaveBeenCalledWith('a'));
  expect(kisteAufschliessen).not.toHaveBeenCalled();
});

it('aufschließend antippen fragt erst nach den Edelsteinen', async () => {
  render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: /Silberkiste/ }));
  expect(await screen.findByText(/Für 17 Edelsteine ist sie sofort offen/)).toBeTruthy();
  expect(kisteAbkuerzen).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Für 17 Edelsteine sofort öffnen' }));
  await waitFor(() => expect(kisteAbkuerzen).toHaveBeenCalledWith('b'));
});

it('Webseite: Schild der aufschließenden Kiste zeigt Restzeit und Edelstein-Preis', async () => {
  render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  const kiste = await screen.findByRole('button', { name: 'Silberkiste, schließt auf, noch 2 Std 41. Antippen zum Abkürzen.' });
  const schild = kiste.querySelector('.kr-schild')!;
  expect(schild.querySelector('b')?.textContent).toBe('2 Std 41');
  expect(schild.querySelector('.kr-preis')?.textContent).toBe('17');
  expect(schild.querySelector('img[src*="edelstein"]')).not.toBeNull();
});

it('App: Schild zeigt nur die Restzeit, ohne Preis und ohne leere Zeile', async () => {
  umgebung.steine = false;
  const { container } = render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  const kiste = await screen.findByRole('button', { name: /Silberkiste/ });
  const schild = kiste.querySelector('.kr-schild')!;
  expect(schild.textContent).toBe('2 Std 41');
  expect(schild.children).toHaveLength(1);
  expect(container.querySelector('img[src*="edelstein"]')).toBeNull();
});

it('App: Ansage und Blatt der aufschließenden Kiste bieten kein Abkürzen an', async () => {
  umgebung.steine = false;
  render(<KistenRegal gems={50} onGuthaben={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Silberkiste, schließt auf, noch 2 Std 41.' }));
  const blatt = await screen.findByRole('dialog', { name: 'Silberkiste' });
  expect(blatt.textContent).not.toMatch(/sofort|Edelstein/);
  expect(screen.queryByRole('button', { name: /Edelsteine/ })).toBeNull();
});

/**
 * jsdom rechnet kein Raster aus. Darum kommt der Selektor aus dem Stylesheet
 * selbst und wird am gezeichneten Blatt angelegt: Fehlt die Regel oder trifft
 * sie den Knopf nicht mehr, wird der Test rot.
 */
function ueberGanzeBreite(): string {
  const css = readFileSync(resolve(__dirname, '../screens/hub-neu.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const regel = /([^{}]*\.hb-knopfreihe[^{}]*:only-child)\s*\{\s*grid-column:\s*1\s*\/\s*-1;\s*\}/.exec(css);
  expect(regel, 'Regel für den einzelnen Knopf fehlt in hub-neu.css').not.toBeNull();
  return regel![1]!.trim();
}

it.each([
  { wo: 'App', steine: false, knoepfe: 1, breit: 1 },
  { wo: 'Webseite', steine: true, knoepfe: 2, breit: 0 },
])('$wo: Knopfreihe der aufschließenden Kiste hat $knoepfe Knopf/Knöpfe, ganze Breite nur allein', async ({ steine, knoepfe, breit }) => {
  umgebung.steine = steine;
  render(
    <div className="hb">
      <KistenRegal gems={50} onGuthaben={() => undefined} />
    </div>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Silberkiste/ }));
  const blatt = await screen.findByRole('dialog', { name: 'Silberkiste' });
  const reihe = blatt.querySelector('.hb-knopfreihe')!;
  const alle = [...reihe.querySelectorAll('button')];
  expect(alle).toHaveLength(knoepfe);
  const selektor = ueberGanzeBreite();
  expect(alle.filter((k) => k.matches(selektor))).toHaveLength(breit);
});

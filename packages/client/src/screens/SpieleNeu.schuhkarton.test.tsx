import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { GameSummary, Me } from '../api';
import { setzeUmfang } from '../umfang';

/*
 * Der Schuhkarton hat keinen Tisch und steht deshalb nicht in der Liste des Servers: Fehlt die Kachel hier, findet ihn im
 * Spieleverzeichnis niemand, und zeigt sie sich ohne Freigabe, führt sie in der Produktion auf eine gesperrte Seite.
 */
const { spiele } = vi.hoisted(() => ({ spiele: [] as GameSummary[] }));
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, games: () => Promise.resolve([...spiele]) } };
});

import { probeKonto } from './probe-konto';
import { SpieleNeu } from './SpieleNeu';

function zeige(me: Me = { stats: [] } as unknown as Me): HTMLElement {
  const nichts = vi.fn();
  return render(
    <SpieleNeu me={me} offen={null} onOeffne={nichts} onPick={nichts} onSolo={nichts} onBald={nichts} onSammlung={nichts} />,
  ).container;
}

afterEach(() => { cleanup(); setzeUmfang(null); spiele.length = 0; });

const spiel = (id: string): GameSummary => ({ id, nameKey: `game.${id}`, availability: 'playable', seatCounts: [2], votes: 0 });
const abschnitte = (seite: HTMLElement): string[] => [...seite.querySelectorAll('.hb-spiele-rolle h2')].map((h) => h.textContent ?? '');

it('Schuhkarton steht mit Titel, Zeile und Bild im Verzeichnis und führt auf seine Seite', async () => {
  setzeUmfang(['schuhkarton']);
  const seite = zeige();
  const kachel = await waitFor(() => { const k = seite.querySelector('[data-schuhkarton]'); if (!k) throw new Error('fehlt'); return k; });
  expect(kachel.getAttribute('href')).toBe('/schuhkarton');
  expect(kachel.textContent).toBe('Schuhkarton1–8 · Raus, bevor die Hand zugreift');
  expect(kachel.querySelector('span')!.getAttribute('style')).toContain('/schuhkarton/titel.svg');
});

it('ohne Freigabe fehlt die Kachel', async () => {
  setzeUmfang(['flying-bro']);
  const seite = zeige();
  await new Promise((r) => setTimeout(r, 50));
  expect(seite.querySelector('[data-schuhkarton]')).toBeNull();
});

it('unter „Alle“ steht er ganz oben in „Neu“, vor den Favoriten und nur einmal', async () => {
  spiele.push(spiel('feldherr'));
  setzeUmfang(['schuhkarton', 'feldherr']);
  const seite = zeige(probeKonto({ vorlieben: { favoriten: ['feldherr'], schnellspiel: null } }));
  await waitFor(() => expect(abschnitte(seite)).toContain('Favoriten1'));
  expect(abschnitte(seite).slice(0, 2)).toEqual(['Neu1', 'Favoriten1']);
  expect(abschnitte(seite)).toContain('Echtzeit1');
  const kacheln = seite.querySelectorAll('[data-schuhkarton]');
  expect(kacheln).toHaveLength(1);
  expect(kacheln[0]!.closest('section')!.querySelector('h2')!.textContent).toBe('Neu1');
});

it('unter „Echtzeit“ bleibt er zu finden, ohne den Abschnitt „Neu“', async () => {
  spiele.push(spiel('feldherr'));
  setzeUmfang(['schuhkarton', 'feldherr']);
  const seite = zeige();
  fireEvent.click(await screen.findByRole('tab', { name: 'Echtzeit' }));
  expect(abschnitte(seite)[0]).toBe('Echtzeit2');
  expect(abschnitte(seite)).not.toContain('Neu1');
  expect(seite.querySelectorAll('[data-schuhkarton]')).toHaveLength(1);
});

it('ohne Freigabe fehlt auch der Abschnitt „Neu“', async () => {
  spiele.push(spiel('feldherr'));
  setzeUmfang(['feldherr']);
  const seite = zeige();
  await waitFor(() => expect(abschnitte(seite)).toContain('Echtzeit1'));
  expect(abschnitte(seite)).not.toContain('Neu1');
});

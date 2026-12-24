import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Me } from '../api';
import { setzeUmfang } from '../umfang';

/*
 * Der Schuhkarton hat keinen Tisch und steht deshalb nicht in der Liste des Servers: Fehlt die Kachel hier, findet ihn im
 * Spieleverzeichnis niemand, und zeigt sie sich ohne Freigabe, führt sie in der Produktion auf eine gesperrte Seite.
 */
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, games: () => Promise.resolve([]) } };
});

import { SpieleNeu } from './SpieleNeu';

function zeige(): HTMLElement {
  const nichts = vi.fn();
  return render(
    <SpieleNeu me={{ stats: [] } as unknown as Me} offen={null} onOeffne={nichts} onPick={nichts} onSolo={nichts} onBald={nichts} onSammlung={nichts} />,
  ).container;
}

afterEach(() => { cleanup(); setzeUmfang(null); });

it('Schuhkarton steht mit Titel, Zeile und Bild im Verzeichnis und führt auf seine Seite', async () => {
  setzeUmfang(['schuhkarton']);
  const seite = zeige();
  const kachel = await waitFor(() => { const k = seite.querySelector('[data-schuhkarton]'); if (!k) throw new Error('fehlt'); return k; });
  expect(kachel.getAttribute('href')).toBe('/schuhkarton');
  expect(kachel.textContent).toBe('Schuhkarton1–4 · Raus, bevor die Hand zugreift');
  expect(kachel.querySelector('span')!.getAttribute('style')).toContain('/schuhkarton/titel.svg');
});

it('ohne Freigabe fehlt die Kachel', async () => {
  setzeUmfang(['flying-bro']);
  const seite = zeige();
  await new Promise((r) => setTimeout(r, 50));
  expect(seite.querySelector('[data-schuhkarton]')).toBeNull();
});

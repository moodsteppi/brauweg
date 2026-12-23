import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Me } from '../api';
import { imUmfang, setzeUmfang } from '../umfang';

/*
 * Der Umfang der Ausgabe (`UMFANG` im Server, umfang.ts im Client): Was dort
 * fehlt, hat in der Auswahl keinen Einstieg — auch nicht unter „Kommt bald".
 * In der App geprüft, weil dort die Solo-Spiele stehen (`inApp` steht beim
 * Laden von laufzeit.ts fest, daher eine eigene Datei).
 */

vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return { ...echt, inApp: true };
});

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  const { imUmfang: frei } = await vi.importActual<typeof import('../umfang')>('../umfang');
  const spiel = (id: string, availability: 'playable' | 'preview', abstimmbar = false) => ({
    id,
    nameKey: `game.${id}`,
    availability,
    seatCounts: [2],
    votes: 0,
    abstimmbar,
  });
  return {
    ...echt,
    api: {
      ...echt.api,
      /*
       * Wie `/api/games` für die App (registry.ts, spieleFuer und
       * abstimmModiFuer): Was nicht im Umfang steht, fehlt ganz; ein
       * angekündigter Modus braucht zusätzlich `abstimmung`. Der Mehrkampf
       * fehlt immer — er ist seit dem 28.11.2026 spielbar und steht nicht mehr
       * in der Liste. Bis zum 23.12.2026 lieferte dieser Mock Vorschauen
       * trotz Umfang und verdeckte so das leere „Kommt bald 0".
       */
      games: () =>
        Promise.resolve([
          ...[
            spiel('doppelkopf', 'playable'),
            spiel('wizard', 'playable'),
            spiel('eiland', 'preview'),
            spiel('schafkopf', 'preview', true),
          ].filter((g) => frei(g.id)),
          ...(frei('abstimmung') && frei('prosubway') ? [{ ...spiel('prosubway', 'preview', true), nameKey: 'modus.prosubway' }] : []),
        ]),
    },
  };
});

import { SpieleNeu } from './SpieleNeu';

const me = { stats: [] } as unknown as Me;

function zeige() {
  render(
    <SpieleNeu
      me={me}
      offen={null}
      onOeffne={vi.fn()}
      onPick={vi.fn()}
      onSolo={vi.fn()}
      onBald={vi.fn()}
      onSammlung={vi.fn()}
    />,
  );
}

afterEach(() => {
  cleanup();
  setzeUmfang(null);
});

describe('Umfang im Client', () => {
  it('ohne Liste (null oder ein Server, der das Feld nicht kennt) ist alles an', () => {
    setzeUmfang(null);
    expect(imUmfang('browort')).toBe(true);
    setzeUmfang(undefined);
    expect(imUmfang('clankrieg')).toBe(true);
    setzeUmfang(['doppelkopf']);
    expect(imUmfang('doppelkopf')).toBe(true);
    expect(imUmfang('browort')).toBe(false);
  });

  it('ohne Umfang stehen Kartenmanufaktur und Browort unter „Allein"', async () => {
    zeige();
    expect(await screen.findByText('Kartenmanufaktur')).toBeTruthy();
    expect(screen.getByText('Browort')).toBeTruthy();
  });

  it('was nicht im Umfang steht, hat keinen Einstieg', async () => {
    setzeUmfang(['doppelkopf', 'browort']);
    zeige();
    expect(await screen.findByText('Browort')).toBeTruthy();
    expect(screen.queryByText('Kartenmanufaktur')).toBeNull();
  });

  it('ohne Umfang (staging) steht „Kommt bald" mit allen Bald-Spielen da', async () => {
    zeige();
    const kopf = await screen.findByRole('button', { name: /Kommt bald/ });
    expect(screen.getByRole('tab', { name: 'Kommt bald' })).toBeTruthy();
    expect(kopf.textContent).toContain('3');
    fireEvent.click(kopf);
    for (const name of ['Eiland', 'Schafkopf', 'Pro-Subway']) expect(screen.getByRole('group', { name })).toBeTruthy();
  });

  it('ohne Solo-Spiele im Umfang fehlt „Allein", ohne Ankündigungen auch „Kommt bald"', async () => {
    setzeUmfang(['doppelkopf']);
    zeige();
    expect(await screen.findByText('Doppelkopf')).toBeTruthy();
    expect(screen.queryByText('Allein')).toBeNull();
    // Weder Chip noch Abschnitt: „Kommt bald 0" führte auf eine leere Liste.
    expect(screen.queryByText(/Kommt bald/)).toBeNull();
  });

  it('mit Ankündigungen im Umfang zeigt „Kommt bald" genau diese', async () => {
    setzeUmfang(['doppelkopf', 'schafkopf', 'prosubway']);
    zeige();
    const kopf = await screen.findByRole('button', { name: /Kommt bald/ });
    expect(screen.getByRole('tab', { name: 'Kommt bald' })).toBeTruthy();
    expect(kopf.textContent).toContain('1');
    fireEvent.click(kopf);
    expect(screen.getByRole('group', { name: 'Schafkopf' })).toBeTruthy();
    expect(screen.queryByText('Eiland')).toBeNull();
    // Ein angekündigter Modus kommt nur mit `abstimmung` vom Server.
    expect(screen.queryByText('Pro-Subway')).toBeNull();
  });
});

describe('Pinguin-Kegeln als BroRemote-Spiel folgt dem Umfang', () => {
  it('fehlt in der Produktion (Umfang ohne kegeln), steht auf staging (ohne Umfang)', async () => {
    setzeUmfang(['doppelkopf', 'wizard']);
    zeige();
    fireEvent.click(await screen.findByRole('tab', { name: 'BroRemote' }));
    expect(screen.queryByRole('link', { name: /Pinguin-Kegeln/ })).toBeNull();
    expect(screen.getByRole('link', { name: /BroTanks/ })).toBeTruthy();
    cleanup();
    setzeUmfang(null);
    zeige();
    fireEvent.click(await screen.findByRole('tab', { name: 'BroRemote' }));
    expect(screen.getByRole('link', { name: /Pinguin-Kegeln/ })).toHaveAttribute('href', '/broremote?spiel=kegeln');
    expect(imUmfang('kegeln')).toBe(true);
  });
});

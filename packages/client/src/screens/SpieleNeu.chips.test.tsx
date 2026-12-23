import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Me } from '../api';

/*
 * Die Chip-Leiste des Reiters „Spiele" (Abnahme-Probe 3d2e54c6, 24.10.2026):
 * Mit UMFANG zeigte die Webseite weiter „Trinkspiele" und „Echtzeit", und ein
 * Tipp darauf führte auf eine leere Seite. Geprüft wird die herausgezogene
 * Funktion für beide Plattformen und einmal der Bildschirm auf der Webseite.
 */

/** So liefert der Server `/api/games` mit UMFANG an die Webseite: was nicht im Umfang steht, fällt heraus. */
const MIT_UMFANG = ['doppelkopf', 'skat', 'filler', 'brochess'];
/** Ohne UMFANG ist auf der Webseite jedes Spiel mit Modul spielbar (FREIGABE im Server). */
const OHNE_UMFANG = [
  'doppelkopf', 'skat', 'wizard', 'cambio', 'easypoker', 'partykiste', 'mememory', 'filler',
  'eiland', 'feldherr', 'tafelrunde', 'golf', 'brocooked', 'brochess',
];

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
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
      games: () =>
        Promise.resolve([
          ...MIT_UMFANG.map((id) => spiel(id, 'playable')),
          // Ein echtes Vorschau-Spiel macht keinen Chip, auch wenn es spielbar aussähe.
          spiel('werwolf', 'preview', true),
        ]),
    },
  };
});

import { chipsFuer, SpieleNeu } from './SpieleNeu';

const titel = (chips: readonly { titel: string }[]): string[] => chips.map((c) => c.titel);

afterEach(cleanup);

describe('Chips im Reiter „Spiele"', () => {
  it('(a) Webseite mit UMFANG: keine Trinkspiele, kein Echtzeit, kein „Kommt bald"', () => {
    expect(titel(chipsFuer(MIT_UMFANG, false, 0))).toEqual(['BroRemote', 'Kartenspiele', 'Denken & Strategie']);
  });

  it('(b) Webseite ohne UMFANG: alle Kategorien wie vorher', () => {
    expect(titel(chipsFuer(OHNE_UMFANG, false, 6))).toEqual([
      'BroRemote',
      'Kartenspiele',
      'Partykiste',
      'Echtzeit',
      'Denken & Strategie',
    ]);
  });

  it('(c) App ohne UMFANG: belegte Kategorien und „Kommt bald" dahinter', () => {
    // Die erste iOS-Fassung, wie in SpieleNeu.app.test.tsx.
    expect(titel(chipsFuer(['doppelkopf', 'skat', 'partykiste', 'filler', 'brochess'], true, 12))).toEqual([
      'BroRemote',
      'Kartenspiele',
      'Partykiste',
      'Denken & Strategie',
      'Kommt bald',
    ]);
  });

  it('(d) App mit UMFANG: „Kommt bald" nur, wenn der Umfang Ankündigungen enthält', () => {
    expect(titel(chipsFuer(MIT_UMFANG, true, 0))).toEqual(['BroRemote', 'Kartenspiele', 'Denken & Strategie']);
    expect(titel(chipsFuer(MIT_UMFANG, true, 1))).toEqual(['BroRemote', 'Kartenspiele', 'Denken & Strategie', 'Kommt bald']);
  });

  it('auf der Webseite führt kein Chip ins Leere', async () => {
    render(
      <SpieleNeu
        me={{ stats: [] } as unknown as Me}
        offen={null}
        onOeffne={vi.fn()}
        onPick={vi.fn()}
        onSolo={vi.fn()}
        onBald={vi.fn()}
        onSammlung={vi.fn()}
      />,
    );
    const leiste = await screen.findByRole('tablist', { name: 'Kategorien' });
    const chips = within(leiste).getAllByRole('tab');
    expect(chips.map((c) => c.textContent)).toEqual(['Alle', 'BroRemote', 'Kartenspiele', 'Denken', 'Allein']);
    fireEvent.click(within(leiste).getByRole('tab', { name: 'BroRemote' }));
    expect(screen.getByRole('link', { name: /Bro Building Battle/ })).toHaveAttribute('href', '/broremote?spiel=building');
    expect(screen.getByRole('link', { name: /BroTanks/ })).toHaveAttribute('href', '/broremote?spiel=brotanks');
    // Seit dem 30.11.2026 auch Pinguin-Kegeln (ohne UMFANG, wie staging; siehe SpieleNeu.umfang.test.tsx).
    expect(screen.getByRole('link', { name: /Pinguin-Kegeln/ })).toHaveAttribute('href', '/broremote?spiel=kegeln');
    // Seit dem 07.12.2026 auch das Kartrennen (ebenfalls nur ohne UMFANG bzw. mit `kart` darin).
    expect(screen.getByRole('link', { name: /Pinguin-Kartrennen/ })).toHaveAttribute('href', '/broremote?spiel=kart');
    expect(document.querySelectorAll('.hb-spiele-rolle .hb-sk')).toHaveLength(4);
    for (const chip of chips.slice(1)) {
      fireEvent.click(chip);
      expect(document.querySelectorAll('.hb-spiele-rolle .hb-sk').length).toBeGreaterThan(0);
    }
  });
});

it('Ice Clash steht als quadratische Kachel unter Denken, auch ohne Kartenmodule', async () => {
  expect(chipsFuer([], false, 0).map(c=>c.id)).toContain('denken');
  render(<SpieleNeu me={{stats:[]} as unknown as Me} offen={null} onOeffne={vi.fn()} onPick={vi.fn()} onSolo={vi.fn()} onBald={vi.fn()} onSammlung={vi.fn()}/>);
  const chip=await screen.findByRole('tab',{name:'Denken'});
  fireEvent.click(chip);
  const link=screen.getByRole('link',{name:/Bro Ice Clash/});
  expect(link).toHaveAttribute('href','/ice-clash');
  expect(link).toHaveClass('hb-sk');
  expect(document.querySelector('.hb-broremote[href="/ice-clash"]')).toBeNull();
});

it('BroTanks Online steht in Strategie und Online-Arena, BroRemote bleibt separat', async () => {
  render(<SpieleNeu me={{stats:[]} as unknown as Me} offen={null} onOeffne={vi.fn()} onPick={vi.fn()} onSolo={vi.fn()} onBald={vi.fn()} onSammlung={vi.fn()}/>);
  const links = await screen.findAllByRole('link', {name:/BroTanks Online/});
  expect(links).toHaveLength(2);
  links.forEach(link => expect(link).toHaveAttribute('href','/tanks-online'));
  expect(links[1].closest('section')).toHaveTextContent('Online-Arena');
  fireEvent.click(screen.getByRole('tab',{name:'Denken'}));
  expect(screen.getByRole('link',{name:/BroTanks Online/})).toHaveAttribute('href','/tanks-online');
});

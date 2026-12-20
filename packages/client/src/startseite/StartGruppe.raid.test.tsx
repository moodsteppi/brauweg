import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { RAID_TEAMS, type Modus } from './lobby';
import { ModusBlatt } from './StartGruppe';

/*
 * Göttingen Raid im Modus-Blatt (Robin, 20.12.2026: „Solo Duo Trio Squads muss man … so wie
 * sonst einstellen können, das extra Menü war dafür nicht gedacht“): Die Teamgröße steht als
 * Chips an der Stelle von Bots/Online und geht als `art` mit der Wahl hinaus.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const RAID: Modus = { spiel: 'raid', name: 'Göttingen Raid', kategorie: 'echtzeit', ziel: '/raid/', min: 1, max: 24, arten: RAID_TEAMS };

function zeige(art?: string): ReturnType<typeof vi.fn> {
  const onWahl = vi.fn();
  render(<ModusBlatt fehler="" katalog={[RAID]} gruppe={2} modus={{ spiel: 'raid', art }} gedaechtnis={{}} auffuellen="online" onWahl={onWahl} onZu={() => {}} />);
  return onWahl;
}

it('ohne Wahl ist Squad gesetzt, nicht die erste Art', () => {
  const onWahl = zeige();
  expect(screen.getByRole('radio', { name: 'Squad spielen' }).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  expect(onWahl.mock.calls[0]![0]).toMatchObject({ spiel: 'raid', art: 'squad' });
});

it('Duo wählen geht als art hinaus, ohne Bots/Online und ohne Regelknopf', () => {
  const onWahl = zeige('squad');
  expect(screen.queryByRole('radio', { name: 'Mit Bots auffüllen' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Regeln/ })).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: 'Duo spielen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  expect(onWahl.mock.calls[0]![0]).toMatchObject({ spiel: 'raid', art: 'duo' });
});

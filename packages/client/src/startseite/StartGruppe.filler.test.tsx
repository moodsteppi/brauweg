import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import type { Modus } from './lobby';
import { ModusBlatt, istFillerVier, type StartWahl } from './StartGruppe';

/*
 * Farbduell im Dialog „Modus wählen" (Ueberarbeitung vom 06.12.2026):
 * Punkt 6 — „Zu viert" ist ein eigener fuenfter Knopf und startet Extreme
 * mit vier Sitzen; Punkt 2 — der Name der Spielart steht nicht doppelt.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const FILLER: Modus = {
  spiel: 'filler',
  name: 'Farbduell',
  kategorie: 'denken',
  min: 2,
  max: 2,
  arten: [
    { id: 'nebel', name: 'Nebel' },
    { id: 'klar', name: 'Normal' },
    { id: 'build', name: 'Build' },
    { id: 'extreme', name: 'Extreme' },
  ],
};

function zeige(gruppe = 1, gedaechtnis: Record<string, StartWahl> = {}): ReturnType<typeof vi.fn> {
  const onWahl = vi.fn();
  render(
    <ModusBlatt
      fehler=""
      katalog={[FILLER]}
      gruppe={gruppe}
      modus={{ spiel: 'filler', art: 'nebel' }}
      gedaechtnis={gedaechtnis}
      auffuellen="bots"
      onWahl={onWahl}
      onZu={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Regeln auswählen' }));
  return onWahl;
}

it('„Zu viert" ist der fuenfte Knopf und startet Extreme mit vier Sitzen', () => {
  const onWahl = zeige();
  const knoepfe = screen.getAllByRole('radio').filter((k) => k.closest('[aria-label="Spielart"]'));
  expect(knoepfe.map((k) => k.getAttribute('aria-label'))).toEqual(['Nebel', 'Normal', 'Build', 'Extreme', 'Zu viert']);

  fireEvent.click(screen.getByRole('radio', { name: 'Zu viert' }));
  expect(screen.getByRole('radio', { name: 'Zu viert' })).toHaveAttribute('aria-checked', 'true');
  // Extreme leuchtet NICHT mit, obwohl dieselbe Spielart dahintersteht.
  expect(screen.getByRole('radio', { name: 'Extreme' })).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByText(/Extreme gegen drei Gegner/)).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  expect(onWahl).toHaveBeenCalledWith(expect.objectContaining({ spiel: 'filler', art: 'extreme', sitze: 4 }), 'bots');
  expect(istFillerVier(onWahl.mock.calls[0]![0])).toBe(true);
});

it('Extreme bleibt Extreme zu zweit', () => {
  const onWahl = zeige();
  fireEvent.click(screen.getByRole('radio', { name: 'Zu viert' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Extreme' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  expect(onWahl.mock.calls[0]![0]).not.toHaveProperty('sitze');
});

it('zu dritt passt „Zu viert", zu zweit Extreme', () => {
  zeige(3);
  fireEvent.click(screen.getByRole('radio', { name: 'Zu viert' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  expect(screen.getByRole('button', { name: 'Auswählen' })).not.toBeDisabled();
});

it('die Vorschau nennt die Spielart nicht noch einmal (der Knopf traegt sie schon)', () => {
  zeige();
  expect(document.querySelector('.sg-artvorschau strong')).toBeNull();
  expect(document.querySelector('.sg-artvorschau p')?.textContent).toMatch(/Ideal zum Einstieg/);
});

it('das Regelgedaechtnis trennt Extreme und „Zu viert" nur ueber die Sitze', () => {
  // Zuletzt zu viert mit eigenen Regeln gespielt: Beides liegt unter `filler:extreme`.
  const gemerkt: StartWahl = { spiel: 'filler', art: 'extreme', sitze: 4, eigeneRegeln: true, config: { farbenZuViert: { extreme: 9 } } };
  const onWahl = zeige(1, { 'filler:extreme': gemerkt });
  fireEvent.click(screen.getByRole('radio', { name: 'Extreme' }));
  expect(screen.getByRole('radio', { name: 'Extreme' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: 'Zu viert' })).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(screen.getByRole('radio', { name: 'Zu viert' }));
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  fireEvent.click(screen.getByRole('button', { name: 'Auswählen' }));
  expect(onWahl).toHaveBeenCalledWith(expect.objectContaining({ art: 'extreme', sitze: 4, eigeneRegeln: true }), 'bots');
});

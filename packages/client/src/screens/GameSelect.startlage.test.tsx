import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Der Hub sagt der neuen Startseite, ob gerade ein anderer Reiter offen ist oder
 * etwas über ihr liegt. Davon hängt ab, ob man den Hinweis zum Raid in der App
 * überhaupt sieht; er kommt nur einmal. Was die Seite daraus macht, prüft
 * StartGruppe.rueckmeldung.test.tsx. Hier zählt nur, dass die Auskunft am echten
 * Hub stimmt, darum steht an ihrer Stelle ein Platzhalter.
 */

vi.mock('../startseite/StartGruppe', () => ({
  StartGruppe: ({ weggeschoben, verdeckt }: { weggeschoben?: boolean; verdeckt?: boolean }) => (
    <output data-testid="start">{`weggeschoben: ${weggeschoben}, verdeckt: ${verdeckt}`}</output>
  ),
}));
vi.mock('./Clan', () => ({ Clan: () => <p>Clan</p> }));
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      me: () => Promise.resolve(probeKonto()),
      games: () => Promise.resolve([]),
      weg: () => Promise.reject(new Error('kein Trophäenweg')),
    },
  };
});
// vitest.setup.ts stellt für die alten Hub-Tests die alte Startseite ein; hier geht es um die neue.
vi.mock('../startseite/schalter', async () => {
  const echt = await vi.importActual<typeof import('../startseite/schalter')>('../startseite/schalter');
  return { ...echt, startseiteNeu: true };
});

import { t } from '../i18n';
import { GameSelect } from './GameSelect';
import { probeKonto } from './probe-konto';

afterEach(cleanup);

const start = (): string | null => screen.getByTestId('start').textContent;
const reiter = (name: string): HTMLElement => screen.getByLabelText(name, { selector: 'button.hb-tab' });

it('der Start erfährt, ob ein anderer Reiter offen ist und ob etwas über ihm liegt', async () => {
  render(
    <GameSelect
      me={probeKonto()}
      onPick={vi.fn()}
      onSolo={vi.fn()}
      onResume={vi.fn()}
      onThemeChange={vi.fn()}
      onAvatarChange={vi.fn()}
      onShowProfile={vi.fn()}
      onSignOut={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
  // Die Startseite lädt nach; auf einem vollen Rechner dauert das länger als die voreingestellte Sekunde.
  await screen.findByTestId('start', {}, { timeout: 20_000 });
  expect(start()).toBe('weggeschoben: false, verdeckt: false');

  fireEvent.click(reiter(t('rahmen.reiter.clan')));
  expect(start()).toBe('weggeschoben: true, verdeckt: false');

  fireEvent.click(reiter(t('rahmen.reiter.spielen')));
  expect(start()).toBe('weggeschoben: false, verdeckt: false');

  fireEvent.click(screen.getByLabelText(/^Trophäenweg öffnen/, { selector: 'button' }));
  expect(start()).toBe('weggeschoben: false, verdeckt: true');
});

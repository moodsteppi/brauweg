import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die neue Startseite (StartGruppe) führt ihre Blätter selbst. GameSelect sah
 * sie bis zum 27.12.2026 nicht, und die Frage „Zurück an den Tisch?“ legte sich
 * mitten über Moduswahl, Freunde oder Kalender. Geprüft wird die Meldung
 * zwischen beiden am echten Hub, nicht der Rückruf für sich.
 */

const a = vi.hoisted(() => {
  const probe = { art: 'probe', abruf: null as unknown, neu: () => {}, setze: () => {} };
  return { me: vi.fn(), kalender: vi.fn(), probe, gruppe: probe };
});

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: { ...echt.api, me: a.me, kalender: a.kalender, games: () => Promise.resolve([]) },
  };
});
// vitest.setup.ts stellt für die alten Hub-Tests die alte Startseite ein; hier geht es um die neue.
vi.mock('../startseite/schalter', async () => {
  const echt = await vi.importActual<typeof import('../startseite/schalter')>('../startseite/schalter');
  return { ...echt, startseiteNeu: true };
});
vi.mock('../startseite/echteGruppe', async () => {
  const echt = await vi.importActual<typeof import('../startseite/echteGruppe')>('../startseite/echteGruppe');
  return { ...echt, useEchteGruppe: () => a.gruppe };
});

import type { ActiveTable, KalenderSicht, Me } from '../api';
import { t } from '../i18n';
import { GameSelect } from './GameSelect';
import { probeKonto } from './probe-konto';

const LAEUFT: ActiveTable = { tableId: 't1', gameId: 'doppelkopf', status: 'running', paused: false, visibility: 'public', maxRounds: 8, seats: 4 };
const KONTO: Me = probeKonto({ activeTable: LAEUFT });
const KALENDER = {
  aktiv: true,
  tag: 3,
  tueren: [
    { tag: 1, zustand: 'offen', spiel: 'doppelkopf' },
    { tag: 2, zustand: 'offen', spiel: 'browort' },
    { tag: 3, zustand: 'heute', spiel: 'skat' },
  ],
} as KalenderSicht;

// Die Startseite lädt nach; auf einem vollen Rechner dauert das länger als die voreingestellte Sekunde.
const GEDULD = { timeout: 20_000 };

async function zeige(konto: Me = KONTO): Promise<void> {
  render(
    <GameSelect
      me={konto}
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
  await screen.findByLabelText('Freunde', { selector: 'button' }, GEDULD);
}

/*
 * Gesucht wird über Beschriftung und Text statt über die Rolle: Die Rollensuche
 * rechnet auf der vollen Startseite jedes Element durch, und auf einem
 * ausgelasteten Rechner riss der Kalenderfall daran die 30-Sekunden-Grenze.
 */
const knopf = (name: string): HTMLElement => screen.getAllByLabelText(name, { selector: 'button' })[0]!;
const blattMit = (name: string): HTMLElement | null => screen.queryByLabelText(name, { selector: '[role="dialog"]' });
const frage = (): HTMLElement | null => screen.queryByText('Ja, zurück an den Tisch');
const spaeterAntworten = async (): Promise<void> => { fireEvent.click(await screen.findByText('Nein, später')); };
const wiederDa = (): Promise<void> => act(async () => { document.dispatchEvent(new Event('visibilitychange')); });

beforeEach(() => {
  a.me.mockResolvedValue(KONTO);
  a.kalender.mockRejectedValue(new Error('kein Kalender'));
  a.gruppe = a.probe;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe('Frage „Zurück an den Tisch?“ über den Blättern der neuen Startseite', () => {
  it('kommt ohne offenes Blatt sofort, auch nach dem Wiedereinblenden', async () => {
    await zeige();
    await spaeterAntworten();
    expect(frage()).toBeNull();
    await wiederDa();
    expect(frage()).toBeInTheDocument();
  });

  it('wartet hinter einem offenen Blatt auf eine späte Antwort von /api/me', async () => {
    let antworten: (konto: Me) => void = () => {};
    a.me.mockReturnValue(new Promise<Me>((fertig) => { antworten = fertig; }));
    await zeige();
    fireEvent.click(knopf('Freunde'));
    const blatt = blattMit('Freunde')!;

    await act(async () => antworten(KONTO));
    expect(frage()).toBeNull();

    fireEvent.click(within(blatt).getByLabelText('Zurück'));
    expect(frage()).toBeInTheDocument();
  });

  it('wartet beim Wiedereinblenden hinter der Moduswahl', async () => {
    await zeige();
    await spaeterAntworten();
    fireEvent.click(knopf('Modus ändern'));
    const blatt = document.querySelector<HTMLElement>('[role="dialog"]')!;
    await wiederDa();
    expect(frage()).toBeNull();
    fireEvent.click(within(blatt).getAllByLabelText('Schließen')[0]!);
    expect(frage()).toBeInTheDocument();
  });

  it('wartet hinter dem Adventskalender, und Escape schließt ihn beim ersten Druck', async () => {
    // Das heutige Türchen gilt als gesehen, sonst läge die Tagestür mit davor.
    window.localStorage.setItem('brauweg.kalender.gesehen', '3');
    a.kalender.mockResolvedValue(KALENDER);
    await zeige();
    await spaeterAntworten();
    fireEvent.click(await screen.findByLabelText(/^Adventskalender/, { selector: 'button' }, GEDULD));
    expect(blattMit('Adventskalender')).toBeInTheDocument();
    await wiederDa();
    expect(frage()).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(blattMit('Adventskalender')).toBeNull();
    expect(frage()).toBeInTheDocument();
  });

  it('wartet hinter dem Vorschlag eines Mitglieds, und Escape schließt ihn beim ersten Druck', async () => {
    const mitglied = { bereit: false, online: true, emote: null, skin: null };
    a.gruppe = {
      ...a.probe,
      art: 'echt',
      abruf: {
        gruppe: {
          id: 'g1', code: 'AB2CD', ich: 'k1', fuehrt: 'k1', modus: { spiel: 'skat', art: null }, auffuellen: 'bots', countdownRest: null, tisch: null, suche: null,
          mitglieder: [
            { ...mitglied, id: 'k1', name: 'Eisvogel' },
            { ...mitglied, id: 'k2', name: 'Tom', vorschlag: { nr: 3, spiel: 'doppelkopf', art: null, auffuellen: 'online' } },
          ],
        },
        einladungen: [],
        freunde: [],
      },
    };
    await zeige();
    await spaeterAntworten();
    fireEvent.click(await screen.findByLabelText(/^Tom schlägt .* vor$/, { selector: 'button' }, GEDULD));
    const fenster = (): HTMLElement | null => document.querySelector('.sg-vorschlag-fenster');
    expect(fenster()).toBeInTheDocument();
    await wiederDa();
    expect(frage()).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(fenster()).toBeNull();
    expect(frage()).toBeInTheDocument();
  });

  it('wartet hinter der Tagestür, die beim ersten Besuch am Tag von selbst aufgeht', async () => {
    a.kalender.mockResolvedValue(KALENDER);
    let antworten: (konto: Me) => void = () => {};
    a.me.mockReturnValue(new Promise<Me>((fertig) => { antworten = fertig; }));
    await zeige();
    const spaeter = await screen.findByText(t('kalender.spaeter'), {}, GEDULD);
    await act(async () => antworten(KONTO));
    expect(frage()).toBeNull();
    fireEvent.click(spaeter);
    expect(frage()).toBeInTheDocument();
  });
});

describe('Feier zum Lern-Meister', () => {
  it('bleibt stehen, wenn die Tagestür über ihr zugeht, und geht erst mit dem eigenen Knopf', async () => {
    const konto = probeKonto({ lernen: { serie: 7, heuteGespielt: true, belohnt: true, ziel: 7 } });
    a.me.mockResolvedValue(konto);
    a.kalender.mockResolvedValue(KALENDER);
    await zeige(konto);
    const feier = await screen.findByLabelText(t('lernen.meister'), { selector: '[role="dialog"]' }, GEDULD);
    // „Später“ steht in beiden Fenstern; hier ist das der Tagestür gemeint.
    const tuerZu = await waitFor(() => {
      const treffer = screen.getAllByText(t('kalender.spaeter')).find((k) => !feier.contains(k));
      if (!treffer) throw new Error('Die Tagestür ist noch nicht offen.');
      return treffer;
    }, GEDULD);
    fireEvent.click(tuerZu);
    expect(blattMit(t('lernen.meister'))).toBe(feier);
    fireEvent.click(within(feier).getByText(t('lernen.spaeter')));
    expect(blattMit(t('lernen.meister'))).toBeNull();
  });
});

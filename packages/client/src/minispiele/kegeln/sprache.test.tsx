import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KegelPrivat, Spieler } from '@brauweg/broremote-kern';
import KegelArena from '../../broremote/kegeln/KegelArena';
import { KegelController } from '../../broremote/kegeln/KegelController';
import { setzeSprachwahl } from '../../i18n';
import type { BuehneProps } from './Buehne';
import { FARBEN } from './farben';
import { KegelnLokal } from './Lokal';

/** Ersatz für die 3D-Halle: Der erste Spieler räumt jedes Mal alles ab, die anderen treffen nichts. */
vi.mock('./Buehne', () => ({
  Buehne({ wurf, tafel, onBereit, onWurfEnde }: BuehneProps) {
    useEffect(() => onBereit?.(), []);
    useEffect(() => {
      if (wurf) onWurfEnde(wurf.id, wurf.ballFarbe === FARBEN[0] ? wurf.vorher : 0);
    }, [wurf]);
    return <output>{tafel?.titel}</output>;
  },
}));

/** Wörter, die in keiner englischen Ansicht stehen dürfen. */
const DEUTSCH =
  /[äöüß]|\b(du|dein|deine|und|oder|durchgang|durchgänge|runde|spiel|spieler|wurf|wirft|kegel|zurück|mit|von|platz|punkte|mensch)\b/i;
const knopf = (name: string | RegExp) => screen.getByRole('button', { name });

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setzeSprachwahl('de');
});

describe('Kegeln an einem Gerät', () => {
  it.each([
    ['de', 'Pinguin-Kegeln', 'Du', 'Spieler 3', ['Mensch', 'Bot · Anfänger', 'Bot · Normal', 'Bot · Profi', 'Bot · Meister'], 'Deine Bestleistung hier: 87 Punkte'],
    ['en', 'Penguin Bowling', 'You', 'Player 3', ['Human', 'Bot · Beginner', 'Bot · Normal', 'Bot · Pro', 'Bot · Master'], 'Your personal best here: 87 points'],
  ] as const)('Aufstellung (%s)', (sprache, titel, ich, dritter, arten, best) => {
    setzeSprachwahl(sprache);
    localStorage.setItem('brauweg.kegeln.best', JSON.stringify({ 10: 87 }));
    const { container } = render(<KegelnLokal onBack={vi.fn()} />);
    expect(screen.getByRole('heading', { name: titel })).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')[0]).toHaveValue(ich);
    fireEvent.click(knopf(`+ ${arten[0]}`));
    expect(screen.getAllByRole('textbox')[2]).toHaveValue(dritter);
    expect(within(screen.getAllByRole('combobox')[0]!).getAllByRole('option').map((o) => o.textContent)).toEqual([...arten]);
    expect(screen.getByText(best)).toBeInTheDocument();
    if (sprache === 'en') {
      for (const name of ['Back', 'Remove Player 3', "Let's go", /^Short\s*5 frames$/, /^Classic\s*10 frames$/]) expect(knopf(name)).toBeInTheDocument();
      expect(screen.getByLabelText('Name of player 1')).toBeInTheDocument();
      expect(screen.getByLabelText('Type of player 1')).toBeInTheDocument();
      expect(container.textContent).not.toMatch(DEUTSCH);
    }
  });

  it.each([
    ['de', 'Du', 'Dubist dran', 'Durchgang 1/5', '1. Wurf', 'DU · DURCHGANG 1', 'Du bist dran', 'Spielstand anzeigen', 'Spielstand', 'Spieler'],
    ['en', 'You', 'Youare up', 'Frame 1/5', 'Ball 1', 'YOU · FRAME 1', "You're up", 'Show the score', 'Score', 'Player'],
  ] as const)('eigener Zug (%s)', (sprache, ich, schild, durchgang, wurf, tafel, banner, zeigen, tabelle, kopf) => {
    setzeSprachwahl(sprache);
    const { container } = render(
      <KegelnLokal onBack={vi.fn()} start={{ spieler: [{ name: ich, bot: null }, { name: 'Strike-Susi', bot: 'standard' }], durchgaenge: 5 }} />,
    );
    expect(container.querySelector('.kg-dran-text')).toHaveTextContent(schild);
    for (const text of [durchgang, wurf, tafel, banner]) expect(screen.getByText(text)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: zeigen })[0]!);
    expect(within(screen.getByRole('table', { name: tabelle })).getByRole('columnheader', { name: kopf })).toBeInTheDocument();
    if (sprache === 'en') {
      expect(screen.getByRole('application', { name: 'Bowling area: swipe the ball up' })).toBeInTheDocument();
      expect(within(screen.getByRole('note')).getAllByRole('listitem').map((l) => l.textContent)).toEqual([
        'Swipe up towards the pins: faster = harder',
        'Swipe at an angle to aim; the ball sits where your finger lands',
        'Swipe in a curve to add spin: the ball hooks',
      ]);
      expect(container.textContent).not.toMatch(DEUTSCH);
    }
  });

  /** Alle Sitze spielen Bots, damit die Runde ohne Wischen zu Ende geht. */
  function bisZumEnde(sprache: 'de' | 'en', namen: string[]) {
    vi.useFakeTimers();
    setzeSprachwahl(sprache);
    const { container } = render(
      <KegelnLokal onBack={vi.fn()} start={{ spieler: namen.map((name) => ({ name, bot: 'standard' as const })), durchgaenge: 5 }} />,
    );
    for (let i = 0; i < 60 && !screen.queryByRole('dialog'); i++) act(() => void vi.advanceTimersByTime(1000));
    return container;
  }
  it.each([
    ['de', ['Du', 'Strike-Susi'], 'Du gewinnst!'],
    ['de', ['Ada', 'Strike-Susi'], 'Ada gewinnt!'],
    ['en', ['You', 'Strike-Susi'], 'You win!'],
    ['en', ['Ada', 'Strike-Susi'], 'Ada wins!'],
  ] as const)('Endstand zu mehreren (%s, %s)', (sprache, namen, titel) => {
    const container = bisZumEnde(sprache, [...namen]);
    expect(screen.getByRole('heading', { name: titel })).toBeInTheDocument();
    if (sprache === 'en') {
      expect(screen.getByRole('dialog', { name: 'Result' })).toBeInTheDocument();
      expect(screen.getAllByText('GAME OVER').length).toBeGreaterThan(0);
      for (const name of ['Again', 'Change setup']) expect(knopf(name)).toBeInTheDocument();
      expect(container.textContent).not.toMatch(DEUTSCH);
    }
  });
  it('Endstand allein', () => {
    const container = bisZumEnde('en', ['Ada']);
    expect(screen.getByRole('heading', { name: /^\d+ points!$/ })).toBeInTheDocument();
    expect(screen.getByText('Short game')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(DEUTSCH);
  });
});

describe('Kegeln über BroRemote', () => {
  const kegel = (rest: Partial<KegelPrivat>): KegelPrivat => ({
    phase: 'warten', amZug: false, dran: 'Ada', zug: 1, stehend: 0x3ff, durchgang: 2, durchgaenge: 5,
    wurfImDurchgang: 0, punkte: 12, platz: 2, spielerzahl: 2, ...rest,
  });
  it.each([
    [{ phase: 'zielen', amZug: true, punkte: 1 }, "You're up!", 'Frame 2/5 · 1 point · Place 2', null],
    [{ phase: 'rollen' }, 'Your ball is rolling!', 'Frame 2/5 · 12 points · Place 2', 'Look at the big screen!'],
    [{}, 'Ada is up', 'Frame 2/5 · 12 points · Place 2', 'Ada is bowling right now.'],
    [{ phase: 'ende' }, 'Place 2', 'Frame 2/5 · 12 points · Place 2', 'The game is over. Look at the big screen.'],
    [{ phase: 'ende', gewonnen: true, platz: 1 }, 'You win! 🏆', 'Frame 2/5 · 12 points · Place 1', 'The game is over. Look at the big screen.'],
  ] as [Partial<KegelPrivat>, string, string, string | null][])('Handy auf Englisch: %o', (rest, kopf, stand, satz) => {
    setzeSprachwahl('en');
    const { container } = render(<KegelController kegel={kegel(rest)} senden={vi.fn()} />);
    for (const text of [kopf, stand, ...(satz ? [satz] : [])]) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText('The lane from above')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(DEUTSCH);
  });

  it('Fernseher auf Englisch', async () => {
    setzeSprachwahl('en');
    const bro = (id: string, name: string, verbunden = true): Spieler => ({ id, name, farbe: '#2f6bff', verbunden, bereit: true });
    const eingaben = { current: null };
    const arena = (verbunden: boolean, adaDa: boolean) => (
      <KegelArena id="r1" seed={1} spieler={[bro('a', 'Ada', adaDa), bro('b', 'Flo')]} verbunden={verbunden} durchgaenge={5}
        eingaben={eingaben} privat={vi.fn()} zurLobby={vi.fn()} />
    );
    const { container, rerender } = render(arena(false, true));
    expect(screen.getByText('Loading the bowling alley.')).toBeInTheDocument();
    expect(await screen.findByText('Reconnecting to the server …')).toBeInTheDocument();
    rerender(arena(true, false));
    expect(screen.getByText('Waiting for Ada … (a bot will bowl soon)')).toBeInTheDocument();
    rerender(arena(true, true));
    expect(screen.getByText('Ada is aiming on the phone')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(DEUTSCH);
  });
});

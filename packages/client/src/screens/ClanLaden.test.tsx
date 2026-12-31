import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, api, type ClubDetail } from '../api';
import { Clanwort } from '../browort/Clanwort';
import type { ClanwortAnsicht } from '../browort/sicht';
import { setzeUmfang } from '../umfang';
import { Clan } from './Clan';
import { ClanChat } from './ClanChat';
import { GEDULD_MS } from './ClanLaden';

/**
 * Laden und Fehler im Clan: Beides sah gleich aus („…", „Wird geladen…") und
 * blieb für immer stehen. Hier steht, dass ein Fehler als Fehler dasteht —
 * und dass der Knopf daran wirklich noch einmal fragt.
 */

const detail: ClubDetail = {
  id: 'c1',
  name: 'Die Asse',
  crest: 'wappen-1',
  motto: null,
  joinMode: 'open',
  minTrophies: 0,
  members: 1,
  maxMembers: 50,
  trophies: 0,
  myRole: 'admin',
  memberList: [],
  requests: [],
  defaultRuleSetId: null,
};
const kaputt = new ApiError('sonst', 'fehler.sonst', 500);
const nie = new Promise<never>(() => undefined);
const nochmal = (): HTMLElement => screen.getByRole('button', { name: 'Erneut versuchen' });

const clan = (clanId: string | null = 'c1') =>
  render(<Clan neu clanId={clanId} meId="ich" onBald={vi.fn()} onShowProfile={vi.fn()} onMeChange={vi.fn()} />);

beforeEach(() => {
  setzeUmfang(null);
  vi.spyOn(api, 'clubWar').mockRejectedValue(kaputt);
});
afterEach(() => {
  cleanup();
  setzeUmfang(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Clanhalle', () => {
  it('zeigt beim Laden Platzhalter und behauptet nichts über den Krieg', async () => {
    vi.spyOn(api, 'club').mockReturnValue(nie);
    clan();
    expect(screen.getByRole('status', { name: 'Wird geladen…' })).toBeInTheDocument();
    expect(screen.queryByText('Gerade läuft kein Krieg.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clanchat' })).toBeDisabled();
  });

  it('sagt bei einem Fehler, dass es einer ist, und lädt auf Knopfdruck neu', async () => {
    vi.spyOn(api, 'club').mockRejectedValueOnce(kaputt).mockResolvedValueOnce(detail);
    clan();
    expect(await screen.findByRole('alert')).toHaveTextContent('Dein Clan lässt sich gerade nicht laden.');
    fireEvent.click(nochmal());
    expect(await screen.findByRole('heading', { name: 'Die Asse' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // Nur auf der Webseite: der Platzhalter für die Clantruhe (App: ClanChat.test.tsx).
    expect(screen.getByText('Clantruhe')).toBeInTheDocument();
    // Der Krieg kam nicht: Das ist etwas anderes als „kein Krieg".
    expect(await screen.findByText('Der Stand lässt sich gerade nicht laden.')).toBeInTheDocument();
  });

  it('wartet nicht ewig — und nimmt eine späte Antwort trotzdem an', async () => {
    vi.useFakeTimers();
    let antworten: (d: ClubDetail) => void = () => undefined;
    vi.spyOn(api, 'club').mockReturnValue(new Promise((ok) => (antworten = ok)));
    clan();
    await act(async () => vi.advanceTimersByTime(GEDULD_MS - 100));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(200));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await act(async () => antworten(detail));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Die Asse' })).toBeInTheDocument();
  });

  it('lässt einen alten Fehler die neue Antwort nicht überschreiben', async () => {
    vi.useFakeTimers();
    let scheitern: (e: unknown) => void = () => undefined;
    vi.spyOn(api, 'club')
      .mockReturnValueOnce(new Promise((_, nein) => (scheitern = nein)))
      .mockResolvedValueOnce(detail);
    clan();
    await act(async () => vi.advanceTimersByTime(GEDULD_MS + 100));
    await act(async () => void fireEvent.click(nochmal()));
    await act(async () => scheitern(kaputt));
    expect(screen.getByRole('heading', { name: 'Die Asse' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Clansuche', () => {
  it('gibt einen Serverfehler nicht als „Noch kein Clan da" aus', async () => {
    vi.spyOn(api, 'clubs').mockRejectedValueOnce(kaputt).mockResolvedValue({ clubs: [], pending: [] });
    clan(null);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Clans lassen sich gerade nicht laden.');
    expect(screen.queryByText(/Noch kein Clan da/)).not.toBeInTheDocument();
    fireEvent.click(nochmal());
    expect(await screen.findByText(/Noch kein Clan da/)).toBeInTheDocument();
  });
});

describe('Clanchat', () => {
  const chat = () =>
    render(<ClanChat clubId="c1" meId="ich" darfLoeschen={false} onClose={vi.fn()} onShowProfile={vi.fn()} />);

  it('lädt auf Knopfdruck neu', async () => {
    vi.spyOn(api, 'clubMessages').mockRejectedValueOnce(kaputt).mockResolvedValue({ messages: [] });
    chat();
    expect(await screen.findByRole('alert')).toHaveTextContent('Der Chat ließ sich nicht laden.');
    fireEvent.click(nochmal());
    expect(await screen.findByText(/Noch|noch/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('nimmt den Fehler weg, sobald der Abgleich durchkommt', async () => {
    vi.useFakeTimers();
    vi.spyOn(api, 'clubMessages').mockRejectedValueOnce(kaputt).mockResolvedValue({ messages: [] });
    chat();
    await act(async () => undefined);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(3100));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Clanwort', () => {
  const name = 'W'.repeat(30);
  const warten = {
    tag: '2026-12-23',
    versuche: [],
    maxVersuche: 6,
    fertig: false,
    geloest: false,
    loesung: null,
    clubId: 'c1',
    phase: 'warten',
    waehler: { id: 'w', name },
    wahlBis: 12,
    zufall: false,
    rangliste: [],
    serie: { serie: 0, beste: 0, heuteGespielt: false, brauchtSchutz: false, schutzFrei: true },
  } as unknown as ClanwortAnsicht;

  it('lädt nach einem Fehler neu und kürzt im Satz nur den Namen', async () => {
    vi.spyOn(api, 'clanwort').mockRejectedValueOnce(kaputt).mockResolvedValue({ clanwort: warten });
    render(<Clanwort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Das Clanwort lässt sich gerade nicht laden.');
    fireEvent.click(nochmal());
    const namen = await screen.findAllByTitle(name);
    expect(namen).toHaveLength(2);
    for (const n of namen) expect(n).toHaveClass('bw-name');
    expect(namen[1]!.parentElement).toHaveTextContent(`${name} sucht gerade das Wort aus.`);
  });
});

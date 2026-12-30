import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das News-Fenster auf dem Start (30.12.2026), gerendert im echten Hub.
 *
 * Geprüft wird, was daran nerven oder verloren gehen könnte: dass es nur auf
 * dem Start erscheint und nie über einer Frage oder einem offenen Blatt, dass
 * jede News genau einmal kommt, dass kein Knopf ins Leere führt — und dass ein
 * Server ohne News (die Produktion vor dem Update) einfach nichts zeigt.
 */

const a = vi.hoisted(() => ({ me: vi.fn(), news: vi.fn(), newsGesehen: vi.fn() }));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: { ...echt.api, me: a.me, news: a.news, newsGesehen: a.newsGesehen, games: () => Promise.resolve([]) },
  };
});

import type { ActiveTable, Me, NewsAnzeige } from '../api';
import { setzeSprachwahl } from '../i18n';
import { GameSelect } from '../screens/GameSelect';
import { probeKonto } from '../screens/probe-konto';
import { newsVergessen } from './useNews';

const TISCH: ActiveTable = { tableId: 't1', gameId: 'doppelkopf', status: 'running', paused: false, visibility: 'public', maxRounds: 8, seats: 4 };

function meldung(mehr: Partial<NewsAnzeige> = {}): NewsAnzeige {
  return { id: 'n1', de: { titel: 'Kartrennen ist da', text: 'Ab heute fahrt ihr um die Wette.', knopf: null }, en: null, ziel: null, bild: null, ...mehr };
}

async function zeige(konto: Partial<Me> = {}, tab?: 'shop'): Promise<{ onPick: ReturnType<typeof vi.fn> }> {
  const me = probeKonto({ bereit: { truhen: 1, aufgaben: 2 }, ...konto });
  a.me.mockResolvedValue(me);
  const onPick = vi.fn();
  render(
    <GameSelect
      me={me}
      onPick={onPick}
      onSolo={vi.fn()}
      onResume={vi.fn()}
      onThemeChange={vi.fn()}
      onAvatarChange={vi.fn()}
      onShowProfile={vi.fn()}
      onSignOut={vi.fn()}
      onDeleted={vi.fn()}
      anfangsTab={tab}
    />,
  );
  await act(async () => {});
  return { onPick };
}

const fenster = (name = 'Kartrennen ist da'): HTMLElement | null => screen.queryByRole('dialog', { name });
const knopf = (name: string | RegExp): HTMLElement => screen.getByRole('button', { name });

beforeEach(() => {
  vi.clearAllMocks();
  newsVergessen();
  a.news.mockResolvedValue({ news: [meldung()] });
  a.newsGesehen.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
});

describe('News-Fenster', () => {
  it('zeigt die News auf dem Start und merkt sich das Schließen', async () => {
    await zeige();
    expect(fenster()).toHaveTextContent('Ab heute fahrt ihr um die Wette.');
    expect(a.newsGesehen).not.toHaveBeenCalled();

    fireEvent.click(knopf('Alles klar'));
    expect(fenster()).toBeNull();
    expect(a.newsGesehen).toHaveBeenCalledExactlyOnceWith('n1', false);
  });

  // Sonst zeichnet der Browser beim Öffnen sofort einen Fokusrahmen um den Knopf.
  it('holt den Fokus ins Fenster, aber nicht auf den Knopf', async () => {
    await zeige();
    expect(fenster()).toHaveFocus();
  });

  it('zeigt mehrere nacheinander', async () => {
    a.news.mockResolvedValue({ news: [meldung(), meldung({ id: 'n2', de: { titel: 'Zweite', text: 'b', knopf: null } })] });
    await zeige();
    expect(fenster('Zweite')).toBeNull();
    fireEvent.click(knopf('Alles klar'));
    expect(fenster('Zweite')).toBeInTheDocument();
  });

  it('kommt nach dem Schließen nicht wieder, auch wenn der Server das Merken verpasst hat', async () => {
    a.newsGesehen.mockRejectedValue(new Error('kein Netz'));
    await zeige();
    fireEvent.click(knopf('Alles klar'));
    cleanup();
    await zeige();
    expect(fenster()).toBeNull();
  });

  it('wartet, bis die Frage nach dem laufenden Tisch beantwortet ist', async () => {
    await zeige({ activeTable: TISCH });
    expect(screen.getByRole('dialog', { name: /Tisch|Runde/ })).toBeInTheDocument();
    expect(fenster()).toBeNull();
    fireEvent.click(knopf(/später/i));
    expect(fenster()).toBeInTheDocument();
  });

  it('legt sich nicht über ein offenes Blatt und nicht auf andere Reiter', async () => {
    let antworte: (w: { news: NewsAnzeige[] }) => void = () => undefined;
    a.news.mockReturnValue(new Promise((r) => { antworte = r; }));
    await zeige();
    fireEvent.click(knopf(/^Tagesaufgaben/));
    await act(async () => antworte({ news: [meldung()] }));
    expect(fenster()).toBeNull();
    cleanup();

    a.news.mockResolvedValue({ news: [meldung()] });
    await zeige({}, 'shop');
    expect(fenster()).toBeNull();
  });

  it('bleibt still, wenn der Server keine News kennt', async () => {
    a.news.mockRejectedValue(new Error('404'));
    await zeige();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('führt mit dem Knopf ins Spiel und zählt den Tipp', async () => {
    a.news.mockResolvedValue({ news: [meldung({ ziel: 'spiel:skat', de: { titel: 'Skat', text: 'x', knopf: 'Jetzt spielen' } })] });
    const { onPick } = await zeige();
    fireEvent.click(knopf('Jetzt spielen'));
    expect(onPick).toHaveBeenCalledWith('skat');
    expect(a.newsGesehen).toHaveBeenCalledExactlyOnceWith('n1', true);
    expect(screen.queryByRole('dialog', { name: 'Skat' })).toBeNull();
  });

  it('führt mit dem Knopf in einen Reiter, aber nur in einen, den es gibt', async () => {
    a.news.mockResolvedValue({
      news: [
        meldung({ ziel: 'reiter:cup', de: { titel: 'Cup', text: 'x', knopf: 'Zum Cup' } }),
        meldung({ id: 'n2', ziel: 'reiter:shop', de: { titel: 'Shop', text: 'x', knopf: 'Zum Shop' } }),
      ],
    });
    await zeige({ cup: false } as Partial<Me>);
    expect(screen.queryByRole('button', { name: 'Zum Cup' })).toBeNull();
    fireEvent.click(knopf('Alles klar'));
    fireEvent.click(knopf('Zum Shop'));
    await act(async () => {});
    expect(screen.getByRole('button', { name: /^Shop/, current: 'page' })).toBeInTheDocument();
  });

  it('öffnet Webadressen in einem neuen Fenster', async () => {
    a.news.mockResolvedValue({ news: [meldung({ ziel: 'https://example.org/a', de: { titel: 'Netz', text: 'x', knopf: 'Lesen' } })] });
    await zeige();
    const link = screen.getByRole('link', { name: 'Lesen' });
    expect(link).toHaveAttribute('href', 'https://example.org/a');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('zeigt Englisch, wo es eine Übersetzung gibt, sonst den deutschen Text', async () => {
    setzeSprachwahl('en');
    a.news.mockResolvedValue({ news: [meldung({ en: { titel: 'Kart racing is here', text: 'Race each other.', knopf: null } }), meldung({ id: 'n2', de: { titel: 'Nur deutsch', text: 'x', knopf: null } })] });
    await zeige();
    expect(fenster('Kart racing is here')).toBeInTheDocument();
    fireEvent.click(knopf('Got it'));
    expect(fenster('Nur deutsch')).toHaveAttribute('lang', 'de');
  });
});

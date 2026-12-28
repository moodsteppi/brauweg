import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Me } from '../api';
import type { CupStand, CupVerlauf } from '../cup/sicht';
import { cupReiterSichtbar } from '../cup/sicht';

const { stand, verlauf } = vi.hoisted(() => ({ stand: { wert: null as unknown }, verlauf: vi.fn<(vor?: string) => Promise<CupVerlauf>>() }));
vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, cup: () => Promise.resolve(stand.wert), cupVerlauf: (vor?: string) => verlauf(vor) } };
});

import { Cup } from './Cup';

const ICH = { id: 'ich', displayName: 'Robin', avatar: {} } as unknown as Me;

function basis(teil: Partial<CupStand> = {}): CupStand {
  return {
    phase: 'laeuft',
    heute: '2027-01-03',
    start: '2027-01-01',
    ende: '2027-01-07',
    sichtbarBis: '2027-01-11',
    probeTag: null,
    plan: ['01', '02', '03', '04', '05', '06', '07'].map((d) => ({
      tag: `2027-01-${d}`,
      heute: d === '03',
      boosts: d === '03' ? [{ spiel: 'tafelrunde', faktor: 2 }, { spiel: 'maumau', faktor: 1.5 }] : [{ spiel: 'skat', faktor: 1.5 }, { spiel: 'golf', faktor: 2 }],
    })),
    teilnehmer: 5,
    rundenJeSpiel: 3,
    cupSpiele: [
      { spiel: 'tafelrunde', boost: 2, runden: 1, pokale: 8, zuSchlagen: null, platz: 2, von: 4 },
      { spiel: 'maumau', boost: 1.5, runden: 3, pokale: 30, zuSchlagen: 6, platz: 1, von: 7 },
      { spiel: 'skat', boost: 1, runden: 2, pokale: 30, zuSchlagen: null, platz: 2, von: 9 },
    ],
    rangliste: [
      { platz: 1, accountId: 'a', name: 'Kiebitz', skin: null, pokale: 300, runden: 9 },
      { platz: 2, accountId: 'b', name: 'Ben', skin: 'skin-weihnacht', pokale: 210, runden: 7 },
      { platz: 3, accountId: 'c', name: 'Anne', skin: null, pokale: 150, runden: 5 },
      { platz: 4, accountId: 'ich', name: 'Robin', skin: null, pokale: 90, runden: 4 },
      { platz: 5, accountId: 'e', name: 'Emile', skin: null, pokale: 12, runden: 2 },
    ],
    ich: { gast: false, platz: 4, pokale: 90, runden: 4, heute: 30, heuteSpiele: [{ spiel: 'skat', pokale: 30, runden: [{ pokale: 18, platz: 1, boost: 1 }, { pokale: 12, platz: 2, boost: 1 }] }], spiele: [{ spiel: 'skat', platz: 2, von: 9, pokale: 60 }] },
    ...teil,
  };
}

describe('Cup-Reiter', () => {
  beforeEach(() => {
    stand.wert = basis();
    verlauf.mockReset().mockResolvedValue({ runden: [], weiter: null });
  });

  it('zeigt Podest, Liste, eigene Zeile, Boosts und Platz je Spiel', async () => {
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={() => {}} />);
    const podest = await screen.findByRole('list', { name: 'Rangliste' });
    expect(within(podest).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual([
      'Platz 2: Ben, 210 Pokale',
      'Platz 1: Kiebitz, 300 Pokale',
      'Platz 3: Anne, 150 Pokale',
    ]);
    expect(screen.getByText('Tag 3 von 7')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Platz 4');
    expect(screen.getByRole('status')).toHaveTextContent('+30 heute');
    expect(screen.getByText('Platz 2 von 9')).toBeInTheDocument();
    expect(screen.getByText('Heute')).toBeInTheDocument();
    expect(screen.getByText('Morgen')).toBeInTheDocument();
  });

  it('zeigt auf den Spielkarten den Tagesstand; volle Spiele stehen hinten und bleiben spielbar', async () => {
    const onPick = vi.fn();
    render(<Cup me={ICH} aktiv onPick={onPick} onSichern={() => {}} />);
    const geboostet = within((await screen.findByRole('heading', { name: 'Heute geboostet' })).closest('section')!);
    const offen = geboostet.getByRole('button', { name: /Tafelrunde/ });
    expect(offen).toHaveTextContent('×2');
    expect(offen).toHaveTextContent('Jetzt spielen');
    expect(within(offen).getByRole('img', { name: '1 von 3 Runden gespielt' })).toBeInTheDocument();
    const voll = geboostet.getByRole('button', { name: /Mau-Mau/ });
    expect(within(voll).getByRole('img', { name: '3 von 3 Runden gespielt' })).toBeInTheDocument();
    expect(voll).toHaveTextContent('Jetzt spielen');
    fireEvent.click(voll);
    expect(onPick).toHaveBeenCalledWith('maumau');
    const alle = within(screen.getByRole('heading', { name: 'Alle Cup-Spiele' }).closest('section')!).getAllByRole('button');
    expect(alle.map((k) => k.querySelector('.cup-boost-name')?.textContent)).toEqual(['Tafelrunde', 'Skat', 'Mau-Mau']);
  });

  it('der Verlauf steht nach Tagen, nennt ersetzte Runden und lädt ältere nach', async () => {
    const runde = (tag: string, spiel: string, zaehlt = true) => ({ zeit: `${tag}T12:00:00Z`, tag, spiel, platz: 1, sitze: 4, pokale: 9, boost: 1, zaehlt });
    verlauf
      .mockResolvedValueOnce({ runden: [runde('2027-01-03', 'skat', false), runde('2027-01-02', 'golf')], weiter: 'p2' })
      .mockResolvedValueOnce({ runden: [runde('2027-01-01', 'doppelkopf')], weiter: null });
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={() => {}} />);
    const abschnitt = (await screen.findByRole('heading', { name: 'Dein Verlauf' })).closest('section')!;
    expect(await within(abschnitt).findByRole('heading', { name: 'So 3.1.' })).toBeInTheDocument();
    expect(within(abschnitt).getAllByText('zählt nicht mehr')).toHaveLength(1);
    fireEvent.click(within(abschnitt).getByRole('button', { name: 'Mehr anzeigen' }));
    expect(await within(abschnitt).findByText('Doppelkopf')).toBeInTheDocument();
    expect(verlauf).toHaveBeenLastCalledWith('p2');
    expect(within(abschnitt).queryByRole('button', { name: 'Mehr anzeigen' })).toBeNull();
  });

  it('Gäste sehen den Hinweis zum Konto statt einer eigenen Zeile', async () => {
    stand.wert = basis({ ich: { gast: true, platz: null, pokale: 14, runden: 2, heute: 14, heuteSpiele: [], spiele: [] } });
    const onSichern = vi.fn();
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={onSichern} />);
    const knopf = await screen.findByRole('button', { name: 'Konto anlegen' });
    knopf.click();
    expect(onSichern).toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // Ohne Konto gibt es keinen Tagesstand, der zählt.
    expect(screen.queryByRole('img', { name: /Runden gespielt/ })).toBeNull();
  });

  it('vor dem Start: Countdown und die Boosts des ersten Tages', async () => {
    stand.wert = basis({ phase: 'vorher', heute: '2026-12-20', rangliste: [], teilnehmer: 0, ich: { gast: false, platz: null, pokale: 0, runden: 0, heute: 0, heuteSpiele: [], spiele: [] } });
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={() => {}} />);
    expect(await screen.findByText('Startet in')).toBeInTheDocument();
    expect(screen.getByText('Zum Start geboostet')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Die Rangliste füllt sich ab dem 1. Januar.')).toBeInTheDocument());
  });

  it('zeigt beim Ladefehler Titel, Satz und einen Knopf, der wirklich neu lädt', async () => {
    const laden = vi.fn<() => Promise<CupStand>>().mockRejectedValueOnce(new Error('Funkloch')).mockResolvedValue(basis());
    render(<Cup me={ICH} aktiv laden={laden} onPick={() => {}} onSichern={() => {}} />);
    const meldung = await screen.findByRole('alert');
    expect(screen.getByRole('heading', { name: 'Neujahrscup 2027' })).toBeInTheDocument();
    // „Zieh gleich noch einmal" beschrieb eine Geste, die es nicht gibt: Der Satz passt jetzt zum Knopf.
    expect(meldung).not.toHaveTextContent(/zieh/i);
    fireEvent.click(within(meldung).getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByRole('list', { name: 'Rangliste' })).toBeInTheDocument();
    expect(laden).toHaveBeenCalledTimes(2);
  });

  it('hält „Du" außerhalb des Namens, damit es bei langen Namen nicht mit abgeschnitten wird', async () => {
    const lang = 'W'.repeat(30);
    const wert = basis();
    stand.wert = { ...wert, rangliste: wert.rangliste.map((z) => (z.accountId === 'ich' ? { ...z, name: lang } : z)) };
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={() => {}} />);
    const zeile = await screen.findByRole('listitem', { name: new RegExp(lang) });
    expect(within(zeile).getByText(lang).textContent).toBe(lang);
    expect(within(zeile).getByText('Du')).toBeInTheDocument();
  });

  it.each(['vorbei', 'aus'] as const)('in der Phase „%s" lädt nichts mehr zum Mitspielen ein', async (phase) => {
    stand.wert = basis({ phase, heute: phase === 'aus' ? '2027-01-12' : '2027-01-09', ich: { gast: false, platz: null, pokale: 0, runden: 0, heute: 0, heuteSpiele: [], spiele: [] } });
    render(<Cup me={ICH} aktiv onPick={() => {}} onSichern={() => {}} />);
    const abschnitt = (await screen.findByRole('heading', { name: 'Dein Verlauf' })).closest('section')!;
    expect(screen.getByRole('status')).toHaveTextContent('Der Cup ist vorbei.');
    expect(await within(abschnitt).findByText('Der Cup ist vorbei.')).toBeInTheDocument();
    expect(screen.queryByText(/Spiel eine Runde|Nach deiner ersten/)).toBeNull();
    // Einzige Stelle mit dem eigenen Endplatz je Spiel.
    expect(screen.getByRole('heading', { name: 'Alle Cup-Spiele' })).toBeInTheDocument();
  });

  it('lädt nach dem Sichern des Gastkontos neu, auch wenn die alte Antwort später kommt', async () => {
    const gastStand = basis({ ich: { ...basis().ich, gast: true, platz: null } });
    let spaet: (s: CupStand) => void = () => {};
    const laden = vi.fn<() => Promise<CupStand>>()
      .mockResolvedValueOnce(gastStand)
      .mockReturnValueOnce(new Promise((r) => { spaet = r; }))
      .mockResolvedValue(basis());
    const bild = (gast: boolean): React.JSX.Element => <Cup me={{ ...ICH, gast }} aktiv laden={laden} onPick={() => {}} onSichern={() => {}} />;
    const { rerender } = render(bild(true));
    await screen.findByRole('button', { name: 'Konto anlegen' });
    fireEvent(document, new Event('visibilitychange'));
    rerender(bild(false));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Platz 4'));
    await act(async () => spaet(gastStand));
    expect(screen.queryByRole('button', { name: 'Konto anlegen' })).toBeNull();
    expect(laden).toHaveBeenCalledTimes(3);
  });

  describe('Nachladen, solange der Reiter offen ist', () => {
    let sichtbarkeit: DocumentVisibilityState = 'visible';
    const wechsel = async (zustand: DocumentVisibilityState): Promise<void> => {
      sichtbarkeit = zustand;
      await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    };
    // Minute für Minute: `act` zeichnet erst am Ende neu, ein großer Sprung sähe den neuen Stand nicht.
    const vor = async (minuten: number): Promise<void> => {
      await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
      for (let i = 0; i < minuten; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(60_000)));
    };
    const bild = (laden: () => Promise<CupStand>, aktiv = true): React.JSX.Element => <Cup me={ICH} aktiv={aktiv} laden={laden} onPick={() => {}} onSichern={() => {}} />;

    beforeEach(() => {
      sichtbarkeit = 'visible';
      vi.useFakeTimers();
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => sichtbarkeit);
    });
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('nach Mitternacht in Berlin genau einmal, vorher gar nicht', async () => {
      vi.setSystemTime(new Date('2026-12-31T23:55:00+01:00'));
      const laden = vi.fn<() => Promise<CupStand>>()
        .mockResolvedValueOnce(basis({ phase: 'vorher', heute: '2026-12-31' }))
        .mockResolvedValue(basis({ heute: '2027-01-01' }));
      render(bild(laden));
      await vor(4);
      expect(laden).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Startet in')).toBeInTheDocument();
      await vor(2);
      expect(screen.getByText('Tag 1 von 7')).toBeInTheDocument();
      await vor(60);
      expect(laden).toHaveBeenCalledTimes(2);
    });

    it('am Probetag nie im Takt', async () => {
      vi.setSystemTime(new Date('2026-12-28T12:00:00+01:00'));
      const laden = vi.fn<() => Promise<CupStand>>().mockResolvedValue(basis({ probeTag: '2027-01-03' }));
      render(bild(laden));
      await vor(10);
      expect(laden).toHaveBeenCalledTimes(1);
    });

    it('beim Zurückkommen in die App, und nach dem Verlassen des Reiters nicht mehr', async () => {
      vi.setSystemTime(new Date('2027-01-03T12:00:00+01:00'));
      const laden = vi.fn<() => Promise<CupStand>>().mockResolvedValue(basis());
      const { rerender } = render(bild(laden));
      await vor(0);
      await wechsel('hidden');
      expect(laden).toHaveBeenCalledTimes(1);
      await wechsel('visible');
      expect(laden).toHaveBeenCalledTimes(2);
      rerender(bild(laden, false));
      await wechsel('visible');
      await vi.advanceTimersByTimeAsync(24 * 3_600_000);
      expect(laden).toHaveBeenCalledTimes(2);
    });

    it('versucht es nach gescheitertem Nachladen im Minutentakt wieder, bis es klappt', async () => {
      vi.setSystemTime(new Date('2027-01-03T12:00:00+01:00'));
      const laden = vi.fn<() => Promise<CupStand>>()
        .mockResolvedValueOnce(basis())
        .mockRejectedValueOnce(new Error('Netz steht noch nicht'))
        .mockResolvedValue(basis({ teilnehmer: 6 }));
      render(bild(laden));
      await vor(0);
      await wechsel('visible');
      expect(laden).toHaveBeenCalledTimes(2);
      await vor(1);
      expect(laden).toHaveBeenCalledTimes(3);
      await vor(10);
      expect(laden).toHaveBeenCalledTimes(3);
    });

    it('„Erneut versuchen" im Verlauf holt die gescheiterte Seite, nicht die nächste ältere', async () => {
      vi.setSystemTime(new Date('2027-01-03T12:00:00+01:00'));
      const runde = { zeit: '2027-01-03T10:00:00Z', tag: '2027-01-03', spiel: 'skat', platz: 1, sitze: 4, pokale: 9, boost: 1, zaehlt: true };
      const neu = { ...runde, zeit: '2027-01-03T11:00:00Z', spiel: 'golf' };
      const alt = { ...runde, zeit: '2027-01-02T11:00:00Z', tag: '2027-01-02', spiel: 'doppelkopf' };
      verlauf
        .mockResolvedValueOnce({ runden: [runde], weiter: 'p2' })
        .mockRejectedValueOnce(new Error('Funkloch'))
        .mockResolvedValueOnce({ runden: [neu, runde], weiter: 'p2' })
        .mockRejectedValueOnce(new Error('Funkloch'))
        .mockResolvedValue({ runden: [alt], weiter: null });
      const { container } = render(bild(() => Promise.resolve(basis())));
      const nochmal = async (): Promise<void> => {
        fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
        await vor(0);
      };
      await vor(0);
      await wechsel('visible');
      await nochmal();
      expect(verlauf.mock.calls.map(([v]) => v)).toEqual([undefined, undefined, undefined]);
      expect(container.querySelector('.cup-runde')).toHaveTextContent('Golf');
      // Scheitert dagegen eine ältere Seite, bleibt es bei dieser.
      fireEvent.click(screen.getByRole('button', { name: 'Mehr anzeigen' }));
      await vor(0);
      await nochmal();
      expect(verlauf.mock.calls.slice(3).map(([v]) => v)).toEqual(['p2', 'p2']);
      expect(container.querySelectorAll('.cup-runde')).toHaveLength(3);
    });

    it('lässt den aufgeklappten Verlauf offen, bis eine neue Runde dazukommt', async () => {
      vi.setSystemTime(new Date('2027-01-03T12:00:00+01:00'));
      const runde = (i: number) => ({ zeit: `2027-01-03T10:${String(59 - i).padStart(2, '0')}:00Z`, tag: '2027-01-03', spiel: 'skat', platz: 1, sitze: 4, pokale: 9, boost: 1, zaehlt: true });
      const seite = (von: number, bis: number) => Array.from({ length: bis - von }, (_, i) => runde(von + i));
      verlauf.mockImplementation((v) => Promise.resolve(v ? { runden: seite(10, 18), weiter: null } : { runden: seite(0, 10), weiter: 'p2' }));
      const { container } = render(bild(() => Promise.resolve(basis())));
      const zeilen = (): number => container.querySelectorAll('.cup-runde').length;
      await vor(0);
      expect(zeilen()).toBe(5);
      fireEvent.click(screen.getByRole('button', { name: 'Mehr anzeigen' }));
      await vor(0);
      expect(zeilen()).toBe(18);
      await wechsel('visible');
      expect(verlauf).toHaveBeenCalledTimes(3);
      expect(zeilen()).toBe(18);
      verlauf.mockResolvedValue({ runden: [{ ...runde(0), zeit: '2027-01-03T11:30:00Z', spiel: 'golf' }, ...seite(0, 9)], weiter: 'p2' });
      await wechsel('visible');
      expect(zeilen()).toBe(5);
      expect(container.querySelector('.cup-runde')).toHaveTextContent('Golf');
    });
  });

  it('der Reiter verschwindet nach dem 11.01.2027', () => {
    expect(cupReiterSichtbar(Date.parse('2027-01-11T22:59:00Z'))).toBe(true);
    expect(cupReiterSichtbar(Date.parse('2027-01-11T23:00:00Z'))).toBe(false);
  });
});

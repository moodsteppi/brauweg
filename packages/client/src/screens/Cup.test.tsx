import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('der Reiter verschwindet nach dem 11.01.2027', () => {
    expect(cupReiterSichtbar(Date.parse('2027-01-11T22:59:00Z'))).toBe(true);
    expect(cupReiterSichtbar(Date.parse('2027-01-11T23:00:00Z'))).toBe(false);
  });
});

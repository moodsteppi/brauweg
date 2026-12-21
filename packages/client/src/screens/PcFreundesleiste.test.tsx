import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { GruppenAbruf, GruppenFreund, Me } from '../api';

/*
 * Die Freundesleiste im Querformat am PC (09.12.2026). Geprüft wird, was man
 * in der Testansicht ohne Server nicht sieht: Online zuerst, „Einladen“ nur
 * für Freunde, die online und nicht schon in der eigenen Gruppe sind, und
 * dass der Klick wirklich einlädt.
 */

const aufrufe = vi.hoisted(() => ({
  abruf: vi.fn(),
  einladen: vi.fn(),
  clubMessages: vi.fn(() => Promise.resolve({ messages: [] })),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: { ...echt.api, clubMessages: aufrufe.clubMessages, postClubMessage: vi.fn() },
    gruppeApi: { ...echt.gruppeApi, abruf: aufrufe.abruf, einladen: aufrufe.einladen },
  };
});

import { PcFreundesleiste } from './PcFreundesleiste';

const freund = (id: string, name: string, online: boolean, mitMir = false): GruppenFreund => ({
  id, name, online, inGruppe: mitMir, gruppengroesse: mitMir ? 2 : 1, mitMir, skin: null,
});

const ABRUF: GruppenAbruf = {
  gruppe: null,
  einladungen: [],
  freunde: [freund('a', 'Amsel', false), freund('k', 'Kiebitz', true), freund('t', 'Tom', true, true)],
  clan: null,
};

const ME = { id: 'ich', clubs: [] } as unknown as Me;

afterEach(() => vi.clearAllMocks());

describe('PcFreundesleiste', () => {
  it('zeigt Online zuerst und lädt nur Erreichbare ein', async () => {
    aufrufe.abruf.mockResolvedValue(ABRUF);
    aufrufe.einladen.mockResolvedValue(ABRUF);
    render(<PcFreundesleiste me={ME} />);
    await act(async () => {});

    const namen = screen.getAllByRole('listitem').map((li) => li.querySelector('b')?.textContent);
    expect(namen).toEqual(['Kiebitz', 'Tom', 'Amsel']);

    // Nur Kiebitz: Tom ist schon in der Gruppe, Amsel offline.
    const knoepfe = screen.getAllByRole('button', { name: 'Einladen' });
    expect(knoepfe).toHaveLength(1);
    fireEvent.click(knoepfe[0]!);
    expect(aufrufe.einladen).toHaveBeenCalledWith('k');
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Eingeladen' })).toBeDisabled();
  });

  it('ohne Clan zeigt der Chat einen Hinweis statt zu fragen', async () => {
    aufrufe.abruf.mockResolvedValue(ABRUF);
    render(<PcFreundesleiste me={ME} />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Clanchat' }));
    expect(screen.getByText('Du bist in keinem Clan.')).toBeInTheDocument();
    expect(aufrufe.clubMessages).not.toHaveBeenCalled();
  });
});

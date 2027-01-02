import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DECKS } from '../decks';
import type { Karte, MauMauRegeln, MauMauSicht } from '../minispiele/maumau/sicht';
import en from '../i18n/en/maumau';
import { MauMauTable } from './MauMauTable';

const { useTable, send } = vi.hoisted(() => ({ useTable: vi.fn(), send: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));

const REGELN: MauMauRegeln = {
  startKarten: 5, nachZiehenLegen: true, siebenZiehen: true, siebenStapeln: true, achtAussetzen: true, achtKontern: false,
  bubeWuenschen: true, bubeAufBube: false, neunRichtung: false, assNochmal: true, mauPflicht: true, bisPunkte: 0,
};
const ACHT: Karte = { id: 1, suit: 'H', rank: '8' };
const DAME: Karte = { id: 2, suit: 'H', rank: 'Q' };
const BUBE: Karte = { id: 3, suit: 'C', rank: 'J' };

/** Zu zweit, ich (Sitz 0) am Zug, alles auf der Hand ist spielbar. */
function zustand(hand: Karte[], extra: Partial<MauMauSicht> = {}): void {
  const v: MauMauSicht = {
    ich: 0, sitze: 2, hand, anzahl: [hand.length, 4], oben: { id: 20, suit: 'H', rank: 'K' }, wunsch: null, ziehen: 0,
    aussetzen: false, richtung: 1, stapel: 15, geber: 1, amZug: 0, legal: hand.map((k) => k.id), kannZiehen: true,
    kannPassen: false, kannAussetzen: false, mauFaellig: hand.length <= 2, gezogen: null, letzterZug: null, runde: 1, runden: 3,
    punkte: [0, 0], verlauf: [], ergebnis: null, pause: false, weiterOffen: [], regeln: REGELN, botSitze: [], verlassen: [],
    fertig: false, zuschauer: false, ...extra,
  };
  useTable.mockReturnValue({
    connected: true, emotes: {}, send,
    table: { status: 'running', seats: [{ seat: 0, displayName: 'Lina', accountId: 'a' }, { seat: 1, displayName: 'Kim', accountId: 'b' }] },
    view: { view: v, turnDeadline: null, leftSeats: [], botSeats: [] },
  });
}
// Je Aufruf ein neues Element: Dasselbe zeichnete React nicht neu.
const tisch = () => <MauMauTable tableId="probe" deck={DECKS[0]!} szene="stube" onLeave={() => {}} onShowProfile={() => {}} />;
const karte = (index: number): void => {
  const knoepfe = document.querySelectorAll<HTMLElement>('.doko-hand button');
  fireEvent.click(knoepfe[index]!);
};
const klick = (name: string): void => void fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => send.mockReset());
afterEach(cleanup);

describe('Mau-Ansage', () => {
  it('gilt nach der Acht zu zweit nicht auch für die nächste Karte', async () => {
    zustand([ACHT, DAME]);
    const { rerender } = render(tisch());
    klick('Mau! sagen');
    karte(0);
    expect(send).toHaveBeenLastCalledWith({ type: 'karte', karte: ACHT.id, mau: true });

    // Kim setzt aus, ich bin ohne Unterbrechung wieder am Zug.
    zustand([DAME]);
    await act(async () => rerender(tisch()));
    expect(screen.getByRole('button', { name: 'Mau-Mau! sagen' })).toHaveAttribute('aria-pressed', 'false');
    karte(0);
    expect(send).toHaveBeenLastCalledWith({ type: 'karte', karte: DAME.id });
  });

  it('bleibt beim Buben bestehen, bis die Farbe gewählt ist', async () => {
    zustand([BUBE, DAME]);
    const { rerender } = render(tisch());
    klick('Mau! sagen');
    karte(0);
    expect(screen.getByRole('dialog', { name: 'Welche Farbe wünschst du dir?' })).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    // Ein Serverfunk dazwischen ändert an der Hand nichts und darf die Ansage nicht löschen.
    zustand([BUBE, DAME]);
    await act(async () => rerender(tisch()));
    klick('♥Herz');
    expect(send).toHaveBeenLastCalledWith({ type: 'karte', karte: BUBE.id, wunsch: 'H', mau: true });
  });
});

describe('Vergessene Ansage', () => {
  const strafe = (sitz: number): Partial<MauMauSicht> => ({
    letzterZug: { sitz, art: 'karte', karte: 20, wunsch: null, strafkarte: true },
  });

  it('spricht mich mit „Du hast" an, die anderen mit Namen', () => {
    zustand([ACHT, DAME], strafe(0));
    render(tisch());
    expect(screen.getByText('Du hast Mau vergessen – Strafkarte')).toBeTruthy();
    cleanup();
    zustand([ACHT, DAME], strafe(1));
    render(tisch());
    expect(screen.getByText('Kim hat Mau vergessen – Strafkarte')).toBeTruthy();
  });

  it('nennt beim Zuschauen auch den vordersten Platz beim Namen', () => {
    const zuschauen: Partial<MauMauSicht> = { ich: null, zuschauer: true, legal: [], mauFaellig: false, kannZiehen: false };
    zustand([], { ...strafe(0), ...zuschauen });
    render(tisch());
    expect(screen.getByText('Lina hat Mau vergessen – Strafkarte')).toBeTruthy();
    cleanup();
    zustand([], { letzterZug: { sitz: 0, art: 'ziehen', anzahl: 2 }, ...zuschauen });
    render(tisch());
    expect(screen.getByText('Lina zieht 2')).toBeTruthy();
  });
});

describe('Statuszeile nach einer Sieben', () => {
  const status = (): string => document.querySelector('.doko-top [role="status"]')!.textContent!;

  it('bietet das Kontern nur an, wenn die Regel es erlaubt', () => {
    zustand([ACHT, DAME], { ziehen: 2, legal: [], regeln: { ...REGELN, siebenStapeln: false } });
    render(tisch());
    expect(status()).toBe('Sieben! Zieh 2 Karten.');
    cleanup();
    zustand([ACHT, DAME], { ziehen: 2, legal: [] });
    render(tisch());
    expect(status()).toBe('Sieben! Kontere mit einer Sieben oder zieh 2 Karten.');
  });

  it('hat den Text auch auf Englisch', () => {
    expect(en['maumau.zug.siebenZiehen']).toBe('Seven! Draw {n} cards.');
  });
});

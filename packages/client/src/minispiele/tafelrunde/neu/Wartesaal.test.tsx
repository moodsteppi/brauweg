import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { friends } = vi.hoisted(() => ({
  friends: vi.fn(() => Promise.resolve({ friends: [{ id: 'f1', displayName: 'Tom' }] })),
}));

vi.mock('../../../api', () => ({
  ApiError: class ApiError extends Error {},
  api: { friends, tischEinladen: vi.fn(() => Promise.resolve({ status: 'benachrichtigt' })) },
}));

import { SITZ_WAHL } from './useLobby';
import { WartesaalSeite, teileLink } from './Wartesaal';

/*
 * Der Wartesaal: Code, Link teilen (Teilen-Blatt, sonst Zwischenablage),
 * Einladen ueber das Blatt der Tischschicht, Plaetze mit Bild, Bot-Stufe und
 * Start mit derselben Sperre wie im alten Saal.
 */

/** Ein Vierertisch (die Tafelrunde gibt es nur so), an dem `n` Menschen sitzen. */
function vierertisch(n: number) {
  return ['Robin', 'Tom', 'Ida', 'Mats'].map((name, seat) => ({
    seat,
    displayName: seat < n ? name : null,
    accountId: seat < n ? name : null,
    avatarUrl: null,
    isBot: false,
  }));
}

function saal(teil: Partial<Parameters<typeof WartesaalSeite>[0]> = {}) {
  const onStart = vi.fn();
  render(
    <WartesaalSeite
      tischId="t1"
      wartesaal={{ code: 'KX7M9Q', gastgeber: true, botsFuellen: false }}
      sitze={vierertisch(1)}
      sitzWahl={SITZ_WAHL}
      fehler={null}
      botStufe="standard"
      botStufen={[{ id: 'standard', name: 'Normal' }]}
      onBotStufe={() => {}}
      onBotsFuellen={() => {}}
      onStart={onStart}
      onAbbrechen={() => {}}
      {...teil}
    />,
  );
  return { onStart };
}

describe('Wartesaal', () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share');
  });

  it('zeigt Code und Plaetze; ohne Bots braucht der Start vier Menschen', () => {
    saal({ sitze: vierertisch(3) });
    expect(screen.getByRole('button', { name: 'Beitrittscode KX7M9Q' })).toBeInTheDocument();
    expect(screen.getByText('Robin')).toBeInTheDocument();
    expect(screen.getByText('Freier Platz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Partie starten' })).toBeDisabled();
    expect(screen.getByText(/Warten auf 1 weiteren Menschen/)).toBeInTheDocument();
  });

  it('ohne Bots nennt der Hinweis, auf wie viele gewartet wird; zu viert ist der Start frei', () => {
    saal({ sitze: vierertisch(2) });
    expect(screen.getByText(/Warten auf 2 weitere Menschen/)).toBeInTheDocument();
    cleanup();
    saal({ sitze: vierertisch(4) });
    expect(screen.getByRole('button', { name: 'Partie starten' })).toBeEnabled();
  });

  it('„Weglassen" steht nur da, wenn es kleinere Tische gibt', () => {
    saal({ wartesaal: { code: null, gastgeber: true, botsFuellen: true } });
    expect(screen.queryByRole('radio', { name: 'Weglassen' })).not.toBeInTheDocument();
    cleanup();
    saal({ sitzWahl: [2, 4], sitze: vierertisch(2) });
    expect(screen.getByRole('radio', { name: 'Weglassen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Partie starten' })).toBeEnabled();
  });

  it('ein Tisch mit „Weglassen" erklaert, warum er nicht startet, und bietet Bots an', () => {
    const onBotsFuellen = vi.fn();
    saal({ sitze: vierertisch(3), onBotsFuellen });
    expect(screen.getByText(/startet nur mit 4 besetzten Plätzen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Bots füllen' }));
    expect(onBotsFuellen).toHaveBeenCalledWith(true);
  });

  it('ein Fehler vom Server steht lesbar da, beim Gastgeber wie beim Gast', () => {
    saal({ fehler: 'Diese Spielerzahl gibt es bei diesem Spiel nicht.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Diese Spielerzahl gibt es bei diesem Spiel nicht.');
    cleanup();
    saal({ fehler: 'Es fehlen noch Mitspieler.', wartesaal: { code: null, gastgeber: false, botsFuellen: false } });
    expect(screen.getByRole('alert')).toHaveTextContent('Es fehlen noch Mitspieler.');
  });

  it('mit Bots darf der Gastgeber sofort starten', () => {
    const { onStart } = saal({ wartesaal: { code: 'KX7M9Q', gastgeber: true, botsFuellen: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Partie starten' }));
    expect(onStart).toHaveBeenCalled();
  });

  it('Einladen oeffnet das Blatt der Tischschicht mit den Freunden', async () => {
    saal();
    fireEvent.click(screen.getByRole('button', { name: 'Freunde einladen' }));
    expect(await screen.findByText('Tom')).toBeInTheDocument();
    expect(friends).toHaveBeenCalled();
  });

  it('Link teilen: Teilen-Blatt, wenn es eins gibt', async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    expect(await teileLink('https://x/?tisch=KX7M9Q', 'Tafelrunde')).toBe('geteilt');
    expect(share).toHaveBeenCalledWith({ title: 'Tafelrunde', url: 'https://x/?tisch=KX7M9Q' });
  });

  it('Link teilen: abgebrochen heisst nichts tun, ohne Teilen-Blatt wird kopiert', async () => {
    Object.defineProperty(navigator, 'share', {
      value: () => Promise.reject(new DOMException('weg', 'AbortError')),
      configurable: true,
    });
    expect(await teileLink('u', 't')).toBe('nichts');
    Reflect.deleteProperty(navigator, 'share');
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    expect(await teileLink('u', 't')).toBe('kopiert');
    expect(writeText).toHaveBeenCalledWith('u');
  });

  it('der Knopf sagt, dass kopiert wurde', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true });
    saal();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Link teilen' }));
    });
    expect(screen.getByRole('button', { name: 'Link kopiert' })).toBeInTheDocument();
  });

  it('Gaeste sehen keine Einstellungen und keinen Startknopf', () => {
    saal({ wartesaal: { code: null, gastgeber: false, botsFuellen: false } });
    expect(screen.queryByRole('button', { name: 'Partie starten' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    // Einladen geht auch ohne Code: Es braucht nur den Tisch.
    expect(screen.getByRole('button', { name: 'Freunde einladen' })).toBeInTheDocument();
  });
});

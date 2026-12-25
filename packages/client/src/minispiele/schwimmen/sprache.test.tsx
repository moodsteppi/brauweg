import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../i18n';
import { SchwimmenRegelwerk } from './Regelwerk';
import Schwimmen, { verlaufstext } from './Schwimmen';
import type { AssRegel, Eintrag } from './spiel';

/*
 * Schwimmen an einem Gerät in beiden Sprachen: Aufbau, Tisch, Verlauf und
 * Regelblatt. Der Verlauf steht als Eintrag im Spielstand und nicht als Satz,
 * sonst bliebe er nach dem Umschalten in der alten Sprache stehen.
 */

/** Alles, was man liest oder vorgelesen bekommt. */
function texte(wurzel: HTMLElement): string {
  const ansagen = [...wurzel.querySelectorAll('[aria-label], [alt], [placeholder]')].flatMap((e) =>
    ['aria-label', 'alt', 'placeholder'].map((a) => e.getAttribute(a) ?? ''),
  );
  return [wurzel.textContent, ...ansagen].join(' | ');
}

const DEUTSCH =
  /Karte|Leben|Runde|Punkte|Partie|Spieler|Platz|Plätze|Tisch|\bAsse\b|Geber|Stapel|Mitte|tausch|schieb|klopf|gewinnt|spielt|\bgibt\b|\bdran\b|Zurück|Herz|Pik|Kreuz|Karo/i;

const spiel = (direkt?: React.ComponentProps<typeof Schwimmen>['direkt']) => (
  <Schwimmen name="Ada" direkt={direkt} schliessen={() => {}} />
);

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setzeSprachwahl('de');
});

describe('Rundenverlauf', () => {
  // Als Record: Kommt eine Art dazu, fehlt sie hier schon beim Bauen.
  const saetze: Record<Eintrag['art'], [Eintrag, string, string]> = {
    gibt: [{ art: 'gibt', name: 'Mia', n: 2 }, 'Runde 2 · Mia gibt.', 'Round 2 · Mia deals.'],
    tausch: [{ art: 'tausch', name: 'Mia' }, 'Mia tauscht eine Karte.', 'Mia swaps one card.'],
    alle: [{ art: 'alle', name: 'Mia' }, 'Mia tauscht alle drei Karten.', 'Mia swaps all three cards.'],
    passen: [{ art: 'passen', name: 'Mia' }, 'Mia schiebt.', 'Mia passes.'],
    frisch: [
      { art: 'frisch', name: 'Mia' },
      'Mia schiebt. Drei frische Karten kommen in die Mitte.',
      'Mia passes. Three new cards go to the centre.',
    ],
    klopfen: [
      { art: 'klopfen', name: 'Mia' },
      'Mia klopft! Alle anderen haben noch einen Zug.',
      'Mia knocks! Everyone else gets one more turn.',
    ],
    sofort: [
      { art: 'sofort', name: 'Mia & Ole' },
      'Mia & Ole: 31 Punkte! Die Runde endet sofort.',
      'Mia & Ole: 31 points! The round ends at once.',
    ],
    asse: [{ art: 'asse' }, 'Drei Asse! Der Besitzer verliert ein Leben.', 'Three aces! Their holder loses a life.'],
    aufgedeckt: [{ art: 'aufgedeckt' }, 'Aufgedeckt.', 'Cards revealed.'],
    stechen: [
      { art: 'stechen' },
      'Gleichstand im Wasser! Die letzten Spieler schwimmen ins Stechen.',
      'Tied in the water! The last players go to a tie-break.',
    ],
  };

  it.each(Object.values(saetze))('%j', (eintrag, deutsch, englisch) => {
    expect(verlaufstext(eintrag)).toBe(deutsch);
    setzeSprachwahl('en');
    expect(verlaufstext(eintrag)).toBe(englisch);
  });
});

describe('Aufbau', () => {
  it('deutsch wie bisher', () => {
    const { container } = render(spiel());
    expect(screen.getByRole('button', { name: 'Plätze am Tisch verringern' })).toBeInTheDocument();
    expect(container.textContent).toContain('3 Bots spielen mit');
    expect(container.textContent).toContain('Alle anderen verlieren ein Leben.');
    fireEvent.click(screen.getByRole('button', { name: 'Davon Menschen erhöhen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Davon Menschen erhöhen' }));
    expect(container.textContent).toContain('1 Bot spielt mit');
    expect(screen.getByLabelText('Platz 2')).toHaveAttribute('placeholder', 'Spieler 2');
  });

  it('englisch ohne deutsche Reste, mit allen drei Assregeln', () => {
    setzeSprachwahl('en');
    const { container } = render(spiel());
    expect(container.textContent).toContain('3 bots join in');
    fireEvent.click(screen.getByRole('button', { name: 'Human players: more' }));
    fireEvent.click(screen.getByRole('button', { name: 'Human players: more' }));
    expect(container.textContent).toContain('1 bot joins in');
    expect(screen.getByLabelText('Seat 2')).toHaveAttribute('placeholder', 'Player 2');
    for (const [knopf, satz] of [
      ['Loss', 'Whoever holds the three aces loses a life.'],
      ['Triple', 'Three of a kind counts 30½ points.'],
      ['Fire', 'Everyone else loses a life.'],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: knopf }));
      expect(container.textContent).toContain(satz);
      expect(texte(container)).not.toMatch(DEUTSCH);
    }
  });
});

describe('Am Tisch', () => {
  const zweiBots = { plaetze: 3, menschen: 1, asse: 'feuer', geberwahl: false } as const;
  /** Ein Bot denkt 2,3 s nach. */
  const botZieht = () => act(() => { vi.advanceTimersByTime(2300); });

  it('schaltet mitten in der Runde ganz um, auch den bisherigen Verlauf', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    // Immer derselbe Zufall: Bot 1 schiebt, Bot 2 tauscht, danach hat Ada 21 Punkte.
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    const { container, rerender } = render(spiel(zweiBots));
    botZieht();
    botZieht();
    expect(container.textContent).toContain('Ada ist dran');
    expect(container.textContent).toContain('Ada · 3 Leben 21 Punkte');
    expect([...container.querySelectorAll('.sw-log li')].map((e) => e.textContent)).toEqual([
      'Runde 1 · Ada gibt.',
      'Bot 1 schiebt.',
      'Bot 2 tauscht eine Karte.',
    ]);

    setzeSprachwahl('en');
    rerender(spiel(zweiBots));
    expect(container.textContent).toContain('Ada’s turn');
    expect(container.textContent).toContain('Ada · 3 lives 21 points');
    expect([...container.querySelectorAll('.sw-log li')].map((e) => e.textContent)).toEqual([
      'Round 1 · Ada deals.',
      'Bot 1 passes.',
      'Bot 2 swaps one card.',
    ]);
    expect(texte(container)).not.toMatch(DEUTSCH);

    fireEvent.click(screen.getByRole('button', { name: 'Knock' }));
    expect(container.textContent).toContain('3 lives · Knocked');
    expect(texte(container)).not.toMatch(DEUTSCH);
    botZieht();
    botZieht();
    expect(screen.getByRole('heading', { name: 'Round results' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Cards revealed.');
    expect(container.textContent).toContain('21 points · 2 lives (−1)');
    expect(screen.getByRole('button', { name: 'Next round' })).toBeInTheDocument();
    expect(texte(container)).not.toMatch(DEUTSCH);

    fireEvent.click(screen.getByRole('button', { name: 'Back to all games' }));
    expect(screen.getByRole('heading', { name: 'Leave the game?' })).toBeInTheDocument();
    expect(texte(container)).not.toMatch(DEUTSCH);
  });

  it('Weitergeben und Geberwahl auf Englisch', () => {
    setzeSprachwahl('en');
    const { container } = render(spiel({ plaetze: 2, menschen: 2, asse: 'drilling', geberwahl: true }));
    expect(container.textContent).toContain('Pass the device on before the cards are revealed.');
    expect(container.textContent).toContain('Player 2');
    expect(texte(container)).not.toMatch(DEUTSCH);
    fireEvent.click(screen.getByRole('button', { name: 'I am Ada' }));
    expect(screen.getByRole('heading', { name: 'Ada deals' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Keep pile 2' })).toBeInTheDocument();
    expect(texte(container)).not.toMatch(DEUTSCH);
  });
});

describe('Regelblatt', () => {
  it.each<[AssRegel, string, string]>([
    ['feuer', 'Drei Asse sind Feuer:', 'Three aces are fire:'],
    ['verlust', 'Drei Asse sind Pech:', 'Three aces are bad luck:'],
    ['drilling', 'Drei Asse sind ein normaler Drilling', 'Three aces are a normal three of a kind'],
  ])('%s', (asse, deutsch, englisch) => {
    const blatt = () => <SchwimmenRegelwerk regeln={{ asse, geberwahl: true }} />;
    const { container, rerender } = render(blatt());
    expect(container.textContent).toContain('So geht’sJeder bekommt drei Karten');
    expect(container.textContent).toContain('Geberwahl: Der Geber sieht seine erste Hand');
    expect(container.textContent).toContain(deutsch);
    setzeSprachwahl('en');
    rerender(blatt());
    expect(container.textContent).toContain('How to playEveryone gets three cards');
    expect(container.textContent).toContain('Dealer’s choice: the dealer looks at the first hand');
    expect(container.textContent).toContain(englisch);
    expect(texte(container)).not.toMatch(DEUTSCH);
  });
});

import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { BotsSeite, EinstiegSeite } from './Einstieg';
import { BEISPIEL_SPIELARTEN } from './testdaten';

/*
 * Der Einstieg von „Golf neu": die drei neuen Kurse als Karten, Quick-Play,
 * Gegen Bots, Mit Freunden, Regeln — und die Seite „Gegen Bots".
 *
 * Die Bausteine zeigen nur; was ein Knopf tut, steht im Bildschirm
 * (screens/GolfNeu.test.tsx). Hier wird geprüft, dass jeder Knopf sich
 * meldet, dass nichts bedienbar ist, solange etwas fehlt — und dass es KEINE
 * Wahl klassisch/Fun gibt: Die neuen Kurse stehen im Modul fest auf Fun.
 *
 * jsdom lädt keine Bilder: Titelbild und Kursbilder gelten hier als „noch
 * nicht da" — genau der Fall, in dem kein `<img>` auf sie zeigen darf
 * (CLAUDE.md). Wie sie erscheinen, wenn sie laden, steht in bilder.test.tsx.
 */

type Zusatz = Partial<React.ComponentProps<typeof EinstiegSeite>>;

function einstieg(zusatz: Zusatz = {}) {
  const rueckrufe = {
    onWahl: vi.fn(),
    onBack: vi.fn(),
    onQuickplay: vi.fn(),
    onBots: vi.fn(),
    onFreunde: vi.fn(),
  };
  const ergebnis = render(
    <EinstiegSeite
      spielarten={BEISPIEL_SPIELARTEN}
      gewaehlt={BEISPIEL_SPIELARTEN[0] ?? null}
      kursKarte={() => null}
      gesperrt={() => null}
      startet={false}
      fehler={null}
      {...rueckrufe}
      {...zusatz}
    />,
  );
  return { ...ergebnis, ...rueckrufe };
}

describe('Einstieg von Golf neu', () => {
  it('steht im gemeinsamen Spieleinstieg und zeigt die drei neuen Kurse als Karten', () => {
    const { container } = einstieg();
    expect(screen.getByRole('heading', { name: 'Golf' })).toBeInTheDocument();
    expect(container.querySelector('.spe')).not.toBeNull();
    for (const name of ['Burghof', 'Piratenbucht', 'Eisberg']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    // Die Bahnzahl kommt aus der Spielart, nicht aus einer Zahl im Bildschirm.
    expect(screen.getAllByText(/6 Löcher/).length).toBeGreaterThan(0);
  });

  it('meldet die Wahl eines Kurses', () => {
    const { onWahl } = einstieg();
    fireEvent.click(screen.getByRole('button', { name: 'Eisberg' }));
    expect(onWahl).toHaveBeenCalledWith('eisberg');
  });

  it('Quick-Play nennt den Kurs, in dem gesucht wird, und meldet sich', () => {
    const { onQuickplay } = einstieg({ gewaehlt: BEISPIEL_SPIELARTEN[1] ?? null });
    const knopf = screen.getByRole('button', { name: /^Quick-Play/ });
    expect(knopf).toHaveTextContent('Mitspieler suchen · Piratenbucht');
    fireEvent.click(knopf);
    expect(onQuickplay).toHaveBeenCalledTimes(1);
  });

  it('„Gegen Bots" und „Mit Freunden" melden sich', () => {
    const { onBots, onFreunde, onBack } = einstieg();
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    expect(onBots).toHaveBeenCalledTimes(1);
    expect(onFreunde).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('bietet keine Wahl klassisch/Fun an — die neuen Kurse spielen immer mit Kisten', () => {
    einstieg();
    expect(screen.queryByRole('button', { name: /Klassisch/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Fun/ })).toBeNull();
  });

  it('sperrt die drei Wege, solange die Kurse noch laden oder ein Tisch gerade entsteht', () => {
    const wege = (): HTMLElement[] => [
      screen.getByRole('button', { name: /^Quick-Play/ }),
      screen.getByRole('button', { name: 'Gegen Bots' }),
      screen.getByRole('button', { name: 'Mit Freunden' }),
    ];
    const ladend = einstieg({ spielarten: null, gewaehlt: null });
    for (const knopf of wege()) expect(knopf).toBeDisabled();
    ladend.unmount();

    const startend = einstieg({ startet: true });
    for (const knopf of wege()) expect(knopf).toBeDisabled();
    startend.unmount();

    einstieg();
    for (const knopf of wege()) expect(knopf).toBeEnabled();
  });

  it('sagt es, wenn der Server die neuen Kurse noch nicht kennt', () => {
    const { container } = einstieg({ spielarten: [], gewaehlt: null });
    expect(container.querySelector('[data-golf-keine-kurse]')).toHaveTextContent(/noch nicht da/);
    expect(screen.getByRole('button', { name: /^Quick-Play/ })).toBeDisabled();
  });

  it('sperrt die Wege für einen Kurs, dessen Paket fehlt', () => {
    einstieg({ gesperrt: (kurs) => (kurs === 'burghof' ? 'Im Markt freischalten' : null) });
    expect(screen.getByRole('button', { name: /^Quick-Play/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gegen Bots' })).toBeDisabled();
  });

  it('zeigt einen Fehler als Meldung', () => {
    einstieg({ fehler: 'Die Gruppe ließ sich nicht öffnen.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Die Gruppe ließ sich nicht öffnen.');
  });

  it('öffnet das Regelblatt mit seinen drei Reitern', () => {
    einstieg();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'So spielt man Golf' }));
    const blatt = screen.getByRole('dialog', { name: 'So spielt man Golf' });
    expect(within(blatt).getAllByRole('tab').map((r) => r.textContent)).toEqual(['Spiel', 'Fähigkeiten', 'Loch-Effekte']);
    // Im Einstieg läuft keine Partie — der Hinweis darauf fehlt.
    expect(within(blatt).queryByText('Die Partie läuft im Hintergrund weiter.')).toBeNull();

    fireEvent.click(within(blatt).getByRole('tab', { name: 'Fähigkeiten' }));
    for (const name of ['Turbo', 'Magnet', 'Geist', 'Schild', 'Bombe', 'Eisblock']) {
      expect(within(blatt).getByText(name)).toBeInTheDocument();
    }
    fireEvent.click(within(blatt).getByRole('tab', { name: 'Loch-Effekte' }));
    expect(within(blatt).getByText('Riesenball')).toBeInTheDocument();

    fireEvent.click(within(blatt).getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('zeigt kein <img> auf ein Bild, das (noch) nicht geladen hat', () => {
    const { container } = einstieg();
    expect(container.querySelector('img[src^="/golf/neu/"]')).toBeNull();
    expect(container.querySelector('[data-golf-kursbild]')).toBeNull();
    // Stattdessen steht auf jeder Karte das Banner des Spiels — nie ein leerer Kasten.
    expect(container.querySelectorAll('.spa-art img').length).toBe(3);
  });
});

describe('Gegen Bots', () => {
  function bots(zusatz: Partial<React.ComponentProps<typeof BotsSeite>> = {}) {
    const rueckrufe = { onBots: vi.fn(), onStufe: vi.fn(), onLos: vi.fn(), onZurueck: vi.fn() };
    render(
      <BotsSeite kurs="burghof" loecher={6} bots={3} stufe="standard" startet={false} fehler={null} {...rueckrufe} {...zusatz} />,
    );
    return rueckrufe;
  }

  it('nennt Kurs, Bots und Löcher im Kopf', () => {
    bots();
    expect(screen.getByRole('heading', { name: 'Gegen Bots' })).toBeInTheDocument();
    expect(screen.getByText('Burghof · 3 Bots · 6 Löcher')).toBeInTheDocument();
  });

  it('stellt Botzahl und Spielstärke ein und startet', () => {
    const { onBots, onStufe, onLos, onZurueck } = bots();
    expect(screen.getByRole('button', { name: '3' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    expect(onBots).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole('button', { name: 'Profi' }));
    expect(onStufe).toHaveBeenCalledWith('genie');
    fireEvent.click(screen.getByRole('button', { name: 'Los' }));
    expect(onLos).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Golfmenü' }));
    expect(onZurueck).toHaveBeenCalledTimes(1);
  });

  it('sperrt „Los", während der Tisch entsteht, und bietet keine Wahl klassisch/Fun', () => {
    bots({ startet: true });
    expect(screen.getByRole('button', { name: 'Los' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Klassisch/ })).toBeNull();
  });
});

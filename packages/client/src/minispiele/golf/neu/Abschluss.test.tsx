import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Abschluss, mitServerPlaetzen } from './Abschluss';
import { sitzNamen } from './helfer';
import { beispielAbschluss, beispielFarben, beispielSitze } from './testdaten';
import { setzeUmfang } from '../../../umfang';

/*
 * Der Abschluss: Podest, Trophäen, Lochwerte, „Noch einmal".
 *
 * Geprüft wird vor allem, dass er die Rangfolge ZEIGT und nicht bildet: Die
 * Zeilen stehen in der Reihenfolge von `daten.platz` (so käme sie aus
 * `platzierungen`), mit geteilten Plätzen — und dass Trophäen nur dastehen,
 * wenn der Server sie gebucht hat.
 *
 * Die Beispieltafel (testdaten.ts), vier Sitze, Par 18: Robin 16, Tom 17,
 * Maximiliane 16, Ida 25 — Robin und Maximiliane teilen sich Platz 1.
 */

type Zusatz = Partial<React.ComponentProps<typeof Abschluss>>;

function abschluss(zusatz: Zusatz = {}) {
  const onNochmal = vi.fn();
  const onZurueck = vi.fn();
  const ergebnis = render(
    <Abschluss
      daten={beispielAbschluss(4)}
      bestaetigt
      strittig={false}
      eigenerSitz={0}
      namen={sitzNamen(beispielSitze(4), 4)}
      farben={beispielFarben(4)}
      trophaeen={null}
      gastAmTisch={false}
      onNochmal={onNochmal}
      onZurueck={onZurueck}
      {...zusatz}
    />,
  );
  return { ...ergebnis, onNochmal, onZurueck };
}

describe('Abschluss', () => {
  it('feiert den Sieger', () => {
    const { container } = abschluss();
    expect(screen.getByRole('heading', { level: 1, name: 'Gewonnen!' })).toBeInTheDocument();
    expect(container.querySelector('[data-golf-abschluss]')).toHaveAttribute('data-sieg');
    expect(screen.getByText('Golf · 6 Löcher')).toBeInTheDocument();
  });

  it('nennt allen anderen ihren Platz', () => {
    const { container } = abschluss({ eigenerSitz: 1 });
    expect(screen.getByRole('heading', { level: 1, name: 'Platz 3 von 4' })).toBeInTheDocument();
    expect(container.querySelector('[data-golf-abschluss]')).not.toHaveAttribute('data-sieg');
  });

  it('stellt das Podest als Zweiter, Erster, Dritter — bei Gleichstand mit derselben Zahl', () => {
    const { container } = abschluss();
    const stufen = [...container.querySelectorAll('[data-golf-podest]')] as HTMLElement[];
    // Die ersten drei der Rangliste sind Sitz 0, 2, 1; auf dem Podest steht der Erste in der Mitte.
    expect(stufen.map((s) => s.getAttribute('data-golf-podest'))).toEqual(['2', '0', '1']);
    // Robin und Maximiliane teilen Platz 1 — beide Stufen tragen die 1 und sind gleich hoch.
    expect(stufen.map((s) => s.getAttribute('data-platz'))).toEqual(['1', '1', '3']);
    expect(stufen[1]).toHaveTextContent('Robin');
    expect(stufen[1]).toHaveTextContent('16 Schläge');
    expect(stufen[0]).toHaveTextContent('Maximiliane');
  });

  it('zeigt mit zwei Spielern ein Podest mit zwei Stufen', () => {
    const { container } = abschluss({
      daten: beispielAbschluss(2),
      namen: sitzNamen(beispielSitze(2), 2),
      farben: beispielFarben(2),
    });
    expect(container.querySelectorAll('[data-golf-podest]')).toHaveLength(2);
  });

  it('die Endtafel steht in der Reihenfolge des Kerns, mit Lochwerten, Summe und „zu Par"', () => {
    const { container } = abschluss();
    const zeilen = [...container.querySelectorAll('[data-golf-rang]')] as HTMLElement[];
    expect(zeilen.map((z) => z.getAttribute('data-golf-rang'))).toEqual(['0', '2', '1', '3']);
    expect(zeilen[0]).toHaveAttribute('data-ich');
    expect(zeilen[0]).toHaveAttribute('data-sieger');
    expect(zeilen[1]).toHaveAttribute('data-sieger');
    expect(zeilen[2]).not.toHaveAttribute('data-sieger');

    // Robin: 2 3 2 4 3 2 = 16, zwei unter Par 18.
    const robin = [...zeilen[0]!.querySelectorAll('td')].map((td) => td.textContent);
    expect(robin).toEqual(['1', '2', '3', '2', '4', '3', '2', '16', '−2']);
    // Ida: die Strafzahl 8 in Loch 3 steht roh in der Tafel, wie in der Summe.
    const ida = [...zeilen[3]!.querySelectorAll('td')].map((td) => td.textContent);
    expect(ida).toEqual(['4', '4', '3', '8', '4', '3', '3', '25', '+7']);

    // Der Kopf nennt je Loch die Nummer und das Par.
    const kopf = [...container.querySelectorAll('thead th')].map((th) => th.textContent);
    expect(kopf.slice(2, 8)).toEqual(['12', '23', '33', '44', '53', '63']);
  });

  it('zeigt Trophäen nur, wenn der Server sie gebucht hat — nie eine erfundene Null', () => {
    const { container, unmount } = abschluss();
    expect(container.querySelector('[data-golf-trophaeen]')).toBeNull();
    unmount();

    const plus = abschluss({ trophaeen: 12 });
    expect(plus.container.querySelector('[data-golf-trophaeen]')).toHaveTextContent('+12 Trophäen');
    plus.unmount();

    const minus = abschluss({ trophaeen: -4, eigenerSitz: 3 });
    // Das echte Minuszeichen, nicht der Bindestrich.
    expect(minus.container.querySelector('[data-golf-trophaeen]')).toHaveTextContent('−4 Trophäen');
    expect(minus.container.querySelector('[data-golf-trophaeen]')).not.toHaveAttribute('data-plus');
  });

  it('sagt mit einem Gast am Tisch, dass die Runde nicht zählt (alte Regel, ohne Umfang `kisten`)', () => {
    setzeUmfang(['golf']);
    const { container } = abschluss({ gastAmTisch: true });
    setzeUmfang(null);
    expect(container.querySelector('[data-gast-hinweis]')).toHaveTextContent(
      'Ein Gast spielt mit - diese Runde zählt nicht für die Rangliste.',
    );
  });

  it('sagt, solange der Server das Ergebnis noch nicht bestätigt hat', () => {
    abschluss({ bestaetigt: false });
    expect(screen.getByText('Ergebnis wird bestätigt …')).toBeInTheDocument();
  });

  it('feiert bei einem strittigen Ergebnis niemanden', () => {
    abschluss({ strittig: true });
    expect(screen.getByRole('alert')).toHaveTextContent(/strittig/);
    expect(screen.queryByRole('heading', { name: 'Gewonnen!' })).toBeNull();
  });

  it('„Noch einmal" und „Zurück ins Menü" melden sich beim Aufrufer', () => {
    const { onNochmal, onZurueck } = abschluss();
    fireEvent.click(screen.getByRole('button', { name: 'Noch einmal' }));
    expect(onNochmal).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Zurück ins Menü' }));
    expect(onZurueck).toHaveBeenCalledTimes(1);
  });

  it('bietet je Loch ein Replay an — aber nur, wenn es etwas nachzurechnen gibt', () => {
    const onReplay = vi.fn();
    const mit = abschluss({ onReplay });
    const reihe = screen.getByRole('navigation', { name: 'Löcher nochmal ansehen' });
    expect(within(reihe).getAllByRole('button')).toHaveLength(6);
    fireEvent.click(within(reihe).getByRole('button', { name: 'Nochmal ansehen: Loch 3' }));
    expect(onReplay).toHaveBeenCalledWith(2);
    mit.unmount();

    abschluss();
    expect(screen.queryByRole('navigation', { name: 'Löcher nochmal ansehen' })).toBeNull();
  });

  it('als Zuschauer ohne eigenen Sitz steht „Ergebnis" statt eines Platzes', () => {
    abschluss({ eigenerSitz: -1 });
    expect(screen.getByRole('heading', { level: 1, name: 'Ergebnis' })).toBeInTheDocument();
  });
});

/*
 * Sobald der Server den Ausgang kennt, gelten SEINE Plätze. Die Beispieltafel
 * sagt lokal: Robin 16 und Maximiliane 16 auf 1, Tom 17 auf 3, Ida 25 auf 4.
 * Hier hat sich dieses Gerät verrechnet — der Server hält Tom für den Sieger.
 */
describe('Abschluss mit den Plätzen des Servers', () => {
  const AUSGANG = { schlaege: [18, 15, 16, 25], strittig: false };
  const STAND = [
    { seat: 0, place: 3 },
    { seat: 1, place: 1 },
    { seat: 2, place: 2 },
    { seat: 3, place: 4 },
  ];

  it('ohne Ausgang oder ohne Rangfolge bleibt die eigene Rechnung stehen', () => {
    const daten = beispielAbschluss(4);
    expect(mitServerPlaetzen(daten, null, STAND)).toBe(daten);
    expect(mitServerPlaetzen(daten, AUSGANG, null)).toBe(daten);
    expect(mitServerPlaetzen(daten, AUSGANG, [])).toBe(daten);
  });

  it('übernimmt Platz und bestätigte Schlagsumme des Servers, in seiner Reihenfolge', () => {
    const daten = mitServerPlaetzen(beispielAbschluss(4), AUSGANG, STAND);
    expect(daten.platz).toEqual([
      { sitz: 1, platz: 1, schlaege: 15 },
      { sitz: 2, platz: 2, schlaege: 16 },
      { sitz: 0, platz: 3, schlaege: 18 },
      { sitz: 3, platz: 4, schlaege: 25 },
    ]);
    // Die Lochwerte bleiben die eigenen — andere hat dieses Gerät nicht.
    expect(daten.ergebnis).toEqual(beispielAbschluss(4).ergebnis);
  });

  it('Podest, Überschrift und Siegermarke folgen dem Server, nicht der lokalen Rangfolge', () => {
    const { container } = abschluss({ daten: mitServerPlaetzen(beispielAbschluss(4), AUSGANG, STAND) });
    expect(screen.getByRole('heading', { level: 1, name: 'Platz 3 von 4' })).toBeInTheDocument();
    expect(container.querySelector('[data-golf-abschluss]')).not.toHaveAttribute('data-sieg');
    const stufen = [...container.querySelectorAll('[data-golf-podest]')] as HTMLElement[];
    expect(stufen.map((s) => s.getAttribute('data-golf-podest'))).toEqual(['2', '1', '0']);
    const sieger = [...container.querySelectorAll('[data-sieger]')].map((z) => z.getAttribute('data-golf-rang'));
    expect(sieger).toEqual(['1']);
  });

  it('strittig: alle auf Platz 1, niemand gefeiert, keine Siegermarke — die Summen bleiben die eigenen', () => {
    const strittig = { schlaege: [0, 0, 0, 0], strittig: true };
    const alleEins = [0, 1, 2, 3].map((seat) => ({ seat, place: 1 }));
    const daten = mitServerPlaetzen(beispielAbschluss(4), strittig, alleEins);
    expect(daten.platz.map((z) => z.platz)).toEqual([1, 1, 1, 1]);
    expect(daten.platz.map((z) => z.schlaege)).toEqual([16, 17, 16, 25]);

    const { container } = abschluss({ daten, strittig: true });
    expect(screen.queryByRole('heading', { name: 'Gewonnen!' })).toBeNull();
    expect(container.querySelector('[data-golf-abschluss]')).not.toHaveAttribute('data-sieg');
    expect(container.querySelectorAll('[data-sieger]')).toHaveLength(0);
    expect(screen.getByRole('heading', { level: 1, name: 'Platz 1 von 4' })).toBeInTheDocument();
  });
});

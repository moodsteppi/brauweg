import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Die Mitspielersuche von Filler am Bildschirm.
 *
 * Dieselbe Anlage wie Tafelrunde.suche.test.tsx, und aus demselben Grund: Der
 * Bildschirm fragt im Sekundentakt nach, und wer das mit echten Netzaufrufen
 * prueft, prueft nichts.
 *
 * Die Regeln der Schlange selbst (30 Sekunden ab dem Ersten, Bots als Rest)
 * liegen im Server und sind dort geprueft (packages/server/test/suche.test.ts).
 * Hier geht es um die Verdrahtung — und um das, was beim Umbau vom
 * 06.09.2026 leicht liegenbleibt: dass der Bot-Tisch weiterhin seine
 * Spielart mitschickt, obwohl die Suche keine mehr kennt.
 */

// `vi.hoisted`, weil `vi.mock` an den Dateianfang wandert: Ohne das stehen die
// Attrappen zum Zeitpunkt des Ersetzens noch nicht.
const { sucheStarten, sucheStand, sucheAbbrechen, createTable, joinTable, tables, leaveTable, defaults } =
  vi.hoisted(() => ({
    sucheStarten: vi.fn(),
    sucheStand: vi.fn(),
    sucheAbbrechen: vi.fn(),
    createTable: vi.fn(),
    joinTable: vi.fn(),
    tables: vi.fn(),
    leaveTable: vi.fn(),
    defaults: vi.fn(),
  }));

vi.mock('../api', () => ({
  // Ohne Spielarten vom Server: Der Bildschirm legt `variante` dann selbst
  // auf die Vorgabe — derselbe Regelsatz wie die Spielart des Moduls.
  spielartenApi: { liste: () => Promise.reject(new Error('ohne Spielarten')) },
  api: {
    sucheStarten,
    sucheStand,
    sucheAbbrechen,
    createTable,
    joinTable,
    tables,
    leaveTable,
    defaults,
    aktiveSpieler: () => Promise.resolve({ aktiv: 3 }),
  },
}));

/** Kein Tisch, keine Sicht: der Zustand waehrend und kurz nach der Suche. */
const tischStand: unknown = {
  view: null,
  party: null,
  table: null,
  status: 'connecting',
  send: () => {},
};

vi.mock('../useTable', () => ({
  useTable: () => tischStand,
}));

import { Filler } from './Filler';

/** Laesst die Zusagen durchlaufen, die der Effekt angestossen hat. */
async function durchatmen(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Einen Abruf des Suchtakts ausloesen. */
async function einTakt(): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(1000);
  });
  await durchatmen();
}

/** Was `GET /games/<spiel>/defaults` liefert — die Vorgabe des Moduls. */
const VORGABE = { spalten: 8, zeilen: 7, farben: 6, variante: 'nebel', barrieren: 10 };

describe('Filler: Mitspieler suchen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sucheStarten.mockReset();
    sucheStand.mockReset();
    sucheAbbrechen.mockReset().mockResolvedValue({ ok: true });
    createTable.mockReset();
    joinTable.mockReset();
    tables.mockReset().mockResolvedValue([]);
    leaveTable.mockReset().mockResolvedValue({ ok: true });
    /*
     * Der Bildschirm holt den Regelsatz seit dem 07.09.2026 beim Server,
     * statt ihn abzuschreiben (src/spiel-vorgabe.ts). Hier steht deshalb die
     * ANTWORT DES SERVERS und nicht eine zweite Abschrift: Was das Modul
     * wirklich vorgibt, prueft der Vertrag in src/vertrag/.
     */
    defaults.mockReset().mockResolvedValue({
      config: VORGABE,
      protocolVersion: 1,
      seatCounts: [2],
      rounds: {},
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function suchen(): Promise<void> {
    render(<Filler onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Online Match suchen…' }));
    await durchatmen();
  }

  it('zeigt Countdown und einen neutralen Satz, keine Zahl', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: true, suchende: 2, restMs: 21_400, tischId: null });

    await suchen();
    expect(screen.getByText('30')).toBeTruthy();
    // Keine Zahl, kein Wort über Bots oder KI (Robin, 06.12.2026).
    expect(screen.getByText('Wir stellen den Tisch zusammen …')).toBeTruthy();

    await einTakt();
    // Aufgerundet, damit die Anzeige nicht bei 0 haengt, solange noch gewartet
    // wird: 21,4 Sekunden sind "22".
    expect(screen.getByText('22')).toBeTruthy();
    expect(screen.queryByText(/Spieler gefunden|Bot/)).toBeNull();
  });

  it('sucht nicht mehr ueber die Tischliste', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: true, suchende: 1, restMs: 29_000, tischId: null });

    await suchen();
    await einTakt();

    /*
     * Der Kern des Umbaus vom 06.09.2026: Kein `tables`, kein `joinTable`,
     * kein selbst aufgemachter Tisch. Genau daraus bestand die alte Suche —
     * samt dem Wettrennen, das im 2,5-Sekunden-Takt zwei Tische wieder
     * zusammenfuehren musste.
     */
    expect(tables).not.toHaveBeenCalled();
    expect(joinTable).not.toHaveBeenCalled();
    expect(createTable).not.toHaveBeenCalled();
  });

  it('fragt weiter nach, solange gesucht wird - das ist das Lebenszeichen', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: true, suchende: 1, restMs: 28_000, tischId: null });

    await suchen();
    expect(sucheStand).not.toHaveBeenCalled();
    await einTakt();
    await einTakt();
    await einTakt();
    expect(sucheStand).toHaveBeenCalledTimes(3);
  });

  it('geht mit der Tischkennung ohne Rueckfrage in die Partie', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: false, suchende: 0, restMs: 0, tischId: 'tisch-7' });

    await suchen();
    await einTakt();

    // Kein Knopf dazwischen: Der Suchbildschirm ist weg, der Tisch baut sich auf.
    expect(screen.queryByRole('button', { name: 'Online Match suchen…' })).toBeNull();
    expect(screen.getByText('Tisch wird aufgebaut')).toBeTruthy();

    // Und es wird nicht weiter nachgefragt, wenn die Suche vorbei ist.
    const bisher = sucheStand.mock.calls.length;
    await einTakt();
    expect(sucheStand.mock.calls.length).toBe(bisher);
  });

  it('Abbrechen meldet den Austritt und fuehrt zurueck ins Menue', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 2, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: true, suchende: 2, restMs: 20_000, tischId: null });

    await suchen();
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await durchatmen();

    expect(sucheAbbrechen).toHaveBeenCalledWith('filler');
    expect(screen.getByRole('button', { name: 'Online Match suchen…' })).toBeTruthy();

    // Kein Nachfragen mehr — sonst haenge man weiter in der Schlange.
    const bisher = sucheStand.mock.calls.length;
    await einTakt();
    expect(sucheStand.mock.calls.length).toBe(bisher);
  });

  it('sagt es, wenn der Server die Suche nicht mehr kennt', async () => {
    // Passiert nach einem Neustart des Servers: Die Schlange liegt im
    // Arbeitsspeicher und ist dann weg. Stumm weiterdrehen waere das
    // Schlimmste, was der Bildschirm hier tun kann.
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    sucheStand.mockResolvedValue({ sucht: false, suchende: 0, restMs: 0, tischId: null });

    await suchen();
    await einTakt();

    expect(screen.getByText(/Suche wurde beendet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Online Match suchen…' })).toBeTruthy();
  });

  it('der Bot-Tisch behaelt die gewaehlte Spielart', async () => {
    /*
     * Der Schalter wirkt seit dem Umbau nur noch auf diesen Knopf — die
     * Schlange nimmt den Regelsatz des Moduls. Waere die Spielart hier
     * mitgestrichen worden, liesse sich "Build" ueberhaupt nicht mehr spielen.
     */
    createTable.mockResolvedValue({ id: 'tisch-9', joinCode: null });
    render(<Filler onBack={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Build' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bot spielen' }));
    await durchatmen();

    expect(createTable).toHaveBeenCalledTimes(1);
    expect(createTable.mock.calls[0]?.[0]).toMatchObject({
      gameId: 'filler',
      seats: 2,
      fillWithBots: true,
      config: { variante: 'build' },
    });
  });

  it('legt die Spielart auf den Regelsatz des Servers, statt ihn abzuschreiben', async () => {
    /*
     * Bis zum 07.09.2026 stand der Regelsatz als Konstante im Bildschirm. Der
     * Server schreibt eine mitgeschickte `config` unveraendert als Regelsatz
     * des Tisches fest — die Abschrift UEBERSTIMMTE also das Modul, und beim
     * Auseinanderlaufen wurde nichts rot. Diese Probe haelt beides fest: dass
     * gefragt wird, und dass die Antwort ungekuerzt mitgeht.
     */
    createTable.mockResolvedValue({ id: 'tisch-10', joinCode: null });
    render(<Filler onBack={() => {}} />);
    await durchatmen();
    // Ausdruecklich, weil die zuletzt gewaehlte Spielart im localStorage
    // ueberlebt — auch zwischen zwei Proben derselben Datei.
    fireEvent.click(screen.getByRole('button', { name: 'Nebel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bot spielen' }));
    await durchatmen();

    expect(defaults).toHaveBeenCalledWith('filler');
    expect(createTable.mock.calls[0]?.[0]).toMatchObject({
      config: { ...VORGABE, variante: 'nebel' },
    });
  });

  it('Extreme schickt keine eigene Farbzahl, die setzt das Modul', async () => {
    // Bis zum 23.09.2026 setzte der Bildschirm in Extreme selbst `farben: 7`,
    // weil das Modul nur EINE Farbzahl fuer alle Spielarten kannte. Seitdem
    // kommt die Farbzahl je Spielart aus dem Modul (`farbzahlAus`), und der
    // Bildschirm schreibt keine Sieben mehr in den Regelsatz. Diese Probe
    // haelt fest, dass er es auch nicht heimlich wieder tut: Die Vorgabe des
    // Servers geht bei Extreme genauso ungekuerzt mit wie bei Nebel darueber.
    createTable.mockResolvedValue({ id: 'tisch-11', joinCode: null });
    render(<Filler onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Extreme' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bot spielen' }));
    await durchatmen();

    expect(createTable.mock.calls[0]?.[0]).toMatchObject({
      config: { ...VORGABE, variante: 'extreme' },
    });
    expect(createTable.mock.calls[0]?.[0].config.farben).toBe(VORGABE.farben);
  });
});

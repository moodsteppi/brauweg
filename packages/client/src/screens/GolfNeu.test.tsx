import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setzeUmfang } from '../umfang';

/*
 * GolfNeu am Bildschirm: Einstieg, Suche, Bot-Tisch, Wartesaal.
 *
 * Geprüft wird die Verdrahtung, nicht die Optik — vor allem die Stelle, an
 * der Tafelrunde einmal danebenlag (CLAUDE.md): Der Regelsatz eines Tisches
 * ist der der gewählten Spielart, GENAU wie der Server sie liefert. Keine
 * Kopie, nichts dazugeschrieben, nichts weggelassen — sonst überstimmte der
 * Bildschirm das Modul, ohne dass irgendwo ein Fehler auffiele.
 *
 * Die Partie selbst kommt hier nicht vor: Sie braucht die 3D-Bühne, und
 * `three` darf in Vitest nicht starten. Die Bühne wird nur über `lazy`
 * geladen (Partie.tsx) — diese Tests kommen nie so weit, und zur Sicherheit
 * steht an ihrer Stelle eine Attrappe.
 */

const { createTable, leaveTable, me, sucheStarten, tableRules, tischMitCode, startNow, setSeatColor, setRules } = vi.hoisted(() => ({
  createTable: vi.fn(),
  leaveTable: vi.fn(),
  me: vi.fn(),
  sucheStarten: vi.fn(),
  tableRules: vi.fn(),
  tischMitCode: vi.fn(),
  startNow: vi.fn(),
  setSeatColor: vi.fn(),
  setRules: vi.fn(),
}));

const { spielartenListe } = vi.hoisted(() => ({
  spielartenListe: vi.fn(() => Promise.resolve({ spielarten: [] as unknown[] })),
}));

vi.mock('../api', () => ({
  api: {
    createTable,
    leaveTable,
    me,
    sucheStarten,
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
    tableRules,
    tischMitCode,
  },
  spielartenApi: { liste: () => spielartenListe() },
}));

let tischStand: unknown = null;
vi.mock('../useTable', () => ({
  useTable: () => tischStand,
}));

vi.mock('../minispiele/golf/neu/Buehnenrahmen', () => ({
  default: () => <div data-buehne-attrappe="" />,
}));

import { GolfNeu } from './GolfNeu';

/** Die Spielarten, wie der Server sie liefert: alte und neue gemischt. */
const BURGHOF = { id: 'burghof', runden: 6, config: { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' } };
const EISBERG = { id: 'eisberg', runden: 6, config: { kurs: 'eisberg', bahnsatz: 'neu', modus: 'fun', variante: 'eisberg' } };
const ALLE = [
  { id: 'anfaengerrunde', runden: 6, config: { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' } },
  { id: 'eiszeit', runden: 8, config: { kurs: 'eiszeit', variante: 'eiszeit' } },
  BURGHOF,
  { id: 'piratenbucht', runden: 6, config: { kurs: 'piratenbucht', bahnsatz: 'neu', modus: 'fun', variante: 'piratenbucht' } },
  EISBERG,
];

interface Platz {
  seat: number;
  displayName: string | null;
  accountId: string | null;
  isBot: boolean;
  avatarUrl: string | null;
  farbe?: number | null;
  gast?: boolean;
}

function stand(sitze: Platz[] | null, status = 'waiting'): unknown {
  return {
    view: null,
    party: null,
    table: sitze === null ? null : { seats: sitze, status, rounds: 6, regelstand: 'r1' },
    status: sitze === null ? 'connecting' : 'open',
    send: () => {},
    sendTakt: () => {},
    reconnect: () => {},
    startNow,
    setSeatColor,
    setRules,
  };
}

const ICH: Platz = { seat: 0, displayName: 'Ich', accountId: 'konto-1', isBot: false, avatarUrl: null, farbe: null };
const TOM: Platz = { seat: 1, displayName: 'Tom', accountId: 'konto-2', isBot: false, avatarUrl: null, farbe: null };
const FREI: Platz = { seat: 2, displayName: null, accountId: null, isBot: false, avatarUrl: null, farbe: null };

async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  for (const f of [createTable, leaveTable, me, sucheStarten, tableRules, tischMitCode, startNow, setSeatColor, setRules]) f.mockReset();
  createTable.mockResolvedValue({ id: 'neu-1', joinCode: 'K7X9MQ' });
  leaveTable.mockResolvedValue({ ok: true });
  me.mockResolvedValue({ id: 'konto-1', displayName: 'Ich' });
  tableRules.mockResolvedValue({ config: BURGHOF.config });
  tischMitCode.mockResolvedValue({ table: { id: 't', gameId: 'golf', status: 'waiting', joinCode: 'ABC123' } });
  spielartenListe.mockReset().mockResolvedValue({ spielarten: ALLE });
  tischStand = stand(null);
  localStorage.clear();
});

describe('GolfNeu: Einstieg', () => {
  it('zeigt nur die drei neuen Kurse — die alten gehören dem alten Golf', async () => {
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    for (const name of ['Burghof', 'Piratenbucht', 'Eisberg']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Eiszeit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Anfängerrunde' })).toBeNull();
  });

  it('Quick-Play sucht im gewählten Kurs — mit dem Regelsatz der Spielart, unverändert', async () => {
    sucheStarten.mockResolvedValue({
      sucht: true,
      suchende: 2,
      restMs: 23_000,
      tischId: null,
      wartende: [
        { id: 'a', name: 'Ich', bildUrl: null },
        { id: 'b', name: 'Tom', bildUrl: null },
      ],
    });
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Eisberg' }));
    fireEvent.click(screen.getByRole('button', { name: /^Quick-Play/ }));
    await durchatmen();

    expect(sucheStarten).toHaveBeenCalledTimes(1);
    expect(sucheStarten.mock.calls[0]?.[0]).toBe('golf');
    // Dasselbe Objekt, das der Server geliefert hat — keine Abschrift.
    expect(sucheStarten.mock.calls[0]?.[1]).toBe(EISBERG.config);
    expect(createTable).not.toHaveBeenCalled();

    // Die Suche zeigt nur Restzeit und einen neutralen Satz — keine Wartenden,
    // keine Zahl, keine Bots (Robin, 06.12.2026).
    expect(screen.getByRole('heading', { name: 'Mitspieler suchen' })).toBeInTheDocument();
    expect(screen.getByText('Golf · Eisberg')).toBeInTheDocument();
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
    expect(screen.getByText('Geschätzte Wartezeit – wir stellen den Tisch zusammen …')).toBeInTheDocument();
    expect(screen.queryByText('Tom')).toBeNull();
    expect(screen.queryByText(/Spieler gefunden|Bots/)).toBeNull();
  });

  it('die Suche verträgt einen Server, der keine Wartenden schickt', async () => {
    sucheStarten.mockResolvedValue({ sucht: true, suchende: 1, restMs: 30_000, tischId: null });
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: /^Quick-Play/ }));
    await durchatmen();
    expect(screen.getByLabelText('Geschätzte Wartezeit: etwa 30 Sekunden')).toHaveTextContent('~30 s');
    expect(screen.getByText('Geschätzte Wartezeit – wir stellen den Tisch zusammen …')).toBeInTheDocument();
  });

  it('„Gegen Bots" legt den Tisch mit Kurs, Botzahl und Stärke an — der Regelsatz ist der der Spielart', async () => {
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    expect(screen.getByRole('heading', { name: 'Gegen Bots' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Experte' }));
    fireEvent.click(screen.getByRole('button', { name: 'Los' }));
    await durchatmen();

    expect(createTable).toHaveBeenCalledTimes(1);
    const auftrag = createTable.mock.calls[0]?.[0];
    expect(auftrag).toMatchObject({
      gameId: 'golf',
      seats: 6,
      rounds: 6,
      visibility: 'on_request',
      fillWithBots: true,
      botLevel: 'experte',
    });
    expect(auftrag.config).toBe(BURGHOF.config);
  });

  it('merkt sich Botzahl und Stärke — unter eigenen Schlüsseln, das alte Golf bleibt unberührt', async () => {
    const erster = render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Profi' }));
    expect(localStorage.getItem('golf.neu.bots')).toBe('2');
    expect(localStorage.getItem('golf.neu.botstufe')).toBe('genie');
    expect(localStorage.getItem('golf.bots')).toBeNull();
    expect(localStorage.getItem('golf.botstufe')).toBeNull();
    erster.unmount();

    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Profi' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('zeigt die Meldung, wenn der Tisch sich nicht aufmachen lässt, und bleibt bedienbar', async () => {
    createTable.mockRejectedValue(new Error('kaputt'));
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    await durchatmen();
    expect(screen.getByRole('alert')).toHaveTextContent('Die Gruppe ließ sich nicht öffnen.');
    expect(screen.getByRole('button', { name: 'Mit Freunden' })).toBeEnabled();
  });

  it('wer vor der Antwort auf „Mit Freunden" geht, lässt keinen verwaisten Tisch zurück', async () => {
    let antworte: (wert: { id: string; joinCode: string }) => void = () => {};
    createTable.mockReturnValue(
      new Promise((fertig) => {
        antworte = fertig;
      }),
    );
    const ansicht = render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    await durchatmen();
    expect(createTable).toHaveBeenCalledTimes(1);

    ansicht.unmount();
    antworte({ id: 'spaet-1', joinCode: 'K7X9MQ' });
    await durchatmen();
    expect(leaveTable).toHaveBeenCalledWith('spaet-1');
  });

  it('der Zurück-Knopf des Einstiegs führt aus dem Spiel', async () => {
    const onBack = vi.fn();
    render(<GolfNeu onBack={onBack} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('GolfNeu: Wartesaal', () => {
  it('„Mit Freunden" macht einen Tisch für acht auf und zeigt den Code aus der Antwort', async () => {
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    tischStand = stand([ICH, TOM, FREI]);
    fireEvent.click(screen.getByRole('button', { name: 'Mit Freunden' }));
    await durchatmen();

    const auftrag = createTable.mock.calls[0]?.[0];
    expect(auftrag).toMatchObject({ gameId: 'golf', seats: 8, rounds: 6, visibility: 'on_request' });
    expect(auftrag.fillWithBots).toBeUndefined();
    expect(auftrag.config).toBe(BURGHOF.config);

    expect(screen.getByRole('heading', { name: 'Gruppe' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Beitrittscode K7X9MQ/ })).toBeInTheDocument();
    // Der Code kam mit der Antwort — ein zweiter Ruf dafür wäre überflüssig.
    expect(tischMitCode).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Link teilen' })).toBeInTheDocument();
    // Ein Platz ist frei: Freunde lassen sich einladen.
    expect(screen.getByRole('button', { name: 'Freund einladen' })).toBeInTheDocument();
  });

  it('der Gastgeber startet mit der Bahnzahl des Kurses und kann die Farbe wechseln', async () => {
    tischStand = stand([ICH, TOM, FREI]);
    render(<GolfNeu startTisch="tisch-1" onBack={() => {}} />);
    await durchatmen();

    // Wer zurückkehrt, holt den Code nach.
    expect(tischMitCode).toHaveBeenCalledWith('tisch-1');
    expect(screen.getByRole('button', { name: /Beitrittscode ABC123/ })).toBeInTheDocument();

    fireEvent.click(document.querySelector('[data-golf-farbe="0"]') as HTMLElement);
    expect(setSeatColor).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Starten' }));
    expect(startNow).toHaveBeenCalledWith(6);
  });

  it('der Gastgeber stellt den Kurs um — mit dem fertigen Regelsatz der Spielart', async () => {
    tischStand = stand([ICH, TOM, FREI]);
    render(<GolfNeu startTisch="tisch-1" onBack={() => {}} />);
    await durchatmen();
    expect(screen.getByRole('button', { name: 'Burghof' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Eisberg' }));
    expect(setRules).toHaveBeenCalledTimes(1);
    expect(setRules.mock.calls[0]?.[0]).toBe(EISBERG.config);
    // Der Tipp wirkt sofort am eigenen Bild, nicht erst nach der Runde über den Server.
    expect(screen.getByRole('button', { name: 'Eisberg' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('wer nicht Gastgeber ist, wartet — ohne Startknopf, ohne Kurswahl', async () => {
    me.mockResolvedValue({ id: 'konto-2', displayName: 'Tom' });
    tischStand = stand([ICH, TOM, FREI]);
    render(<GolfNeu startTisch="tisch-1" onBack={() => {}} />);
    await durchatmen();

    expect(screen.queryByRole('button', { name: 'Starten' })).toBeNull();
    expect(screen.getByText('Warten, bis Ich startet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Eisberg' })).toBeNull();
    expect(document.querySelector('[data-golf-tischwahl]')).toHaveTextContent('Gespielt wird der Kurs Burghof.');
    // Die Farbe wechselt jeder für sich — auch wer nicht startet.
    expect(document.querySelector('[data-golf-farbe="1"]')).not.toBeNull();
    expect(document.querySelector('[data-golf-farbe="0"]')).toBeNull();
  });

  it('sagt vor dem Start, wenn ein Gast am Tisch sitzt (alte Regel, ohne Umfang `kisten`)', async () => {
    setzeUmfang(['golf']);
    try {
      tischStand = stand([ICH, { ...TOM, gast: true }, FREI]);
      render(<GolfNeu startTisch="tisch-1" onBack={() => {}} />);
      await durchatmen();
      expect(document.querySelector('[data-gast-hinweis]')).toHaveTextContent(/zählt nicht für die Rangliste/);
    } finally {
      setzeUmfang(null);
    }
  });

  it('„Gruppe verlassen" führt vom zugeteilten Tisch zurück nach Hause', async () => {
    const onBack = vi.fn();
    tischStand = stand([ICH, TOM, FREI]);
    render(<GolfNeu startTisch="tisch-1" onBack={onBack} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Gruppe verlassen' }));
    await durchatmen();
    expect(leaveTable).toHaveBeenCalledWith('tisch-1');
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('ein Tisch, der von selbst startet, zeigt das Ladebild statt eines Wartesaals', async () => {
    render(<GolfNeu onBack={() => {}} />);
    await durchatmen();
    tischStand = stand([ICH, { ...TOM, isBot: true, accountId: null }]);
    fireEvent.click(screen.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(screen.getByRole('button', { name: 'Los' }));
    await durchatmen();
    expect(document.querySelector('[data-golf-ladebild]')).not.toBeNull();
    expect(screen.queryByRole('heading', { name: 'Gruppe' })).toBeNull();
  });
});

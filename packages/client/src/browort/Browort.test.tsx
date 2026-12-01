import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api';
import type { BrowortAnsicht } from './sicht';

/*
 * Browort (Browort.tsx): Getippt wird mit der eigenen Tastatur, geraten auf
 * dem Server. Ein Wort, das der Server nicht kennt, kostet nichts — die
 * Zeile bleibt stehen. Am Ende stehen Loesung, Belohnung und Zahlen da.
 */

const { browort, browortVersuch, quadorle, quadorleVersuch } = vi.hoisted(() => ({
  browort: vi.fn(), browortVersuch: vi.fn(), quadorle: vi.fn(), quadorleVersuch: vi.fn(),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, browort, browortVersuch, quadorle, quadorleVersuch } };
});
vi.mock('../klang', () => ({ spiele: vi.fn() }));

import { Browort } from './Browort';
import { setzeSprachwahl } from '../i18n';

function stand(teil: Partial<BrowortAnsicht> = {}): BrowortAnsicht {
  return {
    tag: '2026-10-23',
    versuche: [],
    maxVersuche: 6,
    fertig: false,
    geloest: false,
    loesung: null,
    serie: { serie: 2, beste: 4, heuteGespielt: false, brauchtSchutz: false, schutzFrei: true },
    statistik: { gespielt: 5, geloest: 4, schnitt: 3.5, verteilung: [0, 1, 1, 1, 1, 0] },
    ...teil,
  };
}

function tippe(wort: string): void {
  for (const buchstabe of wort) fireEvent.pointerDown(screen.getByRole('button', { name: buchstabe }));
}

describe('Browort', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Die Erwartungen sind deutsch; der Testlauf spricht Englisch (jsdom meldet en-US).
    setzeSprachwahl('de');
  });

  it('zeigt Serie und Schnitt in der Flamme und lässt tippen und löschen', async () => {
    browort.mockResolvedValue(stand());
    render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    expect(await screen.findByLabelText('Serie 2, Ø 3,5 Versuche')).toBeTruthy();
    tippe('KAT');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Löschen' }));
    const zeile = screen.getAllByRole('row')[0]!;
    expect(zeile.textContent).toBe('KA');
  });

  it('verliert bei schnellem Tippen keinen Buchstaben', async () => {
    browort.mockResolvedValue(stand());
    render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await screen.findByLabelText(/Serie 2/);
    // Alle Tipps in EINEM Durchgang, ohne Darstellung dazwischen.
    act(() => {
      for (const b of 'PAPST') fireEvent.pointerDown(screen.getByRole('button', { name: b }));
    });
    expect(screen.getAllByRole('row')[0]!.textContent).toBe('PAPST');
  });

  it('ein unbekanntes Wort kostet nichts — die Meldung kommt vom Server', async () => {
    browort.mockResolvedValue(stand());
    browortVersuch.mockRejectedValue(new ApiError('browortUnbekannt', 'error.browortUnbekannt', 400));
    render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await screen.findByLabelText(/Serie 2/);
    tippe('QWERT');
    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Raten' }));
    });
    expect(browortVersuch).toHaveBeenCalledWith('QWERT');
    expect((await screen.findByRole('alert')).textContent).toBe('Das Wort kenne ich nicht.');
    expect(screen.getAllByRole('row')[0]!.textContent).toBe('QWERT');
  });

  it('zeigt am Ende Lösung, Belohnung und Verteilung', async () => {
    browort.mockResolvedValue(stand());
    const onGeaendert = vi.fn();
    browortVersuch.mockResolvedValue({
      ...stand({
        versuche: [{ wort: 'KATZE', farben: ['g', 'g', 'g', 'g', 'g'] }],
        fertig: true,
        geloest: true,
        loesung: 'KATZE',
        serie: { serie: 3, beste: 4, heuteGespielt: true, brauchtSchutz: false, schutzFrei: true },
      }),
      belohnung: { muenzen: 60, xp: 40 },
      geschuetzt: false,
    });
    render(<Browort onClose={vi.fn()} onGeaendert={onGeaendert} />);
    await screen.findByLabelText(/Serie 2/);
    tippe('KATZE');
    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Raten' }));
    });
    expect(await screen.findByText('Im ersten Versuch!')).toBeTruthy();
    expect(screen.getByText('KATZE')).toBeTruthy();
    expect(screen.getByText('+60 Münzen · +40 XP')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Raten' })).toBeNull();
    expect(onGeaendert).toHaveBeenCalled();
  });

  it('sagt auf Englisch, dass das Wort deutsch ist — auf Deutsch nicht', async () => {
    // Das Wortspiel bleibt deutsch (Wortliste, Tastatur mit Ä, Ö, Ü). Ohne
    // den Hinweis hielte ein englischer Spieler „HAFEN“ für einen Fehler.
    browort.mockResolvedValue(stand());
    setzeSprachwahl('en');
    const { unmount } = render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    expect(await screen.findByText(/German word game/)).toBeTruthy();
    expect(screen.getByText(/Word of the day/)).toBeTruthy();
    unmount();

    setzeSprachwahl('de');
    render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    expect(await screen.findByText('Das Wort des Tages')).toBeTruthy();
    expect(screen.queryByText(/Deutsches Wortspiel/)).toBeNull();
  });
  it('wertet einen Tipp auf vier Feldern aus und setzt beim Moduswechsel beide Tagesrunden fort', async () => {
    browort.mockResolvedValue(stand());
    const anfang = { tag: '2026-10-23', maxVersuche: 9, versuche: [], fertig: false, geloest: false,
      felder: Array.from({ length: 4 }, () => ({ versuche: [], geloest: false, loesung: null })) };
    const geraten = { ...anfang, versuche: ['APFEL'], felder: anfang.felder.map((_, i) => ({
      versuche: [{ wort: 'APFEL', farben: Array(5).fill(i === 0 ? 'g' : 'x') }],
      geloest: i === 0, loesung: i === 0 ? 'APFEL' : null,
    })) };
    quadorle.mockResolvedValueOnce(anfang).mockResolvedValue(geraten);
    quadorleVersuch.mockResolvedValue(geraten);
    render(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Quadorle' }));
    expect(await screen.findAllByRole('grid')).toHaveLength(4);
    tippe('APFEL');
    expect(screen.getAllByRole('row').filter(z => z.textContent === 'APFEL')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Raten' }));
    await screen.findByText('1/4 gelöst');
    expect(quadorleVersuch).toHaveBeenCalledExactlyOnceWith('APFEL', '2026-10-23', 0);
    tippe('Q');
    expect(screen.getAllByRole('row').filter(z => z.textContent === 'Q')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Klassisch' }));
    await screen.findByLabelText(/Serie 2/);
    expect(screen.getAllByRole('grid')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Quadorle' }));
    await screen.findByText('1/4 gelöst');
  });

});

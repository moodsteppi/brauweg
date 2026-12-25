import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api';
import type { BrowortAnsicht, ClanwortAnsicht } from './sicht';

/*
 * Browort (Browort.tsx): Getippt wird mit der eigenen Tastatur, geraten auf
 * dem Server. Ein Wort, das der Server nicht kennt, kostet nichts — die
 * Zeile bleibt stehen. Am Ende stehen Loesung, Belohnung und Zahlen da.
 */

const { browort, browortVersuch, quadorle, quadorleVersuch, clanwort, clanwortVersuch } = vi.hoisted(() => ({
  browort: vi.fn(), browortVersuch: vi.fn(), quadorle: vi.fn(), quadorleVersuch: vi.fn(),
  clanwort: vi.fn(), clanwortVersuch: vi.fn(),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, browort, browortVersuch, quadorle, quadorleVersuch, clanwort, clanwortVersuch } };
});
vi.mock('../klang', () => ({ spiele: vi.fn() }));

import { Browort } from './Browort';
import { Clanwort } from './Clanwort';
import { setzeSprachwahl } from '../i18n';
import { spiele } from '../klang';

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

/*
 * Die Zeitgeber der Worteingabe (useWortEingabe in Spielfeld.tsx). Sie liefen
 * weiter, wenn die Seite schon zu war: In der CI feuerte das Aufdecken nach dem
 * Abbau von jsdom („window is not defined") und färbte einen Lauf rot, dessen
 * Proben alle grün waren.
 */
describe('Zeitgeber der Worteingabe', () => {
  const versuch = (wort: string): BrowortAnsicht['versuche'][number] => ({ wort, farben: ['x', 'x', 'x', 'x', 'x'] });
  const antwort = (...worte: string[]) => ({ ...stand({ versuche: worte.map(versuch) }), belohnung: null, geschuetzt: false });
  const geloest = { fertig: true, geloest: true, loesung: 'KATZE', versuche: [versuch('KATZE')] };

  beforeEach(() => {
    vi.clearAllMocks();
    setzeSprachwahl('de');
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Rendert und wartet die erste Antwort ab — ohne `findBy`, das bei gestellter Uhr hängt. */
  async function oeffne(seite: React.JSX.Element): Promise<() => void> {
    const { unmount } = render(seite);
    await act(async () => {});
    return unmount;
  }
  async function rate(wort: string): Promise<void> {
    tippe(wort);
    await act(async () => {
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Raten' }));
    });
  }
  async function warte(ms: number): Promise<void> {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }
  const dreht = (zeile: number): boolean =>
    screen.getAllByRole('row')[zeile]!.querySelector('.is-dreht') !== null;
  const wackelt = (): boolean => document.querySelector('.is-wackelt') !== null;

  /** Eine Antwort, die erst kommt, wenn die Probe es sagt. */
  function offeneAntwort<T>(): { zusage: Promise<T>; fertig: (wert: T) => void; scheitern: (err: Error) => void } {
    let fertig!: (wert: T) => void;
    let scheitern!: (err: Error) => void;
    const zusage = new Promise<T>((ja, nein) => {
      fertig = ja;
      scheitern = nein;
    });
    return { zusage, fertig, scheitern };
  }

  it('lässt nach dem Raten und sofortigem Schließen keinen Zeitgeber offen', async () => {
    browort.mockResolvedValue(stand());
    browortVersuch.mockResolvedValue(antwort('KATZE'));
    const schliesse = await oeffne(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await rate('KATZE');
    // Sonst prüfte die Null unten nichts.
    expect(vi.getTimerCount()).toBe(1);
    schliesse();
    expect(vi.getTimerCount()).toBe(0);
    await warte(5000);
  });

  it('lässt nach einer Meldung und sofortigem Schließen keinen Zeitgeber offen', async () => {
    browort.mockResolvedValue(stand());
    const schliesse = await oeffne(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await rate('KAT');
    expect(vi.getTimerCount()).toBe(2);
    schliesse();
    expect(vi.getTimerCount()).toBe(0);
    await warte(5000);
  });

  it('deckt bei zwei schnellen Versuchen den zweiten seine volle Zeit auf', async () => {
    browort.mockResolvedValue(stand());
    browortVersuch.mockResolvedValueOnce(antwort('KATZE')).mockResolvedValueOnce(antwort('KATZE', 'PAPST'));
    await oeffne(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await rate('KATZE');
    await warte(1000);
    await rate('PAPST');
    expect(dreht(1)).toBe(true);
    // Hier liefe der Zeitgeber des ersten Versuchs ab (1300 ms nach dessen Antwort).
    await warte(1299);
    expect(dreht(1)).toBe(true);
    await warte(1);
    expect(dreht(1)).toBe(false);
  });

  it('lässt bei zwei schnellen Fehlversuchen Wackeln und Meldung die volle Zeit stehen', async () => {
    browort.mockResolvedValue(stand());
    await oeffne(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await rate('KAT');
    await warte(300);
    await rate('');
    await warte(449);
    expect(wackelt()).toBe(true);
    await warte(1);
    expect(wackelt()).toBe(false);
    // Die Meldung des zweiten Versuchs hat denselben Text wie die erste.
    await warte(1349);
    expect(screen.queryByRole('alert')).not.toBeNull();
    await warte(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Browort: eine Antwort nach dem Schließen macht keinen Ton und keinen Zeitgeber, meldet aber die fertige Runde', async () => {
    browort.mockResolvedValue(stand());
    const offen = offeneAntwort<unknown>();
    browortVersuch.mockReturnValue(offen.zusage);
    const onGeaendert = vi.fn();
    const schliesse = await oeffne(<Browort onClose={vi.fn()} onGeaendert={onGeaendert} />);
    await rate('KATZE');
    schliesse();
    vi.mocked(spiele).mockClear();
    await act(async () => offen.fertig({ ...stand(geloest), belohnung: null, geschuetzt: false }));
    expect(spiele).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    // Münzen, XP und Serie sind gebucht — der Hub dahinter muss neu laden.
    expect(onGeaendert).toHaveBeenCalledOnce();
  });

  it('Clanwort: eine Antwort nach dem Schließen macht keinen Ton und keinen Zeitgeber, meldet aber die fertige Runde', async () => {
    const clan: ClanwortAnsicht = {
      ...stand(),
      clubId: 'clan-1',
      phase: 'raten',
      waehler: null,
      zufall: true,
      wahlBis: 12,
      rangliste: [],
    };
    clanwort.mockResolvedValue({ clanwort: clan });
    const offen = offeneAntwort<unknown>();
    clanwortVersuch.mockReturnValue(offen.zusage);
    const onGeaendert = vi.fn();
    const schliesse = await oeffne(<Clanwort onClose={vi.fn()} onGeaendert={onGeaendert} />);
    await rate('KATZE');
    schliesse();
    vi.mocked(spiele).mockClear();
    await act(async () => offen.fertig({ clanwort: { ...clan, ...geloest }, belohnung: null }));
    expect(spiele).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(onGeaendert).toHaveBeenCalledOnce();
  });

  it('ein Fehler nach dem Schließen macht keinen Ton und keinen Zeitgeber', async () => {
    browort.mockResolvedValue(stand());
    const offen = offeneAntwort<unknown>();
    browortVersuch.mockReturnValue(offen.zusage);
    const schliesse = await oeffne(<Browort onClose={vi.fn()} onGeaendert={vi.fn()} />);
    await rate('KATZE');
    schliesse();
    vi.mocked(spiele).mockClear();
    await act(async () => offen.scheitern(new Error('Netz weg')));
    expect(spiele).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('spielt unter StrictMode weiter: Ton und Aufdecken kommen nach dem zweiten Einhängen', async () => {
    browort.mockResolvedValue(stand());
    browortVersuch.mockResolvedValue(antwort('KATZE'));
    await oeffne(
      <StrictMode>
        <Browort onClose={vi.fn()} onGeaendert={vi.fn()} />
      </StrictMode>,
    );
    await rate('KATZE');
    expect(spiele).toHaveBeenCalledWith('karte-legen');
    expect(dreht(0)).toBe(true);
    await warte(1300);
    expect(dreht(0)).toBe(false);
    // Auch die Tasten sind wieder frei.
    expect(screen.getByRole('button', { name: 'Raten' }).hasAttribute('disabled')).toBe(false);
  });
});

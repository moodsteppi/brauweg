import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SeatInfo } from '../../protocol';
import { INTRO_MS, Kopfband, RundenIntro, Siegertreppchen, TREPPCHEN_TAKT_MS, useRundenIntro } from './TischNeu';
import { Leute } from './Runden';
import { Abrechnung } from './Wertung';
import { MINISPIEL_NAME, type PartyMinispiel, type PartykisteSicht } from './sicht';

/*
 * Der Tisch im neuen Look (06.12.2026). Gerechnet wird dort nichts — hier
 * steht, dass Kopfband, Intro und Treppchen zeigen, was die Sicht sagt, und
 * dass ihre Uhren an Schlüsseln hängen statt an der Sicht (CLAUDE.md).
 */

const SITZE: SeatInfo[] = ['Robin', 'Anna', 'Ben', 'Emil', 'Fiete'].map((name, seat) => ({
  seat,
  displayName: name,
  accountId: `konto-${seat}`,
  isBot: seat === 4,
  avatarUrl: seat === 1 ? '/bild-anna.webp' : null,
}));

function sicht(teil: Partial<PartykisteSicht>): PartykisteSicht {
  return {
    sitz: 0,
    sitze: 5,
    rundeNr: 3,
    runden: 8,
    art: 'quiz',
    phase: 'spiel',
    trinkmodus: true,
    schluckFaktor: 1,
    minispiele: Object.keys(MINISPIEL_NAME) as PartyMinispiel[],
    botSitze: [4],
    ausgestiegen: [],
    punkte: [5, 9, 2, 7, 1],
    schlucke: [1, 0, 3, 2, 4],
    rundenPunkte: null,
    rundenSchlucke: null,
    amZug: 1,
    gehandelt: [1, 3],
    fertig: false,
    tabelle: [
      { sitz: 1, punkte: 9, schlucke: 0, platz: 1 },
      { sitz: 3, punkte: 7, schlucke: 2, platz: 2 },
      { sitz: 0, punkte: 5, schlucke: 1, platz: 3 },
      { sitz: 2, punkte: 2, schlucke: 3, platz: 4 },
      { sitz: 4, punkte: 1, schlucke: 4, platz: 5 },
    ],
    daten: { art: 'quiz', frage: 'F', antworten: ['a', 'b'], meineWahl: -1, richtig: null, wahl: null },
    regelKarte: null,
    modus: 'turnier',
    paket: null,
    eskalation: null,
    inhaltsHaerte: 1,
    inhaltsMischung: 'genau',
    inhaltsHaerteGewollt: null,
    gezeigt: [],
    weiterFehlen: null,
    letzterWurf: null,
    lager: null,
    lagerTabelle: null,
    aufstellung: null,
    finale: false,
    werBinIchThemen: null,
    ...teil,
  };
}

function schild(sitz: number): HTMLElement {
  return document.querySelector(`[data-pk-schild="${sitz}"]`) as HTMLElement;
}

afterEach(() => vi.useRealTimers());

describe('Kopfband', () => {
  it('nennt Runde und Minispiel und hat Zurück und Stand als runde Knöpfe', () => {
    const tafel = vi.fn();
    const weg = vi.fn();
    render(<Kopfband sicht={sicht({})} sitze={SITZE} tafel={false} onTafel={tafel} onVerlassen={weg} />);
    expect(screen.getByText('Allgemeinwissen')).toBeTruthy();
    expect(screen.getByText('Runde 4/8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stand anzeigen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Verlassen' }));
    expect(tafel).toHaveBeenCalledOnce();
    expect(weg).toHaveBeenCalledOnce();
  });

  it('zeigt je Sitz ein Schild mit Punkten, „Du" und wer gleichzeitig schon abgegeben hat', () => {
    render(<Kopfband sicht={sicht({})} sitze={SITZE} />);
    const liste = screen.getByRole('list', { name: 'Am Tisch' });
    expect(within(liste).getAllByRole('listitem')).toHaveLength(5);
    expect(schild(0).textContent).toBe('RDu5');
    expect(schild(0).hasAttribute('data-ich')).toBe(true);
    /* Profilbild, wo es eins gibt — sonst der Anfangsbuchstabe. */
    expect(schild(1).querySelector('img')?.getAttribute('src')).toBe('/bild-anna.webp');
    expect(schild(1).hasAttribute('data-fertig')).toBe(true);
    expect(schild(3).hasAttribute('data-fertig')).toBe(true);
    expect(schild(2).hasAttribute('data-fertig')).toBe(false);
    /* Gleichzeitiges Spiel: niemand leuchtet als „dran", auch wenn `amZug` einen Sitz nennt. */
    expect(document.querySelector('[data-dran]')).toBeNull();
    expect(schild(1).getAttribute('aria-label')).toBe('Anna hat abgegeben, 9 Punkte');
  });

  it('lässt im Reihum-Spiel den leuchten, der dran ist — und markiert, wer beim „Weiter" fehlt', () => {
    const { rerender } = render(
      <Kopfband
        sicht={sicht({ art: 'werbinich', daten: { art: 'werbinich', namen: [null, 'A', 'B', 'C', 'D'], amZug: 2, erfolg: [-1, -1, -1, -1, -1], getauscht: [0, 0, 0, 0, 0], tauschbar: [] } })}
        sitze={SITZE}
      />,
    );
    expect(schild(2).hasAttribute('data-dran')).toBe(true);
    expect(document.querySelector('[data-fertig]')).toBeNull();
    rerender(<Kopfband sicht={sicht({ phase: 'ergebnis', weiterFehlen: [0, 2] })} sitze={SITZE} />);
    expect(schild(0).hasAttribute('data-wartet')).toBe(true);
    expect(schild(2).hasAttribute('data-wartet')).toBe(true);
    expect(schild(1).hasAttribute('data-fertig')).toBe(true);
  });

  it('trägt zwölf Leute in höchstens vier Spalten', () => {
    const zwoelf = Array.from({ length: 12 }, (_, seat) => ({ ...SITZE[0]!, seat, displayName: `P${seat}` }));
    render(<Kopfband sicht={sicht({ sitze: 12, punkte: new Array<number>(12).fill(0) })} sitze={zwoelf} />);
    const liste = screen.getByRole('list', { name: 'Am Tisch' });
    expect(liste.style.getPropertyValue('--pkn-spalten')).toBe('4');
    expect(within(liste).getAllByRole('listitem')).toHaveLength(12);
  });

  it('zeigt das Finale deutlich, wenn die Sicht es meldet', () => {
    const finale = { ...sicht({ rundeNr: 7 }), finale: true } as PartykisteSicht;
    render(<Kopfband sicht={finale} sitze={SITZE} />);
    expect(screen.getByText('Finale · doppelte Punkte')).toBeTruthy();
    render(<RundenIntro sicht={finale} />);
    expect(screen.getAllByText('Finale · doppelte Punkte')).toHaveLength(2);
  });
});

describe('Rundenintro', () => {
  it('kommt je neuer Rundennummer einmal für zwei Sekunden — ein neues Sicht-Objekt räumt nichts ab', () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ nr }) => useRundenIntro(nr), { initialProps: { nr: 3 as number | null } });
    expect(result.current).toBe(3);
    act(() => vi.advanceTimersByTime(INTRO_MS - 100));
    rerender({ nr: 3 });
    expect(result.current).toBe(3);
    act(() => vi.advanceTimersByTime(100));
    expect(result.current).toBeNull();
    rerender({ nr: 4 });
    expect(result.current).toBe(4);
    rerender({ nr: null });
    expect(result.current).toBeNull();
  });

  it('sagt Runde, Minispiel und die Einzeiler-Regel an', () => {
    render(<RundenIntro sicht={sicht({ art: 'imposter' })} />);
    const intro = screen.getByRole('status');
    expect(intro.textContent).toContain('Runde 4/8');
    expect(intro.textContent).toContain('Imposter');
  });
});

describe('Siegertreppchen', () => {
  it('deckt Platz 3, dann 2, dann 1 auf', () => {
    vi.useFakeTimers();
    render(<Siegertreppchen sicht={sicht({ fertig: true })} sitze={SITZE} />);
    const auf = (): string[] =>
      [...document.querySelectorAll('[data-pk-treppchen][data-auf]')].map((e) => e.getAttribute('data-pk-treppchen') ?? '');
    expect(auf()).toEqual([]);
    act(() => vi.advanceTimersByTime(TREPPCHEN_TAKT_MS / 2));
    expect(auf()).toEqual(['3']);
    act(() => vi.advanceTimersByTime(TREPPCHEN_TAKT_MS));
    expect(auf().sort()).toEqual(['2', '3']);
    act(() => vi.advanceTimersByTime(TREPPCHEN_TAKT_MS));
    expect(auf().sort()).toEqual(['1', '2', '3']);
    /* Der Erste steht in der Mitte — und ist der aus der Tabelle der Sicht. */
    expect(document.querySelector('[data-pk-treppchen="1"]')?.textContent).toContain('Anna');
  });
});

describe('Neu gestaltete Bausteine behalten ihre Namen', () => {
  it('Personenknöpfe heißen weiter wie der Mensch, das Gesicht ist Zierde', () => {
    const wahl = vi.fn();
    render(<Leute sicht={sicht({})} sitze={SITZE} gewaehlt={-1} gesperrt={false} beiWahl={wahl} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ben' }));
    expect(wahl).toHaveBeenCalledWith(2);
  });

  it('die Abrechnung nennt nur, wer etwas bekommen hat, und hat einen Weiter-Knopf', () => {
    const sende = vi.fn();
    render(
      <Abrechnung
        sicht={sicht({ phase: 'ergebnis', rundenPunkte: [2, 0, 2, 0, 0], rundenSchlucke: [0, 1, 0, 0, 0] })}
        sitze={SITZE}
        binFertig={false}
        sende={sende}
      />,
    );
    const liste = screen.getByRole('list', { name: 'Ergebnis der Runde' });
    expect(within(liste).getAllByRole('listitem').map((z) => z.textContent)).toEqual(['RDu+2', 'BBen+2', 'Anna1 Schluck']);
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(sende).toHaveBeenCalledWith({ art: 'bereit' });
  });
});

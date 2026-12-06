import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { SeatInfo } from '../../protocol';
import { FinaleHinweis } from './KennIchNicht';
import { Runde } from './Runden';
import { MINISPIEL_NAME, type PartyMinispiel, type PartyMinispielSicht, type PartykisteSicht } from './sicht';
import { ThemenChips } from './ThemenChips';
import { KEINE_WAHL, themaUmschalten } from './wahl';

/*
 * Die Neuerungen vom 06.12.2026 am Bildschirm. Die Regeln selbst prueft das
 * Modul (packages/game-partykiste/test/neue-spiele.test.ts); hier steht, was
 * der Bildschirm aus der Sicht macht: Knoepfe genau dort, wo die Sicht sie
 * erlaubt, und keine eigene Rechnung.
 */

const SITZE: SeatInfo[] = ['Robin', 'Jan', 'Tom', 'Emil'].map((name, seat) => ({
  seat,
  displayName: name,
  accountId: `konto-${seat}`,
  isBot: false,
  avatarUrl: null,
}));

function sicht(art: PartyMinispiel, daten: PartyMinispielSicht, teil: Partial<PartykisteSicht> = {}): PartykisteSicht {
  return {
    sitz: 0,
    sitze: 4,
    rundeNr: 0,
    runden: 6,
    art,
    phase: 'spiel',
    trinkmodus: true,
    schluckFaktor: 1,
    minispiele: Object.keys(MINISPIEL_NAME) as PartyMinispiel[],
    botSitze: [],
    ausgestiegen: [],
    punkte: [0, 0, 0, 0],
    schlucke: [0, 0, 0, 0],
    rundenPunkte: null,
    rundenSchlucke: null,
    amZug: null,
    gehandelt: [],
    fertig: false,
    tabelle: [0, 1, 2, 3].map((sitz) => ({ sitz, punkte: 0, schlucke: 0, platz: 1 })),
    daten,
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
    finale: false,
    werBinIchThemen: null,
    lager: null,
    lagerTabelle: null,
    aufstellung: null,
    ...teil,
  };
}

describe('Kenn ich nicht', () => {
  const daten = {
    art: 'werbinich',
    namen: [null, 'Pippi Langstrumpf', 'Sherlock Holmes', 'Darth Vader'],
    amZug: 1,
    erfolg: [-1, -1, -1, -1],
    getauscht: [0, 0, 3, 0],
    tauschbar: [1, 3],
  } as const satisfies PartyMinispielSicht;

  it('steht genau an den Namen, die die Sicht als tauschbar nennt — und tauscht und meldet', () => {
    const sende = vi.fn();
    const melde = vi.fn();
    const { container } = render(
      <Runde sicht={sicht('werbinich', { ...daten, namen: [...daten.namen], erfolg: [...daten.erfolg], getauscht: [...daten.getauscht], tauschbar: [...daten.tauschbar] })} sitze={SITZE} sende={sende} meldeUnbekannt={melde} />,
    );
    const knoepfe = [...container.querySelectorAll('[data-pk-kennichnicht]')].map((k) => k.getAttribute('data-pk-kennichnicht'));
    expect(knoepfe).toEqual(['1', '3']);
    fireEvent.click(container.querySelector('[data-pk-kennichnicht="3"]')!);
    expect(sende).toHaveBeenCalledWith({ art: 'kennIchNicht', sitz: 3 });
    expect(melde).toHaveBeenCalledWith('Darth Vader');
  });

  it('ohne Meldeweg (Produktion) wird nur getauscht', () => {
    const sende = vi.fn();
    const { container } = render(
      <Runde sicht={sicht('werbinich', { ...daten, namen: [...daten.namen], erfolg: [...daten.erfolg], getauscht: [...daten.getauscht], tauschbar: [1] })} sitze={SITZE} sende={sende} />,
    );
    fireEvent.click(container.querySelector('[data-pk-kennichnicht="1"]')!);
    expect(sende).toHaveBeenCalledWith({ art: 'kennIchNicht', sitz: 1 });
  });
});

describe('Wellenlaenge', () => {
  it('der Geber sieht das Ziel und sagt „Hinweis gesagt"', () => {
    const sende = vi.fn();
    const { container } = render(
      <Runde
        sicht={sicht('wellenlaenge', { art: 'wellenlaenge', links: 'kalt', rechts: 'heiß', geber: 0, schritt: 'hinweis', ziel: 70, meinZeiger: null, abgegeben: [], zeiger: null })}
        sitze={SITZE}
        sende={sende}
      />,
    );
    expect(container.querySelector('[data-pk-ziel="70"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Hinweis gesagt/ }));
    expect(sende).toHaveBeenCalledWith({ art: 'hinweisGesagt' });
  });

  it('ein Rater bekommt einen Regler und kein Ziel', () => {
    const sende = vi.fn();
    const { container } = render(
      <Runde
        sicht={sicht('wellenlaenge', { art: 'wellenlaenge', links: 'kalt', rechts: 'heiß', geber: 2, schritt: 'raten', ziel: null, meinZeiger: null, abgegeben: [], zeiger: null })}
        sitze={SITZE}
        sende={sende}
      />,
    );
    expect(container.querySelector('[data-pk-ziel]')).toBeNull();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '33' } });
    fireEvent.click(screen.getByRole('button', { name: /Zeiger setzen/ }));
    expect(sende).toHaveBeenCalledWith({ art: 'zeiger', wert: 33 });
  });
});

describe('Zeitstrahl', () => {
  const ereignisse = [
    { id: 't1', text: 'A' },
    { id: 't2', text: 'B' },
    { id: 't3', text: 'C' },
    { id: 't4', text: 'D' },
  ];

  it('antippen, zuruecknehmen, abgeben — erst mit allen vier', () => {
    const sende = vi.fn();
    render(
      <Runde
        sicht={sicht('zeitstrahl', { art: 'zeitstrahl', ereignisse, meineFolge: null, abgegeben: [], richtig: null, folgen: null, treffer: null })}
        sitze={SITZE}
        sende={sende}
      />,
    );
    const abgeben = screen.getByRole('button', { name: 'Abgeben' }) as HTMLButtonElement;
    for (const text of ['C', 'A', 'B']) fireEvent.click(screen.getByRole('button', { name: new RegExp(`${text}$`) }));
    expect(abgeben.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Zurücknehmen' }));
    for (const text of ['D', 'B']) fireEvent.click(screen.getByRole('button', { name: new RegExp(`${text}$`) }));
    expect(abgeben.disabled).toBe(false);
    fireEvent.click(abgeben);
    expect(sende).toHaveBeenCalledWith({ art: 'zeitfolge', folge: ['t3', 't1', 't4', 't2'] });
  });

  it('die Aufloesung zeigt Jahre und Treffer je Spieler', () => {
    render(
      <Runde
        sicht={sicht(
          'zeitstrahl',
          {
            art: 'zeitstrahl',
            ereignisse,
            meineFolge: ['t1', 't2', 't3', 't4'],
            abgegeben: [0, 1, 2, 3],
            richtig: ereignisse.map((e, i) => ({ ...e, jahr: 1990 + i })),
            folgen: null,
            treffer: [4, 2, -1, 0],
          },
          { phase: 'ergebnis' },
        )}
        sitze={SITZE}
        sende={() => {}}
      />,
    );
    expect(screen.getByText('1993')).toBeTruthy();
    expect(screen.getByText('4 von 4 richtig')).toBeTruthy();
    expect(screen.getByText('nichts abgegeben')).toBeTruthy();
  });
});

describe('Finale und Themen', () => {
  it('der Finale-Hinweis steht nur, wenn die Sicht es sagt', () => {
    const { container, rerender } = render(<FinaleHinweis sicht={sicht('quiz', { art: 'quiz', frage: 'F', antworten: ['a'], meineWahl: -1, richtig: null, wahl: null })} />);
    expect(container.textContent).toBe('');
    rerender(<FinaleHinweis sicht={sicht('quiz', { art: 'quiz', frage: 'F', antworten: ['a'], meineWahl: -1, richtig: null, wahl: null }, { finale: true })} />);
    expect(container.textContent).toBe('Finale – doppelte Punkte');
  });

  it('die Themen-Chips stehen nur mit Wer bin ich — und der erste Tipp waehlt genau ein Thema', () => {
    const vorgabe = { minispiele: ['quiz', 'werbinich', 'imposter', 'niemals'], werBinIchThemen: null };
    const onWahl = vi.fn();
    const { container, rerender } = render(<ThemenChips vorgabe={vorgabe} wahl={KEINE_WAHL} onWahl={onWahl} />);
    fireEvent.click(container.querySelector('[data-pk-thema="sport"]')!);
    expect(onWahl).toHaveBeenCalledWith({ ...KEINE_WAHL, werBinIchThemen: ['sport'] });
    rerender(<ThemenChips vorgabe={vorgabe} wahl={{ ...KEINE_WAHL, minispiele: ['quiz', 'imposter', 'niemals'] }} onWahl={onWahl} />);
    expect(container.querySelector('[data-pk-themen]')).toBeNull();
    /* Ein Server ohne Themen: keine Chips, auch mit Wer bin ich. */
    rerender(<ThemenChips vorgabe={{ minispiele: ['werbinich', 'quiz', 'imposter'] }} wahl={KEINE_WAHL} onWahl={onWahl} />);
    expect(container.querySelector('[data-pk-themen]')).toBeNull();
    /* Das letzte abgewaehlte Thema heisst wieder „alle". */
    expect(themaUmschalten({ ...KEINE_WAHL, werBinIchThemen: ['sport'] }, 'sport')).toBeNull();
  });
});

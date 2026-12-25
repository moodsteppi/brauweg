import { erstellen, sichtFuer, zuege, type Sicht } from '@brauweg/game-brobluff';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl, t } from '../../i18n';
import { Brett } from './Brett';

/*
 * Bro Bluff in beiden Sprachen, am alten und am neuen Tisch. Der eigene Platz
 * bekommt ganze Sätze mit „Du" bzw. „You"; ein Mitspieler, der sich „Du"
 * nennt, wird trotzdem in der dritten Person erzählt.
 */
const NAMEN = ['', 'Mia', 'Du'];
const name = (sitz: number): string => (sitz === 0 ? t('tisch.online.du') : NAMEN[sitz]!);

const START = sichtFuer(erstellen(3, 'sprache'), 0);
const sicht = (rest: Partial<Sicht>): Sicht => ({ ...START, motiv: 'anker', ...rest });
const aufdeckung = (bestraft: number, gelogen: boolean): Sicht['aufdeckung'] => ({
  nummer: 1,
  spieler: 1,
  zweifler: 0,
  bestraft,
  gelogen,
  motiv: 'anker',
  karten: [
    { id: 0, motiv: 'krone' },
    { id: 1, motiv: 'joker' },
  ],
});

/** Alles, was man liest oder vorgelesen bekommt. */
function texte(wurzel: HTMLElement): string {
  const ansagen = [...wurzel.querySelectorAll('[aria-label], [alt]')].flatMap((e) => [
    e.getAttribute('aria-label') ?? '',
    e.getAttribute('alt') ?? '',
  ]);
  return [wurzel.textContent, ...ansagen].join(' | ');
}

const DEUTSCH =
  /Karte|Halterung|\bZug\b|Wasser|Runde|Stuhl|erwischt|Wahrheit|verlier|gewinn|Krone|Anker|Diamant|Motiv|Zurück|Weiter|Verstanden|Anleitung|Pinguin(?!s)|Lege|Glauben|Austeilung|behaupt|Partie|schaust/i;

afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
});

describe.each([
  ['neuer Tisch', true],
  ['alter Tisch', false],
])('%s', (_, neu) => {
  const tisch = (s: Sicht) => (
    <Brett sicht={s} legal={zuege(s)} name={name} onZug={vi.fn()} onNeu={vi.fn()} neu={neu} figurVon={() => 'basis'} />
  );
  /** Dieselbe Sicht erst deutsch, dann englisch; das Englische darf nichts Deutsches mehr zeigen. */
  function beide(s: Sicht): [string, string] {
    setzeSprachwahl('de');
    const { container, rerender } = render(tisch(s));
    const deutsch = texte(container);
    setzeSprachwahl('en');
    rerender(tisch(s));
    const englisch = texte(container);
    expect(englisch).not.toMatch(DEUTSCH);
    cleanup();
    return [deutsch, englisch];
  }

  it('Karten wählen und legen', () => {
    const s = sicht({ letzterZug: { sitz: 1, anzahl: 2 }, fehler: [2, 0, 3], handAnzahl: [5, 1, 0] });
    const { container, rerender } = render(tisch(s));
    expect(texte(container)).toContain('Mia behauptet:2 × Anker');
    expect(texte(container)).toContain(neu ? 'Du bist dran!Glauben und legen – oder „Bluff!“ rufen?' : 'Du bist am Zug. Glauben oder Bluff rufen?');
    expect(screen.getByLabelText('2 verdeckte Karten')).toBeInTheDocument();
    expect(screen.getByLabelText('1 Halterung übrig')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /, Karte 1$/ }));
    expect(screen.getByRole('button', { name: neu ? '1 Karte als Anker legen' : '1 Karte legen' })).toBeEnabled();

    setzeSprachwahl('en');
    rerender(tisch(s));
    expect(texte(container)).toContain('Mia claims:2 × Anchor');
    expect(texte(container)).toContain(neu ? 'Your turn!Believe it and play – or call “Bluff!”?' : 'Your turn. Believe it or call bluff?');
    expect(screen.getByLabelText('2 face-down cards')).toBeInTheDocument();
    expect(screen.getByLabelText('1 support left')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: neu ? 'Play 1 card as Anchor' : 'Play 1 card' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /, card 2$/ }));
    expect(screen.getByRole('button', { name: neu ? 'Play 2 cards as Anchor' : 'Play 2 cards' })).toBeEnabled();
    expect(texte(container)).not.toMatch(DEUTSCH);
  });

  it('eigene Behauptung und die eines Mitspielers namens „Du"', () => {
    const [deutsch, englisch] = beide(sicht({ letzterZug: { sitz: 0, anzahl: 1 }, amZug: 1 }));
    expect(deutsch).toContain('Du behauptest:1 × Anker');
    expect(deutsch).toContain('Mia ist am Zug');
    expect(deutsch).toContain('| 1 verdeckte Karte |');
    expect(englisch).toContain('You claim:1 × Anchor');
    expect(englisch).toContain('Mia’s turn');
    const [andere, other] = beide(sicht({ letzterZug: { sitz: 2, anzahl: 3 }, amZug: 0 }));
    expect(andere).toContain('Du behauptet:3 × Anker');
    expect(other).toContain('Du claims:3 × Anchor');
  });

  it('Beginn, letzte Hand, leere Hand, Zuschauer', () => {
    const [deutsch, englisch] = beide(sicht({}));
    expect(deutsch).toContain('Lege ein bis drei Karten.');
    expect(deutsch).toContain('Wer legt die erste Behauptung?');
    expect(englisch).toContain('Play one to three cards.');
    expect(englisch).toContain('Who makes the first claim?');
    expect(beide(sicht({ letzterZug: { sitz: 1, anzahl: 1 }, handAnzahl: [5, 0, 0] }))[1]).toContain('Only you still have cards');
    expect(beide(sicht({ amZug: 1, hand: [], handAnzahl: [0, 5, 5] }))[1]).toContain('Your last play can still be called.');
    expect(beide(sicht({ amZug: 1, hand: [], fehler: [3, 0, 0] }))[1]).toContain('You are out but can keep watching.');
    expect(beide(sicht({ meinSitz: null, hand: [] }))[1]).toContain('You are watching. The hands stay secret.');
  });

  it('Aufdecken: wer verliert und wer rausfliegt', () => {
    const basis = { phase: 'aufdecken', letzterZug: { sitz: 1, anzahl: 2 } } as const;
    const [deutsch, englisch] = beide(sicht({ ...basis, aufdeckung: aufdeckung(0, false), fehler: [2, 0, 0] }));
    expect(deutsch).toContain(neu ? 'Das war die Wahrheit!' : 'DAS WAR DIE WAHRHEIT!');
    expect(deutsch).toContain(neu ? 'Du verlierst eine Halterung · noch 1 von 3' : 'Du verlierst eine Halterung');
    expect(englisch).toContain(neu ? 'That was the truth!' : 'THAT WAS THE TRUTH!');
    expect(englisch).toContain(neu ? 'You lose a support · 1 of 3 left' : 'You lose a support');
    if (!neu) expect(deutsch).toContain('1 Halterung bleibt.');
    if (!neu) expect(englisch).toContain('1 support remains.');

    const [raus, out] = beide(sicht({ ...basis, aufdeckung: aufdeckung(1, true), fehler: [0, 3, 0] }));
    expect(raus).toContain(neu ? 'Mia ist raus – Platsch ins Wasser!' : 'Platsch! Dieser Stuhl hat nachgegeben.');
    expect(out).toContain(neu ? 'Mia is out – splash into the water!' : 'Splash! That chair gave way.');
    expect(out).toContain(neu ? 'Bluff caught!' : 'BLUFF CAUGHT!');
  });

  it('Ende: eigener und fremder Sieg', () => {
    const basis = { phase: 'ende', amZug: null, letzterZug: { sitz: 1, anzahl: 2 }, aufdeckung: aufdeckung(1, true) } as const;
    const [deutsch, englisch] = beide(sicht({ ...basis, sieger: 0, fehler: [0, 3, 3] }));
    expect(deutsch).toContain('Du gewinnst Bro Bluff!');
    expect(deutsch).toContain('Neue Partie');
    expect(englisch).toContain('You win Bro Bluff!');
    expect(englisch).toContain('New game');
    const [andere, other] = beide(sicht({ ...basis, sieger: 2, fehler: [3, 3, 0] }));
    expect(andere).toContain('Du gewinnt Bro Bluff!');
    expect(other).toContain('Du wins Bro Bluff!');
  });

  it('Anleitung: fünf Schritte auf Englisch', () => {
    setzeSprachwahl('en');
    const { container } = render(tisch(sicht({})));
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }));
    const titel: (string | null)[] = [];
    for (let i = 0; i < 5; i++) {
      titel.push(screen.getByRole('dialog', { name: 'How to play Bro Bluff' }).querySelector('h2')!.textContent);
      expect(texte(container)).not.toMatch(DEUTSCH);
      fireEvent.click(screen.getByRole('button', { name: i < 4 ? 'Next' : 'Got it' }));
    }
    expect(titel).toEqual([
      'Five cards. One secret.',
      'Truth or bluff?',
      'Believe or reveal?',
      'Stay in your chair!',
      'The last card still counts',
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

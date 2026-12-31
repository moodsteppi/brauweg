import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../i18n';
import { Brett, zugText } from './Brett';
import { DreckBroRegelwerk } from './Regelwerk';
import type { DreckBroSicht, DreckBroZug, LetzterZug } from './sicht';

/*
 * DreckBro in beiden Sprachen: Karten, Sätze am Tisch und Regelblatt müssen
 * zusammen umschalten. Einzeln übersetzt stünde ein englischer Kartenname in
 * einem deutschen Satz.
 */
const NAMEN = ['Du', 'Mia', 'Ole'];
const name = (sitz: number): string => NAMEN[sitz]!;

const SICHT: DreckBroSicht = {
  zuschauer: false,
  meinSitz: 0,
  sitze: 3,
  amZug: 0,
  pinguine: [
    [
      { dreck: 0, iglu: false },
      { dreck: 1, iglu: true },
      { dreck: 2, iglu: true, tuer: true, ableiter: true },
    ],
    [
      { dreck: 2, iglu: false },
      { dreck: 0, iglu: false },
      { dreck: 0, iglu: false },
    ],
    [
      { dreck: 0, iglu: false },
      { dreck: 0, iglu: false },
      { dreck: 0, iglu: false },
    ],
  ],
  hand: [{ id: 4, art: 'pfuetze' }],
  handAnzahl: [1, 1, 3],
  stapel: 1,
  ablage: null,
  letzterZug: { sitz: 1, art: 'schneeball', ziel: { sitz: 0, pinguin: 1 } },
  ende: null,
  zuege: 5,
  zugGrenze: 400,
};
const ZUEGE: DreckBroZug[] = [
  { type: 'spielen', karte: 4, eigen: 0 },
  { type: 'abwerfen', karte: 4 },
];

const brett = (neu: boolean, sicht = SICHT) => <Brett sicht={sicht} zuege={ZUEGE} name={name} onZug={vi.fn()} neu={neu} />;

/** Alles, was man liest oder vorgelesen bekommt. */
function texte(wurzel: HTMLElement): string {
  const ansagen = [...wurzel.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));
  return [wurzel.textContent, ...ansagen].join(' | ');
}

const DEUTSCH = /Pinguin(?!s)|Iglu|Karte|Stapel|Ablage|Zug|gesichert|voll|blitzblank|fleckig|Tippe|Wähle|abwerfen|Ausspielen|Ziel|Reihum/i;

afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
});

describe('Satz zum letzten Zug', () => {
  const faelle: [LetzterZug | null, string, string][] = [
    [
      null,
      'Drei voll eingesaut? Dein Platz ist sicher, die anderen spielen weiter.',
      'All three filthy? Your place is safe, the others play on.',
    ],
    [{ sitz: 1, art: 'abwerfen', abgeworfen: 'pfuetze' }, 'Mia hat Pfütze abgeworfen.', 'Mia discarded Puddle.'],
    [{ sitz: 1, art: 'abwerfen' }, 'Mia hat eine Karte abgeworfen.', 'Mia discarded a card.'],
    [
      { sitz: 1, art: 'robbenklau', eigen: 0, ziel: { sitz: 2, pinguin: 0 } },
      'Mia klaut mit der Robbe einen Pinguin von Ole.',
      'Mia sent the seal to steal a penguin. Target: Ole',
    ],
    [
      { sitz: 1, art: 'eisblitz', ziel: { sitz: 2, pinguin: 0 } },
      'Mia spielt Eisblitz auf einen Pinguin von Ole.',
      'Mia played Ice Bolt. Target: Ole',
    ],
    [{ sitz: 1, art: 'eisregen' }, 'Mia spielt Eisregen.', 'Mia played Freezing Rain.'],
  ];

  it.each(faelle)('%j', (zug, deutsch, englisch) => {
    expect(zugText(zug, name)).toBe(deutsch);
    setzeSprachwahl('en');
    expect(zugText(zug, name)).toBe(englisch);
  });
});

describe.each([
  ['neuer Tisch', true],
  ['alter Tisch', false],
])('Spielfeld, %s', (_, neu) => {
  it('deutsch wie bisher', () => {
    const { container } = render(brett(neu));
    expect(screen.getByRole('button', { name: 'Pinguin 1 von Du: blitzblank' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pinguin 2 von Du: fleckig, im Iglu' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Pinguin 3 von Du: DreckBro, im verschlossenen Iglu, mit Blitzableiter' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Du bist dran: Wähle eine Karte.')).toBeInTheDocument();
    expect(screen.getByLabelText('1 Karten im Stapel')).toBeInTheDocument();
    expect(container.textContent).toContain('Mia spielt Schneeball auf einen Pinguin von Du.');
    if (neu) {
      expect(container.textContent).toContain('→ Pinguin 2 ist jetzt fleckig.');
      expect(container.textContent).toContain('1 Karten · 1/3 voll');
    }
    fireEvent.click(screen.getByRole('button', { name: /Pfütze/ }));
    expect(screen.getByText('Tippe einen deiner Pinguine an.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abwerfen' })).toBeInTheDocument();
  });

  it('englisch ohne deutsche Reste, umgeschaltet mitten im Zug', () => {
    const { container, rerender } = render(brett(neu));
    fireEvent.click(screen.getByRole('button', { name: /Pfütze/ }));
    setzeSprachwahl('en');
    rerender(brett(neu));
    expect(screen.getByText('Tap one of your penguins.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
    expect(screen.getByLabelText('1 card in the pile')).toBeInTheDocument();
    expect(container.textContent).toContain('Mia played Snowball. Target: Du');
    if (neu) expect(container.textContent).toContain('1 card · 1/3 filthy');
    expect(texte(container)).not.toMatch(DEUTSCH);
  });

  it('wer fertig ist und wer am Zug ist, steht in der Sprache des Spielers', () => {
    const spaeter: DreckBroSicht = { ...SICHT, amZug: 1, imZiel: [0], letzterZug: null };
    const { container, rerender } = render(brett(neu, spaeter));
    expect(container.textContent).toContain('Platz 1 gesichert · Du schaust den übrigen Spielern zu.');
    setzeSprachwahl('en');
    rerender(brett(neu, spaeter));
    expect(container.textContent).toContain('Place 1 secured · You’re watching the others play.');
    expect(texte(container)).not.toMatch(DEUTSCH);
  });
});

describe('Regelblatt', () => {
  it('deutsch wie bisher, englisch ganz', () => {
    const { container, rerender } = render(<DreckBroRegelwerk />);
    expect(container.textContent).toContain('So geht’sJeder hat drei Pinguine und drei Karten auf der Hand.');
    expect(container.textContent).toContain('Pfütze: Ein eigener Pinguin wird eine Stufe dreckiger.');
    setzeSprachwahl('en');
    rerender(<DreckBroRegelwerk />);
    expect(container.textContent).toContain('How to playEveryone has three penguins and a hand of three cards.');
    expect(container.textContent).toContain('Puddle: One of your penguins gets one level dirtier.');
    expect(texte(container)).not.toMatch(DEUTSCH);
  });
});

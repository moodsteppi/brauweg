/** Buslinie, Flasche, Wasserfall und „Passt nicht“ der Partykiste auf Englisch, ohne deutsche Reste. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { partykisteMelden } = vi.hoisted(() => ({ partykisteMelden: vi.fn(() => Promise.resolve({ ok: true })) }));
vi.mock('../../api', () => ({
  ApiError: class ApiError extends Error {
    messageKey = 'error.unbekannt';
  },
  api: { partykisteMelden },
}));

import { setzeSprachwahl } from '../../i18n';
import { Buslinie } from './Buslinie';
import { Flasche } from './Flasche';
import { PasstNicht } from './PasstNicht';
import { zaehlerWort } from './sicht';
import { tz } from './text';
import { Wasserfall } from './Wasserfall';

const DEUTSCH =
  /[äöüß„]|\b(du|dein|deine|der|das|ein|eine|und|oder|mit|auf|ist|nicht|nur|bitte|karte|karten|flasche|station|farbe|höher|tiefer|innen|liegt|umgekippt|danke|eintrag|welcher|mehr|senden|abbrechen|verbindung)\b/i;

/** Alles, was ein Mensch auf der Seite lesen oder vorgelesen bekommen kann. */
function sichtbares(): string {
  const teile: string[] = [];
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    for (const name of ['aria-label', 'title', 'placeholder', 'alt']) teile.push(el.getAttribute(name) ?? '');
    for (const k of Array.from(el.childNodes)) if (k.nodeType === Node.TEXT_NODE) teile.push(k.textContent ?? '');
  }
  return teile.filter((s) => s.trim()).join(' | ');
}
function istEnglisch(...enthaelt: string[]): void {
  const text = sichtbares();
  for (const satz of enthaelt) expect(text).toContain(satz);
  expect(text).not.toMatch(DEUTSCH);
  // Ein Schlüssel ohne Text stünde roh auf der Seite.
  expect(text).not.toMatch(/\bpartykiste\.\w/);
}

beforeEach(() => {
  // Das Pendel läuft über requestAnimationFrame. Hier steht es still.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  setzeSprachwahl('en');
  partykisteMelden.mockClear();
});
afterEach(() => {
  cleanup();
  setzeSprachwahl('de');
  vi.useRealTimers();
});

it('die Buslinie nennt ihre Haltestellen', () => {
  render(<Buslinie station={2} panne={false} />);
  istEnglisch('Bus at stop 2 of 3', 'Start', 'Color', 'Higher / lower', 'Inside / outside');
});

it('das Ass ruft „Waterfall“ über den Bildschirm', () => {
  render(<Wasserfall kennung="1" karte={{ rang: 14, farbe: 0 }} getroffen={tz('becher.assDu')} />);
  expect(document.querySelector('.wf-wort')?.textContent).toBe('WATERFALL');
  istEnglisch('Waterfall! You drew the ace - everyone drinks!');
});

describe('Flasche', () => {
  function flasche(teil: Partial<ComponentProps<typeof Flasche>>): React.JSX.Element {
    return (
      <Flasche
        flasche={[]}
        offeneKarte={null}
        binDran={false}
        gelegt={0}
        sturz={null}
        sturzName=""
        trinkWort={(n) => `${n} ${zaehlerWort(true, n)}`}
        onLegen={() => {}}
        {...teil}
      />
    );
  }

  it('sagt, wie viele Karten darauf liegen', () => {
    const { rerender } = render(flasche({}));
    istEnglisch('No cards on the bottle', 'Bottle with 0 cards');
    rerender(flasche({ flasche: [0.1], gelegt: 1 }));
    istEnglisch('1 card on the bottle', 'Bottle with 1 card');
    rerender(flasche({ flasche: [0.1, -0.2], gelegt: 2 }));
    istEnglisch('2 cards on the bottle', 'Bottle with 2 cards');
  });

  it('bittet um den Tipp und bestätigt ihn', () => {
    const onLegen = vi.fn();
    render(flasche({ offeneKarte: { rang: 7, farbe: 0 }, binDran: true, onLegen }));
    istEnglisch('Tap when the card is right above the bottle!');
    fireEvent.click(screen.getByRole('button', { name: 'Tap to put the card down' }));
    expect(onLegen).toHaveBeenCalledTimes(1);
    istEnglisch('Card is down …');
  });

  it('sagt, wen der Sturz trifft', () => {
    const sturz = { sitz: 0, karten: 3, kassiert: 3, versatz: [0, 0.1, 0.2], nr: 3 };
    render(flasche({ gelegt: 3, sturz, sturzName: tz('becher.duTrinkst') }));
    istEnglisch('Knocked over! You drink - 3 sips');
  });
});

describe('„Passt nicht“', () => {
  const eintrag = (n: number): { katalog: string; kennung: string; text: string } => ({ katalog: 'quiz', kennung: `q00${n}`, text: `Question ${n}` });
  async function durchatmen(): Promise<void> {
    await act(async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });
  }

  it('fragt, sendet und dankt', async () => {
    render(<PasstNicht gezeigt={[eintrag(1)]} tischId={null} stufe={1} />);
    fireEvent.click(screen.getByRole('button', { name: "Doesn't fit" }));
    istEnglisch('“Question 1”', "What's the problem?", 'Tell us more (optional)', 'Cancel');

    fireEvent.click(screen.getByRole('radio', { name: 'wrong' }));
    partykisteMelden.mockRejectedValueOnce(new Error('ohne Netz'));
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    istEnglisch('Sending …');
    await durchatmen();
    istEnglisch('Connection failed.');

    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await durchatmen();
    istEnglisch("Thanks - noted. We'll take a look at the entry.", 'Close');
  });

  it('fragt bei mehreren Einträgen, welcher gemeint ist', () => {
    render(<PasstNicht gezeigt={[eintrag(1), eintrag(2)]} tischId={null} stufe={1} />);
    fireEvent.click(screen.getByRole('button', { name: "Doesn't fit" }));
    istEnglisch('Which entry?', 'Question 2');
  });
});

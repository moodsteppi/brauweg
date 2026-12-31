import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Kronen } from './Kronen';
import stil from './BroChess.module.css';
import type { Farbe } from './sicht';

/*
 * Eine Krone faellt nur, wenn sie verloren geht, waehrend man zusieht. jsdom
 * spielt keine Animation ab — geprueft wird, welche Krone die Klasse traegt,
 * an der die Animation haengt. Dass sie NUR dort haengt, sagt die Klasse nicht:
 * Der alte Fehler sass als `animation` an `.kroneWeg`, und dagegen waeren alle
 * Klassenpruefungen gruen. Darum liest der letzte Test das Stylesheet selbst.
 */

afterEach(cleanup);

/** Kronen von Schwarz: Es zaehlen die Schachs, die Weiss gegeben hat. */
const kronen = (w: number, farbe: Farbe = 'b', b = 0): React.JSX.Element => (
  <Kronen drei={{ gegeben: { w, b }, ziel: 3 }} farbe={farbe} />
);

/** Nummern der Kronen (0 = vorn), die eine Klasse tragen. */
function mit(container: HTMLElement, klasse: string | undefined): number[] {
  // Fehlt die Klasse im Stylesheet, waere jede Pruefung auf „keine" umsonst gruen.
  expect(klasse).toBeTruthy();
  return [...container.querySelectorAll('svg')].flatMap((k, i) => (k.classList.contains(klasse!) ? [i] : []));
}

describe('Kronen beim Drei-Schach', () => {
  it('zeigt beim ersten Zeichnen verlorene Kronen grau, ohne dass eine faellt', () => {
    const { container } = render(kronen(2));
    expect(mit(container, stil.kroneWeg)).toEqual([1, 2]);
    expect(mit(container, stil.kroneFaellt)).toEqual([]);
  });

  it('laesst beim Schach 1 → 2 genau die eine neue Krone fallen', () => {
    const { container, rerender } = render(kronen(1));
    expect(mit(container, stil.kroneFaellt)).toEqual([]);
    rerender(kronen(2));
    expect(mit(container, stil.kroneWeg)).toEqual([1, 2]);
    expect(mit(container, stil.kroneFaellt)).toEqual([1]);
  });

  it('bricht den Fall nicht ab, wenn derselbe Stand noch einmal kommt', () => {
    const { container, rerender } = render(kronen(1));
    rerender(kronen(2));
    rerender(kronen(2));
    expect(mit(container, stil.kroneFaellt)).toEqual([1]);
  });

  it('laesst nichts fallen, wenn der Zaehler zurueckgeht, und danach wieder richtig', () => {
    const { container, rerender } = render(kronen(2));
    rerender(kronen(0));
    expect(mit(container, stil.kroneWeg)).toEqual([]);
    expect(mit(container, stil.kroneFaellt)).toEqual([]);
    rerender(kronen(1));
    expect(mit(container, stil.kroneFaellt)).toEqual([2]);
  });

  it('haelt einen Wechsel des Spielers nicht fuer ein Schach', () => {
    const { container, rerender } = render(kronen(2, 'w', 0));
    rerender(kronen(2, 'b', 0));
    expect(mit(container, stil.kroneWeg)).toEqual([1, 2]);
    expect(mit(container, stil.kroneFaellt)).toEqual([]);
  });

  it('haengt die Animation im Stylesheet nur an die eben verlorene Krone', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/minispiele/brochess/BroChess.module.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    const animiert = [...css.matchAll(/([^{}]*\.krone[^{}]*)\{([^{}]*)\}/g)]
      .filter(([, , regeln]) => /animation(-name)?:(?!\s*none)/.test(regeln!))
      .map(([, auswahl]) => auswahl!.trim());
    expect(animiert).toEqual(['.kroneFaellt']);
  });
});

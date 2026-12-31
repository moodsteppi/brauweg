import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { FillerSicht } from '../minispiele/filler/sicht';

/*
 * Der Kopf des Bretts nach der Ueberarbeitung vom 06.12.2026:
 * Punkt 8 (Pinguin statt Buchstabe), 10 (Reihenfolge = Zugfolge) und 22
 * (Namen in allen Modi, unter dem eigenen Bild der eigene Name).
 */

vi.mock('../api', () => ({ api: {}, spielartenApi: { liste: () => Promise.reject(new Error('nein')) } }));
vi.mock('../useTable', () => ({ useTable: () => ({ view: null, party: null, table: null }) }));

import { Brett } from './Filler';

function sicht(sitze: number, dran: number): FillerSicht {
  const plaetze = 8 * 7;
  const alle = Array.from({ length: sitze }, (_, i) => i);
  return {
    ich: 0,
    variante: 'klar',
    spalten: 8,
    zeilen: 7,
    farbzahl: 6,
    feld: Array.from({ length: plaetze }, (_, i) => i % 6),
    grau: Array.from({ length: plaetze }, () => 0),
    besitzer: Array.from({ length: plaetze }, () => null),
    farbe: Object.fromEntries(alle.map((s) => [s, s])),
    punkte: Object.fromEntries(alle.map((s) => [s, 10 + s])),
    dran,
    zug: 3,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    barrieren: [],
    barrierenUebrig: Object.fromEntries(alle.map((s) => [s, 0])),
    sterne: [],
    mauerSperre: 0,
    mauernJeZug: 0,
    mauernDiesenZug: 0,
    mauerPause: [],
    aufgegeben: null,
  };
}

const SITZE = [
  { seat: 0, displayName: 'Robin', avatarUrl: null, isBot: false, skin: 'skin-lebkuchen' },
  { seat: 1, displayName: 'Niklas', avatarUrl: null, isBot: false, skin: null },
  { seat: 2, displayName: 'Mara', avatarUrl: null, isBot: false },
  { seat: 3, displayName: null, avatarUrl: null, isBot: true },
];

function brett(s: FillerSicht, eigenerSitz: number, sitze = SITZE): HTMLElement {
  return render(
    <Brett
      sicht={s}
      eigenerSitz={eigenerSitz}
      sitze={sitze}
      binDran={false}
      gegenBot={false}
      getippt={null}
      onWaehle={() => {}}
      onBarriere={() => {}}
      onZurueck={() => {}}
      frist={null}
      onAufgeben={() => {}}
    />,
  ).container;
}

const namen = (c: HTMLElement): string[] => [...c.querySelectorAll('.fl-spieler .fl-name')].map((n) => n.textContent ?? '');

describe('Kopf des Bretts', () => {
  it('zu viert in Zugfolge von mir aus: Sitz 2 sieht 2, 3, 0, 1', () => {
    const c = brett(sicht(4, 3), 2);
    expect(namen(c)).toEqual(['Mara', 'KI', 'Robin', 'Niklas']);
    // Rechts neben mir steht, wer nach mir dran ist — und genau der leuchtet hier.
    const spieler = [...c.querySelectorAll('.fl-spieler')];
    expect(spieler.map((s) => s.hasAttribute('data-aktiv'))).toEqual([false, true, false, false]);
  });

  it('unter dem eigenen Bild steht der eigene Name, nicht „Du" — auch zu zweit', () => {
    const c = brett(sicht(2, 0), 0, SITZE.slice(0, 2));
    expect(namen(c)).toEqual(['Robin', 'Niklas']);
    expect(c.querySelector('.fl-spieler[data-eigen] .fl-name')?.textContent).toBe('Robin');
    // Zu zweit steht der Gegner gespiegelt (Zahl innen).
    expect(c.querySelectorAll('.fl-spieler[data-gespiegelt]')).toHaveLength(1);
  });

  it('zeigt Pinguine: Skin, Grundpinguin ohne Skin und fuer Bots; Buchstabe nur ohne Skin-Feld', () => {
    const c = brett(sicht(4, 0), 0);
    const avatare = [...c.querySelectorAll('.fl-spieler .fl-avatar')];
    const bild = (i: number): string | null => avatare[i]?.querySelector('img')?.getAttribute('src') ?? null;
    expect(bild(0)).toMatch(/portraits\/lebkuchen/);
    expect(bild(1)).toMatch(/portraits\/bro/);
    // Mara: Die Tischnachricht kennt kein Skin-Feld — Anfangsbuchstabe des echten Namens.
    expect(bild(2)).toBeNull();
    expect(avatare[2]?.textContent).toBe('M');
    expect(bild(3)).toMatch(/portraits\/bro/);
  });
});

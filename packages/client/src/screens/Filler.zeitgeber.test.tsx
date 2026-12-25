import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { FillerSicht } from '../minispiele/filler/sicht';

/*
 * Farbduell: Eine losgelassene Mauer federt 260 ms zum Knopf zurück. Danach räumt eine Uhr den Zug ab — sie darf
 * weder das Schließen überleben noch einen zweiten Abbruch vorzeitig beenden.
 */
const { send, zustand } = vi.hoisted(() => ({
  send: vi.fn(),
  zustand: { dran: 0, frist: null as number | null },
}));

vi.mock('../api', () => ({
  // Ohne Spielarten vom Server: Der Bildschirm legt `variante` dann selbst
  // auf die Vorgabe — derselbe Regelsatz wie die Spielart des Moduls.
  spielartenApi: { liste: () => Promise.reject(new Error('ohne Spielarten')) },
  api: {
    sucheAbbrechen: vi.fn(() => Promise.resolve({ ok: true })),
    leaveTable: vi.fn(() => Promise.resolve({ ok: true })),
    aktiveSpieler: () => Promise.resolve({ aktiv: 3 }),
    defaults: vi.fn(() => new Promise(() => {})),
  },
}));

function sicht(dran: number): FillerSicht {
  const plaetze = 8 * 7;
  return {
    ich: 0,
    variante: 'build',
    spalten: 8,
    zeilen: 7,
    farbzahl: 6,
    feld: Array.from({ length: plaetze }, (_, i) => i % 6),
    grau: Array.from({ length: plaetze }, () => 0),
    besitzer: Array.from({ length: plaetze }, (_, i) => (i === 48 ? 0 : i === 7 ? 1 : null)),
    farbe: { 0: 0, 1: 1 },
    punkte: { 0: 1, 1: 1 },
    dran,
    zug: 1,
    fertig: false,
    sieger: null,
    leftSeats: [],
    zuschauer: false,
    barrieren: [],
    barrierenUebrig: { 0: 3, 1: 3 },
    barrierenMoeglich: [[48, 49]],
    sterne: [],
    mauerSperre: 0,
    mauernJeZug: 1,
    mauernDiesenZug: 0,
    mauerPause: [],
    aufgegeben: null,
  };
}

vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: () => ({
    view: {
      seat: 0,
      revision: 1,
      view: sicht(zustand.dran),
      turnDeadline: zustand.frist,
    },
    party: null,
    table: {
      seats: [
        { seat: 0, accountId: 'a', displayName: 'Ich', avatarUrl: null, isBot: false },
        { seat: 1, accountId: null, displayName: 'Bot', avatarUrl: null, isBot: true },
      ],
    },
    status: 'open',
    send,
  }),
}));

import { Filler } from './Filler';


const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('Filler: abgebrochener Mauerzug', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    zustand.dran = 0;
    zustand.frist = null;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  function offen(): { unmount: () => void; ziehe: () => void } {
    const { container, unmount } = render(<Filler onBack={() => {}} startTisch="t" />);
    vor(1000);
    return {
      unmount,
      ziehe: () => {
        const knopf = container.querySelector<HTMLElement>('.fl-bauknopf')!;
        fireEvent.pointerDown(knopf, { pointerId: 1, clientX: 0, clientY: 0 });
        fireEvent.pointerMove(knopf, { pointerId: 1, clientX: 40, clientY: 40 });
        fireEvent.pointerUp(knopf, { pointerId: 1, clientX: 400, clientY: 400 });
      },
    };
  }
  const federt = (): boolean => document.querySelector('[data-zurueck]') !== null;

  it('schließen, während sie federt: keine Uhr offen', () => {
    const { unmount, ziehe } = offen();
    const vorher = vi.getTimerCount();
    ziehe();
    expect(vi.getTimerCount()).toBeGreaterThan(vorher);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gleich noch ein Abbruch: Die zweite federt wieder volle 260 ms', () => {
    const { ziehe } = offen();
    ziehe();
    vor(200);
    ziehe();
    vor(200);
    expect(federt()).toBe(true);
    vor(60);
    expect(federt()).toBe(false);
  });
});

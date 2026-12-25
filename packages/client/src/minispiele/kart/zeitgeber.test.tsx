import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api } from '../../api';
import type { Anzeigestand, Steuerung } from './Buehne';
import { START_FLUG } from './buehne/Kamera';
import { Rennbild } from './Rennbild';
import { neuesRennen, type Rennen } from './rennen';
import type { KartSicht } from './sicht';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

/*
 * Kartrennen: Kein Zeitgeber überlebt das Schließen (25.12.2026). Die 3D-Bühne ist ein Platzhalter, der sofort
 * „geladen" meldet und die Steuerung herausreicht; je Bühnenwechsel (`lauf`) meldet er sich neu, wie die echte.
 */
const buehne = vi.hoisted(() => ({ steuerung: null as { current: unknown } | null }));
vi.mock('./Buehne', async (echt) => {
  const { useEffect } = await import('react');
  return {
    ...(await echt<typeof import('./Buehne')>()),
    KartBuehne: ({ steuerung, onStand, onGeladen }: { steuerung: { current: unknown }; onStand: (s: Anzeigestand) => void; onGeladen?: () => void }) => {
      buehne.steuerung = steuerung;
      useEffect(() => {
        onStand({ zeit: 12, tempo: 20, boost: false, driftStufe: 1, ansage: '' });
        onGeladen?.();
      }, []);
      return null;
    },
  };
});
vi.mock('./buehne/Karts', async (echt) => ({ ...(await echt<typeof import('./buehne/Karts')>()), useFigur: () => null }));
vi.mock('./buehne/bausatz', async (echt) => ({ ...(await echt<typeof import('./buehne/bausatz')>()), useTeilvorlagen: () => new Map() }));
vi.mock('@react-three/fiber', async (echt) => ({ ...(await echt<typeof import('@react-three/fiber')>()), Canvas: () => null }));
const netz = vi.hoisted(() => ({ jetzt: null as unknown }));
vi.mock('../../useTable', async (echt) => ({ ...(await echt<typeof import('../../useTable')>()), useTable: () => netz.jetzt }));

import { Kartrennen } from '../../screens/Kartrennen';

const FLUG_MS = START_FLUG * 1000;
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const start = (): Rennen => neuesRennen(baueStrecke(BURGHOF_RING), 'Mia');

beforeEach(() => {
  // Vor den falschen Uhren: jsdom meldet Speicheränderungen selbst per setTimeout(0), das zählte sonst mit.
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: q === '(pointer: coarse)', media: q, addEventListener() {}, removeEventListener() {} }),
  });
  vi.spyOn(api, 'me').mockReturnValue(new Promise(() => undefined));
  vi.spyOn(api, 'shop').mockReturnValue(new Promise(() => undefined));
  vi.spyOn(api, 'tischMitCode').mockReturnValue(new Promise(() => undefined));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Start-Kameraflug', () => {
  const ref = { current: null as unknown as Rennen };
  const bild = (lauf: number, ende: () => void): React.JSX.Element => (
    <Rennbild rennen={ref} lauf={lauf} laeuft={false} zeigen={false} lenkart="joystick" vorspann={{}} onVorspannEnde={ende} />
  );
  beforeEach(() => {
    ref.current = start();
  });

  it('schließen im Flug: Das Startblatt wird danach nicht mehr verlangt', () => {
    const ende = vi.fn();
    const { unmount } = render(bild(0, ende));
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(FLUG_MS * 2);
    expect(ende).not.toHaveBeenCalled();
  });

  it('neue Bühne mitten im Flug: Der neue Flug dauert wieder voll', () => {
    const ende = vi.fn();
    const { rerender } = render(bild(0, ende));
    vor(FLUG_MS - 500);
    rerender(bild(1, ende));
    vor(1000);
    expect(ende).not.toHaveBeenCalled();
    vor(FLUG_MS - 1000);
    expect(ende).toHaveBeenCalledTimes(1);
  });

  it('StrictMode: Der Flug landet trotzdem, und zwar einmal', () => {
    const ende = vi.fn();
    render(<StrictMode>{bild(0, ende)}</StrictMode>);
    vor(FLUG_MS);
    expect(ende).toHaveBeenCalledTimes(1);
  });
});

describe('Item-Knopf: Rückblick', () => {
  function offen(): { unmount: () => void; knopf: HTMLElement; lage: () => Steuerung } {
    const r = start();
    Object.assign(r.fahrer[r.ich]!, { item: 'moewe', itemDreh: 0, vorrat: 1 });
    const { container, unmount } = render(<Rennbild rennen={{ current: r }} lauf={0} laeuft zeigen lenkart="joystick" />);
    // Nach dem Aufbau: Der Flug ohne Vorspann hat eine eigene Uhr, die hier nicht zählen soll.
    vor(FLUG_MS);
    return { unmount, knopf: container.querySelector<HTMLElement>('[class*="itemKnopf"]')!, lage: () => buehne.steuerung!.current as Steuerung };
  }
  const wische = (knopf: HTMLElement): void => {
    fireEvent.pointerDown(knopf, { clientY: 0 });
    fireEvent.pointerMove(knopf, { clientY: 60 });
  };

  it('werfen und schließen lässt keine Uhr offen', () => {
    const { unmount, knopf } = offen();
    const vorher = vi.getTimerCount();
    wische(knopf);
    fireEvent.pointerUp(knopf);
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gleich noch einmal nach hinten wischen: Der Blick bleibt hinten', () => {
    const { knopf, lage } = offen();
    wische(knopf);
    fireEvent.pointerUp(knopf);
    vor(60);
    wische(knopf);
    vor(100);
    expect(lage().zurueck).toBe(true);
    fireEvent.pointerUp(knopf);
    vor(120);
    expect(lage().zurueck).toBe(false);
  });
});

describe('Online: der Verlassen-Knopf fragt nach', () => {
  const sicht: KartSicht = {
    saat: 1, sitze: 2, botSitze: [1], botStufe: 'mittel', strecke: 'burghof', runden: 3, bereit: [0], gestartet: true,
    ziele: {}, ausstiege: [], ausgang: null, cup: null, zwischen: false, weiter: [],
  };
  beforeEach(() => {
    netz.jetzt = {
      view: { view: sicht, seat: 0, revision: 1, interludeDeadline: null },
      table: { status: 'running', seats: [{ seat: 0, accountId: 'ich', displayName: 'Mia', isBot: false }, { seat: 1, accountId: null, displayName: 'Bot', isBot: true }] },
      party: null, error: null, connected: true, status: 'open', send: () => undefined, sendeFunk: () => undefined, reconnect: () => undefined,
    };
  });

  it('einmal getippt und geschlossen: nichts läuft weiter', () => {
    const { unmount } = render(<Kartrennen onBack={() => undefined} startTisch="t1" />);
    vor(FLUG_MS);
    const vorher = vi.getTimerCount();
    fireEvent.click(screen.getByRole('button', { name: '✕' }));
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PadBeitritt } from '../../broremote/kart/PadBeitritt';
import { padName, zuruecksetzen } from '../../eingabe/belegung';
import { padFamilie } from '../../eingabe/pads';
import { setzeUmfang } from '../../umfang';
import { steuerZeilen } from './PcSteuerung';
import { Lenkwahl } from './Rennbild';

/*
 * Am Rechner keine Handy-Lenkwahl (Robin, 08.12.2026): Tastatur / Controller anschließen, und ein erkannter
 * Controller zeigt die Knöpfe seines Geräts. Ein echtes Pad lässt sich im Test nicht anstecken — darum gefälschte
 * `Gamepad.id`s, wie Chrome und Firefox sie melden.
 */

const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const DUALSHOCK_FIREFOX = '054c-09cc-Wireless Controller';
const SWITCH_PRO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';
const FREMD = '8BitDo SN30 Pro (Vendor: 2dc8 Product: 6101)';

let ids: string[] = [];
let touch = false;
let gedrueckt = new Set<number>();

function gamepads(): (Gamepad | null)[] {
  return ids.map(
    (id, index) =>
      ({
        index,
        id,
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: gedrueckt.has(k), value: gedrueckt.has(k) ? 1 : 0, touched: false })),
      }) as unknown as Gamepad,
  );
}

function bild(): void {
  act(() => {
    vi.advanceTimersByTime(20);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
  ids = [];
  touch = false;
  gedrueckt = new Set();
  setzeUmfang(null);
  zuruecksetzen('kart');
  Object.defineProperty(navigator, 'getGamepads', { value: gamepads, configurable: true });
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: q === '(pointer: coarse)' && touch, media: q, addEventListener() {}, removeEventListener() {} }),
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setzeUmfang(null);
});

function zeile(zeilen: ReturnType<typeof steuerZeilen>, aktion: string): string | undefined {
  return zeilen.find((z) => z.aktion === aktion)?.tasten;
}

describe('Gerät an der Kennung', () => {
  it('erkennt Xbox, PlayStation (054c), Switch (057e) und sonst ein allgemeines Pad', () => {
    expect(padFamilie(XBOX)).toBe('xbox');
    expect(padFamilie(DUALSENSE)).toBe('playstation');
    expect(padFamilie(DUALSHOCK_FIREFOX)).toBe('playstation');
    expect(padFamilie(SWITCH_PRO)).toBe('nintendo');
    expect(padFamilie(FREMD)).toBe('andere');
  });

  it('beschriftet die Knöpfe wie auf dem Gerät (Lage nach Standard-Layout)', () => {
    expect([0, 1, 2, 3].map((k) => padName({ knopf: k }, 'xbox'))).toEqual(['A', 'B', 'X', 'Y']);
    expect([0, 1, 2, 3].map((k) => padName({ knopf: k }, 'playstation'))).toEqual(['✕', '○', '□', '△']);
    // Nintendo: unten B, rechts A, links Y, oben X.
    expect([0, 1, 2, 3].map((k) => padName({ knopf: k }, 'nintendo'))).toEqual(['B', 'A', 'Y', 'X']);
    expect(padName({ knopf: 6 }, 'playstation')).toBe('L2');
    expect(padName({ knopf: 7 }, 'nintendo')).toBe('ZR');
    // Ohne Gerät wie bisher Xbox.
    expect(padName({ knopf: 0 })).toBe('A');
  });
});

describe('steuerZeilen — genau die Belegung, die das Rennen liest', () => {
  it('ohne Controller die PC-Tasten', () => {
    const z = steuerZeilen(null);
    expect(zeile(z, 'Lenken')).toBe('← → / A D');
    expect(zeile(z, 'Driften')).toBe('Leertaste / Umschalt');
    expect(zeile(z, 'Bremsen')).toBe('↓ / S');
    expect(zeile(z, 'Item benutzen')).toBe('E / Enter');
    expect(zeile(z, 'Zurückblicken')).toBe('R / C');
  });

  it('Xbox, PlayStation und Switch mit ihren Knopfnamen', () => {
    const x = steuerZeilen(padFamilie(XBOX));
    expect(zeile(x, 'Lenken')).toBe('L-Stick / Steuerkreuz');
    expect(zeile(x, 'Driften')).toBe('RB / RT');
    expect(zeile(x, 'Bremsen')).toBe('LT / B');
    expect(zeile(x, 'Item benutzen')).toBe('A / LB');
    expect(zeile(x, 'Zurückblicken')).toBe('Y / X');

    const p = steuerZeilen(padFamilie(DUALSENSE));
    expect(zeile(p, 'Driften')).toBe('R1 / R2');
    expect(zeile(p, 'Bremsen')).toBe('L2 / ○');
    expect(zeile(p, 'Item benutzen')).toBe('✕ / L1');
    expect(zeile(p, 'Zurückblicken')).toBe('△ / □');

    // Switch: derselbe Knopf unten heißt dort B, der rechte A.
    const n = steuerZeilen(padFamilie(SWITCH_PRO));
    expect(zeile(n, 'Driften')).toBe('R / ZR');
    expect(zeile(n, 'Bremsen')).toBe('ZL / A');
    expect(zeile(n, 'Item benutzen')).toBe('B / L');
    expect(zeile(n, 'Zurückblicken')).toBe('X / Y');
  });
});

describe('Lenkwahl im Startblatt', () => {
  const ohne = (): void => undefined;

  it('am Rechner ohne Controller: Tastatur / Controller anschließen, keine Handy-Wahl', () => {
    render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.getByText('Tastatur / Controller anschließen')).toBeInTheDocument();
    expect(screen.getByText('Deine Tasten')).toBeInTheDocument();
    expect(screen.getByText('Leertaste / Umschalt')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Joystick|Pfeile|Neigen/ })).not.toBeInTheDocument();
  });

  it('am Rechner: ein DualSense wird erkannt, sobald er auftaucht, und zeigt ✕/○/□/△', () => {
    render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.queryByText(/PlayStation erkannt/)).not.toBeInTheDocument();
    ids = [DUALSENSE];
    bild();
    expect(screen.getByText(/PlayStation erkannt/)).toBeInTheDocument();
    expect(screen.getByText('Knöpfe am PlayStation-Controller')).toBeInTheDocument();
    expect(screen.getByText('✕ / L1')).toBeInTheDocument();
    // Abgezogen: wieder die Tasten.
    ids = [];
    bild();
    expect(screen.getByText('Deine Tasten')).toBeInTheDocument();
  });

  it('am Handy bleibt die Wahl Joystick / Pfeile / Neigen', () => {
    touch = true;
    render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.getByRole('button', { name: /Joystick/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pfeile/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Neigen/ })).toBeInTheDocument();
    expect(screen.queryByText('Tastatur / Controller anschließen')).not.toBeInTheDocument();
  });

  it('steckt ein Pad (Fernseher, Tablet), keine Handy-Wahl — auch auf einem Touch-Gerät', () => {
    touch = true;
    ids = [SWITCH_PRO];
    render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.getByText(/Switch erkannt/)).toBeInTheDocument();
    expect(screen.getByText('B / L')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Joystick/ })).not.toBeInTheDocument();
  });

  it('ohne Schalter controller (Prod): nur die Tastatur, kein Controller-Hinweis', () => {
    setzeUmfang(['kart']);
    ids = [XBOX];
    render(<Lenkwahl lenkart="joystick" onWahl={ohne} />);
    expect(screen.getByText('Gelenkt wird mit der Tastatur')).toBeInTheDocument();
    expect(screen.queryByText(/erkannt/)).not.toBeInTheDocument();
    expect(screen.getByText('← → / A D')).toBeInTheDocument();
  });
});

describe('BroRemote: Controller am Fernseher', () => {
  function Rahmen(): React.JSX.Element {
    const [pads, setPads] = useState<number[]>([]);
    return <PadBeitritt pads={pads} setzen={setPads} frei={4 - pads.length} />;
  }

  it('nennt die Knöpfe des Geräts: Switch tritt mit A bei und startet mit X', () => {
    ids = [SWITCH_PRO];
    render(<Rahmen />);
    bild();
    expect(screen.getByText(/Drück A auf jedem Controller/)).toBeInTheDocument();
    // A liegt beim Switch rechts (Knopf 1); danach startet der obere Knopf, der dort X heißt.
    gedrueckt = new Set([1]);
    bild();
    expect(screen.getByText('Alle dabei? X startet das Rennen.')).toBeInTheDocument();
  });

  it('PlayStation: ✕ zum Mitfahren', () => {
    ids = [DUALSENSE];
    render(<Rahmen />);
    bild();
    expect(screen.getByText(/Drück ✕ auf jedem Controller/)).toBeInTheDocument();
  });
});

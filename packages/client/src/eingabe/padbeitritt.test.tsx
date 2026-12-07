import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PadBeitritt } from '../broremote/kart/PadBeitritt';
import { beitrittsKnoepfe, padFamilie } from './pads';

/*
 * Zwei Controller an einem Rechner (Robin, 07.12.2026): Jeder tritt mit A
 * einzeln bei und bekommt ein eigenes Kart — auch wenn beide im selben Bild drücken.
 */

type Probe = { id: string; knoepfe: Set<number> };
let probe: (Probe | null)[] = [];

function gamepads(): (Gamepad | null)[] {
  return probe.map((p, index) =>
    p
      ? ({
          index,
          id: p.id,
          connected: true,
          mapping: 'standard',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: p.knoepfe.has(i), value: p.knoepfe.has(i) ? 1 : 0, touched: false })),
        } as unknown as Gamepad)
      : null,
  );
}

function Rahmen({ frei = 4 }: { frei?: number }): React.JSX.Element {
  const [pads, setPads] = useState<number[]>([]);
  return (
    <>
      <PadBeitritt pads={pads} setzen={setPads} frei={frei - pads.length} />
      <output data-testid="pads">{pads.join(',')}</output>
    </>
  );
}

function bild(): void {
  act(() => {
    vi.advanceTimersByTime(20);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
  probe = [];
  Object.defineProperty(navigator, 'getGamepads', { value: gamepads, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('zwei Xbox-Controller treten nacheinander einzeln bei', () => {
  probe = [
    { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', knoepfe: new Set() },
    { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', knoepfe: new Set() },
  ];
  render(<Rahmen />);
  bild();
  probe[0]!.knoepfe.add(0);
  bild();
  probe[0]!.knoepfe.delete(0);
  bild();
  probe[1]!.knoepfe.add(0);
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('0,1');
  expect(screen.getByText(/Controller 2/)).toBeTruthy();
});

it('drücken beide im selben Bild, kommen trotzdem beide rein', () => {
  probe = [
    { id: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', knoepfe: new Set() },
    { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', knoepfe: new Set() },
  ];
  render(<Rahmen />);
  bild();
  probe[0]!.knoepfe.add(0);
  probe[1]!.knoepfe.add(0);
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('0,1');
});

it('B steigt aus, ein getrennter Controller fällt raus', () => {
  probe = [{ id: 'Xbox', knoepfe: new Set([0]) }, { id: 'Xbox', knoepfe: new Set([0]) }];
  render(<Rahmen />);
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('0,1');
  probe[0]!.knoepfe = new Set([1]);
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('1');
  probe[1] = null;
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('');
});

it('bei Nintendo ist A der rechte Knopf', () => {
  probe = [{ id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', knoepfe: new Set() }];
  render(<Rahmen />);
  bild();
  probe[0]!.knoepfe.add(0); // unten = Nintendo-B
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('');
  probe[0]!.knoepfe = new Set([1]); // rechts = Nintendo-A
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('0');
});

it('nie mehr als frei', () => {
  probe = [{ id: 'Xbox', knoepfe: new Set([0]) }, { id: 'Xbox', knoepfe: new Set([0]) }];
  render(<Rahmen frei={1} />);
  bild();
  expect(screen.getByTestId('pads').textContent).toBe('0');
});

it('erkennt die Hersteller an Kennung und Herstellernummer', () => {
  expect(padFamilie('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox');
  expect(padFamilie('045e-0b13-Xbox Wireless Controller')).toBe('xbox');
  expect(padFamilie('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('playstation');
  expect(padFamilie('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('nintendo');
  expect(padFamilie('Joy-Con (L/R) (STANDARD GAMEPAD Vendor: 057e Product: 200e)')).toBe('nintendo');
  expect(padFamilie('8BitDo SN30 Pro')).toBe('andere');
  expect(beitrittsKnoepfe('nintendo').rein).toContain(1);
});

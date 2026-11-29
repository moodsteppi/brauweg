import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

/*
 * Brosiedler steht seit dem 29.11.2026 im Register „Allein" (Robin:
 * „Aufnehmen und freischalten auf staging"). Freigeschaltet ist es über den
 * Umfang: ohne `UMFANG` (staging) da, mit der Release-Liste der Produktion
 * weg, solange dort niemand `brosiedler` einträgt.
 */

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return { ...echt, api: { ...echt.api, ranking: () => Promise.resolve([]), games: () => Promise.resolve([]) } };
});

import { SpieleNeu } from './SpieleNeu';
import { probeKonto } from './probe-konto';
import { setzeUmfang } from '../umfang';

afterEach(() => {
  cleanup();
  setzeUmfang(null);
});

async function zeige(): Promise<{ onSolo: ReturnType<typeof vi.fn>; kachel: HTMLElement | null }> {
  const onSolo = vi.fn();
  const { container } = render(
    <SpieleNeu me={probeKonto({})} offen={null} onOeffne={vi.fn()} onPick={vi.fn()} onSolo={onSolo} onBald={vi.fn()} onSammlung={vi.fn()} />,
  );
  await act(async () => {});
  return { onSolo, kachel: container.querySelector<HTMLElement>('[data-solo="brosiedler"]') };
}

it('zeigt Brosiedler ohne Umfang unter „Allein" und startet es als Solo-Spiel', async () => {
  setzeUmfang(null);
  const { onSolo, kachel } = await zeige();
  expect(kachel).not.toBeNull();
  expect(kachel?.textContent).toContain('Brosiedler');
  fireEvent.click(kachel!);
  expect(onSolo).toHaveBeenCalledWith('brosiedler');
});

it('blendet Brosiedler aus, wenn der Umfang es nicht nennt (Produktion)', async () => {
  setzeUmfang(['doppelkopf', 'browort']);
  const { kachel } = await zeige();
  expect(kachel).toBeNull();
});

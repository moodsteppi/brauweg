import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Quick-Play im Kegeln sucht mit der Länge, die auf dem Schirm gewählt ist.
 * Ohne Angabe nimmt der Server die Vorgabe des Moduls, und die hat zehn
 * Durchgänge: „Kurz" war angewählt, gespielt wurde die lange Partie.
 */
const { sucheStarten } = vi.hoisted(() => ({ sucheStarten: vi.fn() }));

vi.mock('../api', () => ({
  api: { sucheStarten, eigeneBestleistungen: () => Promise.resolve([]) },
  ApiError: class extends Error {},
}));
vi.mock('../useTable', () => ({ useTable: () => ({ view: null, table: null }) }));

import { Kegeln } from './Kegeln';

async function oeffne(): Promise<void> {
  render(<Kegeln onBack={() => {}} />);
  await act(async () => {
    await Promise.resolve();
  });
}
const quickplay = (): void => {
  fireEvent.click(document.querySelector('[data-einstieg="quickplay"]')!);
};

describe('Kegeln: Quick-Play', () => {
  beforeEach(() => {
    sucheStarten.mockReset();
    // Die Antwort bleibt aus: Geprüft wird nur, womit gesucht wird.
    sucheStarten.mockReturnValue(new Promise(() => {}));
  });
  afterEach(cleanup);

  it('sucht ohne weitere Wahl die kurze Partie', async () => {
    await oeffne();
    quickplay();
    expect(sucheStarten).toHaveBeenCalledTimes(1);
    expect(sucheStarten).toHaveBeenCalledWith('kegeln', { durchgaenge: 5, variante: 'kurz' });
  });

  it('sucht die klassische Partie, wenn sie gewählt ist', async () => {
    await oeffne();
    fireEvent.click(document.querySelectorAll('.kg-laenge button')[1]!);
    quickplay();
    expect(sucheStarten).toHaveBeenCalledWith('kegeln', { durchgaenge: 10, variante: 'klassisch' });
  });
});

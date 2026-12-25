/** Mit einer anderen Zahl von Leben muss die Anzeige von allein mitgehen. Eigene Datei, weil die Werte für alles hier vertauscht sind. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { frischeSicht } from '../proben/spielbilder';
import { Leben } from './Kopf';
import { lageAus, merke } from './lage';

vi.mock('@brauweg/schuhkarton-kern/jagd/werte', async (echt) => {
  const werte = await echt<typeof import('@brauweg/schuhkarton-kern/jagd/werte')>();
  return { ...werte, GLASWERTE: { ...werte.GLASWERTE, leben: 5 } };
});

beforeEach(() => setzeSprachwahl('de'));
afterEach(cleanup);

it('fünf Leben im Kern sind fünf Herzen auf dem Schirm', () => {
  const s = frischeSicht('mensch'), leben = (): number => lageAus(s, merke(null, s), 0).mensch!.leben;
  expect(leben()).toBe(5);
  s.stand[0]!.faenge = 2;
  expect(leben()).toBe(3);
  render(<Leben n={leben()} />);
  expect(screen.getByRole('img', { name: 'Noch 3 Leben' }).children).toHaveLength(5);
});

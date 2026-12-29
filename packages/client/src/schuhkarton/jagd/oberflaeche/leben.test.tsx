import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { frischeSicht } from '../proben/spielbilder';
import { merke } from './hinweis';
import { Stand } from './Kopf';
import { lageAus, type Lage } from './lage';

vi.mock('@brauweg/schuhkarton-kern/jagd/werte', async (echt) => {
  const werte = await echt<typeof import('@brauweg/schuhkarton-kern/jagd/werte')>();
  return { ...werte, KARTONWERTE: { ...werte.KARTONWERTE, leben: 5 } };
});

beforeEach(() => setzeSprachwahl('de'));
afterEach(cleanup);

it('fünf Leben im Kern sind fünf Herzen auf dem Schirm', () => {
  const s = frischeSicht('mensch'), lage = (): Lage => lageAus(s, merke(null, s));
  expect(lage().mensch!.leben).toBe(5);
  s.stand[0]!.faenge = 2;
  expect(lage().mensch!.leben).toBe(3);
  render(<Stand lage={lage()} offen={false} onMenue={() => undefined} />);
  expect(screen.getByRole('button', { name: /Noch 3 Leben/ }).querySelector('.skj-leben')!.children).toHaveLength(5);
});

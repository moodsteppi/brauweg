import { bauernskat } from '@brauweg/game-bauernskat';
import { vi } from 'vitest';

vi.mock('../useTable', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../useTable')>()), useTable: () => leitung.jetzt };
});
vi.mock('../klang', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../klang')>()), spiele: leitung.spiele };
});
vi.mock('../api', async (original) => ({
  ...(await original<typeof import('../api')>()),
  api: { shop: () => Promise.resolve({ tischware: [] }) },
}));

import { deckForGame } from '../decks';
import { pruefeAbbruch } from './abbruch-probe';
import { BauernskatTable } from './BauernskatTable';

const nichts = (): void => undefined;
const tisch = { tableId: 'probe', szene: 'stube', onShowProfile: nichts, onLeave: nichts };

pruefeAbbruch('Bauernskat', {
  modul: bauernskat,
  sitze: 2,
  bis: { runden: 1 },
  rundenSatz: 'Eine Runde gespielt.',
  normal: '4 Runden gespielt.',
  zeichne: () => <BauernskatTable {...tisch} deck={deckForGame('bauernskat', null)} />,
});

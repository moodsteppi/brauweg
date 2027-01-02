import { bauernskat } from '@brauweg/game-bauernskat';
import { cambio } from '@brauweg/game-cambio';
import { maumau } from '@brauweg/game-maumau';
import { schwimmen } from '@brauweg/game-schwimmen';
import { skat } from '@brauweg/game-skat';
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
import { CambioTable } from './CambioTable';
import { MauMauTable } from './MauMauTable';
import { SchwimmenTable } from './SchwimmenTable';
import { SkatTable } from './SkatTable';

const nichts = (): void => undefined;
const tisch = { tableId: 'probe', szene: 'stube', onShowProfile: nichts, onLeave: nichts };

pruefeAbbruch('Bauernskat', {
  modul: bauernskat,
  sitze: 2,
  bis: { runden: 1 },
  schlussblatt: true,
  rundenSatz: 'Eine Runde gespielt.',
  normal: '4 Runden gespielt.',
  zeichne: () => <BauernskatTable {...tisch} deck={deckForGame('bauernskat', null)} />,
});

pruefeAbbruch('Mau-Mau', {
  modul: maumau,
  sitze: 3,
  bis: { runden: 2 },
  schlussblatt: true,
  rundenSatz: '2 Runden gespielt.',
  normal: '4 Runden gespielt.',
  zeichne: () => <MauMauTable {...tisch} deck={deckForGame('maumau', null)} />,
});

pruefeAbbruch('Cambio', {
  modul: cambio,
  sitze: 3,
  bis: { runden: 1 },
  schlussblatt: true,
  rundenSatz: 'Eine Runde gespielt.',
  normal: '4 Runden gespielt.',
  zeichne: () => <CambioTable {...tisch} deck={deckForGame('cambio', null)} />,
});

pruefeAbbruch('Skat', {
  modul: skat,
  sitze: 3,
  runden: 3,
  bis: { runden: 2 },
  schlussblatt: true,
  rundenSatz: '2 Runden gespielt.',
  normal: '3 Runden gespielt.',
  zeichne: () => <SkatTable {...tisch} deck={deckForGame('skat', null)} />,
});

// Ohne Rundenprotokoll im Modul: Hier endet die Partie, wenn alle weg sind, also mitten in der Runde.
pruefeAbbruch('Schwimmen', {
  modul: schwimmen,
  sitze: 3,
  bis: { zuege: 3 },
  rundenSatz: '0 Runden gespielt.',
  normal: /Runden? gespielt\.$/,
  zeichne: () => <SchwimmenTable {...tisch} deck={deckForGame('skat', null)} />,
});

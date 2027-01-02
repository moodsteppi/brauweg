import { bauernskat } from '@brauweg/game-bauernskat';
import { cambio } from '@brauweg/game-cambio';
import { maumau } from '@brauweg/game-maumau';
import { schwimmen } from '@brauweg/game-schwimmen';
import { skat } from '@brauweg/game-skat';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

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
import { t } from '../i18n';
import { ohneBewegung, pruefeAbbruch, stelle } from './abbruch-probe';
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

afterEach(cleanup);

it('Mau-Mau: Ist die Punktegrenze erreicht, fehlt keine Runde, auch wenn jemand gegangen ist', async () => {
  ohneBewegung();
  const zeichne = (): React.JSX.Element => <MauMauTable {...tisch} deck={deckForGame('maumau', null)} />;
  const config = { ...maumau.defaultConfig(), bisPunkte: 1 };
  stelle({ modul: maumau, sitze: 3, config, bis: { runden: 1 }, rundenSatz: null, zeichne }, { leftSeats: [1] });
  await act(async () => void render(zeichne()));
  const weiter = screen.getAllByRole('button', { name: /^Weiter/ });
  await act(async () => void fireEvent.click(weiter[weiter.length - 1]!));
  expect(screen.getByRole('button', { name: t('tisch.ende.zurLobby') })).toBeInTheDocument();
  expect(screen.queryByText(t('tisch.ende.ausgestiegen'))).toBeNull();
  expect(screen.queryByText(t('tisch.ende.vorzeitig'))).toBeNull();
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

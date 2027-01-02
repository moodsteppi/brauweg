import { brocooked } from '@brauweg/game-brocooked';
import { kart } from '@brauweg/game-kart';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/* Spiele, deren Welt auf den Geraeten laeuft. jsdom hat kein WebGL: Die Buehnen sind leer. */
vi.mock('@react-three/fiber', async (original) => ({ ...(await original<typeof import('@react-three/fiber')>()), Canvas: () => null }));
vi.mock('../minispiele/kart/Buehne', async (original) => ({ ...(await original<typeof import('../minispiele/kart/Buehne')>()), KartBuehne: () => null }));
vi.mock('../minispiele/kart/buehne/Karts', async (original) => ({ ...(await original<typeof import('../minispiele/kart/buehne/Karts')>()), useFigur: () => null }));
vi.mock('../minispiele/kart/buehne/bausatz', async (original) => ({ ...(await original<typeof import('../minispiele/kart/buehne/bausatz')>()), useTeilvorlagen: () => new Map() }));
vi.mock('../minispiele/brolegends/Buehne', () => ({ Buehne: () => null }));
vi.mock('../useTable', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../useTable')>()), useTable: () => leitung.jetzt };
});
vi.mock('../api', async (original) => ({
  ...(await original<typeof import('../api')>()),
  api: {
    me: () => new Promise(() => undefined),
    shop: () => new Promise(() => undefined),
    tischMitCode: () => new Promise(() => undefined),
    leaveTable: () => Promise.resolve({ ok: true }),
  },
}));

import { t } from '../i18n';
import type { BroLegendsSicht } from '../minispiele/brolegends/sicht';
import { type Abbruchfall, ohneBewegung, pruefeAbbruch, stelle } from './abbruch-probe';
import { BroCooked } from './BroCooked';
import { BroLegends } from './BroLegends';
import { Kartrennen } from './Kartrennen';

const nichts = (): void => undefined;

const kuechenfall: Abbruchfall = {
  modul: brocooked,
  sitze: 2,
  bis: { zuege: 0 },
  rundenSatz: null,
  normal: null,
  // Beide Geraete melden dasselbe Ergebnis, vier Runden zu je einem Stern.
  beende: (party) =>
    [0, 1].reduce<unknown>(
      (p, sitz) => brocooked.act(p as never, sitz, { art: 'ergebnis', meldung: { punkte: 100, sterne: [1, 1, 1, 1], pruef: 'probe' } }),
      party,
    ),
  zeichne: () => <BroCooked startTisch="probe" onBack={nichts} />,
};
pruefeAbbruch('BroCooked', kuechenfall);

describe('BroCooked: Stillstand ohne jedes Ergebnis', () => {
  afterEach(cleanup);

  it('endet als Abbruch, obwohl das Modul einen Ausgang mit null Punkten nennt', async () => {
    ohneBewegung();
    stelle({ ...kuechenfall, beende: undefined }, { zuEnde: true });
    await act(async () => void render(kuechenfall.zeichne()));
    expect(screen.getByText(t('tisch.ende.vorzeitig'))).toBeInTheDocument();
  });
});

pruefeAbbruch('Kartrennen', {
  modul: kart,
  sitze: 2,
  bis: { zuege: 0 },
  rundenSatz: null,
  normal: null,
  zeichne: () => <Kartrennen startTisch="probe" onBack={nichts} />,
});

/* Das Paket game-brolegends haengt nicht am Client; die Probe braucht davon nur die Sicht. */
const duell: BroLegendsSicht = {
  saat: 7,
  sitze: 2,
  killZiel: 10,
  botSitze: [],
  bereit: [0, 1],
  gestartet: true,
  ausstiege: [],
  ausgang: null,
};
pruefeAbbruch('BroLegends', {
  modul: {
    defaultConfig: () => ({}),
    createParty: () => duell,
    isFinished: () => false,
    currentActor: () => null,
    markLeft: (p: unknown) => p,
    viewFor: (p: unknown) => p,
    standings: () => [0, 1].map((seat) => ({ seat, points: 0, place: 1, left: false })),
  },
  sitze: 2,
  bis: { zuege: 0 },
  rundenSatz: null,
  zeichne: () => <BroLegends startTisch="probe" onBack={nichts} />,
});

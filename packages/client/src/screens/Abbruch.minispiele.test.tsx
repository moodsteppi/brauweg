import { brobluff } from '@brauweg/game-brobluff';
import { dreckbro } from '@brauweg/game-dreckbro';
import { mememory } from '@brauweg/game-mememory';
import { partykiste } from '@brauweg/game-partykiste';
import { vi } from 'vitest';

vi.mock('../useTable', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../useTable')>()), useTable: () => leitung.jetzt };
});
vi.mock('../klang', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../klang')>()), spiele: leitung.spiele };
});
vi.mock('../minispiele/mememory/klaenge', async (original) => {
  const { leitung } = await import('./abbruch-probe');
  return { ...(await original<typeof import('../minispiele/mememory/klaenge')>()), ladeMemeToene: () => undefined, spieleMemeTon: () => undefined, spieleKlang: leitung.spiele };
});
vi.mock('../api', async (original) => ({
  ...(await original<typeof import('../api')>()),
  api: {
    me: () => Promise.resolve({ id: 'ich', gast: false }),
    shop: () => Promise.resolve({ tischware: [] }),
    defaults: () => Promise.resolve({ config: {}, protocolVersion: 1, seatCounts: [2], rounds: {} }),
    tableRules: () => Promise.resolve({ config: {} }),
    leaveTable: () => Promise.resolve({ ok: true }),
    aktiveSpieler: () => Promise.resolve({ aktiv: 1 }),
    mememoryMotive: () => Promise.resolve({ grund: [], hochgeladen: [], namen: {} }),
    mememorySammlung: () => Promise.resolve({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 }),
    mememoryGesehen: () => Promise.resolve({ neu: 0, gesamt: 0 }),
    mememoryOffen: () => Promise.resolve({ offen: 0 }),
  },
}));

import { pruefeAbbruch } from './abbruch-probe';
import { BroBluffTable } from './BroBluffTable';
import { DreckBroTable } from './DreckBroTable';
import { Mememory } from './Mememory';
import { Partykiste } from './Partykiste';

const nichts = (): void => undefined;

pruefeAbbruch('Partykiste', {
  modul: partykiste,
  sitze: 4,
  bis: { runden: 1 },
  rundenSatz: 'Eine Runde gespielt.',
  normal: 'Endstand',
  zeichne: () => <Partykiste startTisch="probe" onBack={nichts} />,
});

pruefeAbbruch('Mememory', {
  modul: mememory,
  sitze: 2,
  bis: { zuege: 4 },
  rundenSatz: null,
  normal: /Gewonnen|Verloren|Unentschieden|gewinnt/,
  zeichne: () => <Mememory startTisch="probe" onBack={nichts} />,
});

pruefeAbbruch('DreckBro', {
  modul: dreckbro,
  sitze: 3,
  bis: { zuege: 3 },
  rundenSatz: null,
  normal: /DreckBro!?$/,
  zeichne: () => <DreckBroTable tableId="probe" szene="stube" onShowProfile={nichts} onLeave={nichts} />,
});

pruefeAbbruch('BroBluff', {
  modul: brobluff,
  sitze: 3,
  bis: { zuege: 3 },
  rundenSatz: '0 Runden gespielt.',
  normal: /gewinn(s)?t Bro Bluff!/,
  zeichne: () => <BroBluffTable tableId="probe" onLeave={nichts} />,
});

import { easypoker } from '@brauweg/game-easypoker';
import { eiland } from '@brauweg/game-eiland';
import { filler } from '@brauweg/game-filler';
import { tafelrunde } from '@brauweg/game-tafelrunde';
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
  api: {
    me: () => Promise.resolve({ id: 'ich', gast: false }),
    defaults: () => Promise.resolve({ config: {}, protocolVersion: 1, seatCounts: [2], rounds: {} }),
    tableRules: () => Promise.resolve({ config: {} }),
    tischMitCode: () => new Promise(() => undefined),
    tables: () => Promise.resolve([]),
    leaveTable: () => Promise.resolve({ ok: true }),
    aktiveSpieler: () => Promise.resolve({ aktiv: 1 }),
  },
  spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
}));

import { pruefeAbbruch } from './abbruch-probe';
import { EasyPoker } from './EasyPoker';
import { Eiland } from './Eiland';
import { Filler } from './Filler';
import { TafelrundeNeu } from './TafelrundeNeu';

const nichts = (): void => undefined;

pruefeAbbruch('EasyPoker', {
  modul: easypoker,
  sitze: 2,
  bis: { zuege: 3 },
  rundenSatz: null,
  normal: /^(Gewonnen!|Verloren|Unentschieden)$/,
  zeichne: () => <EasyPoker startTisch="probe" onBack={nichts} />,
});

pruefeAbbruch('Eiland', {
  modul: eiland,
  sitze: 2,
  bis: { zuege: 2 },
  rundenSatz: 'Eine Runde gespielt.',
  normal: null,
  zeichne: () => <Eiland startTisch="probe" onBack={nichts} />,
});

pruefeAbbruch('Filler', {
  modul: filler,
  sitze: 2,
  bis: { zuege: 3 },
  rundenSatz: null,
  normal: null,
  zeichne: () => <Filler startTisch="probe" onBack={nichts} />,
});

pruefeAbbruch('Tafelrunde', {
  modul: tafelrunde,
  sitze: 2,
  bis: { zuege: 3 },
  rundenSatz: '0 Runden gespielt.',
  normal: null,
  zeichne: () => <TafelrundeNeu startTisch="probe" onBack={nichts} />,
});

import { brobluff } from '@brauweg/game-brobluff';
import { dreckbro } from '@brauweg/game-dreckbro';
import { mememory } from '@brauweg/game-mememory';
import { partykiste } from '@brauweg/game-partykiste';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { ZWISCHENRUF_TAKT_MS } from '../minispiele/mememory/botmemes';
import { type Abbruchfall, leitung, ohneBewegung, pruefeAbbruch, stelle } from './abbruch-probe';
import { BroBluffTable } from './BroBluffTable';
import { DreckBroTable } from './DreckBroTable';
import { Mememory } from './Mememory';
import { Partykiste } from './Partykiste';

const nichts = (): void => undefined;

const kiste: Abbruchfall = {
  modul: partykiste,
  sitze: 4,
  bis: { runden: 1 },
  rundenSatz: 'Eine Runde gespielt.',
  normal: 'Endstand',
  zeichne: () => <Partykiste startTisch="probe" onBack={nichts} />,
};
pruefeAbbruch('Partykiste', kiste);

const paare: Abbruchfall = {
  modul: mememory,
  sitze: 2,
  bis: { zuege: 4 },
  rundenSatz: null,
  normal: /Gewonnen|Verloren|Unentschieden|gewinnt/,
  zeichne: () => <Mememory startTisch="probe" onBack={nichts} />,
};

describe('Was beim Abbruch weiterläuft und was nicht', () => {
  beforeEach(ohneBewegung);
  afterEach(cleanup);

  it('Partykiste: Der letzte Wurf wird auch über dem Ende angesagt', async () => {
    stelle(kiste, { finished: false });
    const bild = render(kiste.zeichne());
    await act(async () => undefined);
    expect(document.querySelector('[data-pk-letzter]')).toBeNull();
    stelle(kiste, { leftSeats: [1] });
    const { view } = leitung.jetzt as { view: { view: object } };
    Object.assign(view.view, { letzterWurf: { nr: 99, rundeNr: 0, sitz: 2, trinkt: false, schlucke: 0 } });
    await act(async () => bild.rerender(kiste.zeichne()));
    expect(document.querySelector('.doko-end-card')).not.toBeNull();
    expect(document.querySelector('[data-pk-letzter]')).not.toBeNull();
  });

  it.each([false, true])('Mememory: Zwischenrufe nur, solange gespielt wird (abgebrochen: %s)', async (finished) => {
    const uhr = vi.spyOn(window, 'setInterval');
    try {
      stelle(paare, { finished });
      render(paare.zeichne());
      await act(async () => undefined);
      expect(uhr.mock.calls.some(([, ms]) => ms === ZWISCHENRUF_TAKT_MS)).toBe(!finished);
    } finally {
      uhr.mockRestore();
    }
  });
});

pruefeAbbruch('Mememory', paare);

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

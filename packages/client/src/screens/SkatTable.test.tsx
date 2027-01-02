import { makeRuleSet, skat } from '@brauweg/game-skat';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DECKS } from '../decks';
import { SkatTable } from './SkatTable';

const { useTable, send } = vi.hoisted(() => ({ useTable: vi.fn(), send: vi.fn() }));
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));
vi.mock('../api', () => ({ api: { shop: async () => ({ tischware: [] }) } }));

type Partie = Parameters<typeof skat.viewFor>[0];
type Zug = Parameters<typeof skat.act>[2];

/** Eine echte Partie, in der Sitz 0 das Reizen gewinnt: Er hält, die anderen passen. */
function alleinspieler(): Partie {
  let partie = skat.createParty({ config: makeRuleSet({ rounds: 3 }), seats: 3, rounds: 3, seed: 7 });
  while (partie.current?.phase === 'reizen') {
    const dran = skat.currentActor(partie)!;
    partie = skat.act(partie, dran, dran === 0 ? { type: 'reizWeiter' } : { type: 'reizWeg' });
  }
  expect(partie.current?.declarer).toBe(0);
  return partie;
}

/** Bis vor die Ansage: aus der Hand oder mit aufgenommenem Skat. */
function vorAnsage(hand: boolean): Partie {
  const partie = alleinspieler();
  if (hand) return skat.act(partie, 0, { type: 'handSpielen' });
  const mitSkat = skat.act(partie, 0, { type: 'skatNehmen' });
  const weg = mitSkat.current!.hands[0]!.slice(0, 2).map((c) => c.id);
  return skat.act(mitSkat, 0, { type: 'druecken', cards: weg });
}

/** Spielt mit Bots weiter, bis `fertig` zutrifft. */
function weiterBis(partie: Partie, fertig: (p: Partie) => boolean): Partie {
  for (let i = 0; i < 300 && !fertig(partie); i++) {
    const dran = skat.currentActor(partie)!;
    partie = skat.act(partie, dran, skat.botAction(skat.viewFor(partie, dran)));
  }
  expect(fertig(partie)).toBe(true);
  return partie;
}
const inPause = (p: Partie): boolean => skat.interludeMs!(p) !== null;

/** Zeigt den Tisch von Sitz 0 oder, mit `null`, den Zuschauern. */
async function zeige(partie: Partie, sitz: 0 | null = 0): Promise<void> {
  useTable.mockReturnValue({
    connected: true, error: null, party: null, emotes: {}, send, sendEmote: () => {},
    table: { paused: false, seats: ['Lina', 'Kim', 'Noa'].map((displayName, seat) => ({ seat, displayName, accountId: null })) },
    view: { seat: sitz, leftSeats: [], view: sitz === null ? skat.spectatorView(partie) : skat.viewFor(partie, sitz) },
  });
  await act(async () => {
    render(<SkatTable tableId="probe" deck={DECKS[0]!} szene="stube" onLeave={() => {}} onShowProfile={() => {}} />);
  });
}
const klick = (name: string): boolean => fireEvent.click(screen.getByRole('button', { name }));
const kaestchen = (): (string | undefined)[] => screen.queryAllByRole('checkbox').map((k) => k.closest('label')?.textContent?.trim());
/** Der geschickte Zug, zugleich vom echten Spielmodul angenommen. */
function angenommen(partie: Partie): NonNullable<Partie['current']> {
  expect(send).toHaveBeenCalledTimes(1);
  return skat.act(partie, 0, send.mock.calls[0]![0] as Zug).current!;
}

beforeEach(() => send.mockReset());

describe('Ansage am Skattisch', () => {
  it('bietet Null Ouvert auch nach aufgenommenem Skat an', async () => {
    const partie = vorAnsage(false);
    await zeige(partie);
    klick('Null');
    expect(kaestchen()).toEqual(['Ouvert']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ouvert' }));
    klick('Ansagen');
    expect(angenommen(partie)).toMatchObject({ phase: 'stich', gameType: { kind: 'null' }, ouvert: true, handSpiel: false });
  });

  it('nimmt das Häkchen von Null nicht in einen Grand ohne Hand mit', async () => {
    const partie = vorAnsage(false);
    await zeige(partie);
    klick('Null');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ouvert' }));
    klick('Grand');
    expect(kaestchen()).toEqual([]);
    klick('Ansagen');
    expect(angenommen(partie)).toMatchObject({ phase: 'stich', gameType: { kind: 'grand' }, ouvert: false });
  });

  it('bietet im Handspiel weiter alle drei Zusatzstufen an', async () => {
    const partie = vorAnsage(true);
    await zeige(partie);
    klick('Grand');
    expect(kaestchen()).toEqual(['Schneider', 'Schwarz', 'Ouvert']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ouvert' }));
    klick('Ansagen');
    expect(angenommen(partie)).toMatchObject({ phase: 'stich', ouvert: true, schwarzAngesagt: true, handSpiel: true });
  });
});

describe('Zuschauer am Skattisch', () => {
  const reizen = (): Partie => skat.createParty({ config: makeRuleSet({ rounds: 3 }), seats: 3, rounds: 3, seed: 7 });
  const sitz0AmZug = (): Partie =>
    weiterBis(alleinspieler(), (p) => p.current?.phase === 'stich' && skat.currentActor(p) === 0);

  it('haben beim Reizen keinen Reizrechner', async () => {
    await zeige(reizen(), null);
    expect(screen.queryByRole('button', { name: 'Rechner' })).toBeNull();
  });

  it('lesen nicht „Du bist am Zug“, wenn der erste Platz dran ist', async () => {
    await zeige(sitz0AmZug(), null);
    expect(screen.getByText('Mitspieler ist am Zug')).toBeInTheDocument();
    expect(screen.queryByText('Du bist am Zug')).toBeNull();
  });

  it('schließen mit „Weiter“ nur das eigene Blatt', async () => {
    await zeige(weiterBis(alleinspieler(), inPause), null);
    expect(screen.getByText('Gesamtstand')).toBeInTheDocument();
    klick('Weiter');
    expect(screen.queryByText('Gesamtstand')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('nehmen dem Mitspieler nichts weg: Rechner, Zugzeile und „Weiter“ bleiben', async () => {
    await zeige(reizen());
    expect(screen.getByRole('button', { name: 'Rechner' })).toBeInTheDocument();
    cleanup();
    await zeige(sitz0AmZug());
    expect(screen.getByText('Du bist am Zug')).toBeInTheDocument();
    cleanup();
    await zeige(weiterBis(alleinspieler(), inPause));
    fireEvent.click(screen.getAllByRole('button', { name: 'Weiter' })[0]!);
    expect(send).toHaveBeenCalledExactlyOnceWith({ type: 'weiter' });
    expect(screen.queryByText('Gesamtstand')).toBeNull();
  });
});

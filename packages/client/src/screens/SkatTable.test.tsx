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
function alleinspieler(seed = 7, bock = false): Partie {
  let partie = skat.createParty({ config: makeRuleSet({ rounds: 3, bock }), seats: 3, rounds: 3, seed });
  while (partie.current?.phase === 'reizen') {
    const dran = skat.currentActor(partie)!;
    partie = skat.act(partie, dran, dran === 0 ? { type: 'reizWeiter' } : { type: 'reizWeg' });
  }
  expect(partie.current?.declarer).toBe(0);
  return partie;
}

/** Bis vor die Ansage: aus der Hand oder mit aufgenommenem Skat. */
function vorAnsage(hand: boolean, partie = alleinspieler()): Partie {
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

/** Erste Gabe abgerechnet: Sitz 0 hat gegen ein Kontra verloren, die zweite Gabe ist Bock. */
function nachVerlorenemKontra(): Partie {
  for (let seed = 1; seed <= 100; seed++) {
    const grand = skat.act(vorAnsage(false, alleinspieler(seed, true)), 0, { type: 'ansage', spiel: 'grand' });
    const partie = weiterBis(skat.act(grand, 1, { type: 'kontra' }), inPause);
    if (!partie.history[0]!.result.gewonnen) return partie;
  }
  throw new Error('Kein Seed mit verlorenem Kontra-Spiel');
}

/** Zeigt den Tisch von einem Sitz aus oder, mit `null`, den Zuschauern. */
async function zeige(partie: Partie, sitz: 0 | 1 | null = 0): Promise<void> {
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

describe('Gegner am Skattisch', () => {
  it('leuchten auch, während sie über Skat und Ansage nachdenken', async () => {
    const leuchten = (): string[] =>
      [...document.querySelectorAll('.doko-opp.is-active, .kt-platz.is-aktiv')].map((el) => el.textContent ?? '');
    const partie = alleinspieler();
    for (const stand of [partie, skat.act(partie, 0, { type: 'skatNehmen' }), vorAnsage(false, partie)]) {
      await zeige(stand, 1);
      expect(leuchten()).toHaveLength(1);
      expect(leuchten()[0]).toContain('Lina');
      cleanup();
    }
  });
});

describe('Abrechnung am Skattisch', () => {
  it('nennt in der Pause die beendete Gabe und danach die nächste mit ihrem Bock', async () => {
    const pause = nachVerlorenemKontra();
    await zeige(pause);
    expect(screen.getByText('Gabe 1 / 3')).toBeInTheDocument();
    expect(screen.queryByText(/Bock/)).toBeNull();
    cleanup();
    await zeige(skat.advanceInterlude!(pause));
    expect(screen.getByText('Gabe 2 / 3')).toBeInTheDocument();
    expect(screen.getByText('· Bock ×2')).toBeInTheDocument();
  });

  it('zeigt nach einer Bockrunde die verdoppelten Punkte und sagt es dazu', async () => {
    const pause = weiterBis(skat.advanceInterlude!(nachVerlorenemKontra()), inPause);
    await zeige(pause);
    expect(screen.getByText('Gabe 2 / 3')).toBeInTheDocument();
    expect(screen.getByText('Bockrunde: ×2.')).toBeInTheDocument();
    const { punkte, result } = pause.history[1]!;
    expect(punkte).not.toEqual(result.punkte);
    const zeilen = [...document.querySelectorAll('.skat-abrechnung li')].map((li) => li.lastElementChild?.textContent);
    expect(zeilen).toEqual([0, 1, 2].map((s) => (punkte[s]! > 0 ? `+${punkte[s]}` : `${punkte[s]}`)));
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

  it('sehen unten, ob der erste Platz dran ist, und lesen nichts über seine Karten', async () => {
    const leuchtet = (): boolean => document.querySelector('.doko-me .is-aktiv, .doko-me .is-active') !== null;
    await zeige(sitz0AmZug(), null);
    expect(leuchtet()).toBe(true);
    expect(screen.queryByText('Keine Karten auf der Hand.')).toBeNull();
    cleanup();
    const andere = weiterBis(alleinspieler(), (p) => p.current?.phase === 'stich' && skat.currentActor(p) !== 0);
    await zeige(andere, null);
    expect(leuchtet()).toBe(false);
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

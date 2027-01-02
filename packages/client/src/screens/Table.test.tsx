import { doppelkopf, makeRuleSet, type RuleSet, vorbehaltOffen } from '@brauweg/game-doppelkopf';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Der Doppelkopftisch mit echten Partien aus dem Spielmodul. Nur die Leitung
 * zum Server ist nachgestellt.
 */
const leitung = vi.hoisted(() => ({ jetzt: null as unknown, send: vi.fn() }));
vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: () => leitung.jetzt,
}));
vi.mock('../api', async (original) => ({
  ApiError: (await original<typeof import('../api')>()).ApiError,
  api: { shop: () => Promise.resolve({ tischware: [] }) },
}));

import { deckForGame } from '../decks';
import { setzeSprachwahl, t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { Table } from './Table';

type Partie = Parameters<typeof doppelkopf.viewFor>[0];

const NAMEN = ['Lina', 'Kim', 'Noa', 'Ole', 'Pia'];
const nichts = (): void => undefined;

/** Ohne Pflichtsolo: Sonst wird gegen Ende vorgeführt, und niemand wird gefragt. */
function neu(sitze: number, seed: number, regeln: Partial<RuleSet> = {}): Partie {
  return doppelkopf.createParty({
    config: makeRuleSet({ pflichtsolo: false, pflichtansage: false, ...regeln }),
    seats: sitze,
    rounds: sitze * 2,
    seed,
  });
}

/** Spielt weiter, bis `fertig` zutrifft: alle gesund, dann immer die erste erlaubte Karte. */
function weiterBis(partie: Partie, fertig: (p: Partie) => boolean): Partie {
  for (let i = 0; i < 200 && !fertig(partie); i++) {
    const offen = vorbehaltOffen(partie.current!)[0];
    if (offen !== undefined) {
      partie = doppelkopf.act(partie, offen, { type: 'vorbehalt', seat: offen, kind: null });
      continue;
    }
    const dran = doppelkopf.currentActor(partie)!;
    const karte = doppelkopf.legalActions(partie, dran).find((a) => a.type === 'playCard');
    partie = doppelkopf.act(partie, dran, karte ?? doppelkopf.botAction(doppelkopf.viewFor(partie, dran)));
  }
  expect(fertig(partie)).toBe(true);
  return partie;
}

/** Eine gespielte erste Runde, zwei gegen zwei, in der es für alle Punkte gab. */
function ersteRunde(sitze: number): Partie {
  for (let seed = 1; seed <= 200; seed++) {
    const partie = weiterBis(neu(sitze, seed), (p) => p.current?.phase === 'finished');
    const { seats, reSeats, result } = partie.current!;
    if (reSeats.length === 2 && seats.every((s) => result!.scores[s] !== 0)) return partie;
  }
  throw new Error('Keine passende Runde gefunden');
}

interface Lage {
  /** Die Plattform hat die Partie beendet. */
  readonly vorbei?: boolean;
  readonly gegangen?: readonly number[];
  readonly uebung?: boolean;
}

function verbindung(partie: Partie, sitz: number | null, { vorbei = false, gegangen = [], uebung = false }: Lage): unknown {
  const seats = partie.seats.map((seat) => ({
    seat,
    displayName: NAMEN[seat],
    accountId: null,
    avatarUrl: null,
    isBot: false,
  }));
  return {
    view: {
      revision: 1,
      seat: sitz,
      view: sitz === null ? doppelkopf.spectatorView(partie) : doppelkopf.viewFor(partie, sitz),
      legalActions: sitz === null ? [] : doppelkopf.legalActions(partie, sitz),
      currentActor: doppelkopf.currentActor(partie),
      turnDeadline: null,
      phaseDeadline: null,
      interludeDeadline: null,
      finished: vorbei,
      botSeats: [],
      leftSeats: gegangen,
      ruleSetVersion: 1,
    },
    party: {
      seats,
      standings: seats.map(({ seat }, i) => ({ seat, place: i + 1, points: partie.scores[seat] })),
      trophies: [],
      gewertet: false,
    },
    table: { seats, status: 'running', visibility: 'on_request', paused: false, uebung },
    error: null,
    connected: true,
    status: 'open',
    emotes: {},
    send: leitung.send,
    sendEmote: nichts,
    vertreten: nichts,
    addBot: nichts,
    removeBot: nichts,
    setBotLevel: nichts,
    reconnect: nichts,
  };
}

const tisch = (): React.JSX.Element => (
  <Table
    tableId="probe"
    deck={deckForGame('doppelkopf', null)}
    szene="stube"
    onShowProfile={nichts}
    onLeave={nichts}
  />
);

/** Zeigt den Tisch von einem Sitz aus; die Rückgabe schickt den nächsten Stand. */
function zeige(partie: Partie, sitz: number | null, lage: Lage = {}): (neue: Partie, neueLage?: Lage) => void {
  leitung.jetzt = verbindung(partie, sitz, lage);
  const { rerender } = render(tisch());
  return (neue, neueLage = {}) => {
    leitung.jetzt = verbindung(neue, sitz, neueLage);
    rerender(tisch());
  };
}

beforeEach(() => {
  setzeSprachwahl('de');
  leitung.send.mockReset();
  // jsdom kennt matchMedia nicht. Reduzierte Bewegung: kein Austeilen, und die
  // Auswertung kommt ohne den Blick auf die Stichstapel davor.
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: true, media: q, addEventListener: nichts, removeEventListener: nichts }),
  });
});
afterEach(() => {
  cleanup();
});

describe('Auswertung am Doppelkopftisch', () => {
  it('zählt am Fünfertisch den Aussetzenden nicht zu Kontra, sondern nennt ihn darunter', () => {
    const partie = ersteRunde(5);
    const { seats, reSeats, result } = partie.current!;
    const aus = partie.seats.find((s) => !seats.includes(s))!;
    const kontra = partie.seats.filter((s) => seats.includes(s) && !reSeats.includes(s));
    const punkte = result!.scores[kontra[0]!]!;

    zeige(partie, 0);
    const spalte = document.querySelector('.doko-abr-partei.is-kontra')!;
    const namen = [...spalte.querySelectorAll('.doko-abr-spieler > b')].map((b) => b.textContent);
    expect(namen).toEqual(kontra.map((s) => NAMEN[s]));
    // Sein Wert ist immer 0 und stand bei kleinster Sitznummer als Gesamt da.
    expect(spalte.querySelector('footer strong')!.textContent).toBe(punkte > 0 ? `+${punkte}` : `${punkte}`);
    expect(screen.getByText(tf('doko.setztAus', { name: NAMEN[aus]! }))).toBeTruthy();
  });

  it('nennt am Vierertisch niemanden als Aussetzenden', () => {
    zeige(ersteRunde(4), 0);
    expect(document.querySelectorAll('.doko-abr-spieler')).toHaveLength(4);
    expect(document.querySelector('.doko-abr-aus')).toBeNull();
  });
});

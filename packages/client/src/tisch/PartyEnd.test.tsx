// @vitest-environment jsdom
/**
 * Der gemeinsame Helfer fuer das Partieende und der Endbildschirm bei Abbruch.
 * Je Tisch steht eine eigene Probe daneben (screens/Abbruch.*.test.tsx).
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../klang', async (echt) => ({ ...(await echt<object>()), spiele: vi.fn() }));

import type { BaseGameView, PartyMessage, ViewMessage } from '../protocol';
import { partieEnde, PartyEnd } from './index';

afterEach(cleanup);

const GEGANGEN = 'Ein Mitspieler ist gegangen, deshalb endet die Partie hier.';
const VORZEITIG = 'Die Partie wurde vorzeitig beendet.';
const SELBST = 'Du giltst als ausgestiegen, deshalb endet die Partie hier.';

describe('partieEnde', () => {
  it('läuft noch: weder vorbei noch abgebrochen, auch ohne Sicht', () => {
    const laeuft = { vorbei: false, abgebrochen: false, grund: null };
    expect(partieEnde({ finished: false, leftSeats: [1] }, false)).toEqual(laeuft);
    expect(partieEnde(null, undefined)).toEqual(laeuft);
  });
  it('zu Ende gespielt: vorbei, nicht abgebrochen, kein Grund, auch wenn jemand ging', () => {
    const normal = { vorbei: true, abgebrochen: false, grund: null };
    expect(partieEnde({ finished: true, leftSeats: [1] }, true)).toEqual(normal);
    // Das Modul ist fertig, die Abrechnung des Servers läuft noch.
    expect(partieEnde({ finished: false, leftSeats: [] }, true)).toEqual(normal);
  });
  it('abgebrochen: der Ausstiegssatz nur, wenn wirklich jemand ging', () => {
    const runden = { gespielt: 1, geplant: 4 };
    expect(partieEnde({ finished: true, leftSeats: [2] }, false, null, runden)).toEqual({ vorbei: true, abgebrochen: true, grund: GEGANGEN });
    expect(partieEnde({ finished: true, leftSeats: [] }, false, null, runden).grund).toBe(VORZEITIG);
  });
  it('ohne abgerechnete Runden spielen Bots weiter: Der gegangene Mitspieler ist nicht der Grund', () => {
    expect(partieEnde({ finished: true, leftSeats: [2] }, false).grund).toBe(VORZEITIG);
  });
  it('wer selbst als ausgestiegen gilt, liest das auch', () => {
    const view = { finished: true, leftSeats: [0, 2], seat: 0 };
    expect(partieEnde(view, false).grund).toBe(SELBST);
    expect(partieEnde(view, false, null, { gespielt: 1, geplant: 4 }).grund).toBe(SELBST);
    expect(partieEnde({ ...view, seat: null }, false, null, { gespielt: 1, geplant: 4 }).grund).toBe(GEGANGEN);
  });
  it('alle geplanten Runden gespielt: kein Grund, es fehlt ja nichts', () => {
    const view = { finished: true, leftSeats: [0], seat: 0 };
    expect(partieEnde(view, false, null, { gespielt: 4, geplant: 4 })).toEqual({ vorbei: true, abgebrochen: true, grund: null });
  });
  it('eine Übungspartie endet planmäßig: abgebrochen, aber ohne „vorzeitig“', () => {
    expect(partieEnde({ finished: true, leftSeats: [] }, false, { uebung: true })).toEqual({ vorbei: true, abgebrochen: true, grund: null });
  });
});

const sicht = {
  type: 'view', seat: 0, finished: true, leftSeats: [1], legalActions: [],
  view: { roundIndex: 1, totalRounds: 8, scores: {}, finished: true, spectator: false },
} as unknown as ViewMessage<BaseGameView>;
const partei = (mehr: object): PartyMessage =>
  ({ type: 'party', status: 'laufend', seats: [], standings: [{ seat: 0, score: 7, place: 1 }, { seat: 1, score: 3, place: 2 }], trophies: [], ...mehr }) as unknown as PartyMessage;

function zeige(party: PartyMessage | null, abbruch?: { grund: string | null; runden: number | null }) {
  cleanup();
  render(<PartyEnd view={sicht} party={party} nameOf={(s) => `Sitz ${s}`} spielerName={(x) => <span>{x}</span>} onLeave={() => {}} abbruch={abbruch} />);
}

describe('PartyEnd', () => {
  it('normales Ende: geplante Runden, kein Grund, wie bisher', () => {
    zeige(partei({}));
    expect(screen.getByText('8 Runden gespielt.')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.querySelector('.doko-fineprint')).toBeTruthy();
  });
  it('normales Ende: solange der Server noch bucht, wird über Trophäen nichts behauptet', () => {
    zeige(partei({ gewertet: true }));
    expect(document.querySelector('.doko-fineprint')).toBeNull();
    zeige(partei({ gewertet: false }));
    expect(document.querySelector('.doko-fineprint')).toBeTruthy();
  });
  it('Abbruch: Grund und wirklich gespielte Runden', () => {
    zeige(partei({}), { grund: GEGANGEN, runden: 3 });
    expect(screen.getByText(GEGANGEN)).toBeTruthy();
    expect(screen.getByText('3 Runden gespielt.')).toBeTruthy();
    zeige(partei({}), { grund: null, runden: 1 });
    expect(screen.getByText('Eine Runde gespielt.')).toBeTruthy();
    zeige(partei({}), { grund: GEGANGEN, runden: null });
    expect(screen.queryByText(/gespielt\.$/)).toBeNull();
  });
  it('Abbruch: vor der Partie-Nachricht wird über Trophäen nichts behauptet', () => {
    const ab = { grund: GEGANGEN, runden: 1 };
    zeige(null, ab);
    expect(document.querySelector('.doko-fineprint')).toBeNull();
    zeige(partei({}), ab);
    expect(document.querySelector('.doko-fineprint')).toBeNull();
    zeige(partei({ gewertet: false }), ab);
    expect(document.querySelector('.doko-fineprint')).toBeTruthy();
    zeige(partei({ trophies: [{ seat: 0, delta: 9 }, { seat: 1, delta: -18 }] }), ab);
    expect(document.querySelector('.doko-fineprint')).toBeTruthy();
    expect(screen.getByText(/\+9/)).toBeTruthy();
  });
});

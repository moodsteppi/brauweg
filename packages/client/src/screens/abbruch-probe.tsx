import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../i18n';
import type { Spielmodul } from '../vertrag/vertrag';

/*
 * Gemeinsame Probe: Die Plattform beendet die Partie, das Spielmodul meldet
 * weiter „nicht fertig“ (jemand ist ausgestiegen, oder alle sind weg).
 *
 * Gespielt wird mit dem echten Modul bis mitten in die Partie. Danach steht
 * nur `view.finished` auf wahr, genau wie es der Server schickt. Jeder Tisch
 * muss dann sein Ende zeigen und darf keinen Zug mehr anbieten.
 *
 * Die Probendatei ersetzt `../useTable` selbst (`vi.mock` wirkt nur dort) und
 * gibt `leitung.jetzt` heraus.
 */
export const leitung = { jetzt: null as unknown, send: vi.fn(), spiele: vi.fn() };

interface Modul extends Spielmodul {
  completedSegments?(party: unknown): readonly unknown[];
  advanceInterlude?(party: unknown): unknown;
  /** Cambio: Nur diese Sicht traegt das Gedaechtnis, ohne sie ruft nie ein Bot. */
  botViewFor?(party: unknown, seat: number): unknown;
  spectatorView?(party: unknown): unknown;
  markLeft(party: unknown, seat: number): unknown;
  standings(party: unknown): { seat: number; points: number; place: number; left: boolean }[];
}

export interface Abbruchfall {
  readonly modul: unknown;
  readonly sitze: number;
  readonly config?: unknown;
  /** Geplante Runden, sonst vier. */
  readonly runden?: number;
  /** Bis wohin gespielt wird: so viele Runden (`completedSegments`) oder Zuege. */
  readonly bis: { readonly runden: number } | { readonly zuege: number };
  /** Die Abrechnung der letzten Runde steht noch und wird erst weggetippt. */
  readonly schlussblatt?: boolean;
  /** Was der Bildschirm als gespielte Runden nennen muss; null: gar nichts. */
  readonly rundenSatz: string | null;
  readonly zeichne: () => React.JSX.Element;
  /** Wie die Partie regulaer endet, wenn das Modul sie nicht selbst zu Ende spielt (die Geraete melden). */
  readonly beende?: (party: unknown) => unknown;
  /**
   * Eine zu Ende gespielte Partie: Text, an dem man das gewohnte Ende erkennt.
   * null: Das Ende rechnet das Geraet selbst, geprueft wird nur, dass kein Abbruch gemeldet wird.
   */
  readonly normal?: string | RegExp | null;
}

const nichts = (): void => undefined;

function spiele(modul: Modul, party: unknown, weiter: (party: unknown, zuege: number) => boolean): unknown {
  let p = party;
  for (let zuege = 0; zuege < 6000 && !modul.isFinished(p) && weiter(p, zuege); zuege++) {
    const sitz = modul.currentActor(p);
    if (sitz !== null) p = modul.act(p, sitz, modul.botAction((modul.botViewFor ?? modul.viewFor)(p, sitz)));
    else if (modul.advanceInterlude) p = modul.advanceInterlude(p);
    else break;
  }
  return p;
}

interface Lage {
  /** Sitz des Betrachters, null: Zuschauer. */
  readonly seat?: number | null;
  readonly finished?: boolean;
  readonly leftSeats?: number[];
  readonly zuEnde?: boolean;
  readonly ohnePartei?: boolean;
  readonly uebung?: boolean;
}

export function stelle(fall: Abbruchfall, lage: Lage = {}): void {
  const { seat = 0, finished = true, leftSeats = [], zuEnde = false, ohnePartei = false, uebung = false } = lage;
  const modul = fall.modul as Modul;
  const bis = fall.bis;
  const anfang = modul.createParty({ config: fall.config ?? modul.defaultConfig(), seats: fall.sitze, rounds: fall.runden ?? 4, seed: 4711, botSeats: [] });
  let party =
    zuEnde && fall.beende
      ? fall.beende(anfang)
      : spiele(
          modul,
          anfang,
          (p, zuege) => zuEnde || ('runden' in bis ? (modul.completedSegments?.(p).length ?? 0) < bis.runden : zuege < bis.zuege),
        );
  // Sonst pruefte der Fall ein normales Ende und waere ohne jede Aenderung gruen.
  expect(modul.isFinished(party)).toBe(zuEnde);
  for (const sitz of leftSeats) party = modul.markLeft(party, sitz);
  const seats = Array.from({ length: fall.sitze }, (_, i) => ({ seat: i, displayName: `Sitz ${i}`, accountId: null, isBot: false }));
  leitung.jetzt = {
    view: {
      revision: 7,
      seat,
      view: seat === null ? (modul.spectatorView?.(party) ?? modul.viewFor(party, -1)) : modul.viewFor(party, seat),
      legalActions: [],
      currentActor: null,
      finished,
      botSeats: [],
      leftSeats,
      turnDeadline: null,
      interludeDeadline: null,
      phaseDeadline: null,
      ruleSetVersion: 1,
    },
    // Auffaellige Punkte: Der Stand muss aus dieser Nachricht kommen.
    party: ohnePartei
      ? null
      : {
          standings: modul.standings(party).map((s) => ({ ...s, points: 7000 + s.seat })),
          seats,
          trophies: leftSeats.map((sitz) => ({ seat: sitz, delta: -10, reason: 'verlassen' })),
          gewertet: true,
          kisten: [],
          cupPokale: [],
        },
    table: { seats, status: finished ? 'finished' : 'running', visibility: 'club_only', paused: false, uebung },
    error: null,
    connected: true,
    status: 'open',
    emotes: {},
    send: leitung.send,
    sendEmote: nichts,
    sendeReaktion: nichts,
    vertreten: nichts,
    addBot: nichts,
    removeBot: nichts,
    setBotLevel: nichts,
    reconnect: nichts,
    startNow: nichts,
  };
}

const knoepfe = (): string[] => screen.queryAllByRole('button').map((k) => k.textContent ?? '');
const fertigKnopf = (): HTMLElement | null => screen.queryByRole('button', { name: t('tisch.ende.zurLobby') });
const siegklaenge = (): unknown[] => leitung.spiele.mock.calls.filter(([n]) => /sieg|niederlage/.test(String(n)));

/** jsdom kennt matchMedia nicht. Reduzierte Bewegung: nichts zum Abwarten. */
export function ohneBewegung(): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: true, media: q, addEventListener: nichts, removeEventListener: nichts, addListener: nichts, removeListener: nichts }),
  });
}

export function pruefeAbbruch(name: string, fall: Abbruchfall): void {
  const zeige = async (lage: Lage = {}): Promise<void> => {
    stelle(fall, lage);
    await act(async () => void render(fall.zeichne()));
    if (!fall.schlussblatt || lage.finished === false || lage.zuEnde) return;
    // Erst die Abrechnung, dann das Ende. Das Blatt liegt zuoberst, sein Knopf ist der letzte.
    expect(fertigKnopf()).toBeNull();
    const weiter = screen.getAllByRole('button', { name: /^Weiter/ });
    await act(async () => void fireEvent.click(weiter[weiter.length - 1]!));
  };
  const erwarteEnde = (grund: string): void => {
    expect(screen.getByText(t(grund))).toBeInTheDocument();
    // Nur der Weg hinaus, kein „Weiter“ und kein Zug.
    expect(knoepfe()).toEqual([t('tisch.ende.zurLobby')]);
    expect(leitung.send).not.toHaveBeenCalled();
    expect(siegklaenge()).toEqual([]);
  };

  // Nur wo Runde fuer Runde abgerechnet wird, beendet ein Ausstieg die Partie.
  const jeRunde = 'runden' in fall.bis;
  const gegangen = jeRunde ? 'tisch.ende.ausgestiegen' : 'tisch.ende.vorzeitig';

  describe(`Abgebrochene Partie: ${name}`, () => {
    beforeEach(() => {
      leitung.send.mockReset();
      leitung.spiele.mockReset();
      ohneBewegung();
    });
    afterEach(cleanup);

    it('Mitspieler gegangen: Ende mit Grund, Stand und gespielten Runden, kein Zug mehr', async () => {
      await zeige({ leftSeats: [1] });
      erwarteEnde(gegangen);
      expect(screen.getByText('7000')).toBeInTheDocument();
      expect(screen.getByText('-10')).toBeInTheDocument();
      const satz = screen.queryByText(/Runden? gespielt\.$/)?.textContent ?? null;
      expect(satz).toBe(fall.rundenSatz);
    });

    it('niemand gegangen: der Ausstiegssatz steht nicht da', async () => {
      await zeige();
      erwarteEnde('tisch.ende.vorzeitig');
      expect(screen.queryByText(t('tisch.ende.ausgestiegen'))).toBeNull();
    });

    it('Zuschauer sehen dasselbe Ende', async () => {
      await zeige({ seat: null, leftSeats: [1] });
      erwarteEnde(gegangen);
    });

    if (jeRunde) {
      it('wer selbst als ausgestiegen gilt, liest das auch', async () => {
        await zeige({ leftSeats: [0] });
        erwarteEnde('tisch.ende.selbstAusgestiegen');
      });
    }

    it('vor der Partie-Nachricht steht das Ende schon da, ohne Stand', async () => {
      await zeige({ leftSeats: [1], ohnePartei: true });
      erwarteEnde(gegangen);
      expect(document.querySelectorAll('.doko-standings li')).toHaveLength(0);
    });

    it('läuft die Partie noch, steht kein Ende da', async () => {
      await zeige({ finished: false, leftSeats: [1] });
      expect(fertigKnopf()).toBeNull();
    });

    if (fall.normal !== undefined) {
      const normal = fall.normal;
      it('zu Ende gespielt: das gewohnte Ende, ohne Abbruchsatz', async () => {
        await zeige({ zuEnde: true });
        if (normal !== null) expect(screen.getAllByText(normal).length).toBeGreaterThan(0);
        expect(screen.queryByText(t('tisch.ende.vorzeitig'))).toBeNull();
        expect(screen.queryByText(t('tisch.ende.ausgestiegen'))).toBeNull();
      });
    }
  });
}

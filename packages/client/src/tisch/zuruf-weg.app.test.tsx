import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/*
 * App-Weiche der gesperrten Zurufe: In der App darf kein Tisch auf den Shop
 * verweisen — der verkauft dort keine Zurufe (Apple Guideline 2.1). Geprüft
 * wird am echten Zauberer- und Cambio-Tisch und am gemeinsamen Blatt, damit
 * auch auffällt, wenn ein Tisch wieder sein eigenes Blatt zeichnet.
 */

const { useTable } = vi.hoisted(() => ({ useTable: vi.fn() }));
vi.mock('../laufzeit', async () => {
  const echt = await vi.importActual<typeof import('../laufzeit')>('../laufzeit');
  return { ...echt, inApp: true };
});
// vitest.setup.ts stellt für die alten Hub-Tests die alte Startseite ein; die App hat die neue.
vi.mock('../startseite/schalter', async () => {
  const echt = await vi.importActual<typeof import('../startseite/schalter')>('../startseite/schalter');
  return { ...echt, startseiteNeu: true };
});
vi.mock('../useTable', () => ({ useTable, useCountdown: () => null }));
vi.mock('../api', () => ({
  api: {
    shop: async () => ({ tischware: [] }),
    pauseTable: async () => undefined,
    resumeTable: async () => undefined,
  },
}));

import { DECKS, deckForGame } from '../decks';
import { setzeSprachwahl, t } from '../i18n';
import { verbindungFuer } from '../proben/zauberer/faelle';
import { CambioTable } from '../screens/CambioTable';
import { ZaubererTisch } from '../screens/WizardTable';
import { setzeUmfang } from '../umfang';
import { zurufTextApp } from './zuruf-weg';

const nichts = (): void => undefined;

function zauberer(): React.JSX.Element {
  return (
    <ZaubererTisch
      tableId="probe"
      deck={deckForGame('wizard', null)}
      szene="stube"
      onShowProfile={nichts}
      onLeave={nichts}
      verbindung={verbindungFuer('spiel')}
    />
  );
}

function cambio(): React.JSX.Element {
  const hand = Array.from({ length: 4 }, (_, index) => ({ index, card: null }));
  useTable.mockReturnValue({
    connected: true,
    emotes: {},
    send: nichts,
    table: { seats: [{ seat: 0, displayName: 'Lina' }, { seat: 1, displayName: 'Kim' }] },
    view: {
      leftSeats: [],
      view: {
        roundIndex: 0,
        totalRounds: 4,
        scores: {},
        history: [],
        round: {
          phase: 'turn', legal: [], seat: 0, seats: [0, 1], dealer: 1, rs: {},
          hands: { 0: hand, 1: hand }, stockCount: 40, topDiscard: { id: 1, suit: 'C', rank: '7' },
          drawn: null, pendingAction: null, lookedAt: null, turn: 0, isMyTurn: true,
          caller: null, afterCall: [], result: null,
        },
      },
    },
  });
  return <CambioTable tableId="probe" deck={DECKS[0]!} szene="stube" onLeave={nichts} onShowProfile={nichts} />;
}

/** Öffnet die Leiste, tippt einen gesperrten Zuruf an und liefert beide Texte. */
async function hinweis(tisch: React.JSX.Element): Promise<{ leiste: string; blatt: string }> {
  await act(async () => {
    render(tisch);
  });
  fireEvent.click(screen.getByRole('button', { name: t('tisch.zuruf') }));
  const leiste = document.querySelector('.tisch-emote-hinweis')?.textContent ?? '';
  fireEvent.click(document.querySelector('.tisch-emote-wahlknopf.is-zu')!);
  return { leiste, blatt: document.querySelector('.doko-sheet-card')?.textContent ?? '' };
}

afterEach(() => {
  cleanup();
  setzeUmfang(null);
  setzeSprachwahl('de');
});

describe('Gesperrter Zuruf in der App', () => {
  it.each([
    ['Zauberer', zauberer],
    ['Cambio', cambio],
  ])('%s nennt den Spind statt des Shops', async (_name, tisch) => {
    const { leiste, blatt } = await hinweis(tisch());
    for (const text of [leiste, blatt]) {
      expect(text).toContain(t('tisch.zuruf.spind'));
      expect(text).not.toMatch(/shop/i);
    }
  });

  it.each([
    ['ohne Kisten', ['startseite-gruppe']],
    ['ohne neues Profil', ['kisten']],
  ])('%s bleibt ein Satz ohne Ort', async (_name, umfang) => {
    setzeUmfang(umfang);
    const { leiste, blatt } = await hinweis(zauberer());
    for (const text of [leiste, blatt]) {
      expect(text).toContain(t('tisch.zuruf.zu'));
      expect(text).not.toMatch(/shop|spind/i);
    }
  });

  it('nennt den Shop auch auf Englisch nicht', () => {
    setzeSprachwahl('en');
    expect(t(zurufTextApp()!)).not.toMatch(/shop/i);
    // Der Satz muss das Fach so nennen, wie der Spind es beschriftet.
    expect(t(zurufTextApp()!)).toContain(t('kisten.spind.zurufe'));
    setzeSprachwahl('de');
    expect(t(zurufTextApp()!)).toContain(t('kisten.spind.zurufe'));
  });
});

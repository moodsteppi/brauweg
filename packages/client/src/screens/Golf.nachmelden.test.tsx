import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das Ergebnis wird nachgemeldet, bis es in der Sicht steht
 * (minispiele/golf/ergebnismeldung.ts) — an BEIDEN Golf-Bildschirmen.
 *
 * `send` ist hier eine Attrappe, die alles verschluckt: genau der Fall der
 * toten Leitung, die noch als offen gilt. Jede Probe sieht zuerst, DASS
 * nachgemeldet wird, und erst dann, dass es aufhört — sonst bliebe sie auch
 * ohne das Nachmelden grün.
 */

const { createTable, leaveTable, stand } = vi.hoisted(() => ({
  createTable: vi.fn(),
  leaveTable: vi.fn(),
  /** Der Zustand, den der Kern gerade zeigt. */
  stand: { z: null as unknown },
}));

vi.mock('../api', () => ({
  api: {
    createTable,
    leaveTable,
    me: () => Promise.resolve({ id: 'konto-0', displayName: 'Ich' }),
    sucheStarten: () => new Promise(() => {}),
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
    tableRules: () => Promise.resolve({ config: { kurs: 'eisberg', bahnsatz: 'neu', variante: 'eisberg' } }),
    tischMitCode: () => new Promise(() => {}),
  },
  spielartenApi: {
    liste: () =>
      Promise.resolve({
        spielarten: [
          { id: 'eisberg', runden: 1, config: { kurs: 'eisberg', bahnsatz: 'neu', variante: 'eisberg' } },
          { id: 'anfaengerrunde', runden: 1, config: { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' } },
        ],
      }),
  },
}));

/** Was `useTable` je Tisch liefert; ohne Eintrag: noch keine Nachricht. */
let tische: Record<string, unknown> = {};
const OHNE = { view: null, party: null, table: null, status: 'connecting', send: () => {}, sendTakt: () => {}, reconnect: () => {} };
/** Der Rückruf des Bildschirms für Absagen des Servers (fünfter Parameter von `useTable`). */
let weiseAb: ((code: string) => void) | undefined;
vi.mock('../useTable', () => ({
  useTable: (
    id: string | null,
    _spiel: unknown,
    _takt: unknown,
    beiSicht: (m: unknown) => void,
    beiAbweisung?: (code: string) => void,
  ) => {
    weiseAb = beiAbweisung;
    const stand = (id === null ? OHNE : (tische[id] ?? OHNE)) as { view: unknown };
    if (stand.view) beiSicht(stand.view);
    return stand;
  },
}));

/* Ein Kern, der schon am Ende steht: Beide Partien melden sich sofort fertig. */
type Abschnitt = 'spiel' | 'pause' | 'fertig';
/** Mitten im Loch, Schaupause nach dem letzten Loch oder fertig. */
async function stelle(abschnitt: Abschnitt): Promise<void> {
  const { ende } = await endzustand();
  if (abschnitt !== 'fertig') ende.fertig = false;
  if (abschnitt === 'spiel') ende.ergebnis = [];
  else ende.aktuell.endeTakt = 0;
  stand.z = ende;
}
async function endzustand(): Promise<{ ende: Partiezustand; karten: Karte[] }> {
  const { neuePartie, starteLoch } = await import('../minispiele/golf/physik');
  const karten = [(await import('../minispiele/golf/karten')).KARTEN[0]!];
  const ende = neuePartie({ saat: 1, sitze: 2, botSitze: [1], loecher: 1, karten });
  starteLoch(ende, 0, 0, karten);
  ende.fertig = true;
  ende.ergebnis = [[5, 4]];
  ende.eingelochtJeLoch = [[true, true]];
  return { ende, karten };
}
/*
 * Die Zuglisten führt das ECHTE Netz — an ihnen hängt, ob nachgemeldet werden
 * darf. Gestellt ist nur, was der Kern zeigt, und die Uhr.
 */
vi.mock('../minispiele/golf/netz', async (original) => {
  const echt = await original<typeof import('../minispiele/golf/netz')>();
  const { karten } = await endzustand();
  return {
    ...echt,
    Golfnetz: class extends echt.Golfnetz {
      override get kern(): never {
        return { takt: 0, zustand: () => stand.z, vorher: () => null, rechneBis: () => {} } as never;
      }
      override get karten(): readonly Karte[] {
        return karten;
      }
      override taktJetzt(): number {
        return 0;
      }
    },
  };
});
vi.mock('../minispiele/golf/zeichnen', () => ({
  Zeichner: class {
    setzeFarben(): void {}
    nimmEffekte(): void {}
    zeichne(): void {}
    zuBild(): { px: number; py: number } {
      return { px: 0, py: 0 };
    }
  },
}));
vi.mock('../minispiele/golf/neu/Partie', async () => {
  const { useEffect } = await import('react');
  return {
    Partie: ({ onFertig, onVerlassen }: { onFertig: (z: unknown) => void; onVerlassen: () => void }) => {
      const { fertig } = stand.z as Partiezustand;
      useEffect(() => {
        if (fertig) onFertig(stand.z);
      }, [fertig]);
      return <button type="button" aria-label="Zurück am Tisch" onClick={onVerlassen} />;
    },
  };
});

import type { Karte } from '../minispiele/golf/karte';
import type { Partiezustand } from '../minispiele/golf/physik';
import { t } from '../i18n';
import { ABGANG_MS, NACHMELDE_MS } from '../minispiele/golf/ergebnismeldung';
import { KARTEN } from '../minispiele/golf/karten';
import { Golf } from './Golf';
import { GolfNeu } from './GolfNeu';

const SITZE = [0, 1].map((seat) => ({ seat, displayName: `S${seat}`, accountId: `konto-${seat}`, isBot: seat === 1, avatarUrl: null, farbe: null }));
const MELDUNG = { schlaege: [5, 4], pruef: 'x' };

/** Was neben der Sicht des Moduls noch abweicht: Nachricht und Tisch. */
interface Rahmen {
  finished?: boolean;
  tischStatus?: string;
}

function tisch(send: (a: unknown) => void, bahn: string, teil: object = {}, status = 'open', rahmen: Rahmen = {}): unknown {
  return {
    ...OHNE,
    view: {
      seat: 0,
      revision: 7,
      finished: rahmen.finished ?? false,
      view: {
        saat: 1, sitze: 2, loecher: 1, bahnen: [bahn], botSitze: [1], zuege: [], abIndex: 0,
        ausstiege: [], meldungen: {}, ausgang: null, taktMs: 50, vorlauf: 4, botStufe: 'standard', ...teil,
      },
    },
    table: { seats: SITZE, status: rahmen.tischStatus ?? 'running', rounds: 1, regelstand: 'r1' },
    status,
    send,
    startNow: () => {},
    setSeatColor: () => {},
    setRules: () => {},
  };
}

/** Ein Knopf der Endtafel. Der alte Bildschirm hat „Zurück" zweimal: als Pfeil im Kopf und als Knopf darunter. */
function tippeEndtafel(text: 'golf.ergebnis.zurueck' | 'golf.neu.abschluss.nochmal'): void {
  fireEvent.click(screen.getAllByRole('button', { name: t(text) }).at(-1)!);
}

async function warte(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(async () => {
  await stelle('fertig');
  vi.useFakeTimers();
  tische = {};
  weiseAb = undefined;
  createTable.mockReset();
  leaveTable.mockReset().mockResolvedValue({ ok: true });
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  { name: 'GolfNeu', Bildschirm: GolfNeu, bahn: 'neu-eisberg-1-eisscholle' },
  { name: 'Golf (alt)', Bildschirm: Golf, bahn: KARTEN[0]!.id },
])('$name: Ergebnis nachmelden', ({ Bildschirm, bahn }) => {
  async function beginne(anfang: object = {}, mit = 'open', sofort = 1): Promise<{
    send: ReturnType<typeof vi.fn>;
    zeige: (teil?: object, status?: string, rahmen?: Rahmen) => Promise<void>;
    /** Nur die Leitung wechselt; die Sicht bleibt dasselbe Objekt. */
    leitung: (status: string, rahmen?: Rahmen) => Promise<void>;
  }> {
    const send = vi.fn();
    // Erst der Bildschirm, dann die Sicht — wie in echt: Der Aufbau räumt das
    // Netz ab, und eine Sicht aus dem ersten Zeichnen wäre daraus verschwunden.
    const ansicht = render(<Bildschirm startTisch="t1" onBack={() => {}} />);
    tische.t1 = tisch(send, bahn, anfang, mit);
    ansicht.rerender(<Bildschirm startTisch="t1" onBack={() => {}} />);
    await warte(500);
    expect(send).toHaveBeenCalledTimes(sofort);
    if (sofort > 0) expect(send.mock.calls[0]![0]).toMatchObject({ art: 'ergebnis', schlaege: [5, 4], jeLoch: [[5, 4]] });
    const zeichne = async (): Promise<void> => {
      ansicht.rerender(<Bildschirm startTisch="t1" onBack={() => {}} />);
      await warte(0);
    };
    const zeige = async (teil: object = {}, status = 'open', rahmen: Rahmen = {}): Promise<void> => {
      tische.t1 = tisch(send, bahn, teil, status, rahmen);
      await zeichne();
    };
    const leitung = async (status: string, rahmen: Rahmen = {}): Promise<void> => {
      const { view } = tische.t1 as { view: unknown };
      tische.t1 = { ...(tisch(send, bahn, {}, status, rahmen) as object), view };
      await zeichne();
    };
    return { send, zeige, leitung };
  }

  it('Meldung verloren: nach dem Wiederverbinden geht mit der neuen Sicht dieselbe noch einmal hinaus', async () => {
    const { send, zeige } = await beginne();
    await zeige({}, 'reconnecting');
    await warte(20_000);
    // Ohne Leitung nichts: Jedes `send` risse den nächsten Verbindungsversuch vor.
    expect(send).toHaveBeenCalledTimes(1);
    await zeige();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });

  it('ohne neue Sicht höchstens alle paar Sekunden, und nicht je Sicht', async () => {
    const { send, zeige } = await beginne();
    for (let i = 0; i < 5; i += 1) await zeige();
    expect(send).toHaveBeenCalledTimes(1);
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['die eigene Meldung in der Sicht steht', { meldungen: { 0: MELDUNG } }],
    ['der Ausgang steht', { ausgang: { schlaege: [5, 4], strittig: false } }],
    ['der eigene Sitz als ausgestiegen gilt', { ausstiege: [{ sitz: 0, abZug: 0 }] }],
  ])('hört auf, sobald %s', async (_was, teil) => {
    const { send, zeige } = await beginne();
    // Die Meldung eines anderen zählt nicht als die eigene.
    await zeige({ meldungen: { 1: MELDUNG } });
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await zeige(teil);
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('hört auf, wenn die Partie ohne Ausgang geschlossen ist', async () => {
    const { send, zeige } = await beginne();
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await zeige({}, 'open', { finished: true });
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it.each(['finished', 'abandoned'])('hört auf, wenn nur noch der Tisch „%s" sagt und die Sicht alt ist', async (tischStatus) => {
    const { send, leitung } = await beginne();
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    await leitung('open', { tischStatus });
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('wartet nach dem Wiederverbinden auf eine frische Sicht', async () => {
    const { send, zeige, leitung } = await beginne({}, 'reconnecting');
    await warte(20_000);
    await leitung('open');
    await warte(NACHMELDE_MS * 2);
    expect(send).toHaveBeenCalledTimes(1);
    await zeige();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });

  it('nach vier Sekunden wieder da: Die Warteschlange hat gerade erst gesendet', async () => {
    const { send, zeige, leitung } = await beginne({}, 'reconnecting');
    await warte(4_000);
    await leitung('open');
    await zeige();
    expect(send).toHaveBeenCalledTimes(1);
    await warte(NACHMELDE_MS - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await warte(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('eine Abweisung beendet das Nachmelden nicht', async () => {
    const { send, zeige, leitung } = await beginne();
    // Mit `!`: Reichte der Bildschirm keinen Rückruf herein, prüfte die Probe sonst nichts.
    act(() => weiseAb!('error.actionRejected'));
    await leitung('connecting');
    await zeige();
    await warte(NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
  });

  describe('widerspricht keinem anderen Menschen', () => {
    const zug = (sitz: number, takt: number, nr = 0): object => ({ sitz, takt, nr, rx: 0, ry: -1, kraft: 0.5 });
    const ZU_ZWEIT = { botSitze: [], zuege: [zug(0, 10), zug(1, 12)] };

    const EIN_SCHLAG_MEHR = { ...ZU_ZWEIT, zuege: [...ZU_ZWEIT.zuege, zug(1, 30, 1)] };

    it('erste Meldung, Leitung offen und gleiche Züge: geht sofort und genau einmal hinaus', async () => {
      const { send } = await beginne(ZU_ZWEIT);
      await warte(NACHMELDE_MS - 1_000);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('erste Meldung ohne Leitung: geht nicht hinaus, wenn der Server einen fremden Schlag mehr kennt', async () => {
      const { send, zeige } = await beginne(ZU_ZWEIT, 'reconnecting', 0);
      await zeige(EIN_SCHLAG_MEHR);
      await warte(NACHMELDE_MS * 5);
      expect(document.querySelector('[data-golf-abschluss], .gf-rangliste')).not.toBeNull();
      expect(send).not.toHaveBeenCalled();
    });

    it('erste Meldung, Leitung schon offen, aber die Antwort auf join fehlt noch: wartet die Sicht ab', async () => {
      await stelle('spiel');
      const { send, zeige, leitung } = await beginne(ZU_ZWEIT, 'reconnecting', 0);
      await stelle('fertig');
      await leitung('open');
      await warte(500);
      expect(document.querySelector('[data-golf-abschluss], .gf-rangliste')).not.toBeNull();
      expect(send).not.toHaveBeenCalled();
      await zeige(EIN_SCHLAG_MEHR);
      await warte(NACHMELDE_MS * 5);
      expect(send).not.toHaveBeenCalled();
    });

    it('gleiche Zugliste: meldet nach, auch wenn die Sicht nur den Zuwachs trägt', async () => {
      const { send, zeige } = await beginne(ZU_ZWEIT);
      await zeige({ ...ZU_ZWEIT, abIndex: 2, zuege: [] });
      await warte(NACHMELDE_MS);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['ein fremder Schlag mehr', EIN_SCHLAG_MEHR],
      ['ein fremder Schlag mehr, als Zuwachs', { ...ZU_ZWEIT, abIndex: 2, zuege: [zug(1, 30, 1)] }],
      ['ein eigener Schlag fehlt beim Server', { ...ZU_ZWEIT, zuege: [zug(1, 12)] }],
      [
        'gegangen, aber vorher etwas anderes gemeldet',
        { ...ZU_ZWEIT, meldungen: { 1: MELDUNG }, ausstiege: [{ sitz: 1, abZug: 2 }] },
      ],
    ])('%s: meldet nicht nach', async (_was, teil) => {
      const { send, zeige } = await beginne(ZU_ZWEIT);
      await warte(NACHMELDE_MS);
      expect(send).toHaveBeenCalledTimes(2);
      await zeige(teil);
      await warte(NACHMELDE_MS * 5);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('zu dritt zählt auch ein Ausstieg, den das Ergebnis nicht kennt', async () => {
      const zuDritt = { ...ZU_ZWEIT, sitze: 3 };
      const { send, zeige } = await beginne(zuDritt);
      await warte(NACHMELDE_MS);
      expect(send).toHaveBeenCalledTimes(2);
      await zeige({ ...zuDritt, ausstiege: [{ sitz: 2, abZug: 2 }] });
      await warte(NACHMELDE_MS * 5);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['allein gegen Bots', { zuege: [zug(0, 10)] }, { zuege: [] }],
      ['der andere ist ohne Meldung gegangen', ZU_ZWEIT, { ...ZU_ZWEIT, ausstiege: [{ sitz: 1, abZug: 2 }] }],
    ])('%s: meldet trotz anderer Liste nach', async (_was, anfang, teil) => {
      const { send, zeige } = await beginne(anfang);
      await zeige(teil);
      await warte(NACHMELDE_MS);
      expect(send).toHaveBeenCalledTimes(2);
    });
  });

  describe('Zurück, bevor die Partie fertig ist', () => {
    const endtafel = (): Element | null => document.querySelector('[data-golf-abschluss], .gf-rangliste');

    async function tippeZurueck(abschnitt: Abschnitt): Promise<{ send: ReturnType<typeof vi.fn>; onBack: ReturnType<typeof vi.fn> }> {
      await stelle(abschnitt);
      const send = vi.fn();
      const onBack = vi.fn();
      const ansicht = render(<Bildschirm startTisch="t1" onBack={onBack} />);
      tische.t1 = tisch(send, bahn);
      ansicht.rerender(<Bildschirm startTisch="t1" onBack={onBack} />);
      await warte(500);
      expect(send).not.toHaveBeenCalled();
      expect(endtafel()).toBeNull();
      fireEvent.click(document.querySelector('.gf-zurueck-tisch, [aria-label="Zurück am Tisch"]')!);
      await warte(0);
      return { send, onBack };
    }

    it('in der Pause nach dem letzten Loch: melden und Endtafel zeigen statt aufgeben', async () => {
      const { send, onBack } = await tippeZurueck('pause');
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0]![0]).toMatchObject({ art: 'ergebnis', schlaege: [5, 4], jeLoch: [[5, 4]] });
      expect(endtafel()).not.toBeNull();
      expect(leaveTable).not.toHaveBeenCalled();
      expect(onBack).not.toHaveBeenCalled();

      // Der nächste Tipp, auf der Endtafel, wartet auf die Bestätigung; noch einer geht
      // in jedem Fall hinaus — sonst käme man nie mehr von ihr weg.
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(0);
      expect(leaveTable).not.toHaveBeenCalled();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(0);
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('mitten im Loch: aufgeben und gehen wie bisher', async () => {
      const { send, onBack } = await tippeZurueck('spiel');
      expect(send.mock.calls).toEqual([[{ art: 'aufgabe' }]]);
      expect(leaveTable).toHaveBeenCalledWith('t1');
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(endtafel()).toBeNull();
    });
  });

  describe('Endtafel verlassen', () => {
    /** Steht auf der Endtafel, die Meldung ist draußen und unbestätigt. */
    async function endtafel(status = 'open'): Promise<{
      send: ReturnType<typeof vi.fn>;
      onBack: ReturnType<typeof vi.fn>;
      reconnect: ReturnType<typeof vi.fn>;
      zeige: (teil?: object, status?: string, rahmen?: Rahmen) => Promise<void>;
      /** Nur die Leitung wechselt; die Sicht bleibt dasselbe Objekt. */
      leitung: (status: string) => Promise<void>;
      unmount: () => void;
    }> {
      const send = vi.fn();
      const onBack = vi.fn();
      const reconnect = vi.fn();
      const ansicht = render(<Bildschirm startTisch="t1" onBack={onBack} />);
      const zeige = async (teil: object = {}, mit = 'open', rahmen: Rahmen = {}): Promise<void> => {
        tische.t1 = { ...(tisch(send, bahn, teil, mit, rahmen) as object), reconnect };
        ansicht.rerender(<Bildschirm startTisch="t1" onBack={onBack} />);
        await warte(0);
      };
      const leitung = async (mit: string): Promise<void> => {
        tische.t1 = { ...(tische.t1 as object), status: mit };
        ansicht.rerender(<Bildschirm startTisch="t1" onBack={onBack} />);
        await warte(0);
      };
      await zeige({}, status);
      await warte(100);
      expect(send).toHaveBeenCalledTimes(1);
      return { send, onBack, reconnect, zeige, leitung, unmount: ansicht.unmount };
    }

    it.each([
      ['die Sicht die Meldung bestätigt', { meldungen: { 0: MELDUNG } }, {}],
      ['der Ausgang steht', { ausgang: { schlaege: [5, 4], strittig: false } }, {}],
      ['der Tisch geschlossen ist', {}, { tischStatus: 'abandoned' }],
    ])('geht erst, wenn %s', async (_was, teil, rahmen) => {
      const { onBack, zeige } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(200);
      await zeige();
      expect(leaveTable).not.toHaveBeenCalled();
      expect(onBack).not.toHaveBeenCalled();
      await zeige(teil, 'open', rahmen);
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
      // Die Frist von vorhin feuert nicht nach.
      await warte(ABGANG_MS * 2);
      expect(leaveTable).toHaveBeenCalledTimes(1);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it.each(['open', 'reconnecting'])('ohne Bestätigung nach der Frist trotzdem (Leitung „%s")', async (status) => {
      const { onBack } = await endtafel(status);
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(ABGANG_MS - 1);
      expect(leaveTable).not.toHaveBeenCalled();
      await warte(1);
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('der zweite Tipp geht sofort, ein dritter tut nichts mehr', async () => {
      const { onBack } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(200);
      expect(leaveTable).not.toHaveBeenCalled();
      tippeEndtafel('golf.ergebnis.zurueck');
      expect(leaveTable).toHaveBeenCalledTimes(1);
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(ABGANG_MS * 2);
      expect(leaveTable).toHaveBeenCalledTimes(1);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('Meldung schon bestätigt: geht sofort und verbindet nicht neu', async () => {
      // Die Gegenprobe zuerst: Unbestätigt hält derselbe Tipp.
      const vorher = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(200);
      expect(leaveTable).not.toHaveBeenCalled();
      vorher.unmount();
      tische = {};
      leaveTable.mockClear();

      const { onBack, reconnect, zeige } = await endtafel();
      await zeige({ meldungen: { 0: MELDUNG } });
      tippeEndtafel('golf.ergebnis.zurueck');
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
      await warte(ABGANG_MS * 2);
      expect(reconnect).not.toHaveBeenCalled();
    });

    it('tote Leitung, die als offen gilt: verbindet einmal neu und meldet mit der frischen Sicht sofort nach', async () => {
      const { send, onBack, reconnect, zeige } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(500);
      // Eine gesunde Leitung bekommt erst Zeit zu antworten.
      expect(reconnect).not.toHaveBeenCalled();
      await warte(500);
      expect(reconnect).toHaveBeenCalledTimes(1);
      await zeige({}, 'connecting');
      await zeige();
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
      expect(leaveTable).not.toHaveBeenCalled();
      await zeige({ meldungen: { 0: MELDUNG } });
      expect(leaveTable).toHaveBeenCalledTimes(1);
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(reconnect).toHaveBeenCalledTimes(1);
    });

    it('ohne offene Leitung: lässt den laufenden Aufbau in Ruhe, geht er auf, wird nie neu verbunden', async () => {
      const { onBack, reconnect, zeige } = await endtafel('reconnecting');
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(1_900);
      expect(reconnect).not.toHaveBeenCalled();
      await zeige();
      await warte(ABGANG_MS - 1_901);
      expect(reconnect).not.toHaveBeenCalled();
      expect(leaveTable).not.toHaveBeenCalled();
      await warte(1);
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('ohne offene Leitung: bleibt sie zu, verbindet er nach zwei Sekunden genau einmal neu', async () => {
      const { onBack, reconnect } = await endtafel('reconnecting');
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(1_900);
      expect(reconnect).not.toHaveBeenCalled();
      await warte(200);
      expect(reconnect).toHaveBeenCalledTimes(1);
      await warte(ABGANG_MS - 2_100);
      expect(reconnect).toHaveBeenCalledTimes(1);
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('reißt die offene Leitung nach dem Tipp ab, bekommt auch dieser Aufbau seine Zeit', async () => {
      const { reconnect, zeige } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(500);
      await zeige({}, 'reconnecting');
      await warte(2_000);
      expect(reconnect).not.toHaveBeenCalled();
      await warte(1_000);
      expect(reconnect).toHaveBeenCalledTimes(1);
    });

    // 2500 ms: erst nach dem harten Neuverbinden, das den Abstand nicht löschen darf.
    it.each([500, 2_500])('Meldung noch in der Warteschlange, Leitung nach %i ms offen: keine zweite hinterher', async (ms) => {
      const { send, zeige } = await endtafel('reconnecting');
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(ms);
      await zeige();
      await warte(Math.min(NACHMELDE_MS, ABGANG_MS - ms) - 1);
      expect(leaveTable).not.toHaveBeenCalled();
      expect(send).toHaveBeenCalledTimes(1);
    });

    it('Leitung reißt nach dem Leeren der Warteschlange wieder ab: geht mit der frischen Sicht sofort noch einmal hinaus', async () => {
      const { send, zeige, leitung } = await endtafel('reconnecting');
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(2_400);
      await leitung('open');
      await warte(100);
      await leitung('reconnecting');
      await warte(800);
      expect(send).toHaveBeenCalledTimes(1);
      await zeige();
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
      expect(leaveTable).not.toHaveBeenCalled();
    });

    it('Abweisung während des Wartens: meldet nicht ohne Abstand nach', async () => {
      const { send, zeige, leitung } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(200);
      // So sieht das `reconnect` nach einer Abweisung aus (`Golfnetz.abgewiesen`).
      await leitung('connecting');
      await warte(200);
      await zeige();
      expect(send).toHaveBeenCalledTimes(1);
    });

    // `useTable` verwirft nach 6000 ms. Die Meldung ist beim Tipp 3,4 s alt, beim Öffnen 6,2 s.
    it('Meldung in der Warteschlange verfallen: geht mit der frischen Sicht sofort noch einmal hinaus', async () => {
      const { send, zeige } = await endtafel('reconnecting');
      await warte(3_300);
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(2_800);
      expect(send).toHaveBeenCalledTimes(1);
      await zeige();
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
      expect(leaveTable).not.toHaveBeenCalled();
    });

    it('Meldung auf offener Leitung verloren, Tipp erst nach dem Abriss: geht mit der frischen Sicht sofort noch einmal hinaus', async () => {
      const { send, reconnect, zeige } = await endtafel();
      await zeige({}, 'reconnecting');
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(1_500);
      expect(send).toHaveBeenCalledTimes(1);
      await zeige();
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
      expect(reconnect).not.toHaveBeenCalled();
    });

    it('Bildschirm mitten im Warten abgebaut: räumt den Platz, schaltet aber nichts mehr um', async () => {
      const { send, onBack, unmount } = await endtafel();
      tippeEndtafel('golf.ergebnis.zurueck');
      await warte(200);
      expect(leaveTable).not.toHaveBeenCalled();
      unmount();
      expect(leaveTable.mock.calls).toEqual([['t1']]);
      await warte(ABGANG_MS * 2);
      expect(leaveTable).toHaveBeenCalledTimes(1);
      expect(onBack).not.toHaveBeenCalled();
      expect(send).toHaveBeenCalledTimes(1);
    });
  });

  it('verlassen: danach geht nichts mehr hinaus', async () => {
    const send = vi.fn();
    tische.t1 = tisch(send, bahn);
    const ansicht = render(<Bildschirm startTisch="t1" onBack={() => {}} />);
    await warte(500 + NACHMELDE_MS);
    expect(send).toHaveBeenCalledTimes(2);
    ansicht.unmount();
    await warte(NACHMELDE_MS * 5);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('GolfNeu: Tischwechsel über „Noch einmal"', () => {
  const bahn = 'neu-eisberg-1-eisscholle';

  /** Gegen Bots bis auf die Endtafel von t1; die Meldung ist unbestätigt. */
  async function bisZurEndtafel(alt: (a: unknown) => void, neu: (a: unknown) => void): Promise<{ zeige: (teil: object) => Promise<void> }> {
    createTable.mockResolvedValueOnce({ id: 't1' }).mockResolvedValueOnce({ id: 't2' });
    const ansicht = render(<GolfNeu onBack={() => {}} />);
    await warte(0);
    fireEvent.click(ansicht.getByRole('button', { name: 'Gegen Bots' }));
    fireEvent.click(ansicht.getByRole('button', { name: 'Los' }));
    await warte(0);
    // Erst der Tisch, dann seine Sicht — wie in echt: Der Tischwechsel räumt
    // den Abschluss ab, auch einen, der im selben Zeichnen schon da wäre.
    tische.t1 = tisch(alt, bahn);
    ansicht.rerender(<GolfNeu onBack={() => {}} />);
    await warte(0);
    // Der neue Tisch läuft, seine Partie ist nicht zu Ende (unbekannte Bahn: kein Kern).
    tische.t2 = tisch(neu, 'gibt-es-nicht');
    return {
      zeige: async (teil) => {
        tische.t1 = tisch(alt, bahn, teil);
        ansicht.rerender(<GolfNeu onBack={() => {}} />);
        await warte(0);
      },
    };
  }

  it.each(['Bestätigung', 'Frist', 'zweiter Tipp'])('wartet, dann genau ein neuer Tisch (%s)', async (womit) => {
    const { zeige } = await bisZurEndtafel(vi.fn(), vi.fn());
    tippeEndtafel('golf.neu.abschluss.nochmal');
    await warte(200);
    expect(leaveTable).not.toHaveBeenCalled();
    expect(createTable).toHaveBeenCalledTimes(1);
    if (womit === 'Bestätigung') await zeige({ meldungen: { 0: MELDUNG } });
    else if (womit === 'Frist') await warte(ABGANG_MS);
    else tippeEndtafel('golf.neu.abschluss.nochmal');
    await warte(ABGANG_MS * 2);
    expect(leaveTable.mock.calls).toEqual([['t1']]);
    expect(createTable).toHaveBeenCalledTimes(2);
  });

  it('zwei Tipps vor dem nächsten Zeichnen: trotzdem nur ein neuer Tisch', async () => {
    const { zeige } = await bisZurEndtafel(vi.fn(), vi.fn());
    await zeige({ meldungen: { 0: MELDUNG } });
    const knopf = screen.getByRole('button', { name: 'Noch einmal' });
    act(() => {
      knopf.click();
      knopf.click();
    });
    await warte(ABGANG_MS * 2);
    expect(leaveTable).toHaveBeenCalledTimes(1);
    expect(createTable).toHaveBeenCalledTimes(2);
  });

  it('umentschieden: erst „Noch einmal", dann Zurück — kein neuer Tisch', async () => {
    const { zeige } = await bisZurEndtafel(vi.fn(), vi.fn());
    tippeEndtafel('golf.neu.abschluss.nochmal');
    tippeEndtafel('golf.ergebnis.zurueck');
    await warte(200);
    expect(leaveTable).not.toHaveBeenCalled();
    await zeige({ meldungen: { 0: MELDUNG } });
    await warte(ABGANG_MS * 2);
    expect(leaveTable).toHaveBeenCalledTimes(1);
    expect(createTable).toHaveBeenCalledTimes(1);
  });

  it('an den neuen Tisch geht nichts vom alten', async () => {
    const alt = vi.fn();
    const neu = vi.fn();
    await bisZurEndtafel(alt, neu);
    await warte(NACHMELDE_MS);
    expect(alt).toHaveBeenCalledTimes(2);

    tippeEndtafel('golf.neu.abschluss.nochmal');
    tippeEndtafel('golf.neu.abschluss.nochmal');
    await warte(0);
    await warte(NACHMELDE_MS * 5);
    expect(createTable).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[data-golf-bahnen-fehlen]')).not.toBeNull();
    expect(alt).toHaveBeenCalledTimes(2);
    expect(neu).not.toHaveBeenCalled();
  });
});

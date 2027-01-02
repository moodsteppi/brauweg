import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sicht, WurfEintrag } from '@brauweg/game-kegeln/partie';
import { bogen } from '@brauweg/game-kegeln/wertung';
import type { BuehneProps } from '../minispiele/kegeln/Buehne';
import type { ZielenProps } from '../minispiele/kegeln/Zielen';

/*
 * Am Tisch zu acht stehen nach dem eigenen Zug vierzehn Würfe an, und die
 * eigene Zugzeit läuft, während sie noch gezeigt werden. Die Bühne holt auf,
 * und darunter steht, wie lange man noch hat.
 */
const { netz, buehne, send } = vi.hoisted(() => ({
  netz: { stand: null as unknown, beiSicht: undefined as ((n: unknown) => void) | undefined },
  buehne: { props: null as BuehneProps | null },
  send: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    eigeneBestleistungen: () => Promise.resolve([]),
    tischMitCode: () => Promise.resolve({ table: { joinCode: null } }),
    leaveTable: () => Promise.resolve({ ok: true }),
  },
  ApiError: class extends Error {},
}));
vi.mock('../useTable', () => ({
  useTable: (_tisch: string, _spiel: string, _beiTakt: unknown, beiSicht: (n: unknown) => void) => {
    netz.beiSicht = beiSicht;
    return netz.stand;
  },
}));
vi.mock('../minispiele/kegeln/Buehne', () => ({
  Buehne(props: BuehneProps) {
    buehne.props = props;
    const { onBereit } = props;
    useEffect(() => onBereit?.(), []);
    return null;
  },
}));
vi.mock('../minispiele/kegeln/Zielen', () => {
  const VORGABE = { x: 0, richtung: 0, kraft: 560, drall: 0 };
  return {
    VORGABE,
    Zielen: ({ aktiv, onWerfen }: ZielenProps) => <button disabled={!aktiv} onClick={() => onWerfen(VORGABE)}>Wurf</button>,
  };
});

import { setzeSprachwahl } from '../i18n';
// Schon hier geladen: Der Tisch holt die Ansicht nach, und die Probe soll nicht darauf warten.
import '../minispiele/kegeln/Spielansicht';
import { Kegeln } from './Kegeln';

const SITZE = 8;
function eintrag(nr: number, sitz: number, rest: Partial<WurfEintrag> = {}): WurfEintrag {
  return { nr, sitz, eingabe: { x: 0, richtung: 0, kraft: 560, drall: 0 }, vorher: 0x3ff, gefallen: 0, frisch: true, ...rest };
}
/** Sieben Mitspieler mit je zwei Würfen. */
const dieAnderen = (ab: number): WurfEintrag[] =>
  Array.from({ length: 14 }, (_, i) => eintrag(ab + i, 1 + Math.floor(i / 2), { bot: true }));

function stand(protokoll: readonly WurfEintrag[], amZug: number | null, rest: Partial<Sicht> = {}): { view: { view: Sicht } } {
  const sicht: Sicht = {
    meinSitz: 0, sitze: SITZE, regeln: { durchgaenge: 5 }, amZug, stehend: 0x3ff,
    boegen: Array.from({ length: rest.sitze ?? SITZE }, () => bogen([], 5)),
    protokoll, abIndex: 0, wurfNr: protokoll.length, verlassen: [], fertig: false, rangliste: [], frisch: true,
    ...rest,
  };
  return {
    // 90 Sekunden Zugzeit; die ersten zehn lief noch der eigene Wurf davor.
    view: { seat: 0, view: sicht, finished: false, turnDeadline: Date.now() + 80_000 },
    table: {
      status: 'running',
      seats: Array.from({ length: sicht.sitze }, (_, seat) => ({ seat, accountId: seat === 0 ? 'ich' : null, displayName: `Sitz ${seat}`, isBot: seat > 0, avatarUrl: null })),
    },
    connected: true, error: null, send, reconnect: () => {},
  } as { view: { view: Sicht } };
}

async function oeffne(): Promise<void> {
  netz.stand = stand([], 0);
  render(<Kegeln startTisch="t1" onBack={() => {}} />);
  await screen.findByRole('button', { name: 'Wurf' }, { timeout: 5_000 });
}
function zeige(protokoll: readonly WurfEintrag[], amZug: number | null, rest: Partial<Sicht> = {}): void {
  const neu = stand(protokoll, amZug, rest);
  act(() => {
    netz.stand = neu;
    netz.beiSicht?.(neu.view);
  });
}
/** Der Wurf auf der Bühne ist zu Ende. */
function beende(): void {
  const { wurf, onWurfEnde } = buehne.props!;
  act(() => onWurfEnde(wurf!.id, 0));
}

describe('Kegeln online: viele Würfe der anderen', () => {
  beforeEach(() => {
    buehne.props = null;
    send.mockClear();
    setzeSprachwahl('de');
  });
  afterEach(() => {
    cleanup();
    setzeSprachwahl('de');
  });

  it('spielt sie im Schnelllauf nach und lässt nur die letzten zwei in Ruhe laufen', async () => {
    await oeffne();
    zeige(dieAnderen(1), 0);
    const eilig: boolean[] = [];
    for (let i = 0; i < 14; i++) {
      eilig.push(buehne.props!.eilig === true);
      beende();
    }
    expect(eilig).toEqual([...Array.from({ length: 12 }, () => true), false, false]);
    expect(buehne.props!.wurf).toBeNull();
    expect(screen.getByRole('button', { name: 'Wurf' })).toBeEnabled();
  });

  it('zeigt den eigenen Wurf in normalem Tempo, auch wenn sich dahinter schon welche stauen', async () => {
    await oeffne();
    fireEvent.click(screen.getByRole('button', { name: 'Wurf' }));
    const { anfrage } = send.mock.calls[0]![0] as { anfrage: string };
    zeige([eintrag(1, 0, { anfrage }), ...dieAnderen(2)], 0);
    expect(buehne.props!.wurf).not.toBeNull();
    expect(buehne.props!.eilig).toBe(false);
    expect(screen.queryByText(/^Gleich bist du dran/)).toBeNull();
    beende();
    expect(buehne.props!.wurf).not.toBeNull();
    expect(buehne.props!.eilig).toBe(true);
  });

  it.each([
    ['de', /^Gleich bist du dran: noch \d+ Sekunden$/],
    ['en', /^You're up next: \d+ seconds left$/],
  ] as const)('nennt die eigene Restzeit, solange noch andere zu sehen sind (%s)', async (sprache, satz) => {
    setzeSprachwahl(sprache);
    await oeffne();
    zeige(dieAnderen(1), 0);
    expect(screen.getByText(satz)).toBeInTheDocument();
    // Die Medaille im Kopf gehört dem, der gerade wirft.
    expect(document.querySelector('.kg-uhr')).toBeNull();
    for (let i = 0; i < 14; i++) beende();
    expect(screen.queryByText(satz)).toBeNull();
    expect(document.querySelector('.kg-uhr')).not.toBeNull();
  });

  it('sagt nichts davon, wenn danach jemand anderes am Zug ist', async () => {
    await oeffne();
    zeige(dieAnderen(1).slice(0, 4), 3);
    expect(buehne.props!.wurf).not.toBeNull();
    expect(screen.queryByText(/^Gleich bist du dran/)).toBeNull();
  });

  it('nennt die Restzeit auch, während der eigene Wurf aus der Vertretung zu sehen ist', async () => {
    await oeffne();
    zeige([eintrag(1, 0, { bot: true }), ...dieAnderen(2)], 0);
    expect(buehne.props!.wurf).not.toBeNull();
    expect(screen.getByText(/^Gleich bist du dran/)).toBeInTheDocument();
  });

  it('bietet das Vorspulen nur an, wenn Tippen etwas ändert', async () => {
    await oeffne();
    zeige(dieAnderen(1), 0);
    expect(screen.queryByText('Tippen zum Vorspulen')).toBeNull();
    for (let i = 0; i < 12; i++) beende();
    expect(screen.getByText('Tippen zum Vorspulen')).toBeInTheDocument();
    fireEvent.pointerDown(document.querySelector('.kg-halle')!);
    expect(buehne.props!.eilig).toBe(true);
    expect(screen.queryByText('Tippen zum Vorspulen')).toBeNull();
    // Der nächste Wurf läuft wieder normal und lässt sich wieder vorspulen.
    beende();
    expect(buehne.props!.eilig).toBe(false);
    expect(screen.getByText('Tippen zum Vorspulen')).toBeInTheDocument();
  });

  it('nimmt die Ansage weg, sobald der nächste Wurf läuft', async () => {
    await oeffne();
    zeige(dieAnderen(1), 0);
    act(() => buehne.props!.onAnsage?.({ text: 'Alle neune!', art: 'strike' }));
    expect(screen.getByText('Alle neune!')).toBeInTheDocument();
    beende();
    expect(buehne.props!.wurf).not.toBeNull();
    expect(screen.queryByText('Alle neune!')).toBeNull();
  });

  it('zeigt nach langer Abwesenheit nur die letzten zwei Würfe, damit man selbst noch werfen kann', async () => {
    await oeffne();
    zeige([...dieAnderen(1), eintrag(15, 0, { bot: true }), eintrag(16, 0, { bot: true }), ...dieAnderen(17)], 0);
    expect(buehne.props!.eilig).toBe(false);
    beende();
    beende();
    expect(buehne.props!.wurf).toBeNull();
    expect(screen.getByRole('button', { name: 'Wurf' })).toBeEnabled();
  });

  it('wartet mit dem ersten Wurf auf die Sicht, die zum Protokoll gehört', async () => {
    await oeffne();
    const wuerfe = dieAnderen(1).slice(0, 2);
    // Die Nachricht ist da, aber der Tisch zeichnet noch einmal mit der alten Sicht.
    act(() => netz.beiSicht?.(stand(wuerfe, 0).view));
    expect(buehne.props!.wurf).toBeNull();
    zeige(wuerfe, 0);
    beende();
    beende();
    expect(buehne.props!.wurf).toBeNull();
    expect(screen.getByRole('button', { name: 'Wurf' })).toBeEnabled();
  });

  // Zu viert am Tisch drei andere mit je drei Würfen, beim Zuschauen vier.
  it.each<[number, number, number | null]>([[9, 9, 0], [30, 2, 0], [12, 12, null]])('zeigt nach dem Ende von %i verpassten Würfen noch %i, dann den Endstand (Sitz %s)', async (verpasst, gezeigt, meinSitz) => {
    await oeffne();
    const wuerfe = Array.from({ length: verpasst }, (_, i) => eintrag(i + 1, 1 + (Math.floor(i / 3) % 3), { bot: true }));
    zeige(wuerfe, null, { meinSitz, sitze: 4, fertig: true });
    for (let i = 0; i < gezeigt; i++) {
      expect(screen.queryByRole('heading', { name: 'Spiel vorbei' })).toBeNull();
      beende();
    }
    expect(buehne.props!.wurf).toBeNull();
    expect(screen.getByRole('heading', { name: 'Spiel vorbei' })).toBeInTheDocument();
  });
});

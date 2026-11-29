import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Der Tisch bestimmt den Bildschirm (neu/filter.ts, `bahnsatzDesTisches`).
 *
 * Der Fehler, um den es geht: Wer ohne Schalter `?golf=neu` über Einladung
 * oder Code an einen Tisch von „Golf neu" kam, landete im alten Golf — vor
 * dem Start ein Wartesaal mit alten Kursen, danach „Neue Bahnen – bitte neu
 * laden", und Neuladen half nicht. Jetzt meldet das alte Golf einen solchen
 * Tisch (`onAnderesGolf`), App.tsx öffnet ihn im neuen. Spiegelbildlich
 * reicht das neue Golf einen alten Tisch zurück.
 *
 * Eine eigene Datei: Die Prüfungen beider Bildschirme (Golf.*.test.tsx,
 * GolfNeu.test.tsx) bleiben unverändert — dort fehlt `onAnderesGolf`, und
 * ohne die Angabe verhält sich jeder Bildschirm wie bisher.
 */

const { tableRules, me, leaveTable, tischMitCode } = vi.hoisted(() => ({
  tableRules: vi.fn(),
  me: vi.fn(),
  leaveTable: vi.fn(),
  tischMitCode: vi.fn(),
}));

vi.mock('../api', () => ({
  api: {
    tableRules,
    me,
    leaveTable,
    tischMitCode,
    createTable: vi.fn(),
    sucheStarten: vi.fn(),
    sucheStand: () => new Promise(() => {}),
    sucheAbbrechen: () => Promise.resolve({ ok: true }),
  },
  spielartenApi: { liste: () => Promise.resolve({ spielarten: [] }) },
}));

let tischStand: unknown = null;
vi.mock('../useTable', () => ({
  useTable: () => tischStand,
}));

// `three` darf in Vitest nicht starten; die Partie kommt hier ohnehin nie so weit.
vi.mock('../minispiele/golf/neu/Buehnenrahmen', () => ({
  default: () => <div data-buehne-attrappe="" />,
}));

import { Golf } from './Golf';
import { GolfNeu } from './GolfNeu';

const NEUER_KURS = { kurs: 'burghof', bahnsatz: 'neu', modus: 'fun', variante: 'burghof' };
const ALTER_KURS = { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' };

const SITZE = [
  { seat: 0, displayName: 'Gastgeberin', accountId: 'konto-0', isBot: false, avatarUrl: null, farbe: null },
  { seat: 1, displayName: 'Ich', accountId: 'konto-1', isBot: false, avatarUrl: null, farbe: null },
];

function stand(sicht: unknown = null, status = 'waiting'): unknown {
  return {
    view: sicht === null ? null : { view: sicht, seat: 1 },
    party: null,
    table: { seats: SITZE, status, rounds: 6, regelstand: 'r1' },
    status: 'open',
    send: () => {},
    sendTakt: () => {},
    reconnect: () => {},
    startNow: () => {},
    setSeatColor: () => {},
    setRules: () => {},
  };
}

/** Eine laufende Partie, wie das Modul sie schickt. */
function sicht(bahnsatz: 'alt' | 'neu', bahnen: string[]): unknown {
  return {
    saat: 1,
    sitze: 2,
    loecher: bahnen.length,
    bahnen,
    botSitze: [],
    zuege: [],
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang: null,
    taktMs: 50,
    vorlauf: 4,
    botStufe: 'standard',
    bahnsatz,
  };
}

async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });
}

beforeEach(() => {
  for (const f of [tableRules, me, leaveTable, tischMitCode]) f.mockReset();
  me.mockResolvedValue({ id: 'konto-1', displayName: 'Ich' });
  leaveTable.mockResolvedValue({ ok: true });
  tischMitCode.mockResolvedValue({ table: { id: 't', gameId: 'golf', status: 'waiting', joinCode: 'ABC123' } });
  tischStand = stand();
  localStorage.clear();
});

describe('Altes Golf an einem neuen Tisch', () => {
  it('reicht einen eingeladenen, noch wartenden Tisch an Golf neu weiter — ohne alten Wartesaal', async () => {
    tableRules.mockResolvedValue({ config: NEUER_KURS });
    const anderes = vi.fn();
    render(<Golf startTisch="tisch-neu" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).toHaveBeenCalledWith('tisch-neu');
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(0);
  });

  it('reicht eine laufende Partie weiter, statt „Neue Bahnen – bitte neu laden" zu zeigen', async () => {
    // Der Regelsatz kommt gar nicht erst an: Die Sicht allein entscheidet.
    tableRules.mockReturnValue(new Promise(() => {}));
    tischStand = stand(sicht('neu', ['neu-burghof-1-burgtor']), 'running');
    const anderes = vi.fn();
    render(<Golf startTisch="tisch-neu" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).toHaveBeenCalledWith('tisch-neu');
    expect(document.querySelector('[data-golf-bahnen-fehlen]')).toBeNull();
  });

  it('bleibt an einem alten Tisch, wo es ist', async () => {
    tableRules.mockResolvedValue({ config: ALTER_KURS });
    const anderes = vi.fn();
    render(<Golf startTisch="tisch-alt" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(2);
  });

  it('wartet, solange der Regelsatz nicht da ist — und zeigt so lange den gewohnten Wartesaal', async () => {
    tableRules.mockReturnValue(new Promise(() => {}));
    const anderes = vi.fn();
    render(<Golf startTisch="tisch-x" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(2);
  });

  it('ändert ohne `onAnderesGolf` nichts', async () => {
    tableRules.mockResolvedValue({ config: NEUER_KURS });
    render(<Golf startTisch="tisch-neu" onBack={() => {}} />);
    await durchatmen();
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(2);
  });
});

describe('Golf neu an einem alten Tisch (Spiegelbild)', () => {
  it('reicht einen alten, noch wartenden Tisch ans alte Golf zurück', async () => {
    tableRules.mockResolvedValue({ config: ALTER_KURS });
    const anderes = vi.fn();
    render(<GolfNeu startTisch="tisch-alt" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).toHaveBeenCalledWith('tisch-alt');
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(0);
  });

  it('reicht eine laufende alte Partie zurück', async () => {
    tableRules.mockReturnValue(new Promise(() => {}));
    tischStand = stand(sicht('alt', ['wiese-1']), 'running');
    const anderes = vi.fn();
    render(<GolfNeu startTisch="tisch-alt" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).toHaveBeenCalledWith('tisch-alt');
  });

  it('behält einen neuen Tisch', async () => {
    tableRules.mockResolvedValue({ config: NEUER_KURS });
    const anderes = vi.fn();
    render(<GolfNeu startTisch="tisch-neu" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-golf-sitz]').length).toBe(2);
  });

  it('schickt nichts zurück, solange der Regelsatz fehlt', async () => {
    tableRules.mockReturnValue(new Promise(() => {}));
    const anderes = vi.fn();
    render(<GolfNeu startTisch="tisch-x" onBack={() => {}} onAnderesGolf={anderes} />);
    await durchatmen();
    expect(anderes).not.toHaveBeenCalled();
  });
});

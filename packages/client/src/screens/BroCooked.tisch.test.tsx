import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * BroCooked am Tisch: was zwischen Bildschirm und Leitung schiefging.
 *
 * Der Kern und die Brücke sind echt, gestellt sind nur die Leitung (`useTable`)
 * und die Uhr. Jede Nachricht des Servers ist hier, wie im Betrieb, ein neues
 * Objekt: Genau daran hing, dass der Koch bei jeder Nachricht stehen blieb.
 */

const { leaveTable, leitung } = vi.hoisted(() => ({
  leaveTable: vi.fn(),
  leitung: { jetzt: null as unknown, gesehen: null as unknown },
}));

vi.mock('../api', () => ({ api: { leaveTable } }));
vi.mock('../useTable', () => ({
  useTable: (id: string | null, _spiel: unknown, _takt: unknown, beiSicht?: (m: unknown) => void) => {
    if (id === null) return { view: null, party: null, table: null, error: null, status: 'closed', send: () => {} };
    const stand = leitung.jetzt as { view: unknown };
    // Wie im Betrieb: Jede Sicht geht einmal und sofort an den Bildschirm.
    if (stand.view !== leitung.gesehen) {
      leitung.gesehen = stand.view;
      beiSicht?.(stand.view);
    }
    return stand;
  },
}));

import { t } from '../i18n';
import { Gleichschritt } from '../minispiele/brocooked/gleichschritt';
import { KUECHEN } from '../minispiele/brocooked/kuechen';
import { NACHLAUF_TAKTE, NACHMELDE_MS } from '../minispiele/brocooked/netz';
import type { BroCookedAktion, BroCookedSicht } from '../minispiele/brocooked/sicht';
import { BroCooked } from './BroCooked';

const TAKT_MS = 50;
const nichts = (): void => undefined;
const gesendet: BroCookedAktion[] = [];
let sicht: BroCookedSicht;

/** Eine neue Nachricht vom Server; was nicht genannt ist, bleibt. */
function stelle(
  teile: Partial<BroCookedSicht> = {},
  status = 'open',
  { sitz = 0, tisch = 'running' }: { sitz?: number | null; tisch?: string } = {},
): void {
  sicht = { ...sicht, ...teile };
  leitung.jetzt = {
    view: { seat: sitz, view: sicht, finished: false, leftSeats: [], botSeats: [], legalActions: [], currentActor: null },
    party: null,
    table: { seats: [], status: tisch },
    error: null,
    status,
    send: (a: BroCookedAktion) => void gesendet.push(a),
    reconnect: nichts,
  };
}

const bild = (): React.JSX.Element => <BroCooked startTisch="tisch-1" onBack={nichts} />;
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, writable: true, value: nichts });
  leaveTable.mockReset().mockResolvedValue({ ok: true });
  gesendet.length = 0;
  sicht = {
    saat: 4711,
    sitze: 2,
    runden: 1,
    kuechen: ['wiese'],
    rundeTakte: 2400,
    botSitze: [],
    botStufe: 'standard',
    eingaben: [],
    abIndex: 0,
    ausstiege: [],
    meldungen: {},
    ausgang: null,
    taktMs: TAKT_MS,
    vorlauf: 0,
  };
  stelle();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('BroCooked am Tisch: Steuerung', () => {
  function richtungen(): number[][] {
    return gesendet.flatMap((a) =>
      a.art === 'eingabe' && a.eingabe.art === 'richtung' ? [[a.eingabe.dx, a.eingabe.dy]] : [],
    );
  }

  it('hält die gedrückte Taste, wenn eine Nachricht vom Server kommt', () => {
    const { rerender } = render(bild());
    vor(500);
    fireEvent.keyDown(window, { code: 'KeyD' });
    expect(richtungen()).toEqual([[1, 0]]);

    stelle({ eingaben: [{ sitz: 1, takt: 9, nr: 1, art: 'richtung', dx: 0, dy: 1 }] });
    rerender(bild());
    vor(1_000);
    expect(richtungen()).toEqual([[1, 0]]);

    fireEvent.keyUp(window, { code: 'KeyD' });
    expect(richtungen()).toEqual([[1, 0], [0, 0]]);
  });

  it('reicht eine im Vorlauf gehaltene Taste nach, sobald gekocht wird', () => {
    stelle({ vorlauf: 20 });
    render(bild());
    vor(200);
    fireEvent.keyDown(window, { code: 'KeyD' });
    vor(600);
    expect(richtungen()).toEqual([[1, 0]]);
    vor(700);
    expect(richtungen()).toEqual([[1, 0], [1, 0]]);
    // Jetzt weiß es der Koch, und es bleibt dabei.
    vor(2_000);
    expect(richtungen()).toHaveLength(2);
  });

  it('hält den Koch nicht an, wenn ein zweites Gerät desselben Kontos ihn lenkt', () => {
    const { rerender } = render(bild());
    vor(500);
    stelle({ eingaben: [{ sitz: 0, takt: 9, nr: 1, art: 'richtung', dx: 1, dy: 0 }] });
    rerender(bild());
    vor(2_000);
    expect(richtungen()).toEqual([]);

    fireEvent.keyDown(window, { code: 'KeyS' });
    fireEvent.keyUp(window, { code: 'KeyS' });
    expect(richtungen()).toEqual([[0, 1], [0, 0]]);
  });

  it('hält nach dem Neuladen den Koch an, der noch läuft', () => {
    stelle({ eingaben: [{ sitz: 0, takt: 5, nr: 4, art: 'richtung', dx: 1, dy: 0 }] });
    render(bild());
    vor(2_000);
    expect(richtungen()).toEqual([[0, 0]]);
  });

  it('lässt beim Gehen los, was noch gehalten wird', () => {
    render(bild());
    vor(500);
    fireEvent.keyDown(window, { code: 'KeyD' });
    vor(500);
    fireEvent.click(screen.getByRole('button', { name: t('brocooked.ui.kuecheVerlassen') }));
    expect(leaveTable).toHaveBeenCalledTimes(1);
    expect(richtungen()).toEqual([[1, 0], [0, 0]]);
  });

  it('bremst den gezogenen Daumen, aber nicht das Loslassen', () => {
    const { container } = render(bild());
    vor(500);
    const stick = container.querySelector<HTMLElement>('[class*="stick"]')!;
    fireEvent.pointerDown(stick, { pointerId: 1, clientX: 200, clientY: 200 });
    // Eine Umdrehung in einer knappen Sekunde, mit jedem Bild eine neue Stelle.
    for (let grad = 0; grad < 360; grad += 6) {
      const w = (grad * Math.PI) / 180;
      fireEvent.pointerMove(stick, { pointerId: 1, clientX: 200 + 60 * Math.cos(w), clientY: 200 + 60 * Math.sin(w) });
      vor(16);
    }
    expect(richtungen().length).toBeGreaterThan(3);
    expect(richtungen().length).toBeLessThanOrEqual(8);

    fireEvent.pointerUp(stick, { pointerId: 1 });
    expect(richtungen().at(-1)).toEqual([0, 0]);
  });
});

describe('BroCooked am Tisch: Ende', () => {
  /** Eine Runde zu 30 Takten; danach wartet das Gerät noch auf die Eingaben der anderen. */
  const GEKOCHT_MS = 30 * TAKT_MS;
  const REIF_MS = GEKOCHT_MS + NACHLAUF_TAKTE * TAKT_MS;

  const meldungen = () => gesendet.flatMap((a) => (a.art === 'ergebnis' ? [a.meldung] : []));
  const feierabend = (): boolean => screen.queryAllByText(t('brocooked.ui.feierabend')).length > 0;
  const gehen = (): HTMLElement => screen.getByRole('button', { name: t('brocooked.ui.kuecheVerlassen') });

  const zahlIn = (wo: string): string | null | undefined => document.querySelector(`${wo} strong`)?.textContent;
  const gemerkt = (): unknown => JSON.parse(localStorage.getItem('brocooked.sterne') ?? '{}')[KUECHEN[0].id];

  /** In dreißig Takten wird kein Teller fertig: Die Küche bekommt ihre Punkte geschenkt. */
  function schenke(punkte: number): void {
    const echt = Gleichschritt.prototype.stand;
    vi.spyOn(Gleichschritt.prototype, 'stand').mockImplementation(function (this: Gleichschritt) {
      const l = echt.call(this);
      if (!l.fertig) l.kueche.punkte = punkte;
      return l;
    });
  }

  beforeEach(() => stelle({ rundeTakte: 30 }));

  it('zählt die letzte Runde im Nachlauf nicht doppelt und sagt, worauf er wartet', () => {
    schenke(40);
    render(bild());
    vor(GEKOCHT_MS + 500);
    expect(zahlIn('[class*="punkte"]')).toBe('40');
    expect(screen.getByText(t('brocooked.ui.ergebnisKommt'))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(t('brocooked.ui.pause')))).toBeNull();
    vor(REIF_MS - GEKOCHT_MS);
    expect(zahlIn('.bc-endpunkte')).toBe('40');
  });

  it('zeigt und merkt den Ausgang, sobald er feststeht, auch wenn er schlechter ist', () => {
    localStorage.setItem('brocooked.sterne', JSON.stringify({ [KUECHEN[0].id]: 1 }));
    schenke(100_000);
    const { rerender } = render(bild());
    vor(REIF_MS + 200);
    expect(zahlIn('.bc-endpunkte')).toBe('100000');
    expect(gemerkt()).toBe(3);

    const meldung = meldungen()[0];
    for (const [sterne, bleibt] of [[2, 2], [0, 1]]) {
      stelle({ meldungen: { 0: meldung, 1: meldung }, ausgang: { punkte: 77, sterne: [sterne], strittig: false } });
      rerender(bild());
      expect(zahlIn('.bc-endpunkte')).toBe('77');
      expect(gemerkt()).toBe(bleibt);
    }
  });

  it('lässt Sterne stehen, die inzwischen ein zweiter Tab gesammelt hat', () => {
    const { rerender } = render(bild());
    vor(REIF_MS + 200);
    expect(gemerkt()).toBe(0);
    const [erste, zweite] = KUECHEN;
    localStorage.setItem('brocooked.sterne', JSON.stringify({ [erste.id]: 3, [zweite.id]: 2 }));

    const meldung = meldungen()[0];
    // Beim Zurückkommen schickt der Server dieselbe Sicht noch einmal.
    for (let i = 0; i < 2; i += 1) {
      stelle({ meldungen: { 0: meldung, 1: meldung }, ausgang: { punkte: 77, sterne: [1], strittig: false } });
      rerender(bild());
      expect(zahlIn('.bc-endpunkte')).toBe('77');
      expect(JSON.parse(localStorage.getItem('brocooked.sterne')!)).toEqual({ [erste.id]: 3, [zweite.id]: 2 });
    }
  });

  it('merkt sich beim Zuschauen keine Sterne', () => {
    schenke(100_000);
    stelle({}, 'open', { sitz: null });
    render(bild());
    vor(REIF_MS + 200);
    expect(feierabend()).toBe(true);
    expect(gemerkt()).toBeUndefined();
  });

  it('sagt auch im Feierabend, dass das Gehen noch auf das Ergebnis wartet', () => {
    render(bild());
    vor(REIF_MS + 200);
    fireEvent.click(screen.getAllByRole('button', { name: t('brocooked.ui.zurueckInsMenue') }).at(-1)!);
    expect(leaveTable).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: t('brocooked.ui.ergebnisGeht') }));
    expect(leaveTable).toHaveBeenCalledTimes(1);
  });

  it('meldet nichts mehr nach, wenn der Tisch zu ist', () => {
    const { rerender } = render(bild());
    vor(REIF_MS + 200);
    expect(meldungen()).toHaveLength(1);
    stelle({}, 'open', { tisch: 'finished' });
    rerender(bild());
    vor(3 * NACHMELDE_MS);
    expect(meldungen()).toHaveLength(1);
    fireEvent.click(screen.getAllByRole('button', { name: t('brocooked.ui.zurueckInsMenue') }).at(-1)!);
    expect(leaveTable).toHaveBeenCalledTimes(1);
  });

  it('zeigt den Feierabend erst nach dem Nachlauf und meldet dann', () => {
    render(bild());
    vor(REIF_MS - 200);
    expect(feierabend()).toBe(false);
    expect(meldungen()).toHaveLength(0);
    vor(400);
    expect(feierabend()).toBe(true);
    expect(meldungen()).toHaveLength(1);
  });

  it('meldet hinter dem Feierabend nach, bis der Server das Ergebnis hat', () => {
    const { rerender } = render(bild());
    vor(REIF_MS + 200);
    vor(NACHMELDE_MS + 250);
    expect(meldungen()).toHaveLength(2);
    stelle({ meldungen: { 0: meldungen()[0] } });
    rerender(bild());
    vor(3 * NACHMELDE_MS);
    expect(meldungen()).toHaveLength(2);
  });

  it('rechnet mit, was nach dem Feierabend noch ankommt', () => {
    const { rerender } = render(bild());
    vor(REIF_MS + 200);
    stelle({ eingaben: [{ sitz: 1, takt: 20, nr: 1, art: 'richtung', dx: 1, dy: 0 }] });
    rerender(bild());
    vor(600);
    expect(meldungen()).toHaveLength(2);
    expect(meldungen()[1].pruef).not.toBe(meldungen()[0].pruef);
  });

  it('lässt beim Gehen erst das Ergebnis durch', () => {
    const { rerender } = render(bild());
    vor(GEKOCHT_MS + 500);
    fireEvent.click(gehen());
    expect(screen.getByRole('button', { name: t('brocooked.ui.ergebnisGeht') })).toBeInTheDocument();
    vor(REIF_MS - GEKOCHT_MS);
    expect(meldungen()).toHaveLength(1);
    expect(leaveTable).not.toHaveBeenCalled();

    stelle({ meldungen: { 0: meldungen()[0] } });
    rerender(bild());
    vor(300);
    expect(leaveTable.mock.calls).toEqual([['tisch-1']]);
  });

  it('wartet beim Gehen höchstens fünf Sekunden', () => {
    render(bild());
    vor(GEKOCHT_MS + 500);
    fireEvent.click(gehen());
    vor(4_700);
    expect(leaveTable).not.toHaveBeenCalled();
    vor(600);
    expect(leaveTable).toHaveBeenCalledTimes(1);
  });

  it('geht beim zweiten Tipp sofort', () => {
    render(bild());
    vor(GEKOCHT_MS + 500);
    const knopf = gehen();
    fireEvent.click(knopf);
    expect(leaveTable).not.toHaveBeenCalled();
    fireEvent.click(knopf);
    expect(leaveTable).toHaveBeenCalledTimes(1);
  });

  it('geht mitten in der Partie und ohne Leitung sofort', () => {
    render(bild());
    vor(GEKOCHT_MS - 500);
    fireEvent.click(gehen());
    expect(leaveTable).toHaveBeenCalledTimes(1);
    cleanup();

    stelle({}, 'reconnecting');
    render(bild());
    vor(GEKOCHT_MS + 500);
    fireEvent.click(gehen());
    expect(leaveTable).toHaveBeenCalledTimes(2);
  });
});

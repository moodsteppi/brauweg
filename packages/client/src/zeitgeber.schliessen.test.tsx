import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Nach dem Schließen läuft kein Zeitgeber weiter (25.12.2026).
 *
 * Ein `window.setTimeout`, dessen Kennung niemand behält, feuert auch dann, wenn der Bildschirm längst zu ist: Der Ton
 * kommt hinterher, und in der CI starb ein Lauf an „window is not defined". Je Fall hier: auslösen, sehen, DASS eine
 * Uhr läuft (sonst prüfte die Probe nichts), schließen, null offene Uhren.
 */
const { spiele } = vi.hoisted(() => ({ spiele: vi.fn() }));
vi.mock('./klang', async (echt) => ({ ...(await echt<typeof import('./klang')>()), spiele }));

const gruppe = vi.hoisted(() => ({ art: 'probe' as string, abruf: null as unknown }));
vi.mock('./startseite/echteGruppe', async (echt) => ({
  ...(await echt<typeof import('./startseite/echteGruppe')>()),
  useEchteGruppe: () => ({ art: gruppe.art, abruf: gruppe.abruf, neu: () => undefined, setze: () => undefined }),
}));

import { api, type KistenFund } from './api';
import { KistenOeffnung } from './kisten/KistenOeffnung';
import { useManufaktur } from './manufaktur/useManufaktur';
import { Brosiedler } from './minispiele/brosiedler/Brosiedler';
import { neuesSpiel, speichern } from './minispiele/brosiedler/kern';
import { ladePlatz, speichere } from './minispiele/brosiedler/oberflaeche/speicher';
import { SammlungSeite } from './minispiele/mememory/SammlungSeite';
import { probeKonto } from './screens/probe-konto';
import { GolfGruppe } from './startseite/GolfGruppe';
import { KistenRegal } from './startseite/KistenRegal';
import { StartGruppe } from './startseite/StartGruppe';
import { TruhenOeffnung } from './TruhenOeffnung';

const nichts = (): void => undefined;
const nie = (): Promise<never> => new Promise(() => undefined);
const vor = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
async function durchatmen(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  // Vor den falschen Uhren: jsdom meldet Speicheränderungen selbst per setTimeout(0), das zählte sonst mit.
  localStorage.clear();
  // Nur die Zeitgeber: Reacts eigener Planer (setImmediate/MessageChannel) zählte sonst mit.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  spiele.mockClear();
  gruppe.art = 'probe';
  gruppe.abruf = null;
  vi.stubGlobal('fetch', vi.fn(nie));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const fund: KistenFund = {
  kisteId: 'k1',
  art: 'gold',
  quelle: 'sieg',
  inhalt: { muenzen: 60, edelsteine: 0, teile: [], joker: [], boosts: [], tischware: null, skin: null, uebrigeTeile: 0 },
  extraEdelsteine: 0,
  fertig: [],
  stand: { coins: 100, gems: 5, broJetons: 0 },
};

describe('Truhe und Kiste: der Aufschlag klingt nicht nach dem Schließen', () => {
  const faelle: [string, () => React.JSX.Element][] = [
    ['TruhenOeffnung', () => <TruhenOeffnung grad="gold" muenzen={60} onFertig={nichts} />],
    ['KistenOeffnung', () => <KistenOeffnung fund={fund} onFertig={nichts} />],
  ];
  const landet = (): void => void fireEvent.playing(document.querySelector('.truhe-film-landen')!);

  it.each(faelle)('%s', (_name, bild) => {
    const { unmount } = render(bild());
    // jsdom meldet jeden Fokuswechsel per setTimeout(0) — ablaufen lassen, sonst zählt es mit.
    vor(0);
    const vorher = vi.getTimerCount();
    landet();
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(spiele).not.toHaveBeenCalledWith('truhe', 0.55);
  });

  it.each(faelle)('%s: auch im StrictMode klingt der Aufschlag genau einmal, nach 330 ms', (_name, bild) => {
    render(<StrictMode>{bild()}</StrictMode>);
    landet();
    // Der Film meldet nach einem Stocken ein zweites Mal „läuft".
    landet();
    vor(329);
    expect(spiele).not.toHaveBeenCalled();
    vor(1);
    expect(spiele.mock.calls).toEqual([['truhe', 0.55]]);
  });
});

describe('KistenRegal: die Fehlermeldung', () => {
  const regal = [{ id: 'c', art: 'gold', platz: 2, zustand: 'fertig', fertigAb: null, restMs: 0, abkuerzenPreis: 0 }, null, null, null];
  async function offen(): Promise<{ unmount: () => void; kiste: () => void }> {
    vi.spyOn(api, 'kisten').mockResolvedValue({ regal } as never);
    vi.spyOn(api, 'kisteOeffnen').mockRejectedValue(new Error('weg'));
    const { unmount } = render(<KistenRegal gems={0} onGuthaben={nichts} />);
    await durchatmen();
    return { unmount, kiste: () => void fireEvent.click(screen.getByRole('button', { name: /Goldkiste, fertig/ })) };
  }

  it('nach dem Schließen läuft keine Uhr weiter', async () => {
    const { unmount, kiste } = await offen();
    const vorher = vi.getTimerCount();
    kiste();
    await durchatmen();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('eine Antwort erst nach dem Schließen startet keine neue', async () => {
    const { unmount, kiste } = await offen();
    kiste();
    unmount();
    await durchatmen();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ein zweiter Fehler steht wieder die vollen 3,5 s', async () => {
    const { kiste } = await offen();
    kiste();
    await durchatmen();
    vor(3000);
    kiste();
    await durchatmen();
    vor(1000);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    vor(2500);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Startseite', () => {
  it('GolfGruppe: wer beim Wischen zurückgeht, wählt danach keinen Kurs mehr', () => {
    const onKurs = vi.fn();
    const ich = { id: 'ich', name: 'Pippin', figur: 'basis' as const, fuehrt: true };
    // `kurs` passt absichtlich zu keiner Karte: Sonst wäre die mittlere schon gewählt und die Uhr täte nie etwas.
    const { container, unmount } = render(<GolfGruppe gruppe={[ich]} kurs="keiner" onKurs={onKurs} onZurueck={nichts} onLos={nichts} />);
    const vorher = vi.getTimerCount();
    fireEvent.scroll(container.querySelector('.gg-kurse')!);
    fireEvent.scroll(container.querySelector('.gg-kurse')!);
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(500);
    expect(onKurs).not.toHaveBeenCalled();
  });

  it('StartGruppe: eine Meldung, die erst nach dem Schließen entsteht, startet keine Uhr', async () => {
    gruppe.art = 'echt';
    gruppe.abruf = {
      gruppe: {
        id: 'g1', code: 'ABCD', fuehrt: 'k1', ich: 'k1',
        mitglieder: [
          { id: 'k1', name: 'Eisvogel', bereit: true, online: true, emote: null, skin: null },
          { id: 'k2', name: 'Tom', bereit: true, online: true, emote: null, skin: null },
        ],
        modus: { spiel: 'doppelkopf', art: null, auffuellen: 'online' }, tisch: null, suche: null,
      },
      einladungen: [{ id: 'e1', von: { id: 'f1', name: 'Mia', skin: null }, groesse: 2, modus: 'doppelkopf' }], freunde: [], clan: null,
    };
    let lehneAb: (e: unknown) => void = nichts;
    const { gruppeApi } = await import('./api');
    vi.spyOn(gruppeApi, 'annehmen').mockReturnValue(new Promise((_, nein) => (lehneAb = nein)));
    const { unmount } = render(<StartGruppe me={probeKonto({ displayName: 'Eisvogel' })} onPick={nichts} onHeute={nichts} onBelohnungen={nichts} onShop={nichts} />);
    await durchatmen();
    fireEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(gruppeApi.annehmen).toHaveBeenCalled();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    lehneAb(new Error('Gruppe weg'));
    await durchatmen();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Brosiedler: der Ladeschirm', () => {
  const kopf = { name: 'Mia', takt: 0, gespeichert: 0, bewohner: 0, stufe: 0, saat: 7 };

  it('Fortsetzen und gleich schließen: nichts läuft weiter, der Spielstand bleibt unberührt', () => {
    speichere(0, speichern(neuesSpiel({ saat: 7, bots: 0 } as never)), kopf);
    vi.advanceTimersByTime(0);
    const vorher = JSON.stringify(ladePlatz(0));
    const { unmount } = render(<Brosiedler />);
    const uhren = vi.getTimerCount();
    fireEvent.click(screen.getByRole('button', { name: /Fortsetzen/ }));
    expect(vi.getTimerCount()).toBe(uhren + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(JSON.stringify(ladePlatz(0))).toBe(vorher);
  });

  it('Gründen und gleich schließen: nichts läuft weiter', () => {
    const { unmount } = render(<Brosiedler />);
    fireEvent.click(screen.getAllByRole('button', { name: /Neues Spiel/ })[0]!);
    const uhren = vi.getTimerCount();
    fireEvent.click(screen.getByRole('button', { name: /Siedlung gründen/ }));
    expect(vi.getTimerCount()).toBe(uhren + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Kartenmanufaktur: die Meldung', () => {
  const leitung = { laden: nie, senden: nie };

  it('nach dem Schließen läuft keine Uhr weiter, und eine späte Meldung startet keine', () => {
    const { result, unmount } = renderHook(() => useManufaktur(nichts, leitung));
    const vorher = vi.getTimerCount();
    act(() => result.current.melde(() => 'eins'));
    act(() => result.current.melde(() => 'zwei'));
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    result.current.melde(() => 'spät');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Mememory-Sammlung: der Erklärsatz', () => {
  async function offen(): Promise<{ unmount: () => void; name: HTMLElement }> {
    vi.spyOn(api, 'mememorySammlung').mockResolvedValue({ gesammelt: [], gurt: [], gesperrt: [], zufall: false, hoechstens: 3 } as never);
    const { container, unmount } = render(<SammlungSeite grund={[]} hochgeladen={[]} namen={{}} />);
    await durchatmen();
    vor(1000);
    return { unmount, name: container.querySelector<HTMLElement>('.mm-schalter-name')! };
  }

  it('gedrückt halten und schließen', async () => {
    const { unmount, name } = await offen();
    const vorher = vi.getTimerCount();
    fireEvent.pointerDown(name);
    expect(vi.getTimerCount()).toBe(vorher + 1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('die Klicksperre nach dem Loslassen: schließen lässt nichts offen, zweimal halten verkürzt sie nicht', async () => {
    const { unmount, name } = await offen();
    const halten = (): void => {
      fireEvent.pointerDown(name);
      vor(400);
      fireEvent.pointerUp(name);
    };
    halten();
    halten();
    // 450 ms nach dem ersten Loslassen, aber erst 50 nach dem zweiten.
    vor(50);
    expect(fireEvent.click(name)).toBe(false);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

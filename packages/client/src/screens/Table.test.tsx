import {
  allowedVorbehalte,
  doppelkopf,
  makeRuleSet,
  type RuleSet,
  type VorbehaltKind,
  vorbehaltOffen,
} from '@brauweg/game-doppelkopf';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Der Doppelkopftisch mit echten Partien aus dem Spielmodul. Nur die Leitung
 * zum Server ist nachgestellt.
 */
const leitung = vi.hoisted(() => ({ jetzt: null as unknown, send: vi.fn(), spiele: vi.fn() }));
vi.mock('../useTable', async (original) => ({
  ...(await original<typeof import('../useTable')>()),
  useTable: () => leitung.jetzt,
}));
vi.mock('../klang', async (original) => ({
  ...(await original<typeof import('../klang')>()),
  spiele: leitung.spiele,
}));
vi.mock('../api', async (original) => ({
  ApiError: (await original<typeof import('../api')>()).ApiError,
  api: { shop: () => Promise.resolve({ tischware: [] }) },
}));

import { deckForGame } from '../decks';
import { setzeSprachwahl, t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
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

describe('Kopfzeile am Doppelkopftisch', () => {
  it('nennt bei der Auswertung die gespielte Runde, nicht schon die nächste', () => {
    const erste = ersteRunde(4);
    const stand = (partie: Partie): unknown => {
      const neuer = verbindung(partie, 0, {}) as { view: { view: object } };
      return { ...neuer, view: { ...neuer.view, view: { ...neuer.view.view, nextMultiplier: 2 } } };
    };
    const rundenZahl = (): string | null => document.querySelector('.doko-top-mid strong')!.textContent;
    const bock = (): Element | null => document.querySelector('.doko-badge--bock');

    leitung.jetzt = stand(erste);
    const { rerender } = render(tisch());
    expect(rundenZahl()).toBe(tf('doko.runde', { nummer: 1, gesamt: 8 }));
    expect(bock()).toBeNull();

    leitung.jetzt = stand(doppelkopf.advanceInterlude!(erste));
    rerender(tisch());
    expect(rundenZahl()).toBe(tf('doko.runde', { nummer: 2, gesamt: 8 }));
    expect(bock()).not.toBeNull();
  });
});

/** jsdom kennt matchMedia nicht. */
function bewegung(reduziert: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (q: string) => ({ matches: reduziert, media: q, addEventListener: nichts, removeEventListener: nichts }),
  });
}

beforeEach(() => {
  setzeSprachwahl('de');
  leitung.send.mockReset();
  leitung.spiele.mockReset();
  // Reduzierte Bewegung: kein Austeilen, und die Auswertung kommt ohne den
  // Blick auf die Stichstapel davor.
  bewegung(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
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

/** Die erste Gabe, auf die `passt` zutrifft. */
function gabe(regeln: Partial<RuleSet>, passt: (p: Partie) => boolean): Partie {
  for (let seed = 1; seed <= 20_000; seed++) {
    const partie = neu(4, seed, regeln);
    if (passt(partie)) return partie;
  }
  throw new Error('Keine passende Gabe gefunden');
}
const wer = (partie: Partie, kind: VorbehaltKind): number[] =>
  partie.seats.filter((s) => allowedVorbehalte(partie.current!, s).includes(kind));
/** Alle antworten in dieser Reihenfolge; wer nicht in `sagt` steht, ist gesund. */
function antworten(partie: Partie, reihenfolge: readonly number[], sagt: Record<number, VorbehaltKind>): Partie {
  return reihenfolge.reduce(
    (p, seat) => doppelkopf.act(p, seat, { type: 'vorbehalt', seat, kind: sagt[seat] ?? null }),
    partie,
  );
}

describe('Neue Gabe nach dem Schmeißen', () => {
  it('fragt von vorn und legt die Hand wieder normal', () => {
    const alt = gabe({ schmeiss5Luschen: true, schmeiss7Volle: true }, (p) => wer(p, 'schmeiss').length > 0);
    const werfer = wer(alt, 'schmeiss')[0]!;
    const ich = alt.seats.find((s) => s !== werfer)!;
    const hand = (): string[] => [...document.querySelectorAll('.doko-handcard')].map((k) => k.innerHTML);

    const weiter = zeige(alt, ich);
    fireEvent.click(screen.getByText(t('doko.vb.neinVorbehalt')));
    // Die letzte Kachel ist das fleischlose Solo: Da liegt jede Hand anders.
    fireEvent.click([...document.querySelectorAll('.vb-tile:not(.is-aus)')].at(-1)!);
    expect(screen.getByText(t('doko.vb.soloProbe'))).toBeTruthy();

    // Die Frist läuft ab, bevor bestätigt ist: Ich bin gesund, ein anderer schmeißt.
    const neueGabe = antworten(alt, alt.seats, { [werfer]: 'schmeiss' });
    expect([neueGabe.roundIndex, neueGabe.attempt]).toEqual([alt.roundIndex, 1]);
    weiter(neueGabe);
    expect(screen.queryByText(t('doko.vb.soloProbe'))).toBeNull();
    expect(screen.getByText(t('doko.vb.jaGesund'))).toBeTruthy();

    const nachher = hand();
    cleanup();
    zeige(neueGabe, ich);
    expect(nachher.length).toBeGreaterThan(0);
    expect(nachher).toEqual(hand());
  });
});

describe('Armut am Doppelkopftisch', () => {
  it('fragt im Namen dessen, der die Armut spielt, auch wenn man selbst eine hatte', () => {
    const start = gabe({ armut: true }, (p) => wer(p, 'armut').length > 1);
    const arme = wer(start, 'armut').slice(0, 2);
    // Der Unterlegene antwortet zuerst, sein Vorbehalt steht also vorn in der Liste.
    const spiele = (zuerst: number): Partie =>
      antworten(start, [zuerst, ...start.seats.filter((s) => s !== zuerst)], { [arme[0]!]: 'armut', [arme[1]!]: 'armut' });
    const ich = arme.find((s) => spiele(s).current!.armut!.seat !== s)!;
    let partie = spiele(ich);
    const ansager = partie.current!.armut!.seat;
    while (doppelkopf.currentActor(partie) !== ich) {
      const gefragt = doppelkopf.currentActor(partie)!;
      partie = doppelkopf.act(partie, gefragt, { type: 'armutDecline', seat: gefragt });
    }

    zeige(partie, ich);
    expect(document.querySelector('.doko-sheet--armut p')?.textContent).toBe(
      tf('doko.armut.text', { wer: NAMEN[ansager]! }),
    );
  });

  it.each([true, false])('nennt die zurückgegebenen Trümpfe nur mit der Regel (%s)', (ansagen) => {
    const start = gabe({ armut: true, armutAnnounceReturnedTrumps: ansagen }, (p) => wer(p, 'armut').length > 0);
    let partie = antworten(start, start.seats, { [wer(start, 'armut')[0]!]: 'armut' });
    const partner = doppelkopf.currentActor(partie)!;
    partie = doppelkopf.act(partie, partner, { type: 'armutAccept', seat: partner });
    partie = weiterBis(partie, (p) => p.current?.phase === 'playing');

    const n = partie.current!.armut!.returnedTrumps!;
    zeige(partie, 0);
    const satz = n === 0 ? t('doko.armut.zurueck.keine') : tn('doko.armut.zurueck', n);
    const zeile = document.querySelector('.doko-top-mid .muted')!.textContent!;
    expect(zeile.includes(satz)).toBe(ansagen);
  });
});

describe('Partieende nach einem Ausstieg', () => {
  const auswertung = (): Element | null => document.querySelector('.doko-abrechnung');
  const endstand = (): Element | null => document.querySelector('.doko-standings');
  const weiter = (): boolean => fireEvent.click(screen.getByRole('button', { name: t('doko.weiter') }));
  const schlussklang = (): unknown[] => leitung.spiele.mock.calls.flat().filter((k) => k === 'sieg' || k === 'niederlage');
  /** Man sitzt am Tisch, dann beendet der Server die Partie. */
  const beende = (partie: Partie, lage: Lage): void => zeige(partie, 0)(partie, { ...lage, vorbei: true });

  it('zeigt erst die Auswertung der letzten Runde, dann den Endstand mit Grund', () => {
    beende(ersteRunde(4), { gegangen: [2] });
    expect(auswertung()).not.toBeNull();
    expect(endstand()).toBeNull();

    weiter();
    expect(auswertung()).toBeNull();
    expect(endstand()).not.toBeNull();
    expect(screen.getByText(t('tisch.ende.ausgestiegen'))).toBeTruthy();
    // Eine Runde von acht: Die geplante Zahl wäre gelogen.
    expect(screen.getByText(t('tisch.ende.eineRunde'))).toBeTruthy();
    expect(leitung.send).not.toHaveBeenCalled();
    expect(schlussklang()).toEqual([]);
  });

  it.each(['abrechnung', 'zwischenstand'])('zeigt nach einer verpassten Runde deren Auswertung, auch wenn noch die alte offen war (%s)', (offen) => {
    bewegung(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const erste = ersteRunde(4);
    const zweite = weiterBis(doppelkopf.advanceInterlude!(erste), (p) => p.current?.phase === 'finished');
    const weiterAm = zeige(erste, 0);
    act(() => void vi.advanceTimersByTime(1_500));
    expect(auswertung()).not.toBeNull();
    if (offen === 'zwischenstand') weiter();

    // Die Leitung war weg: Die nächste Sicht ist schon das Ende der zweiten Runde.
    weiterAm(zweite, { vorbei: true, gegangen: [0] });
    expect(endstand()).toBeNull();
    expect(auswertung()).toBeNull();
    act(() => void vi.advanceTimersByTime(1_500));
    expect(auswertung()).not.toBeNull();
    weiter();
    expect(endstand()).not.toBeNull();
    act(() => void vi.advanceTimersByTime(60_000));
    expect(endstand()).not.toBeNull();
  });

  it('zeigt gleich den Endstand, wenn man den Tisch erst nach dem Ende öffnet', () => {
    zeige(ersteRunde(4), 0, { vorbei: true, gegangen: [2] });
    expect(auswertung()).toBeNull();
    expect(endstand()).not.toBeNull();
  });

  it('klingt nicht noch einmal, wenn man den Endstand wieder öffnet', () => {
    const fertig = verbindung(ersteRunde(4), 0, { uebung: true, vorbei: true });
    // Zurück vom Profil: erst ist noch keine Sicht da, dann gleich die letzte.
    leitung.jetzt = { ...(fertig as object), view: null, party: null, table: null };
    const { rerender } = render(tisch());
    leitung.jetzt = fertig;
    rerender(tisch());
    expect(endstand()).not.toBeNull();
    expect(leitung.spiele).not.toHaveBeenCalled();
  });

  it.each([
    ['beim Geben', (): Partie => neu(4, 1)],
    ['im Spiel', (): Partie => weiterBis(neu(4, 1), (p) => p.current?.phase === 'playing')],
  ])('gibt nicht und ruft niemanden mehr, wenn man einen Abbruch %s wieder öffnet', (_, stand) => {
    bewegung(false);
    const partie = stand();
    const fertig = verbindung(partie, doppelkopf.currentActor(partie) ?? 0, { vorbei: true });
    leitung.jetzt = { ...(fertig as object), view: null, party: null, table: null };
    const { rerender } = render(tisch());
    leitung.jetzt = fertig;
    rerender(tisch());
    expect(endstand()).not.toBeNull();
    expect(leitung.spiele).not.toHaveBeenCalled();
  });

  it('blättert die letzte Auswertung nicht von selbst weiter', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    beende(ersteRunde(4), { gegangen: [2] });
    act(() => void vi.advanceTimersByTime(60_000));
    expect(auswertung()).not.toBeNull();
  });

  it('endet mitten in der Runde ohne Auswertung', () => {
    beende(neu(4, 1), { gegangen: [1, 2, 3] });
    expect(auswertung()).toBeNull();
    expect(endstand()).not.toBeNull();
  });

  it('zeigt am Übungstisch die Auswertung und nennt das Ende nicht vorzeitig', () => {
    beende(ersteRunde(4), { uebung: true });
    expect(auswertung()).not.toBeNull();
    expect(schlussklang()).toEqual([]);
    weiter();
    expect(endstand()).not.toBeNull();
    // Die eine Runde ist planmäßig gespielt, also klingt es mit dem Endstand.
    expect(schlussklang()).toEqual(['sieg']);
    expect(screen.queryByText(t('tisch.ende.vorzeitig'))).toBeNull();
  });

  it('spielt nach dem Ende keine vorgemerkte Karte mehr', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const vorher = weiterBis(neu(4, 1), (p) => p.current?.phase === 'playing');
    const dran = doppelkopf.currentActor(vorher)!;
    const karte = doppelkopf.legalActions(vorher, dran).find((a) => a.type === 'playCard')!;
    const nachher = doppelkopf.act(vorher, dran, karte);
    const ich = doppelkopf.currentActor(nachher)!;
    const hand = (): Element[] => [...document.querySelectorAll('.doko-handcard')];

    // Welche Karte darf ich gleich spielen? Die Hand liegt in beiden Ständen gleich.
    zeige(nachher, ich);
    const platz = hand().findIndex((k) => k.getAttribute('aria-disabled') === 'false');
    cleanup();

    const weiterAm = zeige(vorher, ich);
    fireEvent.click(hand()[platz]!);
    expect(hand()[platz]!.getAttribute('aria-pressed')).toBe('true');
    weiterAm(nachher, { vorbei: true, gegangen: [dran] });
    act(() => void vi.advanceTimersByTime(1_000));
    expect(endstand()).not.toBeNull();
    expect(leitung.send).not.toHaveBeenCalled();
  });
});

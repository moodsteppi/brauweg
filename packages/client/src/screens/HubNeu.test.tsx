import { probeTagesmarkt } from './probe-tagesmarkt';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Das neue Hub („Nachtblau & Gold", 26.09.2026), gerendert hinter dem Schalter.
 *
 * Geprüft wird, was beim Umbau sonst still verloren ginge: die Reihenfolge der
 * Reiter mit Start in der Mitte, der Weg über die Spielseite zu „Zum Spiel",
 * dass Weiterspielen an den Tisch führt, dass „Heute" Aufgaben abholen lässt
 * und dass im Shop auch Kartenblätter und Tische zu haben sind.
 *
 * Seit dem Startseiten-Umbau (28.11.2026) heißen drei Einstiege anders: Die
 * Weiterspielen-Karte ist dem großen Pop-up gewichen, Aufgaben und Truhen
 * sind Seitensymbole mit der Zahl im Namen, und statt des Play-Kreises führt
 * das Schild „Zu den Spielen" zur Übersicht. Die Tests prüfen dieselben Wege
 * unter den neuen Namen; das Neue selbst prüft StartAblauf.test.tsx.
 */

const { claimQuest, vote, wegHolen, wegStand, kontoStand } = vi.hoisted(() => {
  // Der Weg ist zustandsbehaftet: Nach dem Holen liefert /api/weg die Stufe
  // als geholt, so wie der Server es täte.
  const wegStand = { geholt: false };
  return {
    // `/api/me` holt der Start frisch, bevor er nach der Runde fragt.
    kontoStand: { me: null as unknown },
    claimQuest: vi.fn(() => Promise.resolve({ ok: true })),
    vote: vi.fn(() => Promise.resolve({ ok: true })),
    wegStand,
    wegHolen: vi.fn((schwelle: number) => {
      wegStand.geholt = true;
      return Promise.resolve({ schwelle, grad: 'gold', coins: 31, gegenstand: 'szene-kaminzimmer', gegenstandNeu: true, stand: 151 });
    }),
  };
});

// Die Öffnung zieht sonst three.js nach; hier zählt nur, dass sie kommt und was sie zeigt.
vi.mock('../TruhenOeffnung', () => ({
  TruhenOeffnung: ({ muenzen, onFertig }: { muenzen: number; onFertig: () => void }) => (
    <button type="button" onClick={onFertig}>
      {muenzen} Münzen aus der Truhe
    </button>
  ),
}));

vi.mock('../api', async () => {
  const echt = await vi.importActual<typeof import('../api')>('../api');
  return {
    ...echt,
    api: {
      ...echt.api,
      tagesmarkt: () => Promise.resolve(probeTagesmarkt()),
      me: () => Promise.resolve(kontoStand.me),
      games: () =>
        Promise.resolve([
          { id: 'skat', nameKey: 'game.skat', availability: 'playable', seatCounts: [3], votes: 0 },
          { id: 'doppelkopf', nameKey: 'game.doppelkopf', availability: 'playable', seatCounts: [4, 5], votes: 0 },
          { id: 'partykiste', nameKey: 'game.partykiste', availability: 'playable', seatCounts: [4, 12], votes: 0 },
          { id: 'schafkopf', nameKey: 'game.schafkopf', availability: 'preview', seatCounts: [4], votes: 7 },
        ]),
      vote,
      ranking: () =>
        Promise.resolve([
          { rank: 1, accountId: 'x', displayName: 'Kiebitz', trophies: 2130, parties: 1, wins: 1, highestCheckpoint: 0 },
          { rank: 64, accountId: 'a1', displayName: 'Robin', trophies: 412, parties: 1, wins: 1, highestCheckpoint: 0 },
        ]),
      quests: () =>
        Promise.resolve({
          tag: '2026-09-26',
          offeneBelohnung: 5,
          aufgaben: [
            { id: 'drei-partien', nameKey: 'quest.drei-partien', hinweisKey: '', ziel: 3, fortschritt: 1, fertig: false, abgeholt: false, belohnung: { waehrung: 'coins', betrag: 15 } },
            { id: 'partie-spielen', nameKey: 'quest.partie-spielen', hinweisKey: '', ziel: 1, fortschritt: 1, fertig: true, abgeholt: false, belohnung: { waehrung: 'coins', betrag: 5 } },
          ],
        }),
      chests: () =>
        Promise.resolve({
          tag: { id: 'tag', art: 'tag', grad: 'holz', von: 1, bis: 3, offen: true, geholt: false, coins: null, abStufe: null, fehltStufen: null },
          stufen: [],
        }),
      claimQuest,
      // Stand 600 (412 + 188): Feuerberg erreicht, noch nicht geholt; 700 zu.
      weg: () =>
        Promise.resolve({
          trophaeen: 600,
          bereit: wegStand.geholt ? 0 : 1,
          stufen: [
            { schwelle: 500, art: 'station', truhe: { grad: 'gold', von: 25, bis: 45 }, muenzen: null, gegenstand: 'szene-kaminzimmer', erreicht: true, geholt: wegStand.geholt, coins: wegStand.geholt ? 31 : null },
            { schwelle: 700, art: 'checkpoint', truhe: null, muenzen: 25, gegenstand: null, erreicht: false, geholt: false, coins: null },
          ],
        }),
      wegHolen,
      shop: () =>
        Promise.resolve({
          paesse: [],
          muenzpakete: [],
          edelsteinpakete: [],
          jetonpakete: [],
          truhen: [],
          kurs: 15,
          regale: [],
          tischware: [
            { id: 'blatt-rubin', art: 'blatt', wert: 'rubin', nameKey: 'deck.rubin', seltenheit: 'episch', preis: { coins: 1200, gems: 80 }, besessen: false },
            { id: 'szene-basar', art: 'szene', wert: 'basar', nameKey: 'szene.basar', seltenheit: 'legendaer', preis: { coins: 900, gems: 60 }, besessen: false },
          ],
        }),
    },
  };
});

import type { Me } from '../api';
import { GameSelect } from './GameSelect';
import { probeKonto } from './probe-konto';

const me: Me = probeKonto({
  stats: [
    { gameId: 'doppelkopf', trophies: 412, parties: 146, wins: 71 },
    { gameId: 'skat', trophies: 188, parties: 64, wins: 29 },
  ],
  bereit: { truhen: 1, aufgaben: 1 },
  activeTable: { tableId: 't1', gameId: 'doppelkopf', status: 'running', paused: false, visibility: 'public', maxRounds: 8, seats: 4 },
});

async function zeige(konto: Me = me, meAntwort: Me | Promise<Me> = konto): Promise<{
  onPick: ReturnType<typeof vi.fn>;
  onResume: ReturnType<typeof vi.fn>;
  onAvatarChange: ReturnType<typeof vi.fn>;
}> {
  const onPick = vi.fn();
  const onResume = vi.fn();
  const onAvatarChange = vi.fn();
  kontoStand.me = meAntwort;
  render(
    <GameSelect
      me={konto}
      onPick={onPick}
      onSolo={vi.fn()}
      onResume={onResume}
      onThemeChange={vi.fn()}
      onAvatarChange={onAvatarChange}
      onShowProfile={vi.fn()}
      onSignOut={vi.fn()}
      onDeleted={vi.fn()}
    />,
  );
  await act(async () => {});
  return { onPick, onResume, onAvatarChange };
}

function reiter(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Bereiche' });
}

/*
 * Die Leiste richtet sich nach der Uhr: Der Cup-Reiter trägt vom 1. bis zum
 * 7.1.2027 den Zusatz „läuft" und verschwindet am 12.01.2027. Mit der echten
 * Uhr wurden deshalb am 24.12.2026 um 0 Uhr (dem damals geplanten Start) zwei
 * Tests auf jedem Zweig rot, ohne dass jemand etwas geändert hatte. Hier
 * steht die Uhr fest.
 */
const TAG_VOR_DEM_CUP = new Date('2026-12-23T12:00:00+01:00');
const WAEHREND_DES_CUPS = new Date('2027-01-04T12:00:00+01:00');

describe('Neues Hub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wegStand.geholt = false;
    // Nur Date: `findBy…` und die Oberfläche brauchen die echten Zeitgeber.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TAG_VOR_DEM_CUP);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('holt auf dem Trophäenweg eine Station ab — Truhe geht auf, danach steht dort „Erhalten"', async () => {
    const { onAvatarChange } = await zeige();
    fireEvent.click(screen.getByRole('button', { name: /^Trophäenweg öffnen/ }));
    await act(async () => {});
    const weg = screen.getByRole('dialog', { name: 'Trophäenweg' });
    expect(within(weg).queryByText('Erhalten')).toBeNull();

    fireEvent.click(within(weg).getByRole('button', { name: 'Feuerberg: Goldtruhe und Tisch „Kaminzimmer“ holen' }));
    await act(async () => {});

    expect(wegHolen).toHaveBeenCalledWith(500);
    // Guthaben und Punkt oben neu laden lassen.
    expect(onAvatarChange).toHaveBeenCalled();
    // Die Truhe öffnet sich im Fundblatt mit dem Wurf des Servers.
    expect(await screen.findByRole('button', { name: '31 Münzen aus der Truhe' })).toBeInTheDocument();
    // Neu geladen: kein Knopf mehr, sondern „Erhalten".
    expect(within(weg).queryByRole('button', { name: /^Feuerberg/ })).toBeNull();
    expect(within(weg).getByText('Erhalten')).toBeInTheDocument();
  });

  it('zeigt am Trophäenweg, dass etwas zu holen ist, und zählt es am Start-Reiter mit', async () => {
    await zeige({ ...me, bereit: { truhen: 1, aufgaben: 1, weg: 2 } });
    expect(screen.getByRole('button', { name: /^Trophäenweg öffnen.*2 Belohnungen bereit\.$/ })).toBeInTheDocument();
    const pokal = screen.getByRole('button', { name: /^Trophäenweg öffnen/ });
    expect(pokal.closest('header')).not.toBeNull();
    expect(pokal.querySelector('.hb-pokal-bereit')).toHaveTextContent('2');
    expect(document.querySelector('.hb-start .hb-weg')).toBeNull();
    expect(within(reiter()).getByRole('button', { name: 'Start, 4 bereit' })).toBeInTheDocument();
  });

  it('ordnet die Reiter Shop · Spiele · Start · Sammlung · Clan, Start aktiv', async () => {
    await zeige();
    const namen = within(reiter())
      .getAllByRole('button')
      .map((b) => b.textContent);
    // Bis zum 11.01.2027 steht der Cup rechts neben Start (screens/Cup.tsx).
    expect(namen).toEqual(['Shop', 'Spiele', 'Start', 'Cup', 'Sammlung', 'Clan']);
    expect(within(reiter()).getByRole('button', { name: /^Start/ })).toHaveAttribute('aria-current', 'page');
  });

  it('lässt den Cup-Reiter weg, wenn der Server den Cup nicht kennt', async () => {
    // Die alte Produktion schickt `cup` in /api/me nicht mit und antwortet auf /api/cup mit 404.
    vi.setSystemTime(WAEHREND_DES_CUPS);
    await zeige({ ...me, cup: undefined });
    const namen = within(reiter())
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(namen).toEqual(['Shop', 'Spiele', 'Start', 'Sammlung', 'Clan']);
  });

  it('trägt am Cup-Reiter den Zusatz „läuft", solange der Cup läuft', async () => {
    vi.setSystemTime(WAEHREND_DES_CUPS);
    await zeige();
    const cup = within(reiter()).getByRole('button', { name: 'Cup, läuft gerade' });
    expect(within(cup).getByText('läuft')).toBeInTheDocument();
  });

  it('zieht beim waagerechten Wischen über den Inhalt den Nachbarreiter herein', async () => {
    // Seit dem 26.10.2026 wird wieder gewischt (docs/APP-ABSTIMMUNG-NAVIGATION.md).
    // Spielreihen behalten ihre eigene Geste — das prüft hub-wischen.test.tsx.
    await zeige();
    const inhalt = document.querySelector<HTMLElement>('.hb-inhalt')!;
    Object.defineProperty(inhalt, 'clientWidth', { value: 390, configurable: true });
    fireEvent.touchStart(inhalt, { touches: [{ clientX: 300, clientY: 400 }] });
    fireEvent.touchMove(inhalt, { touches: [{ clientX: 60, clientY: 405 }] });
    // Beim Ziehen liegt der rechte Nachbar schon neben dem Start, nur noch nicht offen —
    // am festgestellten Tag der Cup, ab dem 05.01.2027 wieder die Sammlung.
    await act(async () => {});
    const plaetze = [...document.querySelectorAll('.hb-reiterplatz')];
    const nachbar = plaetze[3]!;
    expect(nachbar.hasAttribute('inert')).toBe(true);
    expect(nachbar.querySelector('.hb-seite')!.childElementCount).toBeGreaterThan(0);
    fireEvent.touchEnd(inhalt);
    await act(async () => {});
    expect(within(reiter()).getByRole('button', { name: 'Cup' })).toHaveAttribute('aria-current', 'page');
    expect(nachbar.hasAttribute('inert')).toBe(false);
  });

  it('zeigt am Start-Reiter, dass unter „Heute" etwas bereitliegt', async () => {
    await zeige();
    expect(within(reiter()).getByRole('button', { name: 'Start, 2 bereit' })).toBeInTheDocument();
  });

  it('führt mit dem Weiterspielen-Pop-up an den laufenden Tisch', async () => {
    const { onResume } = await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Ja, zurück an den Tisch' }));
    expect(onResume).toHaveBeenCalledWith('doppelkopf', 't1');
  });

  it('öffnet Belohnungen direkt bei den Truhen', async () => {
    await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Belohnungen, 1 bereit' }));
    const titel = await screen.findByRole('heading', { name: /Truhen/ });
    // Warten statt sofort prüfen: Den Fokus setzt ein Effekt in HeuteNeu, und der
    // läuft NACH dem Zeichnen. `findBy…` kann dazwischen zurückkommen (CI, 23.12.2026).
    await waitFor(() => expect(titel).toHaveFocus());
    expect(screen.getByRole('button', { name: /Tagestruhe.*öffnen/ })).toBeInTheDocument();
  });

  it('lässt den Fokus bei den Belohnungen, wenn /api/me erst danach antwortet, und fragt nach dem Schließen', async () => {
    let antworten: (konto: Me) => void = () => {};
    await zeige(me, new Promise<Me>((fertig) => { antworten = fertig; }));
    fireEvent.click(screen.getByRole('button', { name: 'Belohnungen, 1 bereit' }));
    const titel = await screen.findByRole('heading', { name: /Truhen/ });
    await waitFor(() => expect(titel).toHaveFocus());

    await act(async () => antworten(me));
    expect(titel).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Ja, zurück an den Tisch' })).toBeNull();

    // Aufgeschoben, nicht verschluckt.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Ja, zurück an den Tisch' })).toHaveFocus();
  });

  /*
   * Bis zum 27.12.2026 hielt nur das Aufgabenblatt die Frage zurück. Über jedem
   * anderen Spiel oder Blatt ging sie trotzdem auf und riss einen mitten heraus.
   */
  const jaZurueck = (): HTMLElement | null => screen.queryByRole('button', { name: 'Ja, zurück an den Tisch' });

  // Browort ist ein eigenes Bündel; auf einem vollen Rechner dauert das Laden länger als die voreingestellte Sekunde.
  const NACHLADEN = { timeout: 20_000 };

  it('fragt sofort nach dem Tisch, wenn /api/me spät antwortet und nichts offen liegt', async () => {
    let antworten: (konto: Me) => void = () => {};
    await zeige(me, new Promise<Me>((fertig) => { antworten = fertig; }));
    expect(jaZurueck()).toBeNull();
    await act(async () => antworten(me));
    expect(jaZurueck()).toHaveFocus();
  });

  it('reißt nicht aus Browort heraus, wenn /api/me erst danach antwortet, und fragt nach dem Schließen', async () => {
    let antworten: (konto: Me) => void = () => {};
    await zeige(me, new Promise<Me>((fertig) => { antworten = fertig; }));
    fireEvent.click(screen.getByRole('button', { name: /^Browort\./ }));
    const spiel = await screen.findByRole('dialog', { name: 'Browort' }, NACHLADEN);

    await act(async () => antworten(me));
    expect(jaZurueck()).toBeNull();
    expect(spiel).toBeInTheDocument();

    fireEvent.click(within(spiel).getByRole('button', { name: 'Schließen' }));
    expect(jaZurueck()).toHaveFocus();
  });

  it('reißt auch beim Wiedereinblenden der App nicht aus Browort; Escape schließt es beim ersten Druck', async () => {
    await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Nein, später' }));
    fireEvent.click(screen.getByRole('button', { name: /^Browort\./ }));
    await screen.findByRole('dialog', { name: 'Browort' }, NACHLADEN);

    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(jaZurueck()).toBeNull();

    // Lag das Pop-up unsichtbar darüber, schluckte es den ersten Druck.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Browort' })).toBeNull();
    expect(jaZurueck()).toHaveFocus();
  });

  /** Browort offen, danach die App gewechselt: Die Frage nach dem Tisch wartet jetzt dahinter. */
  const browortMitWartenderFrage = async (): Promise<{ schliessen: () => void; onAvatarChange: ReturnType<typeof vi.fn> }> => {
    const { onAvatarChange } = await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Nein, später' }));
    fireEvent.click(screen.getByRole('button', { name: /^Browort\./ }));
    const spiel = await screen.findByRole('dialog', { name: 'Browort' }, NACHLADEN);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    return { schliessen: () => void fireEvent.click(within(spiel).getByRole('button', { name: 'Schließen' })), onAvatarChange };
  };

  it('sieht nach dem Spiel noch einmal nach: Ist die Runde inzwischen vorbei, verschwindet die Frage', async () => {
    const { schliessen, onAvatarChange } = await browortMitWartenderFrage();
    kontoStand.me = { ...me, activeTable: null };
    schliessen();
    await act(async () => {});
    expect(jaZurueck()).toBeNull();
    expect(screen.queryByRole('region', { name: /Deine Runde/ })).toBeNull();
    expect(onAvatarChange).toHaveBeenCalled();
  });

  it('bleibt nach „Nein, später“ weg, auch wenn das erneute Nachsehen erst danach antwortet', async () => {
    const { schliessen } = await browortMitWartenderFrage();
    let antworten: (konto: Me) => void = () => {};
    kontoStand.me = new Promise<Me>((fertig) => { antworten = fertig; });
    schliessen();
    expect(jaZurueck()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nein, später' }));
    await act(async () => antworten(me));
    expect(jaZurueck()).toBeNull();
    expect(screen.getByRole('region', { name: 'Deine Runde: Doppelkopf' })).toBeInTheDocument();
  });

  it('führt vom Spielen-Einstieg zur Übersicht, ohne schon ein Spiel zu starten', async () => {
    const { onPick } = await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Zu den Spielen' }));
    await act(async () => {});
    expect(within(reiter()).getByRole('button', { name: 'Spiele' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Spiele' })).toBeInTheDocument();
    expect(onPick).not.toHaveBeenCalled();
  });

  // Seit dem 28.11.2026 abends führt ein Tipp direkt in den Einstieg (Robin:
  // „möglichst wenig Klicks ins Spiel"); bis dahin kam erst die Spielseite,
  // und „Zum Spiel" führte weiter. Die Übersicht liegt jetzt hinter dem
  // Eckknopf im Einstieg (EinstiegEcke.test.tsx).
  it('öffnet ein Spiel mit einem Tipp direkt in seinem Einstieg', async () => {
    const { onPick } = await zeige();
    fireEvent.click(within(reiter()).getByRole('button', { name: 'Spiele' }));
    await act(async () => {});
    // Doppelkopf vor Skat, obwohl der Server Skat zuerst schickt: die Reihenfolge der Kategorie.
    const karten = screen.getAllByRole('button').filter((b) => /^(Doppelkopf|Skat)/.test(b.textContent ?? ''));
    expect(karten[0]).toHaveTextContent(/^Doppelkopf/);
    fireEvent.click(karten[0]!);
    expect(onPick).toHaveBeenCalledWith('doppelkopf');
    expect(screen.queryByRole('button', { name: 'Zum Spiel' })).toBeNull();
  });

  it('lässt für kommende Spiele abstimmen', async () => {
    await zeige();
    fireEvent.click(within(reiter()).getByRole('button', { name: 'Spiele' }));
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Dafür' }));
    await act(async () => {});
    expect(vote).toHaveBeenCalledWith('schafkopf');
  });

  it('zeigt auch auf der Webseite Lernpfad, Browort und die Solo-Spiele — in einem Abschnitt „Allein"', async () => {
    // Bis zum 23.10.2026 hingen diese Einstiege an `inApp` und fehlten hier
    // (docs/release/ios-web-abgleich.md). Diese Datei laeuft ohne Huelle.
    await zeige();
    // Seit Emils neuer Startseite (Dezember 2026) fuehrt ein gemeinsamer
    // Einstieg zu Spiel und Lernpfad statt eines eigenen Doppelkopf-Knopfs.
    expect(screen.getByRole('button', { name: /^Spiel und Lernpfad wählen\./ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Browort\./ })).toBeInTheDocument();
    fireEvent.click(within(reiter()).getByRole('button', { name: 'Spiele' }));
    await act(async () => {});
    expect(screen.getAllByRole('heading', { name: /^Allein/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Kartenmanufaktur/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Browort/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pro-Subway/ })).toBeInTheDocument();
  });

  it('holt in „Heute" eine fertige Aufgabe ab, Abholbares steht oben', async () => {
    await zeige();
    fireEvent.click(screen.getByRole('button', { name: 'Tagesaufgaben, 1 bereit' }));
    await act(async () => {});
    const blatt = screen.getByRole('dialog', { name: /Heute/ });
    const knopf = within(blatt).getByRole('button', { name: /5 Münzen abholen/ });
    fireEvent.click(knopf);
    await act(async () => {});
    expect(claimQuest).toHaveBeenCalledWith('partie-spielen');
  });

  it('zeigt im persönlichen Shop Sonderangebote und tägliche Geschenke', async () => {
    await zeige();
    fireEvent.click(within(reiter()).getByRole('button', { name: 'Shop' }));
    await act(async () => {});
    // Seit Emils Umbau (Dezember 2026) eine einzige Angebotsseite ohne
    // Reiter, wie in ShopNeu.test.tsx.
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('heading', { name: /^Deine Sonderangebote/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gewöhnliches Angebot aufdecken' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gratis abholen' })).toBeInTheDocument();
  });
});

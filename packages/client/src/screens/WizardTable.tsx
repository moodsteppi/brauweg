import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../api';
import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import { sortByOrder } from '../cardsort';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import { EmoteBlase, EmoteLeiste, ZurufHinweis } from '../tisch/emote';
import { suitName, suitSymbol, t } from '../i18n';
import type {
  Action,
  Card,
  PlayedCard,
  WizardGameView,
  WizardRoundSummary,
  WizardRoundView,
} from '../protocol';
import {
  Avatar,
  HandCard,
  LAYOUTS,
  LetzterStich,
  PartyEnd,
  RegelBlatt,
  Ruecken,
  StichStapel,
  TurnClock,
  Wartebereich,
  istSeitlich,
  partieEnde,
  slotFor,
  type Slot,
} from '../tisch';
import { useTischklang } from '../tisch/klangtisch';
import { DealCeremony, prefersReducedMotion } from '../DealCeremony';
import { useStichLiegen } from '../tisch/stich-liegen';
import { TischFehlerzeile, useTischPause } from '../tisch/tisch-pause';
import { useTable, type TableConnection } from '../useTable';
import { useZeitgeber } from '../zeitgeber';
import { KtEigenesBild, KtFigur, KtPlatz, KtRaum, KtTisch, kartentischNeu } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Figur } from '../startseite/lobby';

const ZOOM_MIN = 0.7;
const ZOOM_MAX = 1.45;
const ZOOM_STEP = 0.15;

/** Wie lange das Rundenblatt stehen bleibt, wenn niemand tippt. */
const ABRECHNUNG_MS = 10_000;

/**
 * Der Zauberer-Tisch.
 *
 * Derselbe Aufbau wie beim Doppelkopf - eigene Hand unten, Mitspieler an den
 * Raendern, Stich in der Mitte -, aber mit dem, was dieses Spiel ausmacht:
 *
 *   - An jedem Sitz steht "Gebot / Stiche". Beides ist oeffentlich, und ohne
 *     diese Zahl ist keine einzige Karte zu beurteilen.
 *   - Die aufgedeckte Trumpfkarte liegt sichtbar am Tisch.
 *   - Nach jeder Runde ein Blatt mit der Abrechnung, dazu eine Punktetafel
 *     ueber alle Runden. Bei bis zu zwanzig Runden ist das kein Beiwerk.
 *
 * Unveraendert gilt: Alle Schaltflaechen entstehen aus `legalActions`, die
 * Kartenreihenfolge kommt als `order` vom Server. Der Client bildet keine
 * Regel nach.
 */
export function WizardTable(props: {
  tableId: string;
  deck: Deck;
  szene: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
}): React.JSX.Element {
  const verbindung = useTable<WizardGameView>(props.tableId, 'wizard');
  return <ZaubererTisch {...props} verbindung={verbindung} />;
}

/**
 * Der Tisch ohne eigene Verbindung: Die Sicht kommt als `verbindung` herein.
 *
 * Getrennt von `WizardTable`, damit der Schaukasten
 * (`proben/zauberer/Schaukasten.tsx`) den ECHTEN Tisch mit erfundenen Sichten
 * zeichnen kann — ohne Server und ohne Anmeldung. Nur so laesst sich der Tisch
 * in jeder Sprache ansehen, ohne eine Partie bis in die Ansage zu spielen.
 */
export function ZaubererTisch({
  tableId,
  deck,
  szene,
  onShowProfile,
  onLeave,
  verbindung,
}: {
  tableId: string;
  deck: Deck;
  szene: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
  verbindung: TableConnection<WizardGameView>;
}): React.JSX.Element {
  const { view, party, table, error, connected, send, emotes, sendEmote, addBot, removeBot, setBotLevel } =
    verbindung;

  /** Welche Zurufe mir gehoeren — dieselbe Frage wie am Doppelkopftisch. */
  const [meineEmotes, setMeineEmotes] = useState<Set<string>>(new Set());
  const [zeigeEmoteHinweis, setZeigeEmoteHinweis] = useState(false);
  useEffect(() => {
    void api
      .shop()
      .then((s) =>
        setMeineEmotes(
          new Set(s.tischware.filter((w) => w.art === 'emote' && w.besessen).map((w) => w.wert)),
        ),
      )
      .catch(() => undefined);
  }, []);

  const [zoom, setZoom] = useState<number>(() => {
    const raw = Number(localStorage.getItem('tischZoom'));
    return raw >= ZOOM_MIN && raw <= ZOOM_MAX ? raw : 1;
  });
  const changeZoom = (delta: number): void => {
    const next = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + delta)) * 100) / 100;
    setZoom(next);
    localStorage.setItem('tischZoom', String(next));
  };

  const [zeigeRegeln, setZeigeRegeln] = useState(false);
  const [zeigeLetzten, setZeigeLetzten] = useState(false);
  const [zeigeTafel, setZeigeTafel] = useState(false);
  const pause = useTischPause(tableId, table);

  /**
   * Genau EINE eigene Karte darf unterwegs sein. Ohne die Sperre schob ein
   * schneller zweiter Tipp eine weitere Karte in denselben Takt: Der Server
   * lehnte sie ab, und sie hing danach unsichtbar in der Hand. Dieselbe Sperre
   * wie am Doppelkopf-Tisch (`flug` + `locked`); der Zauberer hatte sie noch
   * nicht, weil er die Handkarte selbstverwaltet fliegen liess.
   */
  const [flug, setFlugState] = useState<number | null>(null);
  const flugRef = useRef<number | null>(null);
  const handRef = useRef<readonly Card[]>([]);
  useEffect(() => {
    handRef.current = view?.view.round?.hand ?? [];
  });

  /** Vorgemerkte Karte: spielt von selbst, sobald der Sitz am Zug ist. */
  const [vorgemerkt, setVorgemerkt] = useState<number | null>(null);

  /** Stabile Referenz, damit memoisierte Handkarten nicht mitrendern. */
  const toggleVormerken = useCallback((cardId: number) => {
    setVorgemerkt((v) => (v === cardId ? null : cardId));
  }, []);

  const { starte } = useZeitgeber();
  const startPlay = useCallback(
    (cardId: number) => {
      if (flugRef.current !== null) return;
      flugRef.current = cardId;
      setFlugState(cardId);
      setVorgemerkt(null);
      const seat = view?.seat ?? 0;
      // Erst fliegen lassen, dann melden: 170 ms, damit man die Karte fallen
      // sieht. Mit Absicht kein `starte`: Wer in diesen 170 ms den Tisch
      // verlaesst, hat die Karte trotzdem gespielt.
      window.setTimeout(() => send({ type: 'playCard', seat, cardId }), 170);
      // Sicherheitsnetz: Lehnte der Server den Zug doch ab, loest sich die
      // Sperre nach 4 s und die Karte kehrt sichtbar in die Hand zurueck.
      starte('netz', 4000, () => {
        if (flugRef.current === cardId) {
          flugRef.current = null;
          setFlugState(null);
        }
      });
    },
    [send, view?.seat, starte],
  );

  // Sobald die Karte die Hand verlaesst, hat der Server den Zug uebernommen:
  // Sperre loesen. Und eine Vormerkung, deren Karte gar nicht mehr auf der
  // Hand liegt, verfaellt - sonst zeigte die naechste Runde eine Vormerkung
  // auf eine Kartennummer, die inzwischen jemand anderem gehoert.
  const handKey = (view?.view.round?.hand ?? []).map((c) => c.id).join('.');
  useEffect(() => {
    const aufDerHand = (id: number | null): boolean =>
      id !== null && handRef.current.some((c) => c.id === id);
    if (flugRef.current !== null && !aufDerHand(flugRef.current)) {
      flugRef.current = null;
      setFlugState(null);
    }
    setVorgemerkt((v) => (v !== null && !aufDerHand(v) ? null : v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handKey]);

  const ende = partieEnde(
    view,
    view?.view.finished,
    table,
    // `roundIndex` steigt mit jeder abgerechneten Runde, ist hier also ihre Zahl.
    view && { gespielt: view.view.roundIndex, geplant: view.view.totalRounds },
  );

  /**
   * Vormerkung einloesen: Sobald die Karte zulaessig spielbar ist, fliegt sie
   * von selbst. Ist der Sitz am Zug und die Karte NICHT dabei, verfaellt die
   * Vormerkung - beim Zauberer trifft das oefter zu als beim Doppelkopf, denn
   * hier zwingt jede angespielte Farbe zum Bedienen, und ein aufgedeckter
   * Zauberer aendert nichts daran. Nach dem Ende fliegt nichts mehr: Bricht die
   * Partie ab, zeigt die letzte Sicht schon die naechste Runde.
   *
   * Der Effekt haengt am Schluessel, nicht am Sichten-Objekt: Sonst liefe er
   * bei jedem Serverfunk neu.
   */
  const playableKey = (ende.vorbei ? [] : (view?.legalActions ?? []))
    .filter((action) => action.type === 'playCard')
    .map((action) => action.cardId as number)
    .join('.');
  useEffect(() => {
    if (vorgemerkt === null || playableKey === '') return;
    const spielbar = new Set(playableKey.split('.').map(Number));
    if (spielbar.has(vorgemerkt)) startPlay(vorgemerkt);
    else setVorgemerkt(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vorgemerkt, playableKey]);

  // Der volle Stich bleibt eine Sekunde liegen, bevor er abgeraeumt wird. Der
  // Server raeumt sofort; hier wird der letzte Stich kurz weitergezeigt.
  //
  // Nach der LETZTEN Karte einer Runde zeigt die Sicht schon die neue Runde,
  // deren `lastTrick` null ist. Bis zum 04.12.2026 verschwand der letzte Stich
  // deshalb ungesehen - in Runde 1 sah man die Karte des letzten Spielers nie,
  // auch wenn sie der Zauberer war, der einem den Stich nahm. Solange in der
  // neuen Runde noch kein Stich liegt, gilt deshalb der aus der Abrechnung.
  const vorigeRunde = view?.view.history?.[(view?.view.history.length ?? 0) - 1];
  const lastTrickNow = view?.view.round?.lastTrick ?? vorigeRunde?.letzterStich ?? null;
  const lastKey = lastTrickNow ? lastTrickNow.played.map((p) => p.card.id).join('.') : null;
  // Nach dem Liegen gleitet der Stich zum Gewinner — dieselbe Sweep-Phase wie
  // am Doppelkopf-Tisch, damit beide Tische gleich abraeumen.
  const { frozenKey, sweeping } = useStichLiegen(!!view, lastKey, 1000);

  /**
   * Misch-/Austeilzeremonie, verkuerzt — der Zauberer gibt jede Runde neu.
   *
   * Der Ausloeser ist der Rundenbeginn: volle Haende, kein Stich, noch in der
   * Trumpf- oder Ansagephase. Das `roundNumber` haelt die Zeremonie auf genau
   * ein Mal je Runde fest. Wer mitten in einer Runde beitritt, sieht sie nicht
   * (erster Anblick wird nur gemerkt).
   */
  const geberRunde = view?.view.round ?? null;
  const istGeben =
    !!geberRunde &&
    (geberRunde.phase === 'trump' || geberRunde.phase === 'bidding') &&
    (geberRunde.currentTrick?.length ?? 0) === 0 &&
    Object.values(geberRunde.tricks ?? {}).every((n) => n === 0);
  const dealKey = istGeben ? `${geberRunde!.roundNumber}` : null;
  const seenDeal = useRef<string | null | undefined>(undefined);
  const [dealing, setDealing] = useState(false);
  const [dealSize, setDealSize] = useState(1);
  const endDeal = useCallback(() => setDealing(false), []);
  useEffect(() => {
    if (!dealKey) {
      // Die Runde ist schon im Spiel: Was noch ausgeteilt wuerde, kaeme zu
      // spaet und hielte die Karten des laufenden Stichs zurueck.
      setDealing(false);
      // Mitten in der Runde beigetreten: vormerken, ohne zu animieren.
      if (seenDeal.current === undefined && geberRunde) seenDeal.current = null;
      return;
    }
    if (dealKey === seenDeal.current) return;
    const ersterAnblick = seenDeal.current === undefined;
    seenDeal.current = dealKey;
    if (ersterAnblick || prefersReducedMotion()) return;
    setDealSize(geberRunde!.handSize);
    setDealing(true);
  }, [dealKey, geberRunde]);

  /**
   * Rundenabrechnung: Sobald eine Runde in der Geschichte dazukommt, kommt sie
   * als Blatt. Beim ersten Anblick wird nur der Stand gemerkt - wer mitten in
   * der Partie beitritt, soll nicht zehn alte Abrechnungen nachgereicht
   * bekommen.
   */
  const historie = view?.view.history ?? [];
  const [abrechnung, setAbrechnung] = useState<WizardRoundSummary | null>(null);
  // Stabil, denn das Blatt haengt seinen Zehn-Sekunden-Timer an `onClose`:
  // Mit einer neuen Funktion je Darstellung lief der Timer bei jedem
  // Serverfunk (jede Bot-Karte, jede Ansage) von vorn, und das Blatt blieb
  // liegen, solange die Bots spielten - waehrend die eigene Zugzeit lief.
  const schliesseAbrechnung = useCallback(() => setAbrechnung(null), []);
  const gesehen = useRef<number | null>(null);
  useEffect(() => {
    if (!view) return;
    if (gesehen.current === null) {
      gesehen.current = historie.length;
      return;
    }
    if (historie.length <= gesehen.current) return;
    gesehen.current = historie.length;
    setAbrechnung(historie[historie.length - 1] ?? null);
  }, [historie, view]);

  // Die Partie ist vorbei: Das Blatt der letzten Runde wuerde den
  // Abschlussbildschirm verdecken.
  useEffect(() => {
    if (ende.vorbei) setAbrechnung(null);
  }, [ende.vorbei]);

  const spielerName = (
    text: string,
    accountId: string | null | undefined,
  ): React.JSX.Element =>
    accountId ? (
      <button className="spielername" onClick={() => onShowProfile(accountId)}>
        {text}
      </button>
    ) : (
      <span>{text}</span>
    );

  /**
   * Ton am Tisch — derselbe Haken wie beim Doppelkopf, nur mit den Werten,
   * die dieses Spiel dafuer hat. Die Rundenabrechnung heisst hier
   * `abrechnung` statt `finishedKey`; als Schluessel dient die Rundennummer,
   * denn genau die ist neu, wenn ein Blatt erscheint.
   *
   * Vor jedem bedingten `return`, aus demselben Grund wie dort.
   */
  const ich = view?.seat ?? null;
  // Aus derselben Sicht wie das Ende: Die Rangliste kommt erst danach mit der
  // Partienachricht und zeigt hier noch den Stand vor der letzten Runde.
  const punkte: Record<number, number> = view?.view.scores ?? {};
  const gewonnen = ich === null ? null : (punkte[ich] ?? 0) >= Math.max(...Object.values(punkte));
  useTischklang({
    bereit: !!view,
    stichKarten: view?.view.round?.currentTrick.length ?? 0,
    letzterStich: lastKey,
    binDran: !ende.vorbei && (view?.view.round?.isMyTurn ?? false),
    gibtGerade: dealing && !ende.vorbei,
    abschluss: abrechnung ? `runde-${abrechnung.roundNumber}` : null,
    // Ein vorzeitiges Ende (mit `grund`) hat keinen Sieger, also auch keinen
    // Sieg- oder Niederlagenklang.
    partieFertig: ende.vorbei && ende.grund === null,
    gewonnen,
    fehler: error,
  });

  /* Neuer Kartentisch (kartentisch/Kartentisch.tsx). Vor den fruehen Returns:
     Hook-Regel. */
  const [ktNeu] = useState(kartentischNeu);
  const ktSitze = view?.view.round?.seats ?? (party?.seats ?? []).map((x) => x.seat);
  const ktSignale = new Map<number, SitzSignal>();
  {
    const r = view?.view.round;
    for (const seat of ktSitze) {
      ktSignale.set(seat, {
        // Daumen hoch, sobald die Ansage dieses Sitzes offen liegt.
        ansagen: r?.bids[seat] !== null && r?.bids[seat] !== undefined ? 1 : 0,
        stiche: r?.tricks[seat] ?? 0,
        zuruf: emotes[seat] ?? null,
        // Wer seine Ansage genau getroffen hat, jubelt, solange die Abrechnung liegt.
        sieger: !!abrechnung && (abrechnung.scores[seat] ?? 0) > 0,
      });
    }
  }
  const ktHaltungen = useSitzHaltungen(ktSignale);
  const ktFiguren = figurenAmTisch(
    ktSitze.map((seat) => {
      const x = party?.seats.find((y) => y.seat === seat);
      // Bot heisst: kein Konto (eine kurze Bot-Uebernahme aendert die Figur nicht).
      return { seat, isBot: !x?.accountId, skin: x?.skin };
    }),
  );

  if (!view && table && table.status === 'waiting') {
    return (
      <Wartebereich
        tableId={tableId}
        table={table}
        error={error}
        spielerName={spielerName}
        addBot={addBot}
        removeBot={removeBot}
        setBotLevel={setBotLevel}
        onLeave={onLeave}
      />
    );
  }

  if (!view) {
    return (
      <div className="doko doko--loading">
        <Ladekreis
          bild="/hub/lade-pinguin.webp"
          text={connected ? t('zauberer.laden') : t('zauberer.verbinde')}
        />
        {error && <p className="error">{t(error)}</p>}
        <button onClick={onLeave}>{t('zauberer.zurueck')}</button>
      </div>
    );
  }

  const runde = view.view.round;
  const seatList = party?.seats ?? [];
  const seats = runde?.seats ?? seatList.map((s) => s.seat);
  const seatCount = seats.length || 4;
  const base = view.seat ?? 0;

  const seatInfo = (seat: number) => seatList.find((s) => s.seat === seat);
  const nameOf = (seat: number): string =>
    seatInfo(seat)?.displayName ?? `Bot ${seat + 1}`;
  const isBotSeat = (seat: number): boolean =>
    !seatInfo(seat)?.displayName || !!seatInfo(seat)?.isBot || view.botSeats.includes(seat);

  const frozenActive = frozenKey !== null && frozenKey === lastKey && lastTrickNow !== null;
  // Zwischen zwei Runden: Der letzte Stich der alten Runde liegt noch oder ihre
  // Abrechnung ist offen, die Sicht hat aber schon neu gegeben. Bis dahin
  // bleiben neue Hand und Trumpf verdeckt — im Test am 05.12.2026 sah man die
  // Karten der naechsten Runde vor dem Ergebnis der alten, und das verwirrte.
  // Wird in der neuen Runde schon gespielt (ein Bot hat fuer den Sitz
  // angesagt, oder man schaut zu), haelt ein offenes Blatt nichts mehr zurueck.
  const alterStichLiegt = frozenActive && !view.view.round?.lastTrick;
  const zwischenRunden =
    alterStichLiegt || (abrechnung !== null && view.view.round?.phase !== 'playing');

  // Auch der allerletzte Stich der Partie liegt erst, bevor der Endstand kommt:
  // Er entscheidet oft genug, wer gewinnt. Bricht die Partie mitten in einer
  // Runde ab, zaehlt deren Stich nicht mehr. Hand und Zuege waeren so lange
  // noch offen, also kommt der Endstand dann gleich.
  if (ende.vorbei && !alterStichLiegt) {
    return (
      <PartyEnd
        view={view}
        party={party}
        nameOf={nameOf}
        spielerName={spielerName}
        onLeave={onLeave}
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: view.view.roundIndex } : undefined}
        kt={ktNeu ? { spiel: 'zauberer', figuren: ktFiguren } : undefined}
      />
    );
  }

  const playable = new Set(
    view.legalActions
      .filter((action) => action.type === 'playCard')
      .map((action) => action.cardId as number),
  );
  const gebote = view.legalActions.filter((action) => action.type === 'bid');
  const trumpfwahl = view.legalActions.filter((action) => action.type === 'chooseTrump');
  const blindLegen = view.legalActions.find((action) => action.type === 'playBlind') ?? null;

  const hand = runde ? sortByOrder(runde.hand, runde.order) : [];
  const sticht = new Set(runde?.order.trumps ?? []);

  // Vormerken geht nur mitten im Stichspiel, wenn man gerade NICHT dran ist.
  // In der Ansagephase gibt es nichts vorzumerken, und in der blinden Runde
  // kennt man die eigene Karte nicht - eine Vormerkung waere dort blanker
  // Zufall statt einer Entscheidung.
  const darfVormerken = playable.size === 0 && runde?.phase === 'playing' && !runde.blind;

  const liveTrick = runde?.currentTrick ?? [];
  const trick: PlayedCard[] = frozenActive ? lastTrickNow!.played : liveTrick;

  // Aufspiel gibt es nur im Stich. Waehrend der Ansagen ist der Sitz am Zug
  // nicht "raus" - er sagt an, und die Plakette waere schlicht falsch.
  const leaderSeat =
    runde?.phase !== 'playing'
      ? null
      : trick.length > 0
        ? trick[0]!.seat
        : view.currentActor;

  const gegner = seats.filter((seat) => view.seat === null || seat !== view.seat);
  // Der eigene Zuruf, damit der Sender ihn ueber sich selbst aufblitzen sieht -
  // sonst tippt man einen Zuruf und bei einem selbst passiert scheinbar nichts.
  const meinEmote = view.seat !== null ? emotes[view.seat] : undefined;

  return (
    <div className={`doko wiz${ktNeu ? ' kt kt--zauberer' : ''}`} style={{ '--zoom': zoom } as React.CSSProperties}>
      {ktNeu ? <KtRaum spiel="zauberer" /> : <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />}

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('zauberer.verlassen')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>
            {/* Beim letzten Stich der Partie zaehlt die Sicht schon eine Runde weiter. */}
            {tz('zauberer.runde', {
              nr: Math.min(view.view.roundIndex + 1, view.view.totalRounds),
              gesamt: view.view.totalRounds,
            })}
          </strong>
          <span className="muted">{rundenzeile(zwischenRunden ? null : runde, !dealing)}</span>
        </div>
        <div className="doko-top-right">
          {table?.paused && <span className="doko-badge doko-badge--pause">{t('zauberer.pausiert')}</span>}
          {view.seat === null && <span className="doko-badge">{t('zauberer.zuschauer')}</span>}
          {table?.visibility === 'club_only' && view.seat !== null && (
            <button
              className="doko-icon"
              onClick={pause.umschalten}
              disabled={pause.laeuft}
              aria-label={table.paused ? t('zauberer.fortsetzenKnopf') : t('zauberer.pausierenKnopf')}
            >
              {table.paused ? '▶' : '❚❚'}
            </button>
          )}
          {/* Zurufe nur fuer Mitspieler — dieselbe Regel wie am Doppelkopftisch. */}
          {view.seat !== null && (
            <EmoteLeiste
              besessen={meineEmotes}
              onSenden={sendEmote}
              onKaufen={() => setZeigeEmoteHinweis(true)}
            />
          )}
          <button
            className="doko-icon"
            onClick={() => setZeigeTafel(true)}
            aria-label={t('zauberer.tafelKnopf')}
          >
            Σ
          </button>
          <button
            className="doko-icon"
            onClick={() => setZeigeLetzten(true)}
            disabled={!lastTrickNow}
            aria-label={t('zauberer.letzterKnopf')}
          >
            ⟲
          </button>
          <button
            className="doko-icon"
            onClick={() => setZeigeRegeln(true)}
            aria-label={t('zauberer.regelnKnopf')}
          >
            §
          </button>
          <button
            className="doko-icon"
            onClick={() => changeZoom(-ZOOM_STEP)}
            disabled={zoom <= ZOOM_MIN}
            aria-label={t('zauberer.kleiner')}
          >
            −
          </button>
          <button
            className="doko-icon"
            onClick={() => changeZoom(ZOOM_STEP)}
            disabled={zoom >= ZOOM_MAX}
            aria-label={t('zauberer.groesser')}
          >
            +
          </button>
        </div>
      </header>

      <div className={`doko-felt seats-${seatCount}`}>
        {ktNeu && <KtTisch spiel="zauberer" szene={szene} />}
        {ktNeu &&
          gegner.map((seat) => {
            const h = haltungVon(ktHaltungen, seat);
            return (
              <KtFigur
                key={`fig-${seat}`}
                slot={slotFor(seat, base, seatCount)}
                figur={ktFiguren.get(seat) ?? 'basis'}
                haltung={h.haltung}
                anlass={h.anlass}
                zustand={{
                  aktiv: view.currentActor === seat,
                  partei: null,
                  weg: view.leftSeats.includes(seat),
                  sieger: ktSignale.get(seat)?.sieger ?? false,
                }}
              />
            );
          })}
        {gegner.map((seat) => (
          <GegnerSitz
            key={seat}
            neu={ktNeu}
            slot={slotFor(seat, base, seatCount)}
            name={nameOf(seat)}
            accountId={seatInfo(seat)?.accountId ?? null}
            onShowProfile={onShowProfile}
            seatIndex={seat}
            isBot={isBotSeat(seat)}
            hasLeft={view.leftSeats.includes(seat)}
            botTakeover={view.botSeats.includes(seat) && !view.leftSeats.includes(seat)}
            count={runde?.handCounts[seat] ?? 0}
            offeneKarten={runde?.blindHands?.[seat] ?? null}
            score={view.view.scores[seat] ?? 0}
            gebot={runde?.bids[seat] ?? null}
            stiche={runde?.tricks[seat] ?? 0}
            active={view.currentActor === seat}
            leader={leaderSeat === seat}
            geber={runde?.dealer === seat}
            deadline={view.currentActor === seat ? view.turnDeadline : null}
            avatarUrl={seatInfo(seat)?.avatarUrl ?? null}
            deck={deck}
            emote={emotes[seat] ?? null}
          />
        ))}

        {/* Trumpf liegt am Tisch, nicht in einer Zeile: Wer ihn sucht, sucht
            eine Karte. Aufgedeckt wird er erst, wenn das Austeilen vorbei ist. */}
        <TrumpfPlakette
          runde={runde}
          deck={deck}
          enthuellt={!dealing && !zwischenRunden}
          vorherKarte={(vorigeRunde?.upcard ?? null) !== null}
        />

        <div className="doko-trick">
          {!dealing && trick.length === 0 && (
            <span className="doko-trick-hint">{t(`phase.${runde?.phase ?? 'playing'}`)}</span>
          )}
          {/* Der letzte Stich einer Runde liegt noch, waehrend die Sicht schon
              neu gegeben hat: Er geht vor, das Austeilen wartet auf ihn. */}
          {(!dealing || frozenActive) &&
            trick.map((played) => (
              <div
                key={played.card.id}
                className={`doko-trick-card at-${slotFor(played.seat, base, seatCount)}`}
              >
                {/* Beim Abraeumen gleitet die Karte zum Sitz des Gewinners. */}
                <div
                  className={`doko-trick-in${
                    sweeping && lastTrickNow
                      ? ` is-sweep sweep-${slotFor(lastTrickNow.winnerSeat, base, seatCount)}`
                      : ''
                  }`}
                >
                  <div className="pc pc--trick">
                    <CardFront card={played.card} deck={deck} />
                  </div>
                </div>
              </div>
            ))}
        </div>

        {/* Ausgeteilt wird erst nach der Abrechnung: letzter Stich, Ergebnis, dann neue Karten. */}
        {dealing && !frozenActive && !abrechnung && (
          <DealCeremony
            slots={LAYOUTS[seatCount] ?? ['bottom', 'left', 'top', 'right']}
            deckSize={dealSize}
            deck={deck}
            kurz
            onDone={endDeal}
          />
        )}

        {!dealing && runde?.lastTrick && trick.length === 0 && (
          <p className="doko-last">
            {tz('zauberer.letzterStichAn', { name: nameOf(runde.lastTrick.winnerSeat) })}
          </p>
        )}
      </div>

      {/* Solange das Pausenblatt offen ist, steht sein Fehler dort: Hier schiene er doppelt durch den Schleier. */}
      <TischFehlerzeile schluessel={[table?.paused ? null : pause.fehler, error]} />

      {/* Die eigene Lage in einem Satz: Gebot, Stiche, Aufspiel. */}
      <div className="doko-me">
        <span className="doko-me-avatar">
          {meinEmote && <EmoteBlase emote={meinEmote} />}
          {ktNeu ? (
            <KtEigenesBild
              figur={view.seat === null ? 'basis' : (ktFiguren.get(view.seat) ?? 'basis')}
              aktiv={view.currentActor === view.seat}
            />
          ) : (
            <Avatar
              name={view.seat === null ? t('zauberer.du') : nameOf(view.seat)}
              seatIndex={view.seat ?? 0}
              active={view.currentActor === view.seat}
              deadline={view.currentActor === view.seat ? view.turnDeadline : null}
              avatarUrl={view.seat === null ? null : (seatInfo(view.seat)?.avatarUrl ?? null)}
              you
            />
          )}
        </span>
        <div className="doko-me-info">
          <strong>{view.seat === null ? t('zauberer.zuschauer') : nameOf(view.seat)}</strong>
          <span className="muted">
            {eigeneLage(runde, view.seat)}
            {view.seat !== null && leaderSeat === view.seat && ` · ${t('zauberer.aufspiel')}`}
          </span>
        </div>
        {view.seat !== null && <StichStapel count={runde?.tricks[view.seat] ?? 0} />}
        {view.currentActor === view.seat && view.turnDeadline !== null && (
          <TurnClock deadline={view.turnDeadline} />
        )}
      </div>

      {view.seat !== null && !runde?.blind && !zwischenRunden && (
        <div
          className="doko-hand"
          /* Der Abstand zwischen zwei Karten haengt hier an der Handgroesse:
             Beim Doppelkopf sind es immer zwoelf, beim Zauberer eine bis
             zwanzig. Mit festem Schritt lagen drei Karten uebereinander, von
             denen nur Streifen zu sehen waren. */
          style={{ '--luecken': Math.max(1, hand.length - 1) } as React.CSSProperties}
        >
          {hand.map((card, index) => (
            <HandCard
              key={card.id}
              card={card}
              deck={deck}
              index={index}
              total={hand.length}
              playable={playable.has(card.id)}
              locked={flug !== null}
              markable={darfVormerken}
              marked={vorgemerkt === card.id}
              trump={sticht.has(`${card.suit}${card.rank}`)}
              legt={card.id === flug}
              onPlay={startPlay}
              onMark={toggleVormerken}
            />
          ))}
          {/* Mit der Hausregel `dealerPicksBlind` kommt die Hand des Gebers bis
              zu seiner Wahl leer an, obwohl er Karten hat. */}
          {hand.length === 0 && (runde?.handCounts[view.seat] ?? 0) === 0 && (
            <span className="muted">{t('zauberer.keineKarten')}</span>
          )}
        </div>
      )}

      {/* In der blinden Runde haelt man seine Karte an die Stirn: Man sieht
          alle anderen, nur sich selbst nicht. Gelegt wird sie wie jede andere
          Karte - durch Antippen. Ein eigener Knopf dafuer war ein Fremdkoerper:
          Am Tisch spielt man Karten, man drueckt keine Schaltflaechen. */}
      {view.seat !== null && runde?.blind && !zwischenRunden && (
        <div className="doko-hand wiz-blind">
          {/* Die Hand kommt in dieser Runde leer an. Ob die Karte noch da ist,
              sagt nur die Zahl - sie kann auch der Bot gelegt haben. */}
          {(runde.handCounts[view.seat] ?? 0) > 0 ? (
            <>
              <BlindKarte deck={deck} action={blindLegen} onPlay={send} />
              <p className="muted">{t('zauberer.blindHinweis')}</p>
            </>
          ) : (
            <p className="muted">{t('zauberer.keineKarten')}</p>
          )}
        </div>
      )}

      {/* Solange die Abrechnung der letzten Runde liegt, kommt keine neue
          Entscheidung darunter: Zwei Blaetter uebereinander heisst, dass man
          auf einem Knopf tippt, den man gar nicht lesen kann. Und erst wenn
          ausgeteilt ist: Vorher liegt der Trumpf noch verdeckt, man saegte also
          an, ohne ihn zu kennen. */}
      {gebote.length > 0 && runde && !zwischenRunden && !dealing && (
        <Gebotsblatt
          handSize={runde.handSize}
          erlaubt={gebote}
          bids={runde.bids}
          bidTotal={runde.bidTotal}
          verdeckt={!runde.bidsRevealed}
          nameOf={nameOf}
          onSend={send}
        />
      )}

      {trumpfwahl.length > 0 && !zwischenRunden && !dealing && (
        <Trumpfwahl
          actions={trumpfwahl}
          narr={runde?.upcard?.suit === 'N'}
          onSend={send}
        />
      )}

      {/* Erst wenn der letzte Stich abgeraeumt ist: Sonst laege das Blatt
          ueber genau der Karte, die die Runde entschieden hat. Ein Stich der
          neuen Runde nimmt es nicht wieder weg, sonst liefen seine zehn
          Sekunden jedes Mal von vorn. */}
      {abrechnung && !alterStichLiegt && (
        <Rundenblatt
          runde={abrechnung}
          seats={seats}
          nameOf={nameOf}
          figurOf={ktNeu ? (seat) => ktFiguren.get(seat) : undefined}
          onClose={schliesseAbrechnung}
        />
      )}

      {zeigeTafel && (
        <Punktetafel
          history={view.view.history}
          seats={seats}
          scores={view.view.scores}
          nameOf={nameOf}
          onClose={() => setZeigeTafel(false)}
        />
      )}

      {zeigeRegeln && <RegelBlatt tableId={tableId} onClose={() => setZeigeRegeln(false)} />}

      {zeigeEmoteHinweis && (
        <ZurufHinweis
          titel={t('zauberer.zuruf.titel')}
          text={t('zauberer.zuruf.text')}
          knopf={t('zauberer.weiterSpielen')}
          onClose={() => setZeigeEmoteHinweis(false)}
        />
      )}

      {/* Zu Rundenbeginn der letzte Stich der Vorrunde - gerade der ist der,
          den man nachsehen will. */}
      {zeigeLetzten && lastTrickNow && (
        <LetzterStich
          played={lastTrickNow.played}
          winnerSeat={lastTrickNow.winnerSeat}
          nameOf={nameOf}
          deck={deck}
          onClose={() => setZeigeLetzten(false)}
        />
      )}

      {table?.paused && (
        <div className="doko-sheet doko-sheet--pause">
          <div className="doko-sheet-card">
            <h2>{t('zauberer.pause.titel')}</h2>
            <p className="muted">{t('zauberer.pause.text')}</p>
            {/* Auch hier: Das Blatt liegt über der Fehlerzeile des Tisches. */}
            {pause.fehler && (
              <p className="error" role="alert">
                {t(pause.fehler)}
              </p>
            )}
            {view.seat !== null && (
              <button className="primary" disabled={pause.laeuft} onClick={pause.umschalten}>
                {t('zauberer.fortsetzen')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kopfzeile und eigene Lage
// ---------------------------------------------------------------------------

/**
 * Text mit Platzhaltern: `{nr}` im Woerterbuch wird durch `werte.nr` ersetzt.
 *
 * `t()` kennt keine Platzhalter, und vor der Sprachumstellung wurden die Saetze
 * hier aus Stuecken zusammengeklebt („Runde " + nr + " / " + gesamt). Das geht
 * nur in einer Sprache gut — im Englischen steht die Zahl oft anderswo. Ein
 * unbekannter Platzhalter bleibt stehen, statt still zu verschwinden.
 */
function tz(key: string, werte: Record<string, string | number> = {}): string {
  return t(key).replace(/\{(\w+)\}/g, (ganz, name: string) =>
    name in werte ? String(werte[name]) : ganz,
  );
}

/** Einzahl oder Mehrzahl: `<stamm>.eins` fuer 1, sonst `<stamm>.mehr`. */
function anzahl(stamm: string, n: number): string {
  return tz(`${stamm}.${n === 1 ? 'eins' : 'mehr'}`, { n });
}

/** Was gerade laeuft: Handgroesse, Trumpf und wie viel angesagt ist. */
function rundenzeile(runde: WizardRoundView | null, trumpfOffen: boolean): string {
  if (!runde) return t('zauberer.zwischenRunden');

  const karten = anzahl('zauberer.karten', runde.handSize);
  // Beim Austeilen liegt die Trumpfkarte noch verdeckt.
  if (!trumpfOffen) return karten;
  // Das Farbzeichen statt des Namens: Die Zeile steht neben fuenf Knoepfen und
  // brach mit "Trumpf Karo" in die zweite Zeile. Was Trumpf ist, steht ohnehin
  // gross an der Plakette.
  const trumpf = runde.trump ? suitSymbol(runde.trump) : t('zauberer.keinTrumpf');

  // Die Phasennamen sind dieselben, die die Tischmitte zeigt (Bereich „tisch").
  if (runde.phase === 'trump') return `${karten} · ${t('phase.trump')}`;
  if (runde.phase === 'bidding') return `${karten} · ${trumpf} · ${t('phase.bidding')}`;

  // Im Spiel ist die Summe der Ansagen die wichtigste Zahl am Tisch: Sie sagt,
  // ob die Stiche knapp sind oder ueberzaehlig.
  const summe = runde.bidTotal;
  const lage = summe === null ? '' : ` · ${tz('zauberer.summeAuf', { summe, n: runde.handSize })}`;
  return `${karten} · ${trumpf}${lage}`;
}

function eigeneLage(runde: WizardRoundView | null, seat: number | null): string {
  if (seat === null) return t('zauberer.zuschauer');
  if (!runde) return t('zauberer.deineKarten');
  const gebot = runde.bids[seat];
  if (gebot === undefined) return t('zauberer.nichtAngesagt');
  const stiche = runde.tricks[seat] ?? 0;
  const fehlt = gebot - stiche;
  const zusatz =
    fehlt > 0
      ? tz('zauberer.fehlt', { n: fehlt })
      : fehlt === 0
        ? t('zauberer.genau')
        : tz('zauberer.zuViel', { n: -fehlt });
  return `${tz('zauberer.gebot', { n: gebot })} · ${anzahl('zauberer.stiche', stiche)} · ${zusatz}`;
}

// ---------------------------------------------------------------------------
// Tisch
// ---------------------------------------------------------------------------

/**
 * Die aufgedeckte Trumpfkarte in ihrem gemalten Rahmen.
 *
 * Sie haengt unten links am Filz - dort ist in jeder Sitzverteilung Platz.
 * Der erste Anlauf setzte sie auf halbe Hoehe und legte sie damit genau ueber
 * den linken Mitspieler: Avatar, Gebot und Punktestand verschwanden dahinter.
 */
function TrumpfPlakette({
  runde,
  deck,
  enthuellt,
  vorherKarte,
}: {
  runde: WizardRoundView | null;
  deck: Deck;
  /** Erst nach dem Austeilen aufdecken; vorher liegt ein Ruecken da. */
  enthuellt: boolean;
  /** Lag in der Runde davor eine Karte auf? Ohne Trumpf gespielt: nie. */
  vorherKarte: boolean;
}): React.JSX.Element | null {
  if (!runde) return null;

  /*
   * In der letzten Runde einer vollen Partie sind alle Karten verteilt, es
   * liegt also keine auf. Auch das sagt die Plakette erst nach dem Austeilen -
   * an einem Tisch ganz ohne Trumpf dagegen gilt "kein Trumpf" durchgehend.
   */
  const verdeckt = !enthuellt && (runde.upcard !== null || vorherKarte);

  /**
   * Der aufgedeckte Zauberer sagt selbst nicht, welche Farbe der Geber
   * gewaehlt hat: Das Bild ist fuer alle vier Wahlen dasselbe. Wer den Trumpf
   * sucht, sucht die Karte - und fand einen Zauberer, dessen Farbe nur klein
   * als Zeichen darunter stand. Deshalb traegt die Karte das Farbzeichen
   * selbst, gross und im Farbton der Trumpffarbe. Fuer den Narren gilt mit der
   * Hausregel `jesterPicksTrump` dasselbe; ohne sie ist `trump` bei ihm null.
   */
  const gewaehlteFarbe =
    (runde.upcard?.suit === 'Z' || runde.upcard?.suit === 'N') && runde.trump !== null;
  const farbeRot = runde.trump === 'H' || runde.trump === 'D';

  return (
    <div className="wiz-trumpf">
      <div className="wiz-trumpf-rahmen">
        {verdeckt ? (
          <div className="pc pc--trumpf" aria-hidden="true">
            <CardBack deck={deck} />
          </div>
        ) : runde.upcard ? (
          // Neuer Schluessel je Karte: die Aufdeck-Drehung laeuft genau
          // einmal, wenn die Karte erscheint.
          <div className="pc pc--trumpf wiz-trumpf-auf" key={runde.upcard.id}>
            <CardFront card={runde.upcard} deck={deck} />
            {gewaehlteFarbe && (
              <span
                className={`wiz-trumpf-farbe${farbeRot ? ' is-rot' : ''}`}
                aria-hidden="true"
              >
                {suitSymbol(runde.trump!)}
              </span>
            )}
          </div>
        ) : (
          <div className="pc pc--trumpf wiz-trumpf-leer" aria-hidden="true" />
        )}
      </div>
      <span className="wiz-trumpf-text">
        {verdeckt || runde.phase === 'trump' ? (
          // Solange die Karte verdeckt liegt, nennt auch der Text die Farbe
          // nicht - und solange der Geber waehlt, gibt es noch keine.
          t('zauberer.trumpf')
        ) : runde.trump ? (
          <>
            {t('zauberer.trumpf')} <b>{suitSymbol(runde.trump)}</b>
          </>
        ) : (
          t('zauberer.keinTrumpf')
        )}
      </span>
    </div>
  );
}

/**
 * Die eigene, verdeckte Karte in der blinden Runde.
 *
 * Sieht aus wie eine Handkarte und verhaelt sich auch so: Antippen legt sie,
 * ein Tipp ausserhalb des eigenen Zuges schuettelt nur. Der Ruecken kommt aus
 * dem gewaehlten Blatt - sonst laege am Zaubertisch ploetzlich eine fremde
 * Karte.
 */
function BlindKarte({
  deck,
  action,
  onPlay,
}: {
  deck: Deck;
  /** Null, solange dieser Sitz nicht am Zug ist. */
  action: Action | null;
  onPlay: (action: Action) => void;
}): React.JSX.Element {
  const [shaking, setShaking] = useState(false);
  const [legt, setLegt] = useState(false);

  // Dasselbe Sicherheitsnetz wie bei den Handkarten: Kam der Zug nicht an,
  // kehrt die Karte nach 4 s zurueck und laesst sich wieder antippen.
  useEffect(() => {
    if (!legt) return;
    const handle = setTimeout(() => setLegt(false), 4000);
    return () => clearTimeout(handle);
  }, [legt]);

  return (
    <button
      className={`doko-handcard${shaking ? ' is-shake' : ''}${legt ? ' is-legt' : ''}`}
      style={{ '--off': 0 } as React.CSSProperties}
      aria-disabled={!action}
      aria-label={t('zauberer.blindLegen')}
      onClick={() => {
        // Schon unterwegs: ein zweiter Tipp darf die eine Karte nicht noch
        // einmal senden.
        if (legt) return;
        if (!action) {
          setShaking(true);
          return;
        }
        setLegt(true);
        window.setTimeout(() => onPlay(action), 170);
      }}
      onAnimationEnd={() => setShaking(false)}
    >
      <div className="pc pc--hand">
        <CardBack deck={deck} />
      </div>
    </button>
  );
}

function GegnerSitz({
  neu = false,
  slot,
  name,
  accountId,
  onShowProfile,
  seatIndex,
  isBot,
  hasLeft,
  botTakeover,
  count,
  offeneKarten,
  score,
  gebot,
  emote,
  stiche,
  active,
  leader,
  geber,
  deadline,
  avatarUrl,
  deck,
}: {
  /** Neuer Kartentisch: Pinguin hinter der Kante (KtFigur), hier Schild, Faecher, Ansage. */
  neu?: boolean;
  slot: string;
  name: string;
  accountId: string | null;
  onShowProfile: (accountId: string) => void;
  seatIndex: number;
  isBot: boolean;
  hasLeft: boolean;
  botTakeover: boolean;
  count: number;
  /** In der blinden Runde liegen die Karten der anderen offen. */
  offeneKarten: Card[] | null;
  score: number;
  gebot: number | null;
  stiche: number;
  active: boolean;
  leader: boolean;
  geber: boolean;
  deadline: number | null;
  avatarUrl: string | null;
  deck: Deck;
  /** Zuruf ueber diesem Sitz, oder null. */
  emote: string | null;
}): React.JSX.Element {
  const vertical = istSeitlich(slot as never);

  if (neu) {
    return (
      <KtPlatz
        slot={slot as Slot}
        aktiv={active}
        weg={hasLeft}
        name={
          accountId && !isBot ? (
            <button className="spielername" onClick={() => onShowProfile(accountId)}>
              {name}
            </button>
          ) : (
            <span>{isBot && accountId ? `Bot ${seatIndex + 1}` : name}</span>
          )
        }
        punkte={score}
        band={
          /* Ansage und Stiche gehoeren ans Schild: Ohne diese Zahlen laesst
             sich keine Karte beurteilen. Gruen, sobald sie aufgehen. */
          <span
            className={`wiz-gebot kt-ansage${gebot !== null && stiche === gebot ? ' is-genau' : ''}`}
            title={`${t('zauberer.spalte.gebot')} / ${t('zauberer.spalte.stiche')}`}
            aria-label={`${t('zauberer.spalte.gebot')} ${gebot ?? '–'}, ${t('zauberer.spalte.stiche')} ${stiche}`}
          >
            {gebot === null ? '–' : gebot}
            <i>/</i>
            {stiche}
            {gebot !== null && stiche === gebot && <b className="kt-ansage-haken" aria-hidden="true">✓</b>}
          </span>
        }
        uhr={active && deadline !== null ? <TurnClock deadline={deadline} /> : null}
        marken={
          geber || leader || hasLeft || (botTakeover && !isBot) ? (
            <>
              {geber && <em className="doko-tag">{t('zauberer.geber')}</em>}
              {leader && <em className="doko-tag doko-tag--lead">{t('zauberer.aufspiel')}</em>}
              {hasLeft && <em className="doko-tag">{t('zauberer.ausgestiegen')}</em>}
              {!hasLeft && botTakeover && !isBot && <em className="doko-tag">{t('zauberer.botUebernimmt')}</em>}
            </>
          ) : null
        }
        zuruf={emote ? <EmoteBlase emote={emote} /> : null}
        count={count}
        deck={deck}
        vorne={
          offeneKarten ? (
            <div className="doko-backs wiz-offen kt-wiz-offen">
              {offeneKarten.map((card) => (
                <div className="pc pc--back" key={card.id}>
                  <CardFront card={card} deck={deck} />
                </div>
              ))}
            </div>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className={`doko-opp at-${slot}${active ? ' is-active' : ''}`}>
      {emote && <EmoteBlase emote={emote} />}
      <Avatar
        name={name}
        seatIndex={seatIndex}
        active={active}
        deadline={deadline}
        isBot={isBot}
        avatarUrl={avatarUrl}
      />
      <div className="doko-opp-name">
        {accountId && !isBot ? (
          <button className="spielername" onClick={() => onShowProfile(accountId)}>
            {name}
          </button>
        ) : (
          <span>{isBot && accountId ? `Bot ${seatIndex + 1}` : name}</span>
        )}
        {geber && <em className="doko-tag">{t('zauberer.geber')}</em>}
        {leader && <em className="doko-tag doko-tag--lead">{t('zauberer.aufspiel')}</em>}
        {hasLeft && <em className="doko-tag">{t('zauberer.ausgestiegen')}</em>}
        {!hasLeft && botTakeover && !isBot && (
          <em className="doko-tag">{t('zauberer.botUebernimmt')}</em>
        )}
      </div>

      {/* Gebot und Stiche gehoeren an den Sitz. Beides ist oeffentlich, und
          ohne diese Zahlen laesst sich keine Karte beurteilen. */}
      <span className={`wiz-gebot${gebot !== null && stiche === gebot ? ' is-genau' : ''}`}>
        {gebot === null ? '-' : gebot}
        <i>/</i>
        {stiche}
      </span>

      {offeneKarten ? (
        <div className="doko-backs wiz-offen">
          {offeneKarten.map((card) => (
            <div className="pc pc--back" key={card.id}>
              <CardFront card={card} deck={deck} />
            </div>
          ))}
        </div>
      ) : (
        <Ruecken count={count} vertical={vertical} deck={deck} />
      )}
      <span className="doko-opp-score">{score}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Entscheidungen
// ---------------------------------------------------------------------------

/**
 * Die Ansage als Blatt von unten.
 *
 * Die Zahlen kommen aus `legalActions` - fehlt eine, ist sie verboten (die
 * Hausregel "Es darf nicht aufgehen"). Sie wird trotzdem gezeigt, nur gesperrt
 * und mit Grund: Eine Zahl, die kommentarlos fehlt, sieht aus wie ein Fehler.
 */
function Gebotsblatt({
  handSize,
  erlaubt,
  bids,
  bidTotal,
  verdeckt,
  nameOf,
  onSend,
}: {
  handSize: number;
  erlaubt: Action[];
  bids: Record<number, number>;
  bidTotal: number | null;
  verdeckt: boolean;
  nameOf: (seat: number) => string;
  onSend: (action: Action) => void;
}): React.JSX.Element {
  const [wahl, setWahl] = useState<number | null>(null);
  const [gesendet, setGesendet] = useState(false);

  // Weist der Server die Ansage ab, wird der Knopf nach kurzer Zeit wieder
  // frei, statt fuer immer tot zu sein.
  useEffect(() => {
    if (!gesendet) return;
    const handle = setTimeout(() => setGesendet(false), 3000);
    return () => clearTimeout(handle);
  }, [gesendet]);

  const moeglich = new Set(erlaubt.map((action) => action.tricks as number));
  const bisher = Object.entries(bids);

  return (
    <div className="doko-sheet doko-sheet--mitte">
      <div className="doko-sheet-card wiz-knapp">
        <h2>{t('zauberer.ansage.titel')}</h2>
        <p className="muted">
          {verdeckt
            ? t('zauberer.ansage.verdeckt')
            : bisher.length === 0
              ? anzahl('zauberer.ansage.zuerst', handSize)
              : tz('zauberer.ansage.bisher', {
                  liste: bisher.map(([seat, bid]) => `${nameOf(Number(seat))} ${bid}`).join(' · '),
                }) +
                (bidTotal !== null
                  ? tz('zauberer.ansage.summe', { summe: bidTotal, n: handSize })
                  : '')}
        </p>

        <div className="wiz-gebote">
          {Array.from({ length: handSize + 1 }, (_, zahl) => {
            const geht = moeglich.has(zahl);
            return (
              <button
                key={zahl}
                className={`wiz-gebot-chip${wahl === zahl ? ' is-an' : ''}${geht ? '' : ' is-aus'}`}
                aria-pressed={wahl === zahl}
                disabled={!geht}
                title={geht ? undefined : t('zauberer.ansage.gesperrt')}
                onClick={() => setWahl(zahl)}
              >
                {zahl}
              </button>
            );
          })}
        </div>

        <button
          className="primary"
          disabled={wahl === null || gesendet}
          onClick={() => {
            const action = erlaubt.find((a) => a.tricks === wahl);
            if (!action) return;
            setGesendet(true);
            onSend(action);
          }}
        >
          {gesendet
            ? t('zauberer.ansage.sendet')
            : wahl === null
              ? t('zauberer.ansage.waehlen')
              : tz('zauberer.ansage.knopf', { n: wahl })}
        </button>
      </div>
    </div>
  );
}

/**
 * Der Geber nennt die Trumpffarbe, weil ein Zauberer aufgedeckt wurde - oder,
 * mit der Hausregel `jesterPicksTrump`, ein Narr.
 */
function Trumpfwahl({
  actions,
  narr,
  onSend,
}: {
  actions: Action[];
  narr: boolean;
  onSend: (action: Action) => void;
}): React.JSX.Element {
  const [gesendet, setGesendet] = useState(false);

  useEffect(() => {
    if (!gesendet) return;
    const handle = setTimeout(() => setGesendet(false), 3000);
    return () => clearTimeout(handle);
  }, [gesendet]);

  return (
    <div className="doko-sheet doko-sheet--mitte">
      <div className="doko-sheet-card wiz-knapp">
        <h2>{t('zauberer.trumpfwahl.titel')}</h2>
        <p className="muted">
          {t(narr ? 'zauberer.trumpfwahl.narr' : 'zauberer.trumpfwahl.text')}
        </p>
        <div className="wiz-farben">
          {actions.map((action) => {
            const suit = String(action.suit);
            return (
              <button
                key={suit}
                className={`wiz-farbe${suit === 'H' || suit === 'D' ? ' is-rot' : ''}`}
                disabled={gesendet}
                onClick={() => {
                  setGesendet(true);
                  onSend(action);
                }}
              >
                <span aria-hidden="true">{suitSymbol(suit)}</span>
                {suitName(suit)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Abrechnung
// ---------------------------------------------------------------------------

/**
 * Die Runde in einem Blatt: Gebot, Stiche, Punkte, Gesamtstand.
 *
 * Bei zehn bis zwanzig Runden ist das der Ort, an dem eine Partie
 * nachvollziehbar bleibt. Nach zehn Sekunden geht es von selbst weiter - ein
 * abgelenkter Mitspieler soll die anderen nicht aufhalten.
 */
export function Rundenblatt({
  runde,
  seats,
  nameOf,
  figurOf,
  onClose,
}: {
  runde: WizardRoundSummary;
  seats: number[];
  nameOf: (seat: number) => string;
  /** Neuer Kartentisch: Skin-Porträt vor dem Namen. */
  figurOf?: (seat: number) => Figur | undefined;
  onClose: () => void;
}): React.JSX.Element {
  useEffect(() => {
    const handle = setTimeout(onClose, ABRECHNUNG_MS);
    return () => clearTimeout(handle);
  }, [onClose, runde.roundIndex]);

  const sortiert = [...seats].sort((a, b) => (runde.totals[b] ?? 0) - (runde.totals[a] ?? 0));

  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card" onClick={(event) => event.stopPropagation()}>
        <h2>{tz('zauberer.abgerechnet', { nr: runde.roundNumber })}</h2>
        <p className="muted">
          {anzahl('zauberer.karten', runde.roundNumber)} ·{' '}
          {runde.trump
            ? tz('zauberer.trumpfFarbe', { farbe: suitName(runde.trump) ?? runde.trump })
            : t('zauberer.ohneTrumpf')}
        </p>
        <table className="wiz-tabelle">
          <thead>
            <tr>
              <th>{t('zauberer.spalte.spieler')}</th>
              <th>{t('zauberer.spalte.gebot')}</th>
              <th>{t('zauberer.spalte.stiche')}</th>
              <th>{t('zauberer.spalte.punkte')}</th>
              <th>{t('zauberer.spalte.gesamt')}</th>
            </tr>
          </thead>
          <tbody>
            {sortiert.map((seat) => {
              const punkte = runde.scores[seat] ?? 0;
              return (
                <tr key={seat} className={punkte > 0 ? 'is-treffer' : undefined}>
                  <td>
                    {figurOf?.(seat) ? (
                      <span className="wiz-name">
                        <KtEigenesBild figur={figurOf(seat)!} aktiv={false} klein />
                        {nameOf(seat)}
                      </span>
                    ) : (
                      nameOf(seat)
                    )}
                  </td>
                  <td>{runde.bids[seat] ?? '-'}</td>
                  <td>{runde.tricks[seat] ?? 0}</td>
                  <td className={punkte < 0 ? 'is-minus' : undefined}>
                    {punkte > 0 ? `+${punkte}` : punkte}
                  </td>
                  <td>
                    <b>{runde.totals[seat] ?? 0}</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button className="primary" onClick={onClose}>
          {t('zauberer.weiter')}
        </button>
      </div>
    </div>
  );
}

/** Alle Runden auf einen Blick: Gebot/Stiche je Runde, Gesamtstand unten. */
export function Punktetafel({
  history,
  seats,
  scores,
  nameOf,
  onClose,
}: {
  history: WizardRoundSummary[];
  seats: number[];
  scores: Record<number, number>;
  nameOf: (seat: number) => string;
  onClose: () => void;
}): React.JSX.Element {
  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card" onClick={(event) => event.stopPropagation()}>
        <h2>{t('zauberer.tafel.titel')}</h2>
        {history.length === 0 ? (
          <p className="muted">{t('zauberer.tafel.leer')}</p>
        ) : (
          <div className="wiz-tafel-rolle">
            <table className="wiz-tabelle wiz-tafel">
              <thead>
                <tr>
                  <th>{t('zauberer.spalte.runde')}</th>
                  {seats.map((seat) => (
                    <th key={seat}>{nameOf(seat)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((runde) => (
                  <tr key={runde.roundIndex}>
                    <td>{runde.roundNumber}</td>
                    {seats.map((seat) => {
                      const treffer = (runde.scores[seat] ?? 0) > 0;
                      return (
                        <td key={seat} className={treffer ? 'is-treffer' : 'is-minus'}>
                          {/* Gebot und Stiche nebeneinander: Daran sieht man,
                              woher die Punkte kommen. */}
                          <span className="wiz-zelle">
                            {runde.bids[seat] ?? '-'}/{runde.tricks[seat] ?? 0}
                          </span>
                          <b>{runde.totals[seat] ?? 0}</b>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Σ</td>
                  {seats.map((seat) => (
                    <td key={seat}>
                      <b>{scores[seat] ?? 0}</b>
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <button className="primary" onClick={onClose}>
          {t('zauberer.schliessen')}
        </button>
      </div>
    </div>
  );
}

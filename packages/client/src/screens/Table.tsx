import { memo, useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../api';
import { CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import {
  DealCeremony,
  isVollesGeben,
  prefersReducedMotion,
  type DealSlot,
} from '../DealCeremony';
import { sortByOrder } from '../cardsort';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import { EmoteBlase, EmoteLeiste, ZurufHinweis } from '../tisch/emote';
import { gameTypeLabel, rankLabel, t } from '../i18n';
import { tf, tn } from '../i18n/einsetzen';
import type { Action, Card, RoundResult } from '../protocol';
import {
  Avatar,
  HandCard,
  LAYOUTS,
  LetzterStich,
  PartyEnd,
  RegelBlatt,
  Ruecken,
  type Slot,
  StichStapel,
  TurnClock,
  Wartebereich,
  istSeitlich,
  partieEnde,
  slotFor,
} from '../tisch';
import { aktionenAufteilen, armutKartenwahl } from '../tisch-armut';
import { useTischklang } from '../tisch/klangtisch';
import { useStichLiegen } from '../tisch/stich-liegen';
import { TischFehlerzeile, useTischPause } from '../tisch/tisch-pause';
import { type ConnectionStatus, useCountdown, useTable } from '../useTable';
import { useZeitgeber } from '../zeitgeber';
import { LernTipp } from '../lernen/LernTipp';
import { KtEigenesBild, KtFigur, KtPlatz, KtRaum, KtTisch, kartentischNeu } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Figur } from '../startseite/lobby';

/** Grenzen der Tischgroesse: klein genug fuer die Uebersicht, gross genug,
    dass die Karten nicht aus dem Faecher wachsen. */
const ZOOM_MIN = 0.7;
const ZOOM_MAX = 1.45;
const ZOOM_STEP = 0.15;

/**
 * Schmaler Hinweis samt Knopf, wenn die Leitung gerade nicht steht. Beim
 * ersten Verbinden bleibt er weg - dafuer gibt es den Ladebildschirm.
 */
function ConnectionBanner({
  status,
  onReconnect,
}: {
  status: ConnectionStatus;
  onReconnect: () => void;
}): React.JSX.Element | null {
  if (status === 'open' || status === 'connecting') return null;
  return (
    <div className={`doko-conn doko-conn--${status}`} role="status" aria-live="polite">
      <span className="doko-conn-dot" aria-hidden="true" />
      <span className="doko-conn-text">
        {status === 'reconnecting' ? t('tisch.verbindung.stellt') : t('tisch.verbindung.keine')}
      </span>
      <button className="doko-conn-btn" onClick={onReconnect}>
        {t('tisch.verbindung.neu')}
      </button>
    </div>
  );
}

/**
 * Der Doppelkopf-Tisch als mobile Oberflaeche.
 *
 * Aufbau wie am echten Tisch: die eigene Hand liegt unten, gefaechert und nach
 * Staerke sortiert; die drei Mitspieler sitzen an den Raendern mit verdeckten
 * Karten; der laufende Stich liegt in der Mitte, jede Karte vor dem, der sie
 * gelegt hat.
 *
 * Zwei Grundsaetze bleiben: Alle Schaltflaechen entstehen aus legalActions —
 * der Client bildet keine Regeln nach. Und die Kartenreihenfolge kommt als
 * `order` vom Server; bei einem Solo sortiert sich die Hand deshalb von selbst
 * um.
 */
export function Table({
  tableId,
  deck,
  szene,
  onShowProfile,
  onLeave,
  adminVertretung = false,
}: {
  tableId: string;
  /**
   * Broweg-Admin (Server: admin.ts): zeigt „Bot übernimmt". Danach spielt
   * verdeckt der Bot auf höchster Stufe — für die anderen sieht es aus, als
   * spiele man selbst weiter. Dasselbe passiert ohne Knopf, sobald man die
   * App verlässt.
   */
  adminVertretung?: boolean;
  deck: Deck;
  /** Gewaehlte Tischszenerie des Kontos. */
  szene: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
}): React.JSX.Element {
  const {
    view,
    party,
    table,
    error,
    status,
    send,
    emotes,
    sendEmote,
    vertreten,
    addBot,
    removeBot,
    setBotLevel,
    reconnect,
  } = useTable(tableId);
  // Kurze Bestätigung nach „Bot übernimmt" — nur am eigenen Bildschirm.
  const [vertretenGemeldet, setVertretenGemeldet] = useState(false);
  useEffect(() => {
    if (!vertretenGemeldet) return;
    const uhr = setTimeout(() => setVertretenGemeldet(false), 4000);
    return () => clearTimeout(uhr);
  }, [vertretenGemeldet]);

  /**
   * Welche Zurufe mir gehoeren. Einmal beim Betreten geholt; im Shop kann
   * sich das aendern, aber nicht waehrend einer Partie.
   */
  const [meineEmotes, setMeineEmotes] = useState<Set<string>>(new Set());
  /** Ein gesperrter Zuruf wurde angetippt — der Weg dorthin fuehrt ueber den Hub. */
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

  // Tischgroesse: skaliert Hand- und Stichkarten. Am Geraet gespeichert, weil
  // sie von Augen und Bildschirm abhaengt, nicht vom Konto.
  const [zoom, setZoom] = useState<number>(() => {
    const raw = Number(localStorage.getItem('tischZoom'));
    return raw >= ZOOM_MIN && raw <= ZOOM_MAX ? raw : 1;
  });
  const changeZoom = (delta: number): void => {
    const next = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom + delta)) * 100) / 100;
    setZoom(next);
    localStorage.setItem('tischZoom', String(next));
  };

  /** Blatt mit den Tischregeln, aufklappbar im Wartebereich und in der Runde. */
  const [zeigeRegeln, setZeigeRegeln] = useState(false);
  const [zeigeLetzten, setZeigeLetzten] = useState(false);
  const pause = useTischPause(tableId, table);

  /**
   * Zurufe: kurze Sprechblasen am Sitz, wenn jemand etwas sagt.
   *
   * Am echten Tisch hoert man "gesund" oder "Re" — hier stand es bisher
   * nirgends, und wer gerade auf seine Karten sah, bekam es nie mit. Der
   * bleibende Vermerk steht danach am Namen; die Blase ist nur der Moment.
   */
  const [blasen, setBlasen] = useState<Record<number, string>>({});
  const gesehenVorbehalte = useRef<number | null>(null);
  const gesehenAnsagen = useRef<number | null>(null);
  const blasenTimer = useRef<number[]>([]);

  /**
   * Eigene gelegte Karte ohne Luecke: Die Gleitanimation der Handkarte endet
   * nach 0,4 s in der Tischmitte - genau dann soll die Karte im Stich liegen,
   * egal wie lange der Server braucht. Dazu wird sie optimistisch gelegt
   * (pendingPlay) und ihr Eintreffen im Serverstand nicht noch einmal
   * animiert (selbstGelegt -> is-direkt).
   */
  const selbstGelegt = useRef<Set<number>>(new Set());
  const [pendingPlay, setPendingPlay] = useState<{ seat: number; card: Card } | null>(null);
  const handRef = useRef<readonly Card[]>([]);
  useEffect(() => {
    handRef.current = view?.view.round?.hand ?? [];
  });

  // Der volle Stich bleibt 1,6 s liegen, bevor er abgeraeumt wird. Der Server
  // raeumt sofort (currentTrick leer, lastTrick gefuellt); hier wird der
  // letzte Stich kurz weitergezeigt. `skipFreeze` bricht das Liegen ab: Wer
  // schon die naechste Karte legt, will nicht warten.
  const lastTrickNow = view?.view.round?.lastTrick ?? null;
  const lastKey = lastTrickNow
    ? lastTrickNow.played.map((p) => p.card.id).join('.')
    : null;
  const { frozenKey, sweeping, skipFreeze } = useStichLiegen(!!view, lastKey, 1600);

  /**
   * Genau EINE eigene Karte darf unterwegs sein. Ohne die Sperre schob ein
   * schneller zweiter Tipp eine weitere Karte in denselben Takt: Entweder
   * spielte sie ungewollt mit (wer den Stich gewinnt, ist sofort wieder
   * dran), oder der Server lehnte ab und die Karte hing unsichtbar in der
   * Hand.
   */
  const [flug, setFlugState] = useState<number | null>(null);
  const flugRef = useRef<number | null>(null);
  /** Vorgemerkte Karte: spielt von selbst, sobald der Sitz am Zug ist. */
  const [vorgemerkt, setVorgemerkt] = useState<number | null>(null);

  /** Stabile Referenzen, damit memoisierte Handkarten nicht mitrendern. */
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
      // Erst fliegen lassen, dann melden. Die 170 ms sind kuerzer als jede
      // Reaktionszeit und sorgen dafuer, dass man die Karte fallen sieht.
      // Mit Absicht kein `starte`: Wer in diesen 170 ms den Tisch verlaesst,
      // hat die Karte trotzdem gespielt - der Zug darf nicht verloren gehen.
      window.setTimeout(() => {
        selbstGelegt.current.add(cardId);
        // Liegt noch der volle letzte Stich, raeumt er sofort ab - sonst
        // landete die eigene Karte erst nach dessen Pause auf dem Tisch.
        skipFreeze.current?.();
        send({ type: 'playCard', seat, cardId });
      }, 170);

      const card = handRef.current.find((c) => c.id === cardId);
      if (card) {
        // Die Gleitanimation endet 400 ms nach dem Tipp - dann liegt die
        // Karte nahtlos im Stich, egal wie lange der Server braucht.
        const reveal = prefersReducedMotion() ? 0 : 380;
        starte('aufdecken', reveal, () => setPendingPlay((p) => p ?? { seat, card }));
      }
      // Sicherheitsnetz: Lehnte der Server den Zug doch ab, loest sich die
      // Sperre, die Karte kehrt sichtbar in die Hand zurueck und die
      // optimistische Kopie verschwindet.
      // Je Karte ein eigenes Netz: Das der naechsten Karte darf dieses nicht
      // abloesen, sonst bliebe die optimistische Kopie hier liegen.
      starte(`netz-${cardId}`, 4000, () => {
        if (flugRef.current === cardId) {
          flugRef.current = null;
          setFlugState(null);
        }
        setPendingPlay((p) => (p && p.card.id === cardId ? null : p));
      });
    },
    [send, view?.seat, skipFreeze, starte],
  );

  // Der Server hat den Zug uebernommen, sobald die Karte aus der Hand
  // verschwindet: Sperre loesen. Und eine Vormerkung, deren Karte die Hand
  // verlaesst (Armut-Tausch), verfaellt.
  const handKey = (view?.view.round?.hand ?? []).map((c) => c.id).join('.');
  useEffect(() => {
    const inHand = (id: number | null): boolean =>
      id !== null && handRef.current.some((c) => c.id === id);
    if (flugRef.current !== null && !inHand(flugRef.current)) {
      flugRef.current = null;
      setFlugState(null);
    }
    setVorgemerkt((v) => (v !== null && !inHand(v) ? null : v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handKey]);

  const ende = partieEnde(
    view,
    view?.view.finished,
    table,
    // `roundIndex` steigt mit jeder abgerechneten Runde, ist hier also ihre Zahl.
    view && { gespielt: view.view.roundIndex, geplant: view.view.totalRounds },
  );

  // Vormerkung einloesen: Sobald die Karte zulaessig spielbar ist, fliegt
  // sie von selbst. Ist der Sitz am Zug und die Karte NICHT dabei (Bedienen
  // unmoeglich), verfaellt die Vormerkung. Nach dem Ende fliegt nichts mehr:
  // Bricht die Partie mitten in der Runde ab, steht sie weiter auf „playing“.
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

  // Sobald der Serverstand die Karte fuehrt (im laufenden oder im letzten
  // Stich), ist die optimistische Kopie erledigt.
  const liveTrickIds = (view?.view.round?.currentTrick ?? [])
    .map((p) => p.card.id)
    .join('.');
  useEffect(() => {
    if (!pendingPlay) return;
    const id = pendingPlay.card.id;
    const imStich = (view?.view.round?.currentTrick ?? []).some((p) => p.card.id === id);
    const imLetzten =
      view?.view.round?.lastTrick?.played.some((p) => p.card.id === id) ?? false;
    if (imStich || imLetzten) setPendingPlay(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPlay, liveTrickIds]);

  /**
   * Solo, das gerade zur Bestaetigung steht — null, wenn keines.
   *
   * Steuert nur die Sortierung der eigenen Hand als Vorschau. Bestaetigt wird
   * damit nichts; abgeschickt wird erst im Dialog.
   */
  const [soloVorschau, setSoloVorschau] = useState<string | null>(null);
  /*
   * Ist die Vorbehaltsphase vorbei, ist die Solo-Vorschau vorbei — sonst bliebe
   * die Hand nach der Ordnung eines Solos liegen, das nie zustande kam.
   *
   * MUSS vor den fruehen Returns stehen (Regel der Hooks): Ein useEffect nach
   * `if (!view) return` liefe nur bei laufendem Spiel und aenderte die Hook-Zahl
   * zwischen Wartebereich und Tisch — genau der React-#310-Freeze beim Start mit
   * Bots. An der Phase aufgehaengt, nicht am Sichten-Objekt.
   */
  const vorbehaltPhase = view?.view.round?.phase;
  useEffect(() => {
    if (vorbehaltPhase !== 'vorbehalt') setSoloVorschau(null);
  }, [vorbehaltPhase]);

  /* Die Sicht als Referenz: Der Auflösungs-Effekt unten braucht ihren
     aktuellen Stand, darf aber NICHT an ihr hängen — sonst liefe er bei jedem
     Serverfunk neu. */
  const viewRef = useRef(view);
  viewRef.current = view;

  /*
   * Auflösung der gleichzeitigen Abfrage: Jetzt erst darf man sehen, WAS die
   * anderen gesagt haben — während der Abfrage stand dort nur „Gesagt".
   *
   * Der Effekt hängt an der Phase und nicht an der Sicht: An der Sicht liefe
   * er bei jedem Serverfunk neu und würde die Blasen endlos nachlegen.
   */
  const vorherigePhase = useRef<string | undefined>(undefined);
  useEffect(() => {
    const vorher = vorherigePhase.current;
    vorherigePhase.current = vorbehaltPhase;
    if (vorher !== 'vorbehalt' || vorbehaltPhase === 'vorbehalt') return;
    const vb = viewRef.current?.view.round?.vorbehalte ?? [];
    if (vb.length === 0) return;
    const aufgeloest = Object.fromEntries(vb.map((e) => [e.seat, vorbehaltRuf(e.kind)]));
    setBlasen((prev) => ({ ...prev, ...aufgeloest }));
    /*
     * Nach vier Sekunden ist die Aufloesung gehoert. Bis zum 30.11.2026 blieb
     * sie die ganze Runde stehen; was davon zaehlt, steht danach in der
     * Kopfzeile (Spielart, Solo von …) und am Partei-Band. Gleiche Technik wie
     * bei den Zurufen unten: Timer an der Referenz, nicht am Aufraeumen.
     */
    blasenTimer.current.push(
      window.setTimeout(() => {
        setBlasen((prev) => {
          const rest = { ...prev };
          for (const [sitz, text] of Object.entries(aufgeloest)) {
            if (rest[Number(sitz)] === text) delete rest[Number(sitz)];
          }
          return rest;
        });
      }, 4000),
    );
  }, [vorbehaltPhase]);
  /**
   * Misch-/Austeilzeremonie: genau einmal nach einem vollen Geben
   * (48 Karten mit Neunen, 40 ohne) in der Vorbehaltsphase — nicht nach
   * einzelnen Karten, nicht bei Armut/Stich. Erster Snapshot (Beitritt
   * mitten in der Runde) wird uebersprungen.
   */
  const geben = isVollesGeben(
    view?.view.round?.phase,
    view?.view.round?.handCounts,
    view?.view.round?.currentTrick?.length ?? 0,
  );
  const dealKey = geben.ok
    ? `${view!.view.roundIndex}:${view!.view.attempt ?? 0}:${geben.deckSize}:${view!.view.round!.hand
        .map((c) => c.id)
        .slice()
        .sort((a, b) => a - b)
        .join('.')}`
    : null;
  const seenDeal = useRef<string | null | undefined>(undefined);
  const [dealing, setDealing] = useState(false);
  const [dealDeckSize, setDealDeckSize] = useState(48);
  const [handJustDealt, setHandJustDealt] = useState(false);
  const endDeal = useCallback(() => {
    setDealing(false);
    setHandJustDealt(true);
    starte('ausgeteilt', 450, () => setHandJustDealt(false));
  }, [starte]);

  // Neues Geben: Die Kartennummern werden neu vergeben; Marker, Vormerkung
  // und optimistische Karte der alten Runde waeren dann falsch.
  useEffect(() => {
    if (!dealKey) return;
    selbstGelegt.current.clear();
    setPendingPlay(null);
    setVorgemerkt(null);
    flugRef.current = null;
    setFlugState(null);
    // Nach einem Schmeiss folgt Abfrage auf Abfrage: Die Phase wechselt nicht,
    // und die neue Hand laege noch nach dem alten Solo sortiert.
    setSoloVorschau(null);
  }, [dealKey]);
  useEffect(() => {
    if (!dealKey) {
      // Mitten in der Runde beigetreten: vormerken, ohne zu animieren.
      if (seenDeal.current === undefined && view?.view.round) {
        seenDeal.current = null;
      }
      return;
    }
    if (dealKey === seenDeal.current) return;
    seenDeal.current = dealKey;
    if (prefersReducedMotion()) return;
    setDealDeckSize(geben.deckSize);
    setDealing(true);
  }, [dealKey, geben.deckSize, view?.view.round]);

  /*
   * Neue Zurufe aus dem Zuwachs der beiden Protokolle ableiten.
   *
   * Beim ersten Anblick wird nur der Stand gemerkt und nichts gezeigt: Wer
   * mitten in der Runde beitritt, soll nicht acht alte Ansagen um die Ohren
   * geschleudert bekommen.
   */
  const rundeJetzt = view?.view.round ?? null;
  useEffect(() => {
    if (!rundeJetzt) return;
    const vb = rundeJetzt.vorbehalte ?? [];
    const an = rundeJetzt.ansagen ?? [];

    if (gesehenVorbehalte.current === null || gesehenAnsagen.current === null) {
      gesehenVorbehalte.current = vb.length;
      gesehenAnsagen.current = an.length;
      return;
    }

    const neu: Record<number, string> = {};
    for (const e of vb.slice(gesehenVorbehalte.current)) {
      neu[e.seat] = vorbehaltRuf(e.kind);
    }
    for (const e of an.slice(gesehenAnsagen.current)) {
      neu[e.seat] = ansageRuf(e.level, rundeJetzt.knownParties?.[e.seat] ?? null);
    }
    gesehenVorbehalte.current = vb.length;
    gesehenAnsagen.current = an.length;
    if (Object.keys(neu).length === 0) return;

    setBlasen((prev) => ({ ...prev, ...neu }));
    /*
     * Der Timer haengt bewusst an einer Referenz und nicht am Aufraeumen
     * des Effekts: Der laeuft bei jeder Tischnachricht neu, und React
     * raeumt den vorigen Durchlauf vorher auf. Die naechste gespielte
     * Karte haette den Timer also geloescht - und die Blase waere bis zum
     * Rundenende stehengeblieben.
     */
    blasenTimer.current.push(
      window.setTimeout(() => {
        setBlasen((prev) => {
          const rest = { ...prev };
          for (const key of Object.keys(neu)) {
            if (rest[Number(key)] === neu[Number(key)]) delete rest[Number(key)];
          }
          return rest;
        });
      }, 2600),
    );
  }, [rundeJetzt]);

  // Beim Verlassen des Tisches alle noch offenen Blasen-Timer abraeumen.
  useEffect(() => () => blasenTimer.current.forEach(clearTimeout), []);

  /**
   * Rundenabschluss auf dem Filz:
   * 1) kurzer Stichstapel-Blick, 2) Auswertung, 3) Zwischenstand.
   *
   * Alles rein clientseitig aus `round.phase === 'finished'`, `round.result`
   * und `view.scores`.
   */
  const finishedKey = (() => {
    const r = view?.view.round;
    if (!r || r.phase !== 'finished' || !r.result) return null;
    return `${view.view.roundIndex}:${r.result.value}:${Object.values(r.result.scores).join('.')}`;
  })();
  const [showTrickPeek, setShowTrickPeek] = useState(false);
  // Der Schritt gilt nur fuer seine Runde: Wer eine ganze Runde verpasst hat,
  // bekommt zwei fertige Runden hintereinander, ohne laufende dazwischen.
  const [schritt, setSchritt] = useState<{ runde: string; step: 'abrechnung' | 'zwischenstand' } | null>(null);
  const abschlussStep = schritt !== null && schritt.runde === finishedKey ? schritt.step : 'none';
  const zeigeSchritt = (step: 'abrechnung' | 'zwischenstand'): void =>
    setSchritt(finishedKey === null ? null : { runde: finishedKey, step });
  // Eigenes "Weiter" ist beim Server angekommen; jetzt heisst es warten,
  // bis die anderen durch sind oder die Rundenpause ablaeuft.
  const [weiterGesendet, setWeiterGesendet] = useState(false);
  const gesehenAbschluss = useRef<string | null>(null);
  useEffect(() => {
    if (!finishedKey) {
      setShowTrickPeek(false);
      setSchritt(null);
      setWeiterGesendet(false);
      return;
    }
    if (gesehenAbschluss.current === finishedKey) return;
    gesehenAbschluss.current = finishedKey;
    setWeiterGesendet(false);

    if (prefersReducedMotion()) {
      zeigeSchritt('abrechnung');
      return;
    }

    setShowTrickPeek(true);
    const peek = window.setTimeout(() => {
      setShowTrickPeek(false);
      zeigeSchritt('abrechnung');
    }, 1500);
    return () => window.clearTimeout(peek);
    // NUR finishedKey: Waehrend der Rundenpause funkt der Server weiter
    // (Bot-"Weiter" u.a.). Hinge das Objekt view.round mit in der Liste,
    // raeumte jeder Funkspruch den Peek-Timer ab, der Fruehausstieg oben
    // stellte ihn nie neu - und Auswertung wie Zwischenstand blieben aus.
  }, [finishedKey]);

  // Fallback-Autofluss, falls niemand auf "Weiter" tippt. Der Server haelt
  // die Rundenpause 15 s; mit 1,5 s Stapel-Blick und 7 s Auswertung bleiben
  // dem Zwischenstand gut 6 s, bevor das neue Geben die Blaetter ersetzt.
  // Nach einem Abbruch drängt nichts mehr: Dahinter kommt nur der Endstand.
  useEffect(() => {
    if (abschlussStep !== 'abrechnung' || ende.abgebrochen) return;
    const t = window.setTimeout(() => zeigeSchritt('zwischenstand'), 7_000);
    return () => window.clearTimeout(t);
  }, [abschlussStep, ende.abgebrochen]);

  // Steigt jemand aus, endet die Partie mit der laufenden Runde. Deren
  // Auswertung will man noch sehen, bevor der Endstand kommt. Wer den Tisch
  // erst danach oeffnet (neu geladen, zurueck vom Profil), sieht gleich ihn.
  const laeuft = !!view && !ende.vorbei;
  const [warDabei, setWarDabei] = useState(false);
  useEffect(() => {
    if (laeuft) setWarDabei(true);
  }, [laeuft]);
  const schlussblatt =
    warDabei && ende.abgebrochen && finishedKey !== null && abschlussStep !== 'zwischenstand';

  /**
   * Name als Weg zum Profil, wo ein Konto dahintersteht. Bots und freie
   * Plaetze bleiben Text - ein Bot hat kein Profil, und so sieht man nebenbei,
   * wer echt ist.
   */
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
   * Ton am Tisch — dieselben sieben Anlaesse wie beim Zauberer.
   *
   * Der Aufruf steht bewusst VOR jedem bedingten `return`: Ein Haken, der nur
   * manchmal laeuft, ist keiner. Waehrend des Wartebereichs sind die Werte
   * schlicht leer, und `useTischklang` klingt beim ersten Blick ohnehin nie.
   *
   * Musik bleibt hier absichtlich aussen vor: Welches Stueck am Tisch laeuft,
   * haengt am gewaehlten Ton aus dem Shop und wird eine Ebene hoeher gesetzt.
   */
  const meinPlatz =
    view?.seat != null
      ? (party?.standings?.find((s) => s.seat === view.seat)?.place ?? null)
      : null;
  useTischklang({
    bereit: !!view,
    stichKarten: view?.view.round?.currentTrick.length ?? 0,
    letzterStich: lastKey,
    // Nach einem Abbruch steht die Sicht noch mitten in der Runde.
    binDran: !ende.vorbei && (view?.view.round?.isMyTurn ?? false),
    gibtGerade: dealing && !ende.vorbei,
    abschluss: finishedKey,
    // Ein vorzeitiges Ende (mit `grund`) hat keinen Sieger, also auch keinen
    // Sieg- oder Niederlagenklang. Sonst klingt es mit dem Endstand.
    partieFertig: ende.vorbei && !schlussblatt && ende.grund === null,
    gewonnen: meinPlatz === null ? null : meinPlatz === 1,
    fehler: error,
  });

  /*
   * Neuer Kartentisch (kartentisch/Kartentisch.tsx). Beide Haken stehen VOR
   * den fruehen Returns — dieselbe Hook-Regel wie beim Solo-Effekt oben.
   */
  const [ktNeu] = useState(kartentischNeu);
  const ktSignale = new Map<number, SitzSignal>();
  {
    const r = view?.view.round;
    for (const s of party?.seats ?? []) {
      ktSignale.set(s.seat, {
        ansagen:
          (r?.vorbehalte ?? []).filter((v) => v.seat === s.seat).length +
          (r?.ansagen ?? []).filter((a) => a.seat === s.seat).length,
        stiche: r?.trickCounts?.[s.seat] ?? 0,
        zuruf: emotes[s.seat] ?? null,
        sieger: r?.phase === 'finished' && (r.result?.scores[s.seat] ?? 0) > 0,
      });
    }
  }
  const ktHaltungen = useSitzHaltungen(ktSignale);

  // Wartebereich: freie Plaetze sind kein Fehler, sondern der Normalfall. Man
  // sieht, wer schon da ist; ist der letzte Platz belegt, geht es von selbst
  // los und die Sicht ersetzt diesen Bildschirm.
  if (!view && table && table.status === 'waiting') {
    return (
      <>
        <ConnectionBanner status={status} onReconnect={reconnect} />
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
      </>
    );
  }

  if (!view) {
    const ladeText =
      status === 'open'
        ? t('tisch.laedt')
        : status === 'reconnecting'
          ? t('tisch.verbindung.stellt')
          : t('tisch.verbindung.verbinde');
    return (
      <div className="doko doko--loading">
        <Ladekreis bild="/hub/lade-pinguin.webp" text={ladeText} />
        {error && <p className="error">{t(error)}</p>}
        <div className="doko-loading-actions">
          <button className="primary" onClick={reconnect}>
            {t('tisch.verbindung.neu')}
          </button>
          <button onClick={onLeave}>{t('tisch.zurueck')}</button>
        </div>
      </div>
    );
  }

  const round = view.view.round;
  /**
   * Uebungsrunde aus dem Lernpfad. Das Merkmal kommt mit der Tischnachricht
   * vom Server; bis zum 17.10.2026 stand es in einem Merkzettel des Geraets,
   * das den Tisch angelegt hatte — auf jedem anderen fehlten Tipps und Kopfzeile.
   * Seit dem 23.10.2026 auch auf der Webseite (vorher `inApp &&`): Der
   * Lernpfad ist dort erreichbar, und ohne Tipps waere seine Uebung eine
   * gewoehnliche Botrunde.
   */
  const uebung = table?.uebung === true;

  const seatList = party?.seats ?? [];
  const seatCount = seatList.length || Object.keys(round?.handCounts ?? {}).length || 4;
  const base = view.seat ?? 0;

  const seatInfo = (seat: number) => seatList.find((s) => s.seat === seat);
  const nameOf = (seat: number): string => {
    const entry = seatInfo(seat);
    if (!entry || !entry.displayName) return tf('tisch.botNummer', { nummer: seat + 1 });
    return entry.displayName;
  };
  const isBotSeat = (seat: number): boolean => {
    const entry = seatInfo(seat);
    return (!entry?.displayName || !!entry?.isBot) || view.botSeats.includes(seat);
  };
  const avatarOf = (seat: number): string | null => seatInfo(seat)?.avatarUrl ?? null;
  /** Neuer Tisch: welcher Pinguin an welchem Sitz sitzt (Bots reihum, Menschen ihr Skin). */
  const ktFiguren = figurenAmTisch(
    // Bot heisst hier: kein Konto. `isBotSeat` zaehlt auch die kurze
    // Bot-Uebernahme mit (Verbindung weg) — dann wechselte die Figur.
    Array.from({ length: seatCount }, (_, s) => ({ seat: s, isBot: !seatInfo(s)?.accountId, skin: seatInfo(s)?.skin })),
  );

  if (ende.vorbei && !schlussblatt) {
    return (
      <PartyEnd
        view={view}
        party={party}
        nameOf={nameOf}
        spielerName={spielerName}
        onLeave={onLeave}
        kt={ktNeu ? { spiel: 'doko', figuren: ktFiguren } : undefined}
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: view.view.roundIndex } : undefined}
      />
    );
  }

  // Die Aufteilung steht als reine Funktion in `tisch-armut.ts`. Sie ist
  // keine Kosmetik: Die Vorbehaltsabfrage ist ein eigener Dialog (gesund
  // ja/nein, dann Auswahl, dann Bestaetigung) und die Armut-Entscheidung ein
  // eigenes Blatt mit Erklaerung — beides gehoert nicht in die Knopfreihe am
  // unteren Rand, wo ein Fehltipp eine ganze Runde entscheidet.
  const {
    spielbar: playable,
    vorbehalt: vorbehaltActions,
    weiter: weiterAction,
    entscheidung: armutEntscheidung,
    knoepfe: knopfActions,
  } = aktionenAufteilen(view.legalActions);

  // Vormerken geht nur mitten im Spiel, wenn man gerade NICHT dran ist: Der
  // Tipp legt die Karte bereit, gespielt wird von selbst, sobald der Zug
  // kommt und die Karte dann zulaessig ist.
  const darfVormerken = playable.size === 0 && round?.phase === 'playing';

  const opponents = Array.from({ length: seatCount }, (_, s) => s).filter(
    (s) => view.seat === null || s !== view.seat,
  );

  // Die eigene Ansage - dieselbe Herleitung wie bei den Mitspielern.
  const meineAnsage = view.seat !== null ? ansageVon(round, view.seat) : null;

  /*
   * Solange ein Solo zur Bestaetigung steht, liegt die Hand nach DESSEN
   * Trumpfordnung. Die Ordnung kommt vom Server (`soloVorschau`) — der Client
   * rechnet keine Trumpfordnung aus, das bleibt Sache des Spielmoduls.
   * Bestaetigt man nicht, faellt sie auf die echte Ordnung zurueck.
   */
  const vorschauOrder = soloVorschau ? round?.soloVorschau?.[soloVorschau] : undefined;
  const hand = round ? sortByOrder(round.hand, vorschauOrder ?? round.order) : [];

  const dealSlots: DealSlot[] = LAYOUTS[seatCount] ?? ['bottom', 'left', 'top', 'right'];
  const liveTrick = round?.currentTrick ?? [];
  // Frisch voller Stich: eine Sekunde liegen lassen — auch dann, wenn der
  // naechste Spieler schon die erste Karte des neuen Stichs gelegt hat. Ohne
  // diese Haerte raeumte der erste schnelle Bot den Stich sofort wieder ab.
  const frozenActive = frozenKey !== null && frozenKey === lastKey && lastTrickNow !== null;
  const serverTrick = frozenActive ? lastTrickNow!.played : liveTrick;
  // Optimistisch: Die eigene Karte liegt schon da, waehrend die Antwort des
  // Servers noch unterwegs ist. Nie doppelt, nie waehrend des Stich-Freeze.
  const trick =
    !frozenActive &&
    pendingPlay &&
    !serverTrick.some((p) => p.card.id === pendingPlay.card.id)
      ? [...serverTrick, pendingPlay]
      : serverTrick;
  const phaseText = round ? t(`phase.${round.phase}`) : t('doko.zwischenDenRunden');
  const showHands = !dealing;

  // Aufspiel: wer die Runde herauskommt — die Vorhand, und zwar fest.
  //
  // Es haengt bewusst NICHT mehr an `currentActor`. So sprang das Abzeichen
  // waehrend der Vorbehaltsabfrage reihum mit der Frage „bist du gesund?"
  // von Sitz zu Sitz, obwohl Aufspiel damit nichts zu tun hat. Gezeigt wird
  // es nur bis zum Ende der Abfrage; sobald gespielt wird, weiss man am
  // laufenden Stich ohnehin, wer angespielt hat.
  const leaderSeat = round?.phase === 'vorbehalt' ? round.turn : null;
  // Der eigene Zuruf, damit der Sender ihn ueber sich selbst aufblitzen sieht.
  const meinEmote = view.seat !== null ? emotes[view.seat] : undefined;

  // Trumpf oder Fehl: nur abgelesen aus der Rangfolge, die das Modul liefert.
  const trumps = new Set(round?.order.trumps ?? []);
  const isTrump = (card: Card): boolean => trumps.has(`${card.suit}${card.rank}`);

  // Im Solo spielt der einzige oeffentlich bekannte Re-Sitz allein.
  const soloName =
    round && round.gameType?.kind === 'solo'
      ? (() => {
          const entry = Object.entries(round.knownParties ?? {}).find(([, p]) => p === 're');
          return entry ? nameOf(Number(entry[0])) : null;
        })()
      : null;

  // Spielart gehoert sichtbar an den Tisch: im Herz-Solo ist die Herz-Neun
  // Trumpf, im Normalspiel eine Fehlkarte. Vor der Vorbehaltsabfrage steht sie
  // noch nicht fest. Zur Armut gehoert, was der Partner an Truempfen zurueckgab.
  const ruecktruempfe = round?.ruecktruempfe ?? null;
  const gameLine = !round
    ? t('doko.zwischenDenRunden')
    : round.phase === 'vorbehalt'
      ? t('doko.spielartOffen')
      : [
          gameTypeLabel(round.gameType),
          soloName && tf('doko.soloVon', { name: soloName }),
          ruecktruempfe !== null &&
            (ruecktruempfe === 0 ? t('doko.armut.zurueck.keine') : tn('doko.armut.zurueck', ruecktruempfe)),
        ]
          .filter(Boolean)
          .join(' · ');

  // Welche Armut-Kartenauswahl faellig ist — die Asymmetrie steht in
  // `tisch-armut.ts`, sie ist der Grund fuer die eigene Datei.
  const kartenwahl = armutKartenwahl(round?.armut, view.legalActions);
  // Ein aelterer Server nennt den Sitz nicht; dann wie bisher die erste Armut.
  const armutSitz = round?.armutSitz ?? round?.vorbehalte?.find((v) => v.kind === 'armut')?.seat;
  const roundResult = round?.phase === 'finished' && round.result ? round.result : null;
  const abrechnungOffen = abschlussStep === 'abrechnung' && roundResult !== null;
  const zwischenstandOffen = abschlussStep === 'zwischenstand' && roundResult !== null;

  return (
    <div className={`doko${ktNeu ? ' kt kt--doko' : ''}`} style={{ '--zoom': zoom } as React.CSSProperties}>
      {ktNeu ? <KtRaum spiel="doko" /> : <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />}
      {/* Kopfzeile */}
      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('doko.verlassen')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>
            {/* Am Uebungstisch wird EINE Runde gespielt (Server: `uebung`) —
                „1 / 4" stimmte zwar mit der Tischregel, aber nicht mit dem,
                was gleich passiert. */}
            {uebung
              ? t('doko.uebungsrunde')
              : tf('doko.runde', {
                  // `roundIndex` zaehlt beim Abrechnen schon weiter, hier liegt aber noch die alte Runde.
                  nummer: view.view.roundIndex + (round?.phase === 'finished' ? 0 : 1),
                  gesamt: view.view.totalRounds,
                })}
          </strong>
          <span className="muted">{gameLine}</span>
        </div>
        {/* Kein Aktualisieren-Knopf mehr: Reisst die Verbindung, blendet
            ConnectionBanner von selbst ein UND bietet dort „Neu verbinden" an.
            Der Knopf in der Kopfzeile war die zweite Tuer zur selben Funktion
            und stand die uebrige Zeit nur im Weg. */}
        <div className="doko-top-right">
          {/* Nach dem Abrechnen gilt der Faktor schon der naechsten Runde. */}
          {view.view.nextMultiplier > 1 && round?.phase !== 'finished' && (
            <span className="doko-badge doko-badge--bock">
              {tf('doko.bock', { faktor: view.view.nextMultiplier })}
            </span>
          )}
          {table?.paused && <span className="doko-badge doko-badge--pause">{t('doko.pausiert')}</span>}
          {view.seat === null && <span className="doko-badge">{t('doko.zuschauer')}</span>}
          {vertretenGemeldet && <span className="doko-badge">{t('tisch.vertreten.an')}</span>}
          {adminVertretung && view.seat !== null && !view.finished && (
            <button
              className="doko-icon"
              onClick={() => {
                vertreten();
                setVertretenGemeldet(true);
              }}
              aria-label={t('tisch.vertreten.knopf')}
              title={t('tisch.vertreten.knopf')}
            >
              🤖
            </button>
          )}
          {table?.visibility === 'club_only' && view.seat !== null && (
            <button
              className="doko-icon"
              onClick={pause.umschalten}
              disabled={pause.laeuft}
              aria-label={table.paused ? t('doko.tischFortsetzen') : t('doko.tischPausieren')}
              title={table.paused ? t('doko.fortsetzen') : t('doko.pausieren')}
            >
              {table.paused ? '▶' : '❚❚'}
            </button>
          )}
          {/* Zurufe nur fuer Mitspieler: Am echten Tisch redet mit, wer
              mitspielt. */}
          {view.seat !== null && (
            <EmoteLeiste
              besessen={meineEmotes}
              onSenden={sendEmote}
              onKaufen={() => setZeigeEmoteHinweis(true)}
            />
          )}
          <button
            className="doko-icon"
            onClick={() => setZeigeLetzten(true)}
            disabled={!round?.lastTrick}
            aria-label={t('doko.letztenStichAnsehen')}
          >
            ⟲
          </button>
          <button
            className="doko-icon"
            onClick={() => setZeigeRegeln(true)}
            aria-label={t('tisch.regelnAnsehen')}
          >
            §
          </button>
          <button
            className="doko-icon"
            onClick={() => changeZoom(-ZOOM_STEP)}
            disabled={zoom <= ZOOM_MIN}
            aria-label={t('doko.kartenKleiner')}
          >
            −
          </button>
          <button
            className="doko-icon"
            onClick={() => changeZoom(ZOOM_STEP)}
            disabled={zoom >= ZOOM_MAX}
            aria-label={t('doko.kartenGroesser')}
          >
            +
          </button>
        </div>
      </header>

      {/* Spielfläche. Namen fuehren auch hier zum Profil - Zurueck bringt
          einen an den Tisch zurueck, die Partie laeuft derweil weiter. */}
      <ConnectionBanner status={status} onReconnect={reconnect} />

      <div className={`doko-felt seats-${seatCount}`}>
        {ktNeu && <KtTisch spiel="doko" szene={szene} />}
        {ktNeu &&
          opponents.map((seat) => {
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
                  partei: round?.knownParties?.[seat] ?? null,
                  weg: view.leftSeats.includes(seat),
                  sieger: ktSignale.get(seat)?.sieger ?? false,
                }}
              />
            );
          })}
        {opponents.map((seat) => (
          <OpponentSeat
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
            count={showHands ? (round?.handCounts[seat] ?? 0) : 0}
            score={view.view.scores[seat] ?? 0}
            active={view.currentActor === seat}
            leader={leaderSeat === seat}
            deadline={view.currentActor === seat ? view.turnDeadline : null}
            party={round?.knownParties?.[seat] ?? null}
            ansage={ansageVon(round, seat)}
            schweine={round?.schweineSeats?.includes(seat) ?? false}
            sagt={blasen[seat] ?? null}
            emote={emotes[seat] ?? null}
            tricksWon={round?.trickCounts?.[seat] ?? 0}
            showTrickPeek={showTrickPeek}
            avatarUrl={avatarOf(seat)}
            deck={deck}
          />
        ))}

        {/* Stich in der Mitte */}
        <div className="doko-trick">
          {!dealing && trick.length === 0 && <span className="doko-trick-hint">{phaseText}</span>}
          {!dealing &&
            trick.map((played) => (
              <div
                key={played.card.id}
                className={`doko-trick-card at-${slotFor(played.seat, base, seatCount)}`}
              >
                {/* Innerer Wrapper traegt die Legeanimation, damit die Platzierung
                  (aeusseres Element) davon unberuehrt bleibt. Die eigene Karte
                  kam schon per Gleitflug an und faellt nicht noch einmal ein. */}
                <div
                  className={`doko-trick-in${
                    selbstGelegt.current.has(played.card.id) ? ' is-direkt' : ''
                  }${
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

        {dealing && (
          <DealCeremony
            slots={dealSlots}
            deckSize={dealDeckSize}
            deck={deck}
            onDone={endDeal}
          />
        )}

        {/* Die beiden Holztafeln - eigene Partei und laufende Spielart -
            standen frueher hier auf dem Filz. Beides steht schon in der
            Kopfzeile oben links und unter dem eigenen Namen; zweimal
            dasselbe nimmt nur Platz weg, den die Karten brauchen. */}

        {round?.lastTrick && trick.length === 0 && (
          <p className="doko-last">
            {tf('doko.letzterStichAn', { name: nameOf(round.lastTrick.winnerSeat) })}
          </p>
        )}
      </div>

      {/* Solange das Pausenblatt offen ist, steht sein Fehler dort: Hier schiene er doppelt durch den Schleier. */}
      <TischFehlerzeile schluessel={[table?.paused ? null : pause.fehler, error]} />

      {/* Pflichtansage blockiert alles andere */}
      {round?.pendingPflichtansage?.seat === view.seat && (
        <Pflichtansage
          points={round.pendingPflichtansage.trickPoints}
          canDecline={round.pendingPflichtansage.canDecline}
          reason={round.pendingPflichtansage.reason}
          onDecide={(accept) =>
            send({ type: 'confirmPflichtansage', seat: view.seat!, accept })
          }
        />
      )}

      {/* Ansagen bleiben eine Knopfreihe */}
      {knopfActions.length > 0 && !round?.pendingPflichtansage && (
        <div className="doko-actions">
          {knopfActions.map((action, index) => (
            <button
              key={index}
              className={`doko-action${action.type === 'announce' ? ' doko-action--call' : ''}${
                action.type === 'announce' && round?.myParty
                  ? ` doko-action--${round.myParty}`
                  : ''
              }`}
              onClick={() => send(action)}
            >
              {actionLabel(action, round?.myParty)}
            </button>
          ))}
        </div>
      )}

      {/* Armut-Entscheidung als eigenes Blatt mit Erklaerung. */}
      {armutEntscheidung && !round?.pendingPflichtansage && (
        <ArmutEntscheidung
          ansager={armutSitz === undefined ? null : nameOf(armutSitz)}
          onAnnehmen={() => send(armutEntscheidung.annehmen)}
          onAblehnen={() => send(armutEntscheidung.ablehnen)}
        />
      )}

      {/* Vorbehaltsabfrage als Dialog mit Bestaetigung — erst nach dem Geben. */}
      {vorbehaltActions.length > 0 && !round?.pendingPflichtansage && !dealing && (
        <VorbehaltDialog
          // Neue Gabe, neue Frage: Der Schritt und die Wahl gehoeren zum alten Blatt.
          key={`${view.view.roundIndex}:${view.view.attempt ?? 0}`}
          actions={vorbehaltActions}
          frist={view.interludeDeadline}
          onSend={send}
          onVorschau={setSoloVorschau}
          pflichtsoloOffen={round?.pflichtsoloOffen}
          eigenerSitz={view.seat}
          nameOf={nameOf}
        />
      )}

      {abrechnungOffen && roundResult && (
        <RundenAbrechnung
          result={roundResult}
          seats={seatList.map((s) => ({
            seat: s.seat,
            name: nameOf(s.seat),
            avatarUrl: avatarOf(s.seat),
            figur: ktNeu ? ktFiguren.get(s.seat) : undefined,
          }))}
          knownParties={round?.knownParties ?? {}}
          onWeiter={() => zeigeSchritt('zwischenstand')}
        />
      )}

      {zwischenstandOffen && (
        <ZwischenstandBlatt
          seats={seatList.map((s) => ({
            seat: s.seat,
            name: nameOf(s.seat),
            avatarUrl: avatarOf(s.seat),
            figur: ktNeu ? ktFiguren.get(s.seat) : undefined,
          }))}
          scores={view.view.scores}
          /* Waehrend der Rundenpause zaehlt roundIndex schon die naechste
             Runde; verbleibend ist also die Differenz ohne Abzug. */
          restRunden={Math.max(0, view.view.totalRounds - view.view.roundIndex)}
          warten={weiterGesendet || !weiterAction}
          onWeiter={() => {
            // Das "Weiter" geht an den Server: Die naechste Runde beginnt,
            // sobald alle anwesenden Sitze durch sind - oder die Pause
            // ablaeuft. Das Blatt bleibt solange stehen.
            if (weiterAction) send(weiterAction);
            setWeiterGesendet(true);
          }}
        />
      )}

      {zeigeRegeln && <RegelBlatt tableId={tableId} onClose={() => setZeigeRegeln(false)} />}

      {/* Kein Weg in den Shop mitten aus der Partie: Wer hier sitzt, spielt.
          Der Hinweis sagt, wo es sie gibt, und laesst den Tisch in Ruhe. */}
      {zeigeEmoteHinweis && (
        <ZurufHinweis
          titel={t('doko.zuruf.titel')}
          text={t('doko.zuruf.text')}
          knopf={t('doko.weiterSpielen')}
          onClose={() => setZeigeEmoteHinweis(false)}
        />
      )}

      {zeigeLetzten && round?.lastTrick && (
        <LetzterStich
          played={round.lastTrick.played}
          winnerSeat={round.lastTrick.winnerSeat}
          nameOf={nameOf}
          deck={deck}
          onClose={() => setZeigeLetzten(false)}
        />
      )}

      {table?.paused && (
        <div className="doko-sheet doko-sheet--pause">
          <div className="doko-sheet-card">
            <h2>{t('doko.pause.titel')}</h2>
            <p className="muted">{t('doko.pause.text')}</p>
            {/* Auch hier: Das Blatt liegt über der Fehlerzeile des Tisches. */}
            {pause.fehler && (
              <p className="error" role="alert">
                {t(pause.fehler)}
              </p>
            )}
            {view.seat !== null && (
              <button className="primary" disabled={pause.laeuft} onClick={pause.umschalten}>
                {t('doko.fortsetzen')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Eigener Bereich: Name, Partei, Hand */}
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
              name={view.seat === null ? t('doko.du') : nameOf(view.seat)}
              seatIndex={view.seat ?? 0}
              active={view.currentActor === view.seat}
              deadline={view.currentActor === view.seat ? view.turnDeadline : null}
              avatarUrl={view.seat === null ? null : avatarOf(view.seat)}
              you
            />
          )}
        </span>
        <div className="doko-me-info">
          <strong>{view.seat === null ? t('doko.zuschauer') : nameOf(view.seat)}</strong>
          <span className="muted">
            {round?.myParty ? partyLabel(round.myParty) : t('doko.deineKarten')}
            {/* Zaehlhilfe: eigene Augen, nur wenn die Tischregel sie erlaubt -
                dann liefert der Server die Staende, sonst bleiben sie leer. */}
            {view.seat !== null && round?.standings[view.seat] !== undefined
              ? ` · ${tf('doko.augen', { augen: round.standings[view.seat] })}`
              : ''}
            {view.seat !== null && leaderSeat === view.seat && ` · ${t('doko.aufspiel')}`}
          </span>
          {/* Was ICH angesagt habe, bleibt deutlich stehen - dieselbe
              goldene Marke wie bei den Mitspielern, damit man den eigenen
              Ruf wiedererkennt. */}
          {view.seat !== null && meineAnsage && (
            <em className="doko-tag doko-tag--ansage doko-tag--eigen">{meineAnsage}</em>
          )}
        </div>
        {view.seat !== null && (
          <span className={showTrickPeek ? 'doko-stiche-wrap is-peek' : 'doko-stiche-wrap'}>
            <StichStapel count={round?.trickCounts?.[view.seat] ?? 0} />
          </span>
        )}
        {view.currentActor === view.seat && view.turnDeadline !== null && (
          <TurnClock deadline={view.turnDeadline} />
        )}
      </div>

      {/* Uebungsrunde aus dem Lernpfad: ein Satz zur Lage (lernen/LernTipp.tsx). */}
      {view.seat !== null && uebung && (
        <LernTipp
          phase={round?.phase ?? null}
          amZug={view.currentActor === view.seat}
          vorbehaltGefragt={vorbehaltActions.length > 0}
          erlaubt={playable.size}
          handGroesse={hand.length}
          stichLeer={liveTrick.length === 0 || liveTrick.length === seatCount}
          partei={round?.myParty ?? null}
        />
      )}

      {view.seat !== null && (
        <div className={`doko-hand${dealing ? ' is-dealing' : ''}${handJustDealt ? ' is-dealt' : ''}`}>
          {/* Die Reihe rueckt schon zusammen, WAEHREND die Karte fliegt -
              nicht erst, wenn der Server sie aus der Hand nimmt. Sonst gaebe
              es nach dem Landen einen zweiten Ruck. Die fliegende Karte
              selbst behaelt ihren alten Platz als Startpunkt. Hat der Server
              sie schon aus der Hand genommen (flugIndex -1), liegt die Reihe
              bereits richtig. */}
          {showHands &&
            hand.map((card, index) => {
              const flugIndex = flug === null ? -1 : hand.findIndex((c) => c.id === flug);
              const fliegt = card.id === flug;
              const layoutIndex =
                fliegt || flugIndex === -1 ? index : index - (flugIndex < index ? 1 : 0);
              const layoutTotal = fliegt || flugIndex === -1 ? hand.length : hand.length - 1;
              return (
                <HandCard
                  key={card.id}
                  card={card}
                  deck={deck}
                  index={layoutIndex}
                  total={layoutTotal}
                  playable={playable.has(card.id)}
                  locked={flug !== null}
                  markable={darfVormerken}
                  marked={vorgemerkt === card.id}
                  trump={isTrump(card)}
                  legt={fliegt}
                  onPlay={startPlay}
                  onMark={toggleVormerken}
                />
              );
            })}
          {showHands && hand.length === 0 && (
            <span className="muted">{t('doko.keineKarten')}</span>
          )}
        </div>
      )}

      {/* Kartenauswahl (Armut) als Overlay */}
      {round && kartenwahl === 'rueckgabe' && (
        <CardPicker
          title={tf('doko.armut.zurueckgeben', { anzahl: round.armut.handoverSize })}
          hand={hand}
          deck={deck}
          count={round.armut.handoverSize}
          onPick={(cards) => send({ type: 'armutReturn', seat: view.seat!, cards })}
        />
      )}
      {round && kartenwahl === 'abgabe' && (
        <CardPicker
          title={tf('doko.armut.abgeben', { anzahl: round.armut.handoverSize })}
          hand={hand}
          deck={deck}
          count={round.armut.handoverSize}
          onPick={(cards) => send({ type: 'armutHandover', seat: view.seat!, cards })}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Spieler
// ---------------------------------------------------------------------------

const OpponentSeat = memo(function OpponentSeat({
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
  score,
  active,
  leader,
  deadline,
  party,
  ansage,
  schweine,
  sagt,
  emote,
  tricksWon,
  showTrickPeek,
  avatarUrl,
  deck,
}: {
  /** Neuer Kartentisch: Der Pinguin sitzt als `KtFigur` hinter der Kante, hier bleibt Schild, Faecher, Stapel. */
  neu?: boolean;
  slot: Slot;
  name: string;
  accountId: string | null;
  onShowProfile: (accountId: string) => void;
  seatIndex: number;
  isBot: boolean;
  hasLeft: boolean;
  botTakeover: boolean;
  count: number;
  score: number;
  active: boolean;
  leader: boolean;
  deadline: number | null;
  party: string | null;
  /** Hoechste Absage dieses Sitzes. Bleibt stehen. */
  ansage: string | null;
  /**
   * Haelt dieser Sitz die Schweine? Bleibt dauerhaft stehen.
   *
   * Der Server liefert das nur, wenn die Regel es zur Pflichtansage macht —
   * dann weiss der Tisch es ohnehin. Eine Blase, die nach drei Sekunden weg
   * ist, hilft niemandem, der den Trumpfwechsel noch einordnen muss.
   */
  schweine: boolean;
  /** Kurzer Zuruf, verschwindet nach ein paar Sekunden von selbst. */
  sagt: string | null;
  /** Zuruf ueber diesem Sitz, oder null. */
  emote: string | null;
  tricksWon: number;
  showTrickPeek: boolean;
  avatarUrl: string | null;
  deck: Deck;
}): React.JSX.Element {
  const vertical = istSeitlich(slot);
  if (neu) {
    return (
      <KtPlatz
        slot={slot}
        aktiv={active}
        weg={hasLeft}
        partei={party}
        name={
          accountId && !isBot ? (
            <button className="spielername" onClick={() => onShowProfile(accountId)}>
              {name}
            </button>
          ) : (
            <span>{isBot && accountId ? tf('tisch.botNummer', { nummer: seatIndex + 1 }) : name}</span>
          )
        }
        punkte={score}
        band={party ? <em className={`kt-band kt-band--${party}`}>{parteiName(party)}</em> : null}
        uhr={active && deadline !== null ? <TurnClock deadline={deadline} /> : null}
        marken={
          leader || ansage || schweine || hasLeft || (botTakeover && !isBot) ? (
            <>
              {leader && <em className="doko-tag doko-tag--lead">{t('doko.aufspiel')}</em>}
              {ansage && <em className="doko-tag doko-tag--ansage">{ansage}</em>}
              {schweine && (
                <em className="doko-tag doko-tag--schweine" title={t('doko.schweine.haelt')}>
                  🐷
                </em>
              )}
              {hasLeft && <em className="doko-tag">{t('tisch.ausgestiegen')}</em>}
              {!hasLeft && botTakeover && !isBot && <em className="doko-tag">{t('doko.botUebernimmt')}</em>}
            </>
          ) : null
        }
        sagt={sagt}
        zuruf={emote ? <EmoteBlase emote={emote} /> : null}
        count={count}
        deck={deck}
        stapel={
          <span className={showTrickPeek ? 'doko-stiche-wrap kt-stiche is-peek' : 'doko-stiche-wrap kt-stiche'}>
            <StichStapel count={tricksWon} />
          </span>
        }
      />
    );
  }
  return (
    <div className={`doko-opp at-${slot}${active ? ' is-active' : ''}`}>
      {/* Der Zuruf im Moment des Sagens. Am echten Tisch hoert man "gesund"
          oder "Re"; hier stand es bisher nirgends, und wer gerade auf seine
          Karten sah, bekam es nie mit. */}
      {sagt && <span className="doko-blase">{sagt}</span>}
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
        {/* Der Name fuehrt zum Profil, wo ein Konto dahintersteht. Bots
            bleiben Text - sie haben keins. */}
        {accountId && !isBot ? (
          <button className="spielername" onClick={() => onShowProfile(accountId)}>
            {name}
          </button>
        ) : (
          <span>{isBot && accountId ? tf('tisch.botNummer', { nummer: seatIndex + 1 }) : name}</span>
        )}
        {leader && <em className="doko-tag doko-tag--lead">{t('doko.aufspiel')}</em>}
        {party && <em className={`doko-party doko-party--${party}`}>{partyLabel(party)}</em>}
        {/* Der Vermerk bleibt stehen: Wer eine Absage gesagt hat, soll
            daran auch in der zehnten Runde noch erkennbar sein. */}
        {ansage && <em className="doko-tag doko-tag--ansage">{ansage}</em>}
        {schweine && (
          <em className="doko-tag doko-tag--schweine" title={t('doko.schweine.haelt')}>
            🐷 {t('doko.schweine')}
          </em>
        )}
        {hasLeft && <em className="doko-tag">{t('tisch.ausgestiegen')}</em>}
        {!hasLeft && botTakeover && !isBot && <em className="doko-tag">{t('doko.botUebernimmt')}</em>}
      </div>
      {/* Genau so viele verdeckte Karten, wie der Spieler haelt. Links und
          rechts liegen sie quer (siehe CSS is-vertical). */}
      <Ruecken count={count} vertical={vertical} deck={deck} />
      <span className="doko-opp-score">{score}</span>
      <span className={showTrickPeek ? 'doko-stiche-wrap is-peek' : 'doko-stiche-wrap'}>
        <StichStapel count={tricksWon} />
      </span>
    </div>
  );
});


/**
 * Hoechste Ansage am Tisch, als kurzer Text.
 *
 * Die Absagestufen bauen aufeinander auf, also zaehlt immer nur die
 * hoechste. Ohne Ansage bleibt die Tafel leer statt "keine Ansage" zu
 * behaupten - das waere eine Aussage, die sich noch aendern kann.
 */
function ansageText(round: {
  announcements: { re: boolean; kontra: boolean; reAbsage: number; kontraAbsage: number };
}): string | null {
  const teile: string[] = [];
  const mitAbsage = (partei: string, absage: number): string =>
    absage > 0 ? `${parteiName(partei)} · ${absageName(absage)}`.trim() : parteiName(partei);
  if (round.announcements.re) teile.push(mitAbsage('re', round.announcements.reAbsage));
  if (round.announcements.kontra) teile.push(mitAbsage('kontra', round.announcements.kontraAbsage));
  return teile.length > 0 ? teile.join('  ·  ') : null;
}

/** Teamzugehoerigkeit unter dem Namen: "Team Re" / "Team Kontra". */
function partyLabel(party: string): string {
  return party === 're' ? t('doko.team.re') : t('doko.team.kontra');
}

/** Der blosse Parteiname ohne "Team" - fuer Ansagen und Rufe. */
function parteiName(party: string): string {
  return party === 're' ? t('doko.partei.re') : t('doko.partei.kontra');
}

/**
 * Name einer Absagestufe (1 = Keine 90 … 4 = Schwarz), leer bei unbekannter
 * Stufe. Leer statt Schlüssel: Die Aufrufer haengen ihn an „Re · " und
 * schneiden den Rest ab — so stand es schon vor der Uebersetzung.
 */
function absageName(level: number): string {
  return level >= 1 && level <= 4 ? t(`doko.absage.${level}`) : '';
}

// ---------------------------------------------------------------------------
// Aktionen und Overlays
// ---------------------------------------------------------------------------

function actionLabel(action: Action, myParty?: string | null): string {
  switch (action.type) {
    case 'vorbehalt':
      if (action.kind === null) return t('doko.aktion.gesund');
      if (action.kind === 'solo') return tf('doko.aktion.solo', { solo: soloLabel(action.solo as string) });
      if (action.kind === 'hochzeit') return t('doko.aktion.hochzeit');
      if (action.kind === 'armut') return t('doko.aktion.armut');
      if (action.kind === 'schmeiss') return t('doko.aktion.schmeissen');
      return String(action.kind);
    case 'announce': {
      const level = action.level as number;
      // Stufe 0 ist die eigene Partei-Ansage. Sie heisst nach der eigenen
      // Partei - die Re-Partei sagt "Re ansagen", die Kontra-Partei
      // "Kontra ansagen". "Re / Kontra" liess offen, was man da eigentlich
      // tut.
      if (level === 0) {
        return myParty ? tf('doko.parteiAnsagen', { partei: parteiName(myParty) }) : t('doko.ansagen');
      }
      return absageName(level) || t('doko.ansage');
    }
    case 'armutAccept':
      return t('doko.aktion.armutAnnehmen');
    case 'armutDecline':
      return t('doko.aktion.armutAblehnen');
    case 'armutHandover':
      return t('doko.aktion.truempfeAbgeben');
    case 'confirmPflichtansage':
      return action.accept ? t('doko.bestaetigen') : t('doko.ablehnen');
    default:
      return action.type;
  }
}

function soloLabel(solo: string): string {
  // Unbekannte Art faellt auf das Spielart-Woerterbuch zurueck, notfalls auf
  // den rohen Schluessel - sichtbar haesslich statt unsichtbar kaputt.
  const kurz = t(`doko.solo.${solo}`);
  return kurz !== `doko.solo.${solo}` ? kurz : t(`spielart.solo.${solo}`);
}

/**
 * Vorbehaltsabfrage als Dialog.
 *
 * Erst die einfache Frage (gesund ja/nein), bei Nein die Auswahl, und in
 * jedem Fall eine Bestaetigung: Ein einzelner Fehltipp darf keine ganze
 * Runde entscheiden. Wer vorgefuehrt wird, hat kein "gesund" - dann beginnt
 * der Dialog direkt bei der Auswahl.
 */
/** Doppelkopf-Symbole fuer die Vorbehalts-Kacheln. */
function VorbehaltIcon({ kind }: { kind: string }): React.JSX.Element {
  if (kind === 'hochzeit') {
    // Die Hochzeit: zwei Ringe — die beiden Kreuz-Damen auf einer Hand.
    return (
      <span className="vb-ico" aria-hidden="true">
        💍💍
      </span>
    );
  }
  if (kind === 'armut') {
    // Armut: drei verdeckte Truempfe, mehr sind es nicht.
    return (
      <span className="vb-armut" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    );
  }
  if (kind === 'schmeiss') {
    return (
      <span className="vb-ico" aria-hidden="true">
        🔄
      </span>
    );
  }
  return (
    <span className="vb-ico" aria-hidden="true">
      🃏
    </span>
  );
}

/** Damen-/Buben-/Fleischlos-Solo als Kartenpaar-Symbol. */
function SoloIcon({ solo }: { solo: string }): React.JSX.Element {
  // Kurzzeichen aus dem Woerterbuch: D und B auf Deutsch, Q und J auf Englisch.
  const letter = rankLabel(solo === 'queens' ? 'Q' : solo === 'jacks' ? 'J' : 'A');
  return (
    <span className="vb-pair" aria-hidden="true">
      <i>{letter}</i>
      <i className="rot">{letter}</i>
    </span>
  );
}

/**
 * Die Vorbehalte ausser dem Solo, in fester Reihenfolge.
 *
 * Sie werden immer angezeigt, auch wenn das Blatt sie nicht hergibt. Der
 * Grund steht dann daneben — „nicht moeglich" ohne Begruendung liest sich
 * wie ein Fehler, und beim naechsten Blatt weiss man immer noch nicht,
 * worauf man achten muesste.
 */
const NICHT_SOLO: readonly { kind: string; label: string; warum: string }[] = [
  { kind: 'schmeiss', label: 'doko.aktion.schmeissen', warum: 'doko.vb.warum.schmeiss' },
  { kind: 'armut', label: 'doko.aktion.armut', warum: 'doko.vb.warum.armut' },
  { kind: 'hochzeit', label: 'doko.aktion.hochzeit', warum: 'doko.vb.warum.hochzeit' },
];

function VorbehaltDialog({
  actions,
  frist,
  onSend,
  onVorschau,
  pflichtsoloOffen,
  eigenerSitz,
  nameOf,
}: {
  actions: Action[];
  /**
   * Ende der gemeinsamen Frist. Alle erklaeren gleichzeitig; wer bis dahin
   * nichts sagt, ist gesund. Ohne sichtbaren Zaehler wuesste niemand, dass
   * ueberhaupt eine Uhr laeuft — und das Blatt verschwaende dann ploetzlich.
   */
  frist: number | null;
  onSend: (action: Action) => void;
  /**
   * Meldet, welches Solo gerade zur Bestaetigung steht — oder null.
   *
   * Der Tisch sortiert die Hand daraufhin nach der Trumpfordnung dieses Solos,
   * solange nicht bestaetigt ist. Wer bei einem Damensolo nicht sieht, dass
   * seine vier Damen oben stehen, muss sich die Umsortierung im Kopf vorstellen
   * — und das ist die eigentliche Entscheidung.
   */
  onVorschau?: (solo: string | null) => void;
  pflichtsoloOffen?: number[];
  eigenerSitz: number | null;
  nameOf: (seat: number) => string;
}): React.JSX.Element {
  const gesund = actions.find((action) => action.kind === null) ?? null;
  const vorbehalte = actions.filter((action) => action.kind !== null);

  // Farbsoli buendeln sich zu einer Kachel mit Unterauswahl der vier Farben;
  // alles andere ist eine eigene Kachel mit Doppelkopf-Symbol.
  const farbsoli = vorbehalte.filter(
    (a) => a.kind === 'solo' && String(a.solo).startsWith('suit'),
  );
  const andereSoli = vorbehalte.filter(
    (a) => a.kind === 'solo' && !String(a.solo).startsWith('suit'),
  );
  const sonstige = vorbehalte.filter((a) => a.kind !== 'solo');

  const [schritt, setSchritt] = useState<'frage' | 'auswahl' | 'bestaetigen'>(
    gesund ? 'frage' : 'auswahl',
  );
  const [zeigeFarben, setZeigeFarben] = useState(false);
  const [wahl, setWahl] = useState<Action | null>(null);
  const [gesendet, setGesendet] = useState(false);

  // Weist der Server die Aktion ab, bleibt der Dialog stehen; nach kurzer
  // Zeit wird der Knopf wieder frei, statt fuer immer tot zu sein.
  useEffect(() => {
    if (!gesendet) return;
    const handle = setTimeout(() => setGesendet(false), 3000);
    return () => clearTimeout(handle);
  }, [gesendet]);

  const bestaetigen = (action: Action): void => {
    setWahl(action);
    setSchritt('bestaetigen');
    onVorschau?.(action.kind === 'solo' ? String(action.solo) : null);
  };

  /** Zurueck heisst auch: Vorschau weg, die Hand liegt wieder normal. */
  const zurueck = (ziel: 'frage' | 'auswahl'): void => {
    onVorschau?.(null);
    setSchritt(ziel);
  };

  // Die Vorfuehrung trifft nur, wer sein Pflichtsolo noch offen hat. Ohne diese
  // Zeile ist am Tisch nicht zu sehen, wer das ist — und wer selbst dazugehoert.
  const offen = pflichtsoloOffen ?? [];
  const ichOffen = eigenerSitz !== null && offen.includes(eigenerSitz);

  return (
    <div className="doko-sheet doko-sheet--mitte">
      <div className="doko-sheet-card">
        {schritt === 'frage' && gesund && (
          <>
            <h2>
              {t('doko.vb.frage')} <FristZaehler frist={frist} />
            </h2>
            <p className="muted doko-vb-hinweis">{t('doko.vb.hinweis')}</p>
            <div className="doko-sheet-row">
              <button className="primary" onClick={() => bestaetigen(gesund)}>
                {t('doko.vb.jaGesund')}
              </button>
              {/* Immer anwaehlbar, auch ohne moeglichen Vorbehalt: Dahinter
                  steht jetzt die vollstaendige Liste mit Begruendungen, und
                  die darf man sich ansehen duerfen. Zurueck geht es von dort. */}
              <button onClick={() => setSchritt('auswahl')}>{t('doko.vb.neinVorbehalt')}</button>
            </div>
          </>
        )}

        {schritt === 'auswahl' && (
          <>
            <h2>{t('doko.vb.titel')}</h2>
            <div className="vb-grid">
              {/*
                Schmeissen, Armut und Hochzeit stehen immer da, auch wenn das
                Blatt sie nicht hergibt — dann ausgegraut mit dem Grund. Wer
                nur sieht, was gerade geht, lernt nie, dass es sie gibt, und
                sucht beim ersten passenden Blatt vergeblich danach.
              */}
              {NICHT_SOLO.map((eintrag) => {
                const action = sonstige.find((a) => a.kind === eintrag.kind) ?? null;
                if (!action) {
                  return (
                    <button
                      className="vb-tile is-aus"
                      key={eintrag.kind}
                      disabled
                      title={t(eintrag.warum)}
                    >
                      <VorbehaltIcon kind={eintrag.kind} />
                      <span>{t(eintrag.label)}</span>
                      <span className="vb-warum">{t(eintrag.warum)}</span>
                    </button>
                  );
                }
                return (
                  <button
                    className="vb-tile"
                    key={eintrag.kind}
                    onClick={() => bestaetigen(action)}
                  >
                    <VorbehaltIcon kind={eintrag.kind} />
                    <span>{actionLabel(action).replace(/^Solo: /, '')}</span>
                  </button>
                );
              })}
              {farbsoli.length > 0 && (
                <button
                  className={`vb-tile${zeigeFarben ? ' is-open' : ''}`}
                  aria-expanded={zeigeFarben}
                  onClick={() => setZeigeFarben(!zeigeFarben)}
                >
                  <span className="vb-suits4" aria-hidden="true">
                    <b>♣</b>
                    <b>♠</b>
                    <b className="rot">♥</b>
                    <b className="rot">♦</b>
                  </span>
                  <span>
                    {t('doko.vb.farbsolo')} {zeigeFarben ? '▴' : '▾'}
                  </span>
                </button>
              )}
              {andereSoli.map((action, index) => (
                <button className="vb-tile" key={`s${index}`} onClick={() => bestaetigen(action)}>
                  <SoloIcon solo={String(action.solo)} />
                  <span>{soloLabel(String(action.solo))}</span>
                </button>
              ))}
            </div>
            {zeigeFarben && (
              <div className="vb-farben">
                {farbsoli.map((action, index) => {
                  const suit = String(action.solo).slice(4) as 'C' | 'S' | 'H' | 'D';
                  const rot = suit === 'H' || suit === 'D';
                  const glyph = { C: '♣', S: '♠', H: '♥', D: '♦' }[suit];
                  return (
                    <button
                      className="vb-farbe"
                      key={index}
                      onClick={() => bestaetigen(action)}
                    >
                      <b className={rot ? 'rot' : undefined}>{glyph}</b>
                      <span>{soloLabel(String(action.solo)).replace('-Solo', '')}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {gesund && (
              <button className="doko-sheet-zurueck" onClick={() => zurueck('frage')}>
                {t('doko.zurueck')}
              </button>
            )}
          </>
        )}

        {/* Wer sein Pflichtsolo noch offen hat, steht hier — auch der eigene
            Sitz. Das entscheidet mit, ob man freiwillig ein Solo waehlt oder
            darauf wartet, vorgefuehrt zu werden. */}
        {offen.length > 0 && (
          <p className="muted vb-pflichtsolo">
            {tf('doko.vb.pflichtsoloOffen', {
              wer: offen.map((s) => (s === eigenerSitz ? t('doko.vb.pflichtsoloDu') : nameOf(s))).join(', '),
            })}
            {ichOffen ? `. ${t('doko.vb.pflichtsoloDich')}` : ''}
          </p>
        )}

        {schritt === 'bestaetigen' && wahl && (
          <>
            <h2>{tf('doko.vb.ansagenFrage', { wahl: actionLabel(wahl) })}</h2>
            {/* Die Hand im Hintergrund liegt jetzt nach der Trumpfordnung
                dieses Solos. Ohne diesen Hinweis wirkt die Umsortierung wie
                ein Fehler. */}
            {wahl.kind === 'solo' && (
              <p className="muted">{t('doko.vb.soloProbe')}</p>
            )}
            <div className="doko-sheet-row">
              <button
                className="primary"
                disabled={gesendet}
                onClick={() => {
                  setGesendet(true);
                  onSend(wahl);
                }}
              >
                {gesendet ? t('doko.vb.wirdAngesagt') : t('doko.bestaetigen')}
              </button>
              <button
                disabled={gesendet}
                onClick={() => zurueck(wahl === gesund ? 'frage' : 'auswahl')}
              >
                {t('doko.zurueck')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Der Anlass gehoert in den Text.
 *
 * "Der erste Stich hatte 32 Augen" stand hier fest verdrahtet — falsch, sobald
 * es mehr als einen Ausloeser gibt: Bei einer Hochzeit zaehlt der
 * Klaerungsstich, und Schweine oder Armut haben mit Augen gar nichts zu tun.
 * Wer nicht weiss, warum er ansagen muss, haelt es fuer einen Fehler.
 */
function pflichtGrund(reason: string | undefined, points: number): string {
  switch (reason) {
    case 'hochzeit':
      return tf('doko.pflicht.hochzeit', { augen: points });
    case 'schweine':
      return t('doko.pflicht.schweine');
    case 'armut':
      return t('doko.pflicht.armut');
    default:
      return tf('doko.pflicht.stich', { augen: points });
  }
}

function Pflichtansage({
  points,
  canDecline,
  reason,
  onDecide,
}: {
  points: number;
  canDecline: boolean;
  reason?: string;
  onDecide: (accept: boolean) => void;
}): React.JSX.Element {
  return (
    <div className="doko-sheet">
      <div className="doko-sheet-card">
        <h2>{t('doko.pflicht.titel')}</h2>
        <p>
          {pflichtGrund(reason, points)}{' '}
          {canDecline ? t('doko.pflicht.freiwillig') : t('doko.pflicht.zwingend')}
        </p>
        <div className="doko-sheet-row">
          <button className="primary" onClick={() => onDecide(true)}>
            {t('doko.ansagen')}
          </button>
          <button onClick={() => onDecide(false)} disabled={!canDecline}>
            {t('doko.ablehnen')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Armut-Entscheidung als eigenes Blatt.
 *
 * Vorher standen „Armut annehmen/ablehnen" als nackte Knopfreihe ueber der
 * Hand — dieselbe Bauform wie eine beilaeufige Ansage, obwohl das Annehmen eine
 * echte Verpflichtung ist (man wird Partner und uebernimmt Karten). Als Blatt
 * mit Erklaerung ist die Tragweite klar, und kein Fehltipp entscheidet sie
 * nebenbei. Absichtlich ohne Klick-daneben-schliesst: Es ist eine Pflichtwahl,
 * und der Zugtimer laeuft ohnehin.
 *
 * Das Blatt liegt DURCHSCHEINEND ueber dem Tisch und ueber der Hand, nicht
 * davor: Ob man eine Armut annimmt, entscheidet sich an den eigenen Karten.
 * Vorher verdunkelte der Hintergrund den Tisch und das Blatt sass am unteren
 * Rand — genau auf der Hand, die man dafuer ansehen muss.
 */
function ArmutEntscheidung({
  ansager,
  onAnnehmen,
  onAblehnen,
}: {
  ansager: string | null;
  onAnnehmen: () => void;
  onAblehnen: () => void;
}): React.JSX.Element {
  return (
    <div className="doko-sheet doko-sheet--armut">
      <div className="doko-sheet-card">
        <h2>{t('doko.armut.titel')}</h2>
        <p>{tf('doko.armut.text', { wer: ansager ?? t('doko.armut.einMitspieler') })}</p>
        <div className="doko-sheet-row">
          <button className="primary" onClick={onAnnehmen}>
            {t('doko.annehmen')}
          </button>
          <button onClick={onAblehnen}>{t('doko.ablehnen')}</button>
        </div>
      </div>
    </div>
  );
}

/** Auswahl von genau N Karten. Ob sie zulaessig ist, entscheidet der Server. */
function CardPicker({
  title,
  hand,
  deck,
  count,
  onPick,
}: {
  title: string;
  hand: Card[];
  deck: Deck;
  count: number;
  onPick: (cards: number[]) => void;
}): React.JSX.Element {
  const [picked, setPicked] = useState<number[]>([]);
  /**
   * Abgeschickt: Der Knopf zeigt es und sperrt sich, statt stumm zu bleiben.
   * Nimmt der Server an, verschwindet das Blatt von selbst (awaiting kippt).
   * Kommt nichts zurueck (Funkloch, Ablehnung), oeffnet sich der Knopf nach
   * kurzer Zeit wieder - man kann es erneut versuchen.
   */
  const [gesendet, setGesendet] = useState(false);
  useEffect(() => {
    if (!gesendet) return;
    const t = window.setTimeout(() => setGesendet(false), 2500);
    return () => window.clearTimeout(t);
  }, [gesendet]);

  const toggle = (id: number): void => {
    setPicked(picked.includes(id) ? picked.filter((c) => c !== id) : [...picked, id]);
  };

  return (
    <div className="doko-sheet">
      <div className="doko-sheet-card">
        <h2>{title}</h2>
        <div className="doko-pick">
          {hand.map((card) => {
            const on = picked.includes(card.id);
            return (
              <button
                key={card.id}
                className={`doko-handcard${on ? ' is-selected' : ''}`}
                aria-pressed={on}
                onClick={() => toggle(card.id)}
              >
                <div className="pc pc--hand">
                  <CardFront card={card} deck={deck} />
                </div>
              </button>
            );
          })}
        </div>
        <button
          className="primary"
          disabled={gesendet || picked.length !== count}
          onClick={() => {
            setGesendet(true);
            onPick(picked);
          }}
        >
          {gesendet
            ? t('doko.karten.wirdUebergeben')
            : picked.length === count
              ? t('doko.karten.uebergeben')
              : tf('doko.karten.gewaehlt', { gewaehlt: picked.length, anzahl: count })}
        </button>
      </div>
    </div>
  );
}

/** Zuruf einer Ansage. Stufe 0 ist Re oder Kontra, darueber die Absagen. */
function ansageRuf(level: number, party: string | null): string {
  if (level > 0) return absageName(level) || t('doko.ansage');
  return party ? parteiName(party) : t('doko.ansage');
}

/** Die verbleibenden Sekunden der gemeinsamen Vorbehaltsfrist. */
function FristZaehler({ frist }: { frist: number | null }): React.JSX.Element | null {
  const rest = useCountdown(frist);
  if (rest === null) return null;
  return <span className="doko-vb-frist">{rest}s</span>;
}

/**
 * Zuruf eines Vorbehalts. Das Solo nennt seine Art erst bei der Auflösung.
 *
 * `geheim` ist keine Vorbehaltsart, sondern die Antwort eines fremden Sitzes
 * während der gleichzeitigen Abfrage: Man sieht, DASS er gesagt hat, nicht
 * was. Sonst hätte, wer sich Zeit lässt, einen Vorteil.
 */
function vorbehaltRuf(kind: string | null): string {
  if (kind === null) return t('doko.ruf.gesund');
  if (kind === 'geheim') return t('doko.ruf.gesagt');
  const bekannt = ['solo', 'schmeiss', 'armut', 'hochzeit'];
  return t(bekannt.includes(kind) ? `doko.ruf.${kind}` : 'doko.ruf.vorbehalt');
}

/**
 * Bleibender Vermerk am Sitz: was dieser Spieler ANGESAGT hat.
 *
 * Das ist bewusst etwas anderes als die Teamzugehoerigkeit daneben: "Team
 * Re" sagt, zu welcher Partei jemand gehoert (auch wenn er nur die
 * Kreuz-Dame gelegt hat); dieser Vermerk erscheint nur, wenn er selbst "Re"
 * bzw. "Kontra" gerufen hat - und das soll man ihm dauerhaft ansehen, samt
 * hoechster Absage. Ohne Ansage bleibt er leer.
 */
function ansageVon(
  round: {
    ansagen?: readonly { seat: number; level: number }[];
    knownParties?: Record<number, string>;
  } | null,
  seat: number,
): string | null {
  const meine = (round?.ansagen ?? []).filter((a) => a.seat === seat);
  if (meine.length === 0) return null;
  const partei = round?.knownParties?.[seat];
  const basis = partei ? parteiName(partei) : t('doko.angesagt');
  const hoechste = meine.reduce((m, a) => Math.max(m, a.level), 0);
  return hoechste > 0 ? `${basis} · ${absageName(hoechste)}`.trim() : basis;
}

/** `figur`: am neuen Kartentisch das Skin-Porträt statt des runden Profilbilds. */
type SitzInfo = { seat: number; name: string; avatarUrl: string | null; figur?: Figur };

function RundenAbrechnung({
  result,
  seats,
  knownParties,
  onWeiter,
}: {
  result: RoundResult;
  seats: SitzInfo[];
  knownParties: Record<number, string>;
  onWeiter: () => void;
}): React.JSX.Element {
  const reSeats = seats.filter((s) => knownParties[s.seat] === 're');
  const kontraSeats = seats.filter((s) => knownParties[s.seat] === 'kontra');
  // Nach der Runde liegt jede Partei offen. Wer hier keine hat, hat am
  // Fuenfertisch ausgesetzt und gehoert in keine der beiden Spalten.
  const aussetzer = seats.filter((s) => knownParties[s.seat] === undefined);
  const reGewinnt = result.winner === 're';
  const kontraGewinnt = result.winner === 'kontra';
  return (
    <div className="doko-sheet doko-sheet--mitte doko-sheet--abrechnung">
      <div className="doko-sheet-card doko-abrechnung">
        <h2>{t('doko.auswertung')}</h2>
        <div className="doko-abrechnung-spalten">
          <ParteiSpalte
            title={t('doko.partei.re')}
            klasse="re"
            members={reSeats}
            points={result.rePoints}
            specialRows={specialRowsOf(result, 're')}
            total={roundValueOf(result, reSeats, true)}
            isWinner={reGewinnt}
          />
          <ParteiSpalte
            title={t('doko.partei.kontra')}
            klasse="kontra"
            members={kontraSeats}
            points={result.kontraPoints}
            specialRows={specialRowsOf(result, 'kontra')}
            total={roundValueOf(result, kontraSeats, false)}
            isWinner={kontraGewinnt}
          />
        </div>
        {aussetzer.map((s) => (
          <p key={s.seat} className="muted doko-abr-aus">
            {tf('doko.setztAus', { name: s.name })}
          </p>
        ))}
        {/* Ohne diesen Satz sieht die Auswertung wie ein Rechenfehler aus: Die
            Augenspalte zeigt einen klaren Sieger, gewonnen hat die andere
            Seite. Der Grund muss dastehen, wo das Ergebnis steht. */}
        {result.feigling && (
          <p className="doko-feigling">
            <strong>{t('doko.feigling')}</strong>{' '}
            {tf('doko.feigling.text', { partei: parteiName(reGewinnt ? 'kontra' : 're') })}
          </p>
        )}
        <button className="primary" onClick={onWeiter}>
          {t('doko.weiter')}
        </button>
      </div>
    </div>
  );
}

function ParteiSpalte({
  title,
  klasse,
  members,
  points,
  specialRows,
  total,
  isWinner,
}: {
  title: string;
  klasse: 're' | 'kontra';
  members: SitzInfo[];
  points: number;
  specialRows: string[];
  total: number;
  isWinner: boolean;
}): React.JSX.Element {
  return (
    <section className={`doko-abr-partei is-${klasse}${isWinner ? ' is-winner' : ''}`}>
      <header>{title}</header>
      <div className="doko-abr-team">
        {members.map((s) => (
          <span key={s.seat} className={`doko-abr-spieler is-${klasse}`}>
            {s.figur ? (
              <KtEigenesBild figur={s.figur} aktiv={false} klein />
            ) : (
              <Avatar
                name={s.name}
                seatIndex={s.seat}
                active={false}
                deadline={null}
                avatarUrl={s.avatarUrl}
              />
            )}
            <b>{s.name}</b>
          </span>
        ))}
      </div>
      <div className="doko-abr-rows">
        <div>
          <span>{t('doko.kartenpunkte')}</span>
          <span>{points}</span>
        </div>
        {specialRows.map((row) => (
          <div key={row}>
            <span>{row}</span>
            <span>+1</span>
          </div>
        ))}
      </div>
      <footer>
        <span>{t('doko.gesamt')}</span>
        <strong>{total > 0 ? `+${total}` : total}</strong>
      </footer>
    </section>
  );
}

function ZwischenstandBlatt({
  seats,
  scores,
  restRunden,
  warten,
  onWeiter,
}: {
  seats: SitzInfo[];
  scores: Record<number, number>;
  restRunden: number;
  /** Eigenes "Weiter" ist raus (oder es gibt keines, etwa als Zuschauer). */
  warten: boolean;
  onWeiter: () => void;
}): React.JSX.Element {
  const sortiert = [...seats].sort((a, b) => a.seat - b.seat);
  return (
    <div className="doko-sheet doko-sheet--mitte doko-sheet--zwischenstand">
      <div className="doko-sheet-card doko-zwischenstand">
        <h2>{t('doko.zwischenstand')}</h2>
        <div className="doko-zwischenstand-grid">
          {sortiert.map((s) => {
            const value = scores[s.seat] ?? 0;
            return (
              <article key={s.seat} className="doko-zwischenstand-card">
                {s.figur ? (
                  <KtEigenesBild figur={s.figur} aktiv={false} klein />
                ) : (
                  <Avatar
                    name={s.name}
                    seatIndex={s.seat}
                    active={false}
                    deadline={null}
                    avatarUrl={s.avatarUrl}
                  />
                )}
                <b>{s.name}</b>
                <strong className={value < 0 ? 'is-minus' : 'is-plus'}>
                  {value > 0 ? `+${value}` : value}
                </strong>
              </article>
            );
          })}
        </div>
        <p className="muted doko-zwischenstand-rest">
          {tf('doko.restRunden', { anzahl: restRunden })}
        </p>
        <button className="primary" disabled={warten} onClick={onWeiter}>
          {warten ? t('doko.warteAufAndere') : t('doko.weiter')}
        </button>
      </div>
    </div>
  );
}

function roundValueOf(result: RoundResult, seats: SitzInfo[], isRe: boolean): number {
  const seatValues = seats.map((s) => result.scores[s.seat] ?? 0);
  if (seatValues.length === 0) return 0;
  if (result.isSolo) {
    // Solist bekommt ±3*value, Gegner ±value — beide Seiten zeigen je Kopf.
    if (isRe) return result.winner === 're' ? result.value * 3 : -result.value * 3;
    return result.winner === 'kontra' ? result.value : -result.value;
  }
  return seatValues[0] ?? 0;
}

function specialRowsOf(result: RoundResult, party: 're' | 'kontra'): string[] {
  const bekannt = ['fuchs', 'karlchen', 'doppelkopf', 'charlie', 'herzdurchlauf'];
  return result.specials
    .filter((s) => s.party === party)
    .map((s) => (bekannt.includes(s.kind) ? t(`doko.sonder.${s.kind}`) : s.kind));
}

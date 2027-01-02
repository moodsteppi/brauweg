import { useEffect, useLayoutEffect, useState } from 'react';

import { api } from '../api';
import { CardBack, CardFront } from '../CardFace';
import { Ladekreis } from '../Ladekreis';
import type { Deck } from '../decks';
import { szeneBild } from '../szenen';
import { EmoteBlase, EmoteLeiste, ZurufHinweis } from '../tisch/emote';
import type {
  Action,
  CambioGameView,
  CambioRoundView,
  CambioSlot,
  CambioTarget,
  Card,
} from '../protocol';
import {
  Avatar,
  LAYOUTS,
  partieEnde,
  PartyEnd,
  TurnClock,
  Wartebereich,
  slotFor,
  type Slot,
} from '../tisch';
import { cardName, t } from '../i18n';
import { CambioKartenflug } from './CambioKartenflug';
import { CambioAuswahl } from './CambioAuswahl';
import { tf, tn } from '../i18n/einsetzen';
import { useTable } from '../useTable';
import { KtEigenesBild, KtFigur, KtPlatz, KtRaum, KtTisch, kartentischNeu } from '../kartentisch/Kartentisch';
import { haltungVon, useSitzHaltungen, type SitzSignal } from '../kartentisch/haltung';
import { figurenAmTisch } from '../kartentisch/pinguine';
import type { Figur } from '../startseite/lobby';

/**
 * Der Cambio-Tisch.
 *
 * Anders als bei Doppelkopf und Zauberer liegt hier keine Hand auf, sondern
 * jeder hat VIER VERDECKTE PLAETZE vor sich. Das aendert die ganze Anzeige:
 *
 *   - Man sieht seine eigenen Karten nur, solange man sie kennt. Was der
 *     Server nicht schickt, kann der Tisch auch nicht zeigen - hier wird
 *     nichts ausgeblendet, hier ist nichts da.
 *   - Ein Zug hat mehrere Schritte. Nach dem Ziehen liegt die Karte offen vor
 *     einem und will eingesetzt werden; eine Aktionskarte verlangt danach
 *     noch ein Ziel. Der Tisch fuehrt durch diese Schritte, statt alle
 *     Moeglichkeiten gleichzeitig anzubieten.
 *   - Wer Cambio gerufen hat, steht deutlich am Tisch. Danach zaehlt jeder
 *     Zug doppelt, und das muss man sehen.
 *
 * Unveraendert gilt: Alle Schaltflaechen entstehen aus `legalActions`. Der
 * Client bildet keine Regel nach - er prueft nie selbst, ob ein Ziel erlaubt
 * ist, sondern zeigt nur, was der Server anbietet.
 */
export function CambioTable({
  tableId,
  deck,
  szene,
  onShowProfile,
  onLeave,
}: {
  tableId: string;
  deck: Deck;
  szene: string;
  onShowProfile: (accountId: string) => void;
  onLeave: () => void;
}): React.JSX.Element {
  const { view, party, table, error, connected, send, emotes, sendEmote, addBot, removeBot, setBotLevel } =
    useTable<CambioGameView>(tableId, 'cambio');

  /** Welche Zurufe mir gehoeren — dieselbe Frage wie an den anderen Tischen. */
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

  /**
   * Die Abrechnung von Hand geschlossen?
   *
   * Wie lange sie steht, bestimmt die SCHAUPAUSE des Servers, nicht ein Timer
   * hier: Solange die Runde in Phase 'finished' liegt, laeuft die Pause. Wer
   * sie wegtippt, spielt fuer sich weiter - der Tisch geht trotzdem erst
   * weiter, wenn die Zeit um ist.
   */
  const [abrechnungWeg, setAbrechnungWeg] = useState(false);

  /**
   * Erster Tipp beim Blindtausch.
   *
   * Der Bube tauscht ZWEI Plaetze, also braucht die Aktion zwei Ziele. Der
   * erste Tipp wird hier gemerkt, der zweite schickt das fertige Paar. Ohne
   * diesen Zwischenschritt liesse sich der Bube ueberhaupt nicht spielen -
   * ein Tipp allein passt auf keine erlaubte Aktion.
   */
  const [ersterTipp, setErsterTipp] = useState<CambioTarget | null>(null);

  const [tauschAuswahl, setTauschAuswahl] = useState(false);
  const [aktionAmTisch, setAktionAmTisch] = useState(false);
  const round: CambioRoundView | null = view?.view.round ?? null;
  const [warteAufAbwurf, setWarteAufAbwurf] = useState(false);
  const abwurf = round?.phase === 'action' && !round.lookedAt && round.lastMove?.to === 'discard'
    ? round.lastMove.nr : null;
  useLayoutEffect(() => {
    if (abwurf === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWarteAufAbwurf(false);
      return;
    }
    // Erst sieht man die Karte auf der Ablage landen, dann öffnet sich die Zielwahl.
    setWarteAufAbwurf(true);
    const timer = window.setTimeout(() => setWarteAufAbwurf(false), 340);
    return () => window.clearTimeout(timer);
  }, [abwurf]);

  const zeigeAbrechnung = round?.phase === 'finished' && !!round.result && !abrechnungWeg;

  // Beginnt eine neue Runde, ist das Blatt wieder frisch.
  useEffect(() => {
    if (round?.phase !== 'finished') setAbrechnungWeg(false);
  }, [round?.phase]);

  useEffect(() => {
    setTauschAuswahl(false);
    setAktionAmTisch(false);
  }, [round?.phase, round?.turn, round?.inspection, view?.view.roundIndex]);

  // Endet die Aktion, ist auch die halbe Auswahl hinfaellig.
  useEffect(() => {
    if (round?.pendingAction !== 'blindSwap') setErsterTipp(null);
  }, [round?.pendingAction]);

  const nameOf = (seat: number): string => {
    const eintrag = table?.seats.find((s) => s.seat === seat);
    return eintrag?.displayName ?? `Bot ${seat + 1}`;
  };

  const accountOf = (seat: number): string | null | undefined =>
    table?.seats.find((s) => s.seat === seat)?.accountId;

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

  /* Neuer Kartentisch (kartentisch/Kartentisch.tsx). Vor den fruehen Returns:
     Hook-Regel. */
  const [ktNeu] = useState(kartentischNeu);
  const ktSitze = round?.seats ?? (table?.seats ?? []).map((x) => x.seat);
  const ktSignale = new Map<number, SitzSignal>();
  {
    const ergebnis = round?.phase === 'finished' ? round.result : null;
    const bester = ergebnis ? Math.min(...ktSitze.map((x) => ergebnis.scores[x] ?? 0)) : null;
    for (const seat of ktSitze) {
      ktSignale.set(seat, {
        // Daumen hoch beim Cambio-Ruf.
        ansagen: round?.caller === seat ? 1 : 0,
        stiche: 0,
        zuruf: emotes[seat] ?? null,
        // Wenig ist gut: Wer die wenigsten Punkte hat, jubelt.
        sieger: !!ergebnis && bester !== null && (ergebnis.scores[seat] ?? 0) === bester,
      });
    }
  }
  const ktHaltungen = useSitzHaltungen(ktSignale);
  const ktFiguren = figurenAmTisch(
    ktSitze.map((seat) => {
      const x = table?.seats.find((y) => y.seat === seat);
      // Bot heisst: kein Konto (eine kurze Bot-Uebernahme aendert die Figur nicht).
      return { seat, isBot: !x?.accountId, skin: x?.skin };
    }),
  );

  // Wartebereich, solange der Tisch nicht voll ist.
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

  if (!view || !connected) {
    return (
      <div className="doko">
        <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <Ladekreis text={error ?? t('cambio.verbinde')} />
      </div>
    );
  }

  const ende = partieEnde(view, view.view.finished, table, {
    gespielt: view.view.history.length,
    geplant: view.view.totalRounds,
  });
  // Endet die Partie mit einer Abrechnung, bleibt die stehen, bis man sie wegtippt.
  if (ende.vorbei && !(ende.abgebrochen && zeigeAbrechnung)) {
    return (
      <PartyEnd
        view={view}
        party={party}
        nameOf={nameOf}
        spielerName={spielerName}
        onLeave={onLeave}
        kt={ktNeu ? { spiel: 'cambio', figuren: ktFiguren } : undefined}
        abbruch={ende.abgebrochen ? { grund: ende.grund, runden: view.view.history.length } : undefined}
      />
    );
  }

  if (!round) {
    return (
      <div className="doko">
        <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />
        <Ladekreis text={t('cambio.neueRunde')} />
      </div>
    );
  }

  const meinSitz = round.seat;
  const sitzzahl = round.seats.length;
  const auswahlOffen = round.isMyTurn && round.legal.length > 0 && (
    (tauschAuswahl && (round.phase === 'turn' || round.phase === 'decide')) ||
    (round.phase === 'action' && !aktionAmTisch && !warteAufAbwurf)
  );
  const schliesseAuswahl = () => {
    setTauschAuswahl(false);
    setAktionAmTisch(true);
    setErsterTipp(null);
  };
  const blick = round.inspection === 'peek'
    ? round.seats.flatMap(seat => (round.hands[seat] ?? []).filter(slot => slot.card).map(slot => ({ seat, slot })))[0]
    : undefined;

  return (
    <div className={`doko doko--cambio${round.lastMove ? ' hat-kartenflug' : ''}${ktNeu ? ' kt kt--cambio' : ''}`}>
      {ktNeu ? <KtRaum spiel="cambio" /> : <img className="doko-bg" src={szeneBild(szene)} alt="" draggable={false} />}

      <header className="doko-top">
        <button className="doko-icon" onClick={onLeave} aria-label={t('cambio.zurueck')}>
          ‹
        </button>
        <div className="doko-top-mid">
          <strong>
            {tf('cambio.runde', { nr: view.view.roundIndex + 1, von: view.view.totalRounds })}
          </strong>
          <span className="muted" role="status">{phasenText(round, meinSitz)}</span>
          {round.inspection && <TurnClock deadline={view.interludeDeadline ?? null} />}
        </div>
        <span className="doko-icon is-leer" aria-hidden="true" />
      </header>

      <div className={`doko-felt cambio-felt seats-${sitzzahl}`}>
        {ktNeu && <KtTisch spiel="cambio" szene={szene} />}
        {ktNeu &&
          round.seats
            .filter((seat) => seat !== meinSitz)
            .map((seat) => {
              const h = haltungVon(ktHaltungen, seat);
              return (
                <KtFigur
                  key={`fig-${seat}`}
                  slot={slotFor(seat, meinSitz ?? 0, sitzzahl)}
                  figur={ktFiguren.get(seat) ?? 'basis'}
                  haltung={h.haltung}
                  anlass={h.anlass}
                  zustand={{
                    aktiv: !round.inspection && round.turn === seat && round.phase !== 'finished',
                    partei: round.caller === seat ? 'cambio' : null,
                    weg: view.leftSeats.includes(seat),
                    sieger: ktSignale.get(seat)?.sieger ?? false,
                  }}
                />
              );
            })}
        {/* Mitspieler ringsum, jeder mit seinen vier Plaetzen. */}
        {round.seats
          .filter((seat) => seat !== meinSitz)
          .map((seat) => (
            <SitzPlatz
              key={seat}
              neu={ktNeu}
              score={view.view.scores[seat] ?? 0}
              seat={seat}
              slot={slotFor(seat, meinSitz ?? 0, sitzzahl)}
              round={round}
              deck={deck}
              name={nameOf(seat)}
              accountId={accountOf(seat)}
              deadline={view.turnDeadline ?? null}
              onShowProfile={onShowProfile}
              onTarget={(index) =>
                zielWaehlen(round, send, { seat, index }, ersterTipp, setErsterTipp)
              }
              gewaehlt={ersterTipp?.seat === seat ? ersterTipp.index : undefined}
              emote={emotes[seat] ?? null}
            />
          ))}

        {/* Stapel in der Mitte: verdeckt links, offen rechts. */}
        <div className="cambio-mitte">
          <button
            className="cambio-stapel cambio-stapel--verdeckt"
            disabled={!erlaubt(round, 'drawStock')}
            onClick={() => sende(round, send, 'drawStock')}
            aria-label={tn('cambio.stapel.verdeckt', round.stockCount)}
          >
            <CardBack deck={deck} />
            <span className="cambio-stapel-zahl">{round.stockCount}</span>
            {/* Neuer Tisch: Was der Stapel kann, steht am Stapel (codex-Pruefung
                30.11.2026: der Fusstext allein ging neben „Cambio rufen" unter). */}
            {ktNeu && erlaubt(round, 'drawStock') && (
              <span className="kt-cambio-ziehen">{t('cambio.stapel.ziehen')}</span>
            )}
          </button>

          <button className="cambio-stapel cambio-stapel--offen"
            disabled={!erlaubt(round, 'takeDiscard')} onClick={() => setTauschAuswahl(true)}
            aria-label={tf('cambio.wahl.offen', { karte: cardName(round.topDiscard) })}>
            <CardFront card={round.topDiscard} deck={deck} />
          </button>
        </div>

        {blick?.slot.card && (
          <div className="cambio-blick" role="status">
            <span>{tf('cambio.wahl.platzVon', { name: nameOf(blick.seat), nr: blick.slot.index + 1 })}</span>
            <strong>{cardName(blick.slot.card)}</strong>
          </div>
        )}
        {/* Die gezogene Karte liegt gross vor einem und will eingesetzt werden. */}
        {round.drawn && (
          <div className="cambio-gezogen">
            <span className="cambio-gezogen-hinweis">
              {round.drawnEffect ? <AktionsSiegel art={round.drawnEffect} /> : t('cambio.gezogen')}
            </span>
            <CardFront card={round.drawn} deck={deck} />
          </div>
        )}

        {round.caller !== null && (
          <div className="cambio-ruf">
            <strong>Cambio!</strong>
            <span>{tn('cambio.ruf.offen', offeneZuege(round), { name: nameOf(round.caller) })}</span>
          </div>
        )}
      </div>

      {/* Eigener Sitz: vier Plaetze, antippbar wenn ein Ziel gesucht wird. */}
      {meinSitz !== null && (
        <div className="cambio-eigene">
          <div className="cambio-eigene-kopf">
            {ktNeu ? (
              <KtEigenesBild figur={ktFiguren.get(meinSitz) ?? 'basis'} aktiv={round.isMyTurn} />
            ) : (
              <Avatar
                name={nameOf(meinSitz)}
                seatIndex={meinSitz}
                active={round.isMyTurn}
                deadline={view.turnDeadline ?? null}
                you
                avatarUrl={table?.seats.find((s) => s.seat === meinSitz)?.avatarUrl ?? null}
              />
            )}
            <div className="cambio-eigene-text">
              <strong>{nameOf(meinSitz)}</strong>
              <span className="muted">{punkteText(view.view.scores, meinSitz)}</span>
            </div>
            <TurnClock deadline={round.isMyTurn ? (view.turnDeadline ?? null) : null} />
          </div>

          <div className="cambio-plaetze" data-cambio-hand={meinSitz}>
            {round.hands[meinSitz]?.map((slot) => (
              <PlatzKarte
                key={slot.index}
                slot={slot}
                deck={deck}
                waehlbar={istZiel(round, meinSitz, slot.index)}
                gewaehlt={
                  !!ersterTipp && ersterTipp.seat === meinSitz && ersterTipp.index === slot.index
                }
                onClick={() =>
                  zielWaehlen(
                    round,
                    send,
                    { seat: meinSitz, index: slot.index },
                    ersterTipp,
                    setErsterTipp,
                  )
                }
              />
            ))}
          </div>
        </div>
      )}

      <CambioKartenflug key={tableId + ':' + view.view.roundIndex} round={round} deck={deck} />

      {/* Die Schaltflaechen des Zuges. */}
      <div className="cambio-aktionen">
        {round.legal.length > 0 && round.isMyTurn && (
          <>
            {erlaubt(round, 'drawStock') && <button className="cambio-knopf" onClick={() => sende(round, send, 'drawStock')}>{t('cambio.stapel.ziehen')}</button>}
            {erlaubt(round, 'takeDiscard') && <button className="cambio-knopf" onClick={() => setTauschAuswahl(true)}>{t('cambio.wahl.nehmen')}</button>}
            {erlaubt(round, 'callCambio') && <button className="cambio-knopf is-ruf" onClick={() => sende(round, send, 'callCambio')}>{t('cambio.knopf.rufen')}</button>}
            {erlaubt(round, 'swap') && <button className="cambio-knopf" onClick={() => setTauschAuswahl(true)}>{t('cambio.wahl.eintauschen')}</button>}
            {erlaubt(round, 'discardDrawn') && <button className="cambio-knopf" onClick={() => sende(round, send, 'discardDrawn')}>
              {round.drawnEffect ? t(`cambio.wahl.${round.drawnEffect}`) : t('cambio.knopf.abwerfen')}
            </button>}
            {aktionAmTisch && erlaubt(round, 'skipAction') && <button className="cambio-knopf" onClick={() => sende(round, send, 'skipAction')}>{t('cambio.knopf.nichtTauschen')}</button>}
            {round.phase === 'action' && <button className="cambio-knopf" onClick={() => { setWarteAufAbwurf(false); setAktionAmTisch(false); }}>{t('cambio.wahl.kartenwahl')}</button>}
          </>
        )}
      </div>
      {auswahlOffen && (
        <CambioAuswahl round={round} deck={deck} nameOf={nameOf} erster={ersterTipp} onClose={schliesseAuswahl}
          onTarget={ziel => zielWaehlen(round, send, ziel, ersterTipp, setErsterTipp)}
          onSkip={() => sende(round, send, 'skipAction')}
          istZiel={ziel => istZiel(round, ziel.seat, ziel.index)}
          titel={round.phase === 'action' ? aktionsText(round) : t('cambio.wahl.ersetzen')}
        />
      )}

      {/* Zurufe nur fuer Mitspieler — dieselbe Regel wie an den anderen Tischen. */}
      {meinSitz !== null && (
        <EmoteLeiste
          besessen={meineEmotes}
          onSenden={sendEmote}
          onKaufen={() => setZeigeEmoteHinweis(true)}
        />
      )}
      {meinSitz !== null && emotes[meinSitz] && <EmoteBlase emote={emotes[meinSitz]!} />}

      {zeigeEmoteHinweis && (
        <ZurufHinweis
          titel={t('cambio.zurufe.titel')}
          text={t('cambio.zurufe.text')}
          knopf={t('cambio.allesKlar')}
          onClose={() => setZeigeEmoteHinweis(false)}
        />
      )}

      {zeigeAbrechnung && round.result && (
        <Rundenblatt
          round={round}
          view={view.view}
          deck={deck}
          nameOf={nameOf}
          figurOf={ktNeu ? (seat) => ktFiguren.get(seat) : undefined}
          onClose={() => setAbrechnungWeg(true)}
        />
      )}

      {error && <p className="doko-fehler">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hilfen auf der Sicht
//
// Alle fragen ausschliesslich `round.legal` - der Client entscheidet nie
// selbst, was erlaubt ist.
// ---------------------------------------------------------------------------

function erlaubt(round: CambioRoundView, type: string): boolean {
  return round.legal.some((a) => a.type === type);
}

function sende(
  round: CambioRoundView,
  send: (action: Action) => void,
  type: string,
): void {
  const action = round.legal.find((a) => a.type === type);
  if (action) send(action);
}

/**
 * Ist dieser Platz gerade ein zulaessiges Ziel?
 *
 * Beim Blindtausch zaehlt jeder Platz, der in irgendeinem erlaubten Paar
 * vorkommt - welches Paar es wird, entscheidet erst der zweite Tipp.
 */
function istZiel(round: CambioRoundView, seat: number, index: number): boolean {
  const ziel = { seat, index };
  return round.legal.some(
    (a) =>
      (a.type === 'resolveAction' && zieleVon(a).some((t) => gleich(t, ziel))) ||
      (a.type === 'swap' && a.seat === seat && a.index === index) ||
      (a.type === 'takeDiscard' && a.seat === seat && a.index === index),
  );
}

function gleich(a: CambioTarget, b: CambioTarget): boolean {
  return a.seat === b.seat && a.index === b.index;
}

/** Die Ziele einer Aktion, oder eine leere Liste. */
function zieleVon(action: Action): CambioTarget[] {
  return (action.targets as CambioTarget[] | undefined) ?? [];
}

function AktionsSiegel({ art }: { art: NonNullable<CambioRoundView['drawnEffect']> }) {
  const pfad = {
    peekOwn: 'M2 12Q12 1 22 12Q12 23 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    peekOther: 'm3 14 12-9 4 6-13 7zM15 5l2-2 5 8-3 1M10 16l-3 5m5-6 4 6',
    blindSwap: 'M3 8h17l-4-4m4 12H3l4 4M20 8l-4 4M3 16l4-4',
    lookAndSwap: 'm12 2 8 9-8 11-8-11zM12 3v17M5 11h14',
  };
  return (
    <span className="cambio-siegel">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d={pfad[art]} strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {t(`cambio.siegel.${art}`)}
    </span>
  );
}

/**
 * Einen Platz antippen.
 *
 * Was das bedeutet, haengt am Schritt: In `decide` ist es ein Tausch, in
 * `action` ein Aktionsziel, sonst das Nehmen vom Ablagestapel. Statt das im
 * Client zu verzweigen, wird die passende erlaubte Aktion gesucht - so bleibt
 * die Regelhoheit beim Server.
 *
 * Einzige Ausnahme ist der Blindtausch: Er braucht zwei Ziele, also muss der
 * erste Tipp irgendwo stehen, bis der zweite kommt.
 */
function zielWaehlen(
  round: CambioRoundView,
  send: (action: Action) => void,
  ziel: CambioTarget,
  erster: CambioTarget | null,
  setErster: (t: CambioTarget | null) => void,
): void {
  if (round.phase === 'decide') {
    const a = round.legal.find(
      (x) => x.type === 'swap' && x.seat === ziel.seat && x.index === ziel.index,
    );
    if (a) send(a);
    return;
  }

  if (round.phase === 'action') {
    if (round.pendingAction === 'blindSwap') {
      if (!erster) {
        setErster(ziel);
        return;
      }
      if (gleich(erster, ziel)) {
        // Denselben Platz zweimal antippen nimmt die Auswahl zurueck.
        setErster(null);
        return;
      }
      const paar = round.legal.find((x) => {
        if (x.type !== 'resolveAction') return false;
        const z = zieleVon(x);
        return (
          z.length === 2 &&
          ((gleich(z[0]!, erster) && gleich(z[1]!, ziel)) ||
            (gleich(z[0]!, ziel) && gleich(z[1]!, erster)))
        );
      });
      if (paar) {
        send(paar);
        setErster(null);
      }
      return;
    }

    const a = round.legal.find(
      (x) => x.type === 'resolveAction' && zieleVon(x).length === 1 && gleich(zieleVon(x)[0]!, ziel),
    );
    if (a) send(a);
    return;
  }

  const a = round.legal.find(
    (x) => x.type === 'takeDiscard' && x.seat === ziel.seat && x.index === ziel.index,
  );
  if (a) send(a);
}

/** Wie viele Sitze nach dem Ruf noch dran sind. */
function offeneZuege(round: CambioRoundView): number {
  if (round.caller === null) return 0;
  return round.seats.filter(
    (seat) => seat !== round.caller && !round.afterCall.includes(seat),
  ).length;
}

function punkteText(scores: Record<number, number>, seat: number): string {
  return tn('cambio.punkte', scores[seat] ?? 0);
}

/** Was gerade zu tun ist, in einem Satz. */
function phasenText(round: CambioRoundView, meinSitz: number | null): string {
  if (round.inspection === 'opening') return t(round.seat === null ? 'cambio.merken.warten' : 'cambio.merken.start');
  if (round.inspection === 'peek') return t('cambio.merken.blick');
  if (round.phase === 'finished') return t('cambio.phase.aufgedeckt');
  if (!round.isMyTurn) {
    return t(round.turn === meinSitz ? 'cambio.phase.duAmZug' : 'cambio.phase.andereAmZug');
  }

  switch (round.phase) {
    case 'turn':
      return t('cambio.phase.turn');
    case 'decide':
      return t('cambio.phase.decide');
    case 'action':
      return aktionsText(round);
    default:
      return '';
  }
}

function aktionsText(round: CambioRoundView): string {
  switch (round.pendingAction) {
    case 'peekOwn':
      return t('cambio.aktion.peekOwn');
    case 'peekOther':
      return t('cambio.aktion.peekOther');
    case 'blindSwap':
      return t('cambio.aktion.blindSwap');
    case 'lookAndSwap':
      return t(round.lookedAt ? 'cambio.aktion.lookAndSwap.entscheiden' : 'cambio.aktion.peekOther');
    default:
      return '';
  }
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

/** Eine Karte an einem Platz: offen, wenn bekannt, sonst Rückseite. */
function PlatzKarte({
  slot,
  deck,
  waehlbar,
  gewaehlt,
  onClick,
}: {
  slot: CambioSlot;
  deck: Deck;
  waehlbar: boolean;
  /** Beim Blindtausch bereits als erste Karte angetippt. */
  gewaehlt?: boolean;
  onClick: () => void;
}): React.JSX.Element {
  return (
    <button
      className={`cambio-platz${waehlbar ? ' is-waehlbar' : ''}${slot.card ? ' is-bekannt' : ''}${
        gewaehlt ? ' is-gewaehlt' : ''
      }`}
      data-cambio-slot={slot.index}
      disabled={!waehlbar}
      onClick={onClick}
      aria-label={slot.card ? undefined : tf('cambio.platz.verdeckt', { nr: slot.index + 1 })}
    >
      {slot.card ? <CardFront card={slot.card} deck={deck} /> : <CardBack deck={deck} />}
      {!slot.card && <span className="cambio-platz-nr" aria-hidden="true">{slot.index + 1}</span>}
    </button>
  );
}

/** Ein Mitspieler mit seinen vier Plätzen. */
function SitzPlatz({
  neu = false,
  score = 0,
  seat,
  slot,
  round,
  deck,
  name,
  accountId,
  deadline,
  onShowProfile,
  onTarget,
  gewaehlt,
  emote,
}: {
  /** Neuer Kartentisch: Pinguin hinter der Kante, die vier Plätze als 2 × 2 davor. */
  neu?: boolean;
  score?: number;
  seat: number;
  slot: string;
  round: CambioRoundView;
  deck: Deck;
  name: string;
  accountId: string | null | undefined;
  deadline: number | null;
  onShowProfile: (accountId: string) => void;
  onTarget: (index: number) => void;
  gewaehlt?: number;
  emote: string | null;
}): React.JSX.Element {
  const dran = !round.inspection && round.turn === seat && round.phase !== 'finished';
  const fertig = round.caller !== null && round.afterCall.includes(seat);

  if (neu) {
    return (
      <KtPlatz
        slot={slot as Slot}
        aktiv={dran}
        partei={round.caller === seat ? 'cambio' : null}
        name={
          accountId ? (
            <button className="spielername" onClick={() => onShowProfile(accountId)}>
              {name}
            </button>
          ) : (
            <span>{name}</span>
          )
        }
        punkte={score}
        band={round.caller === seat ? <em className="kt-band kt-band--cambio">Cambio!</em> : null}
        uhr={dran && deadline !== null ? <TurnClock deadline={deadline} /> : null}
        marken={fertig ? <em className="doko-tag">{t('cambio.tag.fertig')}</em> : null}
        zuruf={emote ? <EmoteBlase emote={emote} /> : null}
        count={0}
        deck={deck}
        vorne={
          <div data-cambio-hand={seat} className="cambio-plaetze cambio-plaetze--fremd kt-cambio-vier">
            {round.hands[seat]?.map((s) => (
              <PlatzKarte
                key={s.index}
                slot={s}
                deck={deck}
                gewaehlt={gewaehlt === s.index}
                waehlbar={istZiel(round, seat, s.index)}
                onClick={() => onTarget(s.index)}
              />
            ))}
          </div>
        }
      />
    );
  }

  return (
    <div className={`doko-opp at-${slot}${dran ? ' is-active' : ''}`}>
      <Avatar
        name={name}
        seatIndex={seat}
        active={dran}
        deadline={deadline}
        isBot={!accountId}
      />
      <div className="doko-opp-name">
        {accountId ? (
          <button className="spielername" onClick={() => onShowProfile(accountId)}>
            {name}
          </button>
        ) : (
          <span>{name}</span>
        )}
        {round.caller === seat && <em className="doko-tag">Cambio</em>}
        {fertig && <em className="doko-tag">{t('cambio.tag.fertig')}</em>}
      </div>
      <div data-cambio-hand={seat} className="cambio-plaetze cambio-plaetze--fremd">
        {round.hands[seat]?.map((s) => (
          <PlatzKarte
            key={s.index}
            slot={s}
            deck={deck}
            gewaehlt={gewaehlt === s.index}
            waehlbar={istZiel(round, seat, s.index)}
            onClick={() => onTarget(s.index)}
          />
        ))}
      </div>
      {emote && <EmoteBlase emote={emote} />}
    </div>
  );
}

/** Abrechnung nach einer Runde: alle Hände offen, dazu die Punktetafel. */
function Rundenblatt({
  round,
  view,
  deck,
  nameOf,
  figurOf,
  onClose,
}: {
  round: CambioRoundView;
  view: CambioGameView;
  deck: Deck;
  nameOf: (seat: number) => string;
  /** Neuer Kartentisch: Skin-Porträt vor dem Namen. */
  figurOf?: (seat: number) => Figur | undefined;
  onClose: () => void;
}): React.JSX.Element {
  const r = round.result!;
  const kopf = (seat: number): React.JSX.Element => {
    const figur = figurOf?.(seat);
    return (
      <span className="cambio-abrechnung-name">
        {figur && <KtEigenesBild figur={figur} aktiv={false} klein />}
        {nameOf(seat)}
      </span>
    );
  };

  return (
    <div className="doko-sheet" onClick={onClose}>
      <div className="doko-sheet-card cambio-blatt" onClick={(e) => e.stopPropagation()}>
        <h2>{t('cambio.phase.aufgedeckt')}</h2>
        {r.caller !== null && (
          <p className={r.callSucceeded ? 'cambio-ruf-gut' : 'cambio-ruf-schlecht'}>
            {tf(r.callSucceeded ? 'cambio.blatt.rufGut' : 'cambio.blatt.rufSchlecht', {
              name: nameOf(r.caller),
            })}
          </p>
        )}

        <ol className="cambio-abrechnung">
          {round.seats
            .slice()
            .sort((a, b) => (r.scores[a] ?? 0) - (r.scores[b] ?? 0))
            .map((seat) => (
              <li key={seat}>
                {kopf(seat)}
                <span className="cambio-abrechnung-karten">
                  {(r.hands[seat] ?? []).map((card: Card) => (
                    <CardFront card={card} deck={deck} key={card.id} />
                  ))}
                </span>
                <span className="cambio-abrechnung-punkte">
                  {r.scores[seat]}
                  {r.scores[seat] !== r.raw[seat] && (
                    <em className="muted"> {tf('cambio.blatt.statt', { n: r.raw[seat] ?? 0 })}</em>
                  )}
                </span>
              </li>
            ))}
        </ol>

        <h3>{t('cambio.blatt.gesamt')}</h3>
        <ol className="cambio-tafel">
          {round.seats
            .slice()
            .sort((a, b) => (view.scores[a] ?? 0) - (view.scores[b] ?? 0))
            .map((seat) => (
              <li key={seat}>
                {kopf(seat)}
                <span>{view.scores[seat] ?? 0}</span>
              </li>
            ))}
        </ol>
        <p className="muted">{t('cambio.blatt.wenigIstGut')}</p>

        <button className="primary" onClick={onClose}>
          {t('cambio.weiter')}
        </button>
      </div>
    </div>
  );
}
